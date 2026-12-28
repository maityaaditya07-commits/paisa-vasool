// One table and 1,000 coins, fixed behind every page. The coins are never swapped: they fly from one page to the next.
import { Stage } from "../../deck/src/stage.js";
import { FlatStage } from "./flat.js";
import { DOTS, Tone } from "./tone.js";
import { GROUNDS } from "../../shared/palette.js";
import * as F from "../../deck/src/formations.js";
import { deskPiles } from "../../deck/src/slides.js";
import { inr } from "../../shared/format.js";

/** One flat colour for each page, after the Indian notes: 2,000, 50, 100, 5, 200 and 500 rupees. */
export const GROUND = Object.fromEntries(Object.entries(GROUNDS).map(([k, g]) => [k, g.bg]));
const make = (cls, text) => { const e = document.createElement("div"); e.className = cls; if (text != null) e.textContent = text; return e; };
export class World {
  constructor(host, layer, calm) {
    this.calm = calm; this.layer = layer; this.tags = []; this.job = 0; this.covered = false; this.flat = false;
    const o = { still: calm, widen: false }, none = { w: innerWidth, h: globalThis.innerHeight || 800, listeners: new Set(), vel: new Float32Array(3 * F.N), slot: [], setCamera() {}, go() {}, start() {}, project: () => [-999, -999], matchPiles: () => null };
    const flat = () => { try { host.replaceChildren?.(); return new FlatStage(host, o); } catch { this.flat = true; return none; } };
    try { if (/[?&]2d\b/.test(globalThis.location?.search || "")) throw 0; this.stage = new Stage(host, o); } catch { this.stage = flat(); }          // no 3D here: the same coins in 2D. Add ?2d to the address to see it
    this.tone = new Tone(calm); this.stage.setField?.("pink", { instant: true }); this.stage.setTone?.(this.tone, DOTS);
    globalThis.addEventListener?.("pointermove", (e) => e.pointerType !== "touch" && this.tone.touch(e.clientX, e.clientY), { passive: true }); let sy = 0; globalThis.addEventListener?.("scroll", () => { this.tone.push = Math.min(3.5, this.tone.push + Math.abs(scrollY - sy) / 260); sy = scrollY; }, { passive: true });
    // a computer short of memory can take the 3D away later: carry on from the same place
    this.swap = () => {
      const a = this.stage; if (!a.renderer) return; const b = flat(); try { a.renderer.dispose(); } catch { /* already gone */ } if (!b.tick) { this.stage = b; return; }
      b.cam = b.camA = b.camB = { ...a.cam }; b.shift = b.shiftA = b.shiftB = { ...a.shift }; b.setField(a.fieldName, { instant: true }); b.setTone(this.tone, DOTS); b.last = performance.now() / 1000; this.stage = b; b.listeners.add(() => this.tags.length && this.place()); if (a.target) { b.go(a.target, { instant: true, map: b.slot }); }
    };
    const three = this.stage.renderer; if (three) { three.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.swap(); }); if (three.debug) three.debug.onShaderError = () => setTimeout(() => this.swap(), 0); }
    this.stage.listeners.add(() => this.tags.length && this.place());
  }
  /** Draw only while some of the table can be seen. */
  start() {
    if (!this.stage.tick) return this.stage.start(); this.stage.last = performance.now() / 1000;
    const loop = (ms) => { requestAnimationFrame(loop); const s = this.stage; if (!s.tick) return; if (this.covered) { s.last = ms / 1000; return; } this.before?.(ms / 1000); this.tone.update(ms / 1000, s.w, s.h); try { s.tick(ms); } catch (e) { if (!s.renderer) throw e; this.swap(); return; } if (s.renderer && drawn > 150 && drawn < 600 && document.visibilityState === "visible" && (s.fps || 60) < 22 && s.dpr <= 1) { this.swap(); return; } if (s.renderer) drawn++; if (s.renderer && drawn % 90 === 0 && drawn <= 270 && this.blank(s.renderer.domElement)) this.swap(); }; let drawn = 0; requestAnimationFrame(loop);
  }
  /** Some browsers say 3D works and then draw nothing. A picture of one colour, with 1,000 coins on the table, gives that away. */
  blank(canvas) {
    try { const c = document.createElement("canvas"), g = c.getContext("2d", { willReadFrequently: true }); c.width = 64; c.height = 36; g.drawImage(canvas, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; let odd = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 40) odd++; return odd < 6; } catch { return false; }
  }
  field(name, at) { this.stage.setField?.(name, { ...at, instant: this.calm }); }
  /** Point the camera so that a piece of the table fills `box`, a part of the window given as fractions. */
  aim({ x = 0, y = 0, view = 18, tilt = 0, yaw = 0, loose = 1 }, box = [0, 0, 1, 1], dur = 1.4) {
    const [l, t, r, b] = box, shift = { x: (l + r) / 2 - 0.5, y: 0.5 - (t + b) / 2 };
    this.stage.setCamera({ x, y, view: view / (b - t), tilt, yaw, loose }, { dur: this.calm ? 0.001 : dur, shift });
  }
/** A view that fills `box` with something w wide and h tall. */
  pose({ size: [w, h], x = 0, y = 0, tilt = 0, yaw = 0 }, box) { const [l, t, r, b] = box, a = ((r - l) * this.stage.w) / ((b - t) * this.stage.h), v = Math.max(h, w / a) / (b - t); return { x, y, view: v, tilt, yaw, sx: (l + r) / 2 - 0.5, sy: 0.5 - (t + b) / 2 }; }
  /** Follow the scroll: glide towards a point k of the way between two views. */
  chase(a, b, k) {
    const s = this.stage; if (!s.placeCamera) return; const now = performance.now(), dt = Math.min(0.1, (now - (this.at || now)) / 1000), e = this.calm ? 1 : 1 - Math.exp(-dt * 7); this.at = now; const m = { z: 0, loose: 1 }, sh = {};
    for (const q of ["x", "y", "view", "tilt", "yaw"]) { const to = a[q] + (b[q] - a[q]) * k; m[q] = s.cam[q] + (to - s.cam[q]) * e; }
    for (const [q, z] of [["x", "sx"], ["y", "sy"]]) { const to = a[z] + (b[z] - a[z]) * k; sh[q] = s.shift[q] + (to - s.shift[q]) * e; }
    s.camA = s.camB = m; s.shiftA = s.shiftB = sh;
  }
  /** Tie the coins to the scroll: k from 0 to 1 carries them from shape i to shape i + 1, forwards or back. */
  tie(way, i, k) {
    const s = this.stage; if (!s.place) return;
    if (way.stage !== s) { way.stage = s; way.on = -1; way.slots = [Array.from(s.slot)]; }
    for (let j = way.slots.length; j <= i + 1; j++) { const at = new Float32Array(3 * F.N), a = way.shapes[j - 1], q = way.slots[j - 1]; for (let m = 0; m < F.N; m++) at.set(a.p.subarray(3 * m, 3 * m + 3), 3 * q[m]); way.slots[j] = s.match.call({ now: { p: at } }, way.shapes[j]); }
    if (way.on !== i) { way.on = i; s.place(way.shapes[i], way.slots[i]); s.busyUntil = 0; s.go(way.shapes[i + 1], { order: "random", dur: 1.1, stagger: 0.8, lift: 4.5, ...way.go?.[i + 1], map: way.slots[i + 1] }); way.t = s.clock; way.span = s.busyUntil - s.clock; }
    s.hold = way.t + k * way.span;
  }
  free() { this.stage.hold = null; }
  go(f, o = {}) { this.free(); this.sound?.(o.loud ?? 0.6); this.stage.go(f, { order: "near", dur: 1.15, stagger: 0.55, lift: 3, ...o, instant: this.calm || o.instant }); }
  /** Coins jump where something happened. */
  kick(id, up = 2.6) { const s = this.stage; if (this.calm || !s.target) return; for (let j = 0; j < F.N; j++) if (id == null || s.target.own?.[j] === id) s.vel[3 * s.slot[j] + 2] += up * (id == null ? 0.4 + Math.random() : 1); }
  splash(px, py) {
    this.tone.wave(px, py);
    const s = this.stage; if (this.calm || !s.now) return; let hit = 0;
    for (let i = 0; i < F.N; i++) { const [a, b] = s.project(s.now.p[3 * i], s.now.p[3 * i + 1], s.now.p[3 * i + 2]), d = Math.hypot(a - px, b - py), k = Math.max(0, 1 - d / 170); if (k) { hit++; s.vel[3 * i] += ((a - px) / (d || 1)) * k * 7; s.vel[3 * i + 1] -= ((b - py) / (d || 1)) * k * 7; s.vel[3 * i + 2] += k * 13; } }
    if (hit) this.sound?.(Math.min(1, hit / 90));
  }
  /** Labels that sit on things in the picture. list: [{at:[x,y,z], text, sub, id, press}] */
  label(list, wait = 1000) {
    const mine = ++this.job, kept = this.layer.contains?.(document.activeElement) ? document.activeElement.firstChild?.textContent : null; this.tags.forEach((t) => t.el.remove()); this.tags = [];
    setTimeout(() => {
      if (mine !== this.job) return;
      this.tags = list.map((t) => { let e; if (t.press) { e = document.createElement("button"); e.className = `tag press ${t.cls || ""}`; e.append(t.text); e.onclick = t.press; if (t.name) e.setAttribute("aria-label", t.name); } else e = make("tag", t.text); if (t.sub) { const q = document.createElement("small"); q.textContent = t.sub; e.append(q); } this.layer.append(e); if (!this.calm) e.animate([{ opacity: 0 }, { opacity: 1 }], 320); return { ...t, el: e, w: e.offsetWidth, h: e.offsetHeight }; }); this.place(); if (kept) this.tags.find((t) => t.press && t.text === kept)?.el.focus({ preventScroll: true });
    }, this.calm ? 0 : wait);
  }
  place() { for (const t of this.tags) { const [x, y] = this.stage.project(...t.at); t.el.style.transform = `translate(${Math.max(2, Math.min(this.stage.w - t.w - 2, x - t.w / 2)).toFixed(1)}px,${Math.max(2, t.under ? y + 6 : y - t.h).toFixed(1)}px)`; } }
  /** Money in piles, one for each creator. plan: [{id, posts, price}], left: rupees not used, coin: rupees in one coin. */
  piles(plan, { left = 0, coin = 1000, box = [0, 0, 1, 1], note = "not spent", dur = 0.95 } = {}) {
    const s = this.stage, W = (box[2] - box[0]) * s.w, H = (box[3] - box[1]) * s.h, a = W / H, tray = left / coin > 40, list = plan.map((x) => ({ ...x, price: (x.price * 1000) / coin })); let P, view;
    for (const [rows, h] of [[1, 7.4], [2, 12.8], [3, 18.4], [4, 24], [5, 29]]) { view = h; P = list.length ? deskPiles(list, { width: h * a * 0.86, gap: a < 1.2 ? 0.6 : 0.9, extra: tray ? 1 : 0, min: 2.7, far: 7 }) : Object.assign([], { rows: 1, front: 0 }); const back = Math.min(...P.map((q) => q.y)), lone = (P.rows || 1) > 1 + (tray ? 1 : 0) && P.filter((q) => q.y === back).length === 1; if ((P.rows || 1) <= rows && !lone) break; }
    const front = P.front ?? 0, spot = tray ? { x: 0, y: front + 0.3, cols: Math.max(4, Math.min(Math.floor((view * a * 0.86) / 0.63), Math.ceil(left / coin / 20))) } : { x: (view * a) / 2 - 1.6, y: front - 1.1 }, f = F.piles(P, { rest: spot });
    this.aim({ y: 1.0 + ((P.rows || 1) - 1) * 0.35, view, tilt: 52 }, box, 1.0); this.go(f, { map: s.target ? s.matchPiles(f) : null, dur, stagger: 0.4, lift: 2.6 });
    const near = Math.min(999, ...P.flatMap((q) => P.filter((o) => o !== q && Math.abs(o.y - q.y) < 0.1).map((o) => (Math.abs(o.x - q.x) * H) / view))), many = P.length > 12, tiny = W < 560 || near < 98,     // full labels only where neighbours leave room
      money = (n) => (tiny ? (n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)}L` : `₹${Math.round(n / 1e3)}k`) : inr(n)), deep = (P.rows || 1) > 1, L = P.map((q) => ({ id: q.id, under: deep, at: deep ? [q.x, q.y - q.s * 0.26, 0] : [q.x, q.y + q.s * 0.24, Math.min(20, q.coins) * F.T + 0.3], text: many ? q.id.slice(3) : money(q.posts * q.price * (coin / 1000)), sub: many ? "" : tiny || P.length > 8 ? q.id : `${q.id} × ${q.posts}` }));
    if (left > 0) L.push(tray ? { at: [spot.x, spot.y - 0.63 * Math.ceil(Math.ceil(left / coin / 20) / spot.cols) + 0.1, 0], under: true, text: money(left), sub: note }   : { at: [spot.x, spot.y - 0.35, 0], under: true, text: deep ? "" : money(left), sub: deep ? "" : "not spent" }); this.layer.classList?.toggle("tight", near < 64); this.label(L);
  }
  light(id, on) { this.tags.forEach((t) => t.el.classList.toggle("hot", on && t.id === id)); if (on) this.kick(id, 2.4); }
}
/** Small metal sounds, made on the spot. Silent until the visitor asks for sound. */
export function purse() {
  let ctx = null, last = 0; const ring = (t, k) => { const f = 2100 + Math.random() * 2600; [1, 1.52, 2.31].forEach((m, i) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f * m; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime((0.028 * k) / (i + 1), t + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1 + 0.16 / (i + 1)); o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + 0.4); }); };
  return { on: false, toggle() { this.on = !this.on; if (this.on) { ctx ||= new (window.AudioContext || window.webkitAudioContext)(); ctx.resume(); this.play(1); } return this.on; }, play(k = 0.5) { if (!this.on || !ctx || ctx.currentTime - last < 0.09) return; last = ctx.currentTime; const n = 3 + Math.round(11 * k); for (let i = 0; i < n; i++) ring(ctx.currentTime + i * 0.045 * (0.6 + Math.random()) + Math.random() * 0.05, 0.5 + 0.5 * k); } };
}
