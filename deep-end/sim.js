// Deep End: game rules only. No drawing, no input devices, no page.
// Runs in the browser (window.Sim) and in Node (require) so it can be tested.
(function (root) {
  const ARENA = { w: 1280, h: 720, l: 40, r: 1240, t: 70, b: 640 };
  const BALL_R = 16, BODY_R = 22, ZONE = 120, PERFECT = 88;
  const SWING_ACTIVE = 0.13, SWING_TOTAL = 0.42;
  const DASH_TIME = 0.15, DASH_COOLDOWN = 0.8, MAX_SPEED = 3000;
  const DT = 1 / 120;

  // Everything a designer would want to turn while playing.
  const PRESETS = {
    hybrid:   { start: 520, gain: 70, turn: 2.8, turnGain: 0.28, pause: 0.6 },
    homing:   { start: 520, gain: 90, turn: 3.2, turnGain: 0.34, pause: 0.08 },
    straight: { start: 620, gain: 80, turn: 0,   turnGain: 0,    pause: 0.9 },
  };
  // sigma = how badly the bot misjudges timing, in seconds. tricks = how often it bends a shot.
  const LEVELS = {
    easy:   { sigma: 0.072, tricks: 0.25, flick: 0 },
    normal: { sigma: 0.048, tricks: 0.5,  flick: 0.3 },
    hard:   { sigma: 0.029, tricks: 0.75, flick: 0.6 },
  };

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
  const centre = p => ({ x: p.x, y: p.y - 45 });
  const zoneDist = (p, b) => Math.hypot(b.x - p.x, b.y - (p.y - 45));
  // Distance from the ball to the spine of the body (a vertical line).
  const bodyDist = (p, b) => Math.hypot(b.x - p.x, b.y - clamp(b.y, p.y - 70, p.y - 20));

  function player(x, face) {
    return { x, y: ARENA.b, vx: 0, vy: 0, face, ground: true, jumps: 2, sw: -1,
      dash: 0, dashCd: 0, aim: face > 0 ? 0 : Math.PI, run: 0, out: false };
  }

  function create(cfg, rng = Math.random, toWin = 5) {
    const g = { cfg, rng, toWin, score: [0, 0], ev: [], best: { rally: 0, speed: 0 }, serveTo: rng() < 0.5 ? 0 : 1 };
    startRound(g);
    return g;
  }

  function startRound(g) {
    g.p = [player(300, 1), player(980, -1)];
    g.hits = 0;
    g.phase = 'serve';
    g.t = 0;
    g.hold = null;
    g.ball = { x: 640, y: 230, dir: Math.PI / 2, speed: g.cfg.start, turn: g.cfg.turn,
      target: g.serveTo, blind: 0, age: 0, curve: 0 };
  }

  const pauseFor = (cfg, speed) =>
    Math.min(cfg.pause, 0.08) + Math.max(0, cfg.pause - 0.08) * clamp((speed - cfg.start) / 1400, 0, 1);

  // Moves the ball one step. Also used to draw the predicted path.
  function moveBall(b, target, cfg, dt) {
    b.age += dt;
    const patience = cfg.turn > 0 ? 2.5 : 4;
    if (b.age > patience) {          // anti-stall: nobody can circle forever
      b.turn += 2.5 * dt;
      b.speed = Math.min(MAX_SPEED, b.speed + 200 * dt);
    }
    if (b.blind > 0) b.blind -= dt;
    else if (b.turn > 0) {
      const c = centre(target);
      const diff = wrap(Math.atan2(c.y - b.y, c.x - b.x) - b.dir);
      const t = clamp(diff, -b.turn * dt, b.turn * dt);
      b.dir = wrap(b.dir + t);
      b.curve += Math.abs(t);
    }
    let dx = Math.cos(b.dir), dy = Math.sin(b.dir), bounced = false;
    b.x += dx * b.speed * dt;
    b.y += dy * b.speed * dt;
    if ((b.x < ARENA.l + BALL_R && dx < 0) || (b.x > ARENA.r - BALL_R && dx > 0)) { dx = -dx; bounced = true; }
    if ((b.y < ARENA.t + BALL_R && dy < 0) || (b.y > ARENA.b - BALL_R && dy > 0)) { dy = -dy; bounced = true; }
    if (bounced) {
      b.x = clamp(b.x, ARENA.l + BALL_R, ARENA.r - BALL_R);
      b.y = clamp(b.y, ARENA.t + BALL_R, ARENA.b - BALL_R);
      b.dir = Math.atan2(dy, dx);
      b.blind = 0.1;
      b.curve += 0.5;
    }
    return bounced;
  }

  function release(b, dir, target) {
    b.dir = dir; b.target = target; b.blind = 0.1; b.age = 0; b.curve = 0;
  }

  function movePlayer(g, i, inp, dt) {
    const p = g.p[i];
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (inp.x) p.face = Math.sign(inp.x);
    if (inp.dash && p.dashCd === 0) {
      p.dash = DASH_TIME; p.dashCd = DASH_COOLDOWN; p.vy = 0;
      g.ev.push({ type: 'dash', i });
    }
    if (p.dash > 0) { p.dash -= dt; p.vx = p.face * 1050; p.vy = 0; }
    else {
      p.vx += clamp(inp.x * 430 - p.vx, -5200 * dt, 5200 * dt);
      p.vy += 2600 * dt;
    }
    if (inp.jump && p.jumps > 0) {
      p.vy = p.jumps === 2 ? -920 : -820; p.jumps--; p.dash = 0; p.ground = false;
      g.ev.push({ type: 'jump', i });
    }
    p.x = clamp(p.x + p.vx * dt, ARENA.l + 24, ARENA.r - 24);
    p.y += p.vy * dt;
    if (p.y < ARENA.t + 80) { p.y = ARENA.t + 80; p.vy = Math.max(0, p.vy); }
    if (p.y >= ARENA.b) { p.y = ARENA.b; p.vy = 0; p.ground = true; p.jumps = 2; }
    else p.ground = false;
    p.run += Math.abs(p.vx) * dt;
    if (p.sw >= 0) { p.sw += dt; if (p.sw > SWING_TOTAL) p.sw = -1; }
    if (inp.swing && p.sw < 0) { p.sw = 0; g.ev.push({ type: 'swing', i }); }
  }

  function step(g, inputs, dt = DT) {
    g.t += dt;
    if (g.phase === 'over') return;
    if (g.phase === 'ko') {
      if (g.t > 1.3) {
        if (Math.max(...g.score) >= g.toWin) { g.phase = 'over'; g.ev.push({ type: 'over' }); }
        else startRound(g);
      }
      return;
    }
    const b = g.ball;
    g.p.forEach((p, i) => {
      if (Number.isFinite(inputs[i].aim)) p.aim = inputs[i].aim;
      if (!(g.hold && g.hold.by === i)) movePlayer(g, i, inputs[i], dt);  // the hitter is frozen, the rival is not
    });
    if (g.phase === 'serve') {
      if (g.t > 1.1) {
        const c = centre(g.p[b.target]);
        release(b, Math.atan2(c.y - b.y, c.x - b.x), b.target);
        g.phase = 'live'; g.ev.push({ type: 'serve' });
      }
      return;
    }
    if (g.hold) {
      g.hold.t += dt;
      if (g.hold.t >= g.hold.dur) {
        const by = g.hold.by;
        release(b, g.p[by].aim, 1 - by);  // aim is read at the END of the pause: this is the flick
        g.hold = null;
        g.ev.push({ type: 'release', i: by });
      }
      return;
    }
    if (moveBall(b, g.p[b.target], g.cfg, dt)) g.ev.push({ type: 'bounce', x: b.x, y: b.y });
    const i = b.target, p = g.p[i], d = zoneDist(p, b);
    if (p.sw >= 0 && p.sw <= SWING_ACTIVE && d <= ZONE) {
      const perfect = d <= PERFECT;
      g.hits++;
      b.speed = Math.min(MAX_SPEED, b.speed + g.cfg.gain * (perfect ? 1.6 : 1));
      b.turn = g.cfg.turn + g.cfg.turnGain * g.hits;
      p.sw = -1;
      g.hold = { by: i, t: 0, dur: pauseFor(g.cfg, b.speed), perfect };
      g.best.rally = Math.max(g.best.rally, g.hits);
      g.best.speed = Math.max(g.best.speed, b.speed);
      g.ev.push({ type: 'hit', i, perfect });
    } else if (bodyDist(p, b) < BODY_R + BALL_R) {
      p.out = true;
      g.score[1 - i]++;
      g.serveTo = i;
      g.phase = 'ko'; g.t = 0;
      g.ev.push({ type: 'ko', i });
    }
  }

  // The bot plays through the same inputs as a person. It loses by mistiming,
  // and curved or bounced shots make it mistime more.
  function bot(g, i, mem, level, dt = DT) {
    const L = LEVELS[level], me = g.p[i], foe = g.p[1 - i], b = g.ball, r = g.rng;
    const out = { x: 0, jump: false, swing: false, dash: false, aim: me.aim };
    const ready = g.phase === 'live' && !g.hold && b.target === i;
    const d = zoneDist(me, b);

    if (!ready || b.age < (mem.age ?? 0)) mem.z = null;
    mem.age = b.age;

    if (g.hold && g.hold.by === i) {
      if (mem.plan !== g.hold) {
        mem.plan = g.hold;
        const c = centre(foe), m = centre(me), direct = Math.atan2(c.y - m.y, c.x - m.x);
        const side = foe.x > me.x ? 1 : -1;
        const pick = () => {
          if (r() > L.tricks) return direct + (r() - 0.5) * 0.3;
          const bend = 0.7 + r() * 1.3;
          return direct - side * bend * (r() < 0.75 ? 1 : -0.5);
        };
        mem.show = pick();
        mem.final = r() < L.flick ? pick() : mem.show;
      }
      out.aim = g.hold.t < g.hold.dur * 0.6 ? mem.show : mem.final;
      return out;
    }

    if (ready) {
      if (mem.z == null) {
        mem.z = Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());
        mem.last = d;
      }
      const closing = (mem.last - d) / dt;
      mem.last = d;
      const lead = 0.04 + mem.z * L.sigma * (1 + 0.35 * Math.min(b.curve, 4));
      if (closing > b.speed * 0.4 && (d - ZONE) / closing < lead) out.swing = true;
      // A ball that is not coming to us has to be fetched.
      if (b.age > 1.5 && d > 260) out.x = Math.sign(b.x - me.x);
    } else {
      // Keep a useful gap from the rival.
      const goal = foe.x < 640 ? Math.max(foe.x + 560, 820) : Math.min(foe.x - 560, 460);
      const gx = clamp(goal, 120, 1160) - me.x;
      if (Math.abs(gx) > 40) out.x = Math.sign(gx);
      if (me.ground && r() < 0.35 * dt) out.jump = true;
    }
    return out;
  }

  const api = { ARENA, BALL_R, ZONE, PERFECT, SWING_ACTIVE, SWING_TOTAL, DASH_COOLDOWN, DT, PRESETS, LEVELS,
    create, step, bot, moveBall, release, pauseFor, centre, zoneDist };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Sim = api;
})(typeof self !== 'undefined' ? self : this);
