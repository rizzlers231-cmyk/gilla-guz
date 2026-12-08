import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import { fileURLToPath } from 'url';
import path from 'path';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = process.env.PORT || 3000;
const C = {
  minPlayers: 2, maxPlayers: 12, arena: 36,
  humanHp: 100, gillaHp: 400, gillaRadius: 1.1,
  rifleCd: 1000, rifleDmg: 60,
  meleeCd: 600, meleeDmg: 45, meleeRange: 3.6,
  roundMs: 180000, overMs: 6000,
};

const app = express();
app.use(express.static(path.join(dir, 'public'), { maxAge: '1h' }));
app.get('/healthz', (_, res) => res.send('ok'));
const server = createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });

let nextId = 1, phase = 'lobby', gillaId = null, roundEnd = 0, overTimer = null;
const players = new Map();

const clamp = (v, lo, hi) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : 0);
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const all = (m) => { const s = JSON.stringify(m); for (const p of players.values()) if (p.ws.readyState === 1) p.ws.send(s); };
const aliveHumans = () => [...players.values()].filter((p) => p.alive && p.role === 'human');

function startRound() {
  clearTimeout(overTimer);
  const ps = [...players.values()];
  if (ps.length < C.minPlayers) { phase = 'lobby'; return; }
  const g = ps[Math.floor(Math.random() * ps.length)];
  gillaId = g.id;
  const humans = ps.length - 1;
  let i = 0;
  for (const p of ps) {
    const isG = p === g;
    p.role = isG ? 'gilla' : 'human';
    p.hp = isG ? C.gillaHp : C.humanHp;
    p.alive = true; p.y = 0;
    if (isG) { p.x = 0; p.z = 0; }
    else { const a = (i++ / humans) * Math.PI * 2; p.x = Math.cos(a) * 28; p.z = Math.sin(a) * 28; }
  }
  phase = 'play';
  roundEnd = Date.now() + C.roundMs;
  all({ t: 'round', gilla: gillaId, spawns: ps.map((p) => [p.id, p.x, p.z]) });
}

function endRound(winner) {
  if (phase !== 'play') return;
  phase = 'over';
  all({ t: 'over', winner });
  overTimer = setTimeout(startRound, C.overMs);
}

function damage(target, amount, by) {
  if (!target.alive) return;
  target.hp = Math.max(0, target.hp - amount);
  all({ t: 'hit', id: target.id, hp: target.hp, by });
  if (target.hp <= 0) { target.alive = false; all({ t: 'kill', victim: target.id, by }); }
}

function handle(p, m) {
  if (m.t === 'join') {
    if (p.joined) return;
    p.name = String(m.name || 'Player').replace(/[^\w \-]/g, '').slice(0, 14) || 'Player';
    p.joined = true;
    players.set(p.id, p);
    send(p.ws, {
      t: 'hi', id: p.id, cfg: { humanHp: C.humanHp, gillaHp: C.gillaHp },
      names: [...players.values()].map((q) => [q.id, q.name]),
    });
    all({ t: 'joined', id: p.id, name: p.name });
    if (phase === 'lobby' && players.size >= C.minPlayers) setTimeout(() => phase === 'lobby' && startRound(), 3000);
    return;
  }
  if (!p.joined || phase !== 'play' || !p.alive) return;
  const now = Date.now();

  if (m.t === 'm') {
    p.x = clamp(m.x, -C.arena, C.arena); p.z = clamp(m.z, -C.arena, C.arena);
    p.y = clamp(m.y, -3, 12);
    if (Number.isFinite(m.ry)) p.ry = m.ry;
  } else if (m.t === 'shoot' && p.role === 'human') {
    if (now - p.lastShot < C.rifleCd * 0.9) return;
    p.lastShot = now;
    const g = players.get(gillaId);
    if (!g || !g.alive || !Array.isArray(m.o) || !Array.isArray(m.d)) return;
    const [ox, oy, oz] = m.o.map(Number), [dx, dy, dz] = m.d.map(Number);
    if (![ox, oy, oz, dx, dy, dz].every(Number.isFinite)) return;
    if (Math.hypot(ox - p.x, oy - (p.y + 1.6), oz - p.z) > 3) return;
    const len = Math.hypot(dx, dy, dz) || 1;
    const d = [dx / len, dy / len, dz / len];
    const oc = [ox - g.x, oy - (g.y + 1.3), oz - g.z];
    const b = oc[0] * d[0] + oc[1] * d[1] + oc[2] * d[2];
    const cc = oc[0] ** 2 + oc[1] ** 2 + oc[2] ** 2 - C.gillaRadius ** 2;
    const disc = b * b - cc;
    if (disc >= 0 && -b - Math.sqrt(disc) <= 250 && -b + Math.sqrt(disc) >= 0) damage(g, C.rifleDmg, p.id);
  } else if (m.t === 'melee' && p.role === 'gilla') {
    if (now - p.lastMelee < C.meleeCd * 0.9) return;
    p.lastMelee = now;
    const fx = -Math.sin(p.ry), fz = -Math.cos(p.ry);
    for (const h of aliveHumans()) {
      const dx = h.x - p.x, dz = h.z - p.z, dist = Math.hypot(dx, dz);
      if (dist <= C.meleeRange && (dist < 0.8 || (dx * fx + dz * fz) / dist > 0.3)) damage(h, C.meleeDmg, p.id);
    }
  }
}

wss.on('connection', (ws) => {
  if (players.size >= C.maxPlayers) { send(ws, { t: 'full' }); ws.close(); return; }
  const p = { id: nextId++, ws, name: 'Player', joined: false, role: 'spec', alive: false, hp: 0, x: 0, y: 0, z: 0, ry: 0, lastShot: 0, lastMelee: 0 };
  ws.on('message', (raw) => { try { handle(p, JSON.parse(raw)); } catch { /* ignore bad packets */ } });
  ws.on('close', () => { if (players.delete(p.id)) all({ t: 'left', id: p.id }); });
  ws.on('error', () => ws.terminate());
});

setInterval(() => {
  if (phase === 'play') {
    const g = players.get(gillaId);
    if (!g || !g.alive) endRound('humans');
    else if (!aliveHumans().length) endRound('gilla');
    else if (Date.now() > roundEnd) endRound('gilla');
  }
  if (!players.size) return;
  all({
    t: 's', ph: phase, tl: phase === 'play' ? Math.max(0, roundEnd - Date.now()) : 0,
    p: [...players.values()].map((q) => [q.id, +q.x.toFixed(2), +q.y.toFixed(2), +q.z.toFixed(2), +q.ry.toFixed(2), q.hp, q.role[0], q.alive ? 1 : 0]),
  });
}, 50);

server.listen(PORT, () => console.log(`GILLAGUNZ listening on :${PORT}`));
