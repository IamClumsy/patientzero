// Small synthesized sounds: nothing to download, nothing to load.
let ctx = null, out = null, vol = 0.7;
export const volume = () => Math.round(vol * 100);
export function setVolume(v) { vol = Math.max(0, Math.min(1, v / 100)); if (out) out.gain.value = vol; }
export function wake() {
  try { if (!ctx) { ctx = new AudioContext(); out = ctx.createGain(); out.gain.value = vol; out.connect(ctx.destination); } if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; }
}
export const sleep = () => { if (ctx) ctx.suspend(); };
function tone(f, at, len, type = 'sine', gain = 0.2, to = f) {
  const o = ctx.createOscillator(), g = ctx.createGain(), t = ctx.currentTime + at;
  o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.03);
}
const S = {
  tap: () => tone(520, 0, 0.07, 'triangle', 0.12), move: () => { tone(300, 0, 0.09, 'triangle', 0.2, 420); }, no: () => tone(150, 0, 0.16, 'square', 0.07, 110),
  clean: () => { tone(700, 0, 0.1, 'sine', 0.2, 1100); tone(1100, 0.07, 0.12, 'sine', 0.14); }, collect: () => { tone(880, 0, 0.08); tone(1320, 0.08, 0.14); },
  iso: () => { tone(200, 0, 0.12, 'square', 0.1, 120); tone(90, 0.06, 0.2, 'sine', 0.3); }, hit: () => tone(260, 0, 0.18, 'sawtooth', 0.09, 170),
  blocked: () => { tone(500, 0, 0.06, 'square', 0.06); tone(380, 0.06, 0.1, 'square', 0.06); }, alert: () => { tone(980, 0, 0.1, 'square', 0.05); tone(980, 0.16, 0.1, 'square', 0.05); },
  breach: () => { tone(420, 0, 0.3, 'sawtooth', 0.16, 130); tone(420, 0.3, 0.45, 'sawtooth', 0.16, 90); tone(60, 0, 0.6, 'sine', 0.4, 38); },
  cured: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.3, 'triangle', 0.2)), crisis: () => [0, 0.35, 0.7].forEach(t => { tone(660, t, 0.16, 'square', 0.09); tone(494, t + 0.17, 0.16, 'square', 0.09); }),
  tick: () => tone(1200, 0, 0.03, 'square', 0.05), secure: () => { tone(784, 0, 0.1, 'triangle', 0.2); tone(1175, 0.1, 0.2, 'triangle', 0.2); },
  win: () => [523, 659, 784, 1047, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.14, 0.4, 'triangle', 0.22)), lose: () => [330, 277, 233, 165].forEach((f, i) => tone(f, i * 0.28, 0.5, 'sawtooth', 0.1)),
};
export const play = n => { if (ctx && vol > 0 && S[n]) try { S[n](); } catch (e) { /* sound is never worth a crash */ } };
