/* =====================================================================
 *  audio.js — 纯 WebAudio 生成的 8-bit 音效 + 轻量背景音乐（零音频资源）
 * ===================================================================== */
window.Audio8 = (function () {
  let ctx = null, master = null, sfxBus = null, musicBus = null;
  let musicEnabled = true, sfxEnabled = true;

  // ---- 背景音乐状态 ----
  let playing = false, timer = null, step = 0, nextT = 0, energetic = false;

  // C 大调五声音阶小旋律（MIDI 音高，0 = 休止），32 个八分音符为一循环
  const MELODY = [
    72, 0, 76, 0, 79, 0, 76, 0,
    74, 0, 72, 0, 69, 0, 0, 0,
    72, 0, 74, 76, 79, 0, 76, 0,
    74, 0, 72, 0, 69, 0, 67, 0,
  ];
  const BASS = [
    48, 0, 0, 0, 55, 0, 0, 0,
    53, 0, 0, 0, 55, 0, 43, 0,
  ];
  const MELODY_FAST = [
    72, 79, 76, 79, 84, 0, 79, 0,
    81, 79, 76, 72, 74, 0, 72, 0,
    72, 76, 79, 84, 79, 76, 74, 0,
    72, 0, 69, 72, 76, 0, 72, 0,
  ];
  const BASS_FAST = [
    48, 48, 55, 0, 53, 53, 55, 0,
  ];

  function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') { try { ctx.resume(); } catch (e) {} }
      return ctx;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
      sfxBus = ctx.createGain(); sfxBus.gain.value = 0.9; sfxBus.connect(master);
      musicBus = ctx.createGain(); musicBus.gain.value = 0.13; musicBus.connect(master);
    } catch (e) { ctx = null; }
    return ctx;
  }

  function unlock() { const c = ensure(); if (c && c.state === 'suspended') { c.resume().catch(function () {}); } }

  /* ---------------- SFX 基础 ---------------- */
  function beep(freq, dur, type, vol, when, slideTo) {
    if (!ctx || !sfxEnabled) return;
    const t0 = (when || 0) + ctx.currentTime;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type || 'square';
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol || 0.12, t0 + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    o.connect(g); g.connect(sfxBus);
    o.start(t0); o.stop(t0 + dur + 0.03);
  }

  function noiseBurst(dur, vol, filterHz) {
    if (!ctx || !sfxEnabled) return;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = filterHz || 1800; f.Q.value = 0.8;
    const g = ctx.createGain(); g.gain.value = vol || 0.08;
    src.connect(f); f.connect(g); g.connect(sfxBus);
    src.start();
  }

  const SFX = {
    click:  function () { beep(520, 0.05, 'square', 0.07, 0, 700); },
    ok:     function () { beep(523, 0.07, 'square', 0.09, 0); beep(659, 0.07, 'square', 0.09, 0.07); beep(784, 0.11, 'square', 0.10, 0.14); },
    good:   function () { [659, 784, 988, 1319].forEach(function (f, i) { beep(f, 0.09, 'square', 0.09, i * 0.075); }); },
    bad:    function () { beep(392, 0.11, 'sawtooth', 0.10, 0, 330); beep(311, 0.11, 'sawtooth', 0.10, 0.10, 262); beep(233, 0.2, 'sawtooth', 0.10, 0.20, 160); },
    alarm:  function () {
      for (let i = 0; i < 4; i++) {
        beep(988, 0.11, 'square', 0.13, i * 0.24);
        beep(740, 0.11, 'square', 0.13, i * 0.24 + 0.12);
      }
    },
    coin:   function () { beep(988, 0.06, 'triangle', 0.11, 0); beep(1319, 0.16, 'triangle', 0.11, 0.06); },
    meow:   function () {
      if (!ctx || !sfxEnabled) return;
      const t0 = ctx.currentTime;
      const o = ctx.createOscillator(); const g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(620, t0);
      o.frequency.linearRampToValueAtTime(1050, t0 + 0.10);
      o.frequency.linearRampToValueAtTime(520, t0 + 0.30);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.12, t0 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.32);
      o.connect(g); g.connect(sfxBus); o.start(t0); o.stop(t0 + 0.35);
    },
    type:   function () { noiseBurst(0.03, 0.05, 2600); },
    phone:  function () { beep(1175, 0.10, 'triangle', 0.11, 0); beep(1175, 0.10, 'triangle', 0.11, 0.13); beep(1568, 0.18, 'triangle', 0.11, 0.27); },
    unlock: function () { [784, 988, 1175, 1568].forEach(function (f, i) { beep(f, 0.12, 'triangle', 0.10, i * 0.09); }); },
    dodge:  function () { beep(440, 0.05, 'square', 0.08, 0, 660); beep(880, 0.09, 'square', 0.09, 0.06); },
    heartbeat: function () { beep(120, 0.09, 'sine', 0.2, 0, 80); beep(110, 0.11, 'sine', 0.16, 0.13, 70); },
    step:   function () { noiseBurst(0.02, 0.02, 600); },
  };

  let lastStepTime = 0;
  function play(name) {
    if (!sfxEnabled) return;
    const c = ensure(); if (!c) return;
    const fn = SFX[name]; if (!fn) return;
    if (name === 'step') {
      const now = performance.now();
      if (now - lastStepTime < 150) return;
      lastStepTime = now;
    }
    try { fn(); } catch (e) {}
  }

  /* ---------------- 背景音乐调度 ---------------- */
  function scheduleStep(idx, t) {
    const mel = energetic ? MELODY_FAST : MELODY;
    const bas = energetic ? BASS_FAST : BASS;
    const n = mel[idx % mel.length];
    if (n) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(midi(n), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.085, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.20);
      o.connect(g); g.connect(musicBus);
      o.start(t); o.stop(t + 0.24);
    }
    const b = bas[idx % bas.length];
    if (b) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle';
      o.frequency.setValueAtTime(midi(b), t);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);
      o.connect(g); g.connect(musicBus);
      o.start(t); o.stop(t + 0.3);
    }
  }

  function tick() {
    if (!playing || !ctx) return;
    if (!musicEnabled) return;
    const stepDur = 60 / (energetic ? 134 : 104) / 2;
    if (nextT < ctx.currentTime - 0.2) nextT = ctx.currentTime + 0.05;
    let guard = 0;
    while (nextT < ctx.currentTime + 0.16 && guard++ < 8) {
      try { scheduleStep(step, nextT); } catch (e) {}
      step++;
      nextT += stepDur;
    }
  }

  function startMusic() {
    const c = ensure(); if (!c) return;
    if (playing) return;
    playing = true; step = 0; nextT = c.currentTime + 0.1;
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 55);
  }
  function stopMusic() {
    playing = false;
    if (timer) { clearInterval(timer); timer = null; }
  }
  function setEnergetic(v) { energetic = !!v; }

  function setMusicEnabled(v) {
    musicEnabled = !!v;
    if (!musicEnabled) { if (musicBus) musicBus.gain.value = 0; }
    else { ensure(); if (musicBus) musicBus.gain.value = 0.13; }
  }
  function setSfxEnabled(v) {
    sfxEnabled = !!v;
    if (sfxBus) sfxBus.gain.value = sfxEnabled ? 0.9 : 0;
  }

  return {
    unlock: unlock,
    play: play,
    startMusic: startMusic,
    stopMusic: stopMusic,
    setEnergetic: setEnergetic,
    setMusicEnabled: setMusicEnabled,
    setSfxEnabled: setSfxEnabled,
    isMusicEnabled: function () { return musicEnabled; },
    isSfxEnabled: function () { return sfxEnabled; },
  };
})();
