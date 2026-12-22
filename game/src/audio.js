// audio.js — tiny WebAudio synth: engine hum, pickups, boosts, spins and a
// two-bar harbour loop. No audio files; everything is oscillators.

let ctx = null;
let engineOsc = null, engineGain = null;
let musicTimer = null, step = 0;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
  catch { ctx = null; return; }
  engineOsc = ctx.createOscillator();
  engineOsc.type = 'sawtooth';
  engineGain = ctx.createGain();
  engineGain.gain.value = 0;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass'; filter.frequency.value = 900;
  engineOsc.connect(filter).connect(engineGain).connect(ctx.destination);
  engineOsc.start();
  startMusic();
}

export function engineSound(speedRatio, boosting) {
  if (!ctx || !engineOsc) return;
  const t = ctx.currentTime;
  engineOsc.frequency.setTargetAtTime(55 + speedRatio * 165 + (boosting ? 40 : 0), t, 0.05);
  engineGain.gain.setTargetAtTime(speedRatio > 0.02 ? 0.028 : 0.008, t, 0.08);
}

function tone(freq, dur, type = 'square', vol = 0.05, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0); osc.stop(t0 + dur + 0.02);
}

export const sfx = {
  count(final) { tone(final ? 880 : 440, final ? 0.45 : 0.16, 'square', 0.06); },
  pickup() { tone(660, 0.09, 'square', 0.045); tone(990, 0.12, 'square', 0.045, null, 0.07); },
  roulette() { tone(520 + Math.random() * 500, 0.05, 'square', 0.02); },
  boost() { tone(300, 0.4, 'sawtooth', 0.05, 980); },
  drift() { tone(1200, 0.14, 'sawtooth', 0.018, 700); },
  spin() { tone(700, 0.5, 'triangle', 0.06, 140); },
  hit() { tone(160, 0.22, 'square', 0.07, 70); },
  shield() { tone(520, 0.25, 'sine', 0.06, 780); },
  lap() { tone(784, 0.14, 'square', 0.05); tone(1046, 0.2, 'square', 0.05, null, 0.12); },
  finish() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.3, 'square', 0.055, null, i * 0.16)); },
  bump() { tone(110, 0.12, 'square', 0.05, 60); },
};

// Cheerful harbour loop: bass + pluck melody in C major pentatonic.
const BASS = [130.8, 0, 196, 0, 146.8, 0, 196, 0, 164.8, 0, 220, 0, 196, 0, 146.8, 0];
const LEAD = [523, 587, 659, 784, 659, 587, 523, 587, 440, 523, 587, 659, 784, 880, 784, 659];
function startMusic() {
  if (musicTimer) return;
  musicTimer = setInterval(() => {
    if (!ctx || ctx.state !== 'running') return;
    const i = step % 16;
    if (BASS[i]) tone(BASS[i], 0.22, 'triangle', 0.045);
    tone(LEAD[i], 0.18, 'square', 0.016);
    step++;
  }, 215);
}
