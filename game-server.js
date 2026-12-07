import { WebSocketServer } from "ws";

const W = 3200, SP = 9, HZ = 30, SPEED = 5.2, BOOST = 8.4, TURN = 0.15;
const rnd = (a, b) => a + Math.random() * (b - a), r1 = (n) => Math.round(n * 10) / 10;
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) | 0, 7) >>> 0;
const NAMES = ["Naga", "Mamba", "Viper", "Cobra", "Asp", "Boa", "Taipan", "Krait", "Adder", "Python", "Sidewinder", "Rattler", "Anaconda", "Racer", "Copper", "Coral", "Garter", "Zig", "Slink", "Fang", "Hiss", "Noodle"];

// Server-authoritative arena: clients only send a steering angle and a boost flag.
export function attachGame(server, { auth, botCount = 8, maxPlayers = 30 }) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 512 });
  const snakes = new Map(), food = new Map(), players = new Set(), byUser = new Map();
  let nid = 1, nfood = 1, fa = [], fr = [], info = [], tick = 0, timer = null;
  const rad = (s) => Math.min(16, 6 + s.seg.length * 0.03);
  const send = (ws, m) => { if (ws.readyState === 1) ws.send(typeof m === "string" ? m : JSON.stringify(m)); };

  function addFood(x, y, h, v) { const id = nfood++; food.set(id, { x, y, h, v }); fa.push([id, Math.round(x), Math.round(y), h, v]); }
  function spawn(name, bot, hue) {
    const x = rnd(300, W - 300), y = rnd(300, W - 300), a = rnd(0, 6.28);
    const s = { id: nid++, name, bot, hue, a, ta: a, seg: [], pend: 0, t: 0, b: 0, ib: 0, k: 0, alive: true, ws: null };
    for (let i = 0; i < 14; i++) s.seg.push({ x: x - Math.cos(a) * i * SP, y: y - Math.sin(a) * i * SP });
    snakes.set(s.id, s); info.push([s.id, name, hue]);
    return s;
  }
  function kill(s) {
    s.seg.forEach((q, i) => { if (i % 2 === 0) addFood(q.x + rnd(-6, 6), q.y + rnd(-6, 6), s.hue, 1.5); });
    snakes.delete(s.id);
    if (s.ws) { send(s.ws, { t: "dead", len: s.seg.length }); s.ws.snake = null; }
  }
  function ai(s) {
    const h = s.seg[0]; s.k++;
    if (s.k % 10 === 1) {
      let best = null, bd = 380;
      for (const f of food.values()) { const d = Math.hypot(f.x - h.x, f.y - h.y); if (d < bd) { bd = d; best = f; } }
      s.goal = best ? Math.atan2(best.y - h.y, best.x - h.x) : s.a + rnd(-1, 1);
      s.ib = Math.random() < 0.04 ? 1 : 0;
    }
    s.ta = s.goal ?? s.a;
    if (h.x < 240 || h.y < 240 || h.x > W - 240 || h.y > W - 240) s.ta = Math.atan2(W / 2 - h.y, W / 2 - h.x);
    const ax = h.x + Math.cos(s.a) * 70, ay = h.y + Math.sin(s.a) * 70;
    for (const o of snakes.values()) {
      if (o === s) continue;
      for (let i = 0; i < o.seg.length; i += 3) { const q = o.seg[i]; if (Math.hypot(q.x - ax, q.y - ay) < rad(o) + 28) { s.ta = s.a + 1.6; return; } }
    }
  }
  function step() {
    for (const s of snakes.values()) {
      if (s.bot) ai(s);
      let d = s.ta - s.a; d = Math.atan2(Math.sin(d), Math.cos(d)); s.a += Math.max(-TURN, Math.min(TURN, d));
      const b = s.ib && s.seg.length > 14, h = s.seg[0], r = rad(s), sp = b ? BOOST : SPEED; s.b = b ? 1 : 0;
      h.x += Math.cos(s.a) * sp; h.y += Math.sin(s.a) * sp;
      for (let i = 1; i < s.seg.length; i++) {
        const p = s.seg[i - 1], q = s.seg[i], dx = p.x - q.x, dy = p.y - q.y, dd = Math.hypot(dx, dy);
        if (dd > SP) { q.x += dx * (dd - SP) / dd; q.y += dy * (dd - SP) / dd; }
      }
      if (b && ++s.t % 4 === 0) { const t = s.seg.pop(); addFood(t.x, t.y, s.hue, 0.5); }
      for (const [id, f] of food) if (Math.hypot(f.x - h.x, f.y - h.y) < r + 8) { s.pend += f.v * 0.6; food.delete(id); fr.push(id); }
      while (s.pend >= 1) { const t = s.seg[s.seg.length - 1]; s.seg.push({ x: t.x, y: t.y }); s.pend--; }
      if (h.x < r || h.y < r || h.x > W - r || h.y > W - r) s.alive = false;
    }
    const all = [...snakes.values()];
    for (const s of all) {
      if (!s.alive) continue;
      const h = s.seg[0], r = rad(s);
      for (const o of all) {
        if (o === s || !o.alive) continue;
        const oh = o.seg[0], reach = o.seg.length * SP + 60;
        if (Math.abs(oh.x - h.x) > reach || Math.abs(oh.y - h.y) > reach) continue;
        const ro = rad(o);
        for (let i = 0; i < o.seg.length; i += 2) { const q = o.seg[i]; if (Math.hypot(q.x - h.x, q.y - h.y) < ro + r * 0.7) { s.alive = false; break; } }
        if (!s.alive) break;
      }
    }
    for (const s of all) if (!s.alive) kill(s);
    let bots = 0; for (const s of snakes.values()) if (s.bot) bots++;
    for (; bots < botCount; bots++) { const s = spawn("bot_" + NAMES[Math.random() * NAMES.length | 0], true, Math.random() * 360 | 0); s.goal = s.a; }
    while (food.size < 460) addFood(rnd(30, W - 30), rnd(30, W - 30), Math.random() * 360 | 0, Math.random() < 0.1 ? 3 : 1);
    if (++tick % 2 === 0) {
      const list = [...snakes.values()];
      const lb = [...list].sort((a, b) => b.seg.length - a.seg.length).slice(0, 5).map((s) => [s.id, s.name, s.seg.length]);
      const msg = JSON.stringify({ t: "s", s: list.map((s) => [s.id, r1(s.seg[0].x), r1(s.seg[0].y), Math.round(s.a * 100) / 100, s.seg.length, s.b]), fa, fr, i: info, lb });
      fa = []; fr = []; info = [];
      for (const ws of players) send(ws, msg);
    }
  }
  const stop = () => { clearInterval(timer); timer = null; fa = []; fr = []; info = []; };

  function onConn(ws, user) {
    const old = byUser.get(user.uid); if (old) old.close(4000, "Opened elsewhere");
    if (players.size >= maxPlayers) { send(ws, { t: "full" }); return ws.close(); }
    byUser.set(user.uid, ws); players.add(ws);
    ws.snake = null; ws.n = 0; ws.isAlive = true;
    if (!timer) timer = setInterval(step, 1000 / HZ);
    send(ws, { t: "init", world: W, food: [...food].map(([id, f]) => [id, Math.round(f.x), Math.round(f.y), f.h, f.v]), i: [...snakes.values()].map((s) => [s.id, s.name, s.hue]) });
    ws.on("pong", () => { ws.isAlive = true; });
    ws.on("message", (raw) => {
      if (++ws.n > 150) return;
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.t === "join" && !ws.snake) {
        const s = spawn(user.username, false, hash(user.username) % 360); s.ws = ws; ws.snake = s;
        send(ws, { t: "joined", id: s.id });
      } else if (m.t === "in" && ws.snake) {
        if (Number.isFinite(m.a)) ws.snake.ta = m.a;
        ws.snake.ib = m.b ? 1 : 0;
      }
    });
    ws.on("close", () => {
      players.delete(ws); if (byUser.get(user.uid) === ws) byUser.delete(user.uid);
      if (ws.snake) { ws.snake.ws = null; kill(ws.snake); }
      if (!players.size) stop();
    });
    ws.on("error", () => {});
  }

  server.on("upgrade", async (req, socket, head) => {
    try {
      if (!req.url.startsWith("/ws")) return socket.destroy();
      const origin = req.headers.origin; // blocks other websites from opening this socket with your login
      if (!origin || new URL(origin).host !== req.headers.host) return socket.destroy();
      const user = await auth(req);
      if (!user) { socket.write("HTTP/1.1 403 Forbidden\r\n\r\n"); return socket.destroy(); }
      wss.handleUpgrade(req, socket, head, (ws) => onConn(ws, user));
    } catch { socket.destroy(); }
  });
  setInterval(() => { for (const ws of players) ws.n = 0; }, 1000).unref();
  setInterval(() => { for (const ws of players) { if (!ws.isAlive) { ws.terminate(); continue; } ws.isAlive = false; ws.ping(); } }, 30000).unref();
}
