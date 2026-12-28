// The way in: a few minutes of play that shows what each agent does, on real records, before the planner itself.
// Scroll sections run on scroll-craft by Nate Herk (MIT, vendor/scrollcraft.js). The coins, the games and the camera are ours.
import "./vendor/scrollcraft.js";
import LAB from "./lab.json" with { type: "json" };
import DECK from "../../deck/src/data.json" with { type: "json" };
import glyphs from "../../deck/src/glyphs.json" with { type: "json" };
import * as F from "../../deck/src/formations.js";
import { SAMPLES } from "./engine.js";
import { mostFollowed } from "../../shared/planner.js";
import { inr, pct, views } from "../../shared/format.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; }, btn = (cls, text, f) => { const b = el("button", cls, text); b.onclick = f; return b; };
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n))), empty = () => ({ p: new Float32Array(F.N * 3), r: new Float32Array(F.N * 3), s: new Float32Array(F.N).fill(1), c: new Uint8Array(F.N), own: new Array(F.N).fill("rest") });
const PLACES = [["hero", "Start"], ["try", "Spend it"], ["intel", "Guess the views"], ["trend", "Spot the craze"], ["fake", "Catch the fake"], ["proof", "The test"], ["tool", "The planner"], ["end", "Approve"]];

export function story(world, E, calm, on) {
  const wide = () => innerWidth > 860, right = () => (wide() ? [0.48, 0.1, 0.96, 0.95] : [0, 0.1, 0.94, 0.42]), S = {};
  /** How much of the table to show so that something w wide and h tall fits the space. */
  const fits = (h, w) => { const [l, t, r, b] = right(); return Math.max(h, w / (((r - l) * innerWidth) / ((b - t) * innerHeight))); }; let now = null, timer = 0;
  // ---------------------------------------------------------------- the score that follows you down
  const score = { you: 0, them: 0, had: new Set() };
  const point = (what, you, them) => { if (score.had.has(what)) return; score.had.add(what); score.you += you; score.them += them; $("#tally").hidden = false; $("#mine").textContent = score.you; $("#theirs").textContent = score.them; if (!calm) for (const [q, k] of [["#mine", you], ["#theirs", them]]) if (k) $(q).animate([{ transform: "translateY(-14px) scale(1.7)" }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.23,1,.32,1)" }); };
  const next = (id, text) => btn("main big", text, () => travel(id)), travel = (id) => document.getElementById(id).scrollIntoView({ behavior: calm ? "auto" : "smooth" });

  // ---------------------------------------------------------------- 1. the whole budget
  const rupee = F.fromPoints(glyphs.rupee, { h: 13.4, scale: 0.98 }), near = [[-4.6, 2.5, 25], [4.9, 2.9, 26], [6.1, -1.9, 25], [1.2, -3.0, 24], [-6.4, 3.8, 24], [2.6, 3.4, 23], [8.2, 1.2, 21], [-8.6, 1.6, 21], [5.2, -4.4, 20], [-2.0, 4.6, 20], [9.6, -3.2, 18], [-9.4, 5.2, 18]];
  near.forEach(([x, y, z], k) => { const i = F.N - 1 - k * 7; rupee.p.set([x, y, z], 3 * i); rupee.r.set([0.9 + k, 0.5 * k, k], 3 * i); });
  const loose = F.scatter({ w: 36, h: 24 }); for (let i = 0; i < F.N; i++) loose.c[i] = i % 11 ? F.DULL : F.BRASS;
  let act = ""; const heroAct = (k) => { const a = k < 0.6 ? "rupee" : "loose"; if (a !== act) { act = a; world.go(a === "rupee" ? rupee : loose, { order: "out", dur: 1.5, stagger: 0.9, lift: 6 }); } };
  S.hero = { field: "red", enter() { act = ""; world.label([]); heroAct(progress("hero")); }, frame(k) { heroAct(k); const w = wide(), a = { x: 0, y: 0, view: w ? 20 : 31, tilt: 0, sx: w ? 0.29 : -0.02, sy: w ? 0 : 0.19 }, b = { x: w ? 0 : 0, y: -3.4, view: w ? 13 : 24, tilt: 62, yaw: 22, sx: w ? 0.24 : 0, sy: w ? 0.02 : 0.24 }, c = { x: 2, y: 3, view: 17, tilt: 34, yaw: -20 }, e = (x) => x * x * (3 - 2 * x); k < 0.55 ? world.scrub(a, b, e(clamp(k / 0.5))) : world.scrub(b, c, e(clamp((k - 0.55) / 0.42))); } };
  const progress = (id) => { const s = document.getElementById(id), r = s.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)); };

  // ---------------------------------------------------------------- 2. you go first
  const s0 = E.start(SAMPLES[0].read), p0 = E.plan(s0), ours = E.outcome(p0).total, fit = E.C.map((c, i) => ({ price: c.p, followers: c.f, i })).filter((x) => !p0.fit[x.i].why), mf = mostFollowed(fit), famous = fit.map((x, k) => [E.C[x.i], Array.isArray(mf) ? mf[k] : mf.posts[k]]).filter((x) => x[1]), known = famous.reduce((a, [c, n]) => a + c.a[n - 1], 0);
  const deck = [...new Set([...p0.chosen.map((x) => x.id), ...famous.map(([c]) => c.id)])].sort(), mine = new Map(), C = (id) => E.C[E.at.get(id)]; let done = false;
  const spent = () => [...mine].reduce((a, [id, n]) => a + n * C(id).p, 0);
  const pour = (o) => world.piles([...mine].map(([id, n]) => ({ id, posts: n, price: C(id).p })), { left: 1e6 - spent(), box: right(), note: "still yours", ...o });
  function add(id, card) {
    const n = mine.get(id) || 0, c = C(id), big = [...mine.keys()].filter((x) => C(x).f >= 1e6).length;
    const no = n >= 3 ? "Three posts is the most from one creator." : (n + 1) * c.p > 350000 ? `${id} would get more than 35% of the budget.` : spent() + c.p > 1e6 ? `${id} costs ${inr(c.p)}, and you have ${inr(1e6 - spent())} left.` : !n && c.f >= 1e6 && big >= 2 ? "Only two creators with a million followers are allowed." : null;
    if (no) { $("#purse").textContent = no; if (!calm) card.animate([0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 260); return; }
    mine.set(id, n + 1); pour({ dur: 0.8 }); cards();
  }
  function cards() {
    $("#cards").replaceChildren(...deck.map((id) => {
      const c = C(id), n = mine.get(id) || 0, b = btn("", "", () => add(id, b)); b.append(el("b", "", id), el("span", "", `${short(c.f)} followers`), el("span", "", `usually ${short(c.u)} views`), el("span", "topic", E.topicsOf(c, 2).map((t) => t.n).join(", ")), el("strong", "", inr(c.p)), el("i", "dots", ...[0, 1, 2].map((k) => el("u", k < n ? "full" : ""))));
      b.setAttribute("aria-label", `Back ${id}: ${short(c.f)} followers, usually ${short(c.u)} views, ${inr(c.p)} a post. ${n} bought`); const w = el("div", `card${n ? " on" : ""}`, b); if (n) { const m = btn("less", "−", () => { n > 1 ? mine.set(id, n - 1) : mine.delete(id); pour({ dur: 0.8 }); cards(); }); m.setAttribute("aria-label", `Take one post back from ${id}`); w.append(m); } return w;
    }));
    const k = mine.size; $("#purse").textContent = k ? `${k} ${k === 1 ? "creator" : "creators"}. ${inr(1e6 - spent())} left.${k < 4 ? ` Back ${4 - k} more.` : ""}` : "Nothing spent yet."; $("#spend").disabled = k < 4;
  }
  function towers(list) { const sum = list.reduce((a, x) => a + x.v, 0) || 1, P = list.map((x, i) => ({ id: x.id, x: (i - (list.length - 1) / 2) * 5.2, y: 0, posts: Math.max(1, Math.round((x.v / sum) * 38)), coins: 25, c: x.c, s: 3.4 })), f = F.piles(P, { tall: 25, rest: { x: 0, y: -7.5, cols: 50, scale: 0.5 } }); f.own.forEach((o, j) => { if (o === "rest") { f.s[j] = 0.001; f.p.set([0, 0, 0.1], 3 * j); } }); world.aim({ y: 1.2, view: fits(12.5, 15.5), tilt: 50 }, right(), 1.1); world.go(f, { order: "random", dur: 1.4, stagger: 1, lift: 5, loud: 1 }); world.label(P.map((q, i) => ({ id: q.id, at: [q.x, q.y + 2.2, 2.6], text: list[i].text, sub: list[i].name })), 1500); }
  function reveal() {
    const got = [...mine].reduce((a, [id, n]) => a + C(id).a[n - 1], 0), top = Math.max(got, ours, known), best = [...mine].map(([id, n]) => [id, C(id).a[n - 1]]).sort((a, b) => b[1] - a[1])[0], L = [["You", got, "you"], ["Our plan", ours, "plan"], ["Famous names", known, ""]];
    done = true; point("try", got > ours ? 1 : 0, got > ours ? 0 : 1); const v = $("#verdict"); v.hidden = false; $("#cards").hidden = $("#till").hidden = $("#trybrief").hidden = true;
    v.replaceChildren(el("p", "call", got > ours ? "You beat the planner." : got > known ? "You beat the famous names, not the planner." : "The planner wins this one."), el("div", "race", ...L.map(([n, x, c]) => { const i = el("i", c); i.style.transform = `scaleX(${Math.max(0.004, x / top)})`; return el("div", "", el("span", "", n), el("em", "", i), el("b", "", views(x))); })),
      el("p", "", `Real views, earned in the 28 days after 1 September 2019. ${best && best[1] > 0.5 * got ? `Most of yours came from ${best[0]}. ` : ""}${mine.has("ST-1499") ? "ST-1499 crushes things under a car: huge numbers, and an odd friend for a headset. " : ""}One date proves little, so we tested five.`), el("p", "acts", next("intel", "How does it guess?"), btn("ghost", "Try again", () => { done = false; mine.clear(); v.hidden = true; $("#cards").hidden = $("#till").hidden = $("#trybrief").hidden = false; cards(); pour(); })));
    if (!calm) v.querySelectorAll(".race i").forEach((i, k) => i.animate([{ transform: "scaleX(0)" }, { transform: i.style.transform }], { duration: 1500, delay: 250 + k * 160, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" })); show();
  }
  const show = () => towers([{ id: "you", name: "You", v: [...mine].reduce((a, [id, n]) => a + C(id).a[n - 1], 0), c: F.PALE }, { id: "plan", name: "Our plan", v: ours, c: F.BRASS }, { id: "mf", name: "Famous names", v: known, c: F.DULL }].map((x) => ({ ...x, text: views(x.v) })));
  $("#clear").onclick = () => { mine.clear(); cards(); pour(); }; $("#spend").onclick = reveal; cards(); S.try = { field: "red", enter() { done ? show() : pour({ dur: 1.2 }); } };

  // ---------------------------------------------------------------- 3. guess the next video
  let round = 0, closer = 0; const LO = 2, HI = 7.7, where = (v) => 100 * clamp((Math.log10(Math.max(v, 1)) - LO) / (HI - LO)), posts = DECK.sample.map(([a, b, k]) => [a, b, k]);
  const cloud = () => { const lim = 3.2, u = (v) => clamp((v + lim) / (2 * lim)); world.aim({ view: fits(18.4, 17.4), tilt: 0, loose: 0 }, right()); world.go(F.plot(posts.map(([a, b, k]) => [u(a), u(b), k ? F.BRASS : F.INK]), { x0: -8, y0: -7.6, x1: 8, y1: 7.6, scale: 0.44 }), { order: "left", dur: 1.2 }); world.label([{ at: [-5.2, 7.9, 0], text: "What happened" }, { at: [6, -8.6, 0], text: "What we predicted" }]); };
  function guess() {
    const c = C(LAB.intel[round]), g = $("#guess"), r = el("input"); Object.assign(r, { type: "range", min: LO, max: HI, step: 0.01, value: Math.log10(c.u + 1) }); r.setAttribute("aria-label", "Your guess for the next video");
    const out = el("output", "big", ""), say = () => { out.textContent = `${views(Math.round(10 ** r.value))} views`; r.setAttribute("aria-valuetext", out.textContent); if (now === "intel") world.kick(null, 0.12); }; r.oninput = say; say();
    const bar = el("div", "scale", ...[100, 1e3, 1e4, 1e5, 1e6, 1e7].map((v) => { const t = el("span", "", short(v)); t.style.left = `${where(v)}%`; return t; }));
    const lock = btn("main big", "Lock it in", () => {
      const mineV = 10 ** r.value, a = c.a[0], dist = (v) => Math.abs(Math.log10(v + 1) - Math.log10(a + 1)), win = dist(mineV) < dist(c.e[0]), inn = a >= c.l[0] && a <= c.h[0]; closer += win ? 1 : -1; r.disabled = true; round++;
      const span = el("i", "range"), dot = el("b", "real"), me = el("b", "me"); span.style.left = `${where(c.l[0])}%`; span.style.width = `${where(c.h[0]) - where(c.l[0])}%`; dot.style.left = `${where(a)}%`; me.style.left = `${where(mineV)}%`; bar.append(span, me, dot);
      if (!calm) { span.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.23,1,.32,1)" }); dot.animate([{ transform: "translate(-50%,-90px)", opacity: 0 }, { transform: "translate(-50%,0)", opacity: 1 }], { duration: 620, delay: 650, easing: "cubic-bezier(.34,1.4,.64,1)", fill: "backwards" }); }
      if (round === 3) point("intel", closer > 0 ? 1 : 0, closer > 0 ? 0 : 1);
      lock.replaceWith(el("div", "told", el("p", "call", `It got ${views(a)}. ${win ? "You were closer." : "The agent was closer."}`), el("p", "", `Its range was ${views(c.l[0])} to ${views(c.h[0])}${inn ? ", and the video landed inside" : ", and the video landed outside. That happens about one time in five"}.`), el("p", "acts", round < LAB.intel.length ? btn(round < 3 ? "main big" : "ghost", "Another creator", guess) : null, round >= 3 ? next("trend", "Meet agent two") : null)));
      const f = F.strip([{ n: 785, c: F.BRASS }, { n: 215, c: F.INK }], { x0: -8, x1: 8, rows: 25, scale: 0.6, gap: 0.8 }); if (round === 1) { world.go(f, { order: "right", dur: 1.1 }); world.label([{ at: [-2, 6.2, 0], text: "785 of 1,000 test videos landed inside the range" }]); } else world.kick(null, 1.4);
    });
    g.replaceChildren(el("p", "who", el("b", "", c.id), ` ${short(c.f)} followers. Usually gets ${views(c.u)} views. Posts about ${E.topicsOf(c, 3).map((t) => t.n).join(", ") || "many things"}.`), out, r, bar, lock);
  }
  guess(); S.intel = { field: "paper", enter: cloud };

  // ---------------------------------------------------------------- 4. three stacks that will grow
  const bet = new Set(); let grown = false;
  const columns = (h, colour) => { const f = empty(), T = LAB.trend, sum = T.reduce((a, t) => a + h(t), 0), cols = 4, rows = Math.ceil(T.length / cols), dx = 4.6, dy = 4.9; let i = 0; const spots = []; T.forEach((t, k) => { const n = k === T.length - 1 ? F.N - i : Math.round((h(t) / sum) * F.N), x = ((k % cols) - (cols - 1) / 2) * dx, y = ((rows - 1) / 2 - Math.floor(k / cols)) * dy, at = [[0, 0.36], [-0.33, -0.2], [0.33, -0.2]]; for (let j = 0; j < n; j++, i++) { const [a, b] = at[j % 3]; f.p.set([x + a, y + b, (Math.floor(j / 3) + 0.5) * F.T], 3 * i); f.r.set([0, 0, j], 3 * i); f.c[i] = colour(t); f.own[i] = t.n; } spots.push([x, y, (n / 3) * F.T]); }); return { f, spots, rows, cols, dx, dy }; };
  function stacks(o) {
    const T = LAB.trend, q = columns((t) => (grown ? t.grew ** 1.6 : 1), (t) => (grown ? (t.top ? F.INK : F.DULL) : bet.has(t.n) ? F.HOT : F.BRASS)); world.aim({ y: 0.6, view: fits(16.5, 19), tilt: 46 }, right()); world.go(q.f, { map: world.stage.target?.own?.includes(T[0].n) ? world.stage.matchPiles(q.f) : null, dur: 1.1, stagger: 0.5, lift: 3.4, ...o });
    world.label(T.map((t, k) => ({ id: t.n, at: [q.spots[k][0], q.spots[k][1] - 0.75, 0], under: true, text: t.n, sub: grown ? `${t.grew >= 1 ? "+" : ""}${Math.round(100 * (t.grew - 1))}%${t.scout ? ", agent’s pick" : ""}` : "", cls: bet.has(t.n) ? "chosen" : "", name: `${t.n}${bet.has(t.n) ? ", chosen" : ""}`, press: () => choose(t.n) })), o?.quick ? 60 : 900); topicsPanel();
  }
  const choose = (n) => { if (grown) return; bet.has(n) ? bet.delete(n) : bet.size < 3 && bet.add(n); world.kick(n, 5); stacks({ quick: true }); };
  function topicsPanel() {
    const box = $("#topics"), hit = (f) => LAB.trend.filter(f).filter((t) => t.top).length;
    if (!grown) { const g = btn("main big", "Let four weeks pass", () => { grown = true; const you = hit((t) => bet.has(t.n)), sc = hit((t) => t.scout), n = LAB.trend.filter((t) => t.scout).length; point("trend", you / 3 >= sc / n ? 1 : 0, you / 3 > sc / n ? 0 : 1); stacks({ dur: 1.6, stagger: 1, lift: 5 }); }); g.disabled = bet.size < 3; box.replaceChildren(el("p", "call", bet.size ? `${[...bet].join(", ")}` : "Nothing chosen yet."), g); return; }
    const you = hit((t) => bet.has(t.n)), pk = LAB.trend.filter((t) => t.scout), sc = pk.filter((t) => t.top).length;
    box.replaceChildren(el("p", "call", `${you} of your 3 took off.`), el("p", "", `The blue stacks grew fastest: they ended among the top fifth of all topics. The agent had picked ${pk.length} of these twelve, and ${sc} took off. Over five test dates it got 5.8 of 10 right. Luck gets 2.`), el("p", "acts", next("fake", "Now catch a cheat"), btn("ghost", "Again", () => { grown = false; bet.clear(); stacks(); })));
  }
  topicsPanel(); S.trend = { field: "gold", enter: () => stacks({ order: "random" }) };

  // ---------------------------------------------------------------- 5. three records, one lie
  let case_ = 0, said = null; const rowY = (k) => 5.3 - k * 5.3;
  const records = () => { const R = LAB.auditor[case_], f = empty(), bad = said != null; let i = 0; R.records.forEach((r, k) => { const sv = [...r.v].sort((a, b) => a - b), lo = sv[Math.floor(sv.length * 0.02)], hi = sv[Math.ceil(sv.length * 0.98) - 1], lm = [...r.l].sort((a, b) => a - b)[r.l.length >> 1] || 1, span = r.day.at(-1) || 1, marks = new Set(r.mark || []); r.v.forEach((v, j) => { f.p.set([-9 + (18 * r.day[j]) / span, rowY(k) - 1.75 + 3.5 * clamp((v - lo) / (hi - lo || 1), -0.05, 1.1), 0.05 + (j % 5) * 0.03], 3 * i); f.r.set([0, 0, j], 3 * i); f.s[i] = clamp(0.5 * Math.sqrt((r.l[j] + 0.02) / (lm + 0.02)), 0.2, 0.78); f.c[i] = bad && marks.has(j) ? F.HOT : F.BRASS; f.own[i] = r.id; i++; }); }); const left = F.N - i; for (let j = 0; i < F.N; j++, i++) { const k = j % 3; f.p.set([-9.2 + (18.4 * Math.floor(j / 3)) / Math.ceil(left / 3), rowY(k) - 2.25, 0.03], 3 * i); f.s[i] = 0.22; f.c[i] = F.DULL; } return f; };
  function lineup(o) { const R = LAB.auditor[case_]; world.aim({ y: 0.1, view: fits(18, 19.6), tilt: 0, loose: 0 }, right()); world.go(records(), { order: "left", dur: 1.1, stagger: 0.9, ...o }); world.label(R.records.map((r, k) => ({ id: r.id, at: [-7.9, rowY(k) + 1.95, 0], text: r.id, sub: said != null ? `risk ${pct(r.risk)}` : "", cls: said === k ? "chosen" : "", name: `Accuse ${r.id}`, press: () => accuse(k) })), said != null ? 60 : 900); }
  function accuse(k) { if (said != null) return; said = k; const R = LAB.auditor[case_], top = R.records.map((r, i) => [r.risk, i]).sort((a, b) => b[0] - a[0])[0], them = top[0] >= 0.4 ? top[1] : -1; point(`fake${case_}`, k === R.tampered ? 1 : 0, them === R.tampered ? 1 : 0); if (k >= 0) world.kick(R.records[k].id, 5); setTimeout(() => lineup({ dur: 0.7 }), calm ? 0 : 420); panel(); }
  function panel() {
    const R = LAB.auditor[case_], box = $("#suspects"); $("#fakeask").textContent = case_ === 0 ? "Three real records, up to the plan date. Each coin is a video: higher means more views, smaller means fewer likes. We may have faked one." : case_ === 1 ? "Three more. A cheat can also delete the videos that did badly." : "Last three. Whom would you refuse to pay?";
    if (said == null) { box.replaceChildren(el("p", "acts pick", ...R.records.map((r, k) => btn("ghost", r.id, () => accuse(k))), btn("ghost", "Nobody", () => accuse(-1)))); return; }
    const right_ = said === R.tampered, t = R.records[R.tampered], top = [...R.records].sort((a, b) => b.risk - a.risk)[0], flagged = top.risk >= 0.4;
    const truth = R.kind === "burst" ? `We multiplied the views of ${t.mark.length === 2 ? "two" : t.mark.length} of ${t.id}’s videos by five.` : R.kind === "gap" ? `We deleted a third of ${t.id}’s history.` : "All three are untouched.";
    const agent = R.tampered < 0 ? (flagged ? `But our agent put ${top.id} at ${pct(top.risk)} risk, because of ${top.facts[0].replace("the longest silence lasted", "a silence of")}, and blocked them. We chose this case on purpose: it is the untouched creator our agent wrongly blocked in the final test.` : "Our agent agreed.") : flagged && top.id === t.id ? `Our agent caught it at ${pct(top.risk)} risk: ${top.facts[0]}.` : `Our agent missed it. In the brief’s own test it catches 8.5 of 10 fakes, and about 6 in 10 of this kind.`;
    box.replaceChildren(el("p", "call", right_ ? "You got it right." : said < 0 ? "One of them was fake." : R.tampered < 0 ? "Nobody lied this time." : "That one was untouched."), el("p", "", `${truth} ${agent}`), el("p", "acts", case_ < 2 ? btn("main big", "Next three", () => { case_++; said = null; panel(); lineup(); }) : next("proof", "Did all this work?")));
  }
  panel(); S.fake = { field: "night", enter: () => lineup() };

  // ---------------------------------------------------------------- 6. what the test said
  let half = -1; S.proof = { field: "paper", enter() { half = -1; world.label([]); }, frame(k) { const h = k < 0.5 ? 0 : 1; if (h === half) return; half = h; if (!h) { world.aim({ view: fits(18, 18.4), tilt: 0, loose: 0 }, right()); world.go(F.strip([{ n: 200, c: F.HOT }, { n: 800, c: F.BRASS }], { x0: -8.5, x1: 8.5, rows: 25, scale: 0.62, gap: 0.7 }), { order: "left" }); world.label([{ at: [-7, 6.2, 0], text: "error removed" }]); } else towers([{ id: "a", name: "Our picks", v: 9.1, text: "9.1 million", c: F.BRASS }, { id: "b", name: "Famous picks", v: 1.4, text: "1.4 million", c: F.DULL }]); } };
  S.tool = { field: "red", enter: () => on("tool") }; S.sign = { field: "red", enter: () => on("sign") };

  // ---------------------------------------------------------------- which scene is on
  const parts = PLACES.map(([id]) => document.getElementById(id));
  function enter(name, at) { if (name === now) return; now = name; parts.forEach((s) => s.classList.toggle("on", s.dataset.scene === name)); document.body.dataset.ground = S[name].field; document.body.classList.toggle("in-tool", name === "tool"); world.field(S[name].field, at); clearTimeout(timer); timer = setTimeout(() => now === name && S[name].enter(), calm ? 0 : 130); }
  let lastY = scrollY, still = 0;
  function look() {
    const mid = innerHeight * 0.5, s = parts.find((x) => { const r = x.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; }) || parts[0]; enter(s.dataset.scene, { x: 0.5, y: scrollY >= lastY ? 1 : 0 });
    world.covered = now === "tool" && $("#page").getBoundingClientRect().top < 70; document.body.classList.toggle("covered", world.covered); const v = Math.abs(scrollY - lastY); lastY = scrollY; if (v > 70 && performance.now() - still > 260) { still = performance.now(); world.kick(null, Math.min(1.6, v / 160)); } rail();
  }
  world.before = () => { if (S[now]?.frame) S[now].frame(progress(now === "sign" ? "end" : now)); };
  // ---------------------------------------------------------------- the rail: drag the coin to travel
  const track = $("#track"), head = $("#playhead"), links = PLACES.map(([id, name]) => { const a = el("a", "", el("span", "", name)); a.href = `#${id}`; a.onclick = (e) => { e.preventDefault(); travel(id); history.replaceState?.(null, "", id === "hero" ? "#top" : `#${id}`); }; return a; }); $("#rail").append(...links);
  const tops = () => parts.map((p) => p.getBoundingClientRect().top + scrollY), last = () => document.documentElement.scrollHeight - innerHeight;
  function rail() { const t = tops(); t.push(last()); let k = t.findLastIndex((y, i) => i < parts.length && y <= scrollY + 2); k = Math.max(0, k); const a = t[k], b = Math.max(a + 1, t[k + 1]), u = Math.min(1, (k + (k === parts.length - 1 ? 0 : clamp((scrollY - a) / (b - a)))) / (parts.length - 1)); $("#rail").style.setProperty("--u", u.toFixed(4)); links.forEach((l, i) => (i === k ? l.setAttribute("aria-current", "true") : l.removeAttribute("aria-current"))); }
  const drag = (e) => { const r = track.getBoundingClientRect(), u = clamp((e.clientY - r.top) / r.height) * (parts.length - 1), i = Math.min(parts.length - 2, Math.floor(u)), t = tops(); scrollTo({ top: t[i] + (t[i + 1] - t[i]) * (u - i), behavior: "instant" }); };
  let held = false; $("#rail").addEventListener("pointerdown", (e) => { if (e.target.closest("a")) return; held = true; drag(e); e.preventDefault(); }); addEventListener("pointermove", (e) => held && drag(e)); addEventListener("pointerup", () => (held = false)); addEventListener("pointercancel", () => (held = false));
  // ---------------------------------------------------------------- touch the table anywhere
  addEventListener("pointerdown", (e) => { if (!world.covered && !e.target.closest("button,a,input,textarea,label,summary,#side,#page,#rail")) world.splash(e.clientX, e.clientY); });
  $$("[data-go]").forEach((b) => (b.onclick = () => travel(b.dataset.go))); $("#skip").onclick = (e) => { e.preventDefault(); travel("tool"); };
  const sc = window.ScrollCraft.mount(document); addEventListener("scroll", look, { passive: true }); let rs = 0; addEventListener("resize", () => { clearTimeout(rs); rs = setTimeout(() => { sc.layout(); look(); if (now) { half = -1; act = ""; S[now].enter(); } }, 220); }); look();
  return { scenes: S, get now() { return now; }, score, travel, enter: () => S[now]?.enter(), box: right };
}
