// The 2-minute demo: one brief, followed from plain words to an approved plan.
//
//   node tools/video.mjs                    renders submission/Paisa-vasool-demo.mp4 (about three minutes)
//   node tools/video.mjs still 42.5 a.png   one moment
//   node tools/video.mjs sheet a.jpg        24 moments on one sheet
//
// The screen is redrawn here rather than recorded, but nothing on it is made up: plans, figures and coin
// positions come from the prototype's own engine, and the conversation is a real one in which Claude
// answered through the prototype's own prompts and tools (results/demo/conversation.json).
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { createCanvas, drawCoins, ROOT } from "./coins2d.mjs";
import { SLIDES, setFont, SHADE, wrap } from "./draw.mjs";
import { GROUNDS, INK, WHITE } from "../shared/palette.js";
import { projector, lerpCam } from "../deck/src/camera.js";
import * as F from "../deck/src/formations.js";
import { deskPiles, LOOSE } from "../deck/src/slides.js";
import { inr, lakh, pct, views } from "../shared/format.js";
globalThis.window ||= {};
const { Engine, SAMPLES } = await import("../app/src/engine.js"), { changes: whatChanged } = await import("../app/src/talk.js");

export const W = 1920, H = 1080, FPS = 30, LENGTH = 120, BAR = 120, VIEW = H - BAR;
const SIDE = 417, MAIN = 1023, DESK = 330, UP = 414 - DESK, N = F.N;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), lerp = (a, b, t) => a + (b - a) * t;
const ease = (x) => { x = clamp(x); return x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2; }, out = (x) => 1 - (1 - clamp(x)) ** 3;
const STONE = GROUNDS.stone, C = { ink: INK, soft: STONE.mute, stone: STONE.bg, rule: "#D3D4CE", blue: STONE.ours, gold: "#F0B93A", pink: "#C4006A" };
const NUMBER = JSON.parse(fs.readFileSync(path.join(ROOT, "app/src/number.json")));

// ---------------------------------------------------------------- the story, replayed on the real engine
const E = new Engine(JSON.parse(fs.readFileSync(path.join(ROOT, "app/src/data.json"))));
const talk = JSON.parse(fs.readFileSync(path.join(ROOT, "results/demo/conversation.json"))).log;
const plans = [];
{
  let s = E.start(SAMPLES[0].read), p = E.plan(s);
  const keep = (x) => { if (E.summary(s, p).expected_views !== x.plan.expected_views || E.summary(s, p).spend !== x.plan.spend) throw new Error("The recorded conversation does not match the engine. Record it again."); };
  keep(talk[0]); plans.push({ s, p });
  for (const x of talk.slice(1)) { const was = { s, p }; for (const c of x.calls) if (c.tool === "change_plan" && c.result.legal) ({ s, p } = E.apply(s, c.input)); keep(x); x.change = whatChanged(E, was, { s, p }); x.at = plans.length - (plans.at(-1).p === p ? 1 : 0); if (plans.at(-1).p !== p) plans.push({ s, p }); }
}
const [ask1, ask2, ask3, ask4, ask5, ask6] = talk.slice(1);
const day = "1 September 2019", read = { ...SAMPLES[0].read, ...Object.fromEntries(["product", "goal", "audience"].map((k) => [k, talk[0].read[k]])) };

// what the approved plan went on to earn, as the prototype reports it
const real = (() => { const { p } = plans.at(-1), o = E.outcome(p), low = o.rows.filter((r) => r.earned < r.low).length, high = o.rows.filter((r) => r.earned > r.high).length; return { ...o, low, high, inside: o.rows.length - low - high, expected: p.t.expected }; })();
// when things happen, in seconds
const T = { form: 0.35, open: 5.2, type: 7.4, typed: 13.6, make: 14.7, read: 15.9, plan: 20.8, ledger: 29.8, row: 34.8, talk: 39.8, notes: 82.2, sign: 93.2, hold: 96.6, held: 98.1, show: 101.0, close: 107.4 };
const Q = [[ask1, 40.8, 43.3], [ask2, 49.0, 52.2], [ask3, 57.8, 60.3], [ask4, 67.0, 68.6], [ask5, 74.4, 76.5], [ask6, 83.0, 86.2]].map(([x, from, reply]) => ({ text: x.manager, answer: x.answer, by: x.by, change: x.change, plan: x.at, from, send: reply - 0.9, reply }));
const SAY = [
  [7.0, 14.4, "A brand manager describes the campaign in plain words"],
  [14.7, 20.5, "Claude reads the brief. For our test brief, the locked settings are kept"],
  [20.8, 25.4, `Three trained agents check ${plans[0].p.eligible} creators, and the planner splits the money`],
  [25.6, 29.6, "Each coin is ₹1,000. The whole budget is on the table"],
  [29.9, 34.6, "Every creator comes with a low, an expected and a high result"],
  [34.8, 39.6, "And with reasons, taken from the agents’ own figures"],
  [40.0, 48.6, "The manager asks about a pick that looks odd"],
  [48.8, 57.3, "A history channel for a gaming headset? One sentence changes the rule"],
  [57.5, 66.5, "The biggest bet crushes things under a car. What if we drop it?"],
  [66.7, 73.9, "The safer choice costs most of the views. That is a person’s call"],
  [74.1, 82.0, "Cut the budget, and the plan is solved again in about 0.02 seconds"],
  [82.3, 92.9, "It names who nearly made it, and what would change its mind"],
  [93.3, 97.9, "Nothing is fixed until a person holds a thumb to it"],
  [98.1, 101.1, "Approved. The system itself never pays anyone"],
  [101.3, 107.2, `Then it checks itself: ${real.inside} of ${real.rows.length} landed in range, but the total came in low`],
];

// ---------------------------------------------------------------- coins: one set of 1,000, from first frame to last
function deskFor({ s, p }, deskAspect = MAIN / DESK) {                       // the same arrangement the prototype makes
  const purse = 1e6, left = purse - p.t.spend, tray = left / 1000 > 40, plan = p.chosen.map((x) => ({ id: x.id, posts: x.posts, price: E.C[x.i].p }));
  let P, view;
  for (const [rows, h] of [[1, 7.4], [2, 11.6], [3, 15.6], [4, 19.8]]) { view = h; P = deskPiles(plan, { width: h * deskAspect * 0.86, gap: 0.9, extra: tray ? 1 : 0, min: 2.7 }); if (P.rows <= rows) break; }
  const spot = tray ? { x: 0, y: P.front + 0.3, cols: Math.min(Math.floor((view * deskAspect * 0.86) / 0.63), Math.ceil(left / 1000 / 20)) } : { x: (view * deskAspect) / 2 - 1.6, y: P.front - 1.1 };
  const tags = P.map((q) => ({ at: [q.x, q.y + q.s * 0.24, Math.min(20, q.coins) * F.T + 0.3], a: inr(q.posts * q.price), b: `${q.id} × ${q.posts}` }));
  if (tray) tags.push({ at: [spot.x, spot.y + 0.3, 1.95], a: inr(left), b: s.limits.budget < purse ? "outside this budget" : "not spent" });
  return { form: F.piles(P, { rest: spot }), cam: { x: 0, y: 1.0 + (P.rows - 1) * 0.35, view, tilt: 52 }, tags };
}
const hilbert = (x, y) => { let X = Math.floor(clamp((x + 24) / 48) * 1023), Y = Math.floor(clamp((y + 16) / 32) * 1023), d = 0; for (let s = 512; s > 0; s >>= 1) { const rx = X & s ? 1 : 0, ry = Y & s ? 1 : 0; d += s * s * ((3 * rx) ^ ry); if (!ry) { if (rx) { X = 1023 - X; Y = 1023 - Y; } [X, Y] = [Y, X]; } } return d; };
class Flight {
  constructor(a, b, t0, { order = "near", dur = 1.25, stagger = 0.75, lift = 2.6, own = false, seed = 1 } = {}) {
    Object.assign(this, { a, b, t0 });
    const q = F.rng(seed), from = new Uint16Array(N);         // coin i of the new form was coin from[i] of the old one
    if (own && a.own && b.own) {                               // money that stays with a creator does not move
      const have = new Map(), open = [];
      for (let j = 0; j < N; j++) (have.get(a.own[j]) || have.set(a.own[j], []).get(a.own[j])).push(j);
      for (let i = 0; i < N; i++) { const h = have.get(b.own[i]); if (h?.length) from[i] = h.shift(); else open.push(i); }
      const free = [...have.values()].flat(); open.forEach((i, k) => (from[i] = free[k]));
    } else { const rank = (f) => [...Array(N).keys()].map((i) => [hilbert(f.p[3 * i], f.p[3 * i + 1]) + f.p[3 * i + 2] * 0.01, i]).sort((x, y) => x[0] - y[0]).map((x) => x[1]), A = rank(a), B = rank(b); B.forEach((i, k) => (from[i] = A[k])); }
    this.from = from; this.go = new Float32Array(N); this.dur = new Float32Array(N); this.up = new Float32Array(N); this.ax = new Float32Array(2 * N); this.turns = new Uint8Array(N);
    let cx = 0, cy = 0; for (let i = 0; i < N; i++) { cx += a.p[3 * i] / N; cy += a.p[3 * i + 1] / N; }
    this.end = t0;
    for (let i = 0; i < N; i++) {
      const j = from[i], x0 = a.p[3 * j], y0 = a.p[3 * j + 1], x1 = b.p[3 * i], y1 = b.p[3 * i + 1], d = Math.hypot(x1 - x0, y1 - y0), stay = d < 0.04 && Math.abs(a.p[3 * j + 2] - b.p[3 * i + 2]) < 0.04 && a.c[j] === b.c[i];
      const w = order === "out" ? Math.hypot(x1, y1) / 16 : order === "in" ? 1 - Math.hypot(x0 - cx, y0 - cy) / 18 : order === "near" ? d / 26 : q();
      this.go[i] = t0 + clamp(w) * stagger + q() * 0.16 + b.p[3 * i + 2] * 0.12; this.dur[i] = stay ? 0 : dur * (0.8 + 0.35 * clamp(d / 18)) * (0.92 + q() * 0.16);
      this.up[i] = lift * (0.35 + 0.8 * clamp(d / 14)) * (0.75 + q() * 0.5); this.turns[i] = Math.max(1, Math.round(0.6 + d / 11)); const u = d || 1; this.ax[2 * i] = -(y1 - y0) / u; this.ax[2 * i + 1] = (x1 - x0) / u;
      if (!stay) this.end = Math.max(this.end, this.go[i] + this.dur[i]);
    }
    this.f = { p: new Float32Array(3 * N), r: new Float32Array(3 * N), s: new Float32Array(N), c: new Uint8Array(N) };
  }
  at(t) {
    if (t >= this.end) return this.b;
    const { a, b, f, from } = this;
    for (let i = 0; i < N; i++) {
      const j = from[i], k = this.dur[i] ? clamp((t - this.go[i]) / this.dur[i]) : t >= this.t0 ? 1 : 0, e = ease(k), spin = 2 * Math.PI * this.turns[i] * e;
      for (let d = 0; d < 3; d++) f.p[3 * i + d] = lerp(a.p[3 * j + d], b.p[3 * i + d], e);
      f.p[3 * i + 2] += 4 * this.up[i] * k * (1 - k);
      f.r[3 * i] = lerp(a.r[3 * j], b.r[3 * i], e) + (k > 0 && k < 1 ? spin * this.ax[2 * i] : 0); f.r[3 * i + 1] = lerp(a.r[3 * j + 1], b.r[3 * i + 1], e) + (k > 0 && k < 1 ? spin * this.ax[2 * i + 1] : 0);
      f.s[i] = lerp(a.s[j], b.s[i], e); f.c[i] = k < 0.5 ? a.c[j] : b.c[i];
    }
    return f;
  }
  /** Moments at which coins land, for the sound. */
  lands() { return [...this.dur].map((d, i) => (d ? this.go[i] + d : 0)).filter(Boolean); }
}
const first = { form: F.fromPoints(NUMBER.wide, { y: 3.5, h: 5.95, scale: 0.63, jitter: 0.3 }) }, last = SLIDES.find((s) => s.id === "close"), D = plans.map((x) => deskFor(x));
const loose = F.scatter({ w: 17.5, h: 5.2, seed: 8, scale: 0.92 }), waiting = { x: 0, y: 0.35, view: 7.4, tilt: 40 };
const BOX = [0.48, 0.1, 0.97, 0.98], signing = deskFor(plans.at(-1), (0.93 * (BOX[2] - BOX[0]) * W) / ((BOX[3] - BOX[1]) * VIEW));   // the same corner of the window as on the page
{ const v = signing.cam.view / (BOX[3] - BOX[1]), wide = (v * W) / VIEW; signing.cam = { ...signing.cam, x: -((BOX[0] + BOX[2]) / 2 - 0.5) * wide, y: signing.cam.y + ((BOX[1] + BOX[3]) / 2 - 0.5) * v, view: v }; }
const changes = Q.filter((x, i) => x.plan !== (Q[i - 1]?.plan ?? 0));
const flights = [
  new Flight(F.scatter({}), first.form, T.form, { order: "out", dur: 1.6, stagger: 0.9, lift: 5 }), new Flight(first.form, loose, T.open, { order: "random", dur: 1.4, stagger: 0.5, lift: 3 }),
  new Flight(loose, D[0].form, T.plan, { order: "near", dur: 1.35, stagger: 1.3, lift: 2.4 }),
  ...changes.map((x) => new Flight(D[x.plan - 1].form, D[x.plan].form, x.reply - 0.1, { own: true, stagger: 0.5, lift: 2.2 })),
  new Flight(D.at(-1).form, signing.form, T.sign, { own: true, dur: 1.1, stagger: 0.4, lift: 2 }), new Flight(signing.form, last.form, T.hold + 0.05, { order: "random", dur: 1.05, stagger: 0.28, lift: 3.4 }),
];
/** The ground under the coins, and the moment and place each new colour floods in from. */
const grounds = [[-9, "pink", 0, 0], [T.open, "stone", 1400, 820], [T.sign, "pink", 1650, 300]], groundAt = (t) => grounds.findLast((q) => t >= q[0]);
/** Which arrangement the desk's camera and labels belong to. */
const cams = [[-9, LOOSE], [T.open, waiting], [T.plan, D[0].cam], ...changes.map((x) => [x.reply - 0.1, D[x.plan].cam]), [T.sign, signing.cam], [T.hold + 0.05, LOOSE]];
const camAt = (t) => { let i = cams.findLastIndex((c) => t >= c[0]); return i < 1 ? cams[0][1] : lerpCam(cams[i - 1][1], cams[i][1], ease((t - cams[i][0]) / 1.3)); };
const spot = [[Q[0].from, Q[1].reply, "ST-0084"], [Q[1].reply + 1, Q[2].from, "GA-2318"], [Q[2].from, Q[3].reply, "ST-1499"], [Q[3].reply + 1, Q[4].from, "GA-1506"]];
const labels = [[T.plan + 2.3, D[0].tags], ...changes.map((x) => [x.reply + 1.25, D[x.plan].tags]), [T.sign + 1.6, signing.tags]];

// ---------------------------------------------------------------- the frame: two columns whose widths breathe
const frames = [                                             // [time, width of the brief column, its scroll, scroll of the plan column]
  [T.open, 556, 0, 0], [6.7, 1010, 152, 0], [T.make + 0.9, 1010, 430, 0], [T.plan - 0.5, 480, 0, 0], [T.ledger, 480, 0, 502], [T.talk, 688, 1, 0], [T.notes, 640, 1, 782],
];
function layout(t) {
  let i = frames.findLastIndex((f) => t >= f[0]); i = Math.max(0, i);
  const a = frames[Math.max(0, i - 1)], b = frames[i], k = ease((t - b[0]) / 1.15), split = lerp(a[1], b[1], k);
  const ss = split / SIDE, ms = (W - split) / MAIN, talkTop = 214 + 300 * boxOpen(t) + 262 * readOpen(t) + 48 * ease((t - T.make - 0.1) / 0.3), sy = (f) => (f[2] === 1 ? talkTop - 9 : f[2]);
  const show = ease((t - T.open) / 1.3) * (1 - ease((t - T.sign) / 1.1)), cap = ease((t - T.open) / 1.3) * (1 - ease((t - T.close) / 1.0));
  return { split, ss, ms, sy: lerp(sy(a), sy(b), k), my: lerp(a[3], b[3], k), show, cap, talkTop, vh: VIEW + BAR * (1 - cap) };
}
const boxOpen = (t) => 1 - ease((t - T.plan + 0.7) / 0.7);
const readOpen = (t) => ease((t - T.read + 0.2) / 0.5) * (1 - ease((t - T.plan + 0.7) / 0.7));

// ---------------------------------------------------------------- drawing helpers
const box = (g, x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
const put = (g, t, x, y, size, wt, col, { al = "left", st = "normal", ls = 0 } = {}) => { setFont(g, wt, size, st); g.fillStyle = col; g.textAlign = al; g.textBaseline = "alphabetic"; g.letterSpacing = `${ls * size}px`; g.fillText(t, x, y); g.letterSpacing = "0px"; };
const memo = new Map(), scratch = createCanvas(8, 8).getContext("2d");
const lines = (t, size, w, wt = 440) => { const k = `${size}|${w}|${wt}|${t}`; if (!memo.has(k)) memo.set(k, wrap(scratch, t, size, w, wt)); return memo.get(k); };
/** A paragraph. Returns its height. */
function para(g, t, x, y, size, w, col, { lh = 1.42, wt = 440 } = {}) { const L = lines(t, size, w, wt); g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = col; L.forEach((ln, i) => ln.forEach((r) => { setFont(g, r.wt, size); g.fillStyle = col; g.fillText(r.t, x + r.x, y + size * 1.02 + i * size * lh); })); return L.length * size * lh; }
const heads = new Map();
function headline(g, t, x, y, size, w, col) {
  const k = `${t}|${size}|${w}`, lh = 0.93;
  if (!heads.has(k)) { setFont(scratch, 800, size, "narrow"); scratch.letterSpacing = `${-0.02 * size}px`; const L = [""]; t.split(" ").forEach((q) => { const n = L.at(-1) ? `${L.at(-1)} ${q}` : q; if (scratch.measureText(n).width > w && L.at(-1)) L.push(q); else L[L.length - 1] = n; }); scratch.letterSpacing = "0px"; heads.set(k, L); }
  heads.get(k).forEach((ln, i) => put(g, ln, x, y + size * 0.8 + i * size * lh, size, 800, col, { st: "narrow", ls: -0.02 })); return heads.get(k).length * size * lh;
}
const width = (t, size, wt) => { setFont(scratch, wt, size); return scratch.measureText(t).width; };
const fade = (g, a, f) => { if (a <= 0.003) return; const was = g.globalAlpha; g.globalAlpha = was * clamp(a); f(); g.globalAlpha = was; };
const typed = (text, from, to, t) => [...text].slice(0, Math.floor([...text].length * clamp((t - from) / (to - from)))).join("");

// ---------------------------------------------------------------- the brief and the conversation
const greeting = (() => { const c = E.checks(plans[0].s, plans[0].p)[0]; return `Here is a plan for this campaign: ${read.product}. Before you approve it, look at this: ${c.text} Ask me why anyone is in or out, or tell me what to change.`; })();
const messages = [{ t: T.plan + 0.2, text: greeting }, ...Q.flatMap((x) => [{ t: x.send, me: 1, text: x.text }, { t: x.send + 0.12, until: x.reply, text: "Looking at the plan", wait: 1 }, { t: x.reply, text: x.answer.replace(/₹[\d,]*\d|\b\d[\d.,]*(?:\s?million|k\b|%)|\b[A-Z]{2}-\d{4}\b/g, "**$&**"), small: x.change || "Written by Claude. The plan has not changed." }])];
const nowPlan = (t) => { const i = changes.findLastIndex((x) => t >= x.reply); return i < 0 ? 0 : changes[i].plan; };
const bubble = (m, w) => { if (m.me) { const L = lines(m.text, 17, w * 0.94 - 26), wide = Math.max(...L.map((l) => l.at(-1).x + l.at(-1).w)); return { h: L.length * 24.1 + 16, wide }; } return { h: lines(m.text, 17, w * 0.96).length * 24.1 + (m.small ? lines(m.small, 13.5, w * 0.96).length * 18.4 + 3 : 0) }; };
function side(g, t, L) {
  const x = 36, w = SIDE - x - 24, open = boxOpen(t);
  g.fillStyle = WHITE; g.fillRect(0, L.sy - 4, SIDE, L.vh / L.ss + 8);
  put(g, "Paisa vasool", x, 46, 29, 800, C.ink, { st: "narrow", ls: -0.02 }); put(g, "Planner", x, 128, 56, 800, C.ink, { st: "narrow", ls: -0.02 });
  g.fillStyle = C.rule; g.fillRect(x, 148, w, 1); put(g, t < T.plan - 0.4 ? "Your brief" : read.product, x, 180, 17, 640, C.ink);
  fade(g, 1 - open, () => { put(g, "Change", x + w, 180, 17, 740, C.ink, { al: "right" }); g.fillRect(x + w - width("Change", 17, 740), 184, width("Change", 17, 740), 1.5); });
  if (open > 0.01) {
    g.save(); g.beginPath(); g.rect(0, 194, SIDE, (302 + 262 * readOpen(t) + 48) * open); g.clip();
    let px = x; SAMPLES.forEach((q, i) => { const ww = width(q.name, 15.5, 620) + 24, on = i === 0 && t > T.typed; box(g, px, 200, ww, 42, 8, on ? C.ink : C.stone); put(g, q.name, px + 12, 226, 15.5, 620, on ? WHITE : C.ink); px += ww + 6; });
    box(g, x, 252, w, 148, 8, C.stone);
    const words = typed(SAMPLES[0].text, T.type, T.typed, t), writing = t < T.make;
    if (words) para(g, words, x + 13, 262, 16.5, w - 26, C.ink, { lh: 1.4 }); else put(g, "Describe the campaign", x + 13, 279, 16.5, 440, C.soft);
    if (writing && t > T.type - 0.9 && Math.floor(t * 2.2) % 2 === 0) { const LL = lines(words || " ", 16.5, w - 26), n = LL.length - 1, e = LL[n]?.at(-1); g.fillStyle = C.ink; g.fillRect(x + 14 + (words && e ? e.x + e.w : 0), 265 + n * 23.1, 1.6, 18); }
    const press = clamp(1 - Math.abs(t - T.make) / 0.14); box(g, x, 412 + 2 * press, 142, 50, 8, C.ink); put(g, "Make a plan", x + 71, 443 + 2 * press, 17, 740, WHITE, { al: "center" });
    const o = readOpen(t), y0 = 478;
    if (t > T.read - 0.2) fade(g, (t - T.read + 0.2) / 0.3, () => { g.save(); g.translate(x + 5, y0 + 9); g.rotate((o * Math.PI) / 2); g.fillStyle = C.ink; g.beginPath(); g.moveTo(-3, -5); g.lineTo(5, 0); g.lineTo(-3, 5); g.fill(); g.restore(); put(g, "How we read it", x + 16, y0 + 15, 17, 640, C.ink); });
    if (o > 0.01) {
      g.save(); g.beginPath(); g.rect(0, y0 + 22, SIDE, 290 * o); g.clip(); let y = y0 + 30;
      const lim = plans[0].s.limits, items = [["Product", read.product], ["Goal", read.goal], ["Audience", `${read.audience}. Our data cannot check this`], ["Looking in", read.categories.join(", ")], ["Topics", `${read.topics.slice(0, 7).join(", ")} and ${read.topics.length - 7} more`], ["Avoid", read.avoid.join(", ")], ["Limits", `${inr(lim.budget)} in all, at least ${lim.minCreators} creators, at most ${lim.maxMega} with a million followers, up to ${lim.maxPosts} posts each, ${pct(lim.maxShare)} of the budget at most on one`]];
      items.forEach(([a, b], i) => { const k = out((t - T.read - 0.15 - i * 0.33) / 0.4), h = lines(b, 15, w - 92).length * 20; fade(g, k, () => { put(g, a, x, y + 15.4 + 6 * (1 - k), 15, 440, C.soft); para(g, b, x + 92, y + 6 * (1 - k), 15, w - 92, C.ink, { lh: 1.33 }); }); y += h + 4; });
      g.restore();
    }
    g.restore();
  }
  if (t > T.make + 0.1) { const y = L.talkTop - 52; fade(g, (t - T.make - 0.1) / 0.3, () => { if (t > T.plan - 0.1) para(g, "Read by Claude. This is the brief of our final test, so it keeps the settings locked for that test.", x, y, 14.5, w, C.soft, { lh: 1.32 }); else if (t < T.read) put(g, "Claude is reading your brief", x, 495, 15.5, 440, C.soft); }); }
  // the conversation fills what is left of the column
  const top = L.talkTop - 22, bottom = L.sy + L.vh / L.ss - 16; if (bottom - top < 240 || boxOpen(t) > 0.5) return;
  box(g, x, bottom - 48, w - 78, 48, 8, C.stone); const cur = Q.find((q) => t >= q.from - 0.3 && t < q.send), hit = Q.some((q) => t >= q.send - 0.08 && t < q.send + 0.12); box(g, x + w - 70, bottom - 48 + (hit ? 2 : 0), 70, 48, 8, C.ink); put(g, "Send", x + w - 35, bottom - 18 + (hit ? 2 : 0), 17, 740, WHITE, { al: "center" });
  const draft = cur ? typed(cur.text, cur.from, cur.send - 0.35, t) : "";
  g.save(); g.beginPath(); g.rect(x, bottom - 48, w - 78, 48); g.clip(); { const dw = draft ? width(draft, 16.5, 440) : 0, shift = Math.max(0, dw - (w - 110)); if (draft) put(g, draft, x + 13 - shift, bottom - 17, 16.5, 440, C.ink); else if (!cur) put(g, "Ask, or change the plan", x + 13, bottom - 17, 16.5, 440, C.soft); if (cur && Math.floor(t * 2.4) % 2 === 0) { g.fillStyle = C.ink; g.fillRect(x + 14 - shift + dw, bottom - 33, 1.6, 20); } } g.restore();
  const { s, p } = plans[nowPlan(t)], near = E.nearMemo ||= new Map(); if (!near.has(p)) near.set(p, E.rejected(s, p, 1)[0]?.id);
  let hx = x, hy = 0; const pills = t < T.plan ? [] : [s.limits.budget > 6e5 ? "Cut the budget to ₹6,00,000" : "Raise the budget to ₹10,00,000", `Why is ${p.chosen[0].id} here?`, `Why not ${near.get(p)}?`, "What would change this plan?"].map((q) => { const ww = width(q, 15.5, 620) + 26; if (hx + ww > x + w && hx > x) { hx = x; hy += 47; } const r = { q, x: hx, y: hy, w: ww }; hx += ww + 7; return r; });
  const ph = pills.length ? hy + 40 : 0, py = bottom - 56 - ph; pills.forEach((r) => { box(g, r.x, py + r.y, r.w, 40, 8, C.stone); put(g, r.q, r.x + 13, py + r.y + 25, 15.5, 620, C.ink); });
  const lt = top + 14, lh = py - 12 - lt, seen = messages.filter((m) => t >= m.t && !(m.until && t >= m.until)); if (lh < 40 || !seen.length) return;
  const H1 = seen.map((m) => bubble(m, w).h), total = H1.reduce((a, b) => a + b + 11, -11), late = seen.at(-1), k = out((t - late.t) / 0.4), was = total - H1.at(-1) - 11 + (late.small ? H1.at(-1) - lines(late.text, 17, w * 0.96).length * 24.1 + 14 : 0);
  let y = lt - lerp(Math.max(0, was - lh), Math.max(0, total - lh), k);
  g.save(); g.beginPath(); g.rect(0, lt - 2, SIDE, lh + 4); g.clip();
  seen.forEach((m, i) => { if (y + H1[i] > lt - 4 && y < lt + lh) fade(g, m === late ? k : 1, () => { if (m.me) { const b = bubble(m, w), bx = x + w - b.wide - 26; box(g, bx, y, b.wide + 26, H1[i], 10, C.ink); para(g, m.text, bx + 13, y + 8, 17, w * 0.94 - 26, WHITE); } else { const h = para(g, m.text, x, y, 17, w * 0.96, m.wait ? C.soft : C.ink); if (m.small) para(g, m.small, x, y + h + 1, 13.5, w * 0.96, C.soft, { lh: 1.36 }); } }); y += H1[i] + 11; });
  g.restore();
}

// ---------------------------------------------------------------- the plan
const LOG0 = 3, LOG1 = 7.6, along = (v) => clamp((Math.log10(Math.max(v, 1)) - LOG0) / (LOG1 - LOG0)), short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : `${Math.round(n / 1e3)}k`);
const facts = plans.map(({ s, p }) => ({ checks: E.checks(s, p).slice(0, 4).map((x) => x.text), missed: E.rejected(s, p).map((r) => `${r.id}, rank ${r.place} for value: ${E.missed(r)}`), tips: p.chosen.slice(0, 7).map((x) => E.tipping(s, p, x.id)).filter((x) => x?.drop != null).sort((a, b) => a.drop - b.drop).slice(0, 4).map((q) => E.tip(q)) }));
const opened = plans[0].p.chosen.findIndex((x) => x.id === "GA-1202");
const thumbs = F.thumbprint({ h: 108, scale: 1 });
function book(g, t, L) {
  const x = 34, w = MAIN - 68, i = nowPlan(t), since = i ? t - changes[i - 1].reply : t - T.plan - 0.9, was = i ? plans[i - 1] : null, { s, p } = plans[i], F1 = facts[i];
  const roll = out(since / 0.9), mixv = (f) => (was ? lerp(f(was.p), f(p), roll) : f(p) * (since < 0 ? 0 : roll)), v0 = L.my + UP - 10, v1 = L.my + UP + L.vh / L.ms + 10;
  g.save(); g.translate(0, -UP);                                // positions below are those of a taller table
  g.fillStyle = WHITE; g.fillRect(0, DESK + UP, MAIN, 2400);
  if (since < 0) { g.restore(); return; }
  const ex = roll < 1 ? views(mixv((q) => q.t.expected)) : views(p.t.expected);
  headline(g, `${p.t.creators} creators, ${p.t.posts} posts, ${inr(roll < 1 ? Math.round(mixv((q) => q.t.spend) / 1000) * 1000 : p.t.spend)}.`, x, 446, 58, w - 200, C.ink); headline(g, `Expect ${ex} views`, x, 446 + 58 * 0.93, 58, w - 200, C.ink);
  box(g, x + w - 188, 446, 188, 52, 8, C.ink); put(g, "Approve this plan", x + w - 94, 478, 17, 740, WHITE, { al: "center" });
  para(g, `${read.product}, planned on ${day}. If everyone lands at their low estimate it is ${views(p.t.low)}; at their high, ${views(p.t.high)}. ${p.eligible} creators fit this brief. These are predictions from past posts, not promises.`, x, 566, 17, 760, C.soft, { lh: 1.42 });
  // the ledger
  const c1 = x + 4, c2 = c1 + 138, c3 = c2 + 160, cw = 415, c4 = c3 + cw + 14; let y = 668;
  put(g, "Creator", c1, y, 14, 440, C.soft); put(g, "Money", c2, y, 14, 440, C.soft); [["1k", 1e3], ["10k", 1e4], ["100k", 1e5], ["1m", 1e6], ["10m", 1e7]].forEach(([q, v]) => put(g, q, c3 + along(v) * cw, y, 14, 440, C.soft, { al: "center" })); put(g, "Expected views", c4, y, 14, 440, C.soft); y += 10; g.fillStyle = C.ink; g.fillRect(x, y, w, 2.5);
  const open = i === 0 ? ease((t - T.row) / 0.55) * (1 - ease((t - T.talk + 0.3) / 0.5)) : 0, why = E.whyMemo ||= E.whyIn(plans[0].s, plans[0].p, "GA-1202"), extra = 132 * open;
  const row = (q, k, y, alpha, grow) => {
    const c = E.C[q.i]; if (y > v1 || y + 66 < v0) return;
    fade(g, alpha, () => {
      if (open > 0 && k === opened) { g.fillStyle = `rgba(233,234,230,${open})`; g.fillRect(x, y + 2, w, 64 + extra); }
      put(g, q.id, c1, y + 32, 18, 760, C.ink); put(g, `${short(c.f)} followers`, c1, y + 51, 14, 450, C.soft); put(g, inr(q.amount), c2, y + 32, 17, 700, C.ink); put(g, `${q.posts} ${q.posts === 1 ? "post" : "posts"} at ${inr(c.p)}`, c2, y + 51, 14, 450, C.soft);
      const a = along(q.low), b = along(q.high), m = along(q.expected); box(g, c3 + lerp(m, a, grow) * cw, y + 34, Math.max(4, (lerp(m, b, grow) - lerp(m, a, grow)) * cw), 6, 3, C.blue); g.fillStyle = WHITE; g.beginPath(); g.arc(c3 + m * cw, y + 37, 8.5, 0, 7); g.fill(); g.fillStyle = C.ink; g.beginPath(); g.arc(c3 + m * cw, y + 37, 5.6, 0, 7); g.fill();
      put(g, views(q.expected), c4, y + 32, 17, 700, C.ink); put(g, `low ${views(q.low)}, high ${views(q.high)}`, c4, y + 51, 14, 450, C.soft); g.save(); g.translate(c1 + w - 18, y + 37); g.rotate(k === opened ? (open * Math.PI) / 2 : 0); put(g, "›", 0, 5, 18, 440, C.soft, { al: "center" }); g.restore();
      if (k === opened && open > 0.02) { g.save(); g.beginPath(); g.rect(x, y + 64, w, extra); g.clip(); why.forEach((q2, n) => { g.fillStyle = C.ink; g.beginPath(); g.arc(c1 + 8, y + 78 + n * 27, 2.4, 0, 7); g.fill(); put(g, q2, c1 + 20, y + 84 + n * 27, 17, 440, C.ink); }); g.restore(); }
      g.fillStyle = C.rule; g.fillRect(x, y + 65 + (k === opened ? extra : 0), w, 1);
    });
  };
  const n = Math.max(p.chosen.length, was?.p.chosen.length || 0);
  for (let k = 0; k < n; k++) {
    const yy = y + 66 * k + (k > opened ? extra : 0), born = i ? since - 0.18 - k * 0.05 : Math.min(since, t - T.ledger + 6) - 0.25 - k * 0.06, grow = i ? out(born / 0.7) : out((t - (k < 3 ? T.plan + 2 : T.ledger + 0.55) - k * 0.16) / 0.7) || 0;
    if (was && since < 0.35 && was.p.chosen[k]) row(was.p.chosen[k], k, yy, 1 - since / 0.3, 1);
    if (p.chosen[k]) row(p.chosen[k], k, yy, born / 0.35, i ? grow : Math.max(grow, t < T.ledger - 1 ? 0 : 0));
  }
  y += 66 * p.chosen.length + extra + 12;
  put(g, "›", x + 6, y + 27, 22, 700, C.ink); put(g, "Adjust the limits", x + 24, y + 27, 19, 760, C.ink); g.fillStyle = C.rule; g.fillRect(x, y + 46, w, 1); const deep = ease((t - T.notes) / 0.6);
  g.save(); g.translate(x + 10, y + 68); g.rotate((deep * Math.PI) / 2); put(g, "›", -4, 7, 22, 700, C.ink); g.restore(); put(g, "Look closer", x + 24, y + 75, 19, 760, C.ink); y += 96;
  fade(g, deep, () => {
  // what to look at, who nearly made it, what would change it
  const nw = (w - 52) / 3; [["Look before you approve", F1.checks], ["Strongest we left out", F1.missed], ["What would change this plan", [...F1.tips, "A new doubt from the Auditor, or fresh results, would also change it."]]].forEach(([h, list], k) => { const nx = x + k * (nw + 26); put(g, h, nx, y + 16, 17.5, 780, C.ink); let ny = y + 32; list.forEach((q) => { const hh = para(g, q, nx, ny + 5, 16, nw, C.ink, { lh: 1.35 }); ny += hh + 12; if (k < 2) { g.fillStyle = C.rule; g.fillRect(nx, ny - 1, nw, 1); ny += 3; } }); }); });
  g.restore(); L.rowY = 678 - UP + 66 * opened + 30;
}

// ---------------------------------------------------------------- the last scene: words on the left, the money on the right
const SX = 84, SW = 800, THUMB = { x: SX + 74, y: 640, s: 1.5 };
function sign(g, t) {
  const a = Math.min((t - T.sign - 1.0) / 0.5, (T.close + 0.1 - t) / 0.4); if (a <= 0) return;
  const { p } = plans.at(-1), cream = WHITE, yes = t >= T.held, k = clamp((t - T.hold) / (T.held - T.hold - 0.2)), seen = t >= T.show, up = 26 * (1 - out((t - T.sign - 1.0) / 0.7));
  fade(g, a, () => {
    put(g, "Paisa vasool", SX, 74, 44, 800, cream, { st: "narrow", ls: -0.02 });
    g.save(); g.translate(0, up); const top = yes ? 190 : 236;
    const h = headline(g, yes ? "Approved" : "Only you can approve this", SX, top, 128, SW, cream), py = top + h + 14;
    const ph = para(g, yes ? `You approved ${inr(p.t.spend)} across ${p.t.creators} creators. Nothing has been paid: hand this plan to your team to act on.` : `**${p.t.creators} creators, ${p.t.posts} posts, ${inr(p.t.spend)}. Expect ${views(p.t.expected)} views.** Nothing is paid from this page. Approving fixes the plan so your team can act on it.`, SX, py, 25, SW - 30, cream, { lh: 1.42 });
    if (!yes) { const pop = 1 - 0.05 * clamp((t - T.hold) / 0.1); g.save(); g.translate(THUMB.x, THUMB.y + 70); g.scale(THUMB.s * pop, THUMB.s * pop); for (let j = 0; j < N; j++) { const x = thumbs.p[3 * j], y = -thumbs.p[3 * j + 1]; g.fillStyle = y > 62 - 124 * k ? "#FFD24A" : "#FFFFFF"; g.beginPath(); g.arc(x, y, 1.35, 0, 7); g.fill(); } g.restore(); headline(g, "Hold to approve", THUMB.x + 118, THUMB.y + 40, 62, 260, cream); }
    else fade(g, (t - T.held) / 0.3, () => {
      const y = py + ph + 26, down = 2 * clamp(1 - Math.abs(t - T.show) / 0.14); box(g, SX, y, 262, 58, 8, WHITE); put(g, "Copy the approved plan", SX + 131, y + 37, 21, 740, C.ink, { al: "center" });
      g.lineWidth = 2; g.strokeStyle = cream; g.beginPath(); g.roundRect(SX + 277, y + 1 + down, 262, 56, 8); g.stroke(); put(g, seen ? "Hide what happened" : "See what happened next", SX + 408, y + 37 + down, 21, 660, cream, { al: "center" });
      if (seen) fade(g, (t - T.show - 0.1) / 0.4, () => { const hh = para(g, `${day} is in the past, so we can check. Over the next 28 days these posts earned **${views(real.total)}** views; we expected **${views(real.expected)}**.`, SX, y + 92, 25, SW - 20, cream, { lh: 1.42 }); para(g, `**${real.inside} of ${real.rows.length}** creators landed inside their range, ${real.low} below and ${real.high} above. One plan proves little: over five test dates we report every result, good and bad.`, SX, y + 108 + hh, 25, SW - 20, cream, { lh: 1.42 }); });
    });
    g.restore();
  });
}
/** Where the "See what happened next" button sits once the plan is approved. */
const lookAt = () => { const { p } = plans.at(-1); const ph = lines(`You approved ${inr(p.t.spend)} across ${p.t.creators} creators. Nothing has been paid: hand this plan to your team to act on.`, 25, SW - 30).length * 25 * 1.42; return [SX + 408, 190 + 128 * 0.93 + 14 + ph + 26 + 32]; };

// ---------------------------------------------------------------- the table with the money on it
const coinCache = new Map();
function table(g, t, r, whole) {
  const f = whole ? { x: 0, y: 0, w: W, h: Math.max(H, r.h) } : r, gi = grounds.indexOf(groundAt(t)), [t0, name, ox, oy] = grounds[gi];
  g.fillStyle = GROUNDS[(grounds[gi - 1] || grounds[gi])[1]].bg; g.fillRect(f.x, f.y, f.w, f.h);
  if (gi) { const k = out((t - t0) / 1.0); g.fillStyle = GROUNDS[name].bg; g.beginPath(); if (k >= 1) g.rect(f.x, f.y, f.w, f.h); else g.arc(ox, oy, 40 + 2150 * k, 0, 7); g.fill(); }   // the next colour floods in
  const fi = flights.findLastIndex((f) => t >= f.t0), fl = flights[Math.max(0, fi)], still = fi >= 0 && t >= fl.end, cam = camAt(t), key = still ? [fi, r.w.toFixed(1), r.h.toFixed(1), cam.x.toFixed(3), cam.y.toFixed(3), cam.view.toFixed(3), cam.tilt.toFixed(2), Math.floor(t * 15)].join() : null;
  let pic = key && coinCache.get(key);
  if (!pic) { pic = createCanvas(Math.ceil(r.w), Math.ceil(r.h)); drawCoins(pic.getContext("2d"), fi < 0 ? fl.a : fl.at(t), cam, r.w, r.h, { ...SHADE, light: 0.001 + Math.floor(t * 15) / 15 * 1.5 }); if (key) { coinCache.clear(); coinCache.set(key, pic); } }
  g.drawImage(pic, r.x, r.y);
  return cam;
}
function tagsOn(g, t, r, cam, k) {
  const i = labels.findLastIndex((l) => t >= l[0]); if (i < 0) return;
  const next = changes[i]?.reply ?? (i === changes.length ? T.sign : T.hold + 0.1), a = Math.min((t - labels[i][0]) / 0.35, (next - 0.1 - t) / 0.2); if (a <= 0) return;
  const P = projector(cam, r.w, r.h); fade(g, a, () => labels[i][1].forEach((q) => { const [x, y] = P(q.at); const hot = spot.some(([a, b, id]) => t >= a && t < b && q.b.startsWith(id)), G = GROUNDS[groundAt(t)[1]], col = hot ? C.pink : null; put(g, q.a, r.x + x, r.y + y - 25 * k, (hot ? 19 : 17) * k, hot ? 760 : 660, col || G.on, { al: "center" }); put(g, q.b, r.x + x, r.y + y - 9 * k, 13.5 * k, hot ? 640 : 460, col || G.mute, { al: "center" }); }));
}

// ---------------------------------------------------------------- pointer
const pointer = [                                            // [arrive, where, press] in the page's own measure
  [T.type - 0.5, (L) => [150 * L.ss, (300 - L.sy) * L.ss]], [T.make, (L) => [96 * L.ss, (440 - L.sy) * L.ss], 1], [T.make + 1.6, (L) => [330 * L.ss, (560 - L.sy) * L.ss]], [T.row, (L) => [L.split + 420 * L.ms, (L.rowY - L.my) * L.ms], 1],
  [Q[0].from, (L) => [170 * L.ss, L.vh - 40 * L.ss]], [Q[0].send, (L) => [362 * L.ss, L.vh - 36 * L.ss], 1], [T.sign + 2.5, () => [THUMB.x, THUMB.y + 70]], [T.show, () => lookAt(), 1],
];
const visible = [[T.type - 0.95, T.type + 0.6], [T.typed - 0.1, T.make + 2.6], [T.row - 1.3, T.row + 2.2], [Q[0].from - 1.0, Q[0].send + 0.9], [T.sign + 1.3, T.show + 1.6]];
function hand(g, t, L) {
  const a = Math.max(...visible.map(([x, y]) => Math.min((t - x) / 0.3, (y - t) / 0.3))); if (a <= 0) return;
  let i = pointer.findIndex((p) => t < p[0]); if (i < 0) i = pointer.length; const b = pointer[Math.min(i, pointer.length - 1)], c = pointer[Math.max(0, i - 1)], k = i >= pointer.length ? 1 : ease(1 - (b[0] - 0.12 - t) / 0.85), p = c[1](L), q = b[1](L), x = lerp(p[0], q[0], k), y = lerp(p[1], q[1], k);
  const hit = pointer.filter((p) => p[2]).map((p) => t - p[0]).find((d) => d > -0.1 && d < 0.45), hold = t > T.hold - 0.05 && t < T.held;
  fade(g, a, () => {
    if (hit != null && hit > 0) { g.lineWidth = 5; g.strokeStyle = groundAt(t)[1] === "stone" ? `rgba(229,9,127,${0.9 * (1 - hit / 0.45)})` : `rgba(255,255,255,${0.9 * (1 - hit / 0.45)})`; g.beginPath(); g.arc(x, y, 14 + 90 * hit, 0, 7); g.stroke(); }
    if (hold) { g.lineWidth = 6; g.strokeStyle = groundAt(t)[1] === "stone" ? "rgba(229,9,127,.85)" : "rgba(255,255,255,.9)"; g.beginPath(); g.arc(x, y, 104, -Math.PI / 2, -Math.PI / 2 + 2 * Math.PI * clamp((t - T.hold) / (T.held - T.hold - 0.2))); g.stroke(); }
    const s = (hold || (hit != null && Math.abs(hit) < 0.1) ? 0.88 : 1) * 1.9; g.save(); g.translate(x, y); g.scale(s, s); g.shadowColor = "rgba(20,4,2,.45)"; g.shadowBlur = 8; g.shadowOffsetY = 3; g.fillStyle = "#FFFFFF"; g.strokeStyle = C.ink; g.lineWidth = 1.6; g.lineJoin = "round";
    g.beginPath(); g.moveTo(0, 0); g.lineTo(0, 19); g.lineTo(4.6, 14.9); g.lineTo(7.6, 21.6); g.lineTo(11, 20.1); g.lineTo(8.1, 13.6); g.lineTo(14, 13.2); g.closePath(); g.fill(); g.shadowColor = "transparent"; g.stroke(); g.restore();
  });
}

// ---------------------------------------------------------------- one frame
export function frame(g, t) {
  const L = layout(t), k = L.show, r = { x: lerp(0, L.split, k), y: lerp(0, -L.my * L.ms, k), w: lerp(W, W - L.split, k), h: lerp(L.vh, DESK * L.ms, k) }, ending = t >= T.sign;
  g.save(); g.fillStyle = C.ink; g.fillRect(0, 0, W, H);
  if (r.y + r.h > 0 || k < 0.999) { g.save(); if (k >= 0.999) { g.beginPath(); g.rect(r.x, r.y, r.w, r.h); g.clip(); } const cam = table(g, t, r, k < 0.999); if (k > 0.98) { tagsOn(g, t, r, cam, L.ms); put(g, "Each coin is ₹1,000", r.x + 28 * L.ms, r.y + r.h - 14 * L.ms, 15 * L.ms, 600, C.ink); } g.restore(); if (ending && k < 0.02 && t < T.close) tagsOn(g, t, r, cam, 1.22); }
  if (ending) sign(g, t);
  const words = (blocks, a, dx) => fade(g, a, () => blocks.forEach(([q, x, y, size, wt, col, st]) => put(g, q, x + dx, y, size, wt, col, { st, ls: st === "narrow" ? -0.02 : 0 })));
  const t1 = Math.min((t - 1.5) / 0.7, (T.open + 0.1 - t) / 0.4), t2 = t - T.close - 1.0;
  if (t1 > 0) { words([["Paisa vasool", 104, 100, 62, 800, WHITE, "narrow"], ["Who gets it?", 98, 940, 236, 800, WHITE, "narrow"]], t1, -40 * (1 - out((t - 1.5) / 0.8))); words([["One campaign brief, followed from", 1120, 800, 36, 520, WHITE], ["plain words to an approved plan", 1120, 848, 36, 520, WHITE], ["EnCode, UDGAM 27. Problem: Spend It Right, by Live2.ai", 1120, 928, 26, 460, WHITE]], Math.min((t - 2.1) / 0.7, (T.open + 0.1 - t) / 0.4), 0); }
  if (t2 > 0) { words([["No rupee moves", 128, 370, 156, 800, WHITE, "narrow"], ["until a person", 128, 512, 156, 800, WHITE, "narrow"], ["says yes", 128, 654, 156, 800, WHITE, "narrow"]], t2 / 0.8, -40 * (1 - out(t2 / 0.9))); words([["Paisa vasool plans which creators to back,", 134, 736, 36, 480, WHITE], ["how much each one gets, and what to expect.", 134, 784, 36, 480, WHITE], ["The screen is redrawn for this video. Every plan and figure came from", 134, 868, 26, 440, WHITE], ["the prototype, and Claude’s answers were recorded through it.", 134, 904, 26, 440, WHITE], ["Data: YouNiverse, public YouTube data up to 2019.", 134, 940, 26, 440, WHITE]], (t2 - 1.0) / 0.8, 0); }
  if (k > 0.002) {
    const lift = ending ? -(1 - k) * L.vh * 1.02 : (1 - k) * (H - r.y - DESK * L.ms) * 1.02;
    g.save(); g.beginPath(); g.rect(r.x, 0, W - r.x, L.vh); g.clip(); g.translate(L.split, lift - L.my * L.ms); g.scale(L.ms, L.ms); if (L.my + L.vh / L.ms > DESK) book(g, t, L); g.restore();
    g.save(); g.translate(-(1 - k) * L.split * 1.02, 0); g.beginPath(); g.rect(0, 0, L.split, L.vh); g.clip(); g.translate(0, -L.sy * L.ss); g.scale(L.ss, L.ss); side(g, t, L); g.restore();
    const edge = L.split - (1 - k) * L.split * 1.02, sh = g.createLinearGradient(edge, 0, edge + 26, 0); sh.addColorStop(0, "rgba(20,4,2,.34)"); sh.addColorStop(1, "rgba(20,4,2,0)"); g.fillStyle = sh; g.fillRect(edge, 0, 26, L.vh);
  }
  if (L.cap > 0.002) {
    L.rowY ||= 0; hand(g, t, L);
    g.fillStyle = C.ink; g.fillRect(0, L.vh, W, BAR + 2); g.fillStyle = "#45365F"; g.fillRect(0, L.vh, W, 4); g.fillStyle = C.gold; g.fillRect(0, L.vh, (W * t) / LENGTH, 4);
    const q = SAY.find(([a, b]) => t >= a && t < b); if (q) fade(g, Math.min((t - q[0]) / 0.3, (q[1] - t) / 0.22), () => put(g, q[2], 80, L.vh + 74 + 10 * (1 - out((t - q[0]) / 0.4)), 42, 620, WHITE));
  }
  g.restore();
}

/** Everything that makes a sound, with its time. */
export function sounds() {
  const keys = (text, a, b) => [...text].map((_, i, x) => a + ((b - a) * (i + 1)) / x.length);
  return { length: LENGTH, coins: flights.flatMap((f) => f.lands()), keys: [...keys(SAMPLES[0].text, T.type, T.typed), ...Q.flatMap((q) => keys(q.text, q.from, q.send - 0.35))], clicks: [T.make, T.row, T.show, ...Q.map((q) => q.send)], replies: Q.map((q) => q.reply), hold: [T.hold, T.held], panels: [T.open, T.sign] };
}
export const captions = () => { const f = (x) => { const ms = Math.round(x * 1000), p = (n, l = 2) => String(n).padStart(l, "0"); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`; }; return SAY.map(([a, b, q], i) => `${i + 1}\n${f(a)} --> ${f(b)}\n${q}\n`).join("\n"); };

// ---------------------------------------------------------------- command line
const [, me, cmd, a1, a2] = process.argv;
if (me && path.resolve(me) === path.join(ROOT, "tools/video.mjs")) {
  const c = createCanvas(W, H), g = c.getContext("2d"), tmp = process.env.TMPDIR || "/tmp";
  if (cmd === "still") { frame(g, +a1); fs.writeFileSync(a2, c.toBuffer("image/png")); }
  else if (cmd === "sheet") { const cols = 4, ts = a2 ? a2.split(",").map(Number) : [2, 4.5, 5.9, 11, 15, 19.5, 22.2, 27, 33, 38, 47, 55, 64, 72, 80, 91, 95.5, 97.6, 99.5, 105, 108, 109.6, 116], w = 640, h = 360, S = createCanvas(w * cols, h * Math.ceil(ts.length / cols)), q = S.getContext("2d"); ts.forEach((t, i) => { frame(g, t); q.drawImage(c, (i % cols) * w, Math.floor(i / cols) * h, w, h); }); fs.writeFileSync(a1, S.toBuffer("image/jpeg", 88)); }
  else if (cmd === "part") {                                 // frames a1..a2, straight into an encoder
    const [from, to] = [+a1, +a2], ff = spawn("ffmpeg", ["-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgba", "-s", `${W}x${H}`, "-r", String(FPS), "-i", "-", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-pix_fmt", "yuv420p", "-threads", "1", process.argv[5]], { stdio: ["pipe", "inherit", "inherit"] });
    for (let i = from; i < to; i++) { frame(g, i / FPS); const d = Buffer.from(g.getImageData(0, 0, W, H).data.buffer); if (!ff.stdin.write(d)) await new Promise((r) => ff.stdin.once("drain", r)); }
    ff.stdin.end(); await new Promise((r) => ff.on("close", r));
  } else {
    const dir = fs.mkdtempSync(path.join(tmp, "video-")), total = LENGTH * FPS, parts = 16, workers = 4, t0 = Date.now(), run = (args) => new Promise((ok, no) => { const p = spawn(process.execPath, args, { stdio: ["ignore", "inherit", "pipe"] }); let e = ""; p.stderr.on("data", (d) => (e += d)); p.on("close", (n) => (n ? no(new Error(e.slice(-800))) : ok())); });
    const jobs = [...Array(parts).keys()], list = jobs.map((i) => path.join(dir, `p${String(i).padStart(2, "0")}.mp4`));
    await Promise.all([...Array(workers)].map(async () => { for (let i; (i = jobs.shift()) != null; ) { await run([path.join(ROOT, "tools/video.mjs"), "part", String(Math.round((i * total) / parts)), String(Math.round(((i + 1) * total) / parts)), list[i]]); console.log(`part ${i + 1} of ${parts}, ${((Date.now() - t0) / 1000).toFixed(0)} s`); } }));
    fs.writeFileSync(path.join(dir, "list.txt"), list.map((f) => `file '${f}'`).join("\n")); fs.writeFileSync(path.join(dir, "sounds.json"), JSON.stringify(sounds()));
    const wav = path.join(dir, "sound.wav"), py = path.join(ROOT, ".venv/bin/python"), s = spawnSync(py, [path.join(ROOT, "tools/sound.py"), path.join(dir, "sounds.json"), wav], { encoding: "utf8" }); if (s.status) throw new Error(s.stderr);
    const end = path.join(ROOT, "submission/Paisa-vasool-demo.mp4"), m = spawnSync("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-i", wav, "-c:v", "libx264", "-preset", "medium", "-crf", "21", "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-shortest", "-movflags", "+faststart", end], { encoding: "utf8" }); if (m.status) throw new Error(m.stderr);
    fs.writeFileSync(end.replace(/mp4$/, "srt"), captions()); fs.rmSync(dir, { recursive: true }); console.log(end, (fs.statSync(end).size / 1e6).toFixed(1), "MB");
  }
}
