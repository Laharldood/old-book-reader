// node --test feedback-loop/sim.test.cjs
const test = require('node:test'), assert = require('node:assert');
const S = require('./sim.js');
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const live = () => { const g = S.create({ ...S.PRESETS.hybrid }, rng(1)); while (g.phase === 'serve') S.step(g, [{}, {}]); return g; };
const until = (g, input, done, max = 9000) => { while (!done(g) && max--) S.step(g, [input(g, 0), input(g, 1)]); assert.ok(done(g), 'never happened'); };
const look = (p, t) => { const d = S.sub(t, S.eye(p)); return { yaw: S.yawOf(d), pitch: S.pitchOf(d) }; };
// Faces the ball and swings as it enters range, then aims `turn` radians to the side of the rival.
const ace = (g, i, turn = 0) => {
  if (g.hold?.by === i) { const a = S.sub(S.chest(g.p[1 - i]), g.ball); return { yaw: S.yawOf(a) + turn, pitch: S.pitchOf(a) }; }
  return { ...look(g.p[i], g.ball), swing: !g.hold && g.ball.target === i && S.zoneDist(g.p[i], g.ball) < S.ZONE + 0.2 };
};
const only = (i, f) => (g, k) => k === i ? f(g, k) : {};

test('standing still loses the round', () => {
  const g = live(), i = g.ball.target; until(g, () => ({}), g => g.phase === 'ko'); assert.equal(g.score[1 - i], 1);
});
test('a return speeds up the ball, freezes only the hitter, then chases the rival', () => {
  const g = live(), i = g.ball.target, v = g.ball.speed;
  until(g, only(i, ace), g => g.hold); assert.ok(g.ball.speed > v);
  const x = g.p.map(p => p.x), bz = g.ball.z;
  S.step(g, [{ mx: 1 }, { mx: 1 }]);
  assert.equal(g.p[i].x, x[i]); assert.notEqual(g.p[1 - i].x, x[1 - i]); assert.equal(g.ball.z, bz);
  until(g, () => ({}), g => !g.hold); assert.equal(g.ball.target, 1 - i);
});
test('you must look at the ball to hit it', () => {
  const g = live(), i = g.ball.target;
  until(g, only(i, (g, k) => { const a = ace(g, k); return { ...a, yaw: a.yaw + Math.PI }; }), g => g.phase === 'ko' || g.hold);
  assert.equal(g.phase, 'ko');
});
test('a late flick decides the shot', () => {
  const g = live(), i = g.ball.target; until(g, only(i, ace), g => g.hold);
  until(g, () => ({ yaw: 1, pitch: 0.4 }), g => !g.hold);
  assert.ok(S.dot(g.ball.d, S.dirOf(1, 0.4)) > 1 - 1e-9);
});
test('swinging far too early misses', () => {
  const g = live(), i = g.ball.target; let n = 0;
  until(g, only(i, (g, k) => ({ ...look(g.p[k], g.ball), swing: n++ === 0 })), g => g.phase === 'ko' || g.hold);
  assert.equal(g.phase, 'ko');
});
test('homing never loses its direction, even aimed exactly away', () => {
  for (const d of [{ x: 0, y: 0, z: 1 }, { x: 0, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }]) {
    const g = live(), b = g.ball; Object.assign(b, { x: 0, y: 1, z: 0 }); S.release(b, d, 1); g.p[1].z = -10 * d.z; g.p[1].x = -5 * d.x;
    for (let n = 0; n < 3000; n++) { S.moveBall(b, g.p[1], S.DT); assert.ok(Math.abs(S.len(b.d) - 1) < 1e-6); }
  }
});
for (const preset of Object.keys(S.PRESETS)) for (const level of Object.keys(S.LEVELS))
  test(`bot v bot always finishes: ${preset}, ${level}`, () => {
    let rounds = 0, hits = 0, time = 0;
    for (let s = 0; s < 25; s++) {
      const g = S.create({ ...S.PRESETS[preset] }, rng(s)), m = [{}, {}]; let n = 0;
      while (g.phase !== 'over') {
        const was = g.phase; g.ev.length = 0;
        S.step(g, [S.bot(g, 0, m[0], level), S.bot(g, 1, m[1], level)]);
        if (g.phase === 'ko' && was !== 'ko') { rounds++; hits += g.hits; }
        assert.ok(Math.abs(g.ball.x) <= 8 && Math.abs(g.ball.z) <= 14 && g.ball.y >= 0 && g.ball.y <= 8);
        assert.ok(++n < 120 * 1200, 'match did not end');
      }
      time += n / 120;
    }
    console.log(`${preset}/${level}: ${(hits / rounds).toFixed(1)} hits per round, ${(time / rounds).toFixed(1)} s per round`);
  });
test('curved shots beat the bot more often than straight ones', () => {
  const rate = turn => { let won = 0, sent = 0;
    for (let s = 0; s < 100; s++) { const g = S.create({ ...S.PRESETS.hybrid }, rng(s), 3), m = {};
      while (g.phase !== 'over') { g.ev.length = 0; S.step(g, [ace(g, 0, turn), S.bot(g, 1, m, 'normal')]);
        for (const e of g.ev) { if (e.type === 'release' && e.i === 0) sent++; if (e.type === 'ko' && e.i === 1) won++; } } }
    return won / sent; };
  const a = rate(0), b = rate(1.2); console.log('bot misses: straight', a.toFixed(3), 'curved', b.toFixed(3)); assert.ok(b > a);
});
// Sends the rocket towards the rival with player i as the last hitter, then puts it in front of i after `age` seconds.
const sent = (age, speed = 13) => {
  const g = live(), i = g.ball.target; until(g, only(i, ace), g => g.hold); until(g, only(i, ace), g => !g.hold);
  const a = S.chest(g.p[i]), z = Math.sign(g.p[1 - i].z); Object.assign(g.ball, { x: a.x, y: a.y, z: a.z + 2.8 * z, d: { x: 0, y: 0, z }, speed, age, blind: 9 });
  return { g, i };
};
const blast = ({ g, i }) => { const n = g.hits; S.step(g, [0, 1].map(k => k === i ? { ...look(g.p[k], g.ball), swing: true } : {})); return g.hits > n; };
test('you can hit your own shot again, but only after the wait', () => {
  assert.equal(blast(sent(0.8)), false);
  const s = sent(1.01), v = s.g.ball.speed; assert.equal(blast(s), true);
  assert.equal(s.g.hold.by, s.i); assert.ok(s.g.ball.speed > v);
  until(s.g, () => ({}), g => !g.hold); assert.equal(s.g.ball.target, 1 - s.i);
});
test('the wait gets shorter as the rocket gets faster', () => {
  assert.equal(blast(sent(0.4, 26)), false); assert.equal(blast(sent(0.6, 26)), true); assert.equal(blast(sent(0.3, 52)), true);
});
test('a serve and a rival shot never count as your own', () => {
  const g = live(), i = g.ball.target; assert.equal(S.again(g, 0), null); assert.equal(S.again(g, 1), null);
  until(g, only(i, ace), g => g.hold); until(g, only(i, ace), g => !g.hold); assert.equal(S.again(g, 1 - i), null); assert.equal(S.again(g, i), 0);
});
test('if both blast together, the player it is chasing gets it', () => {
  const s = sent(2), { g, i } = s, foe = g.p[1 - i]; Object.assign(foe, { x: g.ball.x + 2, y: 0, z: g.ball.z });
  S.step(g, [0, 1].map(k => ({ ...look(g.p[k], g.ball), swing: true }))); assert.equal(g.hold.by, 1 - i);
});
test('open stage: the rocket has no walls or ceiling, only the ground, and still comes back', () => {
  const O = S.STAGES.open;
  for (const d of [{ x: 1, y: 0.1, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: -1, z: 0 }, { x: 0, y: 0, z: 1 }]) {
    const g = S.create({ ...S.PRESETS.wild }, rng(1), 5, 'open'), b = g.ball; Object.assign(b, { x: 0, y: 6, z: 30, speed: 40 }); S.release(b, S.norm(d), 1);
    let near = 99, out = 0, walls = new Set();
    for (let n = 0; n < 120 * 20 && near > 1; n++) { const w = S.moveBall(b, g.p[1], S.DT, O); if (w) walls.add(w); out = Math.max(out, Math.hypot(b.x, b.z), b.y); near = Math.min(near, S.zoneDist(g.p[1], b)); assert.ok(b.y >= 0.35 - 1e-9); }
    assert.ok(near <= 1, 'never came back'); assert.ok([...walls].every(w => w === 'y')); if (!(d.y < 0)) assert.ok(out > 15);
  }
});
test('open stage: players stop at the line', () => {
  const g = S.create({ ...S.PRESETS.hybrid }, rng(2), 5, 'open');
  for (let n = 0; n < 120 * 8; n++) { g.phase = 'serve'; g.t = 0; S.step(g, [{ mx: 1, mz: 0.3, dash: true }, {}]); }
  const far = Math.hypot(g.p[0].x, g.p[0].z); assert.ok(far > 39 && far <= 40, String(far));
});
for (const preset of Object.keys(S.PRESETS)) for (const level of Object.keys(S.LEVELS))
  test(`open stage, bot v bot always finishes: ${preset}, ${level}`, () => {
    let rounds = 0, hits = 0, time = 0;
    for (let s = 0; s < 12; s++) {
      const g = S.create({ ...S.PRESETS[preset] }, rng(s), 3, 'open'), m = [{}, {}]; let n = 0;
      while (g.phase !== 'over') {
        const was = g.phase; g.ev.length = 0; S.step(g, [S.bot(g, 0, m[0], level), S.bot(g, 1, m[1], level)]);
        if (g.phase === 'ko' && was !== 'ko') { rounds++; hits += g.hits; }
        assert.ok(g.p.every(p => Math.hypot(p.x, p.z) <= 40) && g.ball.y >= 0); assert.ok(++n < 120 * 1200, 'match did not end');
      }
      time += n / 120;
    }
    console.log(`open ${preset}/${level}: ${(hits / rounds).toFixed(1)} hits per round, ${(time / rounds).toFixed(1)} s per round`);
  });
