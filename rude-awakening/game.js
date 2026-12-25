{
const S = self.Sim, T = self.THREE, { ROOM: R, DT } = S, $ = id => document.getElementById(id);
const cv = $('c'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const YOU = 0xffd76b, BOT = 0xff8fbf;

// ---------- settings ----------
const set = { cfg: { ...S.PRESETS.hybrid }, preset: 'hybrid', level: 'easy', preview: true, sound: true, sens: 1, fov: 80, haze: 0.6 };
const ABOUT = {
  hybrid: 'Homing rocket, bendable shots, and a freeze that grows with speed.',
  rocket: 'Close to TF2 Dodgeball: faster, sharper homing and almost no freeze.',
  wild: 'Loose homing and a long freeze, for huge curves and mind games.',
};
const TUNE = [['start', 'Starting speed (m/s)', 6, 30, 0.5], ['gain', 'Speed added per hit', 0, 6, 0.1], ['turn', 'Homing strength', 0.4, 6, 0.1],
  ['turnGain', 'Homing added per hit', 0, 1, 0.02], ['pause', 'Longest freeze (seconds)', 0, 1.5, 0.02]];
const VIEW = [['sens', 'Look sensitivity', 0.2, 3, 0.05], ['fov', 'Field of view', 55, 105, 1], ['haze', 'Dream haze', 0, 1, 0.05]];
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
$('presets').innerHTML = [['hybrid', 'Hybrid'], ['rocket', 'Dodgeball'], ['wild', 'Wild curves']].map(([k, n]) => `<button data-p="${k}">${n}</button>`).join('');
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

// Two sounds that never stop: the rocket's roar, placed in space, and a quiet dream chord.
let roar = null, pad = null;
function loops(level, on) {
  if (!ac || ac.state !== 'running') return;
  if (!roar) {
    const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), q = n.getChannelData(0); for (let k = 0, v = 0; k < q.length; k++) { v = v * 0.96 + (Math.random() * 2 - 1) * 0.2; q[k] = v; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner?.(); s.buffer = n; s.loop = true; f.type = 'lowpass'; f.frequency.value = 900; v.gain.value = 0;
    s.connect(f).connect(v); if (p) v.connect(p).connect(ac.destination); else v.connect(ac.destination); s.start(); roar = { v, f, p };
    pad = ac.createGain(); pad.gain.value = 0; pad.connect(ac.destination);
    for (const [hz, k] of [[174.6, 1], [220, 0.7], [261.6, 0.7], [329.6, 0.5], [392, 0.25]]) for (const det of [-6, 7]) { const o = ac.createOscillator(), a = ac.createGain(), l = ac.createOscillator(), m = ac.createGain(); o.frequency.value = hz; o.detune.value = det; a.gain.value = 0.1 * k; l.frequency.value = 0.05 + Math.random() * 0.09; m.gain.value = 0.07 * k; l.connect(m).connect(a.gain); o.connect(a).connect(pad); o.start(); l.start(); }
  }
  const t = ac.currentTime, b = g.ball, d = S.sub(b, S.eye(g.p[0])), l = S.len(d) || 1;
  roar.v.gain.setTargetAtTime(set.sound ? level * 0.55 : 0, t, 0.04); roar.f.frequency.setTargetAtTime(500 + b.speed * 45, t, 0.05);
  roar.p?.pan.setTargetAtTime(Math.max(-1, Math.min(1, (d.x * Math.cos(yaw) - d.z * Math.sin(yaw)) / l)), t, 0.03);
  pad.gain.setTargetAtTime(set.sound ? (on ? 0.09 : 0.04) : 0, t, 0.6);
}

// ---------- state ----------
let g = S.create(set.cfg), mem = {}, mode = 'menu', yaw = 0, pitch = 0;   // mode: menu | play | paused
let locked = false, everLocked = false, shake = 0, beep = 0, sayT = 0, hurt = 0, swingT = 9;
const keys = {}, press = { jump: false, swing: false, dash: false };

// ---------- 3D scene: a room without walls, standing in an endless meadow ----------
let gl;
try { gl = new T.WebGLRenderer({ canvas: cv, antialias: true }); }
catch { menu('3D is off', 'This browser could not start WebGL. Turn on hardware acceleration, or try another browser.', 'Try again'); }
const HAZE = 0xe6bede;
const scene = new T.Scene(), cam = new T.PerspectiveCamera(75, 1, 0.1, 420);
cam.rotation.order = 'YXZ'; scene.add(cam); scene.fog = new T.Fog(HAZE, 34, 170);
scene.add(new T.HemisphereLight(0xfff4ff, 0xa9c4b8, 0.62));
const sun = new T.DirectionalLight(0xffe3ea, 0.42); sun.position.set(-12, 28, 10); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 }); sun.shadow.bias = -0.0008;
scene.add(sun);
const mat = (color, o) => new T.MeshLambertMaterial({ color, ...o });
const mesh = (geo, m, parent = scene, x = 0, y = 0, z = 0) => { const k = new T.Mesh(geo, m); k.position.set(x, y, z); parent.add(k); return k; };
const box = (w, h, d, m, p, x, y, z) => { const k = mesh(new T.BoxGeometry(w, h, d), m, p, x, y, z); k.castShadow = true; return k; };
function paint(w, h, f) { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 8; return t; }
const rnd = (a, b) => a + Math.random() * (b - a);
const soft = paint(128, 128, c => { const q = c.createRadialGradient(64, 64, 4, 64, 64, 62); q.addColorStop(0, '#fff'); q.addColorStop(0.45, '#ffffffb0'); q.addColorStop(1, '#ffffff00'); c.fillStyle = q; c.fillRect(0, 0, 128, 128); });
const sprite = (map, color = 0xffffff, o = {}) => new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, depthWrite: false, ...o }));
const puffy = (c, x, y, s, col) => { for (let k = 0; k < 16; k++) { const px = x + rnd(-1, 1) * s, r = s * rnd(0.22, 0.5) * (1 - Math.abs(px - x) / s * 0.55), py = y - r * 0.35 + rnd(-0.06, 0.06) * s, q = c.createRadialGradient(px, py - r * 0.2, r * 0.1, px, py, r); q.addColorStop(0, col); q.addColorStop(0.55, col + 'c0'); q.addColorStop(1, col + '00'); c.fillStyle = q; c.fillRect(px - r, py - r, r * 2, r * 2); } };
{
  // sky
  const sky = paint(2048, 1024, (c, w, h) => {
    const q = c.createLinearGradient(0, 0, 0, h * 0.54); q.addColorStop(0, '#4a78d0'); q.addColorStop(0.45, '#86a9ea'); q.addColorStop(0.74, '#cfa8e6'); q.addColorStop(0.92, '#f5b3cf'); q.addColorStop(1, '#eebfdd'); c.fillStyle = q; c.fillRect(0, 0, w, h);
    for (let k = 0; k < 150; k++) { c.fillStyle = '#ffffffd0'; c.fillRect(rnd(0, w), rnd(0, h * 0.26), 2, 2); }
    for (let k = 0; k < 26; k++) { const y = rnd(0.2, 0.47), s = 40 + (0.5 - y) * 330; puffy(c, rnd(s, w - s), h * y, s, k % 3 ? '#f1eafa' : '#f8cbe0'); }
  });
  const dome = mesh(new T.SphereGeometry(300, 40, 24), new T.MeshBasicMaterial({ map: sky, side: T.BackSide, fog: false })); dome.rotation.y = 1;
  // meadow: flat round the room, rolling hills beyond
  const grass = paint(512, 512, (c, w) => { c.fillStyle = '#79c96b'; c.fillRect(0, 0, w, w); for (let k = 0; k < 9000; k++) { c.strokeStyle = ['#8fdb7a', '#63b45c', '#a5e58c', '#6fc46a'][k % 4]; const x = rnd(0, w), y = rnd(0, w); c.beginPath(); c.moveTo(x, y); c.lineTo(x + rnd(-3, 3), y - rnd(4, 11)); c.stroke(); } });
  grass.wrapS = grass.wrapT = T.RepeatWrapping; grass.repeat.set(60, 60);
  const land = new T.PlaneGeometry(420, 420, 120, 120); land.rotateX(-Math.PI / 2);
  const hill = (x, z) => { const d = Math.max(0, Math.hypot(x * 1.2, z * 0.9) - 24); return Math.min(1, d / 40) * (4 + 5 * Math.sin(x * 0.045 + 1) * Math.cos(z * 0.05) + 3 * Math.sin(z * 0.03 + x * 0.02)) - 0.06; };
  for (let k = 0, a = land.attributes.position; k < a.count; k++) a.setY(k, hill(a.getX(k), a.getZ(k)));
  land.computeVertexNormals(); mesh(land, new T.MeshLambertMaterial({ map: grass })).receiveShadow = true;
  // daisies
  const petal = paint(64, 64, c => { c.translate(32, 32); c.fillStyle = '#fff'; for (let k = 0; k < 8; k++) { c.rotate(Math.PI / 4); c.beginPath(); c.ellipse(0, 17, 7, 14, 0, 0, 7); c.fill(); } c.fillStyle = '#ffcf3f'; c.beginPath(); c.arc(0, 0, 9, 0, 7); c.fill(); });
  const fl = new T.InstancedMesh(new T.PlaneGeometry(0.5, 0.5), new T.MeshLambertMaterial({ map: petal, alphaTest: 0.5, side: T.DoubleSide }), 900), o = new T.Object3D();
  for (let k = 0; k < 900; k++) { let x, z; do { const a = rnd(0, 7), r = 9 + Math.random() ** 1.6 * 70; x = Math.cos(a) * r; z = Math.sin(a) * r * 1.2; } while (Math.abs(x) < 8.7 && Math.abs(z) < 14.7); o.position.set(x, hill(x, z) + 0.28, z); o.rotation.set(-0.9 + rnd(-0.4, 0.4), rnd(0, 7), 0); o.scale.setScalar(rnd(0.6, 1.5)); o.updateMatrix(); fl.setMatrixAt(k, o.matrix); }
  scene.add(fl);
  // the room: checkered floor, knee-high walls papered with sky, and a bare white frame above them
  const floor = mesh(new T.PlaneGeometry(16, 28), new T.MeshLambertMaterial({ map: paint(1024, 1792, (c, w, h) => {
    for (let y = 0; y < 28; y++) for (let x = 0; x < 16; x++) { c.fillStyle = (x + y) % 2 ? '#8f86cc' : '#e6def2'; c.fillRect(x * 64, y * 64, 64, 64); }
    c.strokeStyle = '#ff8fbb'; c.lineWidth = 18; c.beginPath(); c.moveTo(0, h / 2); c.lineTo(w, h / 2); c.stroke(); c.beginPath(); c.arc(w / 2, h / 2, 150, 0, 7); c.stroke();
  }) })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  const paper = paint(2048, 128, (c, w, h) => { const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#78aef2'); q.addColorStop(1, '#bfdcff'); c.fillStyle = q; c.fillRect(0, 0, w, h); for (let k = 0; k < 15; k++) puffy(c, 70 + k * 136, 78 + (k % 2) * 18, 56, '#ffffff'); });
  const wall = new T.MeshLambertMaterial({ map: paper }), white = mat(0xf4eefa, { emissive: 0x1c1626 });
  for (const s of [-1, 1]) {
    const a = mesh(new T.BoxGeometry(28.6, 0.9, 0.3), wall, scene, s * (R.x + 0.15), 0.45, 0); a.rotation.y = Math.PI / 2; a.receiveShadow = a.castShadow = true;
    mesh(new T.BoxGeometry(16, 0.9, 0.3), wall, scene, 0, 0.45, s * (R.z + 0.15)).receiveShadow = true;
    box(0.45, 0.16, 28.9, white, scene, s * (R.x + 0.15), 0.96, 0); box(16.7, 0.16, 0.45, white, scene, 0, 0.96, s * (R.z + 0.15));
    box(0.2, 0.2, 28.6, white, scene, s * (R.x + 0.15), R.h, 0); box(16.6, 0.2, 0.2, white, scene, 0, R.h, s * (R.z + 0.15));
    for (const z of [-1, 0, 1]) box(0.24, R.h, 0.24, white, scene, s * (R.x + 0.15), R.h / 2, z * (R.z + 0.15));
    // windows hanging in the air where a wall should be
    for (const z of [-7, 7]) { const w = new T.Group(); w.position.set(s * (R.x + 0.15), 5, z); w.rotation.y = Math.PI / 2; scene.add(w); for (const y of [-1.3, 0, 1.3]) box(3, 0.13, 0.14, white, w, 0, y, 0); for (const x of [-1.5, 0, 1.5]) box(0.13, 2.7, 0.14, white, w, x, 0, 0); }
  }
  // doors to nowhere
  const night = new T.MeshBasicMaterial({ map: paint(256, 512, (c, w, h) => { c.fillStyle = '#1b1440'; c.fillRect(0, 0, w, h); for (let k = 0; k < 120; k++) { c.fillStyle = k % 9 ? '#fff' : '#ffb3d6'; const r = rnd(1, 3); c.fillRect(rnd(0, w), rnd(0, h), r, r); } }), fog: false }), glow = new T.MeshBasicMaterial({ color: 0xfff6d8, fog: false });
  const door = (x, z, ry, col, open, k = 1, y = hill(x, z)) => { const d = new T.Group(); d.position.set(x, y, z); d.rotation.y = ry; d.scale.setScalar(k); scene.add(d); box(0.3, 4.4, 0.4, white, d, -1.15, 2.2, 0); box(0.3, 4.4, 0.4, white, d, 1.15, 2.2, 0); box(2.6, 0.3, 0.4, white, d, 0, 4.4, 0);
    if (open) mesh(new T.PlaneGeometry(2.1, 4.3), open, d, 0, 2.15, 0);
    const leaf = new T.Group(); leaf.position.set(-1, 0, 0.05); leaf.rotation.y = open ? -1.9 : 0; d.add(leaf); const m = mat(col); box(2, 4.25, 0.14, m, leaf, 1, 2.12, 0); for (const py of [1.1, 3.1]) box(1.4, 1.5, 0.2, mat(col, { emissive: 0x201020 }), leaf, 1, py, 0); mesh(new T.SphereGeometry(0.12, 10, 8), mat(0xffd76b), leaf, 1.75, 2.1, 0.15); };
  door(-19, -13, 0.9, 0xff8fbb, night, 1.7); door(21, -22, -0.7, 0x8fb8ff, glow, 2); door(-24, 12, 1.7, 0xffd66e, null, 1.9); door(20, 14, -2, 0xc6a2f0, night, 1.8); door(6, 33, 3.1, 0xff8fbb, glow, 2.2);
  // stairs that climb to a door in the clouds
  for (let k = 0; k < 16; k++) box(3.4, 0.5, 1.2, white, scene, -9 - k * 1.1, 1.5 + k * 1.05, -27 - k * 0.5).rotation.y = 1.15;
  door(-28.5, -36, 1.15, 0x8fd9c4, glow, 1.6, 17.8);
  // a small house, balloons, a rainbow
  const h0 = hill(34, -6); box(8, 6, 8, mat(0xfff3f8), scene, 34, h0 + 3, -6); const roof = mesh(new T.ConeGeometry(7, 4.5, 4), mat(0xd96a8c), scene, 34, h0 + 8.2, -6); roof.rotation.y = Math.PI / 4; mesh(new T.PlaneGeometry(1.6, 1.6), new T.MeshBasicMaterial({ color: 0xffe9a0 }), scene, 29.95, h0 + 3.4, -6).rotation.y = -Math.PI / 2;
  [0xff8c9c, 0xffc48c, 0xfff0a0, 0xa4e6ae, 0x9cc8ff, 0xc9a8f5].forEach((col, k) => { const a = mesh(new T.TorusGeometry(70 - k * 2.2, 1.1, 6, 60, Math.PI), new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.42, fog: false, depthWrite: false }), scene, 25, -8, -125); a.rotation.y = 0.15; });
}
const floaters = [], floatUp = (o, amp, sp) => floaters.push({ o, y: o.position.y, amp, sp, ph: rnd(0, 7) });
for (const [x, y, z, s] of [[-30, 26, -50, 26], [34, 30, -60, 32], [48, 22, 12, 24], [-48, 28, 22, 30], [8, 34, 62, 30], [-14, 38, 48, 22], [4, 20, -70, 26]]) for (let k = 0; k < 7; k++) { const c = sprite(soft, k % 3 ? 0xe9e2f4 : 0xf2c2da, { opacity: 0.75, fog: false }); c.position.set(x + rnd(-0.5, 0.5) * s, y + rnd(-0.12, 0.14) * s, z + rnd(-0.2, 0.2) * s); c.scale.setScalar(s * rnd(0.4, 0.75)); scene.add(c); floatUp(c, 0.5, 0.2); }
for (const [x, y, z, c] of [[-10.5, 6, -4, 0xff7fa6], [-11.4, 7.2, -3, 0xffd66e], [11, 6.6, 3, 0x9cc2ff], [11.8, 5.5, 2, 0xff9fc4], [10.6, 7.6, -11, 0xc6a2f0]]) { const b = new T.Group(); b.position.set(x, y, z); scene.add(b); const m = mesh(new T.SphereGeometry(0.6, 18, 14), mat(c, { emissive: c, emissiveIntensity: 0.18 }), b); m.scale.y = 1.2; mesh(new T.CylinderGeometry(0.012, 0.012, y - 1, 4), mat(0xffffff), b, 0, -(y - 1) / 2 - 0.7, 0); floatUp(b, 0.25, 0.7); }
// Eyes. All of them watch the rocket.
const wingShape = new T.Shape(); wingShape.moveTo(0, 0); wingShape.bezierCurveTo(0.5, 1.3, 1.9, 1.5, 2.6, 1.2); wingShape.bezierCurveTo(2.3, 0.9, 2.3, 0.8, 2.1, 0.6); wingShape.bezierCurveTo(1.9, 0.5, 1.8, 0.3, 1.6, 0.15); wingShape.bezierCurveTo(1.2, 0, 1, -0.3, 0, -0.35);
const eyes = [[-3, 25, -52, 6, 0x6f9df0], [30, 27, 40, 5.5, 0xf08ab2], [-13, 10, -11, 0.95, 0x74c79a], [13.5, 11, 6, 0.95, 0x9a7be0], [3, 13, 21, 1.1, 0x6f9df0]].map(([x, y, z, r, col]) => {
  const e = new T.Group(); e.position.set(x, y, z); e.scale.setScalar(r); scene.add(e);
  mesh(new T.SphereGeometry(1, 28, 20), mat(0xffffff, { emissive: 0x3a3040, fog: r < 3 }), e);
  const ig = new T.SphereGeometry(1.012, 28, 14, 0, Math.PI * 2, 0, 0.62), iu = ig.attributes.uv, ip = ig.attributes.position; for (let k = 0; k < iu.count; k++) iu.setXY(k, 0.5 + ip.getX(k) / 1.2, 0.5 - ip.getZ(k) / 1.2);
  const hex = '#' + col.toString(16).padStart(6, '0'), iris = paint(256, 256, c => { const disc = (r, f, x = 128, y = 128) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }; disc(128, '#3a2f5c'); disc(110, hex); c.strokeStyle = '#ffffff50'; c.lineWidth = 3; for (let k = 0; k < 40; k++) { const q = k * Math.PI / 20; c.beginPath(); c.moveTo(128 + Math.cos(q) * 60, 128 + Math.sin(q) * 60); c.lineTo(128 + Math.cos(q) * 104, 128 + Math.sin(q) * 104); c.stroke(); } disc(56, '#140e26'); disc(20, '#fff', 164, 88); });
  mesh(ig, new T.MeshBasicMaterial({ map: iris, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), e).rotation.x = Math.PI / 2;
  const lid = mesh(new T.SphereGeometry(1.06, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat(0xf7b6cf, { side: T.DoubleSide, fog: r < 3 }), e); lid.rotation.x = -0.75;
  const wings = r < 3 ? [-1, 1].map(s => { const w = mesh(new T.ShapeGeometry(wingShape), mat(0xffffff, { side: T.DoubleSide, emissive: 0x403848 }), e, s * 0.75, 0.1, -0.35); w.scale.set(s, 1, 1); return w; }) : [];
  floatUp(e, r < 3 ? 0.4 : 1, 0.6); return { e, lid, wings, next: rnd(1, 5) };
});
// Old televisions at both ends show the speed.
const board = document.createElement('canvas'); board.width = 512; board.height = 384;
const boardTex = new T.CanvasTexture(board); boardTex.encoding = T.sRGBEncoding;
for (const s of [-1, 1]) {
  const tv = new T.Group(); tv.position.set(0, 5.1, s * (R.z + 1.5)); if (s > 0) tv.rotation.y = Math.PI; scene.add(tv);
  const shell = mat(0x6b5a78), dark = mat(0x3a3048); box(6.4, 4.4, 1.6, shell, tv, 0, 0, -0.3); box(5.2, 3.9, 0.2, dark, tv, -0.45, 0, 0.52);
  mesh(new T.PlaneGeometry(4.8, 3.6), new T.MeshBasicMaterial({ map: boardTex }), tv, -0.45, 0, 0.64);
  for (const y of [1.2, 0.35]) { const k = mesh(new T.CylinderGeometry(0.25, 0.25, 0.25, 16), mat(0xf4e6d8), tv, 2.65, y, 0.6); k.rotation.x = Math.PI / 2; } for (let y = -0.5; y > -1.7; y -= 0.25) box(0.7, 0.08, 0.1, dark, tv, 2.65, y, 0.52);
  for (const x of [-1, 1]) { const a = mesh(new T.CylinderGeometry(0.04, 0.04, 2.6, 6), white2(), tv, x * 0.8, 3.2, -0.3); a.rotation.z = -x * 0.6; } box(0.4, 3.4, 0.4, shell, tv, 0, -3.6, -0.4);
}
function white2() { return mat(0xeee6f4); }
let boardMsg = '';
function paintBoard() {
  const c = board.getContext('2d'), q = c.createRadialGradient(256, 192, 40, 256, 192, 330); q.addColorStop(0, '#4a63c9'); q.addColorStop(1, '#1d2160'); c.fillStyle = q; c.fillRect(0, 0, 512, 384);
  c.textAlign = 'center'; c.fillStyle = '#ffd9ea'; c.shadowColor = '#ff7eb6'; c.shadowBlur = 24;
  if (boardMsg) { c.font = '700 96px "Averia Serif Libre", serif'; boardMsg.split('|').forEach((t, k) => c.fillText(t, 256, 170 + k * 100)); }
  else { c.font = '700 190px "Averia Serif Libre", serif'; c.fillText(kmh(), 256, 240); c.font = '700 48px "Averia Serif Libre", serif'; c.fillText('km/h', 256, 315); }
  c.shadowBlur = 0; c.fillStyle = '#00000038'; for (let y = 0; y < 384; y += 6) c.fillRect(0, y, 512, 2); boardTex.needsUpdate = true;
}
const kmh = () => Math.round(g.ball.speed * 3.6);

// ---------- the rocket: warhead up +y, flame down -y ----------
const rocket = new T.Group(), spin = new T.Group(); scene.add(rocket); rocket.add(spin); rocket.scale.setScalar(1.3);
{
  const shell = mat(0x3d4234, { emissive: 0x0c0d08 }), red = mat(0xe02436, { emissive: 0x6b0a14 }), steel = mat(0x8d8f98), add = (geo, m, y) => { const k = mesh(geo, m, spin, 0, y, 0); k.castShadow = true; return k; };
  add(new T.CylinderGeometry(0.155, 0.155, 0.62, 18), shell, -0.08); add(new T.CylinderGeometry(0.16, 0.16, 0.07, 18), mat(0xffd76b), 0.12);
  add(new T.CylinderGeometry(0.215, 0.155, 0.12, 18), shell, 0.26); add(new T.CylinderGeometry(0.215, 0.215, 0.1, 18), red, 0.37);
  add(new T.LatheGeometry([[0.215, 0], [0.2, 0.09], [0.16, 0.2], [0.1, 0.31], [0.045, 0.37], [0, 0.385]].map(p => new T.Vector2(...p)), 18), red, 0.42);
  add(new T.SphereGeometry(0.075, 14, 10), mat(0xfff0d8, { emissive: 0x4a3a20 }), 0.755); add(new T.CylinderGeometry(0.12, 0.17, 0.16, 16, 1, true), steel, -0.46).material.side = T.DoubleSide;
  const f = new T.Shape(); f.moveTo(0.13, 0.05); f.lineTo(0.46, -0.22); f.lineTo(0.46, -0.46); f.lineTo(0.13, -0.3);
  for (let k = 0; k < 4; k++) { const a = add(new T.ExtrudeGeometry(f, { depth: 0.035, bevelEnabled: false }), k % 2 ? shell : red, -0.12); a.rotation.y = k * Math.PI / 2; }
}
const flame = mesh(new T.ConeGeometry(0.13, 0.7, 12, 1, true), new T.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0.85, blending: T.AdditiveBlending, depthWrite: false }), rocket, 0, -0.85, 0); flame.rotation.x = Math.PI;
const core = sprite(soft, 0xfff0b8, { blending: T.AdditiveBlending }); core.position.y = -0.6; core.scale.setScalar(0.7); rocket.add(core);
const aura = sprite(soft, 0xff3b56, { opacity: 0.5 }); scene.add(aura);
const under = mesh(new T.CircleGeometry(0.45, 24), new T.MeshBasicMaterial({ color: 0x2b2350, transparent: true, opacity: 0.45, depthWrite: false })); under.rotation.x = -Math.PI / 2; under.position.y = 0.02;
const UP = new T.Vector3(0, 1, 0), v3 = new T.Vector3(), aimV = new T.Vector3();

// ---------- puffs: smoke, air, sparks, explosions ----------
const puffs = Array.from({ length: 170 }, () => { const s = sprite(soft); s.visible = false; scene.add(s); return { s, v: new T.Vector3(), t: 1, life: 0, a: 0, b: 0, o: 0 }; });
let puffN = 0;
function puff(x, y, z, vx, vy, vz, life, from, to, col, o = 0.6, glow = false) {
  const p = puffs[puffN++ % puffs.length]; p.s.position.set(x, y, z); p.v.set(vx, vy, vz); Object.assign(p, { t: 0, life, a: from, b: to, o });
  p.s.material.color.setHex(col); p.s.material.blending = glow ? T.AdditiveBlending : T.NormalBlending; p.s.visible = true;
}
const burst = (at, n, col, v, size = 0.3) => { for (let k = 0; k < n; k++) { v3.randomDirection().multiplyScalar(v * rnd(0.3, 1)); puff(at.x, at.y, at.z, v3.x, v3.y, v3.z, rnd(0.3, 0.7), size, size * 0.3, col, 0.95); } };
function boom(at) {
  puff(at.x, at.y, at.z, 0, 0, 0, 0.16, 2, 5, 0xffe6a8, 0.8, true);
  for (let k = 0; k < 14; k++) { v3.randomDirection().multiplyScalar(rnd(2, 7)); puff(at.x, at.y, at.z, v3.x, v3.y, v3.z, rnd(0.25, 0.5), 1, 2, 0xff7a2c, 0.55, true); }
  for (let k = 0; k < 26; k++) { v3.randomDirection().multiplyScalar(rnd(1, 5)); puff(at.x, at.y, at.z, v3.x, Math.abs(v3.y), v3.z, rnd(0.9, 1.9), 0.9, 3, k % 3 ? 0xffffff : 0xffc3dd, 0.8); }
}
function blow(p, col = 0xffffff) { const d = S.dirOf(p.yaw, p.pitch), o = S.eye(p); for (let k = 0; k < 9; k++) { const s = rnd(7, 13); puff(o.x + d.x * 0.9, o.y - 0.25 + d.y * 0.9, o.z + d.z * 0.9, d.x * s + rnd(-1.6, 1.6), d.y * s + rnd(-1.6, 1.6), d.z * s + rnd(-1.6, 1.6), rnd(0.18, 0.34), 0.15, 1, col, 0.5); } }
const ringTex = paint(128, 128, c => { c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.arc(64, 64, 54, 0, 7); c.stroke(); c.lineWidth = 3; c.beginPath(); c.arc(64, 64, 38, 0, 7); c.stroke(); });
const ripples = Array.from({ length: 5 }, () => { const m = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, side: T.DoubleSide })); m.visible = false; return { m, t: 9 }; }); let ripN = 0;
function ripple(b, axis) { const r = ripples[ripN++ % ripples.length]; r.t = 0; r.m.position.set(b.x, b.y, b.z); r.m.rotation.set(axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0); }
const dots = Array.from({ length: 26 }, () => { const m = mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: 0xff3b56, transparent: true, depthWrite: false })); m.visible = false; return m; });
const halo = mesh(new T.TorusGeometry(0.62, 0.025, 8, 48), new T.MeshBasicMaterial({ color: 0xffffff }));
const pointer = new T.Group(); scene.add(pointer); pointer.rotation.order = 'YXZ';
mesh(new T.CylinderGeometry(0.012, 0.012, 2.6, 6), new T.MeshBasicMaterial({ color: 0xff3b56, transparent: true, opacity: 0.8 }), pointer, 0, 0, -2.2).rotation.x = Math.PI / 2;

// ---------- hairdryer, for both players. Barrel points to -z ----------
function dryer(parent, col, dark) {
  const d = new T.Group(); parent.add(d); const m = mat(col, { emissive: col, emissiveIntensity: 0.12 }), k = mat(dark), add = (geo, mm, x, y, z, rx = 0) => { const q = mesh(geo, mm, d, x, y, z); q.rotation.x = rx; q.castShadow = true; return q; };
  add(new T.SphereGeometry(0.17, 20, 14), m, 0, 0, 0.1); add(new T.CylinderGeometry(0.11, 0.165, 0.42, 20), m, 0, 0, -0.14, -Math.PI / 2); add(new T.CylinderGeometry(0.135, 0.115, 0.12, 20, 1, true), k, 0, 0, -0.4, -Math.PI / 2).material.side = T.DoubleSide;
  add(new T.CircleGeometry(0.1, 18), new T.MeshBasicMaterial({ color: 0xff9d5c }), 0, 0, -0.345, Math.PI); add(new T.CylinderGeometry(0.11, 0.11, 0.03, 18), k, 0, 0, 0.265, Math.PI / 2);
  add(new T.CylinderGeometry(0.06, 0.07, 0.4, 14), m, 0, -0.3, 0.08, 0.18); add(new T.BoxGeometry(0.05, 0.1, 0.04), k, 0, -0.2, 0.0, 0.18); return d;
}
// The bot: pink pyjamas, small wings, and a television with one eye for a head.
const foe = new T.Group(), body = new T.Group(), parts = {}; scene.add(foe); foe.add(body);
const face = f => new T.MeshBasicMaterial({ map: paint(256, 192, (c, w, h) => { const q = c.createRadialGradient(128, 96, 10, 128, 96, 160); q.addColorStop(0, '#dff0ff'); q.addColorStop(1, '#7ea6ee'); c.fillStyle = q; c.fillRect(0, 0, w, h); f(c); c.fillStyle = '#1b144020'; for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2); }) });
const FACES = {
  open: face(c => { c.fillStyle = '#fff'; c.strokeStyle = '#2b2350'; c.lineWidth = 9; c.beginPath(); c.moveTo(28, 98); c.quadraticCurveTo(128, 8, 228, 98); c.quadraticCurveTo(128, 186, 28, 98); c.fill(); c.stroke(); c.fillStyle = '#e8568f'; c.beginPath(); c.arc(128, 97, 38, 0, 7); c.fill(); c.fillStyle = '#1b1430'; c.beginPath(); c.arc(128, 97, 19, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(141, 84, 8, 0, 7); c.fill(); }),
  shut: face(c => { c.strokeStyle = '#2b2350'; c.lineWidth = 10; c.beginPath(); c.moveTo(28, 90); c.quadraticCurveTo(128, 140, 228, 90); c.stroke(); for (const x of [70, 128, 186]) { c.beginPath(); c.moveTo(x, 114); c.lineTo(x + (x - 128) * 0.15, 140); c.stroke(); } }),
  out: face(c => { for (let k = 0; k < 2600; k++) { c.fillStyle = k % 2 ? '#ffffffb0' : '#1b1430b0'; c.fillRect(rnd(0, 256), rnd(0, 192), 6, 3); } }),
};
{
  const suit = mat(0xff8fbf, { emissive: 0x57203a }), dark = mat(0xd9447f, { emissive: 0x3a0a1e }), cream = mat(0xfff0e2), add = (geo, m, p, x, y, z) => { const k = mesh(geo, m, p, x, y, z); k.castShadow = true; return k; };
  add(new T.CapsuleGeometry(0.27, 0.36, 6, 16), suit, body, 0, 1.0, 0); for (const y of [0.85, 1.0, 1.15]) mesh(new T.SphereGeometry(0.035, 8, 8), cream, body, 0, y, -0.275);
  add(new T.TorusGeometry(0.2, 0.06, 8, 20), cream, body, 0, 1.33, 0).rotation.x = Math.PI / 2;
  const head = parts.head = new T.Group(); head.position.y = 1.62; body.add(head); box(0.72, 0.56, 0.46, mat(0xf1dccb, { emissive: 0x2a2020 }), head, 0, 0, 0); box(0.6, 0.45, 0.04, mat(0x3a3048), head, 0, 0, -0.235);
  parts.face = mesh(new T.PlaneGeometry(0.54, 0.4), FACES.open, head, 0, 0, -0.262); parts.face.rotation.y = Math.PI; for (const s of [-1, 1]) { const a = mesh(new T.CylinderGeometry(0.014, 0.014, 0.42, 6), mat(0x8d8f98), head, s * 0.12, 0.45, 0); a.rotation.z = -s * 0.5; }
  parts.wings = [-1, 1].map(s => { const w = mesh(new T.ShapeGeometry(wingShape), mat(0xffffff, { side: T.DoubleSide, emissive: 0x504858 }), body, s * 0.12, 1.15, 0.28); w.scale.set(s * 0.36, 0.36, 1); return w; });
  parts.legs = [-0.13, 0.13].map(x => { const l = new T.Group(); l.position.set(x, 0.72, 0); body.add(l); add(new T.CapsuleGeometry(0.105, 0.48, 4, 10), suit, l, 0, -0.32, 0); add(new T.SphereGeometry(0.14, 12, 8), cream, l, 0, -0.64, -0.06).scale.set(0.9, 0.55, 1.4); return l; });
  parts.arm = new T.Group(); parts.arm.position.set(0.32, 1.2, 0); body.add(parts.arm); add(new T.CapsuleGeometry(0.08, 0.36, 4, 10), suit, parts.arm, 0, 0, -0.2).rotation.x = Math.PI / 2; const d = dryer(parts.arm, 0x8fd9c4, 0x3a3048); d.position.set(0, 0.24, -0.5);
  const o = new T.Group(); o.position.set(-0.32, 1.2, 0); o.rotation.x = -0.5; body.add(o); add(new T.CapsuleGeometry(0.08, 0.38, 4, 10), suit, o, 0, -0.22, 0);
}
const mark = mesh(new T.ConeGeometry(0.22, 0.4, 4), new T.MeshBasicMaterial({ color: 0xe02436 }), foe, 0, 2.75, 0); mark.rotation.x = Math.PI;
const hand = new T.Group(); hand.scale.setScalar(0.52); cam.add(hand);
{ dryer(hand, 0xffd76b, 0x5a4a78); const sk = mat(0xc98a62, { emissive: 0x2a1408 }); for (let k = 0; k < 4; k++) { const f = mesh(new T.CapsuleGeometry(0.034, 0.1, 4, 8), sk, hand, 0, -0.23 - k * 0.062, 0.0); f.rotation.z = Math.PI / 2; } mesh(new T.CapsuleGeometry(0.055, 0.1, 4, 8), sk, hand, 0.06, -0.31, 0.12); const a = mesh(new T.CylinderGeometry(0.085, 0.12, 0.6, 14), mat(0xb9d2ff, { emissive: 0x20283a }), hand, 0.09, -0.52, 0.34); a.rotation.x = -0.9; }

// ---------- dream haze: glow, soft blur, faint colour split and grain ----------
let rt, half, half2, quad, quadCam, blurM, mixM;
if (gl) {
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const o = { type: T.HalfFloatType }; rt = new T.WebGLRenderTarget(4, 4, { ...o, samples: 4 }); half = new T.WebGLRenderTarget(4, 4, o); half2 = new T.WebGLRenderTarget(4, 4, o);
  const vs = 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }';
  blurM = new T.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null }, d: { value: new T.Vector2() } }, vertexShader: vs, fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 u; void main(){ vec3 c = texture2D(t, u).rgb * .2; for (int i = 1; i < 5; i++) { float w = i == 1 ? .16 : i == 2 ? .12 : i == 3 ? .075 : .045; vec2 o = d * (float(i) * 1.6); c += (texture2D(t, u + o).rgb + texture2D(t, u - o).rgb) * w; } gl_FragColor = vec4(c, 1.); }' });
  mixM = new T.ShaderMaterial({ depthTest: false, uniforms: { t: { value: rt.texture }, b: { value: half.texture }, k: { value: 0.6 }, s: { value: 0 } }, vertexShader: vs, fragmentShader: `uniform sampler2D t, b; uniform float k, s; varying vec2 u;
    void main(){ vec2 e = u - .5; float r = dot(e, e); vec2 o = e * r * .018 * k;
      vec3 c = vec3(texture2D(t, u + o).r, texture2D(t, u).g, texture2D(t, u - o).b), g = texture2D(b, u).rgb;
      c = mix(c, g, clamp(k * r * .9, 0., .6)); c += max(g - .62, 0.) * k * .5; c = mix(c, vec3(1., .8, .92), k * r * .28);
      c = min(c, 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0001)), vec3(1. / 2.4)) - .055, step(.0031308, c));
      c += (fract(sin(dot(u * 731. + s, vec2(12.9898, 78.233))) * 43758.5453) - .5) * .045 * k; gl_FragColor = vec4(c, 1.); }` });
  quad = new T.Mesh(new T.PlaneGeometry(2, 2), mixM); quad.frustumCulled = false; quadCam = new T.Camera();
}
function pass(m, to) { quad.material = m; gl.setRenderTarget(to); gl.render(quad, quadCam); }
function render(t) {
  if (!gl) return;
  gl.setRenderTarget(rt); gl.render(scene, cam);
  const w = half.width, h = half.height;
  blurM.uniforms.t.value = rt.texture; blurM.uniforms.d.value.set(1 / w, 0); pass(blurM, half2); blurM.uniforms.t.value = half2.texture; blurM.uniforms.d.value.set(0, 1 / h); pass(blurM, half);
  blurM.uniforms.t.value = half.texture; blurM.uniforms.d.value.set(2.2 / w, 0); pass(blurM, half2); blurM.uniforms.t.value = half2.texture; blurM.uniforms.d.value.set(0, 2.2 / h); pass(blurM, half);
  mixM.uniforms.k.value = set.haze; mixM.uniforms.s.value = calm.matches ? 0 : t % 7; pass(mixM, null);
}
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width || !gl) return;
  gl.setPixelRatio(Math.min(self.devicePixelRatio || 1, 1.5)); gl.setSize(r.width, r.height, false); rt.setSize(cv.width, cv.height);
  const w = Math.max(1, cv.width >> 2), h = Math.max(1, cv.height >> 2); half.setSize(w, h); half2.setSize(w, h);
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
    if (e.type === 'round') { yaw = g.p[0].yaw; pitch = 0.05; boardMsg = ''; paintBoard(); }
    else if (e.type === 'hit') {
      burst(b, 12 + heat * 14 | 0, e.perfect ? 0xffffff : e.i ? BOT : YOU, 5 + heat * 6); if (e.i) blow(g.p[1]); paintBoard();
      if (!e.i) { shake = 0.05 + heat * 0.12; if (e.perfect) { say('Perfect'); sayT = 0.6; } }
      tone(170 + heat * 300, 55, 0.18, 0.28, 'square', b); tone(900 + heat * 900, 300, 0.07, 0.12, 'triangle', b);
    } else if (e.type === 'release') { tone(300, 900 + heat * 900, 0.1, 0.12, 'sawtooth', b); }
    else if (e.type === 'serve') tone(500, 1000, 0.12, 0.14, 'square', b);
    else if (e.type === 'bounce') { ripple(b, e.wall); burst(b, 5, 0xffffff, 3, 0.2); tone(220, 130, 0.07, 0.2, 'triangle', b); }
    else if (e.type === 'swing') { if (!e.i) swingT = 0; blow(g.p[e.i]); tone(700, 160, 0.16, 0.07, 'sawtooth', S.eye(g.p[e.i])); }
    else if (e.type === 'jump' && !e.i) tone(220, 400, 0.08, 0.04, 'triangle');
    else if (e.type === 'dash' && !e.i) tone(160, 520, 0.1, 0.05, 'sawtooth');
    else if (e.type === 'ko') {
      boom(S.chest(g.p[e.i])); pips(); tone(140, 28, 0.8, 0.5, 'sawtooth'); tone(320, 40, 0.4, 0.25); boardMsg = 'WAKE|UP'; paintBoard();
      say(e.i ? 'The bot woke up' : 'You woke up'); if (!e.i) { hurt = 1; shake = 0.25; }
    } else if (e.type === 'over') {
      mode = 'menu'; unlock();
      menu(g.score[0] > g.score[1] ? 'Still dreaming' : 'Wide awake', `You ${g.score[0] > g.score[1] ? 'win' : 'lose'} ${g.score[0]} to ${g.score[1]}. Longest rally ${g.best.rally} hits, top speed ${Math.round(g.best.speed * 3.6)} km/h.`, 'Play again');
    }
  }
  g.ev.length = 0;
}

// ---------- frame ----------
let smoke = 0, air = 0, blink = 2;
function draw(t, dt) {
  const b = g.ball, me = g.p[0], him = g.p[1], playing = g.phase !== 'ko' && g.phase !== 'over', live = mode === 'play';
  const down = me.out ? Math.min(1, g.t * 3) : 0, k = calm.matches ? 0 : shake;
  cam.position.set(me.x, me.y + S.EYE - down * 1.2, me.z);
  cam.rotation.set(pitch + (Math.random() - 0.5) * k, yaw + (Math.random() - 0.5) * k, calm.matches ? 0 : down * 1.1);
  const mineHold = g.hold?.by === 0, heat = Math.min(1, Math.max(0, (b.speed - 13) / 35));
  // your hairdryer kicks back when it fires and rattles while it holds the rocket
  swingT += dt; const kick = mineHold ? 0.55 : Math.max(0, 1 - swingT / 0.35), rat = mineHold && !calm.matches ? 0.006 : 0, bob = me.ground ? Math.sin(me.run * 1.8) * 0.014 : 0;
  hand.position.set(0.37 - kick * 0.03 + rnd(-rat, rat), -0.3 + bob + kick * 0.03 + rnd(-rat, rat), -0.68 + kick * 0.1); hand.rotation.set(0.12 + kick * 0.25, 0.3, 0.06); hand.visible = !me.out;
  // the bot
  foe.position.set(him.x, him.y, him.z); foe.rotation.y = him.yaw;
  body.rotation.x = him.out ? Math.min(1.5, g.t * 6) : 0; body.position.y = him.out ? Math.min(0.25, g.t) : Math.abs(Math.sin(him.run * 1.8)) * 0.05;
  parts.head.rotation.x = him.pitch * 0.7; parts.arm.rotation.x = him.pitch; blink -= dt; if (blink < -0.13) blink = rnd(1.5, 4);
  parts.face.material = him.out ? FACES.out : blink < 0 ? FACES.shut : FACES.open; parts.wings.forEach((w, i) => { w.rotation.y = (i ? 1 : -1) * (0.35 + Math.sin(t * (him.ground ? 4 : 22)) * 0.3); });
  const sp = Math.hypot(him.vx, him.vz), a = him.ground ? Math.sin(him.run * 1.8) * Math.min(0.8, sp * 0.14) : 0.5; parts.legs[0].rotation.x = a; parts.legs[1].rotation.x = -a;
  const chased = g.hold ? 1 - g.hold.by : b.target; mark.visible = playing && chased === 1; mark.position.y = 2.75 + Math.sin(t * 9) * 0.07; mark.rotation.y = t * 3;
  // rocket: while it is held it turns to face where it will be sent
  rocket.visible = under.visible = aura.visible = playing;
  if (g.hold) { const p = g.p[g.hold.by], d = S.dirOf(p.yaw, p.pitch); aimV.lerp(v3.set(d.x, d.y, d.z), Math.min(1, dt * 22)); if (aimV.lengthSq() < 0.01) aimV.copy(v3); aimV.normalize(); } else aimV.set(b.d.x, b.d.y, b.d.z);
  rocket.quaternion.setFromUnitVectors(UP, aimV); const jig = g.hold && !calm.matches ? 0.018 : 0; rocket.position.set(b.x + rnd(-jig, jig), b.y + rnd(-jig, jig), b.z + rnd(-jig, jig));
  if (live) spin.rotation.y += dt * (g.hold ? 2 : 7);
  flame.scale.set(1, (g.hold ? 0.5 : 0.9 + heat) * rnd(0.8, 1.15), 1); core.scale.setScalar((0.6 + heat * 0.4) * rnd(0.85, 1.1));
  aura.position.copy(rocket.position); aura.scale.setScalar(1.7 + heat * 1.1); aura.material.opacity = 0.2 + heat * 0.3;
  under.position.set(b.x, 0.02, b.z); under.scale.setScalar(1.3 - b.y / 10);
  if (live && g.phase === 'live' && !g.hold) { smoke += b.speed * dt; for (let n = 0; smoke > 0.42 && n < 6; n++) { smoke -= 0.42; const q = 0.75 + smoke; puff(b.x - b.d.x * q, b.y - b.d.y * q, b.z - b.d.z * q, rnd(-0.3, 0.3), rnd(0, 0.5), rnd(-0.3, 0.3), rnd(0.7, 1.1), 0.32, 0.95, n % 2 ? 0x9a8cab : 0xc9bcd6, 0.62); } }
  if (live && g.hold) { air -= dt; if (air <= 0) { air = 0.035; const p = g.p[g.hold.by], o = S.eye(p), d = S.norm(S.sub(b, o)); puff(o.x + d.x * 0.9, o.y - 0.2, o.z + d.z * 0.9, d.x * 9 + rnd(-1, 1), d.y * 9 + rnd(-1, 1), d.z * 9 + rnd(-1, 1), 0.22, 0.12, 0.6, 0xffffff, 0.45); } }
  halo.visible = !!g.hold; pointer.visible = g.hold?.by === 1;
  if (g.hold) { halo.position.copy(rocket.position); halo.quaternion.copy(cam.quaternion); halo.scale.setScalar(1.7 - g.hold.t / g.hold.dur * 0.85); }
  if (pointer.visible) { pointer.position.copy(rocket.position); pointer.rotation.y = him.yaw; pointer.rotation.x = him.pitch; }
  for (const m of dots) m.visible = false;
  if (mineHold && set.preview) {
    const q = { ...b }; S.release(q, S.dirOf(yaw, pitch), 1); let run = 0, n = 0;
    for (let i = 0; i < 400 && n < dots.length && S.zoneDist(him, q) > 1.4; i++) { S.moveBall(q, him, DT); run += q.speed * DT; if (run > 1.1) { run = 0; const m = dots[n++]; m.visible = true; m.position.set(q.x, q.y, q.z); m.material.opacity = 1 - n / 32; } }
  }
  for (const p of puffs) { if (!p.s.visible) continue; p.t += dt; if (p.t >= p.life) { p.s.visible = false; continue; } const f = p.t / p.life; p.v.multiplyScalar(Math.max(0, 1 - dt * 2.2)); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.a + (p.b - p.a) * Math.sqrt(f)); p.s.material.opacity = p.o * (1 - f); }
  for (const r of ripples) { r.t += dt; r.m.visible = r.t < 0.6; if (r.m.visible) { r.m.scale.setScalar(0.6 + r.t * 7); r.m.material.opacity = 1 - r.t / 0.6; } }
  // the dream itself
  for (const f of floaters) f.o.position.y = f.y + (calm.matches ? 0 : Math.sin(t * f.sp + f.ph) * f.amp);
  for (const e of eyes) { e.e.lookAt(playing ? rocket.position : cam.position); e.next -= dt; if (e.next < -0.22) e.next = rnd(2, 7); e.lid.rotation.x = e.next < 0 ? 0.75 : -0.75; e.wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * Math.sin(t * 5) * 0.45; }); }
  // crosshair ring closes in with the rocket and turns red when a blast would connect
  const mine = playing && b.target === 0 && !g.hold, d = S.zoneDist(me, b), inn = mine && d <= S.ZONE && S.facing(me, b);
  $('ring').style.opacity = mine ? 1 : 0; $('ring').classList.toggle('in', inn); $('ring').style.transform = `scale(${1 + Math.min(3, Math.max(0, d - S.ZONE) * 0.25)})`;
  v3.set(b.x, b.y, b.z).sub(cam.position); const rel = S.wrap(yaw - Math.atan2(-v3.x, -v3.z)), ang = S.dot(S.norm(v3), S.dirOf(yaw, pitch));
  $('warn').style.display = mine && ang < 0.72 ? 'block' : 'none'; $('warn').style.transform = `rotate(${rel}rad)`;
  $('speed').textContent = kmh(); $('hits').textContent = `km/h, ${g.hits} ${g.hits === 1 ? 'hit' : 'hits'}`;
  sayT = Math.max(0, sayT - dt); $('say').style.opacity = Math.min(1, sayT * 4);
  hurt = Math.max(0, hurt - dt * 0.8); $('hurt').style.opacity = hurt;
  if (live && mine && g.phase === 'live') { beep -= dt; if (beep <= 0) { beep = Math.max(0.05, Math.min(0.5, d / b.speed * 0.35)); tone(1100, 1100, 0.04, 0.1, 'square', b); } }
  loops(live && playing && g.phase === 'live' ? (g.hold ? 0.35 : 1) * (0.6 + heat) / (1 + d * 0.22) : 0, live);
  shake *= Math.exp(-dt * 10);
  render(t);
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
  document.fonts?.load('700 40px "Averia Serif Libre"').then(paintBoard, () => {});
  requestAnimationFrame(frame);
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ set, score: g.phase === 'over' ? [0, 0] : g.score }));
hot?.ready ? hot.ready(start) : start(hot?.data);
self.dream = { get g() { return g; }, get mode() { return mode; }, get view() { return { yaw, pitch, locked }; } };
}
