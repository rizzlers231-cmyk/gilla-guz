import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const $ = (id) => document.getElementById(id);
const ARENA = 36;
const GLB_FACES_PLUS_Z = true; // most exported models face +Z; set false if yours face -Z

// ---------- scene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b1a1a);
scene.fog = new THREE.Fog(0x0b1a1a, 15, 70);
const camera = new THREE.PerspectiveCamera(75, innerWidth / innerHeight, 0.05, 200);
camera.rotation.order = 'YXZ';
scene.add(camera);
scene.add(new THREE.HemisphereLight(0xbfe8e0, 0x1a2a28, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 0.8);
sun.position.set(10, 20, 5);
scene.add(sun);
addEventListener('resize', () => {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});

// ---------- assets (any missing model falls back to a simple placeholder) ----------
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const load = (n) => loader.loadAsync(`assets/models/${n}.glb`).then((g) => g.scene).catch(() => null);
const [labM, gillaM, humanM, rifleM] = await Promise.all(['lab', 'gilla', 'human', 'ksr28'].map(load));

function fit(src, size, byMax = false) {
  const m = cloneSkinned(src);
  const b = new THREE.Box3().setFromObject(m), s = b.getSize(new THREE.Vector3());
  m.scale.multiplyScalar(size / (byMax ? Math.max(s.x, s.y, s.z) : s.y));
  b.setFromObject(m);
  const c = b.getCenter(new THREE.Vector3());
  m.position.set(-c.x, -b.min.y, -c.z);
  const inner = new THREE.Group(); inner.add(m);
  if (GLB_FACES_PLUS_Z) inner.rotation.y = Math.PI;
  const g = new THREE.Group(); g.add(inner);
  return g;
}
const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
const box = (w, h, d, c, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(c)); m.position.set(x, y, z); return m; };

function makeAvatar(role) {
  if (role === 'gilla' && gillaM) return fit(gillaM, 2.6);
  if (role !== 'gilla' && humanM) return fit(humanM, 1.8);
  const g = new THREE.Group();
  if (role === 'gilla') {
    g.add(box(1.8, 1.7, 1.1, 0x3d4a3a, 0, 1.5, 0), box(1, 0.8, 0.9, 0x2e3a2c, 0, 2.7, -0.1),
      box(0.5, 1.8, 0.5, 0x3d4a3a, -1.15, 1.3, 0), box(0.5, 1.8, 0.5, 0x3d4a3a, 1.15, 1.3, 0),
      box(0.2, 0.15, 0.1, 0xff3322, -0.25, 2.75, -0.58), box(0.2, 0.15, 0.1, 0xff3322, 0.25, 2.75, -0.58));
  } else {
    g.add(box(0.7, 1.0, 0.4, 0x2a9d8f, 0, 1.0, 0), box(0.4, 0.4, 0.4, 0xe3c9a8, 0, 1.7, 0),
      box(0.3, 0.6, 0.3, 0x24323a, -0.18, 0.3, 0), box(0.3, 0.6, 0.3, 0x24323a, 0.18, 0.3, 0));
  }
  return g;
}

// Swimmable pool, carved into the placeholder floor. Disabled when a real lab model is loaded (tell me where its water goes).
const POOL = labM ? null : { x0: -20, x1: -8, z0: 3, z1: 17, depth: 2.5 };
const WATER_Y = -0.3;
const inPool = (x, z, m = 0) => !!POOL && x > POOL.x0 - m && x < POOL.x1 + m && z > POOL.z0 - m && z < POOL.z1 + m;

// ---------- lab map ----------
const crates = [];
if (labM) {
  scene.add(fit(labM, 12, true)); // adjust scale/placement here once the real lab GLB is in
} else {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d'); x.fillStyle = '#16302f'; x.fillRect(0, 0, 128, 128);
  x.strokeStyle = '#2a9d8f'; x.lineWidth = 3; x.strokeRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(1 / 3, 1 / 3);
  const fs = new THREE.Shape(); // shape y = -world z (rotated flat below)
  fs.moveTo(-ARENA, -ARENA); fs.lineTo(ARENA, -ARENA); fs.lineTo(ARENA, ARENA); fs.lineTo(-ARENA, ARENA); fs.closePath();
  if (POOL) {
    const h = new THREE.Path();
    h.moveTo(POOL.x0, -POOL.z0); h.lineTo(POOL.x0, -POOL.z1); h.lineTo(POOL.x1, -POOL.z1); h.lineTo(POOL.x1, -POOL.z0); h.closePath();
    fs.holes.push(h);
  }
  const floor = new THREE.Mesh(new THREE.ShapeGeometry(fs), new THREE.MeshStandardMaterial({ map: tex }));
  floor.rotation.x = -Math.PI / 2; scene.add(floor);
  if (POOL) {
    const w = POOL.x1 - POOL.x0, d = POOL.z1 - POOL.z0, cx = (POOL.x0 + POOL.x1) / 2, cz = (POOL.z0 + POOL.z1) / 2;
    const basin = new THREE.Mesh(new THREE.BoxGeometry(w, POOL.depth, d), new THREE.MeshStandardMaterial({ color: 0x244f4c, side: THREE.BackSide }));
    basin.position.set(cx, -POOL.depth / 2, cz); scene.add(basin);
    const water = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshStandardMaterial({ color: 0x2a9d8f, transparent: true, opacity: 0.55, depthWrite: false, side: THREE.DoubleSide }));
    water.rotation.x = -Math.PI / 2; water.position.set(cx, WATER_Y, cz); scene.add(water);
  }
  const wallM = mat(0x1d3b3a);
  for (const [px, pz, w, d] of [[0, -ARENA, ARENA * 2, 1], [0, ARENA, ARENA * 2, 1], [-ARENA, 0, 1, ARENA * 2], [ARENA, 0, 1, ARENA * 2]]) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(w, 7, d), wallM); wall.position.set(px, 3.5, pz); scene.add(wall);
  }
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 16; i++) {
    const w = 1.5 + rnd() * 2.5, d = 1.5 + rnd() * 2.5, h = 1 + rnd() * 2;
    const cx = (rnd() * 2 - 1) * 28, cz = (rnd() * 2 - 1) * 28;
    if (Math.hypot(cx, cz) < 5 || inPool(cx, cz, 3)) continue;
    crates.push({ x: cx, z: cz, w, d, h });
    const m = box(w, h, d, i % 3 ? 0x5a6b62 : 0x8a5a2b, cx, h / 2, cz); scene.add(m);
  }
}

// ---------- state ----------
const me = { id: 0, role: 'spec', alive: false, hp: 0, pos: new THREE.Vector3(), vy: 0, yaw: 0, pitch: 0, ground: true, lastFire: 0 };
const remotes = new Map(), names = new Map();
let GORE = true, phase = 'lobby', timeLeft = 0, count = 0, overText = '', cfg = { humanHp: 100, gillaHp: 400 }, joined = false, kick = 0;
const keys = new Set();

const rifle = new THREE.Group();
if (rifleM) rifle.add(fit(rifleM, 0.9, true));
else { rifle.add(box(0.07, 0.09, 0.9, 0x20262a, 0, 0, 0), box(0.06, 0.06, 0.22, 0x111, 0, 0.09, -0.05)); }
rifle.position.set(0.25, -0.22, -0.5);
camera.add(rifle);

// ---------- gore (client-side effects only) ----------
const cube = new THREE.BoxGeometry(1, 1, 1), disc = new THREE.CircleGeometry(1, 12);
const bloodMat = new THREE.MeshBasicMaterial({ color: 0xb01818 });
const decalMat = new THREE.MeshBasicMaterial({ color: 0x5a0a0a, transparent: true, opacity: 0.85, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
const particles = [], decals = [], pools = [];
const rv = (k) => new THREE.Vector3((Math.random() - 0.5) * k, 0, (Math.random() - 0.5) * k);

function splat(x, z, r) {
  if (inPool(x, z) || Math.abs(x) > ARENA || Math.abs(z) > ARENA) return null;
  const m = new THREE.Mesh(disc, decalMat);
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.02 + Math.random() * 0.004, z); m.scale.setScalar(r);
  scene.add(m); decals.push(m);
  if (decals.length > 150) scene.remove(decals.shift());
  return m;
}
function spawnP(at, v, s, gib, mat) {
  const m = new THREE.Mesh(cube, mat || bloodMat); m.position.copy(at); m.scale.setScalar(s); scene.add(m);
  particles.push({ m, v, s, gib, life: gib ? 10 : 1.6, spin: new THREE.Vector3(Math.random() * 8, 0, Math.random() * 8) });
  if (particles.length > 450) scene.remove(particles.shift().m);
}
function burst(at, n, speed) {
  for (let i = 0; i < n; i++) spawnP(at, rv(speed * 2).setY(Math.random() * speed * 0.8 + 1), 0.05 + Math.random() * 0.07, false);
}
function gibs(at, colors, size) {
  for (let i = 0; i < 8; i++) spawnP(at, rv(9).setY(4 + Math.random() * 4), size * (0.5 + Math.random()), true, mat(colors[i % colors.length]));
}
function bleed(id, kill) {
  const r = id === me.id ? me : remotes.get(id); if (!r) return;
  const p = id === me.id ? me.pos : r.group.position, big = r.role === 'gilla';
  const at = new THREE.Vector3(p.x, p.y + (big ? 1.7 : 1.2), p.z);
  burst(at, kill ? 70 : 14, kill ? 6 : 4);
  if (kill) {
    gibs(at, big ? [0x3d4a3a, 0x2e3a2c, 0x6b1010] : [0x2a9d8f, 0xe3c9a8, 0x24323a, 0x6b1010], big ? 0.45 : 0.2);
    const m = splat(p.x, p.z, 0.1); if (m) pools.push({ m, t: 0, size: big ? 2 : 1.2 });
  }
}
function clearGore() {
  for (const p of particles) scene.remove(p.m);
  for (const d of decals) scene.remove(d);
  particles.length = decals.length = pools.length = 0;
}
function fx(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i], pos = p.m.position, inP = inPool(pos.x, pos.z);
    p.life -= dt;
    if (inP && pos.y < WATER_Y) { p.v.multiplyScalar(1 - 3 * dt); p.v.y = -1.2; } else p.v.y -= 18 * dt;
    pos.addScaledVector(p.v, dt);
    let dead = p.life <= 0;
    if (p.gib) {
      p.m.rotation.x += p.spin.x * dt; p.m.rotation.z += p.spin.z * dt;
      const floor = (inP ? -POOL.depth : 0) + p.s / 2;
      if (pos.y <= floor) {
        pos.y = floor; p.v.x *= 0.6; p.v.z *= 0.6; p.spin.multiplyScalar(0.5);
        if (!inP) { if (Math.abs(p.v.y) > 1) splat(pos.x, pos.z, 0.15 + Math.random() * 0.2); p.v.y = -p.v.y * 0.35; } else p.v.y = 0;
      }
    } else if (inP ? pos.y < WATER_Y : pos.y <= 0.02) {
      if (!inP && Math.random() < 0.3) splat(pos.x, pos.z, 0.08 + Math.random() * 0.15);
      dead = true;
    }
    if (dead) { scene.remove(p.m); particles.splice(i, 1); }
  }
  for (const q of pools) { q.t += dt; q.m.scale.setScalar(0.1 + q.size * Math.min(1, q.t / 2.5)); }
}

// <corpse>
// Dead players become a tumbling body: knocked away from the killer, falls over, slides with friction,
// and gets shoved by anyone who walks into it. Simulated on each client (cosmetic, not synced between players).
function knock(victimId, byId) {
  const r = remotes.get(victimId); if (!r) return;
  const k = byId === me.id ? me : remotes.get(byId);
  const kp = k ? (k === me ? me.pos : k.group.position) : null;
  let dx = Math.random() - 0.5, dz = Math.random() - 0.5, v = 1.5;
  if (kp) { dx = r.target.x - kp.x; dz = r.target.z - kp.z; v = (k === me ? me.role : k.role) === 'gilla' ? 7 : 4; }
  const l = Math.hypot(dx, dz) || 1;
  r.knock = { dx: dx / l, dz: dz / l, v };
}
function corpseStep(r, dt, pushers) {
  const big = r.role === 'gilla', len = big ? 2.4 : 1.7, rad = big ? 0.9 : 0.4;
  let b = r.body;
  if (!b) {
    const k = r.knock || { dx: 0, dz: 1, v: 0 };
    b = r.body = { x: r.target.x, z: r.target.z, y: r.target.y, vx: k.dx * k.v, vz: k.dz * k.v, tilt: 0, tv: 1.5, yaw: Math.atan2(k.dz, -k.dx) };
  }
  b.tv += 14 * dt; b.tilt = Math.min(Math.PI / 2, b.tilt + b.tv * dt);
  const drag = Math.exp(-2.5 * dt); b.vx *= drag; b.vz *= drag;
  b.x += b.vx * dt; b.z += b.vz * dt;
  const hx = -Math.cos(b.yaw), hz = Math.sin(b.yaw), L = len * Math.sin(b.tilt);
  for (const q of pushers) {
    const t = Math.max(0, Math.min(L, (q.x - b.x) * hx + (q.z - b.z) * hz));
    const cx = b.x + hx * t, cz = b.z + hz * t;
    let nx = cx - q.x, nz = cz - q.z; const dist = Math.hypot(nx, nz), min = rad + q.rad;
    if (dist < min) {
      if (dist < 1e-4) { nx = hx; nz = hz; } else { nx /= dist; nz /= dist; }
      const into = q.vx * nx + q.vz * nz;
      if (into > 0) { b.vx += (nx * into - b.vx) * 0.6; b.vz += (nz * into - b.vz) * 0.6; }
      const o = min - dist; b.x += nx * o; b.z += nz * o;
    }
  }
  for (const c of crates) {
    const mx = b.x + hx * L / 2, mz = b.z + hz * L / 2;
    const ox = c.w / 2 + 0.3 - Math.abs(mx - c.x), oz = c.d / 2 + 0.3 - Math.abs(mz - c.z);
    if (ox > 0 && oz > 0) { if (ox < oz) { b.x += Math.sign(mx - c.x) * ox; b.vx = 0; } else { b.z += Math.sign(mz - c.z) * oz; b.vz = 0; } }
  }
  b.x = Math.max(-ARENA + 1, Math.min(ARENA - 1, b.x)); b.z = Math.max(-ARENA + 1, Math.min(ARENA - 1, b.z));
  b.y += ((inPool(b.x, b.z) ? -POOL.depth : 0) - b.y) * Math.min(1, 6 * dt);
  r.group.position.set(b.x, b.y + Math.sin(b.tilt) * (big ? 0.9 : 0.3), b.z);
  r.group.rotation.set(0, b.yaw, b.tilt);
}
// </corpse>

// ---------- network ----------
let ws;
function connect(name) {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
  ws.onopen = () => ws.send(JSON.stringify({ t: 'join', name }));
  ws.onclose = () => { if (joined) { $('status').textContent = 'Disconnected. Reload to rejoin.'; $('status').hidden = false; } else { $('err').textContent = 'Could not reach the server. Try again.'; } };
  ws.onmessage = (e) => onMsg(JSON.parse(e.data));
}
const tx = (m) => ws && ws.readyState === 1 && ws.send(JSON.stringify(m));
const nm = (id) => names.get(id) || 'Someone';
const feed = (text) => { const d = document.createElement('div'); d.textContent = text; $('feed').append(d); setTimeout(() => d.remove(), 5000); };

function onMsg(m) {
  switch (m.t) {
    case 'hi': me.id = m.id; cfg = m.cfg; m.names.forEach(([i, n]) => names.set(i, n)); joined = true;
      $('menu').hidden = true; for (const id of ['status', 'timer', 'cross', 'bar']) $(id).hidden = false; $('hint').hidden = false; break;
    case 'full': $('err').textContent = 'Match is full (12 players).'; break;
    case 'joined': names.set(m.id, m.name); feed(`${m.name} joined`); break;
    case 'left': feed(`${nm(m.id)} left`); break;
    case 'round': {
      clearGore();
      const s = m.spawns.find((a) => a[0] === me.id);
      if (s) { me.pos.set(s[1], 0, s[2]); me.yaw = Math.atan2(s[1], s[2]); me.pitch = 0; me.vy = 0; }
      feed(m.gilla === me.id ? 'You are the gilla!' : `${nm(m.gilla)} is the gilla`); break;
    }
    case 'over': overText = m.winner === 'humans' ? 'The gilla is down. Humans win.' : 'The gilla wins.'; break;
    case 'hit': if (m.by === me.id) { $('cross').classList.add('hit'); setTimeout(() => $('cross').classList.remove('hit'), 150); }
      if (GORE) bleed(m.id, false); break;
    case 'kill': feed(`${nm(m.by)} took out ${nm(m.victim)}`); knock(m.victim, m.by); if (GORE) bleed(m.victim, true); break;
    case 's': onSnap(m); break;
  }
}

function onSnap(m) {
  phase = m.ph; timeLeft = m.tl; count = m.p.length;
  const seen = new Set();
  for (const [id, x, y, z, ry, hp, rc, al] of m.p) {
    seen.add(id);
    const role = rc === 'g' ? 'gilla' : rc === 'h' ? 'human' : 'spec';
    if (id === me.id) {
      if (hp < me.hp && phase === 'play') { $('flash').style.opacity = 1; setTimeout(() => ($('flash').style.opacity = 0), 120); }
      me.hp = hp; me.role = role; me.alive = !!al; continue;
    }
    let r = remotes.get(id);
    if (!r || r.role !== role) {
      if (r) scene.remove(r.group);
      r = { role, group: makeAvatar(role), target: new THREE.Vector3(), ry };
      r.group.position.set(x, y, z); scene.add(r.group); remotes.set(id, r);
    }
    r.target.set(x, y, z); r.ry = ry;
    const wasDead = !!r.dead; r.dead = !al && role !== 'spec'; r.group.visible = role !== 'spec';
    if (wasDead && !r.dead) { r.body = null; r.knock = null; r.group.position.copy(r.target); r.group.rotation.set(0, ry, 0); }
  }
  for (const [id, r] of remotes) if (!seen.has(id)) { scene.remove(r.group); remotes.delete(id); }
  hud();
}

function hud() {
  const max = me.role === 'gilla' ? cfg.gillaHp : cfg.humanHp;
  $('fill').style.width = Math.max(0, (me.hp / max) * 100) + '%';
  $('bar').classList.toggle('gilla', me.role === 'gilla');
  rifle.visible = me.alive && me.role === 'human';
  const s = $('status');
  if (phase === 'lobby') s.textContent = `Waiting for players (${count}/2)`;
  else if (phase === 'over') s.textContent = overText;
  else if (!me.alive) s.textContent = 'You are out. Next round starts soon.';
  else s.textContent = me.role === 'gilla' ? 'You are the gilla. Hunt them down.' : 'Bring down the gilla.';
  const t = Math.ceil(timeLeft / 1000);
  $('timer').textContent = phase === 'play' ? `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}` : '';
}

// ---------- input ----------
$('go').onclick = () => { $('err').textContent = ''; GORE = $('gore').checked; connect($('name').value.trim()); renderer.domElement.requestPointerLock?.(); };
$('name').onkeydown = (e) => e.key === 'Enter' && $('go').click();
renderer.domElement.addEventListener('click', () => !document.pointerLockElement && joined && renderer.domElement.requestPointerLock());
document.addEventListener('pointerlockchange', () => { $('hint').hidden = !joined || !!document.pointerLockElement; });
addEventListener('keydown', (e) => keys.add(e.code));
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('mousemove', (e) => {
  if (!document.pointerLockElement) return;
  me.yaw -= e.movementX * 0.0022;
  me.pitch = Math.max(-1.45, Math.min(1.45, me.pitch - e.movementY * 0.0022));
});
addEventListener('mousedown', () => {
  if (!document.pointerLockElement || !me.alive || phase !== 'play') return;
  const now = performance.now();
  if (me.role === 'human' && now - me.lastFire > 1000) {
    me.lastFire = now; kick = 0.12;
    const o = camera.position.clone(), d = camera.getWorldDirection(new THREE.Vector3());
    tx({ t: 'shoot', o: o.toArray(), d: d.toArray() });
    const g = new THREE.BufferGeometry().setFromPoints([o.clone().addScaledVector(d, 0.9).add(new THREE.Vector3(0, -0.15, 0)), o.clone().addScaledVector(d, 80)]);
    const l = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xfff2b0 })); scene.add(l);
    setTimeout(() => { scene.remove(l); g.dispose(); }, 90);
  } else if (me.role === 'gilla' && now - me.lastFire > 600) {
    me.lastFire = now; kick = 0.3; tx({ t: 'melee' });
  }
});

// ---------- game loop ----------
function step(dt) {
  me.vx = me.vz = 0;
  if (me.alive && phase === 'play' && document.pointerLockElement) {
    const g = me.role === 'gilla', ox = me.pos.x, oz = me.pos.z;
    const speed = (g ? 7.5 : keys.has('ShiftLeft') ? 9 : 6) * (inPool(me.pos.x, me.pos.z) && me.pos.y < WATER_Y ? 0.55 : 1);
    const f = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0), r = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
    const len = Math.hypot(f, r) || 1;
    me.pos.x += ((-Math.sin(me.yaw) * f + Math.cos(me.yaw) * r) / len) * speed * dt;
    me.pos.z += ((-Math.cos(me.yaw) * f - Math.sin(me.yaw) * r) / len) * speed * dt;
    me.pos.x = Math.max(-ARENA + 0.6, Math.min(ARENA - 0.6, me.pos.x));
    me.pos.z = Math.max(-ARENA + 0.6, Math.min(ARENA - 0.6, me.pos.z));
    let floor = inPool(me.pos.x, me.pos.z) ? -POOL.depth : 0;
    const wet = !!POOL && inPool(me.pos.x, me.pos.z) && me.pos.y < WATER_Y;
    for (const c of crates) {
      const ox = c.w / 2 + 0.4 - Math.abs(me.pos.x - c.x), oz = c.d / 2 + 0.4 - Math.abs(me.pos.z - c.z);
      if (ox > 0 && oz > 0) {
        if (me.pos.y >= c.h - 0.25) floor = Math.max(floor, c.h);
        else if (ox < oz) me.pos.x += Math.sign(me.pos.x - c.x) * ox;
        else me.pos.z += Math.sign(me.pos.z - c.z) * oz;
      }
    }
    if (wet) {
      me.vy += ((keys.has('Space') ? 3.5 : -1.2) - me.vy) * Math.min(1, 6 * dt);
      if (keys.has('Space') && me.pos.y > WATER_Y - 0.35) me.vy = 7; // hop out at the surface
      me.ground = false;
    } else {
      if (me.ground && keys.has('Space')) { me.vy = g ? 10 : 8; me.ground = false; }
      me.vy -= 22 * dt;
    }
    me.pos.y += me.vy * dt;
    if (me.pos.y <= floor) { me.pos.y = floor; me.vy = 0; me.ground = true; } else me.ground = false;
    me.vx = (me.pos.x - ox) / dt; me.vz = (me.pos.z - oz) / dt;
  }
}

let acc = 0, last = performance.now();
renderer.setAnimationLoop((now) => {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  step(dt);
  acc += dt;
  if (acc >= 0.05) { acc = 0; if (joined) tx({ t: 'm', x: me.pos.x, y: me.pos.y, z: me.pos.z, ry: me.yaw }); }
  const pushers = [];
  if (me.alive && phase === 'play') pushers.push({ x: me.pos.x, z: me.pos.z, vx: me.vx, vz: me.vz, rad: me.role === 'gilla' ? 0.9 : 0.4 });
  for (const r of remotes.values()) {
    if (r.dead) continue;
    const ox = r.group.position.x, oz = r.group.position.z;
    r.group.position.lerp(r.target, 1 - Math.exp(-12 * dt));
    const d = ((r.ry - r.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    r.group.rotation.y += d * Math.min(1, 12 * dt);
    r.group.rotation.z = 0;
    if (r.group.visible) pushers.push({ x: r.group.position.x, z: r.group.position.z, vx: (r.group.position.x - ox) / (dt || 0.016), vz: (r.group.position.z - oz) / (dt || 0.016), rad: r.role === 'gilla' ? 0.9 : 0.4 });
  }
  for (const r of remotes.values()) if (r.dead) corpseStep(r, dt, pushers);
  kick = Math.max(0, kick - dt * 0.8);
  rifle.position.z = -0.5 + kick;
  fx(dt);
  const down = joined && !me.alive && me.role !== 'spec';
  camera.position.set(me.pos.x, me.pos.y + (down ? 0.4 : me.role === 'gilla' ? 2.3 : 1.6), me.pos.z);
  camera.rotation.set(me.pitch + kick * 0.3, me.yaw, down ? 0.7 : 0);
  const under = inPool(me.pos.x, me.pos.z) && camera.position.y < WATER_Y;
  scene.fog.color.set(under ? 0x0e4d52 : 0x0b1a1a); scene.background.set(under ? 0x0e4d52 : 0x0b1a1a);
  scene.fog.near = under ? 0.1 : 15; scene.fog.far = under ? 14 : 70;
  renderer.render(scene, camera);
});
