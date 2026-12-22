// node --test deep-end/sim.test.cjs
const test = require('node:test'), assert = require('node:assert');
const S = require('./sim.js');
const rng = seed => () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const idle = { x: 0, aim: NaN };
const live = (preset = 'hybrid') => {
  const g = S.create({ ...S.PRESETS[preset] }, rng(1));
  while (g.phase === 'serve') S.step(g, [idle, idle]);
  return g;
};
const until = (g, inputs, done, max = 6000) => { while (!done(g) && max--) S.step(g, inputs(g)); assert.ok(done(g), 'never happened'); };
// Swings exactly when the ball enters range.
const ace = (g, i, aim) => ({ x: 0, aim, swing: !g.hold && g.ball.target === i && S.zoneDist(g.p[i], g.ball) < S.ZONE + 8 });

test('a player who never swings is knocked out and the rival scores', () => {
  const g = live(), i = g.ball.target;
  until(g, () => [idle, idle], g => g.phase === 'ko');
  assert.equal(g.score[1 - i], 1);
});
test('a return speeds the ball up, switches target and pauses only the hitter', () => {
  const g = live(), i = g.ball.target, v = g.ball.speed;
  until(g, g => [0, 1].map(k => k === i ? ace(g, k, 0) : idle), g => g.hold);
  assert.ok(g.ball.speed > v);
  const at = [g.p[0].x, g.p[1].x], ball = g.ball.x;
  S.step(g, [{ x: 1 }, { x: 1 }]);
  assert.equal(g.p[i].x, at[i]); assert.notEqual(g.p[1 - i].x, at[1 - i]); assert.equal(g.ball.x, ball);
  until(g, () => [idle, idle], g => !g.hold);
  assert.equal(g.ball.target, 1 - i);
});
test('aim is read at the end of the pause, so a late flick counts', () => {
  const g = live(), i = g.ball.target;
  until(g, g => [0, 1].map(k => k === i ? ace(g, k, 0) : idle), g => g.hold);
  until(g, () => [{ x: 0, aim: -1.2 }, { x: 0, aim: -1.2 }], g => !g.hold);
  assert.ok(Math.abs(g.ball.dir + 1.2) < 1e-9);
});
test('swinging far too early misses', () => {
  const g = live(), i = g.ball.target; let n = 0;
  until(g, () => [0, 1].map(k => ({ x: 0, swing: k === i && n++ === 0 })), g => g.phase === 'ko' || g.hold);
  assert.equal(g.phase, 'ko');
});
test('pause grows with speed up to the setting', () => {
  const c = S.PRESETS.hybrid;
  assert.ok(S.pauseFor(c, 600) < S.pauseFor(c, 1200));
  assert.ok(Math.abs(S.pauseFor(c, 3000) - c.pause) < 1e-9);
  assert.equal(S.pauseFor({ ...c, pause: 0 }, 3000), 0);
});
for (const preset of Object.keys(S.PRESETS)) for (const level of Object.keys(S.LEVELS))
  test(`bot v bot always finishes: ${preset}, ${level}`, () => {
    let rounds = 0, hits = 0, time = 0;
    for (let s = 0; s < 30; s++) {
      const g = S.create({ ...S.PRESETS[preset] }, rng(s)), m = [{}, {}]; let n = 0;
      while (g.phase !== 'over') {
        const was = g.phase;
        S.step(g, [S.bot(g, 0, m[0], level), S.bot(g, 1, m[1], level)]);
        if (g.phase === 'ko' && was !== 'ko') { rounds++; hits += g.hits; }
        assert.ok(g.ball.x >= 40 && g.ball.x <= 1240 && g.ball.y >= 70 && g.ball.y <= 640);
        assert.ok(++n < 120 * 1200, 'match did not end');
      }
      time += n / 120;
    }
    console.log(`${preset}/${level}: ${(hits / rounds).toFixed(1)} hits per round, ${(time / rounds).toFixed(1)} s per round`);
  });
test('curved shots beat the bot more often than straight ones', () => {
  const rate = offset => { let won = 0, sent = 0;
    for (let s = 0; s < 150; s++) {
      const g = S.create({ ...S.PRESETS.hybrid }, rng(s), 3), m = {};
      while (g.phase !== 'over' && sent < 1e5) {
        const c = S.centre(g.p[1]), a = S.centre(g.p[0]);
        g.ev = [];
        S.step(g, [ace(g, 0, Math.atan2(c.y - a.y, c.x - a.x) - offset), S.bot(g, 1, m, 'normal')]);
        for (const e of g.ev) { if (e.type === 'release' && e.i === 0) sent++; if (e.type === 'ko' && e.i === 1) won++; }
      }
    }
    return won / sent; };
  const straight = rate(0), curved = rate(1.3);
  console.log('bot misses: straight', straight.toFixed(3), 'curved', curved.toFixed(3));
  assert.ok(curved > straight);
});
