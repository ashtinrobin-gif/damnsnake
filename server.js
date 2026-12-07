import express from "express";
import rateLimit from "express-rate-limit";
import pg from "pg";
import { OAuth2Client } from "google-auth-library";
import { PublicKey } from "@solana/web3.js";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { attachGame } from "./game-server.js";

const dir = path.dirname(fileURLToPath(import.meta.url));
const env = (k, d) => process.env[k] ?? d;
const DATABASE_URL = env("DATABASE_URL", ""), GOOGLE_CLIENT_ID = env("GOOGLE_CLIENT_ID", ""), SECRET = env("SESSION_SECRET", "");
if (!DATABASE_URL) throw new Error("DATABASE_URL is required");
if (!GOOGLE_CLIENT_ID) throw new Error("GOOGLE_CLIENT_ID is required");
if (SECRET.length < 32) throw new Error("SESSION_SECRET must be at least 32 characters long");
const PROD = env("NODE_ENV", "") === "production";
const SESSION_MS = 30 * 24 * 3600e3;

// Login sessions and wallet-link requests are signed tokens.
const mac = (s) => crypto.createHmac("sha256", SECRET).update(s).digest();
const seal = (kind, obj) => { const p = Buffer.from(JSON.stringify(obj)).toString("base64url"); return p + "." + mac(kind + p).toString("base64url"); };
function open(kind, tok) {
  const [p, s] = String(tok).split(".");
  if (!p || !s) return null;
  const good = mac(kind + p), got = Buffer.from(s, "base64url");
  if (got.length !== good.length || !crypto.timingSafeEqual(got, good)) return null;
  try { return JSON.parse(Buffer.from(p, "base64url").toString()); } catch { return null; }
}
const sha = (t) => crypto.createHash("sha256").update(t).digest("hex");

const pool = new pg.Pool({ connectionString: DATABASE_URL, max: 5, idleTimeoutMillis: 30000, connectionTimeoutMillis: 15000 });
pool.on("error", (e) => console.error("db idle error:", e.message));
const q = (text, params) => pool.query(text, params);
await q(`
CREATE TABLE IF NOT EXISTS users(
  id BIGSERIAL PRIMARY KEY, google_sub TEXT UNIQUE NOT NULL, email TEXT NOT NULL, username TEXT, created_at TIMESTAMPTZ DEFAULT now());
ALTER TABLE users ADD COLUMN IF NOT EXISTS wallet TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS users_username_ci ON users (lower(username));
CREATE UNIQUE INDEX IF NOT EXISTS users_wallet_uq ON users (wallet);
CREATE TABLE IF NOT EXISTS handoffs(token_hash TEXT PRIMARY KEY, user_id BIGINT NOT NULL, expires_at TIMESTAMPTZ NOT NULL);`);

const RESERVED = new Set(["admin", "administrator", "damnsnakes", "damnsnake", "support", "moderator", "mod", "staff", "system", "owner", "root", "null", "undefined", "guest", "you"]);
const badName = (n) => typeof n !== "string" ? "Enter a username."
  : !/^[A-Za-z0-9_]{3,16}$/.test(n) ? "Use 3 to 16 letters, numbers or underscores."
  : RESERVED.has(n.toLowerCase()) || /^bot_/i.test(n) ? "That name is reserved." : null;
// "access" = allowed to play: has a username and a wallet whose ownership was proven by a signed message.
async function meFor(uid) {
  const u = (await q("SELECT email, username, wallet FROM users WHERE id=$1", [uid])).rows[0];
  if (!u) return { user: null, access: false };
  return { user: { username: u.username, email: u.email, wallet: u.wallet }, access: !!(u.username && u.wallet) };
}
const setSession = (res, uid) => res.cookie("ds_session", seal("ses", { u: uid, e: Date.now() + SESSION_MS }),
  { httpOnly: true, sameSite: "lax", secure: PROD, maxAge: SESSION_MS });
function session(req) {
  const m = /(?:^|; )ds_session=([\w\-.]+)/.exec(req.headers.cookie || "");
  const s = m && open("ses", m[1]);
  return s && s.e > Date.now() ? s : null;
}
const wrap = (fn) => (req, res) => fn(req, res).catch((e) => { console.error(e.stack || e.message); res.status(500).json({ error: "Something went wrong. Try again." }); });
const google = new OAuth2Client(GOOGLE_CLIENT_ID);
const ED25519_SPKI = Buffer.from("302a300506032b6570032100", "hex");

const app = express();
app.set("trust proxy", 1);
app.use(express.json({ limit: "4kb" }));
app.use("/api", rateLimit({ windowMs: 60e3, limit: 90 }));
const strict = rateLimit({ windowMs: 60e3, limit: 20 });

app.get("/api/config", (req, res) => res.json({ googleClientId: GOOGLE_CLIENT_ID }));

app.post("/api/auth/google", strict, wrap(async (req, res) => {
  const cred = req.body?.credential;
  if (typeof cred !== "string" || cred.length > 4096) return res.status(400).json({ error: "Missing Google sign-in." });
  let pl;
  try { pl = (await google.verifyIdToken({ idToken: cred, audience: GOOGLE_CLIENT_ID })).getPayload(); }
  catch (e) { return res.status(401).json({ error: "Google sign-in couldn’t be verified. Try again." }); }
  if (!pl.sub || !pl.email || !pl.email_verified) return res.status(401).json({ error: "Your Google email isn’t verified." });
  const { rows } = await q("INSERT INTO users(google_sub,email) VALUES($1,$2) ON CONFLICT (google_sub) DO UPDATE SET email=EXCLUDED.email RETURNING id", [pl.sub, pl.email]);
  setSession(res, rows[0].id);
  res.json(await meFor(rows[0].id));
}));
app.post("/api/auth/logout", (req, res) => { res.clearCookie("ds_session", { httpOnly: true, sameSite: "lax", secure: PROD }); res.json({ ok: true }); });
app.get("/api/me", wrap(async (req, res) => { const s = session(req); res.json(s ? await meFor(s.u) : { user: null, access: false }); }));

app.get("/api/username/check", strict, wrap(async (req, res) => {
  const name = String(req.query.name || ""), bad = badName(name);
  if (bad) return res.json({ ok: false, reason: bad });
  const taken = (await q("SELECT 1 FROM users WHERE lower(username)=lower($1)", [name])).rowCount > 0;
  res.json(taken ? { ok: false, reason: "That name is taken." } : { ok: true });
}));
app.post("/api/username", strict, wrap(async (req, res) => {
  const s = session(req);
  if (!s) return res.status(401).json({ error: "Sign in first." });
  const name = req.body?.name, bad = badName(name);
  if (bad) return res.status(400).json({ error: bad });
  try {
    if ((await q("UPDATE users SET username=$1 WHERE id=$2 AND username IS NULL", [name, s.u])).rowCount === 0)
      return res.status(409).json({ error: "You already have a username." });
  } catch (e) {
    if (e.code === "23505") return res.status(409).json({ error: "That name is taken. Try another." });
    throw e;
  }
  res.json(await meFor(s.u));
}));

// Wallet link: the wallet signs a one-time message (no transaction, no fees) to prove it is yours.
app.post("/api/wallet/nonce", strict, wrap(async (req, res) => {
  const s = session(req);
  if (!s) return res.status(401).json({ error: "Sign in first." });
  const me = await meFor(s.u);
  if (!me.user?.username) return res.status(403).json({ error: "Pick a username first." });
  const message = `DamnSnakes wallet link\nAccount: ${me.user.username}\nSigning this does not send any funds.\nNonce: ${crypto.randomBytes(12).toString("hex")}\nIssued: ${new Date().toISOString()}`;
  res.json({ message, token: seal("wal", { m: message, u: s.u, t: Date.now() }) });
}));
app.post("/api/wallet/link", strict, wrap(async (req, res) => {
  const s = session(req);
  if (!s) return res.status(401).json({ error: "Sign in first." });
  const { token, address, signature } = req.body || {};
  const tok = open("wal", token);
  if (!tok || tok.u !== s.u || Date.now() - tok.t > 5 * 60e3) return res.status(400).json({ error: "That request expired. Try again." });
  let pk = null, ok = false;
  try {
    pk = new PublicKey(String(address));
    const key = crypto.createPublicKey({ key: Buffer.concat([ED25519_SPKI, Buffer.from(pk.toBytes())]), format: "der", type: "spki" });
    ok = crypto.verify(null, Buffer.from(tok.m), key, Buffer.from(String(signature), "base64"));
  } catch { ok = false; }
  if (!ok) return res.status(400).json({ error: "The wallet signature didn’t check out. Try again." });
  try { await q("UPDATE users SET wallet=$1 WHERE id=$2", [pk.toBase58(), s.u]); }
  catch (e) { if (e.code === "23505") return res.status(409).json({ error: "That wallet is already linked to another account." }); throw e; }
  res.json(await meFor(s.u));
}));

// Lets a signed-in user open the site inside a wallet app's browser without signing in again.
app.post("/api/handoff", strict, wrap(async (req, res) => {
  const s = session(req);
  if (!s) return res.status(401).json({ error: "Sign in first." });
  await q("DELETE FROM handoffs WHERE expires_at<now()");
  const token = crypto.randomBytes(24).toString("hex");
  await q("INSERT INTO handoffs(token_hash,user_id,expires_at) VALUES($1,$2,now()+interval '5 minutes')", [sha(token), s.u]);
  res.json({ token });
}));
app.post("/api/handoff/claim", strict, wrap(async (req, res) => {
  const t = req.body?.token;
  const r = typeof t === "string" ? await q("DELETE FROM handoffs WHERE token_hash=$1 AND expires_at>now() RETURNING user_id", [sha(t)]) : { rows: [] };
  if (!r.rows.length) return res.status(400).json({ error: "That link expired. Go back and try again." });
  setSession(res, r.rows[0].user_id);
  res.json(await meFor(r.rows[0].user_id));
}));

app.get("/api/game.js", wrap(async (req, res) => {
  const s = session(req);
  if (!s || !(await meFor(s.u)).access) return res.status(403).type("text/plain").send("Sign in and link a wallet first");
  res.set("Cache-Control", "no-store").type("application/javascript").sendFile(path.join(dir, "game.js"));
}));
app.get("/", (req, res) => res.sendFile(path.join(dir, "index.html")));
app.get("/app.js", (req, res) => res.sendFile(path.join(dir, "app.js")));

const server = app.listen(Number(env("PORT", "3000")), () => console.log("DamnSnakes running"));
attachGame(server, {
  botCount: Number(env("BOT_COUNT", "8")), maxPlayers: Number(env("MAX_PLAYERS", "30")),
  auth: async (req) => { const s = session(req); if (!s) return null; const m = await meFor(s.u); return m.access ? { uid: s.u, username: m.user.username } : null; },
});
