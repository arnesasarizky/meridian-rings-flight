// audio.js — procedural WebAudio: engine hum pitched by throttle, wind rush
// by airspeed, stall horn, ring chime and touchdown thump. Created lazily on
// the first user gesture; every call is safe before that (and headless).

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null;
  let windGain = null, master = null, muted = false;

  function ensureStarted() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
    } catch { return false; }
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);
    // engine: sawtooth + sub oscillator through a lowpass
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass'; filter.frequency.value = 520;
    engineGain = ctx.createGain(); engineGain.gain.value = 0;
    engineOsc = ctx.createOscillator(); engineOsc.type = 'sawtooth'; engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator(); sub.type = 'triangle'; sub.frequency.value = 31;
    engineOsc.connect(filter); sub.connect(filter);
    filter.connect(engineGain); engineGain.connect(master);
    engineOsc.start(); sub.start();
    // wind: looped filtered noise
    const noise = ctx.createBufferSource();
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    noise.buffer = buffer; noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass'; windFilter.frequency.value = 780; windFilter.Q.value = 0.55;
    windGain = ctx.createGain(); windGain.gain.value = 0;
    noise.connect(windFilter); windFilter.connect(windGain); windGain.connect(master);
    noise.start();
    return true;
  }
  function blip(freq, seconds, type = 'sine', volume = 0.16, when = 0) {
    if (!ctx) return;
    const osc = ctx.createOscillator(), gain = ctx.createGain();
    const t = ctx.currentTime + when;
    osc.type = type; osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain); gain.connect(master);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }
  return {
    unlock() { ensureStarted(); },
    get muted() { return muted; },
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.9;
      return muted;
    },
    update(state, airspeedKt) {
      if (!ctx || !engineOsc) return;
      const t = ctx.currentTime;
      const base = state.aircraft.jet ? 130 : 56;
      engineOsc.frequency.setTargetAtTime(base + state.throttle * (state.aircraft.jet ? 240 : 96), t, 0.09);
      engineGain.gain.setTargetAtTime(state.crashed ? 0 : 0.028 + state.throttle * 0.075, t, 0.12);
      windGain.gain.setTargetAtTime(Math.min(0.16, airspeedKt / 1500), t, 0.15);
    },
    ringChime() { blip(880, 0.22); blip(1318, 0.34, 'sine', 0.14, 0.09); },
    objectiveDone() { [659, 880, 1174].forEach((f, i) => blip(f, 0.3, 'triangle', 0.16, i * 0.12)); },
    stallHorn() { blip(392, 0.16, 'square', 0.05); },
    thump(hard) { blip(hard ? 58 : 84, 0.28, 'sine', hard ? 0.4 : 0.22); },
    click() { blip(660, 0.07, 'triangle', 0.1); },
    crash() { blip(46, 0.9, 'sawtooth', 0.34); blip(30, 1.2, 'sine', 0.4, 0.05); },
  };
}
