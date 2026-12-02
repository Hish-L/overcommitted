// Tiny synth sound effects via WebAudio — no asset files.
let ctx = null;
let muted = false;
let master = null;
const VOLUME = 0.5; // default master volume (50%)

function ac() {
  if (!ctx) {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur = 0.12, type = 'square', vol = 0.06, when = 0, slide = 0) {
  if (muted) return;
  const a = ac();
  const t = a.currentTime + when;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + dur + 0.02);
}

// short burst of band-passed white noise (extinguisher hiss)
let noiseBuf = null;
function noise(dur, freq, vol) {
  if (muted) return;
  const a = ac();
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, a.sampleRate * 0.5, a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  const t = a.currentTime, src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  src.buffer = noiseBuf;
  f.type = 'bandpass';
  f.frequency.value = freq;
  f.Q.value = 0.8;
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.4);
  src.stop(t + dur + 0.02);
}

export const sfx = {
  unlock: () => ac(),
  toggleMute: () => (muted = !muted),
  get muted() { return muted; },
  pickup: () => tone(520, 0.07, 'square', 0.04, 0, 200),
  drop: () => tone(360, 0.07, 'square', 0.04, 0, -120),
  type: () => tone(900 + Math.random() * 400, 0.025, 'square', 0.015),
  done: () => { tone(660, 0.08, 'triangle', 0.07); tone(990, 0.12, 'triangle', 0.07, 0.08); },
  deliver: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.14, 'triangle', 0.08, i * 0.08)); },
  wrong: () => { tone(200, 0.25, 'sawtooth', 0.06, 0, -80); },
  email: () => { tone(880, 0.08, 'sine', 0.08); tone(1320, 0.12, 'sine', 0.06, 0.09); },
  overdue: () => { tone(300, 0.2, 'sawtooth', 0.06); tone(220, 0.3, 'sawtooth', 0.06, 0.2); },
  alarm: () => { for (let i = 0; i < 4; i++) tone(i % 2 ? 600 : 800, 0.15, 'square', 0.05, i * 0.16); },
  hiss: () => noise(0.09, 2600 + Math.random() * 1400, 0.05),
  drip: () => tone(1200 + Math.random() * 600, 0.04, 'sine', 0.025, 0, -400),
  shred: () => tone(120, 0.3, 'sawtooth', 0.05, 0, 60),
  ruin: () => tone(400, 0.4, 'sine', 0.06, 0, -300),
  dash: () => tone(250, 0.08, 'sine', 0.04, 0, 300),
  // town hall finale: an original 8-bit victory jingle, ~7 s. Square-wave lead,
  // a softer square harmony, triangle bass and a ticking hi-hat, NES style.
  fanfare: () => {
    const e = 0.2; // one eighth note at 150 bpm
    const N = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note -> Hz
    // [note, eighths]; four bars of eight eighths, then the last chord rings out
    const lead = [
      [72, 1], [76, 1], [79, 1], [84, 1], [83, 1], [79, 1], [76, 1], [79, 1],
      [81, 1], [77, 1], [81, 1], [84, 1], [83, 1], [79, 1], [74, 1], [79, 1],
      [76, 1], [79, 1], [84, 1], [88, 1], [86, 1], [84, 1], [83, 1], [81, 1],
      [79, 1], [81, 1], [83, 1], [86, 1], [84, 6],
    ];
    const harmony = [[64, 8], [65, 8], [67, 8], [67, 4], [76, 6]];
    const bass = [[48, 2], [55, 2], [48, 2], [55, 2], [53, 2], [60, 2], [55, 2], [50, 2],
      [48, 2], [55, 2], [52, 2], [57, 2], [55, 2], [43, 2], [48, 6]];
    const play = (part, type, vol, gap = 0.9) => {
      let t = 0;
      for (const [n, len] of part) {
        tone(N(n), len * e * gap, type, vol, t);
        t += len * e;
      }
    };
    play(lead, 'square', 0.05);
    play(harmony, 'square', 0.018, 0.97);
    play(bass, 'triangle', 0.12, 0.95);
    for (let i = 0; i < 32; i++) tone(7000 + Math.random() * 2000, 0.02, 'square', i % 2 ? 0.006 : 0.012, i * e); // hi-hat
  },
  gameover: () => { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.08, i * 0.3)); },
};
