import express from "express";
import rateLimit from "express-rate-limit";
import { Connection, Keypair, PublicKey } from "@solana/web3.js";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));
const env = (k, d) => process.env[k] ?? d;
const RECIPIENT = new PublicKey(env("BUSINESS_ADDRESS", "")).toBase58(); // fails fast if missing or invalid
const SECRET = env("SESSION_SECRET", "");
if (SECRET.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters long");
const COMMIT = env("COMMITMENT", "confirmed");
const PRICE_USD = Number(env("ENTRY_PRICE_USD", "1.2"));
const ACCESS_MS = Number(env("ACCESS_HOURS", "24")) * 3600e3;
const INVOICE_MS = Number(env("INVOICE_MINUTES", "60")) * 60e3;
const PROD = env("NODE_ENV", "") === "production";
const SOL_USD_FEED = "0xef0d8b6fda2ceba41da15d4095d1da392a0d2f8ed0c6c7bc0f4cfac8c280b56d"; // Pyth SOL/USD
const conn = new Connection(env("SOLANA_RPC_URL", "https://api.mainnet-beta.solana.com"), COMMIT);

// No database: payment requests and sessions are signed tokens, and the blockchain is the payment record.
const mac = (s) => crypto.createHmac("sha256", SECRET).update(s).digest();
const seal = (kind, obj) => { const p = Buffer.from(JSON.stringify(obj)).toString("base64url"); return p + "." + mac(kind + p).toString("base64url"); };
function open(kind, tok) {
  const [p, s] = String(tok).split(".");
  if (!p || !s) return null;
  const good = mac(kind + p), got = Buffer.from(s, "base64url");
  if (got.length !== good.length || !crypto.timingSafeEqual(got, good)) return null;
  try { return JSON.parse(Buffer.from(p, "base64url").toString()); } catch { return null; }
}
const refKey = (id) => Keypair.fromSeed(new Uint8Array(mac("ref:" + id))).publicKey; // one-time reference key per payment request

let cache = { t: 0, p: 0 };
const SOURCES = [
  async () => {
    const r = await fetch(`https://hermes.pyth.network/v2/updates/price/latest?ids[]=${SOL_USD_FEED}&parsed=true`, { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error("pyth " + r.status);
    const pr = (await r.json()).parsed[0].price;
    return Number(pr.price) * 10 ** pr.expo;
  },
  async () => {
    const r = await fetch("https://api.coinbase.com/v2/prices/SOL-USD/spot", { signal: AbortSignal.timeout(6000) });
    if (!r.ok) throw new Error("coinbase " + r.status);
    return Number((await r.json()).data.amount);
  },
];
async function solUsd() {
  if (Date.now() - cache.t < 15e3) return cache.p;
  const errs = [];
  for (const get of SOURCES) {
    try {
      const p = await get();
      if (p > 1 && p < 10000) { cache = { t: Date.now(), p }; return p; }
      errs.push("out of range");
    } catch (e) { errs.push(e.message); }
  }
  if (cache.p && Date.now() - cache.t < 600e3) return cache.p; // brief outage: reuse the last good price
  throw new Error("price: " + errs.join("; "));
}
const solStr = (l) => (l / 1e9).toFixed(9).replace(/0+$/, "").replace(/\.$/, "");

// A payment counts only if a confirmed, successful transaction carrying this request's unique
// reference key raised the business address balance by at least the quoted amount.
async function findPayment(inv) {
  const sigs = await conn.getSignaturesForAddress(refKey(inv.i), { limit: 10 }, COMMIT);
  for (const s of sigs) {
    if (s.err) continue;
    const tx = await conn.getParsedTransaction(s.signature, { commitment: COMMIT, maxSupportedTransactionVersion: 0 });
    if (!tx || tx.meta?.err) continue;
    const i = tx.transaction.message.accountKeys.map((k) => k.pubkey.toBase58()).indexOf(RECIPIENT);
    if (i >= 0 && tx.meta.postBalances[i] - tx.meta.preBalances[i] >= inv.l) return { sig: s.signature, time: (tx.blockTime ?? Math.floor(Date.now() / 1000)) * 1000 };
  }
  return null;
}
function session(req) {
  const m = /(?:^|; )ds_session=([\w\-.]+)/.exec(req.headers.cookie || "");
  const s = m && open("ses", m[1]);
  return s && s.e > Date.now() ? s : null;
}

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "1kb" }));
app.use("/api", rateLimit({ windowMs: 60e3, limit: 90 }));

app.post("/api/invoice", rateLimit({ windowMs: 60e3, limit: 8 }), async (req, res) => {
  try {
    const p = await solUsd();
    const lamports = Math.ceil((PRICE_USD / p) * 1e9), now = Date.now(), i = crypto.randomBytes(12).toString("hex");
    const amountSol = solStr(lamports), reference = refKey(i).toBase58();
    res.json({ id: seal("inv", { i, l: lamports, u: PRICE_USD, t: now }), reference, recipient: RECIPIENT, lamports, amountSol,
      usd: PRICE_USD, expiresAt: now + INVOICE_MS,
      url: `solana:${RECIPIENT}?amount=${amountSol}&reference=${reference}&label=DamnSnakes&message=Entry%20fee` });
  } catch (e) {
    console.error("invoice failed:", e.stack || e.message);
    res.status(503).json({ error: /^price/.test(e.message) ? "Couldn’t get the SOL price right now. Try again in a minute." : "Couldn’t create your payment request. Try again in a minute." });
  }
});

app.get("/api/invoice/:token", async (req, res) => {
  const inv = open("inv", req.params.token);
  if (!inv) return res.status(404).json({ error: "Unknown payment request" });
  try {
    const pay = await findPayment(inv);
    if (pay) {
      const exp = pay.time + ACCESS_MS; // access is counted from the payment time, so re-claiming never extends it
      if (exp <= Date.now()) return res.json({ status: "ended" });
      res.cookie("ds_session", seal("ses", { e: exp }), { httpOnly: true, sameSite: "lax", secure: PROD, maxAge: exp - Date.now() });
      return res.json({ status: "paid", expiresAt: exp });
    }
  } catch (e) { console.error(e.message); }
  res.json({ status: Date.now() > inv.t + INVOICE_MS ? "expired" : "pending" });
});

app.get("/api/blockhash", async (req, res) => {
  try { res.json({ blockhash: (await conn.getLatestBlockhash(COMMIT)).blockhash }); }
  catch (e) { res.status(503).json({ error: "Network busy. Try again." }); }
});
app.get("/api/me", (req, res) => { const s = session(req); res.json({ access: !!s, expiresAt: s?.e ?? null }); });
app.get("/api/game.js", (req, res) => {
  if (!session(req)) return res.status(403).type("text/plain").send("Payment required");
  res.set("Cache-Control", "no-store").type("application/javascript").sendFile(path.join(dir, "game.js"));
});
app.get("/", (req, res) => res.sendFile(path.join(dir, "index.html")));
app.get("/app.js", (req, res) => res.sendFile(path.join(dir, "app.js")));
app.listen(Number(env("PORT", "3000")), () => console.log("DamnSnakes running; payments go to " + RECIPIENT));
