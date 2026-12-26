// Feedback Loop: game rules only. `ball` is the rocket. No drawing, no input devices, no page.
// Units are metres and seconds. y is up. Yaw 0 looks towards -z.
(function (root) {
  // from: start distance to the middle. stall: seconds before a shot nobody hits speeds up. roam: where the bot walks (width, nearest, extra).
  const STAGES = {
    roof: { x: 8, z: 14, h: 8, from: 9, stall: 3, roam: [11, 5, 7] },      // half width, half length, height: a cage the rocket bounces off
    open: { r: 40, from: 13, stall: 5, roam: [30, 8, 13] },                // a circle on open ground: no walls and no ceiling, only the floor
  };
  const BALL_R = 0.35, BODY_R = 0.4, ZONE = 3.4, PERFECT = 2.4, CONE = Math.cos(1.05);
  const SWING_ACTIVE = 0.13, SWING_TOTAL = 0.45, EYE = 1.6;
  const DASH_TIME = 0.15, DASH_COOLDOWN = 0.9, MAX_SPEED = 75, DT = 1 / 120;

  const PRESETS = {
    hybrid: { start: 13, gain: 1.8, turn: 2.2, turnGain: 0.2,  pause: 0.6,  again: 1 },
    rocket: { start: 15, gain: 2.6, turn: 2.8, turnGain: 0.28, pause: 0.08, again: 1 },
    wild:   { start: 13, gain: 1.6, turn: 1.4, turnGain: 0.12, pause: 0.85, again: 1 },
  };
  // sigma: timing error in seconds. tricks: how often it bends a shot. look: how fast it can turn its head.
  // again: how often it takes a second hit when its own shot is in reach.
  const LEVELS = {
    easy:   { sigma: 0.085, tricks: 0.2,  flick: 0,   look: 5,  again: 0 },
    normal: { sigma: 0.055, tricks: 0.5,  flick: 0.3, look: 8,  again: 0.4 },
    hard:   { sigma: 0.032, tricks: 0.75, flick: 0.6, look: 13, again: 0.8 },
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
  const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
  const len = a => Math.hypot(a.x, a.y, a.z);
  const norm = a => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
  const dirOf = (yaw, pitch) => ({ x: -Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) });
  const yawOf = d => Math.atan2(-d.x, -d.z);
  const pitchOf = d => Math.asin(clamp(d.y / (len(d) || 1), -1, 1));
  const chest = p => ({ x: p.x, y: p.y + 1, z: p.z });
  const eye = p => ({ x: p.x, y: p.y + EYE, z: p.z });
  const zoneDist = (p, b) => len(sub(b, chest(p)));
  const bodyDist = (p, b) => Math.hypot(b.x - p.x, b.y - clamp(b.y, p.y + BODY_R, p.y + 1.75 - BODY_R), b.z - p.z);
  // You can only hit what you are looking at. A ball already on top of you counts from the chest.
  const facing = (p, b) => dot(dirOf(p.yaw, p.pitch), norm(sub(b, eye(p)))) > CONE;

  const player = (z, yaw) => ({ x: 0, y: 0, z, vx: 0, vy: 0, vz: 0, yaw, pitch: 0, ground: true, jumps: 2,
    sw: -1, dash: 0, dashCd: 0, dx: 0, dz: 0, run: 0, out: false });

  function create(cfg, rng = Math.random, toWin = 5, stage = 'roof') {
    const g = { room: STAGES[stage], cfg, rng, toWin, score: [0, 0], ev: [], best: { rally: 0, speed: 0 }, serveTo: rng() < 0.5 ? 0 : 1 };
    startRound(g);
    return g;
  }
  function startRound(g) {
    g.p = [player(g.room.from, 0), player(-g.room.from, Math.PI)];
    g.hits = 0; g.phase = 'serve'; g.t = 0; g.hold = null;
    g.ball = { x: 0, y: 4.5, z: 0, d: { x: 0, y: -1, z: 0 }, speed: g.cfg.start, turn: g.cfg.turn,
      target: g.serveTo, by: null, blind: 0, age: 0, curve: 0 };
    g.ev.push({ type: 'round' });
  }
  const pauseFor = (cfg, speed) =>
    Math.min(cfg.pause, 0.08) + Math.max(0, cfg.pause - 0.08) * clamp((speed - cfg.start) / 28, 0, 1);

  // You may hit your own shot again after a wait: cfg.again seconds at starting speed, shorter as the rocket gets faster.
  const wait = g => (g.cfg.again ?? 1) * g.cfg.start / g.ball.speed;
  // 0 just after your release, 1 when a second hit is allowed. Null when the last hit was not yours.
  const again = (g, i) => g.phase !== 'live' || g.hold || g.ball.by !== i ? null : Math.min(1, g.ball.age / wait(g));

  // Turn unit vector d towards unit vector w by at most `max` radians.
  function steer(d, w, max) {
    const c = clamp(dot(d, w), -1, 1), ang = Math.acos(c);
    if (ang <= max) return { d: w, by: ang };
    let side = { x: w.x - d.x * c, y: w.y - d.y * c, z: w.z - d.z * c };
    if (len(side) < 1e-5) side = Math.abs(d.y) < 0.9 ? { x: -d.x * d.y, y: 1 - d.y * d.y, z: -d.z * d.y } : { x: 1 - d.x * d.x, y: -d.y * d.x, z: -d.z * d.x };
    side = norm(side);
    const s = Math.sin(max), k = Math.cos(max);
    return { d: norm({ x: d.x * k + side.x * s, y: d.y * k + side.y * s, z: d.z * k + side.z * s }), by: max };
  }

  function moveBall(b, target, dt, room = STAGES.roof) {
    b.age += dt;
    if (b.age > room.stall) { b.turn += 2 * dt; b.speed = Math.min(MAX_SPEED, b.speed + 5 * dt); }   // anti-stall
    if (b.blind > 0) b.blind -= dt;
    else { const s = steer(b.d, norm(sub(chest(target), b)), b.turn * dt); b.d = s.d; b.curve += s.by; }
    b.x += b.d.x * b.speed * dt; b.y += b.d.y * b.speed * dt; b.z += b.d.z * b.speed * dt;
    let hit = null;
    for (const [k, lo, hi] of room.r ? [['y', 0, Infinity]] : [['x', -room.x, room.x], ['y', 0, room.h], ['z', -room.z, room.z]]) {
      if ((b[k] < lo + BALL_R && b.d[k] < 0) || (b[k] > hi - BALL_R && b.d[k] > 0)) {
        b.d = { ...b.d, [k]: -b.d[k] }; b[k] = clamp(b[k], lo + BALL_R, hi - BALL_R); hit = k;
      }
    }
    if (hit) { b.blind = 0.1; b.curve += 0.5; }
    return hit;
  }
  function release(b, d, target) { b.d = d; b.target = target; b.blind = 0.12; b.age = 0; b.curve = 0; }

  // inp: mx, mz = wanted ground direction in the world (length up to 1); yaw, pitch; jump, dash, swing = pressed now
  function movePlayer(g, i, inp, dt) {
    const p = g.p[i];
    let mx = inp.mx || 0, mz = inp.mz || 0; const m = Math.hypot(mx, mz); if (m > 1) { mx /= m; mz /= m; }
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (inp.dash && p.dashCd === 0) {
      const f = m > 0.1 ? { x: mx, z: mz } : dirOf(p.yaw, 0), l = Math.hypot(f.x, f.z);
      p.dx = f.x / l; p.dz = f.z / l; p.dash = DASH_TIME; p.dashCd = DASH_COOLDOWN;
      g.ev.push({ type: 'dash', i });
    }
    if (p.dash > 0) { p.dash -= dt; p.vx = p.dx * 22; p.vz = p.dz * 22; p.vy = 0; }
    else {
      const a = (p.ground ? 90 : 45) * dt;
      p.vx += clamp(mx * 7.5 - p.vx, -a, a); p.vz += clamp(mz * 7.5 - p.vz, -a, a);
      p.vy -= 21 * dt;
    }
    if (inp.jump && p.jumps > 0) { p.vy = p.jumps === 2 ? 8 : 7; p.jumps--; p.dash = 0; g.ev.push({ type: 'jump', i }); }
    p.x += p.vx * dt; p.z += p.vz * dt;
    if (g.room.r) { const k = Math.min(1, (g.room.r - BODY_R) / (Math.hypot(p.x, p.z) || 1)); p.x *= k; p.z *= k; }   // players stop at the line, the rocket does not
    else { p.x = clamp(p.x, -g.room.x + BODY_R, g.room.x - BODY_R); p.z = clamp(p.z, -g.room.z + BODY_R, g.room.z - BODY_R); }
    p.y += p.vy * dt;
    if (p.y <= 0) { p.y = 0; p.vy = 0; p.ground = true; p.jumps = 2; } else p.ground = false;
    p.run += Math.hypot(p.vx, p.vz) * dt;
    if (p.sw >= 0) { p.sw += dt; if (p.sw > SWING_TOTAL) p.sw = -1; }
    if (inp.swing && p.sw < 0) { p.sw = 0; g.ev.push({ type: 'swing', i }); }
  }

  function step(g, inputs, dt = DT) {
    g.t += dt;
    if (g.phase === 'over') return;
    if (g.phase === 'ko') {
      if (g.t > 1.6) {
        if (Math.max(...g.score) >= g.toWin) { g.phase = 'over'; g.ev.push({ type: 'over' }); }
        else startRound(g);
      }
      return;
    }
    const b = g.ball;
    g.p.forEach((p, i) => {
      const n = inputs[i];
      if (Number.isFinite(n.yaw)) p.yaw = n.yaw;
      if (Number.isFinite(n.pitch)) p.pitch = clamp(n.pitch, -1.5, 1.5);
      if (!(g.hold && g.hold.by === i)) movePlayer(g, i, n, dt);     // the hitter is frozen, the rival is not
    });
    if (g.phase === 'serve') {
      if (g.t > 1.4) { release(b, norm(sub(chest(g.p[b.target]), b)), b.target); g.phase = 'live'; g.ev.push({ type: 'serve' }); }
      return;
    }
    if (g.hold) {
      g.hold.t += dt;
      if (g.hold.t >= g.hold.dur) {
        const by = g.hold.by;
        release(b, dirOf(g.p[by].yaw, g.p[by].pitch), 1 - by); b.by = by;       // view is read at the END of the freeze
        g.hold = null; g.ev.push({ type: 'release', i: by });
      }
      return;
    }
    const wall = moveBall(b, g.p[b.target], dt, g.room);
    if (wall) g.ev.push({ type: 'bounce', wall });
    const i = b.target, p = g.p[i], blasts = k => { const q = g.p[k]; return q.sw >= 0 && q.sw <= SWING_ACTIVE && zoneDist(q, b) <= ZONE && facing(q, b); };
    // The player it is chasing goes first. The one who sent it may hit it again once the wait is over.
    const by = blasts(i) ? i : again(g, 1 - i) === 1 && blasts(1 - i) ? 1 - i : null;
    if (by !== null) {
      const d = zoneDist(g.p[by], b), perfect = d <= PERFECT;
      g.hits++;
      b.speed = Math.min(MAX_SPEED, b.speed + g.cfg.gain * (perfect ? 1.6 : 1));
      b.turn = g.cfg.turn + g.cfg.turnGain * g.hits;
      g.p[by].sw = -1;
      g.hold = { by, t: 0, dur: pauseFor(g.cfg, b.speed), perfect };
      g.best.rally = Math.max(g.best.rally, g.hits); g.best.speed = Math.max(g.best.speed, b.speed);
      g.ev.push({ type: 'hit', i: by, perfect, again: by !== i });
    } else if (bodyDist(p, b) < BODY_R + BALL_R) {
      p.out = true; g.score[1 - i]++; g.serveTo = i; g.phase = 'ko'; g.t = 0;
      g.ev.push({ type: 'ko', i });
    }
  }

  // Plays through the same inputs and limits as a person: it must turn to face the ball to hit it.
  function bot(g, i, mem, level, dt = DT) {
    const L = LEVELS[level], me = g.p[i], foe = g.p[1 - i], b = g.ball, r = g.rng;
    const out = { mx: 0, mz: 0, yaw: me.yaw, pitch: me.pitch, jump: false, swing: false, dash: false };
    const lookAt = (d, speed) => {
      out.yaw = me.yaw + clamp(wrap(yawOf(d) - me.yaw), -speed * dt, speed * dt);
      out.pitch = me.pitch + clamp(pitchOf(d) - me.pitch, -speed * dt, speed * dt);
    };
    const mine = g.phase === 'live' && !g.hold && b.target === i, d = zoneDist(me, b);
    if (!mine || b.age < (mem.age ?? 0)) mem.z = null;
    mem.age = b.age;

    if (g.hold && g.hold.by === i) {
      if (mem.plan !== g.hold) {
        mem.plan = g.hold;
        const pick = () => {
          const t = norm(sub(chest(foe), b)), y = yawOf(t), q = pitchOf(t);
          if (r() > L.tricks) return dirOf(y + (r() - 0.5) * 0.3, q + r() * 0.15);
          const k = r();
          if (k < 0.7) return dirOf(y + (r() < 0.5 ? -1 : 1) * (0.6 + r() * 1.1), q + r() * 0.5);   // round the side
          return dirOf(y, q + 0.7 + r() * 0.6);                                                      // over the top
        };
        mem.show = pick(); mem.final = r() < L.flick ? pick() : mem.show;
      }
      lookAt(g.hold.t < g.hold.dur * 0.55 ? mem.show : mem.final, 20);
      return out;
    }
    lookAt(sub(b, eye(me)), L.look);
    if (mine) {
      if (mem.z == null) { mem.z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r()); mem.last = d; }
      const closing = (mem.last - d) / dt; mem.last = d;
      const lead = 0.04 + mem.z * L.sigma * (1 + 0.35 * Math.min(b.curve, 4));
      if (closing > b.speed * 0.4 && (d - ZONE) / closing < lead) out.swing = true;
    }
    // Its own shot came back into reach: sometimes hit it again. One decision per shot.
    const ready = again(g, i);
    if (ready !== 1) mem.again = null;
    else if (d < ZONE - 0.4) { mem.again ??= r() < L.again; if (mem.again && facing(me, b)) out.swing = true; }
    // Wander, but keep a useful gap from the rival.
    mem.wait = (mem.wait ?? 0) - dt;
    if (mem.wait <= 0 || !mem.goal) {
      mem.wait = 0.8 + r() * 1.4;
      const [wide, near, more] = g.room.roam;
      mem.goal = { x: (r() - 0.5) * wide, z: (foe.z > 0 ? -1 : 1) * (near + r() * more) };
      if (!mine && me.ground && r() < 0.3) out.jump = true;
    }
    const gx = mem.goal.x - me.x, gz = mem.goal.z - me.z, gl = Math.hypot(gx, gz);
    if (gl > 0.4) { const k = mine ? 0.45 : 0.8; out.mx = gx / gl * k; out.mz = gz / gl * k; }
    return out;
  }

  const api = { STAGES, BALL_R, ZONE, PERFECT, EYE, SWING_ACTIVE, SWING_TOTAL, DASH_COOLDOWN, DT, PRESETS, LEVELS,
    create, step, bot, moveBall, release, pauseFor, again, chest, eye, zoneDist, facing, dirOf, yawOf, pitchOf, sub, norm, len, dot, wrap };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
