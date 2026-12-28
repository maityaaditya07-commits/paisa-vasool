// One table and 1,000 coins, fixed behind the whole page. Every scene of the story and the working planner share it.
import { Stage } from "../../deck/src/stage.js";
import * as F from "../../deck/src/formations.js";
import { deskPiles } from "../../deck/src/slides.js";
import { inr } from "../../shared/format.js";

const make = (cls, text) => { const e = document.createElement("div"); e.className = cls; if (text != null) e.textContent = text; return e; };
export class World {
  constructor(host, layer, calm) {
    this.calm = calm; this.layer = layer; this.tags = []; this.job = 0; this.covered = false; this.flat = false;
    try { this.stage = new Stage(host, { still: calm, widen: false }); } catch { this.flat = true; this.stage = { w: innerWidth, h: globalThis.innerHeight || 800, listeners: new Set(), vel: new Float32Array(3 * F.N), slot: [], setCamera() {}, go() {}, start() {}, project: () => [-999, -999], matchPiles: () => null }; }
    this.stage.listeners.add(() => this.tags.length && this.place());
  }
  /** Draw only while some of the table can be seen. */
  start() {
    const s = this.stage; if (!s.tick) return s.start(); s.last = performance.now() / 1000;
    const loop = (ms) => { requestAnimationFrame(loop); if (this.covered) { s.last = ms / 1000; return; } this.before?.(ms / 1000); s.tick(ms); }; requestAnimationFrame(loop);
  }
  field(name, at) { this.stage.setField?.(name, { ...at, instant: this.calm }); }
  /** Point the camera so that a piece of the table fills `box`, a part of the window given as fractions. */
  aim({ x = 0, y = 0, view = 18, tilt = 0, yaw = 0, loose = 1 }, box = [0, 0, 1, 1], dur = 1.4) {
    const [l, t, r, b] = box, shift = { x: (l + r) / 2 - 0.5, y: 0.5 - (t + b) / 2 };
    this.stage.setCamera({ x, y, view: view / (b - t), tilt, yaw, loose }, { dur: this.calm ? 0.001 : dur, shift });
  }
  /** Hand the camera to the scroll wheel: k runs from 0 to 1 between two views. */
  scrub(a, b, k) { const s = this.stage; if (!s.placeCamera) return; const m = {}; for (const q of ["x", "y", "view", "tilt", "yaw"]) m[q] = (a[q] || 0) + ((b[q] || 0) - (a[q] || 0)) * k; s.camA = s.camB = { z: 0, loose: 1, ...m }; const sh = { x: (a.sx || 0) + ((b.sx || 0) - (a.sx || 0)) * k, y: (a.sy || 0) + ((b.sy || 0) - (a.sy || 0)) * k }; s.shiftA = s.shiftB = sh; }
  go(f, o = {}) { this.sound?.(o.loud ?? 0.6); this.stage.go(f, { order: "near", dur: 1.15, stagger: 0.55, lift: 3, ...o, instant: this.calm || o.instant }); }
  /** Coins jump where something happened. */
  kick(id, up = 2.6) { const s = this.stage; if (this.calm || !s.target) return; for (let j = 0; j < F.N; j++) if (id == null || s.target.own?.[j] === id) s.vel[3 * s.slot[j] + 2] += up * (id == null ? 0.4 + Math.random() : 1); }
  splash(px, py) {
    const s = this.stage; if (this.calm || !s.now) return; let hit = 0;
    for (let i = 0; i < F.N; i++) { const [a, b] = s.project(s.now.p[3 * i], s.now.p[3 * i + 1], s.now.p[3 * i + 2]), d = Math.hypot(a - px, b - py), k = Math.max(0, 1 - d / 170); if (k) { hit++; s.vel[3 * i] += ((a - px) / (d || 1)) * k * 7; s.vel[3 * i + 1] -= ((b - py) / (d || 1)) * k * 7; s.vel[3 * i + 2] += k * 13; } }
    if (hit) this.sound?.(Math.min(1, hit / 90));
  }
  /** Labels that sit on things in the picture. list: [{at:[x,y,z], text, sub, id, press}] */
  label(list, wait = 1000) {
    const mine = ++this.job; this.tags.forEach((t) => t.el.remove()); this.tags = [];
    setTimeout(() => {
      if (mine !== this.job) return;
      this.tags = list.map((t) => { let e; if (t.press) { e = document.createElement("button"); e.className = `tag press ${t.cls || ""}`; e.append(t.text); e.onclick = t.press; if (t.name) e.setAttribute("aria-label", t.name); } else e = make("tag", t.text); if (t.sub) { const q = document.createElement("small"); q.textContent = t.sub; e.append(q); } this.layer.append(e); if (!this.calm) e.animate([{ opacity: 0 }, { opacity: 1 }], 320); return { ...t, el: e, w: e.offsetWidth, h: e.offsetHeight }; }); this.place();
    }, this.calm ? 0 : wait);
  }
  place() { for (const t of this.tags) { const [x, y] = this.stage.project(...t.at); t.el.style.transform = `translate(${Math.max(2, Math.min(this.stage.w - t.w - 2, x - t.w / 2)).toFixed(1)}px,${Math.max(2, t.under ? y + 6 : y - t.h).toFixed(1)}px)`; } }
  /** Money in piles, one for each creator. plan: [{id, posts, price}], left: rupees not used, coin: rupees in one coin. */
  piles(plan, { left = 0, coin = 1000, box = [0, 0, 1, 1], note = "not spent", dur = 0.95 } = {}) {
    const s = this.stage, W = (box[2] - box[0]) * s.w, H = (box[3] - box[1]) * s.h, a = W / H, tray = left / coin > 40, list = plan.map((x) => ({ ...x, price: (x.price * 1000) / coin })); let P, view;
    for (const [rows, h] of [[1, 7.4], [2, 11.6], [3, 15.6], [4, 19.8], [5, 24]]) { view = h; P = list.length ? deskPiles(list, { width: h * a * 0.86, gap: a < 1.2 ? 0.6 : 0.9, extra: tray ? 1 : 0, min: 2.7 }) : Object.assign([], { rows: 1, front: 0 }); if ((P.rows || 1) <= rows) break; }
    const front = P.front ?? 0, spot = tray ? { x: 0, y: front + 0.3, cols: Math.max(4, Math.min(Math.floor((view * a * 0.86) / 0.63), Math.ceil(left / coin / 20))) } : { x: (view * a) / 2 - 1.6, y: front - 1.1 }, f = F.piles(P, { rest: spot });
    this.aim({ y: 1.0 + ((P.rows || 1) - 1) * 0.35, view, tilt: 52 }, box, 1.0); this.go(f, { map: s.target ? s.matchPiles(f) : null, dur, stagger: 0.4, lift: 2.6 });
    const many = P.length > 12, tiny = W < 560, money = (n) => (tiny ? (n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : `₹${Math.round(n / 1e3)}k`) : inr(n)), L = P.map((q) => ({ id: q.id, at: [q.x, q.y + q.s * 0.24, Math.min(20, q.coins) * F.T + 0.3], text: many ? q.id.slice(3) : money(q.posts * q.price * (coin / 1000)), sub: many ? "" : tiny || P.length > 8 ? q.id : `${q.id} × ${q.posts}` }));
    if (tray) L.push({ at: [spot.x, spot.y + 0.3, 1.95], text: money(left), sub: note }); this.label(L);
  }
  light(id, on) { this.tags.forEach((t) => t.el.classList.toggle("hot", on && t.id === id)); if (on) this.kick(id, 2.4); }
}
/** Small metal sounds, made on the spot. Silent until the visitor asks for sound. */
export function purse() {
  let ctx = null, last = 0; const ring = (t, k) => { const f = 2100 + Math.random() * 2600; [1, 1.52, 2.31].forEach((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((0.028 * k) / (i + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + 0.16 / (i + 1)); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4); }); };
  return { on: false, toggle() { this.on = !this.on; if (this.on) { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); this.play(1); } return this.on; }, play(k = 0.5) { if (!this.on || !ctx || ctx.currentTime - last < 0.09) return; last = ctx.currentTime; const n = 3 + Math.round(11 * k); for (let i = 0; i < n; i++) ring(ctx.currentTime + i * 0.045 * (0.6 + Math.random()) + Math.random() * 0.05, 0.5 + 0.5 * k); } };
}
