// Every page but the planner: what is said, which coins say it, and how one page turns into the next.
// Scroll pages run on scroll-craft by Nate Herk (MIT, vendor/scrollcraft.js). The coins, the games, the camera and the page turns are ours.
import "./vendor/scrollcraft.js";
import LAB from "./lab.json" with { type: "json" };
import FACT from "./facts.json" with { type: "json" };
import NUMBER from "./number.json" with { type: "json" };
import DECK from "../../deck/src/data.json" with { type: "json" };
import * as F from "../../deck/src/formations.js";
import { SAMPLES } from "./engine.js";
import { GROUND } from "./world.js";
import { mostFollowed } from "../../shared/planner.js";
import { inr, pct, views } from "../../shared/format.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)], clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), smooth = (x) => { x = clamp(x); return x * x * (3 - 2 * x); };
const el = (tag, cls, ...kids) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k) => k != null)); return e; }, btn = (cls, text, f) => { const b = el("button", cls, text); b.onclick = f; return b; }, link = (cls, text, to) => { const a = el("a", cls, text); a.href = to === "home" ? "#/" : `#/${to}`; return a; };
const short = (n) => (n >= 1e6 ? `${+(n / 1e6).toFixed(1)}m` : n >= 1e3 ? `${Math.round(n / 1e3)}k` : String(Math.round(n))), empty = () => ({ p: new Float32Array(F.N * 3), r: new Float32Array(F.N * 3), s: new Float32Array(F.N).fill(1), c: new Uint8Array(F.N), own: new Array(F.N).fill("rest") }), indian = (n) => inr(n).slice(1);
const plan = (E) => E.plan(E.start(SAMPLES[0].read));
const PAGES = [["home", "Start", "pink"], ["play", "Play", "blue"], ["agents", "The agents", "lavender"], ["results", "Results", "green"], ["method", "How it works", "yellow"], ["planner", "Planner", "stone"], ["approve", "Approve", "pink"]], LINKS = ["play", "agents", "results", "method", "planner"];

export function story(world, E, calm, layPlan) {
  const wide = () => innerWidth > 860, right = () => (wide() ? [0.45, 0.09, 0.99, 0.97] : [0.02, 0.09, 0.98, 0.42]), playBox = () => (wide() ? [0.38, 0.1, 0.98, innerHeight < 780 ? 0.6 : 0.66] : [0.02, 0.26, 0.98, 0.56]), S = {}, A = {};
  /** How much of the table to show so that something w wide and h tall fits the space. */
  const fits = (h, w) => { const [l, t, r, b] = right(); return Math.max(h, w / (((r - l) * innerWidth) / ((b - t) * innerHeight))); }; let now = null, scene = null, timer = 0, craft = null;
  const tell = (box) => { const e = box.querySelector(".call, .big"); if (e) { e.tabIndex = -1; e.focus({ preventScroll: true }); } };
  const next = (id, text) => link("main", text, id), down = (id, text) => btn("main", text, () => $(`[data-scene=${id}]`).scrollIntoView({ behavior: calm ? "auto" : "smooth" }));

  // ---------------------------------------------------------------- pages that are told by scrolling
  // Each beat is one sentence and one arrangement of the coins. The camera glides between beats with the wheel.
  const FULL = [0.02, 0.09, 0.98, 0.98], side = () => (wide() ? [0.485, 0.09, 1, 0.98] : [0.03, 0.08, 0.97, 0.5]), plan0 = () => { const f = F.piles(E.plan(E.start(SAMPLES[0].read)).chosen.map((x, k) => ({ id: x.id, x: [-5.2, 0, 5.2][k % 3] * 0.92, y: 5.4 - Math.floor(k / 3) * 5.2, posts: x.posts, coins: (E.C[x.i].p) / 1000 })), { rest: { x: 5.2, y: -5.2 } }); return f; };
  function told(id, beats, tail) {
    const n = beats.length, P = $(`#p-${id}`), hold = el("div", "hold"), act = el("div", "act", hold); act.dataset.scAct = "pin"; act.dataset.scSpan = String(n * 1.05); hold.dataset.scStage = "";
    const said = beats.map((b, i) => { const k = el("div", `beat ${b.cls || ""}`, ...b.words()); k.dataset.scCue = `${(i / n).toFixed(4)} ${((i + 1) / n).toFixed(4)} ${i ? 0.24 : 0} ${i === n - 1 ? 0 : 0.2}`; if (i === 0) k.classList.add("first"); return k; }); hold.append(...said); P.append(act); if (tail) P.append(tail);
    const place = (b) => world.pose(b.pose(), (b.box || side)()), way = { shapes: null, go: beats.map((b) => b.go), on: -1 }; let at = 0, last = 0, tag = -1, landed = false;
    const which = () => { const r = act.getBoundingClientRect(); return clamp(-r.top / Math.max(1, r.height - innerHeight)) * n; }, light = (i) => said.forEach((x, j) => { x.classList.toggle("lit", j === i); x.inert = j !== i; });          // only what can be seen can be reached
    S[id] = { light: () => light(Math.min(n - 1, Math.floor(which()))), field: PAGES.find((p) => p[0] === id)[2],
      enter() { world.tone.to(beats[Math.min(n - 1, Math.floor(which()))].tone); way.shapes ||= beats.map((b) => b.coins()); way.stage = null; way.on = -1; tag = -1; landed = false; at = which(); world.label([]); const i = Math.min(n - 1, Math.floor(at)); world.go(way.shapes[i], { order: "random", dur: 1.2, stagger: 0.6, lift: 5, ...beats[i].go }); this.first = i; },
      // everything follows the wheel: the coins, the camera, the bars and the lists
      frame() {
        const now = performance.now(), dt = Math.min(0.1, (now - last) / 1000); last = now; const f = which(); at += (f - at) * (calm ? 1 : 1 - Math.exp(-dt * 10)); if (Math.abs(f - at) < 0.0004) at = f;
        const i = Math.min(n - 1, Math.floor(at)), e = clamp(at - i), k = i === n - 1 ? 0 : smooth((e - 0.34) / 0.66), s = world.stage;
        said.forEach((x, j) => { const v = clamp(at - j + (j ? 0 : 0.3)).toFixed(3); if (x._e !== v) { x._e = v; x.style.setProperty("--e", v); } });
        landed ||= !s.place || s.clock > s.busyUntil || Math.abs(at - this.first) > 0.5;
        if (landed && s.place) { if (way.stage !== s && this.first) { way.stage = s; way.on = -1; way.slots = [Array.from(s.match.call({ now: { p: new Float32Array(3 * F.N) } }, way.shapes[0]))]; } i === n - 1 ? world.tie(way, n - 2, 1) : world.tie(way, i, k); }
        const t = e < 0.42 ? i : -1; if (t !== tag) { tag = t; world.label(t >= 0 && beats[t].tags ? beats[t].tags() : [], 250); }
        world.tone.tie(beats[i].tone, beats[Math.min(n - 1, i + 1)].tone, k); world.chase(place(beats[i]), place(beats[Math.min(n - 1, i + 1)]), k); }, redo() { way.shapes = null; } };
  }
  const say = (text) => el("h2", "say", text), p = (text) => el("p", "", text), fig = (num, rest) => el("h2", "say", el("span", "fig", num), rest);
  const lettering = () => (wide() ? F.fromPoints(NUMBER.wide, { h: 6.3, scale: 0.66, jitter: 0.3 }) : F.fromPoints(NUMBER.tall, { h: 7, scale: 0.72, jitter: 0.3 })), rings = () => F.rings([{ x: -5.6, y: 3.4 }, { x: 5.6, y: 3.4 }, { x: 0, y: -4.6 }], { r: 3.1, core: { x: 0, y: 0.7, n: 100 } }), share = (n, c = F.INK) => F.strip([{ n, c }, { n: 1000 - n, c: F.BRASS }], { x0: -8.5, x1: 8.5, rows: 25, scale: 0.64, gap: 0.8 });

  /** Ten stacks of a hundred coins, k of them gold: the last one only in part. */
  function ten(k) { const f = empty(); for (let i = 0; i < F.N; i++) { const s = Math.floor(i / 100), j = i % 100, a = j % 5, x = (s % 5 - 2) * 3.5 + [0, -0.33, 0.33, -0.33, 0.33][a], y = (s < 5 ? 2.6 : -2.6) + [0, 0.4, 0.4, -0.4, -0.4][a], h = Math.floor(j / 5); f.p.set([x, y, (h + 0.5) * F.T], 3 * i); f.r.set([0, 0, i], 3 * i); f.c[i] = s + (h + 1) / 20 <= k + 1e-6 ? F.BRASS : F.DULL; } return f; }

  /** Bars that grow as you scroll. rows: [name, value, text, ours?] */
  const bars = (rows) => { const top = Math.max(...rows.map((r) => r[1])); return el("div", "bars", ...rows.map(([name, v, text, own], i) => { const b = el("i", own ? "own" : ""); b.style.setProperty("--v", (v / top).toFixed(4)); const r = el("div", "", el("span", "", name), el("em", "", b), el("b", "", text)); r.style.setProperty("--i", i); return r; })); };
  const steps = (rows) => el("ol", "steps", ...rows.map(([a, b, c], i) => { const r = el("li", "", el("b", "", a), el("span", "", b), c ? el("strong", "", c) : null); r.style.setProperty("--i", i); return r; }));
  const P1 = plan(E), people = [...E.C].filter((c) => c.a).sort((a, b) => a.id < b.id ? -1 : 1), some = Array.from({ length: 16 }, (_, i) => people[Math.floor((i + 0.5) * people.length / 16)]);
  const ticker = () => { const line = () => el("span", "", ...some.map((c) => el("u", "", el("b", "", c.id), ` ${short(c.f)} followers, ${inr(c.p)} a post`))), t = el("div", "ticker", el("div", "", line(), line())); t.setAttribute("aria-hidden", "true"); return t; };
  const strip = () => { const s = el("div", "pan", el("div", "", ...some.map((c) => { const q = E.topicsOf(c, 2).map((t) => t.n).join(", "); return el("article", "", el("b", "", c.id), el("span", "", `${short(c.f)} followers`), el("span", "", `usually ${short(c.u)} views`), el("span", "quiet", q || "many topics"), el("strong", "", inr(c.p))); }))); return s; };

  // ---------------------------------------------------------------- home
  const hello = el("h1", "say", el("span", "sr", "₹10,00,000. "), "Who gets it?"), sound = btn("hint", "Coin sounds: off", () => { sound.textContent = `Coin sounds: ${world.ring() ? "on" : "off"}`; });
  const door = (id, name, line, coin) => { const a = link("", "", id); a.style.background = `var(--${PAGES.find((q) => q[0] === id)[2]})`; a.style.color = id === "results" ? "var(--white)" : "var(--ink)"; a.append(el("b", "", name), el("span", "", line)); a.insertAdjacentHTML("afterbegin", coin); return a; };
  /** A page's own coins as a one-colour halftone: list of [x, y, radius] in a box 100 wide and 130 tall. */
  const dots = (list) => `<svg viewBox="0 0 100 130" aria-hidden="true" fill="currentColor">${list.map(([x, y, r]) => `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(2)}"/>`).join("")}</svg>`, grid = (cols, rows, keep) => { const o = [], d = 100 / cols; for (let b = 0; b < rows; b++) for (let a = 0; a < cols; a++) { const r = keep((a + 0.5) / cols, (b + 0.5) / rows, a, b); if (r > 0) o.push([(a + 0.5) * d, (b + 0.5) * d, r * d * 0.46]); } return o; };
  const art = {
    play: dots(grid(15, 19, (x, y) => { const c = Math.hypot((x - 0.5) * 1, (y - 0.5) * 1.27); return clamp(1.15 - c * 1.35, 0.12, 1); })),                               // one coin catching the light
    agents: dots([[50, 26], [27, 78], [73, 78]].flatMap(([cx, cy]) => [23, 17.6, 12.2].flatMap((R, k) => Array.from({ length: 22 - k * 5 }, (_, i) => { const a = (i / (22 - k * 5)) * 6.2832 + k; return [cx + R * Math.cos(a), cy + R * Math.sin(a), 2.5]; })))),   // three rings of coins
    results: dots(grid(15, 19, (x, y, a, b) => (18 - b < [5, 8, 7, 12, 18][Math.floor(a / 3)] && a % 3 < 2 ? 1 : 0))),                                                       // stacks that grow
    method: dots(grid(15, 19, (x, y, a, b) => (b < 13 ? 0.95 : b === 13 || b === 16 ? 0 : b < 16 ? 0.55 : 0.28))) };                                                          // years, practice weeks, test weeks
  const doors = el("div", "", door("play", "Play", "Spend the budget yourself. See who really earned.", art.play), door("agents", "Agents", "Three quick games against the machines.", art.agents), door("results", "Results", "What the test showed, and what it did not.", art.results), door("method", "How", "Where the data came from and how it works.", art.method)); doors.id = "doors";
  told("home", [
    { tone: "shine", cls: "hero", box: () => (wide() ? [0.035, 0.11, 0.965, 0.6] : [0.045, 0.1, 0.955, 0.68]), pose: () => (wide() ? { size: [31, 7] } : { size: [11.9, 14.4], y: 0.2 }), coins: lettering, go: { order: "left", dur: 1.5, stagger: 1.1, lift: 9 }, words: () => [el("div", "row2 enter", hello, el("p", "acts", next("play", "Spend it"), link("plain", "Open the planner", "planner"))), ticker(), sound] },
    { tone: "crowd", box: () => FULL, pose: () => ({ size: [17, 9], tilt: 58, yaw: -16, y: -1 }), coins: () => F.scatter({ y: 10.6, w: 50, h: 22, seed: 4 }), go: { order: "out", lift: 8 }, words: () => [say("1,409 creators to choose from"), strip()] },
    { tone: "rings", cls: "half mid", pose: () => ({ size: [18, 17], tilt: 24 }), coins: rings, words: () => [say("Three agents check every one"), steps([["Influencer Intel", "predicts the views, with a low and a high", `${FACT.error_cut}% less error`], ["Trend Scout", "finds the topics about to grow", `${FACT.topics} of 10 right`], ["Campaign Auditor", "spots records that were tampered with", `${FACT.caught} of 10 caught`]])] },
    { tone: "bars", cls: "half mid", pose: () => ({ size: [14.6, 15.5], tilt: 44, y: 0.2 }), coins: plan0, go: { order: "near" }, words: () => [say("One plan. Every rupee explained"), bars(P1.chosen.map((x) => [x.id, x.amount, inr(x.amount), true]))] },
    { tone: "thumb", cls: "half mid", pose: () => ({ size: [12, 17] }), coins: () => F.thumbprint({ h: 16, scale: 0.68 }), words: () => [say("Nobody is paid until you say so"), p("Question any pick. Change any limit. Then hold your thumb to approve."), el("p", "acts", next("planner", "Make a plan"))] },
  ], doors);

  // ---------------------------------------------------------------- results
  told("results", [
    { tone: "swirl", cls: "half mid", pose: () => ({ size: [17.6, 12] }), coins: () => share(10 * FACT.error_cut), words: () => { const h = el("h1", "say", el("span", "fig", `${FACT.error_cut}%`), "less error"); h.classList.add("enter"); return [h, p(`Than assuming a creator’s usual result, over ${indian(FACT.later_posts)} later posts the models had never seen.`), bars([["Usual result", FACT.error_usual, String(FACT.error_usual)], ["Our agent", FACT.error_ours, String(FACT.error_ours), true]])]; } },
    { tone: "bars", cls: "half mid", pose: () => ({ size: [14, 13], tilt: 50, y: 1.2 }), coins: () => towersOf([{ v: FACT.ours_rest, c: F.BRASS }, { v: FACT.famous_rest, c: F.DULL }]), go: { stagger: 1 }, tags: () => [{ at: [-2.6, 2.4, 2.6], text: `${FACT.ours_rest} million`, sub: "Our picks" }, { at: [2.6, 2.4, 2.6], text: `${FACT.famous_rest} million`, sub: "Famous picks" }], words: () => [say("More views than the famous names"), p("Counting only the creators the two plans do not share, over five test dates."), bars([["Famous names", FACT.famous_rest, `${FACT.famous_rest} million`], ["Our picks", FACT.ours_rest, `${FACT.ours_rest} million`, true]])] },
    { tone: "rays", cls: "half mid", pose: () => ({ size: [18, 11], tilt: 48, y: 0.6 }), coins: () => ten(FACT.topics), words: () => [fig(`${FACT.topics}`, "of 10 crazes called right"), bars([["Luck", 2, "2.0"], ["Last month’s list", FACT.topics_last_month, String(FACT.topics_last_month)], ["Trend Scout", FACT.topics, String(FACT.topics), true]])] },
    { tone: "swirl", cls: "half mid", pose: () => ({ size: [17, 17], tilt: 40 }), coins: () => { const f = F.heap({ spread: 0.44 }), q = F.rng(7), bad = Math.round(10 * FACT.lost); for (let k = 0; k < bad; k++) { const i = Math.floor(q() * F.N * 0.55) + Math.floor(F.N * 0.42); f.c[Math.min(F.N - 1, i)] = F.HOT; } return f; }, words: () => [fig(`${FACT.lost}%`, "lost to fakes"), p("We faked one creator in five ourselves, in 100 test plans."), bars([["No agents", FACT.lost_no_agents, `${FACT.lost_no_agents}%`], ["All three agents", FACT.lost, `${FACT.lost}%`, true]])] },
    { tone: "shine", cls: "half mid", pose: () => ({ size: [19, 19], tilt: 32 }), coins: () => F.heap({ spread: 0.5 }), words: () => [fig(`${FACT.points} of ${FACT.of}`, "automatic points"), p("Scored by our own script, using the brief’s table. Judges give the rest.")] },
    { tone: "rain", box: () => [0, 0, 1, 1], pose: () => ({ size: [wide() ? 32 : 8, 18] }), coins: () => F.drift({ top: -6.6 }), cls: "mid", words: () => [say("What we cannot claim"), el("div", "trio", p("The agents did not earn more views than our own plain planner."), p("The Auditor knows the tricks we showed it, and misses most others."), p("Leave out one viral star, and our picks earned half of what we forecast.")), el("p", "acts", next("planner", "Try the planner"))] },
  ]);
  function towersOf(list) { const sum = list.reduce((a, x) => a + x.v, 0) || 1, P = list.map((x, i) => ({ id: x.id || i, x: (i - (list.length - 1) / 2) * 5.2, y: 0, posts: Math.max(1, Math.round((x.v / sum) * 38)), coins: 25, c: x.c, s: 3.4 })), f = F.piles(P, { tall: 25, rest: { x: 0, y: -7.5, cols: 50, scale: 0.5 } }); f.own.forEach((o, j) => { if (o === "rest") { f.s[j] = 0.001; f.p.set([0, 0, 0.1], 3 * j); } }); return f; }

  // ---------------------------------------------------------------- how it works
  const w = FACT.windows, all = w.training + w.tuning + w.final_test, a1 = Math.round((1000 * w.tuning) / all), a2 = Math.round((1000 * w.final_test) / all);
  told("method", [
    { tone: "crowd", cls: "half mid", pose: () => ({ size: [17, 17], tilt: 40, yaw: 10 }), coins: () => { const f = F.scatter({ w: 19, h: 19, seed: 9, scale: 0.72 }); f.c.fill(F.PALE); return f; }, words: () => { const h = el("h1", "say", "Real posts. Real dates"); h.classList.add("enter"); return [h, p(`${indian(FACT.posts)} public YouTube posts by ${indian(FACT.creators)} creators, 2016 to 2019. Creators appear only as codes.`)]; } },
    { tone: "weeks", cls: "half mid", pose: () => ({ size: [18, 12] }), coins: () => F.strip([{ n: 1000 - a1 - a2, c: F.PALE }, { n: a1, c: F.INK }, { n: a2, c: F.HOT }], { x0: -8.6, x1: 8.6, rows: 25, scale: 0.6, gap: 0.6 }), words: () => [say("Learn. Practise. Then one test"), p("White is the years they learned from. Blue is eight weeks of practice. Pink is eight weeks kept locked until the end.")] },
    { tone: "rings", cls: "half mid", pose: () => ({ size: [18, 17], tilt: 24 }), coins: rings, words: () => [say("Three agents, trained from scratch"), steps([["Influencer Intel", "67 clues about each post"], ["Trend Scout", "320 topics, week by week"], ["Campaign Auditor", "bursts, gaps and swapped posts"]])] },
    { tone: "bars", cls: "half mid", pose: () => ({ size: [14.6, 15.5], tilt: 44, y: 0.2 }), coins: plan0, words: () => [say("A planner that keeps the rules"), steps([["₹10,00,000", "is all it may spend"], ["At least 4", "creators in every plan"], ["At most 35%", "of the money on one of them"], ["At most 2", "with a million followers"], ["At most 3", "posts from each"]])] },
    { tone: "swirl", cls: "half mid", pose: () => ({ size: [13, 15], tilt: 18 }), coins: () => F.heap({ spread: 0.5 }), words: () => [say("Claude does the talking"), p("It reads your brief, settles doubts and answers questions. It never makes a forecast.")] },
    { tone: "rain", cls: "mid", box: () => [0, 0, 1, 1], pose: () => ({ size: [wide() ? 32 : 8, 18] }), coins: () => F.drift({ top: -6.6 }), words: () => [say("Know the limits"), p("YouTube only, in English, up to 2019. Only creators who lasted. We know nothing about who was watching."), p("Data: YouNiverse, CC BY 4.0. Scrolling: scroll-craft, MIT."), el("p", "acts", next("planner", "Open the planner"))] },
  ]);

  // ---------------------------------------------------------------- play
  const s0 = E.start(SAMPLES[0].read), p0 = E.plan(s0), ours = E.outcome(p0).total, fit = E.C.map((c, i) => ({ price: c.p, followers: c.f, i })).filter((x) => !p0.fit[x.i].why), mf = mostFollowed(fit), famous = fit.map((x, k) => [E.C[x.i], Array.isArray(mf) ? mf[k] : mf.posts[k]]).filter((x) => x[1]), known = famous.reduce((a, [c, n]) => a + c.a[n - 1], 0);
  // eight to choose from: the plan's five largest buys and the three most famous creators it left out
  const plan5 = p0.chosen.slice(0, 5).map((x) => x.id), deck = [...plan5, ...E.C.filter((c) => famous.some(([f]) => f === c) && !plan5.includes(c.id)).map((c) => c.id), ...p0.chosen.slice(5).map((x) => x.id)].slice(0, 8).sort(), mine = new Map(), C = (id) => E.C[E.at.get(id)]; let done = false;
  const spent = () => [...mine].reduce((a, [id, n]) => a + n * C(id).p, 0);
  const pour = (o) => world.piles([...mine].map(([id, n]) => ({ id, posts: n, price: C(id).p })), { left: 1e6 - spent(), box: playBox(), note: "still yours", ...o });
  function add(id, card) {
    const n = mine.get(id) || 0, c = C(id), big = [...mine.keys()].filter((x) => C(x).f >= 1e6).length;
    const no = n >= 3 ? "Three posts is the most from one creator." : (n + 1) * c.p > 350000 ? `${id} would get more than 35% of the budget.` : spent() + c.p > 1e6 ? `${id} costs ${inr(c.p)}, and you have ${inr(1e6 - spent())} left.` : !n && c.f >= 1e6 && big >= 2 ? "Only two creators with a million followers are allowed." : null;
    if (no) { $("#purse").textContent = no; if (!calm) card.animate([0, -7, 6, -4, 0].map((x) => ({ transform: `translateX(${x}px)` })), 260); return; }
    mine.set(id, n + 1); pour({ dur: 0.8 }); cards();
  }
  function cards() {
    const was = document.activeElement?.dataset?.id;
    $("#cards").replaceChildren(...deck.map((id) => {
      const c = C(id), n = mine.get(id) || 0, b = btn("", "", () => add(id, b)); b.dataset.id = id; b.append(el("b", "", id), el("span", "", `${short(c.f)} followers`), el("span", "", `usually ${short(c.u)}`), el("strong", "", inr(c.p)), el("i", "dots", ...[0, 1, 2].map((k) => el("u", k < n ? "full" : ""))));
      b.setAttribute("aria-label", `Back ${id}: ${short(c.f)} followers, usually ${short(c.u)} views, ${inr(c.p)} a post. ${n} bought`); const w = el("div", `card${n ? " on" : ""}`, b); if (n) { const m = btn("less", "−", () => { n > 1 ? mine.set(id, n - 1) : mine.delete(id); pour({ dur: 0.8 }); cards(); }); m.setAttribute("aria-label", `Take one post back from ${id}`); w.append(m); } return w;
    }));
    const k = mine.size; $("#purse").textContent = k ? `${k} ${k === 1 ? "creator" : "creators"}. ${inr(1e6 - spent())} left.${k < 4 ? ` Back ${4 - k} more.` : ""}` : "Nothing spent yet."; $("#spend").disabled = k < 4; if (was) $(`#cards [data-id="${was}"]`)?.focus({ preventScroll: true });
  }
  function towers(list) { const sum = list.reduce((a, x) => a + x.v, 0) || 1, P = list.map((x, i) => ({ id: x.id, x: (i - (list.length - 1) / 2) * 5.2, y: 0, posts: Math.max(1, Math.round((x.v / sum) * 38)), coins: 25, c: x.c, s: 3.4 })), f = F.piles(P, { tall: 25, rest: { x: 0, y: -7.5, cols: 50, scale: 0.5 } }); f.own.forEach((o, j) => { if (o === "rest") { f.s[j] = 0.001; f.p.set([0, 0, 0.1], 3 * j); } }); world.aim({ y: 1.2, view: fits(12.5, 15.5), tilt: 50 }, right(), 1.1); world.go(f, { order: "random", dur: 1.4, stagger: 1, lift: 5, loud: 1 }); world.label(P.map((q, i) => ({ id: q.id, at: [q.x, q.y + 2.2, 2.6], text: list[i].text, sub: list[i].name })), 1500); }
  function reveal() {
    const got = [...mine].reduce((a, [id, n]) => a + C(id).a[n - 1], 0), top = Math.max(got, ours, known), best = [...mine].map(([id, n]) => [id, C(id).a[n - 1]]).sort((a, b) => b[1] - a[1])[0], L = [["You", got, "you"], ["Our plan", ours, "plan"], ["Famous names", known, ""]];
    done = true; const v = $("#verdict"); v.hidden = false; $("#cards").hidden = $("#till").hidden = $(".head").hidden = true;
    v.replaceChildren(el("h2", "big", got > ours ? "You beat the planner." : got > known ? "You beat the famous names, not the planner." : "The planner wins this one."), el("div", "race", ...L.map(([n, x, c]) => { const i = el("i", c); i.style.transform = `scaleX(${Math.max(0.004, x / top)})`; return el("div", "", el("span", "", n), el("em", "", i), el("b", "", views(x))); })),
      el("p", "", `Real views from the 28 days after 1 September 2019. ${best && best[1] > 0.5 * got ? `Most of yours came from ${best[0]}. ` : ""}${mine.has("ST-1499") ? "ST-1499 crushes things under a car: huge numbers, and an odd friend for a headset. " : ""}One date proves little, so we tested five.`), el("p", "acts", next("agents", "Meet the agents"), btn("ghost", "Try again", () => { done = false; mine.clear(); v.hidden = true; $("#cards").hidden = $("#till").hidden = $(".head").hidden = false; cards(); pour(); })));
    if (!calm) v.querySelectorAll(".race i").forEach((i, k) => i.animate([{ transform: "scaleX(0)" }, { transform: i.style.transform }], { duration: 1500, delay: 250 + k * 160, easing: "cubic-bezier(.23,1,.32,1)", fill: "backwards" })); tally(); tell(v);
  }
  const tally = () => towers([{ id: "you", name: "You", v: [...mine].reduce((a, [id, n]) => a + C(id).a[n - 1], 0), c: F.PALE }, { id: "plan", name: "Our plan", v: ours, c: F.BRASS }, { id: "mf", name: "Famous names", v: known, c: F.DULL }].map((x) => ({ ...x, text: views(x.v) })));
  $("#clear").onclick = () => { mine.clear(); cards(); pour(); }; $("#spend").onclick = reveal; cards(); S.play = { field: "blue", enter() { world.tone.to("shine"); done ? tally() : pour({ dur: 1.2 }); } };

  // ---------------------------------------------------------------- the agents: three games on one page
  let round = 0, closer = 0; const LO = 2, HI = 7.7, where = (v) => 100 * clamp((Math.log10(Math.max(v, 1)) - LO) / (HI - LO)), posts = DECK.sample, goldN = posts.filter((q) => q[2]).length;
  const cloud = () => { const lim = 3.2, u = (v) => clamp((v + lim) / (2 * lim)); world.aim({ view: fits(18.4, 17.4), tilt: 0, loose: 0 }, right()); world.go(F.plot(posts.map(([a, b, k]) => [u(a), u(b), k ? F.BRASS : F.INK]), { x0: -8, y0: -7.6, x1: 8, y1: 7.6, scale: 0.44 }), { order: "left", dur: 1.2 }); world.label([{ at: [-5.2, 7.9, 0], text: "What happened" }, { at: [6, -8.6, 0], text: "What we predicted" }]); };
  function guess() {
    const c = C(LAB.intel[round]), g = $("#guess"), r = el("input"); Object.assign(r, { type: "range", min: LO, max: HI, step: 0.01, value: Math.log10(c.u + 1) }); r.setAttribute("aria-label", "Your guess for the next video");
    const out = el("output", "", ""), say = () => { out.textContent = `${views(Math.round(10 ** r.value))} views`; r.setAttribute("aria-valuetext", out.textContent); if (scene === "intel") world.kick(null, 0.12); }; r.oninput = say; say();
    const bar = el("div", "scale", ...[100, 1e3, 1e4, 1e5, 1e6, 1e7].map((v) => { const t = el("span", "", short(v)); t.style.left = `${where(v)}%`; return t; }));
    const lock = btn("main", "Lock it in", () => {
      const mineV = 10 ** r.value, a = c.a[0], dist = (v) => Math.abs(Math.log10(v + 1) - Math.log10(a + 1)), win = dist(mineV) < dist(c.e[0]), inn = a >= c.l[0] && a <= c.h[0]; closer += win ? 1 : -1; r.disabled = true; round++;
      const span = el("i", "range"), dot = el("b", "real"), me = el("b", "me"); span.style.left = `${where(c.l[0])}%`; span.style.width = `${where(c.h[0]) - where(c.l[0])}%`; dot.style.left = `${where(a)}%`; me.style.left = `${where(mineV)}%`; bar.append(span, me, dot);
      if (!calm) { span.animate([{ transform: "scaleX(0)" }, { transform: "none" }], { duration: 700, easing: "cubic-bezier(.23,1,.32,1)" }); dot.animate([{ transform: "translate(-50%,-90px)", opacity: 0 }, { transform: "translate(-50%,0)", opacity: 1 }], { duration: 620, delay: 650, easing: "cubic-bezier(.34,1.4,.64,1)", fill: "backwards" }); }
      lock.replaceWith(el("div", "told", el("p", "call", `It got ${views(a)}. ${win ? "You were closer." : "The agent was closer."}`), el("p", "", `Its range was ${views(c.l[0])} to ${views(c.h[0])}${inn ? ", and the video landed inside" : ", and the video landed outside. That happens about one time in five"}.`), el("p", "acts", round < LAB.intel.length ? btn(round < 3 ? "main" : "ghost", "Another creator", guess) : null, round >= 3 ? down("trend", "Meet agent two") : null)));
      tell(g); const f = F.strip([{ n: goldN, c: F.BRASS }, { n: 1000 - goldN, c: F.INK }], { x0: -8, x1: 8, rows: 25, scale: 0.6, gap: 0.8 }); if (round === 1) { world.go(f, { order: "right", dur: 1.1 }); world.label([{ at: [-2, 6.2, 0], text: `${goldN} of these 1,000 test videos landed inside the range` }]); } else world.kick(null, 1.4);
    });
    g.replaceChildren(el("p", "who", el("b", "", c.id), ` ${short(c.f)} followers. Usually gets ${views(c.u)} views. Posts about ${E.topicsOf(c, 3).map((t) => t.n).join(", ") || "many things"}.`), out, r, bar, lock);
  }
  guess(); A.intel = cloud;

  // ---------------------------------------------------------------- 4. three stacks that will grow
  const bet = new Set(), plain = () => !wide() || world.flat; let grown = false;
  const columns = (h, colour) => { const f = empty(), T = LAB.trend, sum = T.reduce((a, t) => a + h(t), 0), cols = 4, rows = Math.ceil(T.length / cols), dx = 4.6, dy = 4.9; let i = 0; const spots = []; T.forEach((t, k) => { const n = k === T.length - 1 ? F.N - i : Math.round((h(t) / sum) * F.N), x = ((k % cols) - (cols - 1) / 2) * dx, y = ((rows - 1) / 2 - Math.floor(k / cols)) * dy, at = [[0, 0.36], [-0.33, -0.2], [0.33, -0.2]]; for (let j = 0; j < n; j++, i++) { const [a, b] = at[j % 3]; f.p.set([x + a, y + b, (Math.floor(j / 3) + 0.5) * F.T], 3 * i); f.r.set([0, 0, j], 3 * i); f.c[i] = colour(t); f.own[i] = t.n; } spots.push([x, y, (n / 3) * F.T]); }); return { f, spots, rows, cols, dx, dy }; };
  function stacks(o) {
    const T = LAB.trend, q = columns((t) => (grown ? t.grew ** 1.6 : 1), (t) => (grown ? (t.top ? F.INK : F.DULL) : bet.has(t.n) ? F.HOT : F.BRASS)); world.aim({ y: 0.6, view: fits(16.5, 19), tilt: 46 }, right()); world.go(q.f, { map: world.stage.target?.own?.includes(T[0].n) ? world.stage.matchPiles(q.f) : null, dur: 1.1, stagger: 0.5, lift: 3.4, ...o });
    world.label(T.map((t, k) => ({ id: t.n, at: [q.spots[k][0], q.spots[k][1] - 0.75, 0], under: true, text: t.n, sub: grown ? `${t.grew >= 1 ? "+" : ""}${Math.round(100 * (t.grew - 1))}%${t.scout ? ", agent’s pick" : ""}` : "", cls: bet.has(t.n) ? "chosen" : "", name: `${t.n}${bet.has(t.n) ? ", chosen" : ""}`, press: plain() ? null : () => choose(t.n) })).filter((t) => !plain() || grown).map((t) => (plain() ? { ...t, text: t.text.length > 9 ? `${t.text.slice(0, 8)}…` : t.text, sub: t.sub.split(",")[0] } : t)), o?.quick ? 60 : 900); topicsPanel();
  }
  const choose = (n) => { if (grown) return; bet.has(n) ? bet.delete(n) : bet.size < 3 && bet.add(n); world.kick(n, 5); stacks({ quick: true }); };
  function topicsPanel() {
    const box = $("#topics"), hit = (f) => LAB.trend.filter(f).filter((t) => t.top).length;
    if (!grown) { const g = btn("main", "Let four weeks pass", () => { grown = true; stacks({ dur: 1.6, stagger: 1, lift: 5 }); tell($("#topics")); }); g.disabled = bet.size < 3; if (plain()) { const had = document.activeElement?.dataset?.topic; box.replaceChildren(el("div", "chips", ...LAB.trend.map((t) => { const b = btn(bet.has(t.n) ? "chip on" : "chip", t.n, () => choose(t.n)); b.dataset.topic = t.n; b.setAttribute("aria-pressed", bet.has(t.n)); return b; })), g); if (had) box.querySelector(`[data-topic="${had}"]`)?.focus({ preventScroll: true }); } else box.replaceChildren(el("p", "call", bet.size ? `${[...bet].join(", ")}` : "Nothing chosen yet."), g); return; }
    const you = hit((t) => bet.has(t.n)), pk = LAB.trend.filter((t) => t.scout), sc = pk.filter((t) => t.top).length;
    box.replaceChildren(el("p", "call", `${you} of your 3 took off.`), el("p", "", `The blue stacks grew fastest: they ended among the top fifth of all topics. The agent had picked ${pk.length} of these twelve, and ${sc} took off. Over five test dates it got 5.8 of 10 right. Luck gets 2.`), el("p", "acts", down("fake", "Now catch a cheat"), btn("ghost", "Again", () => { grown = false; bet.clear(); stacks(); })));
  }
  topicsPanel(); A.trend = () => stacks({ order: "random" });

  // ---------------------------------------------------------------- 5. three records, one lie
  let case_ = 0, said = null; const rowY = (k) => 5.3 - k * 5.3;
  const records = () => { const R = LAB.auditor[case_], f = empty(), bad = said != null; let i = 0; R.records.forEach((r, k) => { const sv = [...r.v].sort((a, b) => a - b), lo = sv[Math.floor(sv.length * 0.02)], hi = sv[Math.ceil(sv.length * 0.98) - 1], lm = [...r.l].sort((a, b) => a - b)[r.l.length >> 1] || 1, span = r.day.at(-1) || 1, marks = new Set(r.mark || []); r.v.forEach((v, j) => { f.p.set([-9 + (18 * r.day[j]) / span, rowY(k) - 1.75 + 3.5 * clamp((v - lo) / (hi - lo || 1), -0.05, 1.1), 0.05 + (j % 5) * 0.03], 3 * i); f.r.set([0, 0, j], 3 * i); f.s[i] = clamp(0.5 * Math.sqrt((r.l[j] + 0.02) / (lm + 0.02)), 0.2, 0.78); f.c[i] = bad && marks.has(j) ? F.HOT : F.BRASS; f.own[i] = r.id; i++; }); }); const left = F.N - i; for (let j = 0; i < F.N; j++, i++) { const k = j % 3; f.p.set([-9.2 + (18.4 * Math.floor(j / 3)) / Math.ceil(left / 3), rowY(k) - 2.25, 0.03], 3 * i); f.s[i] = 0.22; f.c[i] = F.DULL; } return f; };
  function lineup(o) { const R = LAB.auditor[case_]; world.aim({ y: 0.1, view: fits(18, 19.6), tilt: 0, loose: 0 }, right()); world.go(records(), { order: "left", dur: 1.1, stagger: 0.9, ...o }); world.label(R.records.map((r, k) => ({ id: r.id, at: [-7.9, rowY(k) + 1.95, 0], text: r.id, sub: said != null ? `risk ${pct(r.risk)}` : "", cls: said === k ? "chosen" : "", name: `Accuse ${r.id}`, press: () => accuse(k) })), said != null ? 60 : 900); }
  function accuse(k) { if (said != null) return; said = k; const R = LAB.auditor[case_]; if (k >= 0) world.kick(R.records[k].id, 5); setTimeout(() => now === "agents" && scene === "fake" && lineup({ dur: 0.7 }), calm ? 0 : 420); panel(); tell($("#suspects")); }
  function panel() {
    const R = LAB.auditor[case_], box = $("#suspects"); $("#fakeask").textContent = case_ === 0 ? "Three real records, up to the plan date. Each coin is a video: higher means more views, smaller means fewer likes. We may have faked one." : case_ === 1 ? "Three more. A cheat can also delete the videos that did badly." : "Last three. Whom would you refuse to pay?";
    if (said == null) { box.replaceChildren(el("p", "acts pick", ...R.records.map((r, k) => btn("ghost", r.id, () => accuse(k))), btn("ghost", "Nobody", () => accuse(-1)))); return; }
    const right_ = said === R.tampered, t = R.records[R.tampered], top = [...R.records].sort((a, b) => b.risk - a.risk)[0], flagged = top.risk >= 0.4;
    const truth = R.kind === "burst" ? `We multiplied the views of ${t.mark.length === 2 ? "two" : t.mark.length} of ${t.id}’s videos by five.` : R.kind === "gap" ? `We deleted a third of ${t.id}’s history.` : "All three are untouched.";
    const agent = R.tampered < 0 ? (flagged ? `But our agent put ${top.id} at ${pct(top.risk)} risk, because of ${top.facts[0].replace("the longest silence lasted", "a silence of")}, and blocked them. We chose this case on purpose: it is the untouched creator our agent wrongly blocked in the final test.` : "Our agent agreed.") : flagged && top.id === t.id ? `Our agent caught it at ${pct(top.risk)} risk: ${top.facts[0]}.` : `Our agent missed it. In the brief’s own test it catches 8.5 of 10 fakes, and about 6 in 10 of this kind.`;
    box.replaceChildren(el("p", "call", right_ ? "You got it right." : said < 0 ? "One of them was fake." : R.tampered < 0 ? "Nobody lied this time." : "That one was untouched."), el("p", "", `${truth} ${agent}`), el("p", "acts", case_ < 2 ? btn("main", "Next three", () => { case_++; said = null; panel(); lineup(); }) : next("results", "Did all this work?")));
  }
  panel(); A.fake = () => lineup();

  S.agents = { field: "lavender", enter() { scene = null; look(); } }; S.planner = { field: "stone", enter() { world.tone.to("crowd"); layPlan(); } }; S.approve = { field: "pink", enter() { world.tone.to("thumb"); layPlan(); } };
  const scenes = $$("#p-agents [data-scene]");
  function look() {
    if (now === "agents") { const mid = innerHeight * 0.5, s = scenes.find((x) => { const r = x.getBoundingClientRect(); return r.top <= mid && r.bottom > mid; }); if (s && s.dataset.scene !== scene) { scene = s.dataset.scene; A[scene](); world.tone.to({ intel: "swirl", trend: "bars", fake: "crowd" }[scene], scene === "trend" ? 1 : 0.8); } scenes.forEach((x) => { const r = x.getBoundingClientRect(); x.classList.toggle("on", x === s && (wide() || (r.top < innerHeight * 0.3 && r.bottom > innerHeight * 0.86))); }); }
    S[now]?.light?.(); const over = now === "planner" ? $("#page").getBoundingClientRect().top < 70 || (!wide() && scrollY > innerHeight * 0.36) : now === "approve" ? scrollY > 24 : false; document.body.classList.toggle("solid", over);
    world.covered = now === "planner" ? $("#page").getBoundingClientRect().top < 60 && wide() : now === "home" && doors.getBoundingClientRect().top < 4; document.body.classList.toggle("atdoors", now === "home" && doors.getBoundingClientRect().top < 60);
  }
  world.before = () => S[now]?.frame?.();

  // ---------------------------------------------------------------- turning a page: the next colour floods in from where you pressed, and the coins fly on
  const name = (id) => PAGES.find((q) => q[0] === id), from = { x: 0.5, y: 0.5 }, read = () => { const id = (location.hash || "").replace(/^#\/?/, "") || "home"; return name(id) ? id : id === "tool" ? "planner" : "home"; };
  let turning = null;
  function show(id, { first = false } = {}) {
    closeMenu();
    if (id === now && turning) { clearTimeout(timer); turning = null; document.body.classList.remove("leaving"); world.field(S[id].field, { ...from }); return; }
    if (id === now) { scrollTo({ top: 0, behavior: calm ? "auto" : "smooth" }); return; }
    clearTimeout(timer); turning = id; document.body.classList.add("leaving"); const hold = first || calm ? 0 : 150; world.field(S[id].field, first ? { instant: true } : { ...from });
    timer = setTimeout(() => {
      craft?.destroy(); craft = null; turning = null; now = id; scene = null; world.label([]); $$(".page").forEach((q) => q.classList.toggle("on", q.dataset.page === id)); scrollTo({ top: 0, behavior: "instant" }); document.body.dataset.ground = S[id].field; document.documentElement.style.background = GROUND[S[id].field]; document.documentElement.dataset.page = id; document.title = id === "home" ? "Paisa vasool" : `${name(id)[1]} | Paisa vasool`;
      $$("#links a, #sheet a").forEach((a) => (a.dataset.to === id ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
      const P = $(`#p-${id}`); if (P.querySelector("[data-sc-act]")) craft = window.ScrollCraft.mount(P); document.body.classList.remove("leaving"); world.covered = false; S[id].enter(); look(); if (!first) { P.tabIndex = -1; P.focus({ preventScroll: true }); }
    }, hold);
  }
  const travel = (id) => { if (id !== read()) try { history.pushState(null, "", id === "home" ? "#/" : `#/${id}`); } catch { /* some frames do not allow it: the page still turns */ } show(id); };
  addEventListener("popstate", () => show(read())); addEventListener("hashchange", () => { const id = read(); if (id !== now) show(id); });
  addEventListener("click", (e) => { const a = e.target.closest?.('a[href^="#/"], a[href="#"]'); if (!a || e.metaKey || e.ctrlKey) return; e.preventDefault(); if (e.clientX || e.clientY) { from.x = e.clientX / innerWidth; from.y = e.clientY / innerHeight; } travel(a.getAttribute("href").replace(/^#\/?/, "") || "home"); });
  const menu = $("#menu"), sheet = $("#sheet"); function closeMenu() { if (sheet.hidden) return; sheet.hidden = true; menu.textContent = "Menu"; menu.setAttribute("aria-expanded", false); $("#bar").style.color = ""; }
  menu.onclick = () => { if (!sheet.hidden) return closeMenu(); sheet.hidden = false; menu.textContent = "Close"; menu.setAttribute("aria-expanded", true); $("#bar").style.color = "#fff"; }; addEventListener("keydown", (e) => { if (e.key === "Escape") { closeMenu(); menu.focus(); } });
  $("#links").append(...LINKS.map((id) => { const a = link("", name(id)[1], id); a.dataset.to = id; return a; })); $("#sheet").append(...PAGES.map(([id, text, ground], i) => { const a = link("", text, id); a.dataset.to = id; a.style.background = id === "approve" ? "var(--ink)" : GROUND[ground]; a.style.color = ["pink", "green"].includes(ground) ? "#fff" : "var(--ink)"; a.style.setProperty("--i", PAGES.length - i); return a; }));

  // ---------------------------------------------------------------- touch the table anywhere
  addEventListener("pointerdown", (e) => { if (!world.covered && !e.target.closest("button,a,input,textarea,label,summary,#side,#page")) world.splash(e.clientX, e.clientY); });
  addEventListener("scroll", look, { passive: true }); let rs = 0, wasWide = wide(), wasW = innerWidth; addEventListener("resize", () => { if (innerWidth === wasW && !wide()) return; /* a phone's address bar or keyboard */ wasW = innerWidth; clearTimeout(rs); rs = setTimeout(() => { craft?.layout(); if (wide() !== wasWide) { wasWide = wide(); Object.values(S).forEach((x) => x.redo?.()); } if (now) { scene = null; S[now].enter(); look(); } }, 220); }); show(read(), { first: true });
  return { scenes: S, get now() { return now; }, travel };
}
