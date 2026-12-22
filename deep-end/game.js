{
const S = self.Sim, { ARENA: A, DT } = S, $ = id => document.getElementById(id);
const cv = $('c'), ctx = cv.getContext('2d');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const INK = '#05343c', YOU = '#ffd21f', BOT = '#ff7eb6', BALL = '#e8331c';

// ---------- settings ----------
const set = { cfg: { ...S.PRESETS.hybrid }, preset: 'hybrid', level: 'normal', preview: true, sound: true };
const ABOUT = {
  hybrid: 'The mix: homing ball, bendable shots, and a freeze that grows with speed.',
  homing: 'Close to TF2 Dodgeball: sharper homing and almost no freeze.',
  straight: 'Close to Lethal League: straight shots off the walls and a long freeze. Homing only starts after 4 seconds.',
};
const SLIDERS = [
  ['start', 'Starting speed', 300, 1200, 20], ['gain', 'Speed added per hit', 0, 200, 5],
  ['turn', 'Homing strength', 0, 6, 0.1], ['turnGain', 'Homing added per hit', 0, 1, 0.02],
  ['pause', 'Longest freeze (seconds)', 0, 1.5, 0.02],
];
function adopt(o) {                       // only accept known, sane values
  if (!o || typeof o !== 'object') return;
  for (const [k, , lo, hi] of SLIDERS) { const v = o.cfg?.[k]; if (Number.isFinite(v)) set.cfg[k] = Math.max(lo, Math.min(hi, v)); }
  if (o.preset === '' || Object.hasOwn(S.PRESETS, o.preset)) set.preset = o.preset;
  if (Object.hasOwn(S.LEVELS, o.level)) set.level = o.level;
  for (const k of ['preview', 'sound']) if (typeof o[k] === 'boolean') set[k] = o[k];
}
try { adopt(JSON.parse(localStorage.getItem('deep-end'))); } catch {}
const save = () => { try { localStorage.setItem('deep-end', JSON.stringify(set)); } catch {} };

$('sliders').innerHTML = SLIDERS.map(([k, n, lo, hi, st]) =>
  `<label class="s" for="t-${k}">${n}<output id="o-${k}"></output><input type="range" id="t-${k}" min="${lo}" max="${hi}" step="${st}"></label>`).join('');
$('levels').innerHTML = [['easy', 'Easy'], ['normal', 'Normal'], ['hard', 'Hard']].map(([k, n]) => `<button data-l="${k}">${n}</button>`).join('');
$('presets').innerHTML = [['hybrid', 'Hybrid'], ['homing', 'Homing only'], ['straight', 'Straight shots']].map(([k, n]) => `<button data-p="${k}">${n}</button>`).join('');
function show() {
  for (const [k] of SLIDERS) { $('t-' + k).value = set.cfg[k]; $('o-' + k).textContent = +set.cfg[k].toFixed(2); }
  document.querySelectorAll('[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === set.level));
  document.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-pressed', b.dataset.p === set.preset));
  $('about').textContent = ABOUT[set.preset] || 'Your own mix.';
  $('preview').checked = set.preview; $('sound').checked = set.sound;
}
for (const [k] of SLIDERS) $('t-' + k).addEventListener('input', e => { set.cfg[k] = +e.target.value; set.preset = ''; show(); save(); });
$('levels').addEventListener('click', e => { const l = e.target.dataset.l; if (l) { set.level = l; show(); save(); } });
$('presets').addEventListener('click', e => { const p = e.target.dataset.p; if (p) { Object.assign(set.cfg, S.PRESETS[p]); set.preset = p; show(); save(); } });
for (const k of ['preview', 'sound']) $(k).addEventListener('change', e => { set[k] = e.target.checked; save(); });

// ---------- sound ----------
let ac = null;
function wake() { try { ac ??= new (self.AudioContext || self.webkitAudioContext)(); ac.resume?.().catch?.(() => {}); } catch {} }
function tone(f0, f1, dur, vol, type = 'square') {
  if (!ac || !set.sound || ac.state !== 'running') return;
  const o = ac.createOscillator(), v = ac.createGain(), t = ac.currentTime;
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(v).connect(ac.destination); o.start(t); o.stop(t + dur);
}

// ---------- state ----------
let g = S.create(set.cfg), mem = {}, mode = 'menu';      // menu | play | paused
const keys = {}, press = { jump: false, swing: false, dash: false };
const mouse = { x: 900, y: 400 };
let aimBy = 'mouse', shake = 0, flash = 0, trail = [], bits = [], rings = [], said = null;

function pips() {
  g.score.forEach((n, i) => {
    $('pips' + i).innerHTML = Array.from({ length: g.toWin }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('');
    $('pips' + i).setAttribute('aria-label', `${n} of ${g.toWin} rounds`);
  });
}
function menu(title, text, button) {
  $('msg').textContent = title; $('sub').textContent = text; $('play').textContent = button; $('over').hidden = false;
}
function pause() {
  if (mode !== 'play') return;
  mode = 'paused'; for (const k in keys) keys[k] = false;
  menu('Paused', 'Change the bot or the feel below, then carry on.', 'Resume');
}
function go() {
  wake();
  if (mode === 'menu') { g = S.create(set.cfg); mem = {}; trail = []; pips(); }
  mode = 'play'; press.jump = press.swing = press.dash = false; last = performance.now(); acc = 0;
  $('over').hidden = true; cv.focus({ preventScroll: true });
}
$('play').addEventListener('click', go);

// ---------- input ----------
const MAP = { KeyA: 'left', KeyD: 'right', KeyW: 'jump', Space: 'jump', ShiftLeft: 'dash', ShiftRight: 'dash', KeyJ: 'swing',
  ArrowLeft: 'aL', ArrowRight: 'aR', ArrowUp: 'aU', ArrowDown: 'aD' };
addEventListener('keydown', e => {
  if (mode !== 'play') return;
  if (e.code === 'Escape' || e.code === 'KeyP') { e.preventDefault(); return pause(); }
  if (e.ctrlKey || e.metaKey || e.altKey || (document.activeElement !== cv && document.activeElement !== document.body)) return;
  const k = MAP[e.code]; if (!k) return;
  e.preventDefault();
  if (!e.repeat && k in press) press[k] = true;
  keys[k] = true;
  if (k[0] === 'a') aimBy = 'keys';
});
addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = false; });
const point = e => { const r = cv.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * A.w; mouse.y = (e.clientY - r.top) / r.height * A.h; aimBy = 'mouse'; };
addEventListener('pointermove', e => { if (e.pointerType === 'mouse' || e.target === cv) point(e); });
cv.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse' && e.button) return; point(e); if (mode === 'play') press.swing = true; });
cv.addEventListener('contextmenu', e => e.preventDefault());
document.querySelectorAll('[data-k]').forEach(b => {
  const k = b.dataset.k, up = () => { keys[k] = false; };
  b.addEventListener('pointerdown', e => { e.preventDefault(); keys[k] = true; if (k in press) press[k] = true; });
  for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, up);
  b.addEventListener('contextmenu', e => e.preventDefault());
});
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(); });

function myInput() {
  const p = g.p[0], c = S.centre(p);
  let aim = NaN;
  if (aimBy === 'mouse') aim = Math.atan2(mouse.y - c.y, mouse.x - c.x);
  else { const x = !!keys.aR - !!keys.aL, y = !!keys.aD - !!keys.aU; if (x || y) aim = Math.atan2(y, x); }
  const i = { x: !!keys.right - !!keys.left, aim, jump: press.jump, swing: press.swing, dash: press.dash };
  press.jump = press.swing = press.dash = false;
  return i;
}

// ---------- events to feedback ----------
const burst = (x, y, n, col, v) => { for (let k = 0; k < n; k++) { const a = Math.random() * 7, s = v * (0.3 + Math.random()); bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, t: 0, life: 0.35 + Math.random() * 0.3, col, r: 4 + Math.random() * 7 }); } };
function react() {
  for (const e of g.ev) {
    const b = g.ball, heat = Math.min(1, (b.speed - 400) / 1600);
    if (e.type === 'hit') {
      rings.push({ x: b.x, y: b.y, t: 0, big: e.perfect });
      burst(b.x, b.y, 8 + heat * 14, e.perfect ? '#fff' : e.i ? BOT : YOU, 260 + heat * 300);
      shake = 5 + heat * 16; if (e.perfect) said = { text: 'Perfect', x: b.x, y: b.y - 60, t: 0 };
      tone(180 + heat * 320, 60, 0.16, 0.22); tone(900 + heat * 900, 300, 0.07, 0.1, 'triangle');
    } else if (e.type === 'release') { trail = []; tone(300, 900 + heat * 900, 0.09, 0.07, 'sawtooth'); }
    else if (e.type === 'bounce') { burst(e.x, e.y, 5, '#fff', 160); tone(240, 150, 0.06, 0.1, 'triangle'); }
    else if (e.type === 'swing') tone(420, 190, 0.07, 0.04, 'triangle');
    else if (e.type === 'jump') tone(220, 420, 0.08, 0.05, 'triangle');
    else if (e.type === 'dash') tone(160, 520, 0.1, 0.05, 'sawtooth');
    else if (e.type === 'ko') {
      const c = S.centre(g.p[e.i]); burst(c.x, c.y, 40, e.i ? BOT : YOU, 620); burst(c.x, c.y, 16, '#fff', 400);
      shake = 26; flash = 1; pips(); tone(320, 40, 0.5, 0.28); said = { text: e.i ? 'Your point' : "Bot's point", x: 640, y: 300, t: 0, big: true };
    } else if (e.type === 'over') {
      mode = 'menu';
      menu(g.score[0] > g.score[1] ? 'You win' : 'Bot wins',
        `${g.score[0]} to ${g.score[1]}. Longest rally ${g.best.rally} hits, top speed ${Math.round(g.best.speed / 5)}.`, 'Play again');
    }
  }
  g.ev.length = 0;
}

// ---------- drawing ----------
function backdrop(c) {
  const w = A.w, h = A.h;
  let s = c.createLinearGradient(0, 0, 0, h); s.addColorStop(0, '#58d8d0'); s.addColorStop(1, '#129aa0');
  c.fillStyle = s; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#ffffff2e'; c.lineWidth = 2; c.beginPath();
  for (let x = A.l; x <= A.r; x += 40) { c.moveTo(x, A.t); c.lineTo(x, A.b); }
  for (let y = A.t + 10; y <= A.b; y += 40) { c.moveTo(A.l, y); c.lineTo(A.r, y); }
  c.stroke();
  // sunlight falling into the pool from the upper left
  c.fillStyle = '#ffffff24';
  for (const x of [120, 420, 860]) { c.beginPath(); c.moveTo(x, A.t); c.lineTo(x + 150, A.t); c.lineTo(x + 390, A.b); c.lineTo(x + 170, A.b); c.fill(); }
  // old waterline
  c.fillStyle = '#ffffff3d'; c.fillRect(A.l, 168, A.r - A.l, 10);
  // lane stripes on the far wall
  c.fillStyle = '#0a6f7855'; for (const x of [210, 1030]) c.fillRect(x, 300, 40, A.b - 300);
  // drain
  c.fillStyle = '#0a6f78'; c.beginPath(); c.ellipse(640, 600, 46, 13, 0, 0, 7); c.fill();
  c.strokeStyle = '#58d8d0'; c.lineWidth = 4; c.beginPath(); for (let x = 610; x <= 670; x += 15) { c.moveTo(x, 593); c.lineTo(x, 607); } c.stroke();
  // ladder
  c.strokeStyle = '#0a6f78'; c.lineWidth = 11; c.lineCap = 'round';
  c.beginPath(); c.moveTo(1130, 40); c.lineTo(1130, 330); c.moveTo(1190, 40); c.lineTo(1190, 330); c.stroke();
  c.strokeStyle = '#eafffd'; c.lineWidth = 7; c.beginPath(); c.moveTo(1127, 40); c.lineTo(1127, 330); c.moveTo(1187, 40); c.lineTo(1187, 330);
  for (const y of [130, 190, 250, 310]) { c.moveTo(1127, y); c.lineTo(1187, y); } c.stroke();
  // solid rim: deck, walls, floor
  c.fillStyle = '#0a6f78'; c.fillRect(0, 0, A.l, h); c.fillRect(A.r, 0, w - A.r, h); c.fillRect(0, A.b, w, h - A.b);
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, A.t - 22); c.fillStyle = '#c8ece9'; c.fillRect(0, A.t - 34, w, 12);
  c.fillStyle = '#0a6f78'; c.fillRect(0, A.t - 22, w, 22);
  for (let x = A.l, k = 0; x < A.r; x += 40, k++) { c.fillStyle = k % 2 ? '#fff' : BALL; c.fillRect(x, A.t - 14, 40, 14); }
  c.fillStyle = '#58d8d0'; c.fillRect(A.l, A.b, A.r - A.l, 8);
}
let bg = null, scale = 1;
function resize() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  if (!r.width) return;
  cv.width = Math.round(r.width * d); cv.height = Math.round(r.height * d); scale = cv.width / A.w;
  bg = document.createElement('canvas'); bg.width = cv.width; bg.height = cv.height;
  const c = bg.getContext('2d'); c.scale(scale, cv.height / A.h); backdrop(c);
}

function swimmer(p, col, dark, holding, t) {
  const c = ctx, f = Math.cos(p.aim) >= 0 ? 1 : -1, moving = Math.abs(p.vx) > 40 && p.ground;
  c.fillStyle = '#05343c40'; c.beginPath(); c.ellipse(p.x, A.b + 3, 34 - (A.b - p.y) * 0.03, 6, 0, 0, 7); c.fill();
  c.save(); c.translate(p.x, p.y); c.lineCap = c.lineJoin = 'round';
  if (p.out) { c.translate(0, -30); c.rotate(-f * 1.5); c.translate(0, 30); }
  else c.rotate(p.vx / 430 * 0.12);
  const ph = p.run / 26, bob = moving ? Math.abs(Math.sin(ph)) * 4 : Math.sin(t * 4) * 1.5;
  const legs = p.ground ? (moving ? [Math.sin(ph) * 20, -Math.sin(ph) * 20] : [-11, 11]) : [-18, 13];
  const skin = '#a8623a';
  for (const [k, x] of legs.entries()) {
    const lift = moving ? Math.max(0, Math.cos(ph + k * Math.PI)) * 12 : p.ground ? 0 : 10 - k * 6;
    c.strokeStyle = INK; c.lineWidth = 17; c.beginPath(); c.moveTo(k ? 7 : -7, -30); c.quadraticCurveTo(x * 0.7 + f * 5, -17 - lift, x, -6 - lift); c.stroke();
    c.strokeStyle = skin; c.lineWidth = 10; c.stroke();
  }
  c.translate(0, -bob);
  c.fillStyle = col; c.strokeStyle = INK; c.lineWidth = 4;
  c.beginPath(); c.roundRect(-20, -68, 40, 44, 15); c.fill();
  c.save(); c.clip(); c.fillStyle = dark; c.fillRect(-20, -38, 40, 20); c.fillRect(f > 0 ? -20 : 10, -68, 10, 44); c.restore(); c.stroke();
  // head: cap, face, goggles
  c.fillStyle = skin; c.beginPath(); c.arc(f * 2, -82, 19, 0, 7); c.fill(); c.stroke();
  c.fillStyle = col; c.beginPath(); c.arc(f * 2, -82, 19, Math.PI + (f > 0 ? -0.15 : 0.15), (f > 0 ? -0.05 : 0.05)); c.closePath(); c.fill(); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.roundRect(f > 0 ? 4 : -22, -86, 18, 11, 5); c.fill(); c.lineWidth = 3; c.stroke();
  c.fillStyle = INK; c.beginPath(); if (p.out) c.rect(f * 13 - 5, -82, 10, 3); else c.arc(f * 15, -80, 3, 0, 7); c.fill();
  // arm and kickboard
  let a = p.aim;
  if (holding) a = p.aim - f * 0.2; else if (p.sw >= 0) a = p.aim + f * (-1.9 + Math.min(1, p.sw / S.SWING_ACTIVE) * 3); else a = f > 0 ? 0.5 : Math.PI - 0.5;
  c.translate(f * 6, -54); c.rotate(a);
  c.strokeStyle = INK; c.lineWidth = 15; c.beginPath(); c.moveTo(0, 0); c.lineTo(24, 0); c.stroke(); c.strokeStyle = skin; c.lineWidth = 9; c.stroke();
  c.fillStyle = '#fff'; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.roundRect(20, -18, 50, 36, [6, 18, 18, 6]); c.fill(); c.stroke();
  c.fillStyle = dark; c.fillRect(32, -16, 9, 32);
  c.restore();
}

function path(i) {                         // where this shot goes if released now
  const b = { ...g.ball }, foe = g.p[1 - i];
  S.release(b, g.p[i].aim, 1 - i);
  ctx.fillStyle = '#fff'; ctx.strokeStyle = INK; ctx.lineWidth = 2;
  let run = 0;
  for (let n = 0; n < 200 && S.zoneDist(foe, b) > S.ZONE * 0.7; n++) {
    S.moveBall(b, foe, g.cfg, DT); run += b.speed * DT;
    if (run > 34) { run = 0; ctx.globalAlpha = 1 - n / 230; ctx.beginPath(); ctx.arc(b.x, b.y, 7 - n / 40, 0, 7); ctx.fill(); ctx.stroke(); }
  }
  ctx.globalAlpha = 1;
}
function arrow(i) {
  const b = g.ball, c = ctx; c.save(); c.translate(b.x, b.y); c.rotate(g.p[i].aim);
  c.fillStyle = i ? BOT : YOU; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath();
  c.moveTo(34, -7); c.lineTo(84, -7); c.lineTo(84, -20); c.lineTo(114, 0); c.lineTo(84, 20); c.lineTo(84, 7); c.lineTo(34, 7); c.closePath(); c.fill(); c.stroke(); c.restore();
}

function draw(t, dt) {
  const c = ctx, b = g.ball, sh = calm.matches ? 0 : shake;
  c.setTransform(1, 0, 0, 1, 0, 0); if (bg) c.drawImage(bg, 0, 0);
  c.setTransform(scale, 0, 0, cv.height / A.h, (Math.random() - 0.5) * sh * scale, (Math.random() - 0.5) * sh * scale);
  if (sh > 0.5 && bg) c.drawImage(bg, 0, 0, A.w, A.h);
  // speed painted on the pool wall
  c.textAlign = 'center'; c.fillStyle = '#fff'; c.globalAlpha = 0.8;
  c.font = '120px "Dela Gothic One", Rubik, sans-serif'; c.fillText(Math.round(b.speed / 5), 640, 430);
  c.font = '600 30px Rubik, sans-serif'; c.fillText(g.hits === 1 ? '1 hit' : g.hits + ' hits', 640, 476); c.globalAlpha = 1;

  // my swing ring: solid when the ball is coming for me
  const me = S.centre(g.p[0]), mine = b.target === 0 && !g.hold && (g.phase === 'live' || g.phase === 'serve');
  c.lineWidth = mine ? 5 : 3; c.strokeStyle = mine ? '#fff' : '#ffffff70';
  c.beginPath(); c.arc(me.x, me.y, S.ZONE, 0, 7); c.stroke();
  if (mine) { c.setLineDash([12, 12]); c.lineWidth = 3; c.beginPath(); c.arc(me.x, me.y, S.PERFECT, 0, 7); c.stroke(); c.setLineDash([]); }

  g.p.forEach((p, i) => swimmer(p, i ? BOT : YOU, i ? '#b3245f' : '#e07a00', g.hold?.by === i, t + i));

  // marker over whoever the ball is chasing
  if (g.phase === 'live' || g.phase === 'serve') {
    const k = g.hold ? 1 - g.hold.by : b.target, p = g.p[k], y = p.y - 122 + Math.sin(t * 9) * 4;
    c.fillStyle = BALL; c.strokeStyle = '#fff'; c.lineWidth = 4; c.beginPath(); c.moveTo(p.x - 16, y - 20); c.lineTo(p.x + 16, y - 20); c.lineTo(p.x, y); c.closePath(); c.stroke(); c.fill();
  }
  // ball
  if (mode === 'play' && g.phase === 'live' && !g.hold) { trail.push([b.x, b.y]); if (trail.length > 16) trail.shift(); }
  if (g.phase !== 'ko' && g.phase !== 'over') {
    trail.forEach(([x, y], n) => { c.globalAlpha = n / trail.length * 0.6; c.fillStyle = b.speed > 1200 ? '#fff' : BALL; c.beginPath(); c.arc(x, y, S.BALL_R * n / trail.length, 0, 7); c.fill(); });
    c.globalAlpha = 1;
    if (g.hold) {
      if (g.hold.by === 0 && set.preview) path(0);
      arrow(g.hold.by);
      c.strokeStyle = '#fff'; c.lineWidth = 7; c.beginPath(); c.arc(b.x, b.y, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - g.hold.t / g.hold.dur)); c.stroke();
    }
    c.fillStyle = BALL; c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.arc(b.x, b.y, S.BALL_R, 0, 7); c.fill(); c.stroke();
    c.fillStyle = '#ffc3b8'; c.beginPath(); c.ellipse(b.x - 5, b.y - 6, 5, 3.5, -0.6, 0, 7); c.fill();
  }
  for (const r of rings) { r.t += dt; const k = r.t / 0.3; if (k < 1) { c.globalAlpha = 1 - k; c.strokeStyle = '#fff'; c.lineWidth = 12 * (1 - k); c.beginPath(); c.arc(r.x, r.y, 20 + k * (r.big ? 150 : 90), 0, 7); c.stroke(); } }
  for (const q of bits) { q.t += dt; q.x += q.vx * dt; q.y += q.vy * dt; q.vy += 700 * dt; c.globalAlpha = Math.max(0, 1 - q.t / q.life); c.fillStyle = q.col; c.beginPath(); c.arc(q.x, q.y, q.r, 0, 7); c.fill(); }
  c.globalAlpha = 1; rings = rings.filter(r => r.t < 0.3); bits = bits.filter(q => q.t < q.life);
  if (said) {
    said.t += dt; const life = said.big ? 1.2 : 0.6;
    if (said.t > life) said = null;
    else { c.font = `${said.big ? 76 : 38}px "Dela Gothic One", Rubik, sans-serif`; c.lineJoin = 'round'; c.lineWidth = said.big ? 14 : 9; c.strokeStyle = INK; c.fillStyle = '#fff'; const x = Math.max(120, Math.min(1160, said.x)), y = Math.max(130, said.y - said.t * 30); c.strokeText(said.text, x, y); c.fillText(said.text, x, y); }
  }
  if (flash > 0 && !calm.matches) { c.fillStyle = `rgba(255,255,255,${flash * 0.5})`; c.fillRect(0, 0, A.w, A.h); }
  shake *= Math.exp(-dt * 12); flash = Math.max(0, flash - dt * 5);
}

// ---------- loop ----------
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000)); last = now;
  if (mode === 'play') {
    acc += dt;
    while (acc >= DT && mode === 'play') {
      acc -= DT;
      S.step(g, [myInput(), S.bot(g, 1, mem, set.level)]);
      react();
    }
  }
  draw(now / 1000, dt);
  requestAnimationFrame(frame);
}
function start(d) {
  adopt(d?.set);
  if (Array.isArray(d?.score) && d.score.length === 2 && d.score.every(n => Number.isInteger(n) && n >= 0 && n < g.toWin) && d.score.some(Boolean)) {
    g.score = d.score.slice(); mode = 'paused'; menu('Paused', 'The page updated. Your score is kept.', 'Resume');
  }
  show(); pips(); resize();
  const ro = new ResizeObserver(resize); ro.observe(cv);
  requestAnimationFrame(frame);
}
const hot = self.claude?.hot;
hot?.snapshot?.(() => ({ set, score: g.phase === 'over' ? [0, 0] : g.score }));
hot?.ready ? hot.ready(start) : start(hot?.data);
self.deepEnd = { get g() { return g; }, get mode() { return mode; } };   // handy in the console and for tests
}
