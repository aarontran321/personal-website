// Small synthesised sounds. Nothing plays until you touch something, and the speaker in the corner turns it all off.
let ctx, out, on = true, last = 0;
export const setSound = (v) => { on = v; if (on) wake(); };
export const isOn = () => on;
function wake() {
  if (!ctx) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return; ctx = new A(); out = ctx.createGain(); out.gain.value = 0.5; const c = ctx.createDynamicsCompressor(); out.connect(c); c.connect(ctx.destination); }
  if (ctx.state === "suspended") ctx.resume();
}
addEventListener("pointerdown", wake, { passive: true }); addEventListener("keydown", wake);
const live = () => on && ctx && ctx.state === "running";
function tone({ f = 440, to = f, d = 0.1, v = 0.1, type = "sine", at = 0, q, cut }) {
  if (!live()) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  let n = o; if (cut) { const b = ctx.createBiquadFilter(); b.type = "bandpass"; b.frequency.value = cut; b.Q.value = q || 2; o.connect(b); n = b; } n.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.02);
}
let buf; function air({ d = 0.2, v = 0.1, from = 800, to = 2000, q = 1, at = 0 }) {
  if (!live()) return; if (!buf) { buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const a = buf.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; }
  const t = ctx.currentTime + at, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = buf; s.loop = true; b.type = "bandpass"; b.Q.value = q; b.frequency.setValueAtTime(from, t); b.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(b); b.connect(g); g.connect(out); s.start(t, Math.random() * 0.5); s.stop(t + d + 0.02);
}
export const tick = (speed = 0) => { const n = performance.now(); if (n - last < 45) return; last = n; tone({ f: 1500 + speed * 0.4, to: 1100, d: 0.035, v: 0.025 + Math.min(0.03, speed / 40000), type: "triangle" }); };
export const knock = (v = 1) => { const a = Math.min(0.16, 0.03 * v); tone({ f: 320, to: 190, d: 0.09, v: a, type: "triangle" }); tone({ f: 1240, to: 900, d: 0.03, v: a * 0.5 }); };
export const step = (n) => tone({ f: n % 2 < 1 ? 420 : 380, to: 260, d: 0.05, v: 0.035, type: "triangle" });
export const clip = (n = 0) => { tone({ f: 900 + n * 70, to: 700 + n * 60, d: 0.05, v: 0.06, type: "triangle" }); tone({ f: 2400, to: 1900, d: 0.02, v: 0.03, at: 0.012 }); };
export const whoosh = (d = 0.4) => air({ d, v: 0.07, from: 400, to: 1500, q: 0.8 });
export const creak = () => { for (let i = 0; i < 5; i++) tone({ f: 210 + i * 26, to: 240 + i * 26, d: 0.05, v: 0.035, type: "sawtooth", at: i * 0.045, cut: 900, q: 6 }); air({ d: 0.7, v: 0.06, from: 300, to: 1700, at: 0.2 }); for (let i = 0; i < 6; i++) tone({ f: 500 + (i * 137) % 420, to: 260, d: 0.06, v: 0.05, type: "triangle", at: 0.3 + i * 0.08 }); };
export const honk = (n = 1) => { for (const [at, k] of [[0, 1], [0.2, 0.9]]) for (const [f, v] of [[310, 0.2], [466, 0.12]]) { tone({ f: f * k * (1 + n * 0.03), to: f * k * 0.82, d: 0.17, v, type: "sawtooth", at, cut: 950, q: 2.6 }); tone({ f: f * k * 2.02, to: f * k * 1.6, d: 0.12, v: v * 0.6, type: "square", at, cut: 1700, q: 4 }); } };
export const piece = (n) => ({
  sun: () => [523, 659, 784, 1047].forEach((f, i) => tone({ f, d: 0.9, v: 0.05, at: i * 0.07 })), tag: () => { whoosh(0.18); clip(1); }, volleyball: () => { tone({ f: 190, to: 90, d: 0.13, v: 0.3 }); air({ d: 0.05, v: 0.1, from: 1800, to: 700 }); },
  koi: () => air({ d: 1, v: 0.09, from: 260, to: 900 }), dowey: () => { tone({ f: 1700, to: 900, d: 0.025, v: 0.12, type: "square" }); tone({ f: 260, to: 160, d: 0.06, v: 0.14, at: 0.01, type: "triangle" }); tone({ f: 1300, to: 1000, d: 0.02, v: 0.06, at: 0.13, type: "square" }); },
  towerai: () => { air({ d: 1.3, v: 0.12, from: 500, to: 2200 }); tone({ f: 140, to: 210, d: 1.1, v: 0.05, type: "sawtooth", cut: 500 }); }, marrymap: () => [1568, 2093, 2637, 3136, 2637].forEach((f, i) => tone({ f, d: 0.4, v: 0.035, at: 0.1 + i * 0.12 })),
  lasertag: () => { tone({ f: 2100, to: 240, d: 0.2, v: 0.1, type: "sawtooth", cut: 1600, q: 1 }); tone({ f: 1400, to: 160, d: 0.16, v: 0.08, type: "square", at: 0.02, cut: 900 }); }, baam: () => { tone({ f: 2960, d: 0.7, v: 0.05 }); tone({ f: 4430, d: 0.4, v: 0.025 }); },
  retermina: () => { for (let i = 0; i < 9; i++) tone({ f: 1100 + (i * 313) % 500, to: 700, d: 0.02, v: 0.05, type: "square", at: 0.2 + i * 0.07 }); }, plotboard: () => { air({ d: 0.7, v: 0.1, from: 500, to: 1400 }); }, nutriai: () => tone({ f: 1975, d: 0.12, v: 0.07, type: "square", at: 0.55, cut: 2000 }),
})[n]?.();
export const lightswitch = () => { tone({ f: 800, to: 500, d: 0.03, v: 0.1, type: "square" }); };
