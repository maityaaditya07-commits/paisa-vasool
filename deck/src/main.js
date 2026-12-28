// The live deck: moves between slides, sets the type, and runs the parts people can touch.
import D from "./data.json" with { type: "json" };
import * as F from "./formations.js";
import { projector } from "./camera.js";
import make, { asPlanner, desk, deskPiles, LEFT, leftTag, planOf, tagsFor } from "./slides.js";
import { Stage } from "./stage.js";
import { inr, views } from "../../shared/format.js";
import { broken, solve, totals } from "../../shared/planner.js";
import { FIGURE, GROUNDS, HEAD, mark } from "../../shared/palette.js";

const $ = (s, r = document) => r.querySelector(s);
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const rich = (t) => esc(t).replace(/\*\*([\s\S]+?)\*\*/g, "<b>$1</b>").replace(/\b[A-Z]{2}-\d{4}\b/g, '<span class="code">$&</span>');   // a creator code stays on one line
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const S = make(D), deck = $("#deck"), body = document.body;
const EASE = "cubic-bezier(.2,.85,.25,1)";
/** Give an element the colours of a ground. */
const wear = (e, field) => { const g = GROUNDS[field]; for (const [k, v] of [["--bg", g.bg], ["--on", g.on], ["--mute", g.mute]]) e.style.setProperty(k, v); return e; };
let at = -1, stage, scale = 1, tall = false, began = null, tags = [], plan = null, timers = [];

// ---------------------------------------------------------------- building the slides
function blockEl(b) {
  const e = el("div", `b ${b.k}${b.mute ? " mute" : ""}`);
  Object.assign(e.style, { left: `${b.x}px`, top: `${b.y}px`, fontSize: `${b.size}px` });
  const big = { h: HEAD, n: FIGURE }[b.k];
  if (big) Object.assign(e.style, { fontSize: `${b.size * big.grow}px`, lineHeight: big.lead * (b.ls || 1) });
  if (b.w) e.style.width = `${b.w}px`;
  if (b.k === "c") e.style.textAlign = "center";
  if (b.k === "h") {
    e.setAttribute("role", "heading"); e.setAttribute("aria-level", "1");
    e.innerHTML = b.text.split("\n").map((l) => `<span class="l">${l.split(" ").map((w) => `<span class="w">${esc(w)}</span>`).join(" ")}</span>`).join("\n");
  } else e.innerHTML = rich(b.text);
  if (b.id) e.id = b.id;
  e._b = b;
  return e;
}

function marksEl(marks, field) {
  const t = marks.map((m) => {
    const d = m.d ?? 0.6, only = m.plot ? " plot" : "";
    if (m.m === "rect") return `<rect class="g" data-d="${d}" x="${m.x}" y="${m.y}" width="${m.w}" height="${m.h}" rx="${m.r || 0}" fill="${mark(field, m.c)}"/>`;
    if (m.m === "line") return `<line class="${only}" x1="${m.x1}" y1="${m.y1}" x2="${m.x2}" y2="${m.y2}" stroke="${mark(field, m.c)}" stroke-width="${m.w}"/>`;
    if (m.m === "dot") return `<circle class="f" data-d="${d}" cx="${m.x}" cy="${m.y}" r="${m.r}" fill="${mark(field, m.c)}" stroke="var(--bg)" stroke-width="3"/>`;
    return `<text class="f${only}" data-d="${d}" x="${m.x}" y="${m.y}" font-size="${m.size}" font-weight="${m.wt || 460}" text-anchor="${m.al || "start"}"${m.mute ? ' style="fill:var(--mute)"' : ""}>${esc(m.text)}</text>`;
  }).join("");
  marks = marks.filter((m) => !m.plot);              // on phones the coin chart stands alone
  const xs = marks.flatMap((m) => (m.m === "rect" ? [m.x, m.x + m.w + 130] : m.m === "line" ? [m.x1, m.x2] : m.m === "text" ? [m.al === "end" ? m.x - m.text.length * m.size * 0.5 : m.x, m.al === "end" ? m.x : m.x + (m.al === "middle" ? 0.25 : 0.5) * m.text.length * m.size] : [m.x]));
  const ys = marks.flatMap((m) => (m.m === "line" ? [m.y1, m.y2] : [m.y - (m.size || 0), m.y + (m.h || 14)]));
  const holder = el("div", "marks", `<svg class="m" viewBox="0 0 1920 1080" role="img" aria-label="${esc(`Chart: ${marks.filter((m) => m.text).map((m) => m.text).join(", ")}`).replace(/"/g, "&quot;")}">${t}</svg>`);
  holder.dataset.box = [Math.min(...xs) - 8, Math.min(...ys) - 8, Math.max(...xs) - Math.min(...xs) + 16, Math.max(...ys) - Math.min(...ys) + 16].map(Math.round).join(" ");
  return holder;
}

function build() {
  S.forEach((s, i) => {
    const e = wear(el("section", "slide"), s.field);
    e.id = `s-${s.id}`; e.setAttribute("aria-label", s.blocks[0].text.replace("\n", " "));
    s.blocks.forEach((b) => e.append(blockEl(b)));
    if (s.marks) e.append(marksEl(s.marks, s.field));
    if (s.key) e.append(el("div", "legend", s.key.map(([t, c]) => `<i style="background:${mark(s.field, c)};border-radius:3px;width:26px;height:16px"></i>${esc(t)}`).join("&nbsp;&nbsp;&nbsp;")));
    if (s.legend) { const l = el("div", "legend", `<i></i>${esc(s.legend)}`); if (s.legendAt) Object.assign(l.style, { left: `${s.legendAt[0]}px`, bottom: "auto", top: `${s.legendAt[1] - 27}px` }); e.append(l); }
    if (s.live) LIVE[s.live].mount(e, s);
    deck.append(e); s.el = e;
    const b = el("button"); b.setAttribute("aria-label", `Slide ${i + 1}: ${s.blocks[0].text.replace("\n", " ")}`); b.onclick = () => go(i);
    $("#slots").append(b);
    const g = el("button", "", `${i + 1}. ${esc(s.blocks[0].text.replace("\n", " "))}${s.extra ? "<br><small>For questions</small>" : ""}`); g.onclick = () => { $("#grid").hidden = true; go(i); };
    $("#grid").append(g);
  });
}

// ---------------------------------------------------------------- motion for words and charts
function enter(s) {
  const e = s.el, later = (f, ms) => timers.push(setTimeout(f, ms));
  let n = 0;
  const anim = (x, frames, opt) => x.animate(frames, { easing: EASE, fill: "backwards", ...opt });
  e.querySelectorAll(".b.h .w").forEach((w) => anim(w, [
    { fontWeight: 200, opacity: 0, transform: "translateY(.4em)" }, { opacity: 1, offset: 0.3 },
    { fontWeight: 800, opacity: 1, transform: "none" }], { duration: 1000, delay: 90 + 58 * n++ }));
  const base = 260 + n * 40;
  let k = 0;
  e.querySelectorAll(".b:not(.h), .panel, .legend").forEach((x) => {
    if (x._b?.k === "n") {
      anim(x, [{ fontWeight: 200, opacity: 0 }, { opacity: 1, offset: 0.25 }, { fontWeight: 800, opacity: 1 }], { duration: 1300, delay: base });
      count(x, 0, x._b.count, base, 1300);
    } else anim(x, [{ opacity: 0, transform: "translateY(16px)" }, { opacity: 1, transform: "none" }], { duration: 620, delay: base + 110 * ++k });
  });
  e.querySelectorAll("svg .g").forEach((x) => { x.style.transformBox = "fill-box"; x.style.transformOrigin = "0 50%"; anim(x, [{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 950, delay: 1000 * x.dataset.d }); });
  e.querySelectorAll("svg .f").forEach((x) => anim(x, [{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: 1000 * x.dataset.d + 200 }));
  later(() => showTags(s.tags || []), calm ? 0 : 1000 * ((s.go?.dur ?? 1.25) + (s.go?.stagger ?? 0.75)) * 0.92);
}

function count(x, from, to, wait, ms) {
  const { d = 1, unit = "" } = x._b, stamp = (x._run = (x._run || 0) + 1), t0 = performance.now() + wait;
  if (calm) { x.textContent = to.toFixed(d) + unit; return; }
  const step = (t) => {
    if (x._run !== stamp) return;
    const k = Math.min(1, Math.max(0, (t - t0) / ms)), v = from + (to - from) * (1 - (1 - k) ** 3);
    x.textContent = v.toFixed(d) + unit;
    if (k < 1) requestAnimationFrame(step);
  };
  x.textContent = from.toFixed(d) + unit;
  requestAnimationFrame(step);
}

function showTags(list) {
  tags.forEach((t) => t.el.remove());
  tags = list.map((t, i) => {
    const e = el("div", "tag", `${esc(t.text)}<small>${esc(tall ? t.sub.replace(/(, \d+ posts?| × \d+)$/, "") : t.sub)}</small>`);
    e.style.color = `var(--on)`;
    wear(e, S[at].field);
    body.append(e);
    if (!calm) e.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 380, delay: i * 45, fill: "backwards" });
    return { ...t, el: e, w: e.offsetWidth, h: e.offsetHeight };
  });
  placeTags();
}
function placeTags() {
  const k = tall ? 1 : scale;
  for (const t of tags) { const [x, y] = stage.project(...t.at); t.el.style.transform = `translate(${x - (t.w * k) / 2}px,${y - t.h * k}px) scale(${k})`; }
}

// ---------------------------------------------------------------- moving between slides
/** On an upright phone, fit the coins and their labels into the space above the words. */
function frame(s, form = s.form, list = s.tags || []) {
  if (!tall) return [s.cam, { x: 0, y: 0 }];
  const W = innerWidth, H = innerHeight, lean = Math.cos((s.cam.tilt * Math.PI) / 180), at = (a, p) => a[Math.floor(p * (a.length - 1))];
  let cam = { ...s.cam, x: 0, y: 0, view: 24 };
  for (let k = 0; k < 6; k++) {                              // labels keep their size while the coins shrink, so it settles in a few rounds
    const P = projector(cam, W, H), X = [], Y = [];
    for (let i = 0; i < F.N; i += 3) { const q = P([form.p[3 * i], form.p[3 * i + 1], form.p[3 * i + 2]]); X.push(q[0]); Y.push(q[1]); }
    X.sort((u, v) => u - v); Y.sort((u, v) => u - v);
    let x0 = at(X, 0.02) - 8, x1 = at(X, 0.98) + 8, y0 = at(Y, 0.02) - 8, y1 = at(Y, 0.98) + 8;
    for (const t of list) { const q = P(t.at); x0 = Math.min(x0, q[0] - 34); x1 = Math.max(x1, q[0] + 34); y0 = Math.min(y0, q[1] - 38); y1 = Math.max(y1, q[1] + 26); }
    const unit = P([cam.x, cam.y, 0])[3], grow = Math.max((x1 - x0) / (W - 12), (y1 - y0) / (0.345 * H));
    cam = { ...cam, view: Math.max(6.5, cam.view * grow), x: cam.x + ((x0 + x1) / 2 - W / 2) / unit, y: cam.y - ((y0 + y1) / 2 - H / 2) / (unit * lean) };
  }
  return [{ ...cam, view: cam.view / Math.min(2.3, (16 / 9) / (W / H)) }, { x: 0, y: 0.297 }];   // the stage itself steps back by this much on a narrow screen
}

function go(k, { instant = false } = {}) {
  k = Math.max(0, Math.min(S.length - 1, k));
  if (k === at) return;
  const s = S[k], prev = S[at], first = at < 0;
  timers.forEach(clearTimeout); timers = [];
  at = k;
  if (began == null && k > 0) began = Date.now();
  if (prev) {
    prev.el.classList.remove("on"); prev.el.classList.add("off");
    prev.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: calm ? 0 : 240, fill: "none" }).onfinish = () => { if (S[at] !== prev) prev.el.classList.remove("off"); };
    if (prev.live) LIVE[prev.live].leave?.(prev);
  }
  showTags([]);
  s.el.classList.remove("off"); s.el.classList.add("on");
  wear(body, s.field);
  const now = instant || calm;
  // the new page colour washes out from wherever the coins are
  let mx = 0, my = 0;
  for (let i = 0; i < F.N; i += 10) { mx += stage.now.p[3 * i] / 100; my += stage.now.p[3 * i + 1] / 100; }
  const [px, py] = first ? [innerWidth / 2, innerHeight / 2] : stage.project(mx, my, 0);
  stage.setField(s.field, { x: Math.min(0.95, Math.max(0.05, px / innerWidth)), y: Math.min(0.95, Math.max(0.05, py / innerHeight)), instant: now || first });
  const [cam, shift] = frame(s);
  stage.setCamera(cam, { dur: now || first ? 0.001 : 1.7, shift });
  if (first && s.before && !now) { stage.go(s.before, { instant: true }); timers.push(setTimeout(() => stage.go(s.form, s.go), 750)); }
  else stage.go(s.form, { ...s.go, instant: now });
  if (s.live) LIVE[s.live].enter?.(s);
  if (!now) enter(s); else { s.el.querySelectorAll(".b.n").forEach((x) => (x.textContent = x._b.text)); showTags(s.tags || []); }
  document.querySelectorAll("#slots button").forEach((b, i) => { b.classList.toggle("past", i < k); i === k ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); });
  $("#prev").disabled = k === 0; $("#next").disabled = k === S.length - 1;
  try { history.replaceState(null, "", `#${s.id}`); } catch { /* a sandboxed frame may refuse */ }
  notes();
}

function fit() {
  const w = innerWidth, h = innerHeight, was = tall;
  tall = w / h < 0.85; body.classList.toggle("tall", tall);
  scale = Math.min(w / 1920, h / 1080);
  deck.style.transform = tall ? "" : `translate(${-960 * scale}px,${-540 * scale}px) scale(${scale})`;
  document.querySelectorAll(".marks").forEach((m) => { const v = $("svg", m), box = m.dataset.box; v.setAttribute("viewBox", tall ? box : "0 0 1920 1080"); v.style.minWidth = tall && +box.split(" ")[2] > 1200 ? "860px" : ""; m.style.overflowX = tall ? "auto" : ""; });
  if (at >= 0 && was !== tall) { const [cam, shift] = frame(S[at]); stage.setCamera(cam, { dur: 0.001, shift }); }
}

// ---------------------------------------------------------------- slides people can touch
const LIVE = {
  planner: {
    start: { budget: 1000000, caution: 0.25, out: new Set(), least: 4 },
    mount(e, s) {
      const p = el("div", "panel live", `
        <label for="bud">Budget <output id="budv"></output></label><input id="bud" type="range" min="300000" max="1000000" step="20000">
        <label for="cau">Caution <output id="cauv"></output></label><input id="cau" type="range" min="0" max="100" step="5">
        <div class="pick" style="margin:10px 0 22px"><button data-a="car">Leave out ST-1499</button><button data-a="six">Cut to ₹6,00,000</button><button data-a="many">At least 12 creators</button><button data-a="reset">Start again</button></div>
        <p id="sum" aria-live="polite" style="font-size:28px;line-height:1.36"></p>`);
      Object.assign(p.style, { left: "132px", top: "340px", width: "500px" });
      p.addEventListener("input", (ev) => { if (ev.target.id === "bud") plan.budget = +ev.target.value; if (ev.target.id === "cau") plan.caution = ev.target.value / 100; this.run(); });
      p.addEventListener("click", (ev) => {
        const a = ev.target.closest("button")?.dataset.a;
        if (!a) return;
        if (a === "six") plan.budget = plan.budget === 600000 ? 1000000 : 600000;
        if (a === "car") plan.out.has("ST-1499") ? plan.out.delete("ST-1499") : plan.out.add("ST-1499");
        if (a === "many") plan.least = plan.least === 12 ? 4 : 12;
        if (a === "reset") plan = { ...this.start, out: new Set() };
        this.run();
      });
      e.append(p); s.panel = p;
    },
    enter(s) { plan = { ...this.start, out: new Set() }; this.key = null; this.paint(this.solve()); },
    solve() {
      const C = asPlanner(D.featured.creators).map((c, i) => (plan.out.has(D.featured.creators[i].id) ? { ...c, cap: 0 } : c));
      const lim = { budget: plan.budget, minCreators: plan.least }, r = solve(C, lim, { caution: plan.caution, trendSay: 0.1 });
      return { ...r, t: totals(r.posts, C), ok: r.feasible && !broken(r.posts, C, lim).length };
    },
    run() {
      const r = this.solve(), key = r.posts.join("");
      this.paint(r);
      if (!r.feasible || (key === this.key && this.bud === plan.budget)) return;
      this.key = key; this.bud = plan.budget;
      const left = 1000000 - r.t.spend, tray = left > 40000, P = deskPiles(planOf(D.featured.creators, r.posts), { extra: tray ? 1 : 0, far: 6.4 });
      const spot = tray ? { x: 0.2, y: P.front + 0.4, cols: Math.min(18, Math.ceil(left / 20000)) } : LEFT, f = F.piles(P, { rest: spot });
      stage.go(f, { map: stage.matchPiles(f), order: "near", dur: 0.95, stagger: 0.35, lift: 3 });
      const mine = (this.turn = (this.turn || 0) + 1), rest = tray ? { at: [spot.x, spot.y + 0.35, 2.0], text: inr(left), sub: plan.budget < 1000000 ? "kept back" : "left over" } : leftTag(r.t.spend);
      const list = [...tagsFor(P, P.rows > 2), ...(left ? [rest] : [])], [cam, shift] = tall ? frame(S[at], f, list) : [desk(P.rows), { x: 0, y: 0 }];
      stage.setCamera(cam, { dur: 1.1, shift });
      showTags([]);
      setTimeout(() => { if (S[at].live === "planner" && mine === this.turn) showTags(list); }, calm ? 0 : 1050);
    },
    paint(r) {
      $("#budv").textContent = inr(plan.budget); $("#bud").value = plan.budget;
      $("#cauv").textContent = plan.caution < 0.13 ? "bold" : plan.caution < 0.4 ? "balanced" : plan.caution < 0.75 ? "careful" : "very careful"; $("#cau").value = plan.caution * 100;
      const on = { six: plan.budget === 600000, car: plan.out.has("ST-1499"), many: plan.least === 12 };
      document.querySelectorAll("[data-a]").forEach((b) => b.dataset.a !== "reset" && b.setAttribute("aria-pressed", !!on[b.dataset.a]));
      $("#sum").innerHTML = r.feasible ? `<b>${r.t.creators} creators, ${r.t.posts} posts, ${inr(r.t.spend)}</b><br>Expected: <b>${views(r.t.expected)} views</b><br>If everyone lands low: ${views(r.t.low)}` : "No plan fits these limits. Raise the budget or bring someone back.";
    },
  },
};

// ---------------------------------------------------------------- notes, clock and keys
let pop = null;
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
function notes() {
  const s = S[at], due = S.slice(0, at + 1).reduce((a, x) => a + (x.say || 0), 0), gone = began ? (Date.now() - began) / 1000 : 0, nx = S[at + 1];
  const html = `<div class="clock"><span class="${gone > due + 8 && !s.extra ? "late" : ""}">${mmss(gone)}</span><span>${s.extra ? "for questions" : `leave this slide by ${mmss(due)}`}</span></div><h2>${esc(s.blocks[0].text.replace("\n", " "))}</h2>${s.who ? `<p style="opacity:.75">Speaker ${s.who}${S[at - 1]?.who && S[at - 1].who !== s.who ? ", taking over" : ""}</p>` : ""}<p>${esc(s.notes)}</p>${nx ? `<p style="opacity:.7">Next: ${esc(nx.blocks[0].text.replace("\n", " "))}</p>` : ""}`;
  const box = $("#notes");
  if (!box.hidden) box.innerHTML = html;
  if (pop && !pop.closed) pop.document.body.innerHTML = html;
}
function popNotes() {
  try { pop = window.open("", "deck-notes", "width=620,height=760"); } catch { pop = null; }
  if (!pop) { $("#notes").hidden = false; return notes(); }
  pop.document.title = "Speaker notes";
  pop.document.head.innerHTML = `<style>body{margin:0;padding:34px;background:#1B1030;color:#fff;font:25px/1.45 system-ui}h2{font-size:29px;line-height:1.15}.clock{display:flex;justify-content:space-between;align-items:end;font-size:58px;font-weight:700}.clock span+span{font-size:21px;font-weight:400;opacity:.75}.late{color:#FF8A66}</style>`;
  notes();
}
const full = () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.().catch(() => {}));

let number = "", numberAt = 0;                             // a slide number being typed: 1 8 Enter goes to slide 18
function keys(e) {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const slider = e.target.matches?.("input[type=range]"), k = e.key;
  if (/^\d$/.test(k)) { number = (Date.now() - numberAt < 2000 ? number : "") + k; numberAt = Date.now(); return; }
  if (k === "Enter" && number && Date.now() - numberAt < 4000) { const n = +number; number = ""; e.preventDefault(); $("#grid").hidden = true; if (n >= 1 && n <= S.length) go(n - 1); return; }
  number = "";
  if (slider && /^Arrow/.test(k)) return;
  const act = { ArrowRight: 1, PageDown: 1, " ": 1, Enter: 1, ArrowLeft: -1, PageUp: -1, Backspace: -1 }[k];
  if ((k === " " || k === "Enter") && e.target.closest?.("button")) return;
  if (act) { e.preventDefault(); $("#grid").hidden = true; go(at + act); }
  else if (k === "Home") go(0);
  else if (k === "End") go(S.filter((s) => !s.extra).length - 1);
  else if (k === "f" || k === "F") full();
  else if (k === "n" || k === "N") { $("#notes").hidden = !$("#notes").hidden; notes(); }
  else if (k === "p" || k === "P") popNotes();
  else if (k === "t" || k === "T") { began = Date.now(); notes(); }
  else if (k === "o" || k === "O") $("#grid").hidden = !$("#grid").hidden;
  else if (k === "Escape") { $("#grid").hidden = true; $("#notes").hidden = true; }
}

function touch() {
  let x0 = null, y0 = 0, on = null;
  addEventListener("pointerdown", (e) => { x0 = e.clientX; y0 = e.clientY; on = e.target; });
  addEventListener("pointerup", (e) => {
    if (x0 == null || on.closest?.(".live, #bar, #notes, #grid")) return;
    const dx = e.clientX - x0, dy = e.clientY - y0; x0 = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > 1.4 * Math.abs(dy)) go(at + (dx < 0 ? 1 : -1));
    else if (Math.hypot(dx, dy) < 8) go(at + (e.clientX > innerWidth * 0.33 ? 1 : -1));
  });
  let t;
  const seen = () => { body.classList.add("seen"); clearTimeout(t); t = setTimeout(() => body.classList.remove("seen"), 2600); };
  addEventListener("pointermove", seen, { passive: true }); addEventListener("pointerdown", seen, { passive: true });
}

// ---------------------------------------------------------------- start
document.fonts.load('800 60px Anek', "₹1").finally(() => {
  build();
  stage = new Stage($("#stage"), { still: calm });
  stage.listeners.add(() => tags.length && placeTags());
  fit(); addEventListener("resize", fit); addEventListener("keydown", keys);
  $("#prev").onclick = () => go(at - 1); $("#next").onclick = () => go(at + 1);
  touch();
  addEventListener("hashchange", () => { const k = S.findIndex((s) => s.id === location.hash.slice(1)); if (k >= 0) go(k); });
  const k = S.findIndex((s) => s.id === location.hash.slice(1));
  stage.start();
  go(k > 0 ? k : 0);
  setInterval(notes, 1000);
  window.deck = { go, S, stage, plan: () => plan };
});
