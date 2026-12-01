// Emberwild — tiny original sound effects, synthesized with WebAudio.
// No audio files, no samples: every sound is an oscillator/noise shape made
// here. Audio only starts after the first user gesture (browser policy).

let ac = null;
function ctxAudio() {
  if (!ac) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ac = new AC();
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}

function blip(freqA, freqB, dur, type = 'square', gain = 0.05) {
  const a = ctxAudio();
  if (!a) return;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freqA, a.currentTime);
  o.frequency.exponentialRampToValueAtTime(Math.max(30, freqB), a.currentTime + dur);
  g.gain.setValueAtTime(gain, a.currentTime);
  g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + dur);
  o.connect(g).connect(a.destination);
  o.start(); o.stop(a.currentTime + dur);
}

function noiseBurst(dur, gain = 0.06, freq = 900) {
  const a = ctxAudio();
  if (!a) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq;
  const g = a.createGain();
  g.gain.value = gain;
  src.connect(f).connect(g).connect(a.destination);
  src.start();
}

export const sfx = {
  swing() { noiseBurst(0.09, 0.03, 1600); },
  chop() { noiseBurst(0.08, 0.09, 500); blip(140, 70, 0.07, 'triangle', 0.05); },
  pick() { blip(660, 990, 0.09, 'sine', 0.05); },
  eat() { blip(300, 180, 0.12, 'triangle', 0.06); setTimeout(() => blip(280, 170, 0.12, 'triangle', 0.05), 110); },
  build() { noiseBurst(0.12, 0.08, 700); blip(220, 110, 0.14, 'triangle', 0.06); },
  hurt() { blip(200, 60, 0.2, 'sawtooth', 0.06); },
  wolfHit() { blip(420, 140, 0.12, 'square', 0.05); },
  wolfDie() { blip(500, 60, 0.35, 'sawtooth', 0.05); },
  dawn() { blip(523, 523, 0.12, 'sine', 0.05); setTimeout(() => blip(784, 784, 0.2, 'sine', 0.05), 120); },
  dusk() { blip(392, 392, 0.14, 'sine', 0.05); setTimeout(() => blip(262, 262, 0.24, 'sine', 0.05), 130); },
};
