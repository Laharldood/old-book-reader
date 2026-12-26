{
const S = self.Sim, T = self.THREE, { STAGES: { roof: R, open: O }, DT } = S, $ = id => document.getElementById(id);
const cv = $('c'), calm = matchMedia('(prefers-reduced-motion: reduce)');
const YOU = 0x5ff0ff, BOT = 0xb18cff;

// ---------- settings ----------
const set = { cfg: { ...S.PRESETS.hybrid }, preset: 'hybrid', level: 'easy', preview: true, sound: true, repeat: true, sky: true, stage: 'roof', sens: 1, fov: 80, glitch: 0.6, pixel: 2.5, music: 0.7 };
const ABOUT = {
  hybrid: 'Homing rocket, bendable shots, and a freeze that grows with speed.',
  rocket: 'Close to TF2 Dodgeball: faster, sharper homing and almost no freeze.',
  wild: 'Loose homing and a long freeze, for huge curves and mind games.',
};
const PLACE = {
  roof: 'A small cage. The rocket bounces off the walls and the ceiling.',
  open: 'Huge, with no walls and no ceiling. The rocket only bounces off the ground, and you stop at the white line.',
};
const TUNE = [['start', 'Starting speed (m/s)', 6, 30, 0.5], ['gain', 'Speed added per hit', 0, 6, 0.1], ['turn', 'Homing strength', 0.4, 6, 0.1],
  ['turnGain', 'Homing added per hit', 0, 1, 0.02], ['pause', 'Longest freeze (seconds)', 0, 1.5, 0.02],
  ['again', 'Wait before hitting it again (seconds)', 0.2, 3, 0.1]];
const VIEW = [['sens', 'Look sensitivity', 0.2, 3, 0.05], ['fov', 'Field of view', 55, 105, 1], ['pixel', 'Pixel size', 1, 5, 0.5], ['glitch', 'Glitch', 0, 1, 0.05], ['music', 'Music', 0, 1, 0.05]];
const num = (v, lo, hi, old) => Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : old;
function adopt(o) {
  if (!o || typeof o !== 'object') return;
  for (const [k, , lo, hi] of TUNE) set.cfg[k] = num(o.cfg?.[k], lo, hi, set.cfg[k]);
  for (const [k, , lo, hi] of VIEW) set[k] = num(o[k], lo, hi, set[k]);
  if (o.preset === '' || Object.hasOwn(S.PRESETS, o.preset)) set.preset = o.preset;
  if (Object.hasOwn(S.LEVELS, o.level)) set.level = o.level;
  if (Object.hasOwn(S.STAGES, o.stage)) set.stage = o.stage;
  for (const k of ['preview', 'sound', 'repeat', 'sky']) if (typeof o[k] === 'boolean') set[k] = o[k];
}
try { adopt(JSON.parse(localStorage.getItem('feedback-loop'))); } catch {}
const save = () => { try { localStorage.setItem('feedback-loop', JSON.stringify(set)); } catch {} };
const slider = ([k, n, lo, hi, st]) => `<label class="s" for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${lo}" max="${hi}" step="${st}"></label>`;
$('sliders').innerHTML = TUNE.map(slider).join(''); $('view').innerHTML = VIEW.map(slider).join('');
$('levels').innerHTML = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([k, n]) => `<button data-l="${k}">${n}</button>`).join('');
$('stages').innerHTML = [['roof', 'Rooftop'], ['open', 'Open plain']].map(([k, n]) => `<button data-g="${k}">${n}</button>`).join('');
$('presets').innerHTML = [['hybrid', 'Hybrid'], ['rocket', 'Dodgeball'], ['wild', 'Wild curves']].map(([k, n]) => `<button data-p="${k}">${n}</button>`).join('');
function show() {
  for (const [k] of TUNE) { $('t-' + k).value = set.cfg[k]; $('o-' + k).textContent = +set.cfg[k].toFixed(2); }
  for (const [k] of VIEW) { $('t-' + k).value = set[k]; $('o-' + k).textContent = +set[k].toFixed(2); }
  document.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === set.level));
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === set.preset));
  document.querySelectorAll('[data-g]').forEach(b => b.setAttribute('aria-pressed', b.dataset.g === set.stage));
  $('where').textContent = PLACE[set.stage];
  $('about').textContent = ABOUT[set.preset] || 'Your own mix.';
  $('preview').checked = set.preview; $('sound').checked = set.sound; $('repeat').checked = set.repeat; $('sky').checked = set.sky;
}
for (const [k] of TUNE) $('t-' + k).addEventListener('input', e => { set.cfg[k] = +e.target.value; set.preset = ''; show(); save(); });
for (const [k] of VIEW) $('t-' + k).addEventListener('input', e => { set[k] = +e.target.value; show(); save(); resize(); });
$('levels').addEventListener('click', e => { const l = e.target.dataset.l; if (l) { set.level = l; show(); save(); } });
$('stages').addEventListener('click', e => { const k = e.target.dataset.g; if (!k || k === set.stage) return; set.stage = k; show(); save(); mode = 'menu'; g = fresh(); mem = {}; pips(); react(); dress(); menu(e.target.textContent, PLACE[k] + ' Press Play to start a new match.', 'Play'); });
$('presets').addEventListener('click', e => { const p = e.target.dataset.p; if (p) { Object.assign(set.cfg, S.PRESETS[p]); set.preset = p; show(); save(); } });
for (const k of ['preview', 'sound', 'repeat', 'sky']) $(k).addEventListener('change', e => { set[k] = e.target.checked; save(); });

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

// Two things never stop: the rocket's roar, placed in space, and the music.
let roar = null, tunes = null;
function loops(level, state) {
  if (!ac || ac.state !== 'running') return;
  if (!roar) {
    const n = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate), q = n.getChannelData(0); for (let k = 0, v = 0; k < q.length; k++) { v = v * 0.96 + (Math.random() * 2 - 1) * 0.2; q[k] = v; }
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), v = ac.createGain(), p = ac.createStereoPanner?.(); s.buffer = n; s.loop = true; f.type = 'lowpass'; f.frequency.value = 900; v.gain.value = 0;
    s.connect(f).connect(v); if (p) v.connect(p).connect(ac.destination); else v.connect(ac.destination); s.start(); roar = { v, f, p }; tunes = self.Music(ac, ac.destination);
  }
  const t = ac.currentTime, b = g.ball, d = S.sub(b, S.eye(g.p[0])), l = S.len(d) || 1;
  roar.v.gain.setTargetAtTime(set.sound ? level * 0.55 : 0, t, 0.04); roar.f.frequency.setTargetAtTime(500 + b.speed * 45, t, 0.05);
  roar.p?.pan.setTargetAtTime(Math.max(-1, Math.min(1, (d.x * Math.cos(yaw) - d.z * Math.sin(yaw)) / l)), t, 0.03);
  tunes.tick(t, { ...state, vol: set.sound ? set.music : 0, repeat: set.repeat });
}

// ---------- state ----------
const fresh = () => S.create(set.cfg, Math.random, 5, set.stage);
let g = fresh(), mem = {}, mode = 'menu', yaw = 0, pitch = 0;   // mode: menu | play | paused
let locked = false, everLocked = false, shake = 0, beep = 0, sayT = 0, hurt = 0, swingT = 9;
const keys = {}, press = { jump: false, swing: false, dash: false };

// ---------- 3D scene: a caged rooftop at night. The rocket is the only red thing in the world ----------
let gl;
try { gl = new T.WebGLRenderer({ canvas: cv, antialias: false }); }
catch { menu('3D is off', 'This browser could not start WebGL. Turn on hardware acceleration, or try another browser.', 'Try again'); }
if ('legacyMode' in T.ColorManagement) T.ColorManagement.legacyMode = false; else T.ColorManagement.enabled = true;
const RED = 0xff1a2e, FONT = '"Dela Gothic One", sans-serif', KANA = '音速破壊危険無限声逃壊フィードバック0123456789';
const scene = new T.Scene(), cam = new T.PerspectiveCamera(75, 1, 0.1, 420);
cam.rotation.order = 'YXZ'; scene.add(cam); scene.fog = new T.Fog(0x2c3fe0, 30, 190);
const glow = new T.HemisphereLight(0xb9c6ff, 0x3440a8, 1.0); scene.add(glow);
const sun = new T.DirectionalLight(0xffffff, 1.5); sun.position.set(-11, 26, -12); sun.castShadow = true;
sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -18, right: 18, top: 18, bottom: -18, near: 1, far: 60 }); sun.shadow.bias = -0.001;
scene.add(sun, sun.target);
// everything that belongs to one stage only
const city = new T.Group(), plain = new T.Group(); scene.add(city, plain);
const mat = (color, o) => new T.MeshLambertMaterial({ color, ...o }), lit = (color, o) => new T.MeshBasicMaterial({ color, ...o });
const mesh = (geo, m, parent = scene, x = 0, y = 0, z = 0) => { const k = new T.Mesh(geo, m); k.position.set(x, y, z); parent.add(k); return k; };
const box = (w, h, d, m, p, x, y, z) => { const k = mesh(new T.BoxGeometry(w, h, d), m, p, x, y, z); k.castShadow = true; return k; };
const prints = [];   // pictures with lettering are painted again once the font has loaded
function paint(w, h, f, lettering) { const c = document.createElement('canvas'); c.width = w; c.height = h; const q = c.getContext('2d'); f(q, w, h); const t = new T.CanvasTexture(c); t.encoding = T.sRGBEncoding; t.anisotropy = 4; if (lettering) prints.push(() => { q.clearRect(0, 0, w, h); f(q, w, h); t.needsUpdate = true; }); return t; }
const rnd = (a, b) => a + Math.random() * (b - a);
const soft = paint(64, 64, c => { const q = c.createRadialGradient(32, 32, 2, 32, 32, 31); q.addColorStop(0, '#fff'); q.addColorStop(0.45, '#ffffffb0'); q.addColorStop(1, '#ffffff00'); c.fillStyle = q; c.fillRect(0, 0, 64, 64); });
const sprite = (map, color = 0xffffff, o = {}) => new T.Sprite(new T.SpriteMaterial({ map, color, transparent: true, depthWrite: false, ...o }));
// A thorned star: the chrome shapes in the sky and the print on the floor.
const thorn = (c, x, y, r, n = 4, a = 0, w = 0.12) => { c.beginPath(); for (let k = 0; k <= n; k++) { const p = a + k * 2 * Math.PI / n, q = p - Math.PI / n; const px = x + Math.cos(p) * r, py = y + Math.sin(p) * r; if (k) c.quadraticCurveTo(x + Math.cos(q) * r * w, y + Math.sin(q) * r * w, px, py); else c.moveTo(px, py); } c.fill(); };
// One big drawn eye, used on the billboards and for the bot.
function drawEye(c, x, y, s, flip, iris = '#2f46ff', open = 1) {
  c.save(); c.translate(x, y); c.scale(flip * s, s);
  if (open) {
    c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-46, -8); c.quadraticCurveTo(0, -62, 48, -14); c.quadraticCurveTo(44, 44, 8, 50); c.quadraticCurveTo(-34, 48, -46, -8); c.fill(); c.save(); c.clip();
    const q = c.createLinearGradient(0, -50, 0, 50); q.addColorStop(0, '#0a0a2a'); q.addColorStop(0.5, iris); q.addColorStop(1, '#a9f0ff'); c.fillStyle = q; c.beginPath(); c.ellipse(2, 0, 31, 47, 0, 0, 7); c.fill();
    c.fillStyle = '#07071a'; c.beginPath(); c.ellipse(2, 0, 12, 22, 0, 0, 7); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.ellipse(-10, -20, 9, 12, 0, 0, 7); c.fill(); c.beginPath(); c.arc(14, 24, 6, 0, 7); c.fill(); c.restore();
  }
  c.strokeStyle = c.fillStyle = '#07071a'; c.lineWidth = 12; c.lineCap = 'round'; c.beginPath(); if (open) { c.moveTo(-48, -6); c.quadraticCurveTo(0, -66, 52, -14); } else { c.moveTo(-46, 10); c.quadraticCurveTo(0, 40, 50, 6); } c.stroke();
  c.beginPath(); c.moveTo(48, open ? -18 : 4); c.lineTo(68, open ? -34 : -8); c.stroke(); c.lineWidth = 5; c.beginPath(); c.moveTo(-40, -72); c.quadraticCurveTo(4, -92, 48, -68); c.stroke(); c.restore();
}
const steel = mat(0xc9d2ff), black = mat(0x0b0c1e), night = mat(0x12142e);
const eyesPrint = paint(1024, 384, (c, w, h) => { c.fillStyle = '#dfe5ff'; c.fillRect(0, 0, w, h); c.fillStyle = '#5a6cff'; for (let y = 0; y < h; y += 12) for (let x = (y / 12 % 2) * 6; x < w; x += 12) { c.beginPath(); c.arc(x, y, 5 * (y / h), 0, 7); c.fill(); } drawEye(c, 290, 205, 1.9, -1); drawEye(c, 734, 205, 1.9, 1); c.fillStyle = '#0b0d2e'; for (let k = 0; k < 7; k++) c.fillRect(0, rnd(0, h), w, rnd(2, 9)); for (let k = 0; k < 6; k++) { const y = rnd(0, h - 30), s = rnd(5, 14); c.drawImage(c.canvas, 0, y, w, s, rnd(-22, 22), y, w, s); } });
const wordPrint = (word, inv) => paint(256, 768, (c, w, h) => { c.fillStyle = inv ? '#0a0c2c' : '#eef1ff'; c.fillRect(0, 0, w, h); c.fillStyle = inv ? '#8ff2ff' : '#0a0c2c'; c.font = `190px ${FONT}`; c.textAlign = 'center'; [...word].forEach((q, k) => c.fillText(q, 128, 260 + k * 250)); for (let k = 0; k < 9; k++) { const y = rnd(0, h - 40), s = rnd(6, 34); c.drawImage(c.canvas, 0, y, w, s, rnd(-14, 14), y, w, s); } }, true);
// ---------- the sky: calm at first, then it wakes up in steps as the rocket passes these speeds (km/h) ----------
const WAKE = [80, 110, 150];
const moonMap = paint(256, 256, c => { c.fillStyle = '#f3f5ff'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); c.globalCompositeOperation = 'source-atop'; for (let k = 0; k < 30; k++) { c.fillStyle = '#93a3ff40'; c.beginPath(); c.arc(rnd(0, 256), rnd(0, 256), rnd(5, 34), 0, 7); c.fill(); } });
const eyeMap = paint(256, 256, c => { c.fillStyle = '#e9edff'; c.beginPath(); c.arc(128, 128, 126, 0, 7); c.fill(); drawEye(c, 122, 140, 1.7, 1); });
const skyM = new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { e: { value: 0 }, ph: { value: 0 }, s: { value: 0 }, wave: { value: 9 }, moon: { value: moonMap }, eye: { value: eyeMap } },
  vertexShader: 'varying vec3 v; void main(){ v = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  // e: how awake, 0 to 3. ph: a clock that runs faster when awake. s: glitch step. wave: a ring that crosses the sky at each step.
  fragmentShader: `uniform float e, ph, s, wave; uniform sampler2D moon, eye; varying vec3 v;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  float h3(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
  float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); vec2 o = vec2(0., 1.);
    return mix(mix(mix(h3(i), h3(i + o.yxx), f.x), mix(h3(i + o.xyx), h3(i + o.yyx), f.x), f.y), mix(mix(h3(i + o.xxy), h3(i + o.yxy), f.x), mix(h3(i + o.xyy), h3(i + o.yyy), f.x), f.y), f.z); }
  vec3 ramp(float q, vec3 a, vec3 b, vec3 c, vec3 d){ return q < .22 ? mix(a, b, q / .22) : q < .55 ? mix(b, c, (q - .22) / .33) : mix(c, d, min(1., (q - .55) / .45)); }
  void main(){ vec3 d = normalize(v); d.y = abs(d.y);            // below the horizon is a mirror, seen through the open plain
    float w1 = clamp(e, 0., 1.), w2 = clamp(e - 1., 0., 1.), w3 = clamp(e - 2., 0., 1.);
    float q = asin(clamp(d.y, 0., 1.)) / 1.5708, a = atan(d.x, -d.z), row = floor(q * 30.);
    a += (h(vec2(row, s)) - .5) * .7 * w3 * step(.6, h(vec2(row, s + 5.)));
    vec3 c = ramp(q, vec3(.57, .66, 1.), vec3(.1, .16, .85), vec3(.02, .035, .3), vec3(.004, .004, .03));
    c = mix(c, ramp(q, vec3(.3, .85, 1.), vec3(.06, .22, 1.), vec3(.03, .03, .5), vec3(.006, .004, .06)), w1);
    c = mix(c, ramp(q, vec3(.72, .6, 1.), vec3(.3, .1, 1.), vec3(.09, .015, .42), vec3(.012, .002, .07)), w2);
    c = mix(c, ramp(q, vec3(.004, .006, .05), vec3(.02, .05, .6), vec3(.08, .3, 1.), vec3(.5, .75, 1.)), w3);
    float turn = a + ph * .12; vec3 dome = vec3(cos(turn), sin(turn), 0.);
    float cl = n3(dome * mix(3., 2., w1) + vec3(0., 0., q * mix(26., 40., w1) + ph * .1));
    c = mix(c, vec3(.6, .7, 1.), smoothstep(.62, .85, cl) * (1. - smoothstep(.3, .75, q)) * mix(.22, .5, w1) * (1. - .5 * w3));
    vec2 g = vec2((a / 6.28318 + .5) * 260., q * mix(130., 9., w1) + ph * mix(0., .9, w1) * (.5 + h(vec2(floor((a / 6.28318 + .5) * 260.), 3.)))), st = floor(g);   // stars, which stretch and fall like rain
    c += vec3(.8, .9, 1.) * step(mix(.988, .955, w1), h(st)) * step(abs(fract(g.x) - .5), mix(.3, .14, w1)) * smoothstep(.14, .3, q) * (1. - fract(g.y) * w1) * .8;
    float ray = sin(a * 12. + q * 7. * w2 + ph * .5), ring = sin(q * 24. - ph * 1.1);
    c = mix(c, c * 2.1 + vec3(.05, .03, .16), smoothstep(-.1, .1, ray) * w2 * .55 * smoothstep(.03, .3, q));      // a slow fan of light
    c = mix(c, vec3(.01, .015, .12), step(0., ray * ring) * w3 * .72 * smoothstep(.02, .16, q));                    // then a falling checkerboard
    c = pow(max(c, 0.), vec3(1.75));
    vec3 m = normalize(vec3(-70., 88., -200.)), r = normalize(cross(vec3(0., 1., 0.), -m)), up = cross(-m, r); float z = dot(d, m);
    vec2 k = vec2(dot(d, r), dot(d, up)) / z / (.19 + .05 * w2 + .05 * w3); k.x += (h(vec2(floor(k.y * 9.), s)) - .5) * .5 * w3;
    if (z > 0. && dot(k, k) < 1.) { vec2 uv = k * .5 + .5; c = h(vec2(floor(uv.y * 14.), 7.)) < w2 * 1.01 ? texture2D(eye, uv).rgb : texture2D(moon, uv).rgb; }   // the moon opens into an eye
    c += vec3(.55, .75, 1.) * smoothstep(.16, 0., abs(acos(clamp(z, -1., 1.)) - wave * 3.)) * max(0., 1. - wave);
    gl_FragColor = vec4(c, 1.); }` });
const dome = mesh(new T.SphereGeometry(300, 32, 20), skyM); dome.frustumCulled = false; dome.renderOrder = -1;
const FOG = [0x2c3fe0, 0x2f74ff, 0x6a35e0, 0x101a70].map(c => new T.Color(c)), AIR = [0xb9c6ff, 0xb0e2ff, 0xd6bcff, 0xc4e4ff].map(c => new T.Color(c));
const blend = (out, list, x) => { const k = Math.min(list.length - 2, Math.floor(x)); return out.lerpColors(list[k], list[k + 1], x - k); };
let awake = 0, wakeN = 0;
function skyline(t, dt, at) {
  const v = g.ball.speed * 3.6, n = set.sky && mode !== 'menu' && g.phase !== 'serve' ? WAKE.filter(w => v >= w).length : 0, u = skyM.uniforms;
  if (n > wakeN) u.wave.value = 0; wakeN = n; u.wave.value = Math.min(9, calm.matches ? 9 : u.wave.value + dt * 1.1);
  awake += Math.max(-dt * 2.2, Math.min(dt * 1.1, n - awake)); u.e.value = awake;
  if (!calm.matches) { u.ph.value += dt * (0.25 + awake * 1.1); u.s.value = Math.floor(t * 2) % 89;   // slow steps: nothing up there may flash quickly
   }
  blend(scene.fog.color, FOG, awake); blend(glow.color, AIR, awake); dome.position.set(at.x, 0, at.z);
}
{
  // the city below and around
  const win = (n, on) => paint(128, 256, (c, w, h) => { c.fillStyle = '#080920'; c.fillRect(0, 0, w, h); for (let y = 4; y < h; y += 16) for (let x = 4; x < w; x += 16) { c.fillStyle = Math.random() < on ? ['#8fa0ff', '#5a6cf0', '#4fc4e0'][Math.floor(rnd(0, 3)) % n] : '#0e1140'; c.fillRect(x, y, 9, 8); } });
  const towers = [win(2, 0.16), win(3, 0.1), win(1, 0.06)];
  for (let k = 0; k < 74; k++) {
    const a = k * 2.39996, r = 38 + (k % 5) * 24 + rnd(0, 14), w = rnd(9, 20), h = rnd(4, 20) + r * 0.17, t = towers[k % 3].clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(Math.round(w / 8), Math.round((h + 60) / 16));
    const b = mesh(new T.BoxGeometry(w, h + 60, w), new T.MeshBasicMaterial({ map: t }), city, Math.cos(a) * r, h / 2 - 30, Math.sin(a) * r * 1.15); b.rotation.y = (k % 4) * 0.12;
    if (k % 4 === 0) box(0.3, 9, 0.3, black, city, b.position.x, h + 4, b.position.z);
  }
  mesh(new T.PlaneGeometry(700, 700), lit(0x2436c8), city, 0, -34, 0).rotation.x = -Math.PI / 2;
  // roof
  const slab = box(24, 4, 38, night, city, 0, -2.06, 0); slab.castShadow = false; slab.receiveShadow = true;
  const floor = mesh(new T.PlaneGeometry(16, 28), new T.MeshLambertMaterial({ map: paint(1024, 1792, (c, w, h) => {
    c.fillStyle = '#b4bfee'; c.fillRect(0, 0, w, h);
    for (let y = 0; y < 14; y++) for (let x = 0; x < 8; x++) { c.fillStyle = `rgba(${Math.random() < 0.5 ? '255,255,255' : '40,56,190'},${rnd(0.02, 0.16)})`; c.fillRect(x * 128 + 3, y * 128 + 3, 122, 122); }
    c.strokeStyle = '#4656c8'; c.lineWidth = 4; for (let x = 0; x <= 8; x++) { c.beginPath(); c.moveTo(x * 128, 0); c.lineTo(x * 128, h); c.stroke(); } for (let y = 0; y <= 14; y++) { c.beginPath(); c.moveTo(0, y * 128); c.lineTo(w, y * 128); c.stroke(); }
    c.fillStyle = '#0b0d2e'; thorn(c, w / 2, h / 2, 470, 4, 0, 0.1); thorn(c, w / 2, h / 2, 250, 4, Math.PI / 4, 0.12); c.fillRect(0, h / 2 - 7, w, 14); c.fillStyle = '#b4bfee'; thorn(c, w / 2, h / 2, 120, 4, 0, 0.16);
    c.fillStyle = '#0b0d2e'; c.font = `150px ${FONT}`; c.textAlign = 'center'; for (const s of [0, 1]) { c.save(); c.translate(w / 2, h / 2); c.rotate(s * Math.PI); c.fillText('音速', 0, 640); c.restore(); }
    for (const y of [0, h - 40]) for (let x = -40; x < w; x += 80) { c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x + 40, y); c.lineTo(x + 80, y); c.lineTo(x + 40, y + 40); c.fill(); }
  }, true) }), city); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true;
  // cage: kerb, posts, wire
  const link = paint(64, 64, c => { c.strokeStyle = '#dfe5ff'; c.lineWidth = 3; for (const s of [-64, 0, 64]) { c.beginPath(); c.moveTo(s, 0); c.lineTo(s + 64, 64); c.moveTo(s + 64, 0); c.lineTo(s, 64); c.stroke(); } });
  for (const s of [-1, 1]) for (const [len, side] of [[28.4, 1], [16.4, 0]]) {
    const f = new T.Group(); f.position.set(side ? s * (R.x + 0.12) : 0, 0, side ? 0 : s * (R.z + 0.12)); if (side) f.rotation.y = Math.PI / 2; city.add(f);
    const t = link.clone(); t.needsUpdate = true; t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(len / 0.8, R.h / 0.8);
    mesh(new T.PlaneGeometry(len, R.h), new T.MeshBasicMaterial({ map: t, transparent: true, opacity: 0.3, side: T.DoubleSide, depthWrite: false }), f, 0, R.h / 2, 0);
    box(len, 0.35, 0.24, black, f, 0, 0.17, 0); box(len, 0.12, 0.12, steel, f, 0, R.h, 0); box(len, 0.07, 0.07, steel, f, 0, R.h / 2, 0);
    for (let x = -len / 2; x <= len / 2 + 0.1; x += len / 4) box(0.12, R.h, 0.12, steel, f, x, R.h / 2, 0);
  }
  // power poles and too many wires
  const poles = [[-11, -17], [-11.5, 2], [-11, 18], [11.5, -18], [11, 0], [11.5, 17]], tops = poles.map(([x, z]) => { box(0.34, 15, 0.34, black, city, x, 7.4, z); for (const y of [13.4, 12.2]) box(3.4, 0.2, 0.2, black, city, x, y, z); mesh(new T.CylinderGeometry(0.45, 0.45, 1.3, 10), night, city, x + 0.6, 10.8, z); return [x, z]; });
  const line = new T.LineBasicMaterial({ color: 0x05061a });
  const wire = (a, b, sag) => city.add(new T.Line(new T.BufferGeometry().setFromPoints(Array.from({ length: 17 }, (_, k) => new T.Vector3().lerpVectors(a, b, k / 16).add(new T.Vector3(0, -sag * Math.sin(Math.PI * k / 16), 0)))), line));
  const V = (x, y, z) => new T.Vector3(x, y, z);
  for (const [i, j] of [[0, 1], [1, 2], [3, 4], [4, 5], [0, 3], [2, 5], [1, 4]]) for (const [y, o] of [[13.5, -1.5], [13.5, 0], [13.5, 1.5], [12.3, -1], [12.3, 1]]) wire(V(tops[i][0] + o, y, tops[i][1]), V(tops[j][0] + o, y, tops[j][1]), rnd(0.6, 2.2));
  for (const [x, z] of tops) for (const o of [-1.5, 0, 1.5]) wire(V(x + o, 13.5, z), V(x * 6 + o * 4, rnd(16, 26), z * 4), 5);
  // billboards: eyes on both long sides
  for (const s of [-1, 1]) { const b = new T.Group(); b.position.set(s * 27, 13, s * -4); b.rotation.y = -s * Math.PI / 2; city.add(b); mesh(new T.PlaneGeometry(26, 9.75), new T.MeshBasicMaterial({ map: eyesPrint, fog: false }), b); box(27, 10.6, 0.6, black, b, 0, 0, -0.4); for (const x of [-10, 0, 10]) box(0.7, 44, 0.7, black, b, x, -25, -0.6); }
  [[-19, -22, 0.7, '破壊', 1], [20, -25, -0.6, '無限', 0], [19, 23, -2.4, '危険', 1], [-18, 25, 2.5, '音速', 0]].forEach(([x, z, r, word, inv]) => { const b = new T.Group(); b.position.set(x, 9, z); b.rotation.y = r; city.add(b); mesh(new T.PlaneGeometry(5, 15), new T.MeshBasicMaterial({ map: wordPrint(word, inv), fog: false }), b, 0, 0, 0.3); box(5.4, 15.4, 0.5, black, b, 0, 0, 0); box(0.6, 40, 0.6, black, b, 0, -26, 0); });
}
// chrome thorns, turning faster as the rocket speeds up
const chrome = new T.MeshMatcapMaterial({ fog: false, matcap: paint(128, 128, c => { const q = c.createLinearGradient(0, 0, 0, 128); [[0, '#ffffff'], [0.3, '#aebcff'], [0.47, '#3446d8'], [0.5, '#04041a'], [0.56, '#4c60ff'], [0.75, '#e9edff'], [1, '#7f92ff']].forEach(p => q.addColorStop(...p)); c.fillStyle = q; c.fillRect(0, 0, 128, 128); }) });
const thornGeo = (() => { const f = new T.Shape(), n = 4; for (let k = 0; k <= n * 2; k++) { const a = k * Math.PI / n, long = k % 4 === 0 ? 1 : 0.62, p = [Math.cos(a) * long, Math.sin(a) * long]; if (k % 2 === 0) { if (!k) f.moveTo(...p); else f.quadraticCurveTo(Math.cos(a - Math.PI / n) * 0.1, Math.sin(a - Math.PI / n) * 0.1, ...p); } } const g3 = new T.ExtrudeGeometry(f, { depth: 0.04, bevelSize: 0.05, bevelThickness: 0.09, bevelSegments: 2, curveSegments: 8 }); g3.center(); return g3; })();
const floats = new T.Group(); scene.add(floats);
const thorns = [[-15, 20, -34, 7], [17, 24, -46, 9], [24, 17, 22, 5], [-26, 25, 24, 8], [2, 28, 44, 9], [-20, 15, -8, 3], [16, 12, 7, 2.2]].map(([x, y, z, s]) => { const m = mesh(thornGeo, chrome, floats, x, y, z); m.scale.setScalar(s); m.rotation.set(0, rnd(0, 6), Math.PI / 2); return m; });
// The open plain: still water to the horizon that mirrors the sky, a white line where players stop, and wreckage far outside it.
{
  const water = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { fog: { value: scene.fog.color } },
    vertexShader: 'varying vec3 w; varying float far; void main(){ vec4 q = modelMatrix * vec4(position, 1.); w = q.xyz; q = viewMatrix * q; far = length(q.xyz); gl_Position = projectionMatrix * q; }',
    fragmentShader: `uniform vec3 fog; varying vec3 w; varying float far;
    float line(vec2 p, float n, float width){ vec2 q = abs(fract(p / n + .5) - .5) * n; return step(min(q.x, q.y), width); }
    void main(){ float r = length(w.xz), near = exp(-far * .03), a = mix(.08, .34, near); vec3 c = mix(fog * .6, vec3(.1, .16, .62), near);
      if (r < 40.) { c = mix(c, vec3(.2, .3, .85), .5); a = max(a, .3); }
      float l = max(line(w.xz, 2., .03 + far * .0012) * exp(-far * .035) * .6, line(w.xz, 10., .06 + far * .003) * exp(-far * .012)); c = mix(c, vec3(.75, .85, 1.), l); a = max(a, l);
      if (abs(r - 40.) < .3 + far * .006) { c = vec3(1.); a = 1.; }
      gl_FragColor = vec4(c, a); }` });
  const flat = (geo, m, y) => { const k = mesh(geo, m, plain, 0, y, 0); k.rotation.x = -Math.PI / 2; k.renderOrder = y * 100 - 9; return k; };   // from the bottom up
  flat(new T.PlaneGeometry(900, 900, 24, 24), water, 0);
  flat(new T.PlaneGeometry(120, 120), new T.ShadowMaterial({ opacity: 0.45, color: 0x05061a, depthWrite: false }), 0.01).receiveShadow = true;
  flat(new T.PlaneGeometry(26, 26), new T.MeshBasicMaterial({ transparent: true, depthWrite: false, map: paint(1024, 1024, c => { c.fillStyle = '#0b0d2e'; thorn(c, 512, 512, 505, 4, 0, 0.1); thorn(c, 512, 512, 270, 4, Math.PI / 4, 0.12); c.fillStyle = '#c4ceff'; thorn(c, 512, 512, 130, 4, 0, 0.16); }) }), 0.015);
  const posts = new T.InstancedMesh(new T.BoxGeometry(0.35, 1.3, 0.35), lit(0xffffff), 48), at = new T.Matrix4(); for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24; posts.setMatrixAt(k, at.makeTranslation(Math.cos(a) * O.r, 0.65, Math.sin(a) * O.r)); } plain.add(posts);
  const sign = (x, z, y, tilt, w, h, map) => { const b = new T.Group(); b.position.set(x, y, z); b.rotation.y = Math.atan2(-x, -z); plain.add(b); const k = new T.Group(); k.rotation.z = tilt; b.add(k); mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map, fog: false }), k, 0, 0, 0.6); box(w * 1.04, h * 1.05, 1, black, k, 0, 0, 0).castShadow = false; };
  sign(-74, -26, 14, 0.12, 64, 24, eyesPrint); sign(78, 22, 12, -0.16, 64, 24, eyesPrint);
  [[58, -62, 0.2, '破壊', 1], [-60, 56, -0.14, '無限', 0], [34, 78, 0.1, '危険', 1], [-36, -84, -0.24, '音速', 0]].forEach(([x, z, r, word, inv]) => sign(x, z, 17, r, 15, 45, wordPrint(word, inv)));
  // power poles wading out to the horizon
  const line = new T.LineBasicMaterial({ color: 0x05061a });
  for (const [ax, az, dx, dz] of [[-52, -120, 3, 30], [54, -120, -2, 30]]) { let last = null;
    for (let k = 0; k < 9; k++) { const x = ax + dx * k, z = az + dz * k, y = 22 + (k * 7 % 3), tops = [-4, 0, 4].map(o => new T.Vector3(x + o, y - 1.5, z)); const p = box(0.9, y + 4, 0.9, black, plain, x, y / 2 - 2, z); p.rotation.z = (k * 5 % 4 - 1.5) * 0.04; box(10, 0.5, 0.5, black, plain, x, y - 1.5, z);
      if (last) tops.forEach((q, i) => plain.add(new T.Line(new T.BufferGeometry().setFromPoints(Array.from({ length: 13 }, (_, n) => new T.Vector3().lerpVectors(last[i], q, n / 12).add(new T.Vector3(0, -3 * Math.sin(Math.PI * n / 12), 0)))), line))); last = tops; } }
}
function dress() { const wide = set.stage === 'open'; plain.visible = wide; city.visible = !wide; floats.scale.setScalar(wide ? 2.4 : 1); const c = sun.shadow.camera, n = wide ? 30 : 18; Object.assign(c, { left: -n, right: n, top: n, bottom: -n }); c.updateProjectionMatrix(); }
dress();
// A wall of old screens and speakers at each end.
const board = document.createElement('canvas'); board.width = 256; board.height = 192;
const boardTex = new T.CanvasTexture(board); boardTex.encoding = T.sRGBEncoding;
const cones = [];
{
  const kanji = ch => new T.MeshBasicMaterial({ map: paint(96, 72, (c, w, h) => { c.fillStyle = '#1626c8'; c.fillRect(0, 0, w, h); c.fillStyle = '#eef1ff'; if (ch) { c.font = `58px ${FONT}`; c.textAlign = 'center'; c.fillText(ch, 48, 57); } else for (let k = 0; k < 700; k++) { c.fillStyle = k % 2 ? '#eef1ff' : '#080a2a'; c.fillRect(rnd(0, w), rnd(0, h), 4, 2); } }, true) });
  const screens = ['音', '', '速', '破', '', '壊'].map(kanji), rim = mat(0x6f7ee0, { emissive: 0x1a2270 });
  for (const [home, s, far, big] of [[city, -1, R.z + 1.5, 1], [city, 1, R.z + 1.5, 1], [plain, -1, O.r + 12, 3], [plain, 1, O.r + 12, 3]]) {
    const w = new T.Group(); w.position.set(0, 0, s * far); w.scale.setScalar(big); if (s > 0) w.rotation.y = Math.PI; home.add(w);
    box(5.2, 4.1, 1.4, black, w, 0, 4.6, -0.2); mesh(new T.PlaneGeometry(4.8, 3.6), new T.MeshBasicMaterial({ map: boardTex }), w, 0, 4.6, 0.52);
    for (let k = 0; k < 6; k++) { const x = (k % 3 - 1) * 1.76, y = k < 3 ? 1.75 : 7.4; box(1.7, 1.4, 1.3, rim, w, x, y, -0.2); mesh(new T.PlaneGeometry(1.45, 1.1), screens[k], w, x, y, 0.47); }
    box(5.3, 1, 1.4, black, w, 0, 0.5, -0.2);
    for (const x of [-4.4, 4.4]) for (const y of [1.55, 4.6]) { box(3.1, 3, 1.4, black, w, x, y, -0.2); for (const [r, dx, dy] of [[1.05, 0, -0.25], [0.3, -1.0, 1.1], [0.3, 1.0, 1.1]]) { const c = new T.Group(); c.position.set(x + dx, y + dy, 0.52); w.add(c); mesh(new T.CircleGeometry(r, 20), rim, c); mesh(new T.CircleGeometry(r * 0.84, 20), steel, c, 0, 0, 0.02); mesh(new T.CircleGeometry(r * 0.4, 16), black, c, 0, 0, 0.04); cones.push(c); } }
  }
}
let boardMsg = '';
function paintBoard() {
  const c = board.getContext('2d'); c.fillStyle = '#1a2ad8'; c.fillRect(0, 0, 256, 192); c.textAlign = 'center'; c.fillStyle = '#f2f5ff';
  if (boardMsg) { c.fillStyle = '#ff1a2e'; c.font = `58px ${FONT}`; c.fillText(boardMsg, 128, 116); }
  else { c.font = `100px ${FONT}`; c.fillText(kmh(), 128, 118); c.font = `30px ${FONT}`; c.fillStyle = '#8ff2ff'; c.fillText('KM/H', 128, 164); }
  for (let k = 0; k < 4; k++) { const y = Math.floor(rnd(0, 170)), h = Math.floor(rnd(4, 16)); c.drawImage(board, 0, y, 256, h, Math.floor(rnd(-14, 14)), y, 256, h); }
  c.fillStyle = '#00000050'; for (let y = 0; y < 192; y += 4) c.fillRect(0, y, 256, 1); boardTex.needsUpdate = true;
}
const kmh = () => Math.round(g.ball.speed * 3.6);

// Models made in Blender (blender/*.blend, exported to rival.js and rocket.js): rigid parts on a skeleton, one flat pixel sheet, and sheets of faces.
const raw = b => Uint8Array.from(atob(b), c => c.charCodeAt(0)), lin = Float32Array.from({ length: 256 }, (_, k) => k / 255 <= 0.04045 ? k / 255 / 12.92 : ((k / 255 + 0.055) / 1.055) ** 2.4);
function model(M, root) {
  const rig = {}, sheets = {}, parts = {};
  for (const [n, { w, h, pal, px }] of Object.entries(M.tex)) {
    const q = raw(px), d = new Uint8Array(w * h * 4); q.forEach((k, i) => { if (k < 255) d.set([pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2], 255], i * 4); });
    const t = new T.DataTexture(d, w, h), flat = !n.endsWith('_color'); t.encoding = T.sRGBEncoding; t.wrapS = t.wrapT = T.RepeatWrapping; t.needsUpdate = true;
    sheets[n.split('_')[1]] = new T.MeshBasicMaterial({ map: t, vertexColors: true, alphaTest: 0.5, side: T.DoubleSide, polygonOffset: flat, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  for (const n of Object.keys(M.bones)) rig[n] = new T.Group();
  for (const [n, { at, parent }] of Object.entries(M.bones)) { const o = parent ? M.bones[parent].at : [0, 0, 0]; rig[n].position.set(at[0] - o[0], at[1] - o[1], at[2] - o[2]); (parent ? rig[parent] : root).add(rig[n]); }
  for (const [n, { bone, tex, p, u, c }] of Object.entries(M.parts)) {
    const k = new T.BufferGeometry(); k.setAttribute('position', new T.BufferAttribute(Float32Array.from(new Int16Array(raw(p).buffer), x => x / 8192), 3)); k.setAttribute('uv', new T.BufferAttribute(new Uint16Array(raw(u).buffer), 2, true)); k.setAttribute('color', new T.BufferAttribute(Float32Array.from(raw(c), x => lin[x]), 3));
    parts[n] = mesh(k, sheets[tex.split('_')[1]], rig[bone]); parts[n].castShadow = tex.endsWith('_color');
  }
  return { rig, parts, pick: (sheet, n, cols, rows) => sheets[sheet].map.offset.set(n % cols / cols, -Math.floor(n / cols) / rows) };
}

// ---------- the rocket: nose up +y, flame down -y, its back towards +z ----------
const rocket = new T.Group(), spin = new T.Group(); scene.add(rocket); rocket.add(spin); rocket.scale.setScalar(1.3);
const ammo = model(self.ROCKET, spin), REYES = { angry: 0, furious: 1, wide: 2, shut: 3, happy: 4, dizzy: 5, sly: 6, star: 7 }, RMOUTH = { grin: 0, bite: 1, open: 2, roar: 3, flat: 4, wavy: 5, small: 6, tongue: 7 };
let roll = 0, dazed = 0; const side = new T.Vector3(1, 0, 0), back = new T.Vector3(), facing = new T.Matrix4();
const core = sprite(soft, 0xfff0b8, { blending: T.AdditiveBlending }); core.position.y = -0.6; core.scale.setScalar(0.7); rocket.add(core);
const aura = sprite(soft, RED, { opacity: 0.5, fog: false }); scene.add(aura);
const under = mesh(new T.CircleGeometry(0.45, 24), new T.MeshBasicMaterial({ color: 0x05061a, transparent: true, opacity: 0.6, depthWrite: false })); under.rotation.x = -Math.PI / 2; under.position.y = 0.02;
const UP = new T.Vector3(0, 1, 0), v3 = new T.Vector3(), aimV = new T.Vector3();

// ---------- puffs: smoke, air, sparks, explosions ----------
function pixels(n, at) { const d = new Uint8Array(n * n * 4), c = new T.Color(); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const h = at(x - n / 2 + 0.5, y - n / 2 + 0.5); if (h != null) d.set([h >> 16, h >> 8 & 255, h & 255, 255], (y * n + x) * 4); } const t = new T.DataTexture(d, n, n); t.encoding = T.sRGBEncoding; t.needsUpdate = true; return t; }
const cloud = pixels(20, (x, y) => Math.hypot(x, y) < 7.6 + 1.6 * Math.sin(Math.atan2(y, x) * 5) ? 0xffffff : null);
const puffs = Array.from({ length: 170 }, () => { const s = sprite(soft); s.visible = false; scene.add(s); return { s, v: new T.Vector3(), t: 1, life: 0, a: 0, b: 0, o: 0 }; });
let puffN = 0;
function puff(x, y, z, vx, vy, vz, life, from, to, col, o = 0.6, glow = false, map = cloud) {
  const p = puffs[puffN++ % puffs.length]; p.s.position.set(x, y, z); p.v.set(vx, vy, vz); Object.assign(p, { t: 0, life, a: from, b: to, o });
  p.s.material.map = map; p.s.material.color.setHex(col); p.s.material.blending = glow ? T.AdditiveBlending : T.NormalBlending; p.s.visible = true;
}
const burst = (at, n, col, v, size = 0.3) => { for (let k = 0; k < n; k++) { v3.randomDirection().multiplyScalar(v * rnd(0.3, 1)); puff(at.x, at.y, at.z, v3.x, v3.y, v3.z, rnd(0.3, 0.7), size, size * 0.3, col, 1, false, spark); } };
function boom(at) {
  puff(at.x, at.y, at.z, 0, 0, 0, 0.16, 2, 5, 0xff8a6a, 0.8, true);
  for (let k = 0; k < 14; k++) { v3.randomDirection().multiplyScalar(rnd(2, 7)); puff(at.x, at.y, at.z, v3.x, v3.y, v3.z, rnd(0.25, 0.5), 1, 2, RED, 0.95); }
  for (let k = 0; k < 26; k++) { v3.randomDirection().multiplyScalar(rnd(1, 5)); puff(at.x, at.y, at.z, v3.x, Math.abs(v3.y), v3.z, rnd(0.7, 1.4), 0.7, 2, k % 3 ? 0x5a68d8 : 0xffffff, 0.7); }
}
const waves = Array.from({ length: 12 }, () => ({ m: null, t: 9, d: new T.Vector3() })); let waveN = 0;
function blow(p) { const d = S.dirOf(p.yaw, p.pitch), o = S.eye(p); for (let k = 0; k < 3; k++) { const w = waves[waveN++ % waves.length]; w.t = -k * 0.045; w.d.set(d.x, d.y, d.z); w.m.position.set(o.x + d.x * 0.9, o.y - 0.12 + d.y * 0.9, o.z + d.z * 0.9); w.m.quaternion.setFromUnitVectors(v3.set(0, 0, 1), w.d); w.m.material.color.setHex(p === g.p[0] ? YOU : BOT); } }
// Pixel effects: every frame is drawn as square pixels, white inside and the hitter's colour outside, and changes shape instead of fading.
const spike = (x, y) => (Math.sqrt(Math.abs(x)) + Math.sqrt(Math.abs(y))) ** 2, turned = (x, y) => spike((x + y) * 0.72, (x - y) * 0.72);
const chips = (x, y, r, half) => { for (let k = 0; k < 8; k++) { const q = k * Math.PI / 4 + 0.39; if (Math.abs(x - Math.cos(q) * r) < half && Math.abs(y - Math.sin(q) * r) < half) return true; } return false; };
const POP = Object.fromEntries([YOU, BOT].map(col => [col, [
  (x, y) => spike(x, y) < 14 ? 0xffffff : spike(x, y) < 21 ? col : null,
  (x, y) => spike(x, y) < 25 || turned(x, y) < 16 ? 0xffffff : spike(x, y) < 32 || turned(x, y) < 25 ? col : null,
  (x, y) => spike(x, y) < 9 ? null : spike(x, y) < 24 || turned(x, y) < 20 ? 0xffffff : spike(x, y) < 32 || turned(x, y) < 28 ? col : null,
  (x, y) => { const r = Math.hypot(x, y); return chips(x, y, 21, 2.6) ? 0xffffff : r > 13 && r < 16 ? col : spike(x, y) < 32 && r > 18 ? col : null; },
  (x, y) => { const r = Math.hypot(x, y); return chips(x, y, 25, 2.1) ? 0xffffff : r > 19 && r < 21 && Math.abs(x) + Math.abs(y) > 23 ? col : null; },
  (x, y) => chips(x, y, 28.5, 1.1) ? col : null,
].map(f => pixels(64, f))]));
const pops = Array.from({ length: 6 }, () => { const s = sprite(POP[YOU][0], 0xffffff, { alphaTest: 0.5, fog: false }); s.visible = false; scene.add(s); return { s, t: 9, col: YOU }; }); let popN = 0;
function pop(at, col, size) { const p = pops[popN++ % pops.length]; p.t = 0; p.col = col; p.s.position.set(at.x, at.y, at.z); p.s.scale.setScalar(size); p.s.material.rotation = rnd(-0.3, 0.3); }
const spark = pixels(16, (x, y) => spike(x, y) < 8 ? 0xffffff : null);
const RING = [(r, x, y) => r > 13 && r < 15.6, (r, x, y) => r > 13.4 && r < 15.6 && Math.abs(Math.abs(x) - Math.abs(y)) > 4, (r, x, y) => r > 13.6 && r < 15.6 && Math.abs(Math.abs(x) - Math.abs(y)) > 12].map(f => pixels(32, (x, y) => f(Math.hypot(x, y), x, y) ? 0xffffff : null)), ringTex = RING[0];
// shout rings left along the path when a rocket is sent back
function shoutRings(b, col) { for (let k = 0; k < 3; k++) { const w = waves[waveN++ % waves.length]; w.t = -k * 0.05; w.d.set(b.d.x, b.d.y, b.d.z); w.m.position.set(b.x + b.d.x * k * 0.7, b.y + b.d.y * k * 0.7, b.z + b.d.z * k * 0.7); w.m.quaternion.setFromUnitVectors(v3.set(0, 0, 1), w.d); w.m.material.color.setHex(k ? col : 0xffffff); } }
for (const w of waves) { w.m = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, alphaTest: 0.5, depthWrite: false, side: T.DoubleSide })); w.m.visible = false; }
const ripples = Array.from({ length: 5 }, () => { const m = mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: ringTex, transparent: true, alphaTest: 0.5, depthWrite: false, side: T.DoubleSide })); m.visible = false; return { m, t: 9 }; }); let ripN = 0;
function ripple(b, axis) { const r = ripples[ripN++ % ripples.length]; r.t = 0; r.m.position.set(b.x, b.y, b.z); r.m.rotation.set(axis === 'y' ? Math.PI / 2 : 0, axis === 'x' ? Math.PI / 2 : 0, 0); }
const dots = Array.from({ length: 26 }, () => { const m = mesh(new T.SphereGeometry(0.1, 10, 8), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false })); m.visible = false; return m; });
const halo = mesh(new T.TorusGeometry(0.62, 0.025, 8, 48), new T.MeshBasicMaterial({ color: 0xffffff }));
const pointer = new T.Group(); scene.add(pointer); pointer.rotation.order = 'YXZ';
mesh(new T.CylinderGeometry(0.012, 0.012, 2.6, 6), new T.MeshBasicMaterial({ color: RED, transparent: true, opacity: 0.8 }), pointer, 0, 0, -2.2).rotation.x = Math.PI / 2;

// The rival
const foe = new T.Group(), body = new T.Group(); scene.add(foe); foe.add(body);
const EYES = { open: 0, half: 1, shut: 2, happy: 3, angry: 4, wide: 5, dizzy: 6 }, MOUTH = { smile: 0, smirk: 5, wavy: 6, smallO: 8, open: 12, shout: 13, laugh: 14, grit: 15 };
const him3d = model(self.RIVAL, body), rig = him3d.rig; him3d.parts.horn.rotation.z = Math.PI;
const look2 = (eyes, mouth) => { him3d.pick('eyes', eyes, 2, 4); him3d.pick('mouths', mouth, 4, 4); };
let shout = 0;
const mark = mesh(new T.ConeGeometry(0.22, 0.4, 4), lit(RED), foe, 0, 2.75, 0); mark.rotation.x = Math.PI;
const hand = new T.Group(); hand.scale.setScalar(0.5); cam.add(hand);
const hailer = model(self.HAILER, hand), SCREEN = { idle: 0, alert: 2, charge: 3, win: 6, out: 7 }; for (const m of Object.values(hailer.parts)) m.castShadow = false;

// ---------- picture: few pixels, few colours, and glitches that follow the hits ----------
let rt, quad, quadCam, mixM;
if (gl) {
  gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFShadowMap;
  rt = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  mixM = new T.ShaderMaterial({ depthTest: false, uniforms: { t: { value: rt.texture }, res: { value: new T.Vector2(4, 4) }, k: { value: 0 }, f: { value: 0 }, s: { value: 0 } },
    vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 res; uniform float k, f, s; varying vec2 u;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float bayer(vec2 p){ p = mod(floor(p), 4.); vec2 a = mod(p, 2.), b = floor(p / 2.); float x = a.x * 2. + a.y * 3. - 4. * a.x * a.y, y = b.x * 2. + b.y * 3. - 4. * b.x * b.y; return (x * 4. + y + .5) / 16.; }
    void main(){ vec2 p = u, cell = vec2(floor(u.y * 26.), s);
      if (h(cell) < k * .55) p.x += (h(cell + 3.) - .5) * .22 * k;
      vec2 b = floor(u * vec2(12., 8.)); if (h(b + s) < k * .16) p += (vec2(h(b + s + 1.), h(b + s + 2.)) - .5) * .2 * k;
      float o = (.6 + k * 14.) / res.x;
      vec3 c = vec3(texture2D(t, p).rg, texture2D(t, p - vec2(o, 0.)).b);
      c = clamp(c, 0., 1.); c = mix(c * 12.92, 1.055 * pow(max(c, vec3(.0001)), vec3(1. / 2.4)) - .055, step(.0031308, c));
      float l = dot(c, vec3(.3, .55, .15)), red = smoothstep(.12, .3, c.r - max(c.g, c.b));
      c = mix(c, mix(mix(vec3(.03, .03, .16), vec3(.2, .28, .92), smoothstep(.05, .45, l)), vec3(.95, .96, 1.), smoothstep(.45, .85, l)), f * (1. - red));
      float n = mix(13., 6., f); c = floor(c * n + bayer(u * res)) / n; gl_FragColor = vec4(c, 1.); }` });
  quad = new T.Mesh(new T.PlaneGeometry(2, 2), mixM); quad.frustumCulled = false; quadCam = new T.Camera();
}
let glitch = 0, froze = 0;
function render(t) {
  if (!gl) return;
  gl.setRenderTarget(rt); gl.render(scene, cam);
  const q = mixM.uniforms; q.k.value = calm.matches ? 0 : Math.min(1, glitch) * set.glitch; q.f.value = froze; q.s.value = Math.floor(t * 16) % 97;
  gl.setRenderTarget(null); gl.render(quad, quadCam);
}
function resize() {
  const r = cv.getBoundingClientRect(); if (!r.width || !gl) return;
  gl.setPixelRatio(1); gl.setSize(Math.max(2, Math.round(r.width / set.pixel)), Math.max(2, Math.round(r.height / set.pixel)), false); rt.setSize(cv.width, cv.height); mixM.uniforms.res.value.set(cv.width, cv.height);
  cam.aspect = r.width / r.height; cam.fov = set.fov; cam.updateProjectionMatrix();
}

// ---------- menus ----------
function pips() { g.score.forEach((n, i) => { $('pips' + i).innerHTML = Array.from({ length: g.toWin }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join(''); $('pips' + i).setAttribute('aria-label', `${n} of ${g.toWin} rounds`); }); }
function menu(a, b, c) { $('msg').textContent = a; $('sub').textContent = b; $('play').textContent = c; $('over').hidden = false; }
const unlock = () => { if (document.pointerLockElement) document.exitPointerLock(); };
function pause(why = 'Change the bot or the feel below, then carry on.') { if (mode !== 'play') return; mode = 'paused'; for (const k in keys) keys[k] = false; move = look = null; unlock(); menu('Paused', why, 'Resume'); }
function begin() {
  if (mode === 'menu') { g = fresh(); mem = {}; pips(); react(); }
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
    if (e.type === 'round') { yaw = g.p[0].yaw; pitch = 0.05; boardMsg = ''; glitch = 0.25; paintBoard(); }
    else if (e.type === 'hit') {
      if (e.i) shout = 0.9;
      glitch = 0.35 + heat * 0.65;
      pop(b, e.i ? BOT : YOU, e.perfect ? 3.4 : 2.6); burst(b, 6 + heat * 6 | 0, e.i ? BOT : YOU, 5 + heat * 6); paintBoard();
      if (!e.i) { shake = 0.05 + heat * 0.12; if (e.perfect || e.again) { say(e.again ? 'Again' : 'Perfect'); sayT = 0.6; } }
      tone(170 + heat * 300, 55, 0.18, 0.28, 'square', b); tone(900 + heat * 900, 300, 0.07, 0.12, 'triangle', b);
    } else if (e.type === 'release') { roll = 1; dazed = 0; pop(b, e.i ? BOT : YOU, 1.8); shoutRings(b, e.i ? BOT : YOU); tone(300, 900 + heat * 900, 0.1, 0.12, 'sawtooth', b); }
    else if (e.type === 'serve') tone(500, 1000, 0.12, 0.14, 'square', b);
    else if (e.type === 'bounce') { dazed = 0.3; ripple(b, e.wall); burst(b, 5, 0xffffff, 3, 0.2); tone(220, 130, 0.07, 0.2, 'triangle', b); }
    else if (e.type === 'swing') { if (!e.i) swingT = 0; else shout = 0.4; blow(g.p[e.i]); tone(700, 160, 0.16, 0.07, 'sawtooth', S.eye(g.p[e.i])); }
    else if (e.type === 'jump' && !e.i) tone(220, 400, 0.08, 0.04, 'triangle');
    else if (e.type === 'dash' && !e.i) tone(160, 520, 0.1, 0.05, 'sawtooth');
    else if (e.type === 'ko') {
      { const at = S.chest(g.p[e.i]); if (!e.i) { const d = S.dirOf(yaw, 0); at.x += d.x * 4; at.z += d.z * 4; } boom(at); }   // your own explosion stays in front of you, not in your eyes
      pips(); tone(140, 28, 0.8, 0.5, 'sawtooth'); tone(320, 40, 0.4, 0.25); glitch = 1.5; boardMsg = 'BREAK'; paintBoard();
      say(e.i ? 'Bot destroyed' : 'You got hit'); if (!e.i) { hurt = 0.6; shake = 0.25; }
    } else if (e.type === 'over') {
      mode = 'menu'; unlock();
      menu(g.score[0] > g.score[1] ? 'You win' : 'Bot wins', `${g.score[0]} to ${g.score[1]}. Longest rally ${g.best.rally} ${g.best.rally === 1 ? 'hit' : 'hits'}, top speed ${Math.round(g.best.speed * 3.6)} km/h.`, 'Play again');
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
  skyline(t, dt, cam.position);
  { const wide = !!g.room.r, x = wide ? Math.round(me.x / 2) * 2 : 0, z = wide ? Math.round(me.z / 2) * 2 : 0; sun.target.position.set(x, 0, z); sun.position.set(x - 11, 26, z - 12); }   // on the plain the shadows follow you
  const mineHold = g.hold?.by === 0, heat = Math.min(1, Math.max(0, (b.speed - 13) / 35));
  // your loudhailer kicks back when it fires and rattles while it holds the rocket
  swingT += dt; const kick = mineHold ? 0.55 : Math.max(0, 1 - swingT / 0.35), rat = mineHold && !calm.matches ? 0.006 : 0, bob = me.ground ? Math.sin(me.run * 1.8) * 0.014 : 0;
  hand.position.set(0.4 - kick * 0.03 + rnd(-rat, rat), -0.235 + bob + kick * 0.02 + rnd(-rat, rat), -0.8 + kick * 0.1); hand.rotation.set(0.1 + kick * 0.25, 0.16, 0.05); hand.visible = !me.out;
  const honk = mineHold ? 1.05 + (calm.matches ? 0 : Math.sin(t * 40) * 0.04) : 1 + Math.sin(Math.min(1, swingT / 0.22) * Math.PI) * 0.2; hailer.rig.bell.scale.set(honk, honk, 2 - honk);
  const own = S.again(g, 0);   // your own shot: 0 to 1 while you wait, 1 when you may hit it again
  hailer.pick('screens', him.out ? SCREEN.win : mineHold ? SCREEN.charge + Math.min(2, Math.floor(g.hold.t / g.hold.dur * 3)) : g.phase === 'live' && !g.hold && b.target === 0 ? (calm.matches || Math.floor(t * 8) % 3 ? SCREEN.alert : SCREEN.idle) : own !== null ? SCREEN.charge + Math.floor(own * 2) : SCREEN.idle + Math.floor(t * 6) % 2, 4, 2);
  // the bot
  foe.position.set(him.x, him.y, him.z); foe.rotation.y = him.yaw;
  body.rotation.x = him.out ? Math.min(1.5, g.t * 6) : 0; body.position.y = him.out ? Math.min(0.25, g.t) : Math.abs(Math.sin(him.run * 1.8)) * 0.05;
  const sp = Math.hypot(him.vx, him.vz), stride = Math.min(0.85, sp * 0.14), step = Math.sin(him.run * 1.8), swing = him.sw >= 0 && him.sw < 0.3 ? 1 : 0, ease = 1 - Math.exp(-dt * 26);
  const turn = (n, x, z = 0) => { const q = rig[n].rotation; q.x += (x - q.x) * ease; q.z += (z - q.z) * ease; };
  for (const [n, k] of [['L', 1], ['R', -1]]) { const a = him.ground ? step * k * stride : k * 0.35 + 0.35; turn('leg' + n, a); turn('shin' + n, him.ground ? -Math.max(0, -Math.cos(him.run * 1.8) * k) * stride * 1.3 : -0.9); }
  const up = swing ? 1.45 : 0.35, bend = swing ? 0.05 : 1.2; turn('armR', up, 0.14); turn('foreR', bend); rig.horn.rotation.x = him.pitch - rig.armR.rotation.x - rig.foreR.rotation.x;
  turn('armL', him.out ? 2.6 : him.ground ? -step * stride * 0.8 : 0.6, him.ground ? -0.22 : -1.1); turn('foreL', 0.35 + stride * 0.7); turn('torso', him.ground ? -stride * 0.14 : 0); rig.head.rotation.x = him.pitch * 0.7;
  const fwd = him.vx * Math.sin(him.yaw) + him.vz * Math.cos(him.yaw); for (let k = 1; k < 6; k++) { const q = rig['tail' + k].rotation; q.x = Math.max(-0.35, Math.min(0.3, fwd * -0.03 - him.vy * 0.03)) * (k > 1 ? 1 : 0.4) + Math.sin(t * 5 - k * 0.7) * 0.05; q.z = Math.sin(t * 3 - k * 0.6) * 0.05; }
  blink -= dt; if (blink < -0.13) blink = rnd(1.5, 4); shout -= dt;
  const near = g.phase === 'live' && b.target === 1 && !g.hold;
  const [eyes, lips] = him.out ? ['dizzy', 'wavy'] : g.p[0].out ? ['happy', 'laugh'] : shout > 0 ? ['angry', 'shout'] : g.hold && g.hold.by === 0 ? ['wide', 'smallO'] : near ? ['angry', b.speed > 30 ? 'grit' : 'smirk'] : ['open', 'smile'];
  look2(EYES[blink < 0 && eyes !== 'dizzy' && eyes !== 'happy' ? 'shut' : eyes], MOUTH[lips]);
  const chased = g.hold ? 1 - g.hold.by : b.target; mark.visible = playing && chased === 1; mark.position.y = 2.75 + Math.sin(t * 9) * 0.07; mark.rotation.y = t * 3; mark.scale.setScalar(Math.max(1, Math.hypot(me.x - him.x, me.z - him.z) / 22));
  // rocket: while it is held it turns to face where it will be sent
  rocket.visible = under.visible = aura.visible = playing;
  if (g.hold) { const p = g.p[g.hold.by], d = S.dirOf(p.yaw, p.pitch); aimV.lerp(v3.set(d.x, d.y, d.z), Math.min(1, dt * 22)); if (aimV.lengthSq() < 0.01) aimV.copy(v3); aimV.normalize(); } else aimV.set(b.d.x, b.d.y, b.d.z);
  // keep its back to the sky so the face stays upright; straight up or down, hold the last roll
  v3.crossVectors(aimV, UP); if (v3.lengthSq() > 0.02) side.copy(v3).normalize(); back.crossVectors(side, aimV).normalize(); v3.crossVectors(aimV, back).normalize(); rocket.quaternion.setFromRotationMatrix(facing.makeBasis(v3, aimV, back)); const jig = g.hold && !calm.matches ? 0.018 : 0; rocket.position.set(b.x + rnd(-jig, jig), b.y + rnd(-jig, jig), b.z + rnd(-jig, jig));
  if (live) { roll = Math.max(0, roll - dt * 1.9); dazed -= dt; }
  spin.rotation.y = roll * roll * Math.PI * 4 + (calm.matches || g.hold ? 0 : Math.sin(t * 7) * 0.14);
  ammo.rig.flame.scale.set(1, (g.hold ? 0.3 : 0.6 + heat * 0.7) * rnd(0.85, 1.12), 1); ammo.pick('flame', Math.floor(t * 14) % 4, 4, 1);
  const puffed = g.hold && !calm.matches ? 1.07 + Math.sin(t * 40) * 0.05 : 1; ammo.rig.warhead.scale.set(puffed, 2 - puffed, puffed);
  const [re, rm] = g.phase === 'serve' ? (g.t < 0.8 ? ['shut', 'flat'] : ['wide', 'small']) : g.hold ? (g.hold.t / g.hold.dur < 0.5 ? ['wide', 'small'] : ['furious', 'bite']) : dazed > 0 ? ['dizzy', 'wavy'] : b.speed > 32 ? ['furious', 'roar'] : b.speed > 20 ? ['angry', 'open'] : ['sly', 'grin'];
  ammo.pick('eyes', REYES[re], 4, 2); ammo.pick('mouths', RMOUTH[rm], 2, 4);
  core.scale.setScalar((0.6 + heat * 0.4) * (1 - froze * 0.6) * rnd(0.85, 1.1));
  aura.position.copy(rocket.position); aura.scale.setScalar((1.7 + heat * 1.1) * Math.max(1, cam.position.distanceTo(rocket.position) / 22)); aura.material.opacity = (0.22 + heat * 0.3) * (1 - froze * 0.7);
  under.position.set(b.x, 0.02, b.z); under.scale.setScalar(Math.max(0.4, 1.3 - b.y / 10));
  if (live && g.phase === 'live' && !g.hold) { smoke += b.speed * dt; for (let n = 0; smoke > 0.42 && n < 6; n++) { smoke -= 0.42; const q = 0.75 + smoke; puff(b.x - b.d.x * q, b.y - b.d.y * q, b.z - b.d.z * q, rnd(-0.3, 0.3), rnd(0, 0.5), rnd(-0.3, 0.3), rnd(0.7, 1.1), 0.32, 0.95, n % 2 ? 0x9a8cab : 0xc9bcd6, 0.62); } }
  if (live && g.hold) { air -= dt; if (air <= 0) { air = 0.035; const p = g.p[g.hold.by], o = S.eye(p), d = S.norm(S.sub(b, o)); puff(o.x + d.x * 0.9, o.y - 0.2, o.z + d.z * 0.9, d.x * 9 + rnd(-1, 1), d.y * 9 + rnd(-1, 1), d.z * 9 + rnd(-1, 1), 0.22, 0.12, 0.6, 0xffffff, 0.45); } }
  halo.visible = !!g.hold; pointer.visible = g.hold?.by === 1;
  if (g.hold) { halo.position.copy(rocket.position); halo.quaternion.copy(cam.quaternion); halo.scale.setScalar(1.7 - g.hold.t / g.hold.dur * 0.85); }
  if (pointer.visible) { pointer.position.copy(rocket.position); pointer.rotation.y = him.yaw; pointer.rotation.x = him.pitch; }
  for (const m of dots) m.visible = false;
  if (mineHold && set.preview) {
    const q = { ...b }; S.release(q, S.dirOf(yaw, pitch), 1); let run = 0, n = 0;
    for (let i = 0; i < 400 && n < dots.length && S.zoneDist(him, q) > 1.4; i++) { S.moveBall(q, him, DT, g.room); run += q.speed * DT; if (run > (g.room.r ? 2 : 1.1)) { run = 0; const m = dots[n++]; m.visible = true; m.position.set(q.x, q.y, q.z); m.material.opacity = 1 - n / 32; } }
  }
  for (const p of puffs) { if (!p.s.visible) continue; p.t += dt; if (p.t >= p.life) { p.s.visible = false; continue; } const f = p.t / p.life; p.v.multiplyScalar(Math.max(0, 1 - dt * 2.2)); p.s.position.addScaledVector(p.v, dt); p.s.scale.setScalar(p.a + (p.b - p.a) * Math.sqrt(f)); p.s.material.opacity = p.o * (1 - f); }
  for (const r of ripples) { r.t += dt; r.m.visible = r.t < 0.6; if (r.m.visible) { r.m.scale.setScalar(0.6 + r.t * 6); r.m.material.map = RING[Math.min(2, Math.floor(r.t / 0.2))]; } }
  for (const w of waves) { w.t += dt; w.m.visible = w.t > 0 && w.t < 0.3; if (w.m.visible) { w.m.position.addScaledVector(w.d, dt * 11); w.m.scale.setScalar(0.4 + w.t * 6); w.m.material.map = RING[Math.min(2, Math.floor(w.t / 0.1))]; } }
  for (const p of pops) { p.t += dt; const k = Math.floor(p.t * 18); p.s.visible = k < 6; if (k < 6) p.s.material.map = POP[p.col][k]; }
  // the city listens: speakers jump on the kick drum, chrome turns with the speed
  const beat = calm.matches || !tunes ? 0 : tunes.pulse(ac.currentTime); for (const c of cones) c.scale.setScalar(1 + beat * 0.12);
  for (const m of thorns) m.rotation.y += dt * (calm.matches ? 0.05 : g.hold ? 0.02 : 0.25 + heat * 2.2);
  if (!calm.matches) floats.rotation.y += dt * (awake < 1 ? awake : awake * 0.12 + 0.88) * 0.06;
  glitch *= Math.exp(-dt * 6); froze += ((g.hold ? 1 : 0) - froze) * Math.min(1, dt * 18);
  // crosshair ring closes in with the rocket and turns red when a blast would connect. For your own shot it is your colour, and dashed while you wait
  const mine = playing && b.target === 0 && !g.hold, d = S.zoneDist(me, b), inn = (mine || own === 1) && d <= S.ZONE && S.facing(me, b);
  $('ring').style.opacity = mine || own === 1 ? 1 : own !== null ? 0.6 : 0; $('ring').classList.toggle('own', own !== null); $('ring').classList.toggle('wait', own !== null && own < 1); $('ring').classList.toggle('in', inn); $('ring').style.transform = `scale(${1 + Math.min(3, Math.max(0, d - S.ZONE) * 0.25)})`;
  v3.set(b.x, b.y, b.z).sub(cam.position); const rel = S.wrap(yaw - Math.atan2(-v3.x, -v3.z)), ang = S.dot(S.norm(v3), S.dirOf(yaw, pitch));
  $('warn').style.display = mine && ang < 0.72 ? 'block' : 'none'; $('warn').style.transform = `rotate(${rel}rad)`;
  $('speed').textContent = kmh(); $('hits').textContent = `km/h, ${g.hits} ${g.hits === 1 ? 'hit' : 'hits'}`;
  sayT = Math.max(0, sayT - dt); $('say').style.opacity = Math.min(1, sayT * 4);
  hurt = Math.max(0, hurt - dt * 0.8); $('hurt').style.opacity = hurt;
  if (live && mine && g.phase === 'live') { beep -= dt; if (beep <= 0) { beep = Math.max(0.05, Math.min(0.5, d / b.speed * 0.35)); tone(1100, 1100, 0.04, 0.1, 'square', b); } }
  loops(live && playing && g.phase === 'live' ? (g.hold ? 0.35 : 1) * (0.6 + heat) / (1 + d * 0.22) : 0, { play: live, heat, hold: live && g.hold ? Math.min(1, g.hold.t / g.hold.dur) : null });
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
  adopt(d?.set); g = fresh(); dress(); react();
  if (Array.isArray(d?.score) && d.score.length === 2 && d.score.every(n => Number.isInteger(n) && n >= 0 && n < g.toWin) && d.score.some(Boolean)) { g.score = d.score.slice(); mode = 'paused'; menu('Paused', 'The page updated. Your score is kept.', 'Resume'); }
  show(); pips(); resize();
  const ro = new ResizeObserver(resize); ro.observe(cv);
  document.fonts?.load(`40px ${FONT}`, KANA).then(() => { prints.forEach(f => f()); paintBoard(); }, () => {});
  requestAnimationFrame(frame);
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ set, score: g.phase === 'over' ? [0, 0] : g.score }));
hot?.ready ? hot.ready(start) : start(hot?.data);
self.loopGame = { get g() { return g; }, get mode() { return mode; }, get view() { return { yaw, pitch, locked }; } };
}
