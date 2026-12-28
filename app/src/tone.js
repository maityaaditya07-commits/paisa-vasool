// The ground behind the coins: a full-screen field of printed dots that never stands still, as on a banknote seen up close.
// Each scene has its own moving pattern. The scroll blends one into the next, and the pointer pushes the dots.
// It only works out how large each dot is. The 3D and the 2D table both draw it from the same numbers.
const { sin, cos, abs, floor, hypot, atan2, max, min, exp } = Math, fr = (x) => x - floor(x), up = (x) => 0.5 + 0.5 * x, sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
/** Dot colour on each ground. Darker where the words are white and lighter where they are dark, so words always gain contrast. */
export const DOTS = { pink: "#B4005F", blue: "#6FD3F5", lavender: "#D6CBFA", green: "#005C38", yellow: "#FFE17C", stone: "#DADCD5" };
/** x runs from 0 to a, y from 0 to 1 downwards; t is seconds; (cx, cy) is where the coins are. Each answers 0 to 1. */
const MADE = {
  shine: (x, y, t, a) => up(sin((x + y * 0.55) * 3.1 - t * 0.8)) * 0.75 + up(sin((x - y) * 7 + t * 0.5)) * 0.25,                                         // light passing over metal
  crowd: (x, y, t) => up(sin(y * 15 - t * 1.7 + sin(x * 3.2 + t * 0.6) * 1.5)) * (0.45 + 0.55 * y),                                                   // rows of people
  rings: (x, y, t, a, cx, cy) => { const d = min(hypot(x - cx + 0.29, y - cy + 0.18), hypot(x - cx - 0.29, y - cy + 0.18), hypot(x - cx, y - cy - 0.24)); return up(sin(d * 21 - t * 2)) * (1 - 0.4 * sm(0.5, 1.4, d)); },
  bars: (x, y, t, a) => { const c = floor((x / a) * 14), h = 0.16 + 0.7 * up(sin(c * 1.9 + t * 0.55)) * (0.45 + (0.55 * c) / 13); return y > 1 - h ? 0.95 : 0.16; },                   // stacks that rise and fall
  thumb: (x, y, t, a, cx, cy) => { const dx = (x - cx) * 1.25, dy = y - cy - 0.06, d = hypot(dx, dy * (dy > 0 ? 0.6 : 0.95)); return up(sin(d * 27 + sin(atan2(dy, dx) * 2) * 0.8 - t * 1.5)); },
  swirl: (x, y, t, a, cx, cy) => { const d = hypot(x - cx, y - cy); return up(sin(d * 13 - atan2(y - cy, x - cx) * 3 - t * 1.5)); },
  rays: (x, y, t, a, cx, cy) => up(sin(atan2(y - cy, x - cx) * 12 + t * 0.7)) * sm(0.05, 0.6, hypot(x - cx, y - cy)) * 0.95 + 0.05,
  weeks: (x, y, t, a) => { const c = floor((x / a) * 18), r = floor(y * 10), n = fr(sin(c * 12.99 + r * 78.2) * 43758.5); return 0.18 + 0.78 * up(sin(t * 0.9 + n * 6.28 - c * 0.35)); },             // a calendar filling in
  rain: (x, y, t, a) => { const c = floor((x / a) * 40), n = fr(sin(c * 91.7) * 43758.5); return max(0.08, fr(y * 0.75 - t * (0.1 + 0.16 * n) + n * 7) ** 2.2); },
};
export class Tone {
  constructor(calm) { this.calm = calm; this.a = this.b = "shine"; this.k = 0; this.fade = null; this.gain = this.gainTo = 1; this.t = 0; this.last = 0; this.push = 0; this.px = this.py = -9; this.near = 0; this.waves = []; this.cols = this.rows = 0; this.cx = 0.74; this.cy = 0.5; this.v = new Uint8Array(0); this.stamp = 0; }
  /** Tied to the scroll: k of the way from one pattern to another. */
  tie(a, b, k) { if (this.fade) { this.b = a; if (this.fade < 1) return; this.fade = null; } this.a = a; this.b = b; this.k = k; }
  /** Change over by itself. */
  to(name, gain = 1) { this.gainTo = gain; const on = this.fade || this.k > 0.5 ? this.b : this.a; if (name === on && (this.fade || !this.k)) return; if (this.k > 0.5) this.a = this.b; this.b = name; this.k = 0; this.fade = 1e-4; }
  touch(x, y) { this.px = x; this.py = y; this.near = 1; }
  wave(x, y) { if (!this.calm) this.waves = [...this.waves.slice(-2), { x, y, t: this.t }]; }
  update(now, w, h) {
    const dt = min(0.05, max(0, now - this.last)); this.last = now; this.cell = max(19, min(34, w / 50)); const C = Math.ceil(w / this.cell), Rw = Math.ceil(h / this.cell), a = w / h;
    if (C !== this.cols || Rw !== this.rows) { this.cols = C; this.rows = Rw; this.v = new Uint8Array(C * Rw); }
    if (!this.calm) this.t += dt * (1 + this.push); this.push *= exp(-dt * 3); this.near *= exp(-dt * 0.9); this.gain += (this.gainTo - this.gain) * (1 - exp(-dt * 4));
    if (this.fade) { this.fade = min(1, this.fade + (this.calm ? 1 : dt * 1.1)); this.k = this.fade * this.fade * (3 - 2 * this.fade); if (this.fade >= 1) { this.a = this.b; this.k = 0; this.fade = null; } }
    const A = MADE[this.a] || MADE.shine, B = MADE[this.b] || A, k = this.k, t = this.t, cx = this.cx * a, cy = this.cy, s = this.cell / h, mx = this.px / h, my = this.py / h; this.waves = this.waves.filter((q) => t - q.t < 2.2);
    for (let r = 0, i = 0; r < Rw; r++) for (let c = 0; c < C; c++, i++) {
      // the change from one pattern to the next sweeps across the page
      const x = (c + 0.5) * s, y = (r + 0.5) * s, e = k <= 0 ? 0 : k >= 1 ? 1 : sm(0, 1, k * 1.7 - 0.7 * (x / a * 0.7 + (1 - y) * 0.3)); let v = (e < 1 ? A(x, y, t, a, cx, cy) * (1 - e) : 0) + (e > 0 ? B(x, y, t, a, cx, cy) * e : 0);
      if (this.near > 0.02) { const d = hypot(x - mx, y - my); if (d < 0.3) v += this.near * (1 - d / 0.3) ** 2 * 0.9; }
      for (const q of this.waves) { const u = t - q.t, d = hypot(x - q.x / h, y - q.y / h) - u * 0.95; if (abs(d) < 0.14) v += (1 - abs(d) / 0.14) * (1 - u / 2.2); }
      this.v[i] = 255 * min(1, max(0, (0.12 + 0.86 * v) * this.gain));
    }
    this.stamp++;
  }
}
