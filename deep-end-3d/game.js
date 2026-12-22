{
const S = self.Sim, T = self.THREE, { ROOM: R, DT } = S, $ = id => document.getElementById(id);
const cv = $('c'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const INK = 0x05343c, YOU = 0xffd21f, BOT = 0xff7eb6, BALL = 0xe8331c;

// ---------- settings ----------
const set = { cfg: { ...S.PRESETS.hybrid }, preset: 'hybrid', level: 'easy', preview: true, sound: true, sens: 1, fov: 75 };
const ABOUT = {
  hybrid: 'Homing ball, bendable shots, and a freeze that grows with speed.',
  rocket: 'Close to TF2 Dodgeball: faster, sharper homing and almost no freeze.',
  wild: 'Loose homing and a long freeze, for huge curves and mind games.',
};
const TUNE = [['start', 'Starting speed (m/s)', 6, 30, 0.5], ['gain', 'Speed added per hit', 0, 6, 0.1], ['turn', 'Homing strength', 0.4, 6, 0.1],
  ['turnGain', 'Homing added per hit', 0, 1, 0.02], ['pause', 'Longest freeze (seconds)', 0, 1.5, 0.02]];
const VIEW = [['sens', 'Look sensitivity', 0.2, 3, 0.05], ['fov', 'Field of view', 55, 105, 1]];
const num = (v, lo, hi, old) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : old;
function adopt(o) {
  if (!o || typeof o !== 'object') return;
  for (const [k, , lo, hi] of TUNE) set.cfg[k] = num(o.cfg?.[k], lo, hi, set.cfg[k]);
  for (const [k, , lo, hi] of VIEW) set[k] = num(o[k], lo, hi, set[k]);
  if (o.preset === '' || Object.hasOwn(S.PRESETS, o.preset)) set.preset = o.preset;
  if (Object.hasOwn(S.LEVELS, o.level)) set.level = o.level;
  for (const k of ['preview', 'sound']) if (typeof o[k] === 'boolean') set[k] = o[k];
}
try { adopt(JSON.parse(localStorage.getItem('deep-end-3d'))); } catch {}
const save = () => { try { localStorage.setItem('deep-end-3d', JSON.stringify(set)); } catch {} };
const slider = ([k, n, lo, hi, st]) => `<label class="s" for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${lo}" max="${hi}" step="${st}"></label>`;
$('sliders').innerHTML = TUNE.map(slider).join(''); $('view').innerHTML = VIEW.map(slider).join('');
$('levels').innerHTML = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([k, n]) => `<button data-l="${k}">${n}</button>`).join('');
$('presets').innerHTML = [['hybrid', 'Hybrid'], ['rocket', 'Rocket'], ['wild', 'Wild curves']].map(([k, n]) => `<button data-p="${k}">${n}</button>`).join('');
function show() {
  for (const [k] of TUNE) { $('t-' + k).value = set.cfg[k]; $('o-' + k).textContent = +set.cfg[k].toFixed(2); }
  for (const [k] of VIEW) { $('t-' + k).value = set[k]; $('o-' + k).textContent = +set[k].toFixed(2); }
  document.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === set.level));
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === set.preset));
  $('about').textContent = ABOUT[set.preset] || 'Your own mix.';
  $('preview').checked = set.preview; $('sound').checked = set.sound;
}
for (const [k] of TUNE) $('t-' + k).addEventListener('input', e => { set.cfg[k] = +e.target.value; set.preset = ''; show(); save(); });
for (const [k] of VIEW) $('t-' + k).addEventListener('input', e => { set[k] = +e.target.value; show(); save(); resize(); });
$('levels').addEventListener('click', e => { const l = e.target.dataset.l; if (l) { set.level = l; show(); save(); } });
$('presets').addEventListener('click', e => { const p = e.target.dataset.p; if (p) { Object.assign(set.cfg, S.PRESETS[p]); set.preset = p; show(); save(); } });
for (const k of ['preview', 'sound']) $(k).addEventListener('change', e => { set[k] = e.target.checked; save(); });

// ---------- sound: everything is placed left or right of where you look ----------
let ac = null;
function wake() { try { ac ??= new (self.AudioContext || self.webkitAudioContext)(); ac.resume?.().catch?.(() => {}); } catch {} }
function tone(f0, f1, dur, vol, type = 'square', at = null) {
  if (!ac || !set.sound || ac.state !== 'running') return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  let gain = vol, out = v;
  if (at) {
    const d = S.sub(at, S.eye(g.p[0])), l = S.len(d) || 1;
    gain *= 1 / (1 + l * 0.08);
    if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, (d.x * Math.cos(yaw) - d.z * Math.sin(yaw)) / l)); v.connect(p); out = p; }
  }
  v.gain.setValueAtTime(gain, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v); out.connect(ac.destination); o.start(t); o.stop(t + dur);
}

// ---------- state ----------
let g = S.create(set.cfg), mem = {}, mode = 'menu', yaw = 0, pitch = 0;   // mode: menu | play | paused
let locked = false, everLocked = false, shake = 0, beep = 0, sayT = 0, hurt = 0, swingT = 9;
const keys = {}, press = { jump: false, swing: false, dash: false };

// ---------- 3D scene ----------
let gl;
try { gl = new T.WebGLRenderer({ canvas: cv, antialias: true }); }
catch { menu('3D is off', 'This browser could not start WebGL. Turn on hardware acceleration, or try another browser.', 'Try again'); }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(75, 1, 0.05, 200);
cam.rotation.order = 'YXZ'; scene.add(cam);
scene.background = new T.Color(0x8fdcf2); scene.fog = new T.Fog(0x8fdcf2, 60, 150);
scene.add(new T.HemisphereLight(0xffffff, 0xc4ebe6, 0.8));
const sun = new T.DirectionalLight(0xfff2d8, 0.6); sun.position.set(-14, 26, 9); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 }); sun.shadow.bias = -0.0008;
scene.add(sun);
const mat = (color, o) => new T.MeshLambertMaterial({ color, ...o });
const mesh = (geo, m, parent = scene, x = 0, y = 0, z = 0) => { const k = new T.Mesh(geo, m); k.position.set(x, y, z); parent.add(k); return k; };

function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
// Tiled wall, 64 px per metre.
const tiles = (wm, hm, base, extra) => paint(wm * 64, hm * 64, (c, w, h) => {
  c.fillStyle = base; c.fillRect(0, 0, w, h);
  for (let n = 0; n < wm * hm * 1.2; n++) { c.fillStyle = Math.random() < 0.5 ? '#ffffff18' : '#0a6f7816'; c.fillRect(Math.floor(Math.random() * wm * 2) * 32, Math.floor(Math.random() * hm * 2) * 32, 32, 32); }
  c.strokeStyle = '#ffffff55'; c.lineWidth = 2; c.beginPath();
  for (let x = 0; x <= w; x += 32) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = 0; y <= h; y += 32) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
  extra?.(c, w, h);
});
const trim = (c, w) => { for (let x = 0, k = 0; x < w; x += 64, k++) { c.fillStyle = k % 2 ? '#fff' : '#e8331c'; c.fillRect(x, 0, 64, 32); } c.fillStyle = '#ffffff80'; c.fillRect(0, 96, w, 14); };
const flat = (map, w, h) => new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshLambertMaterial({ map }));
{
  const floor = flat(tiles(16, 28, '#49cbc5', (c, w, h) => {
    c.fillStyle = '#0a6f78'; for (const x of [w * 0.25, w * 0.75]) { c.fillRect(x - 22, 160, 44, h - 320); c.fillRect(x - 70, 160, 140, 40); c.fillRect(x - 70, h - 200, 140, 40); }
    c.strokeStyle = '#ffffffa0'; c.lineWidth = 16; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke();
    c.beginPath(); c.arc(w / 2, h / 2, 130, 0, 7); c.stroke();
  }), 16, 28); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
  for (const s of [-1, 1]) {
    const w = flat(tiles(28, 8, '#2fb9b6', (c, W, H) => { trim(c, W); c.fillStyle = '#ffffffc0'; c.font = '90px "Dela Gothic One", sans-serif'; c.textAlign = 'center'; for (const x of [0.2, 0.8]) c.fillText('8 m', W * x, 260); }), 28, 8);
    w.position.set(s * R.x, 4, 0); w.rotation.y = -s * Math.PI / 2; w.receiveShadow = true; scene.add(w);
  }
  // deck round the pool
  const deck = mat(0xf7fffe), rim = [[60, 26, 0, 27], [60, 26, 0, -27], [26, 28, 21, 0], [26, 28, -21, 0]];
  for (const [w, d, x, z] of rim) mesh(new T.BoxGeometry(w, 0.4, d), deck, scene, x, 8.2, z);
  // ladders, umbrellas and palms seen from the bottom of the pool
  const steel = mat(0xeafffd);
  for (const s of [-1, 1]) for (const z of [0, 0.8]) { const p = mesh(new T.CylinderGeometry(0.06, 0.06, 6, 8), steel, scene, s * 7.8, 6.2, s * 9 + z); p.castShadow = true; }
  for (const s of [-1, 1]) for (let y = 3.6; y < 8.6; y += 0.6) { const p = mesh(new T.CylinderGeometry(0.05, 0.05, 0.8, 6), steel, scene, s * 7.8, y, s * 9 + 0.4); p.rotation.x = Math.PI / 2; }
  for (const [x, z, col] of [[-11, -8, BALL], [11.5, -3, YOU], [-11.5, 6, YOU], [11, 9, BALL], [-4, -17.5, BOT], [5, 17.5, BOT]]) {
    mesh(new T.CylinderGeometry(0.08, 0.08, 4, 6), steel, scene, x, 10.4, z);
    const top = mesh(new T.ConeGeometry(2.6, 1.1, 8), mat(col, { flatShading: true }), scene, x, 12.6, z); top.castShadow = true;
  }
  const trunk = mat(0x9a6a3c), leaf = mat(0x2f9a55, { side: T.DoubleSide, flatShading: true });
  for (const [x, z, h] of [[-15, -14, 9], [14, -17, 11], [16, 5, 9], [-16, 14, 10], [4, -22, 12]]) {
    const t = mesh(new T.CylinderGeometry(0.22, 0.38, h, 7), trunk, scene, x, 8 + h / 2, z); t.rotation.z = 0.06 * Math.sign(-x);
    for (let k = 0; k < 8; k++) { const f = new T.Group(); f.position.set(x, 8 + h, z); f.rotation.y = k * Math.PI / 4; scene.add(f); const l = mesh(new T.ConeGeometry(0.55, 4, 4), leaf, f, 0, -0.5, 1.7); l.rotation.x = Math.PI / 2 + 0.45; l.scale.z = 0.18; }
  }
  const cloud = new T.MeshBasicMaterial({ color: 0xffffff, fog: false });
  for (const [x, y, z, s] of [[-30, 42, -60, 6], [26, 50, -70, 8], [50, 44, 30, 7], [-52, 48, 34, 8], [10, 46, 70, 7]]) for (const [a, b, k] of [[0, 0, 1], [1.1, -0.2, 0.7], [-1.1, -0.25, 0.75]]) mesh(new T.SphereGeometry(s * k, 12, 8), cloud, scene, x + a * s, y + b * s, z).scale.y = 0.55;
  mesh(new T.SphereGeometry(7, 20, 14), new T.MeshBasicMaterial({ color: 0xfff3b0, fog: false }), scene, -56, 88, 36);
}
// End walls carry the live speed, painted on the tiles.
const board = document.createElement('canvas'); board.width = 1024; board.height = 512;
const ends = tiles(16, 8, '#38c1bd', (c, w) => trim(c, w)), endBase = ends.image;
const boardTex = new T.CanvasTexture(board); boardTex.encoding = T.sRGBEncoding;
for (const s of [-1, 1]) { const w = flat(boardTex, 16, 8); w.position.set(0, 4, s * R.z); if (s > 0) w.rotation.y = Math.PI; w.receiveShadow = true; scene.add(w); }
function paintBoard() {
  const c = board.getContext('2d'); c.drawImage(endBase, 0, 0, 1024, 512); c.textAlign = 'center'; c.fillStyle = '#ffffffd8';
  c.font = '170px "Dela Gothic One", Rubik, sans-serif'; c.fillText(kmh(), 512, 300); boardTex.needsUpdate = true;
}
const kmh = () => Math.round(g.ball.speed * 3.6);

// ball, trail, landing shadow, predicted path
const ball = mesh(new T.SphereGeometry(S.BALL_R, 24, 16), mat(BALL, { emissive: 0x7a1206 })); ball.castShadow = true;
const shell = mesh(new T.SphereGeometry(S.BALL_R * 1.14, 24, 16), new T.MeshBasicMaterial({ color: INK, side: T.BackSide }), ball);
const band = mesh(new T.TorusGeometry(S.BALL_R, 0.05, 8, 28), mat(0xffffff), ball);
const under = mesh(new T.CircleGeometry(0.5, 24), new T.MeshBasicMaterial({ color: INK, transparent: true, opacity: 0.45, depthWrite: false })); under.rotation.x = -Math.PI / 2; under.position.y = 0.02;
const fade = (n, r, col) => Array.from({ length: n }, () => { const m = mesh(new T.SphereGeometry(r, 10, 8), new T.MeshBasicMaterial({ color: col, transparent: true, depthWrite: false })); m.visible = false; return m; });
const trail = fade(18, S.BALL_R, BALL), dots = fade(26, 0.11, 0xffffff), bits = fade(60, 0.12, 0xffffff).map(m => ({ m, v: new T.Vector3(), t: 9, life: 1 }));
let tail = [], bitN = 0;
const halo = mesh(new T.TorusGeometry(0.62, 0.025, 8, 48), new T.MeshBasicMaterial({ color: 0xffffff }));
const pointer = new T.Group(); scene.add(pointer);
{ const m = new T.MeshBasicMaterial({ color: BOT }); mesh(new T.CylinderGeometry(0.07, 0.07, 0.9, 8), m, pointer, 0, 0, -0.95).rotation.x = Math.PI / 2; mesh(new T.ConeGeometry(0.22, 0.45, 12), m, pointer, 0, 0, -1.6).rotation.x = -Math.PI / 2; }

function burst(at, n, col, v) { for (let k = 0; k < n; k++) { const b = bits[bitN++ % bits.length]; b.m.position.set(at.x, at.y, at.z); b.m.material.color.setHex(col); b.v.randomDirection().multiplyScalar(v * (0.3 + Math.random())); b.t = 0; b.life = 0.3 + Math.random() * 0.4; } }

// kickboard, used in the bot's hand and in yours
function board3(parent, col) {
  const s = new T.Shape(); s.moveTo(-0.2, 0); s.lineTo(0.2, 0); s.lineTo(0.2, 0.42); s.quadraticCurveTo(0.2, 0.64, 0, 0.64); s.quadraticCurveTo(-0.2, 0.64, -0.2, 0.42);
  const k = mesh(new T.ExtrudeGeometry(s, { depth: 0.05, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }), mat(0xffffff), parent); k.castShadow = true;
  mesh(new T.BoxGeometry(0.42, 0.09, 0.09), mat(col), k, 0, 0.16, 0.025); return k;
}
const SKIN = 0xa8623a, foe = new T.Group(); scene.add(foe);
const body = new T.Group(); foe.add(body);
const parts = {};
{
  const suit = mat(BOT, { emissive: 0x6a1f40 }), dark = mat(0xb3245f, { emissive: 0x3a0a1e }), skin = mat(SKIN), add = (geo, m, p, x, y, z) => { const k = mesh(geo, m, p, x, y, z); k.castShadow = true; return k; };
  add(new T.CapsuleGeometry(0.27, 0.36, 6, 16), suit, body, 0, 1.02, 0); add(new T.CylinderGeometry(0.275, 0.255, 0.2, 16), dark, body, 0, 0.8, 0);
  const head = parts.head = new T.Group(); head.position.y = 1.55; body.add(head);
  add(new T.SphereGeometry(0.25, 20, 14), skin, head, 0, 0, 0); add(new T.SphereGeometry(0.268, 20, 10, 0, 7, 0, 1.45), suit, head, 0, 0.02, 0.01);
  for (const x of [-0.1, 0.1]) { const e = add(new T.CylinderGeometry(0.085, 0.085, 0.08, 14), mat(0xffffff), head, x, 0.0, -0.22); e.rotation.x = Math.PI / 2; const q = add(new T.SphereGeometry(0.04, 8, 8), mat(INK), head, x, 0, -0.26); q.castShadow = false; }
  add(new T.TorusGeometry(0.255, 0.022, 6, 24), mat(INK), head, 0, 0, 0).rotation.x = Math.PI / 2;
  parts.legs = [-0.13, 0.13].map(x => { const l = new T.Group(); l.position.set(x, 0.72, 0); body.add(l); add(new T.CapsuleGeometry(0.09, 0.5, 4, 10), skin, l, 0, -0.34, 0); add(new T.BoxGeometry(0.17, 0.09, 0.32), dark, l, 0, -0.67, -0.06); return l; });
  parts.arm = new T.Group(); parts.arm.position.set(0.32, 1.25, 0); body.add(parts.arm);
  const f = add(new T.CapsuleGeometry(0.075, 0.38, 4, 10), skin, parts.arm, 0, 0, -0.22); f.rotation.x = Math.PI / 2;
  const k = board3(parts.arm, 0xb3245f); k.position.set(0, -0.05, -0.45); k.rotation.x = -0.5;
  const o = new T.Group(); o.position.set(-0.32, 1.25, 0); o.rotation.set(-0.9, 0, 0); body.add(o); add(new T.CapsuleGeometry(0.075, 0.4, 4, 10), skin, o, 0, -0.24, 0);
}
const mark = mesh(new T.ConeGeometry(0.24, 0.42, 4), new T.MeshBasicMaterial({ color: BALL }), foe, 0, 2.35, 0); mark.rotation.x = Math.PI;
// your own arm
const hand = new T.Group(); hand.scale.setScalar(0.6); cam.add(hand);
{ const f = mesh(new T.CapsuleGeometry(0.065, 0.5, 4, 10), mat(SKIN), hand, 0.05, -0.12, 0.2); f.rotation.x = Math.PI / 2 - 0.3; board3(hand, 0xe07a00).position.set(0, -0.06, -0.12); mesh(new T.SphereGeometry(0.085, 10, 8), mat(SKIN), hand, 0.03, -0.03, -0.06); }

if (gl) { gl.outputEncoding = T.sRGBEncoding; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap; }
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width || !gl) return;
  gl.setPixelRatio(Math.min(self.devicePixelRatio || 1, 1.75)); gl.setSize(r.width, r.height, false);
  cam.aspect = r.width / r.height; cam.fov = set.fov; cam.updateProjectionMatrix();
}

// ---------- menus ----------
function pips() { g.score.forEach((n, i) => { $('pips' + i).innerHTML = Array.from({ length: g.toWin }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join(''); $('pips' + i).setAttribute('aria-label', `${n} of ${g.toWin} rounds`); }); }
function menu(a, b, c) { $('msg').textContent = a; $('sub').textContent = b; $('play').textContent = c; $('over').hidden = false; }
const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };
function pause(why = 'Change the bot or the feel below, then carry on.') { if (mode !== 'play') return; mode = 'paused'; for (const k in keys) keys[k] = false; move = look = null; unlock(); menu('Paused', why, 'Resume'); }
function begin() {
  if (mode === 'menu') { g = S.create(set.cfg); mem = {}; pips(); react(); }
  mode = 'play'; press.jump = press.swing = press.dash = false; acc = 0; $('over').hidden = true; cv.focus({ preventScroll: true });
}
async function go(e) {
  if (!gl) return location.reload();
  wake();
  if (e?.pointerType === 'touch') return begin();
  // Hide and capture the mouse. If this browser refuses, the game still works with a free mouse and arrow keys.
  try { await new Promise((ok, no) => {
    const done = f => () => { document.removeEventListener('pointerlockchange', a); document.removeEventListener('pointerlockerror', b); clearTimeout(t); f(); };
    const a = done(ok), b = done(no), t = setTimeout(b, 1200);
    document.addEventListener('pointerlockchange', a); document.addEventListener('pointerlockerror', b);
    const p = cv.requestPointerLock?.(); if (p?.catch) p.catch(b); else if (!cv.requestPointerLock) b();
  }); } catch { if (everLocked) return menu(mode === 'menu' ? 'Ready' : 'Paused', 'The browser needs a second before it can take the mouse again. Click once more.', mode === 'menu' ? 'Play' : 'Resume'); }
  begin();
}
$('play').addEventListener('click', go);
$('full').addEventListener('click', () => { const p = document.fullscreenElement ? document.exitFullscreen() : $('stage').requestFullscreen?.(); if (p?.catch) p.catch(() => { $('sub').textContent = 'Full screen is not allowed here.'; }); else if (!p) $('sub').textContent = 'Full screen is not allowed here.'; });
document.addEventListener('pointerlockchange', () => { const was = locked; locked = document.pointerLockElement === cv; if (locked) everLocked = true; else if (was) pause(); });

// ---------- input ----------
const MAP = { KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down', Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'swing', ArrowLeft: 'lL', ArrowRight: 'lR', ArrowUp: 'lU', ArrowDown: 'lD' };
addEventListener('keydown', e => {
  if (mode !== 'play') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); return pause(); }
  const k = MAP[e.code]; if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
  e.preventDefault(); if (!e.repeat && k in press) press[k] = true; keys[k] = true;
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = false; });
const turn = (dx, dy, k) => { yaw = S.wrap(yaw - dx * k * set.sens); pitch = Math.max(-1.5, Math.min(1.5, pitch - dy * k * set.sens)); };
let move = null, look = null;                    // touches
document.addEventListener('mousemove', e => { if (mode === 'play' && (locked || (!everLocked && e.target === cv))) turn(Math.max(-300, Math.min(300, e.movementX)), Math.max(-300, Math.min(300, e.movementY)), 0.0022); });
cv.addEventListener('pointerdown', e => {
  if (mode !== 'play') return;
  if (e.pointerType === 'mouse') { if (!e.button) press.swing = true; return; }
  const r = cv.getBoundingClientRect(), t = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
  if (e.clientX - r.left < r.width * 0.42) move ??= t; else look ??= t;
  try { cv.setPointerCapture(e.pointerId); } catch {}
});
cv.addEventListener('pointermove', e => {
  if (move?.id === e.pointerId) { move.dx = (e.clientX - move.x) / 45; move.dy = (e.clientY - move.y) / 45; }
  if (look?.id === e.pointerId) { turn(e.clientX - look.x, e.clientY - look.y, 0.007); look.x = e.clientX; look.y = e.clientY; }
});
for (const t of ['pointerup', 'pointercancel']) cv.addEventListener(t, e => { if (move?.id === e.pointerId) move = null; if (look?.id === e.pointerId) look = null; });
cv.addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('[data-k]').forEach(b => { b.addEventListener('pointerdown', e => { e.preventDefault(); press[b.dataset.k] = true; }); b.addEventListener('contextmenu', e => e.preventDefault()); });
addEventListener('blur', () => pause()); document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function myInput() {
  const f = !!keys.up - !!keys.down - (move ? move.dy : 0), s = !!keys.right - !!keys.left + (move ? move.dx : 0);
  const i = { mx: s * Math.cos(yaw) - f * Math.sin(yaw), mz: -s * Math.sin(yaw) - f * Math.cos(yaw), yaw, pitch, jump: press.jump, swing: press.swing, dash: press.dash };
  press.jump = press.swing = press.dash = false; return i;
}

// ---------- events to feedback ----------
function say(t) { $('say').textContent = t; sayT = 1.2; }
function react() {
  for (const e of g.ev) {
    const b = g.ball, heat = Math.min(1, (b.speed - 10) / 40);
    if (e.type === 'round') { yaw = g.p[0].yaw; pitch = 0.12; tail = []; paintBoard(); }
    else if (e.type === 'hit') {
      burst(b, 12 + heat * 14 | 0, e.perfect ? 0xffffff : e.i ? BOT : YOU, 5 + heat * 6); paintBoard();
      if (!e.i) { shake = 0.05 + heat * 0.12; if (e.perfect) { say('Perfect'); sayT = 0.6; } }
      tone(170 + heat * 300, 55, 0.18, 0.28, 'square', b); tone(900 + heat * 900, 300, 0.07, 0.12, 'triangle', b);
    } else if (e.type === 'release') { tail = []; tone(300, 900 + heat * 900, 0.1, 0.12, 'sawtooth', b); }
    else if (e.type === 'serve') tone(500, 1000, 0.12, 0.14, 'square', b);
    else if (e.type === 'bounce') { burst(b, 6, 0xffffff, 3); tone(220, 130, 0.07, 0.2, 'triangle', b); }
    else if (e.type === 'swing') { if (!e.i) { swingT = 0; tone(420, 180, 0.08, 0.05, 'triangle'); } }
    else if (e.type === 'jump' && !e.i) tone(220, 400, 0.08, 0.04, 'triangle');
    else if (e.type === 'dash' && !e.i) tone(160, 520, 0.1, 0.05, 'sawtooth');
    else if (e.type === 'ko') {
      burst(S.chest(g.p[e.i]), 40, e.i ? BOT : YOU, 9); pips(); tone(320, 40, 0.5, 0.3);
      say(e.i ? 'Your point' : "Bot's point"); if (!e.i) { hurt = 1; shake = 0.25; }
    } else if (e.type === 'over') {
      mode = 'menu'; unlock();
      menu(g.score[0] > g.score[1] ? 'You win' : 'Bot wins', `${g.score[0]} to ${g.score[1]}. Longest rally ${g.best.rally} hits, top speed ${Math.round(g.best.speed * 3.6)} km/h.`, 'Play again');
    }
  }
  g.ev.length = 0;
}

// ---------- frame ----------
const v3 = new T.Vector3();
function draw(t, dt) {
  const b = g.ball, me = g.p[0], him = g.p[1], playing = g.phase !== 'ko' && g.phase !== 'over';
  // camera
  const down = me.out ? Math.min(1, g.t * 3) : 0, k = calm.matches ? 0 : shake;
  cam.position.set(me.x, me.y + S.EYE - down * 1.2, me.z);
  cam.rotation.set(pitch + (Math.random() - 0.5) * k, yaw + (Math.random() - 0.5) * k, calm.matches ? 0 : down * 1.1);
  // your kickboard
  swingT += dt; const mineHold = g.hold?.by === 0, s = mineHold ? 1 : swingT < 0.45 ? Math.sin(Math.min(1, swingT / 0.13) * Math.PI / 2) * (1 - Math.max(0, swingT - 0.13) / 0.32) : 0;
  const bob = me.ground ? Math.sin(me.run * 1.8) * 0.018 : 0;
  hand.position.set(0.46 - s * 0.3, -0.5 + bob + s * 0.04, -0.78 - s * 0.12); hand.rotation.set(-0.25 - s * 0.35, 0.25 + s * 0.25, -0.35 + s * 1.3); hand.visible = !me.out;
  // the bot
  foe.position.set(him.x, him.y, him.z); foe.rotation.y = him.yaw;
  body.rotation.x = him.out ? Math.min(1.5, g.t * 6) : 0; body.position.y = him.out ? Math.min(0.25, g.t) : Math.abs(Math.sin(him.run * 1.8)) * 0.05;
  parts.head.rotation.x = him.pitch * 0.7;
  const sp = Math.hypot(him.vx, him.vz), a = him.ground ? Math.sin(him.run * 1.8) * Math.min(0.8, sp * 0.14) : 0.5;
  parts.legs[0].rotation.x = a; parts.legs[1].rotation.x = -a;
  const hs = g.hold?.by === 1 ? 1 : him.sw >= 0 ? Math.min(1, him.sw / S.SWING_ACTIVE) : -1;
  parts.arm.rotation.set(hs < 0 ? -0.35 : him.pitch + 1.1 - hs * 1.1, hs < 0 ? 0 : -0.9 + hs * 1.2, 0);
  const chased = g.hold ? 1 - g.hold.by : b.target; mark.visible = playing && chased === 1; mark.position.y = 2.35 + Math.sin(t * 9) * 0.07; mark.rotation.y = t * 3;
  // ball
  ball.visible = under.visible = playing; ball.position.set(b.x, b.y, b.z);
  if (mode === 'play' && !g.hold) { band.rotation.x += b.speed * dt * 0.8; band.rotation.y += dt * 3; }
  under.position.set(b.x, 0.02, b.z); under.scale.setScalar(1.3 - b.y / 10);
  if (mode === 'play' && g.phase === 'live' && !g.hold) { tail.push([b.x, b.y, b.z]); if (tail.length > trail.length) tail.shift(); }
  trail.forEach((m, n) => { const q = tail[n]; m.visible = playing && !!q; if (q) { const f = n / tail.length; m.position.set(...q); m.scale.setScalar(0.25 + f * 0.7); m.material.opacity = f * 0.45; m.material.color.setHex(b.speed > 35 ? 0xffffff : BALL); } });
  // freeze: countdown ring, predicted path, bot's telegraph
  halo.visible = !!g.hold; pointer.visible = g.hold?.by === 1;
  if (g.hold) { halo.position.copy(ball.position); halo.quaternion.copy(cam.quaternion); halo.scale.setScalar(1.6 - g.hold.t / g.hold.dur * 0.85); }
  if (pointer.visible) { pointer.position.copy(ball.position); pointer.rotation.set(0, 0, 0); pointer.rotation.order = 'YXZ'; pointer.rotation.y = him.yaw; pointer.rotation.x = him.pitch; }
  for (const m of dots) m.visible = false;
  if (mineHold && set.preview) {
    const q = { ...b }; S.release(q, S.dirOf(yaw, pitch), 1); let run = 0, n = 0;
    for (let i = 0; i < 400 && n < dots.length && S.zoneDist(him, q) > 1.4; i++) { S.moveBall(q, him, DT); run += q.speed * DT; if (run > 1.1) { run = 0; const m = dots[n++]; m.visible = true; m.position.set(q.x, q.y, q.z); m.material.opacity = 1 - n / 32; } }
  }
  for (const q of bits) { q.t += dt; q.m.visible = q.t < q.life; if (q.m.visible) { q.v.y -= 9 * dt; q.m.position.addScaledVector(q.v, dt); q.m.material.opacity = 1 - q.t / q.life; } }
  // crosshair ring closes in with the ball and turns red when a swing would connect
  const mine = playing && b.target === 0 && !g.hold, d = S.zoneDist(me, b), inn = mine && d <= S.ZONE && S.facing(me, b);
  $('ring').style.opacity = mine ? 1 : 0; $('ring').classList.toggle('in', inn); $('ring').style.transform = `scale(${1 + Math.min(3, Math.max(0, d - S.ZONE) * 0.25)})`;
  // arrow to a ball outside your view: up is ahead, down is behind
  v3.set(b.x, b.y, b.z).sub(cam.position); const rel = S.wrap(yaw - Math.atan2(-v3.x, -v3.z)), ang = S.dot(S.norm(v3), S.dirOf(yaw, pitch));
  $('warn').style.display = mine && ang < 0.72 ? 'block' : 'none'; $('warn').style.transform = `rotate(${rel}rad)`;
  $('speed').textContent = kmh(); $('hits').textContent = `km/h, ${g.hits} ${g.hits === 1 ? 'hit' : 'hits'}`;
  sayT = Math.max(0, sayT - dt); $('say').style.opacity = Math.min(1, sayT * 4);
  hurt = Math.max(0, hurt - dt * 1.1); $('hurt').style.opacity = hurt;
  if (mode === 'play' && mine && g.phase === 'live') { beep -= dt; if (beep <= 0) { beep = Math.max(0.05, Math.min(0.5, d / b.speed * 0.35)); tone(1100, 1100, 0.04, 0.12, 'square', b); } }
  shake *= Math.exp(-dt * 10);
  gl?.render(scene, cam);
}
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'play') {
    const lx = !!keys.lR - !!keys.lL, ly = !!keys.lD - !!keys.lU; if (lx || ly) turn(lx * dt, ly * dt, 3);
    acc += dt; while (acc >= DT && mode === 'play') { acc -= DT; S.step(g, [myInput(), S.bot(g, 1, mem, set.level)]); react(); }
  }
  draw(now / 1000, dt); requestAnimationFrame(frame);
}
function start(d) {
  adopt(d?.set); react();
  if (Array.isArray(d?.score) && d.score.length === 2 && d.score.every(n => Number.isInteger(n) && n >= 0 && n < g.toWin) && d.score.some(Boolean)) { g.score = d.score.slice(); mode = 'paused'; menu('Paused', 'The page updated. Your score is kept.', 'Resume'); }
  show(); pips(); resize();
  const ro = new ResizeObserver(resize); ro.observe(cv);
  document.fonts?.load('40px "Dela Gothic One"').then(paintBoard, () => {});
  requestAnimationFrame(frame);
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ set, score: g.phase === 'over' ? [0, 0] : g.score }));
hot?.ready ? hot.ready(start) : start(hot?.data);
self.deepEnd = { get g() { return g; }, get mode() { return mode; }, get view() { return { yaw, pitch, locked }; } };
}
