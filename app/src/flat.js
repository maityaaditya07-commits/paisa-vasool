// The same 1,000 coins drawn with plain 2D graphics, for browsers where 3D is off, blocked or has run out of memory.
// It answers the same calls as the 3D stage, so no page has to know which one is running.
import { Stage } from "../../deck/src/stage.js";
import { lerpCam, projector } from "../../deck/src/camera.js";
import { N, R, T, rng } from "../../deck/src/formations.js";
import { GROUNDS } from "../../shared/palette.js";

const METAL = [["#FFE9A6", "#E9B03F", "#A86C17"], ["#FFFFFF", "#C6CFDB", "#7D8899"], ["#FF9CCB", "#E01478", "#8A0547"], ["#9FB4FF", "#3350D8", "#16246F"], ["#FFFFFF", "#F3F1EC", "#B5B0A6"]];
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), f32 = (n) => new Float32Array(n);
/** One coin seen from straight above, as a small picture. */
const face = ([light, body, shade]) => { const c = document.createElement("canvas"), S = 96, g = c.getContext("2d"); c.width = c.height = S; const r = g.createLinearGradient(20, 8, 76, 90); r.addColorStop(0, light); r.addColorStop(0.45, body); r.addColorStop(1, shade); g.fillStyle = r; g.beginPath(); g.arc(48, 48, 47, 0, 7); g.fill(); g.fillStyle = body; g.beginPath(); g.arc(48, 48, 38, 0, 7); g.fill(); const q = g.createLinearGradient(20, 14, 72, 84); q.addColorStop(0, light); q.addColorStop(0.7, body); g.globalAlpha = 0.55; g.fillStyle = q; g.fill(); g.strokeStyle = shade; g.globalAlpha = 0.4; g.lineWidth = 2.5; g.stroke(); g.globalAlpha = 0.42; g.fillStyle = shade; g.font = "800 50px Anek, system-ui, sans-serif"; g.textAlign = "center"; g.fillText("₹", 48, 65); return c; };

export class FlatStage {
  constructor(host, { still = false } = {}) {
    this.host = host; this.still = still; this.canvas = document.createElement("canvas"); this.g = this.canvas.getContext("2d"); if (!this.g) throw new Error("no 2D graphics"); this.back = document.createElement("canvas"); this.bg2 = this.back.getContext("2d", { alpha: false }); for (const c of [this.back, this.canvas]) Object.assign(c.style, { position: "absolute", inset: 0, width: "100%", height: "100%" }); host.append(this.back, this.canvas); this.faces = METAL.map(face);
    this.now = { p: f32(3 * N), c: new Uint8Array(N), s: f32(N) }; this.from = { p: f32(3 * N), n: f32(3 * N), s: f32(N) }; this.to = { p: f32(3 * N), n: f32(3 * N), s: f32(N) }; this.was = new Uint8Array(N); this.norm = f32(3 * N);
    this.t0 = f32(N).fill(-9); this.dur = f32(N).fill(0.001); this.lift = f32(N); this.turns = f32(N); this.axis = f32(2 * N); this.off = f32(3 * N); this.vel = f32(3 * N); this.slot = Array.from({ length: N }, (_, i) => i); this.busyUntil = 0; this.loose = false;
    this.cam = this.camA = this.camB = { x: 0, y: 0, z: 0, view: 18, tilt: 0, yaw: 0 }; this.camT = 0; this.camD = 0.001; this.shift = this.shiftA = this.shiftB = { x: 0, y: 0 }; this.clock = 0; this.last = 0; this.listeners = new Set(); this.fps = 60; this.key = "";
    new ResizeObserver(() => this.resize()).observe(host); this.resize();
  }
  resize() { this.w = this.host.clientWidth || innerWidth; this.h = this.host.clientHeight || innerHeight; this.dpr = Math.min(devicePixelRatio || 1, this.sharp ?? 1.5); this.stamps = new Map(); this.canvas.width = this.w * this.dpr; this.canvas.height = this.h * this.dpr; this.back.width = this.canvas.width; this.back.height = this.canvas.height; this.discs = new Map(); this.key = ""; }
  setField(name, { x = 0.5, y = 0.5, instant = false, dur = 1 } = {}) { if (this.fieldName === name) return; const bg = GROUNDS[name]?.bg || "#E0087C"; this.old = instant || !this.bg ? bg : this.bg; this.oldName = instant || !this.fieldName ? name : this.fieldName; this.bg = bg; this.fieldName = name; this.flood = { x, y, t: this.clock, d: instant ? 0.001 : dur }; this.key = ""; }
  setCamera(cam, { dur = 1.6, shift = { x: 0, y: 0 } } = {}) { this.camA = { ...this.cam }; this.camB = { z: 0, yaw: 0, ...cam }; this.camT = this.clock; this.camD = Math.max(dur, 0.001); this.shiftA = { ...this.shift }; this.shiftB = shift; }
  match(f) { return Stage.prototype.match.call(this, f); }
  matchPiles(f) { return Stage.prototype.matchPiles.call(this, f); }
  go(f, { dur = 1.25, stagger = 0.75, order = "near", lift = 2.6, instant = false, map = null, seed = 1 } = {}) {
    const q = rng(seed), to = map || this.match(f), t = this.clock;
    for (let j = 0; j < N; j++) {
      const i = to[j]; for (let k = 0; k < 3; k++) { this.from.p[3 * i + k] = this.now.p[3 * i + k]; this.from.n[3 * i + k] = this.norm[3 * i + k] || (k === 2 ? 1 : 0); this.to.p[3 * i + k] = f.p[3 * j + k]; }
      const rx = f.r[3 * j], ry = f.r[3 * j + 1]; this.to.n.set([Math.sin(ry), -Math.sin(rx) * Math.cos(ry), Math.cos(rx) * Math.cos(ry)], 3 * i); this.from.s[i] = this.now.s[i]; this.to.s[i] = f.s[j]; this.was[i] = this.now.c[i]; this.next ||= new Uint8Array(N); this.next[i] = f.c[j];
      const x0 = this.from.p[3 * i], y0 = this.from.p[3 * i + 1], x1 = f.p[3 * j], y1 = f.p[3 * j + 1], d = Math.hypot(x1 - x0, y1 - y0), stay = d < 0.04 && this.was[i] === f.c[j] && Math.abs(this.from.p[3 * i + 2] - f.p[3 * j + 2]) < 0.04, w = order === "left" ? (x0 + 18) / 36 : order === "right" ? (18 - x0) / 36 : order === "out" ? Math.hypot(x1, y1) / 16 : order === "near" ? d / 26 : q();
      this.t0[i] = instant || stay ? t - 9 : t + clamp(w) * stagger + q() * 0.16 + f.p[3 * j + 2] * 0.12; this.dur[i] = instant ? 0.001 : dur * (0.8 + 0.35 * clamp(d / 18)) * (0.92 + q() * 0.16); this.lift[i] = stay ? 0 : lift * (0.35 + 0.8 * clamp(d / 14)) * (0.75 + q() * 0.5); this.turns[i] = stay ? 0 : Math.max(1, Math.round(0.6 + d / 11)); this.axis[2 * i] = -(y1 - y0) / (d || 1); this.axis[2 * i + 1] = (x1 - x0) / (d || 1); this.busyUntil = Math.max(this.busyUntil, this.t0[i] + this.dur[i]);
    }
    this.target = f; this.slot = to; this.key = "";
  }
  place(f, slot) { const n = this.now; for (let j = 0; j < N; j++) { const i = slot[j]; n.p.set(f.p.subarray(3 * j, 3 * j + 3), 3 * i); n.s[i] = f.s[j]; n.c[i] = f.c[j]; const rx = f.r[3 * j], ry = f.r[3 * j + 1]; this.norm.set([Math.sin(ry), -Math.sin(rx) * Math.cos(ry), Math.cos(rx) * Math.cos(ry)], 3 * i); } }
  setTone(tone, inks) { this.tone = tone; this.inks = inks; }
  /** The ground: one flat colour, or two while a page turns, and the dots printed on it. */
  ground() {
    const g = this.bg2, d = this.dpr, w = this.back.width, h = this.back.height, F = this.flood, k = F ? clamp((this.clock - F.t) / F.d) : 1;
    const lay = (bg, name) => { g.fillStyle = bg; g.fillRect(0, 0, w, h); const q = this.tone; if (!q?.cols) return; const c = q.cell * d, ink = this.inks[name] || bg; for (let r = 0, i = 0; r < q.rows; r++) for (let x = 0; x < q.cols; x++, i++) { const s = q.v[i] >> 3; if (s) { const o = this.disc(ink, s, c); g.drawImage(o, Math.round((x + 0.5) * c - o.width / 2), Math.round((r + 0.5) * c - o.width / 2)); } } };
    if (k < 1) { lay(this.old, this.oldName); g.save(); g.beginPath(); g.arc(F.x * w, F.y * h, (1 - (1 - k) ** 2.4) * Math.hypot(w, h), 0, 7); g.clip(); lay(this.bg, this.fieldName); g.restore(); } else lay(this.bg || "#E0087C", this.fieldName);
  }
  disc(ink, s, c) { const key = ink + s; let o = this.discs.get(key); if (!o) { const r = (s / 31) * 0.47 * c, m = Math.ceil(r) + 1; o = document.createElement("canvas"); o.width = o.height = 2 * m; const g = o.getContext("2d"); g.fillStyle = ink; g.beginPath(); g.arc(m, m, r, 0, 7); g.fill(); this.discs.set(key, o); } return o; }
  placeCamera() { const k = ease(clamp((this.clock - this.camT) / this.camD)); this.cam = lerpCam(this.camA, this.camB, k); this.shift = { x: this.shiftA.x + (this.shiftB.x - this.shiftA.x) * k, y: this.shiftA.y + (this.shiftB.y - this.shiftA.y) * k }; this.P = projector(this.cam, this.w, this.h); }
  project(x, y, z = 0) { if (!this.P) this.placeCamera(); const q = this.P([x, y, z]); return [q[0] + this.shift.x * this.w, q[1] - this.shift.y * this.h]; }
  tick(ms) {
    const s = ms / 1000, real = clamp(s - this.last, 0, 0.25), dt = Math.min(real, 0.034); this.last = s; this.clock += real; this.placeCamera(); this.odd = !this.odd; if (this.odd || !(this.lag > 0.02)) this.ground(); const t = this.clock, { now, from, to, off, vel, norm } = this; const ct = this.hold ?? t; let moving = this.hold == null ? t < this.busyUntil + 0.05 : this.held !== ct; this.held = ct;
    for (let i = 0; i < 3 * N; i++) if (vel[i] || off[i]) { vel[i] += (-70 * off[i] - 9.5 * vel[i]) * dt; off[i] += vel[i] * dt; if (Math.abs(vel[i]) + Math.abs(off[i]) < 0.004) vel[i] = off[i] = 0; else moving = true; }
    const c = this.cam, key = [c.x, c.y, c.view, c.tilt, c.yaw, this.shift.x, this.shift.y].map((v) => v.toFixed(3)).join(); if (!moving && key === this.key) { for (const f of this.listeners) f(t, dt); return; } this.key = moving ? "" : key;
    if (this.target) for (let i = 0; i < N; i++) { const u = clamp((ct - this.t0[i]) / this.dur[i]), e = ease(u), a = 3 * i; for (let k = 0; k < 3; k++) now.p[a + k] = from.p[a + k] + (to.p[a + k] - from.p[a + k]) * e; now.p[a + 2] += Math.sin(Math.PI * e) * this.lift[i]; now.s[i] = from.s[i] + (to.s[i] - from.s[i]) * e; now.c[i] = u < 0.5 ? this.was[i] : this.next[i]; const th = 6.2831853 * this.turns[i] * e, spin = u > 0 && u < 1 && this.turns[i]; for (let k = 0; k < 3; k++) norm[a + k] = spin ? [this.axis[2 * i + 1] * Math.sin(th), -this.axis[2 * i] * Math.sin(th), Math.cos(th)][k] : from.n[a + k] + (to.n[a + k] - from.n[a + k]) * e; }
    if (real < 0.2) this.lag = (this.lag || 0.016) * 0.94 + real * 0.06;          // time between frames, whatever is causing it
    this.paint(); for (const f of this.listeners) f(t, dt);
  }
  /** A finished picture of one coin: colour, size, how far it is turned and which way. Made once, then only copied. */
  stamp(c, r, thin, dir) {
    const key = c * 1e7 + r * 1e4 + thin * 100 + dir; let q = this.stamps.get(key); if (q) return q;
    const R1 = r / 2, m = Math.ceil(R1 * 1.35) + 1, k = thin / 10, ang = (dir / 16) * Math.PI * 2, e = (T / R) * R1 * 0.95 * Math.sqrt(1 - Math.min(1, k * k)), o = document.createElement("canvas"), g = o.getContext("2d"); o.width = o.height = 2 * m; g.translate(m, m); g.rotate(ang);
    if (e > 0.4) { g.fillStyle = METAL[c][2]; g.beginPath(); g.ellipse(0, e, R1, R1 * k, 0, 0, 7); g.fill(); g.fillRect(-R1, 0, 2 * R1, e); }
    g.scale(1, k); g.rotate(-ang); g.drawImage(this.faces[c], -R1, -R1, 2 * R1, 2 * R1); q = [o, m]; this.stamps.set(key, q); return q;
  }
  paint() {
    const { g, now, off, norm, P } = this, d = this.dpr, w = this.w * d, h = this.h * d, { f, r, u } = P.basis, sx = this.shift.x * w, sy = -this.shift.y * h, t0 = performance.now(); g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, w, h);
    const L = (this.list ||= []), flat = Math.max(0.12, Math.abs(f[2])); let n = 0;
    for (let i = 0; i < N; i++) { const a = 3 * i, s = now.s[i]; if (s < 0.01) continue; const x = now.p[a] + off[a], y = now.p[a + 1] + off[a + 1], z = Math.max(0.03, now.p[a + 2] + off[a + 2]), q = P([x, y, z]), R1 = R * s * q[3] * d, X = q[0] * d + sx, Y = q[1] * d + sy; if (q[2] < 0.5 || X < -60 || X > w + 60 || Y < -60 || Y > h + 60) continue; const l = (L[n] ||= [0, 0, 0, 0, 0, 0, 0]); l[0] = q[2]; l[1] = X; l[2] = Y; l[3] = R1; l[4] = i; const v = P([x + z * 0.55 + 0.07, y - z * 0.66 - 0.08, 0]); l[5] = v[0] * d + sx; l[6] = v[1] * d + sy; n++; }
    // all shadows go on one small sheet first, so where they overlap they do not get darker
    L.length = n; const sh = (this.sheet ||= document.createElement("canvas")), G = 3, W = Math.ceil(w / G), H = Math.ceil(h / G), c = (this.sg ||= sh.getContext("2d")); if (sh.width !== W || sh.height !== H) { sh.width = W; sh.height = H; } else c.clearRect(0, 0, W, H); c.fillStyle = "#1B1030";
    c.beginPath(); for (const l of L) { const q = l[3] / G, x = l[5] / G, y = l[6] / G; c.moveTo(x + q, y); c.ellipse(x, y, q, q * flat, 0, 0, 7); } c.fill(); g.globalAlpha = 0.25; g.drawImage(sh, 0, 0, W * G, H * G); g.globalAlpha = 1;
    L.sort((a, b) => b[0] - a[0]);
    for (const l of L) { const a = 3 * l[4], nx = r[0] * norm[a] + r[1] * norm[a + 1] + r[2] * norm[a + 2], ny = u[0] * norm[a] + u[1] * norm[a + 1] + u[2] * norm[a + 2], nf = -(f[0] * norm[a] + f[1] * norm[a + 1] + f[2] * norm[a + 2]), up = nf < 0 ? -1 : 1, thin = Math.max(1, Math.round(Math.abs(nf) * 10)), dir = thin === 10 ? 0 : (Math.round(((Math.atan2(-ny * up, nx * up) + Math.PI / 2) / (Math.PI * 2)) * 16) + 32) % 16, [o, m] = this.stamp(now.c[l[4]], Math.max(3, Math.round(l[3] * 2)), thin, dir); g.drawImage(o, Math.round(l[1] - m), Math.round(l[2] - m)); }
    if (this.stamps.size > 4000) this.stamps.clear();
    // on a slow computer, fewer pixels before fewer frames
    this.cost = (this.cost ?? 6) * 0.94 + (performance.now() - t0) * 0.06; if ((this.cost > 11 || this.lag > 0.024) && this.dpr > 1 && this.clock - (this.eased || 0) > 1) { this.sharp = Math.max(1, this.dpr * 0.8); this.eased = this.clock; this.cost = 6; this.lag = 0; this.resize(); }
  }
  start() { this.last = performance.now() / 1000; const loop = (ms) => { requestAnimationFrame(loop); this.tick(ms); }; requestAnimationFrame(loop); }
}
