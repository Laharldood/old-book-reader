// The match plays its own breakcore. Everything is synthesized here: no samples.
// tick(now, state) schedules a little ahead of `now`. state: { play, heat 0..1, hold null or 0..1, vol, repeat }.
// repeat: a hit stops the beat and repeats one drum until the rocket lets go. Off, the beat plays on.
self.Music = function (ac, dest) {
  const SR = ac.sampleRate;
  const make = (sec, f) => { const b = ac.createBuffer(1, Math.ceil(sec * SR), SR), d = b.getChannelData(0); let held = 0; for (let i = 0; i < d.length; i++) { if (i % 2 === 0) held = Math.round(f(i / SR, i / d.length) * 40) / 40; d[i] = held * Math.min(1, (d.length - i) / 200); } return b; };
  const noise = () => Math.random() * 2 - 1;
  let hp = 0; const hiss = () => { const n = noise(), o = n - hp; hp = n; return o * 0.6; };
  const kick = make(0.24, t => Math.tanh(2.4 * Math.sin(2 * Math.PI * (48 * t + 5.2 * (1 - Math.exp(-t * 34)))) * Math.exp(-t * 13)) + (t < 0.004 ? noise() * 0.5 : 0));
  const snare = make(0.2, t => Math.tanh(1.7 * (noise() * Math.exp(-t * 21) + 0.7 * Math.sin(2 * Math.PI * (196 * t + 0.6 * (1 - Math.exp(-t * 60)))) * Math.exp(-t * 28))));
  const ghost = make(0.09, t => (noise() * 0.6 + Math.sin(2 * Math.PI * 230 * t) * 0.5) * Math.exp(-t * 48));
  const hat = make(0.05, t => hiss() * Math.exp(-t * 90));
  const ride = make(0.22, t => (hiss() * 0.8 + 0.15 * Math.sign(Math.sin(2 * Math.PI * 5230 * t))) * Math.exp(-t * 16));
  const crash = make(1.1, t => hiss() * Math.exp(-t * 3.6));
  const rev = make(0.26, (t, k) => noise() * 0.7 * k * k);

  const out = ac.createGain(), drums = ac.createGain(), tune = ac.createBiquadFilter(), echo = ac.createDelay(1), back = ac.createGain(), comp = ac.createDynamicsCompressor();
  out.gain.value = 0; tune.type = 'lowpass'; tune.frequency.value = 2400; echo.delayTime.value = 0.27; back.gain.value = 0.42;
  drums.connect(comp); tune.connect(comp); tune.connect(echo); echo.connect(back).connect(echo); back.connect(comp); comp.connect(out).connect(dest);
  const hit = (buf, t, vol, rate = 1) => { const s = ac.createBufferSource(), v = ac.createGain(); s.buffer = buf; s.playbackRate.value = rate; v.gain.value = vol; s.connect(v).connect(drums); s.start(t); };
  const hz = m => 440 * 2 ** ((m - 69) / 12);
  function note(m, t, dur, vol, type, attack = 0.005, det = 0) { const o = ac.createOscillator(), v = ac.createGain(); o.type = type; o.frequency.value = hz(m); o.detune.value = det; v.gain.setValueAtTime(0.0001, t); v.gain.linearRampToValueAtTime(vol, t + attack); v.gain.setValueAtTime(vol, t + Math.max(attack, dur * 0.6)); v.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(v).connect(tune); o.start(t); o.stop(t + dur + 0.02); }

  // four bars, sad on purpose: roots and chord tones
  const BARS = [[41, [60, 64, 65, 69]], [43, [59, 62, 67, 69]], [40, [59, 62, 64, 67]], [45, [60, 64, 67, 71]]];
  const LEAD = [3, -1, -1, 2, -1, -1, 1, -1, 3, -1, -1, 0, -1, 2, -1, -1];
  // K kick, S snare, g ghost snare, . hat only
  const BEATS = ['K..Kg.S..gK.S.g.', 'K.gKS..g.KK.S..g', 'K..SK.g.S.KgS.Kg', 'KgK.S.gS.K.gS.SS'];
  let next = 0, step = 0, bar = 0, held = false, playing = false, stutter = snare, chop = [], beats = [];
  function plan(heat) { chop = Array.from({ length: 16 }, () => Math.random() < 0.04 + heat * 0.26 ? 2 + Math.floor(Math.random() * (2 + heat * 5)) : 0); chop[0] = 0; }
  plan(0);
  const kickAt = (t, vol, rate) => { hit(kick, t, vol, rate); beats.push(t); };
  return {
    tick(now, { play, heat, hold, vol, repeat = true }) {
      const stick = repeat && hold !== null;
      const t0 = now + 0.02;
      out.gain.setTargetAtTime(vol * (play ? 0.75 : 0.45), now, 0.08);
      tune.frequency.setTargetAtTime(hold !== null ? 260 : play ? 1500 + heat * 4500 : 900, now, 0.04);
      if (stick !== held) {
        held = stick; next = t0;
        if (held) stutter = [snare, kick, ghost, snare][Math.floor(Math.random() * 4)];
        else if (play) { step = 0; plan(heat); hit(crash, t0, 0.3); }
      }
      if (play !== playing) { playing = play; if (play) { step = 0; bar = 0; next = t0; } }
      if (next < now) next = t0;
      const s16 = 15 / (play ? 164 + heat * 76 : 82);
      for (let n = 0; next < now + 0.1 && n < 32; n++) {
        // frozen rocket: the record sticks, faster and higher until it lets go
        if (held) { hit(stutter, next, 0.42, 1 + hold * 1.1); next += 0.085 - hold * 0.05; continue; }
        const [root, chord] = BARS[bar % 4];
        if (step === 0) for (const m of chord) for (const d of [-8, 8]) note(m, next, s16 * 16.5, 0.028, 'sawtooth', 0.06, d);
        const l = LEAD[(step + bar * 3) % 16]; if (l >= 0) note(chord[l] + 12, next, s16 * 2.4, 0.055, 'square');
        if (play) {
          const c = BEATS[(bar * 3 + (heat > 0.5 ? 1 : 0)) % 4][step];
          if (step % 2 === 0) hit(step % 8 === 4 ? ride : hat, next, 0.24);
          if (chop[step]) { const k = chop[step], b = c === 'K' ? kick : snare; for (let q = 0; q < k; q++) hit(b, next + s16 * q / k, 0.5 * (0.55 + 0.45 * q / k), 1 + q * 0.09); }
          else if (c === 'K') kickAt(next, 0.8); else if (c === 'S') hit(snare, next, 0.62, 1 + heat * 0.12); else if (c === 'g') hit(ghost, next, 0.34);
          if (step === 12 && Math.random() < 0.25 + heat * 0.4) hit(rev, next, 0.3);
          if ('K..K..K...K..K..'[step] === 'K') { note(root - 12, next, s16 * 2.6, 0.17, 'sawtooth', 0.004, -6); note(root - 12, next, s16 * 2.6, 0.17, 'square', 0.004, 7); }
        }
        next += s16; if (++step === 16) { step = 0; bar++; plan(heat); }
      }
    },
    // 1 on a kick drum, falling to 0
    pulse(now) { while (beats.length > 1 && beats[1] <= now) beats.shift(); return beats.length && beats[0] <= now ? Math.exp(-(now - beats[0]) * 11) : 0; },
  };
};
