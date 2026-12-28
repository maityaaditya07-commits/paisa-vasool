// The planner and the approval page. The other pages are in story.js, the shared coins in world.js.
import D from "./data.json" with { type: "json" };
import { DOUBT, Engine, RULING, SAMPLES } from "./engine.js";
import { MAX_BUDGET, MIN_BUDGET, Talker } from "./talk.js";
import { World, purse } from "./world.js";
import { story } from "./story.js";
import * as F from "../../deck/src/formations.js";
import { inr, lakh, pct, views } from "../../shared/format.js";

const $ = (q) => document.querySelector(q);
/** Plain text, with creator codes such as GA-1202 kept on one line. */
const fill = (e, text) => { e.replaceChildren(...String(text).split(/([A-Z]{2}-\d{4})/).map((x, i) => { if (i % 2 === 0) return document.createTextNode(x); const c = document.createElement("span"); c.className = "code"; c.textContent = x; return c; })); return e; };
const put = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; return text != null ? fill(e, text) : e; };
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const E = new Engine(D), T = new Talker(E);
const day = new Date(D.date + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
let world, tale = null, holding = false; let s, p, approved = null, shown = false, open = new Set(), busy = false, unread = false;

// ---------------------------------------------------------------- the money, on the shared table
const coin = () => (s.limits.budget <= 1e6 ? 1000 : 2000), wide = () => innerWidth > 860;
/** Where the piles go: the window over the ledger, or beside the thumbprint at the end. */
function box() {
  if (tale?.now === "approve") return wide() ? [0.5, 0.1, 0.97, 0.96] : [0.03, 0.08, 0.97, 0.47];
  if (!wide()) return [0.03, 0.09, 0.97, 0.41]; const side = ($("#side").offsetWidth || 0) / innerWidth; return [side + 0.01, 0.11, 0.98, 0.4];
}
function lay() {
  if (tale && tale.now !== "planner" && tale.now !== "approve") return;      // another page has the table
  if (approved && tale?.now === "approve") { print(); return; }
  if (!p.ok) { world.label([]); $("#legend").textContent = ""; world.aim({ view: 18 }, box(), 1); world.go(F.scatter({}), { order: "out" }); return; }   // no plan: clear the table
  const v = coin(), purseful = 1000 * v; world.piles(p.chosen.map((x) => ({ id: x.id, posts: x.posts, price: E.C[x.i].p })), { left: purseful - p.t.spend, coin: v, box: box(), note: s.limits.budget < purseful ? "outside this budget" : "not spent" });
  $("#legend").textContent = `Each coin is ${inr(v)}`;
}
/** The whole budget gathers into a thumbprint while the manager holds the button. */
const ink = F.thumbprint({ h: 15.5, scale: 0.66 });
function print(dur = 1.05) { world.label([]); world.aim({ view: 18, tilt: 0 }, box(), dur); world.go(ink, { order: "random", dur, stagger: 0.28, lift: 3.4, loud: 1 }); }
function light(id, on) { world.light(id, on); document.querySelectorAll(".row").forEach((r) => r.classList.toggle("lit", on && r.dataset.id === id)); }

// ---------------------------------------------------------------- the ledger
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : `${Math.round(n / 1e3)}k`);
const LOG0 = 3, LOG1 = 7.6, at = (v) => 100 * Math.min(1, Math.max(0, (Math.log10(Math.max(v, 1)) - LOG0) / (LOG1 - LOG0)));
function rows() {
  const box = $("#rows"), out = shown ? new Map(E.outcome(p).rows.map((r) => [r.id, r.earned])) : null;
  const head = put("div", "head2"); ["Creator", "Money"].forEach((t) => head.append(put("span", "", t)));
  const ax = put("div", "axis"); [["1k", 1e3], ["10k", 1e4], ["100k", 1e5], ["1m", 1e6], ["10m", 1e7]].forEach(([t, v]) => { const x = put("span", "", t); x.style.left = `${at(v)}%`; ax.append(x); });
  head.append(ax, put("span", "", shown ? "Expected, and what happened" : "Expected views"), put("span"));
  box.replaceChildren(head, ...p.chosen.map((x) => {
    const c = E.C[x.i], r = put("div", "row"); r.dataset.id = x.id; r.setAttribute("role", "listitem"); if (open.has(x.id)) r.setAttribute("open", "");
    const b = put("button"); b.setAttribute("aria-expanded", open.has(x.id));
    const id = put("span", "id", x.id); id.append(put("small", "", `${short(c.f)} followers`));
    const amt = put("span", "amt", inr(x.amount)); amt.append(put("small", "", `${x.posts} ${x.posts === 1 ? "post" : "posts"} at ${inr(c.p)}`));
    const sp = put("span", "span"), i = put("i"), d = put("b"); i.style.left = `${at(x.low)}%`; i.style.width = `${Math.max(1, at(x.high) - at(x.low))}%`; d.style.left = `${at(x.expected)}%`; sp.append(i, d);
    if (out) { const u = put("u"); u.style.left = `${at(out.get(x.id))}%`; sp.append(u); }
    const ex = put("span", "exp", out ? `${views(x.expected)}, got ${views(out.get(x.id))}` : views(x.expected)); ex.append(put("small", "", `low ${views(x.low)}, high ${views(x.high)}`));
    b.append(id, amt, sp, ex, put("span", "chev", "›")); r.append(b);
    b.onclick = () => { open.has(x.id) ? open.delete(x.id) : open.add(x.id); rows(); $(`.row[data-id="${x.id}"]>button`)?.focus({ preventScroll: true }); };
    b.onpointerenter = () => light(x.id, true); b.onpointerleave = () => light(x.id, false);
    if (open.has(x.id)) {
      const m = put("div", "more"), ul = put("ul"); E.whyIn(s, p, x.id).forEach((t) => ul.append(put("li", "", t)));
      const rule = s.rulings.get(x.id); if (rule) ul.append(put("li", "", `Dispute settled: ${RULING[rule.decision]}. ${rule.reason}`));
      const acts = put("div", "acts"), a1 = put("button", "soft", "Leave out"), a2 = put("button", "soft", s.must.has(x.id) ? "Stop holding" : "Always keep");
      a1.onclick = () => nudge({ leave_out: [x.id] }); a2.onclick = () => { if (busy) return; if (s.must.has(x.id)) { s.must.delete(x.id); redo(); } else nudge({ must_include: [x.id] }); };
      if (!approved) acts.append(a1, a2);
      m.append(ul, acts); r.append(m);
    }
    return r;
  }));
}

/** Nothing can change while a plan is approved or an answer is on its way. */
function lock() { document.querySelectorAll("#knobs input, #ask input, #ask button, #make, #samples button, #brief").forEach((x) => (x.disabled = !!approved || busy)); waiting(); }
/** The thumbprint never refuses in silence: while something is unfinished, the approval page says what. */
function waiting() {
  const e = $("#signp"), why = approved ? "" : !p?.ok ? "No plan fits these limits yet. Change them in the planner first." : busy ? "Still working on your last change. One moment." : "";
  $("#thumb").classList.toggle("off", !!why); if (why) { e.textContent = why; e.dataset.wait = "1"; } else if (e.dataset.wait === "1") { e.dataset.wait = ""; signature(); }
}

function paint() {
  const t = p.t, ok = p.ok;
  $("#line").textContent = ok ? `${t.creators} creators, ${t.posts} posts, ${inr(t.spend)}. Expect ${views(t.expected)} views` : "No plan fits these limits";
  $("#sub").textContent = ok ? `${s.read.product}, planned on ${day}. If everyone lands at their low estimate it is ${views(t.low)}; at their high, ${views(t.high)}. ${p.eligible} creators fit this brief. These are predictions from past posts, not promises.`
    : p.eligible < 4 ? `Only ${p.eligible} creators fit this brief. Try broader topics, or untick the topic check.` : "Raise the budget, relax a limit or bring someone back.";
  $("#bud").value = s.limits.budget; $("#budv").textContent = lakh(s.limits.budget); $("#cau").value = 100 * s.caution;
  $("#cauv").textContent = s.caution < 0.13 ? "bold" : s.caution < 0.4 ? "balanced" : s.caution < 0.75 ? "careful" : "very careful"; $("#strict").checked = s.strict; $("#strictwhy").textContent = s.read.tested && !s.strict ? "Off here, because our final test did not use it" : "";
  lock();
  $("#show").disabled = !ok; $("#show").textContent = shown ? "Hide what happened" : "See what happened next";
  rows();
  const c = E.checks(s, p), box = $("#checks"); box.replaceChildren(...(c.length ? c.slice(0, 4).map((x) => { const b = put("button", "", x.text); b.onclick = () => say(x.id ? `Why is ${x.id} here?` : "What are the limits?"); return b; }) : [put("p", "", "Nothing stands out. Every record in this plan looks normal to the Auditor.")]));
  const u = T.used, m = T.model ? `Claude, ${u.calls} ${u.calls === 1 ? "call" : "calls"}, about $${T.cost().toFixed(3)} so far (estimated from text length at Claude Opus 5.6 list prices; claude.ai chooses the model)` : "no language model connected, so plain rules are reading your words";
  $("#foot").textContent = `This plan was solved in ${p.ms.toFixed(0)} thousandths of a second. Language model: ${m}. Data: YouNiverse, public YouTube data up to September 2019 (CC BY 4.0). Creators appear as codes, and we do not know their audiences.`;
  $("#briefname").textContent = s.read.product; $("#signcheck").textContent = !approved && ok && c.length ? c[0].text : ""; $("#toapprove").hidden = !ok; $("#toapprove").textContent = approved ? "See the approved plan" : "Approve this plan"; $("#undo2").hidden = $("#locknote").hidden = !approved;
  if (!approved) signature(); slowly();
}

/** The heavier answers fill in after the plan is on screen. */
async function slowly() {
  const mine = (slowly.run = (slowly.run || 0) + 1), rest = () => new Promise((r) => setTimeout(r, 30));
  if (!p.ok) { $("#missed").replaceChildren(); $("#tips").replaceChildren(); return; }
  $("#missed").replaceChildren(put("p", "", "Working it out")); $("#tips").replaceChildren(put("p", "", "Working it out"));
  await rest(); if (mine !== slowly.run) return;
  $("#missed").replaceChildren(...E.rejected(s, p).map((r) => { const b = put("button", "", `${r.id}, rank ${r.place} for value: ${E.missed(r)}`); b.onclick = () => say(`Why not ${r.id}?`); return b; }));
  const L = [];
  for (const x of p.chosen.slice(0, 7)) { await rest(); if (mine !== slowly.run) return; const t = E.tipping(s, p, x.id); if (t?.drop != null) L.push(t); }
  L.sort((a, b) => a.drop - b.drop);
  $("#tips").replaceChildren(...(L.length ? L.slice(0, 4).map((t) => put("p", "", E.tip(t))) : []), put("p", "", "A new doubt from the Auditor, or fresh results, would also change it."));
}

// ---------------------------------------------------------------- changes
function change(e) {
  if (approved) return { legal: false, message: "This plan is approved. Reopen it to make changes." };
  const r = E.apply(s, e);
  if (!r.message) { s = r.s; redo(r.p); }
  return E.report(r);
}
const preview = (e) => E.report(E.apply(s, e));
/** A control moved by hand: if the change is refused, put the control back and say why. */
function nudge(e) { if (busy) return; const r = change(e); if (r.legal === false) { paint(); $("#status").textContent = r.message; } else { $("#status").textContent = ""; hints(); clearTimeout(nudge.t); nudge.t = setTimeout(argue, 900); } }

/** A change can bring in a creator the Auditor doubts. The case is argued, and the ruling shown, before anyone can approve. */
async function argue() {
  if (busy || approved || !p.ok) return;
  const known = new Set(s.rulings.keys()), at0 = p;
  for (let round = 0; round < 3; round++) {                // dropping one doubt can let in another
    busy = true; lock();
    const n = await T.settle(s, p); busy = false; lock();
    if (!n || at0 !== p && round === 0) break;
    p = E.plan(s);
  }
  tellRulings(known);
  if (p !== at0) redo(p);
}
function tellRulings(known = new Set()) {
  for (const [id, r] of s.rulings) if (!known.has(id)) {
    const c = E.C[E.at.get(id)], m = put("p", "", `${s.must.has(id) ? `You asked for ${id}` : `The agents disagree about ${id}. Influencer Intel wants to buy`}, but the Auditor puts the risk at ${pct(c.r)}: ${c.w?.facts?.[0]}. Ruling: ${RULING[r.decision]}. ${r.reason}${s.must.has(id) ? ` You asked to keep them, so one post stays in the plan. Say “drop ${id}” to take them out.` : ""}`);
    if (T.model) m.append(put("small", "", r.by === "claude" ? "Settled by Claude, every figure checked against the evidence" : "Settled by the house rule"));
    $("#log").append(m); $("#log").scrollTop = 1e6;
  }
}
function redo(q = E.plan(s)) { p = q; shown = false; $("#real").replaceChildren(); paint(); lay(); }
const api = { E, now: () => ({ s, p }), change, preview };

async function make(text) {
  const mine = (make.run = (make.run || 0) + 1), stale = () => mine !== make.run;
  busy = true; lock(); $("#status").textContent = T.model ? "Claude is reading your brief" : "Reading your brief";
  let read;
  try { read = await T.read(text); } catch (e) { T.failed(e); read = T.plainRead(text); }
  if (stale()) return;
  if (!read.categories.length || !read.topics.length) {
    const why = "I could not tell what the creators should post about. Name a few topics, such as gaming, beauty, food, travel or cars.";
    if (!p) { await make(SAMPLES[0].text); $("#status").textContent = `${why} Until then this is our sample plan.`; }          // a first visit always has something to show
    else { busy = false; lock(); $("#status").textContent = `${why} The plan shown is still the one for: ${s.read.product}.`; }
    unread = true; signature(); return;
  }
  unread = false; approved = null; open.clear();
  const want = read.budget || 1000000, budget = Math.max(MIN_BUDGET, Math.min(MAX_BUDGET, want));
  s = E.start(read, { ...(read.limits || {}), budget }); p = E.plan(s);
  const asked = await T.settle(s, p);
  if (stale()) return;
  if (asked) p = E.plan(s);
  busy = false;
  $("#status").textContent = [read.by === "claude" ? "Read by Claude." : "Read by plain rules.", read.tested ? "This is the brief of our final test, so it keeps the settings locked for that test." : "", read.budget ? "" : "The brief names no budget, so I used ₹10,00,000.", want !== budget ? `This tool plans between ${inr(MIN_BUDGET)} and ${inr(MAX_BUDGET)}, so I used ${inr(budget)}.` : "", read.kept?.length ? `The brief asks for looser limits than the campaign allows, so I kept ${read.kept.join(" and ")}.` : "", read.ignored?.length ? `I could not use ${read.ignored.join(" or ")}: this tool has no such limit, so check it yourself.` : "", read.ignored?.several && read.budget ? `The brief names more than one amount. I used ${inr(read.budget)} as the budget.` : ""].filter(Boolean).join(" ");
  const dl = $("#read dl"); dl.replaceChildren();
  [["Product", read.product], ["Goal", read.goal], ["Audience", `${read.audience}. Our data cannot check this`], ["Looking in", read.categories.join(", ")], ["Topics", read.topics.join(", ")], ["Avoid", ([...read.avoid, ...(read.avoidTopics || [])].join(", ") || "Nothing we can check") + (read.cannotCheck?.length ? `. We cannot check for ${read.cannotCheck.join(", ")}, so look for it yourself` : "")], ["Limits", `${inr(s.limits.budget)} in all, at least ${s.limits.minCreators} creators, at most ${s.limits.maxMega} with a million followers, up to ${s.limits.maxPosts} posts each, ${pct(s.limits.maxShare)} of the budget at most on one`]].forEach(([a, b]) => dl.append(put("dt", "", a), put("dd", "", b)));
  const c = p.ok ? E.checks(s, p)[0] : null;
  $("#log").replaceChildren(put("p", "", p.ok ? `Here is a plan for this campaign: ${read.product}. ${c ? `Before you approve it, look at this: ${c.text}` : "Every record in it looks normal to the Auditor."} Ask me why anyone is in or out, or tell me what to change.` : "I could not build a plan from this brief yet."));
  T.history = []; T.pending = null; tellRulings(); shown = false; $("#real").replaceChildren(); signature();
  paint(); lay(); hints();
}

// ---------------------------------------------------------------- conversation
function hints() {
  const big = p.chosen[0]?.id, out = E.rejected(s, p, 1)[0]?.id;
  $("#hints").replaceChildren(...[s.limits.budget > 600000 ? "Cut the budget to ₹6,00,000" : "Raise the budget to ₹10,00,000", big && `Why is ${big} here?`, out && `Why not ${out}?`, "What would change this plan?"].filter(Boolean).map((t) => { const b = put("button", "", t); b.onclick = () => say(t); return b; }));
}
async function say(text) {
  if (!text.trim() || busy) return;
  const log = $("#log"), me = put("p", "me", text), it = put("p", "wait", T.model ? "Looking at the plan" : "…");
  log.append(me, it); log.scrollTop = 1e6; $("#msg").value = "";
  if (innerWidth <= 860) me.scrollIntoView?.({ block: "center", behavior: calm ? "auto" : "smooth" });
  busy = true; lock();
  let r;
  try { r = await T.answer(text, api); } catch { r = { text: "Something went wrong while answering. The plan has not changed. Please try again.", by: "rules" }; }
  busy = false; lock();
  it.className = ""; fill(it, r.text);
  it.append(put("small", "", r.change || (r.by === "claude" ? "Written by Claude. The plan has not changed." : "The plan has not changed.")));
  log.scrollTop = 1e6; hints(); paint();
  await argue();
}

// ---------------------------------------------------------------- approval and hindsight
function signature() {
  $("#signh").textContent = approved ? "Approved" : "Only you can approve this";
  $("#signp").textContent = approved ? `You approved ${inr(p.t.spend)} across ${p.t.creators} creators at ${approved}. Nothing has been paid: hand this plan to your team to act on.` : "Nothing is paid from this page. Approving fixes the plan so your team can act on it.";
  $("#signsum").textContent = !approved && p?.ok ? `${p.t.creators} creators, ${p.t.posts} posts, ${inr(p.t.spend)}. Expect ${views(p.t.expected)} views.` : ""; $("#hold").textContent = approved ? "" : "Hold to approve"; $("#press").hidden = !!approved;
  $("#copy").hidden = $("#undo").hidden = !approved;
  $("#tr").setAttribute("y", approved ? -62 : 62); $("#tr").setAttribute("height", approved ? 124 : 0);
}
function thumb() {
  const f = F.thumbprint({ h: 108, scale: 1 }), ns = "http://www.w3.org/2000/svg";
  for (const g of ["#tp", "#tf"]) for (let i = 0; i < F.N; i++) { const c = document.createElementNS(ns, "circle"); c.setAttribute("cx", f.p[3 * i].toFixed(1)); c.setAttribute("cy", (-f.p[3 * i + 1]).toFixed(1)); c.setAttribute("r", 1.35); $(g).append(c); }
  let t0 = 0, raf = 0, held = null, last = 0, sum = 0;
  const doubt = () => p.chosen.filter((x) => E.C[x.i].r >= DOUBT && !s.rulings.has(x.id));
  const set = (k) => { $("#tr").setAttribute("y", 62 - 124 * k); $("#tr").setAttribute("height", 124 * k); };
  const step = (t) => { if (!t0) return; /* released: a late frame must never approve */ sum += Math.min(250, Math.max(0, t - last)); last = t; const k = Math.min(1, sum / 1300); set(k);          // a stalled page cannot count as holding
    if (busy || p !== held) { t0 = 0; set(0); if (holding) { holding = false; if (tale) lay(); } return; } if (k >= 1) { t0 = 0; approved = new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" }); holding = false; signature(); paint(); world.kick(null, 4.5); } else raf = requestAnimationFrame(step); };
  const down = (e) => {
    if (approved || !p?.ok || t0 || e.button > 0) return; e.preventDefault();
    if (unread) { $("#signp").textContent = `Your new brief could not be read, and this plan is for ${s.read.product}. Name a few topics in the brief and press Make a plan first.`; return; }
    // nothing can be approved while a doubt is still open
    if (busy || doubt().length) { if (!busy) { const id = doubt()[0].id; argue(); $("#signp").textContent = `The Auditor doubts ${id}. The case is being settled: read the ruling in the planner, then press again.`; } return; } held = p; t0 = last = performance.now(); sum = 0; holding = true; if (tale) print(); raf = requestAnimationFrame(step); }, up = () => { if (holding && !approved) { holding = false; if (tale) lay(); } if (!t0) return; t0 = 0; cancelAnimationFrame(raf); set(0); };
  const b = $("#thumb");
  b.addEventListener("pointerdown", down); ["pointerup", "pointerleave", "pointercancel", "blur"].forEach((x) => b.addEventListener(x, up));
  b.addEventListener("keydown", (e) => { if ((e.key === " " || e.key === "Enter") && !e.repeat) down(e); }); b.addEventListener("keyup", up); b.addEventListener("contextmenu", (e) => e.preventDefault());
}
function hindsight() {
  shown = !shown;
  if (!shown) { $("#real").replaceChildren(); paint(); return; }
  const o = E.outcome(p), low = o.rows.filter((r) => r.earned < r.low).length, high = o.rows.filter((r) => r.earned > r.high).length, inn = o.rows.length - low - high;
  $("#real").replaceChildren(put("p", "", `${day} is in the past, so we can check. Over the next 28 days these posts earned ${views(o.total)} views; we expected ${views(p.t.expected)}.`), put("p", "", `${inn} of ${o.rows.length} creators landed inside their range, ${low} below and ${high} above. Pink marks in the plan show each result. One plan proves little: over five test dates we report every result, good and bad.`));
  paint();
}
async function copyPlan() {
  const t = [`Approved plan: ${s.read.product}`, `Approved ${approved}. Planned on data up to ${day}.`, "", ...p.chosen.map((x) => `${x.id}: ${x.posts} ${x.posts === 1 ? "post" : "posts"}, ${inr(x.amount)}, expected ${views(x.expected)} views (low ${views(x.low)}, high ${views(x.high)})`), "", `Total ${inr(p.t.spend)}, expected ${views(p.t.expected)} views.`].join("\n");
  try { await navigator.clipboard.writeText(t); $("#copy").textContent = "Copied"; } catch { $("#copy").textContent = "Copying was blocked by the browser"; }
  setTimeout(() => ($("#copy").textContent = "Copy the approved plan"), 1800);
}

// ---------------------------------------------------------------- start
document.fonts.load("800 60px Anek", "₹1").finally(async () => {
  const snd = purse(); world = new World($("#coins"), $("#labels"), calm); world.sound = (k) => snd.play(k); world.ring = () => snd.toggle();
  world.go(F.scatter({}), { instant: true }); world.start();
  if (!window.IntersectionObserver) new ResizeObserver(() => { clearTimeout(lay.t); lay.t = setTimeout(() => p && lay(), 180); }).observe($("#desk"));
  thumb();
  $("#samples").replaceChildren(...SAMPLES.map((x) => { const b = put("button", "", x.name); b.onclick = () => { $("#brief").value = x.text; mark(); make(x.text); }; return b; }));
  const mark = () => [...$("#samples").children].forEach((b, i) => b.setAttribute("aria-pressed", $("#brief").value.trim() === SAMPLES[i].text));
  $("#brief").addEventListener("input", mark);
  $("#make").onclick = () => make($("#brief").value);
  $("#ask").onsubmit = (e) => { e.preventDefault(); say($("#msg").value); };
  let wait; const soon = (f) => { clearTimeout(wait); wait = setTimeout(f, 60); };
  $("#bud").oninput = (e) => { $("#budv").textContent = lakh(+e.target.value); soon(() => nudge({ budget: +e.target.value })); };
  $("#cau").oninput = (e) => soon(() => nudge({ caution: +e.target.value }));
  $("#strict").onchange = (e) => nudge({ must_match_topics: e.target.checked });
  $("#show").onclick = hindsight; $("#copy").onclick = copyPlan; $("#undo").onclick = $("#undo2").onclick = () => { approved = null; signature(); paint(); lay(); };
  $("#make").addEventListener("click", () => $("#briefbox").removeAttribute("open")); const start = (kept) => { $("#brief").value = kept?.brief || SAMPLES[0].text; mark(); make($("#brief").value); };
  window.claude?.hot?.snapshot?.(() => ({ brief: $("#brief").value }));
  window.claude?.hot?.ready ? window.claude.hot.ready(start) : start(window.claude?.hot?.data);
  T.connect().then((ok) => { if (ok && p) { $("#status").textContent = "Claude is connected and will read briefs and answer questions."; paint(); } });
  if (window.IntersectionObserver) tale = story(world, E, calm, () => p && lay());
  window.app = { E, T, world, get stage() { return world.stage; }, tale, say, change, now: api.now };
});
