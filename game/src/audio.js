// Tiny WebAudio synth: engine hum pitched by speed, plus countdown, lap and
// boost blips. No audio files; created lazily on the first user gesture.

export function createAudio() {
  let ctx = null;
  let osc = null;
  let gain = null;
  let muted = false;
  let running = false;

  function ensure() {
    if (ctx) return true;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      osc = ctx.createOscillator();
      gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.value = 55;
      gain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      return true;
    } catch {
      return false;
    }
  }

  function blip(freq, dur, vol, type = 'sine') {
    if (muted || !ensure()) return;
    try {
      if (ctx.state === 'suspended') void ctx.resume();
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start();
      o.stop(ctx.currentTime + dur);
    } catch { /* audio is cosmetic */ }
  }

  return {
    unlock() { ensure(); if (ctx && ctx.state === 'suspended') void ctx.resume(); },
    toggleMute() {
      muted = !muted;
      if (gain) gain.gain.value = 0;
      return muted;
    },
    get muted() { return muted; },
    engine(speedFrac, boosting) {
      if (muted || !ensure()) return;
      if (!running) { running = true; }
      if (ctx.state === 'suspended') void ctx.resume();
      const target = 0.028 + speedFrac * 0.05 + (boosting ? 0.02 : 0);
      gain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      osc.frequency.setTargetAtTime(52 + speedFrac * 165 + (boosting ? 40 : 0), ctx.currentTime, 0.08);
    },
    engineOff() {
      if (gain) gain.gain.setTargetAtTime(0, ctx.currentTime, 0.1);
      running = false;
    },
    count(final) { blip(final ? 880 : 440, final ? 0.35 : 0.18, 0.16, 'square'); },
    lap() { blip(660, 0.12, 0.14); setTimeout(() => blip(990, 0.18, 0.14), 110); },
    boost() { blip(220, 0.3, 0.12, 'sawtooth'); },
    bump() { blip(140, 0.08, 0.1, 'triangle'); },
    finish() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => blip(f, 0.22, 0.14), i * 130));
    },
  };
}
