// What every slide says, shows and does. Positions are on a 1920 by 1080 page.
// The live deck, the PDF, the PowerPoint file and the video all read this one description,
// and every figure comes from data.json, which tools/export.py writes from the test results.
import * as F from "./formations.js";
import glyphs from "./glyphs.json" with { type: "json" };
import team from "./team.js";
import { inr, lakh, views } from "../../shared/format.js";
import { solve, totals, worth } from "../../shared/planner.js";

const { BRASS, DULL, HOT, INK, PALE } = F;
const TOP = { x: 0, y: 0, view: 18, tilt: 0 };
/** Slides whose coins line up with nothing on the page may sway a little with the pointer. */
export const LOOSE = { ...TOP, loose: 1 };
const n1 = (x) => x.toFixed(1), n0 = (x) => Math.round(x).toLocaleString("en-IN"), mil = (x) => n1(x / 1e6);
const words = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];

/** Page pixels to world units, for the straight-down camera. */
const X = (px) => (px - 960) / 60, Y = (py) => (540 - py) / 60;

/** Where the camera sits for piles on the desk: words on the left, money on the right. */
export const DESK = { x: -3.9, y: 2.85, view: 15, tilt: 52 };

/** The same view stepped back so that more rows fit, for the live planner. */
export const desk = (rows) => { const v = [15, 15, 15, 19.2, 24.4][Math.min(rows, 4)]; return { x: (-3.9 * v) / 15, y: (2.5 * v) / 15 + (rows > 2 ? 1.4 : 0.35), view: v, tilt: 52 }; };

/** Lay piles out in rows on the desk, biggest at the back. */
export function deskPiles(plan, { x = 0, y = 0, gap = 1.25, width = 15.6, extra = 0, min = 2.1, far = 0 } = {}) {
  const items = [...plan].sort((a, b) => b.posts * b.price - a.posts * a.price || a.id.localeCompare(b.id));
  const size = (p) => { const t = Math.ceil(p.price / 20000) * p.posts; return 0.63 * Math.max(min, 2 * Math.sqrt(t / 2.6)); };
  // share the piles over rows so that no row is much longer than another
  const total = items.reduce((a, p) => a + size(p) + gap, 0), count = Math.max(1, Math.ceil(total / width)), goal = total / count;
  const rows = [[]];
  let w = 0;
  for (const p of items) {
    const s = size(p) + gap;
    if (rows.at(-1).length && (w + s > width || (w + s / 2 > goal && rows.length < count))) { rows.push([]); w = 0; }
    rows.at(-1).push({ ...p, s }); w += s;
  }
  const depth = far || (rows.length + extra > 2 ? 5.2 : 6.0), all = rows.length + extra, out = [];
  rows.forEach((r, k) => {
    const len = r.reduce((a, p) => a + p.s, 0);
    let u = x - len / 2;
    for (const p of r) { out.push({ ...p, x: u + p.s / 2, y: y + ((all - 1) / 2 - k) * depth, coins: p.price / 1000 }); u += p.s; }
  });
  // `extra` leaves an empty row at the front, where money kept back can stand
  out.rows = all; out.front = y - ((all - 1) / 2) * depth;
  return out;
}

export function planOf(cr, posts) {
  return posts.map((n, i) => (n ? { ...cr[i], posts: n, price: cr[i].p } : null)).filter(Boolean);
}
export const asPlanner = (cr) => cr.map((c) => ({ price: c.p, followers: c.f, expected: c.e, low: c.l, high: c.h, trend: c.t, cap: c.r >= 0.8 ? 0 : c.r >= 0.4 ? 1 : 3 }));

export const tagsFor = (P, short = false) => P.map((p) => ({ at: [p.x, p.y + p.s * 0.24, Math.min(20, p.coins) * F.T + 0.35], text: inr(p.posts * p.price), sub: short ? `${p.id} × ${p.posts}` : `${p.id}, ${p.posts} ${p.posts === 1 ? "post" : "posts"}`, pile: p.id }));

/** The spot for money a plan could not use. */
export const LEFT = { x: -7.4, y: -4.4, cols: 10 };
export const leftTag = (spend, budget = 1000000) => ({ at: [LEFT.x, LEFT.y, 0.75], text: inr(budget - spend), sub: "left over" });

export default function slides(D) {
  const I = D.intel, P = D.plan, cr = D.featured.creators, S = [];
  const later = I.later_posts, un = I.unseen_creators, llm = I.llm;
  const cut = (a) => Math.round(100 * (1 - a.model / a.usual));
  const mfPlan = planOf(cr, D.featured.most_followed), our = solve(asPlanner(cr)), ourPlan = planOf(cr, our.posts), oT = totals(our.posts, asPlanner(cr));
  const tot = P.clean.total, rest = D.rest.total, rs = D.rest.spend;
  const sum = (q, k, f) => P[q].dates.reduce((s, d) => s + d[f][k], 0);
  const waste = (k) => sum("planted", k, "money_on_damaged") / sum("planted", k, "spend");
  const hits = D.trend.dates.reduce((s, d) => s + d.scout, 0);
  const inside = D.sample.filter((p) => p[2]).length;
  const by = D.data.posts_by_window;

  S.push({ id: "title", field: "pink", say: 10, who: 1,
    form: F.fromPoints(glyphs.rupee, { x: 8.2, y: 0.35, h: 13.4, scale: 0.98 }), before: F.scatter({}), cam: LOOSE, go: { order: "out", dur: 1.6, stagger: 0.9, lift: 5 },
    blocks: [
      { k: "h", x: 128, y: 250, size: 212, text: "Paisa\nvasool", ls: 0.9 },
      { k: "p", x: 134, y: 664, w: 800, size: 38, text: "Hindi for “worth every rupee”. It plans which creators a brand should back, how much each one gets, and what to expect in return." },
      { k: "p", x: 134, y: 846, w: 1000, size: 28, mute: 1, text: `${team.team}\nEnCode, UDGAM 27, IIT Guwahati. Problem: Spend It Right, by Live2.ai` },
    ],
    legend: "Each coin is ₹1,000. There are 1,000 of them: the whole budget",
    notes: "Paisa vasool means worth every rupee. Every coin here is a thousand rupees, and there are a thousand of them: the ten lakh budget in the brief." });

  const mfP = deskPiles(mfPlan);
  S.push({ id: "problem", field: "blue", say: 14, who: 1,
    form: F.piles(mfP), cam: DESK, go: { order: "in", lift: 4.5, stagger: 1.0 }, tags: tagsFor(mfP),
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "The usual plan buys\nthe biggest names" },
      { k: "p", x: 132, y: 330, w: 470, size: 32, text: "**The brief:** launch a budget gaming headset for students, with ₹10,00,000." },
      { k: "p", x: 132, y: 486, w: 470, size: 32, text: `**The easy answer:** go down the list by followers until the money runs out. ${words[mfPlan.length][0].toUpperCase() + words[mfPlan.length].slice(1)} creators, one post each.` },
    ],
    legend: "Each coin is ₹1,000",
    notes: `The brief: launch a budget gaming headset with ten lakh rupees. Nobody knows in advance what will work, so the easy answer is the biggest names. ${words[mfPlan.length][0].toUpperCase() + words[mfPlan.length].slice(1)} creators, one post each, ten lakh gone.` });

  const lead = Math.round(100 * (tot.full / tot.most_followed - 1)), got = P.clean.dates.at(-1).earned.full;
  const ouP = deskPiles(ourPlan);
  S.push({ id: "ours", field: "blue", say: 20, who: 1,
    form: F.piles(ouP, { rest: LEFT }), cam: DESK, go: { order: "random", lift: 4.2, stagger: 0.9 }, tags: [...tagsFor(ouP), leftTag(oT.spend)],
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "Ours spends the same\nmoney differently" },
      { k: "n", x: 128, y: 344, size: 170, text: n1(rest.full / rest.most_followed), count: rest.full / rest.most_followed, d: 1 },
      { k: "p", x: 132, y: 512, w: 480, size: 33, text: "**times the views** from the creators the two plans do not share, over five test dates" },
      { k: "p", x: 132, y: 664, w: 470, size: 27, mute: 1, text: `Counting everything, we lead by ${lead}%, because both plans bought the same giant hit.` },
      { k: "p", x: 132, y: 786, w: 440, size: 27, text: `This plan: **${mil(oT.expected)} million** views expected, **${mil(got)} million** earned.` },
    ],
    legend: "Each coin is ₹1,000",
    notes: `Same money, same day. Ours backs ${words[ourPlan.length]} creators and buys ${our.posts.reduce((a, b) => a + b, 0)} posts. We expected ${mil(oT.expected)} million views; it earned ${mil(got)}. Over five dates we win by only ${words[lead]} percent, because both plans bought the same giant hit. Set aside the creators they share, and our picks earned ${n1(rest.full / rest.most_followed)} times the views.` });

  const ring = [{ x: X(318), y: Y(560) }, { x: X(758), y: Y(560) }, { x: X(1198), y: Y(560) }];
  S.push({ id: "how", field: "lavender", say: 17, who: 1,
    form: F.rings(ring, { r: 2.75, core: { x: X(1640), y: Y(560), n: 150 }, scale: 0.9 }), cam: LOOSE, go: { order: "random", stagger: 0.8, lift: 3.4 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "Three agents ask three questions.\nA planner splits the money" },
      { k: "c", x: 138, y: 514, w: 360, size: 31, text: "**Influencer\nIntel**" },
      { k: "c", x: 128, y: 770, w: 380, size: 29, text: "What will this creator’s next posts earn?" },
      { k: "c", x: 578, y: 514, w: 360, size: 31, text: "**Trend\nScout**" },
      { k: "c", x: 568, y: 770, w: 380, size: 29, text: "Which topics will grow over the next four weeks?" },
      { k: "c", x: 1018, y: 514, w: 360, size: 31, text: "**Campaign\nAuditor**" },
      { k: "c", x: 1008, y: 770, w: 380, size: 29, text: "Can we trust these numbers, and does the content fit?" },
      { k: "c", x: 1450, y: 770, w: 380, size: 29, text: "**The planner** finds the best split inside every limit" },
      { k: "p", x: 132, y: 938, w: 1640, size: 29, mute: 1, text: "We trained all three agents ourselves. A language model reads the brief, settles disputes and answers the manager, and may only repeat figures it was given." },
    ],
    notes: "Three agents, all trained by us. Influencer Intel predicts the next posts. Trend Scout forecasts topics. The Campaign Auditor checks the record. The planner turns that into money. A language model does the talking, but may only repeat numbers it was given." });

  const coins = [Math.round((1000 * by.training) / D.data.posts), Math.round((1000 * by.tuning) / D.data.posts)];
  S.push({ id: "data", field: "yellow", say: 18, who: 2,
    form: F.strip([{ n: coins[0], c: PALE }, { n: coins[1], c: INK }, { n: 1000 - coins[0] - coins[1], c: HOT }], { x0: X(140), x1: X(1780), y: Y(520), rows: 14, scale: 0.68, gap: 2.9 }), cam: TOP, go: { order: "left", stagger: 1.1, lift: 2.4 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: `${n0(D.data.posts)} real posts, and\na test we could sit only once` },
      { k: "p", x: 140, y: 706, w: 900, size: 29, text: `**Before the tuning weeks**\n${n0(by.training)} posts, January 2016 to June 2019. Influencer Intel was fitted on ${n0(D.data.fitted_on)} of them` },
      { k: "c", x: 1310, y: 706, w: 260, size: 29, text: `**To tune on**\n${n0(by.tuning)} posts` },
      { k: "c", x: 1590, y: 706, w: 260, size: 29, text: `**The final test**\n${n0(by.final_test)} posts` },
      { k: "p", x: 140, y: 862, w: 1640, size: 27, mute: 1, text: `${n0(D.data.creators)} creators from YouNiverse, a public YouTube dataset (CC BY 4.0). ${D.data.unseen_creators} creators were kept out of training. We locked ${D.freeze.files} files of code, models and data before opening the final test.` },
    ],
    legend: "Each coin is 939 posts",
    notes: `Nearly a million real YouTube posts. We sealed the last eight weeks, kept ${D.data.unseen_creators} creators out of training, and locked the code before the test. Just before that, our own review found a leak from the future in one feature. We removed it and trained again.` });

  const lim = 3.2, bx = 1150, by0 = 330, bs = 600, box = { x0: X(bx), y0: Y(by0 + bs), x1: X(bx + bs), y1: Y(by0) };
  const cl = (v) => Math.min(1, Math.max(0, (v + lim) / (2 * lim))), ax = (v) => cl(Math.log(v)) * bs;
  S.push({ id: "intel", field: "lavender", say: 21, who: 2,
    form: F.plot(D.sample.map(([a, b, k]) => [cl(a), cl(b), k ? BRASS : INK]), { ...box, scale: 0.42 }), cam: TOP, go: { order: "random", stagger: 0.9, lift: 3 },
    blocks: [{ k: "h", x: 128, y: 104, size: 92, text: `Influencer Intel is ${cut(later)}% closer\nthan “about the usual”` },
      { k: "p", x: 132, y: 326, w: 900, size: 32, text: `Assume a creator’s usual result and you are typically off by ${Math.exp(later.usual).toFixed(1)} times. We are off by **${Math.exp(later.model).toFixed(1)} times**.` }],
    marks: [
      ...errorBars([["Later posts", later, llm.later_posts], ["Creators kept out of training", un, llm.unseen_creators]], 132, 470),
      { m: "line", plot: 1, x1: bx, y1: by0 + bs, x2: bx + bs, y2: by0, w: 1.5, c: "rule" },
      { m: "line", plot: 1, x1: bx, y1: by0 + bs, x2: bx + bs, y2: by0 + bs, w: 2, c: "soft" }, { m: "line", plot: 1, x1: bx, y1: by0 + bs, x2: bx, y2: by0, w: 2, c: "soft" },
      ...[[0.1, "a tenth"], [1, "usual"], [10, "10 times"]].flatMap(([v, t]) => [
        { m: "text", plot: 1, x: bx + ax(v), y: by0 + bs + 34, size: 24, mute: 1, al: "middle", text: t }, { m: "text", plot: 1, x: bx - 14, y: by0 + bs - ax(v) + 8, size: 24, mute: 1, al: "end", text: t }]),
      { m: "text", plot: 1, x: bx + bs / 2, y: by0 + bs + 70, size: 26, wt: 650, al: "middle", text: "What we predicted" }, { m: "text", plot: 1, x: bx + 14, y: by0 - 6, size: 26, wt: 650, text: "What happened" },
    ],
    legend: `Each coin is one real test post. Gold: inside our 80% range (${inside} of 1,000)`,
    notes: `Each coin is one real test post; gold ones landed inside our range. Assume the usual result and you are typically off by ${Math.exp(later.usual).toFixed(1)} times. We are off by ${Math.exp(later.model).toFixed(1)}. On the posts we gave a frontier language model, we beat it too. The best clue was how a creator’s similar posts did, not their average.` });

  const tr = D.trend.dates;
  S.push({ id: "trend", field: "lavender", say: 14, who: 2,
    form: F.stacks(10, 5, { x: 0, y: 0, dx: 1.56, dy: 2.35, scale: 1.08, marks: tr.flatMap((d) => [...d.picks].sort((a, b) => b[1] - a[1]).map((p) => (p[1] ? BRASS : DULL))) }), cam: { x: -3.5, y: 1.95, view: 16.4, tilt: 47 }, go: { order: "left", stagger: 1.0, lift: 3 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "Chasing last month’s winners\nis no better than guessing" },
      { k: "n", x: 128, y: 356, size: 170, text: n1(D.trend.scout), count: D.trend.scout, d: 1 },
      { k: "p", x: 132, y: 528, w: 390, size: 32, text: "of Trend Scout’s 10 picks became fast growers" },
      { k: "p", x: 132, y: 668, w: 390, size: 32, text: `Guessing at random gets **${n1(D.trend.random)}**` }, { k: "p", x: 132, y: 778, w: 390, size: 32, text: `Last month’s fastest growers get **${n1(D.trend.last_month)}**` },
    ],
    legend: `Each stack is one topic we picked, ten on each of five dates. Gold: right (${hits} of 50)`,
    notes: `Trend Scout made fifty picks, and ${hits} were among the fastest growers. Guessing gets two in ten. Last month’s winners do no better than guessing, because topics that just jumped tend to fall back.` });

  const am = D.auditor.mean;
  S.push({ id: "auditor", field: "lavender", say: 18, who: 2,
    form: F.stacks(10, 5, { x: 0, y: 0, dx: 1.56, dy: 2.35, scale: 1.08, marks: D.auditor.draw.map(([k, f]) => (k === "clean" ? (f ? F.INK : BRASS) : f ? HOT : DULL)), lean: D.auditor.draw.map(([k]) => (k === "clean" ? 0 : 1.2)) }), cam: { x: -3.5, y: 1.95, view: 16.4, tilt: 47 }, go: { order: "near", stagger: 0.7, lift: 2.2 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "The Auditor finds the records\nwe tampered with" },
      { k: "n", x: 128, y: 344, size: 170, text: n1(am.caught), count: am.caught, d: 1 },
      { k: "p", x: 132, y: 512, w: 400, size: 32, text: `of 10 caught, averaged over 20 draws. A simple jump rule catches **${n1(am.baseline)}**` },
      { k: "p", x: 132, y: 668, w: 410, size: 27, mute: 1, text: `Swapped posts ${am.swap.toFixed(2)} of 4\nDeleted stretches ${am.gap.toFixed(2)} of 3\nBursts of fake views ${am.burst.toFixed(2)} of 3` },
      { k: "p", x: 132, y: 806, w: 400, size: 27, text: `If the cheat buys likes too, we catch **${D.after.likes_too.toFixed(2)}**` },
    ],
    legend: `One of the 20 draws. Pink: tampered and caught (${D.auditor.draw.filter(([k, f]) => k !== "clean" && f).length}). Silver: missed (${D.auditor.draw.filter(([k, f]) => k !== "clean" && !f).length}). Blue: honest, flagged by mistake (${D.auditor.draw.filter(([k, f]) => k === "clean" && f).length})`,
    notes: `We secretly damaged ten creators in every fifty. The Auditor caught ${n1(am.caught)}; a simple rule caught two. Its weak spot is bursts of fake views. It spots them because bought views rarely bring likes. If the cheat buys likes too, we catch ${words[Math.round(D.after.likes_too)]}.` });

  const g = D.settled.find((x) => x.creator === "GA-2318");
  const half = { id: "GA-2318", posts: 1, coins: 120 };
  S.push({ id: "dispute", field: "lavender", say: 23, who: 3,
    form: F.piles([{ ...half, x: 1.0, y: 1.2, c: BRASS }, { ...half, x: 6.4, y: 1.2, c: HOT }], { scale: 1.5, rest: { x: 2.6, y: -4.6, cols: 20, tall: 10, scale: 0.72 } }), cam: DESK, go: { order: "random", stagger: 0.8, lift: 3.6 },
    tags: [{ at: [1.0, 2.6, 3.0], text: "₹1,20,000 spent", sub: "one post, as a test" }, { at: [6.4, 2.6, 3.0], text: "₹1,20,000 moved", sub: "to other creators" }, { at: [2.6, -4.1, 0.9], text: "₹7,60,000", sub: "the rest of the plan" }],
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "When the agents disagree,\nthe reason is written down" },
      { k: "p", x: 132, y: 372, w: 640, size: 34, text: "**Influencer Intel:** buy two posts from GA-2318. 1.26 million views expected." },
      { k: "p", x: 132, y: 508, w: 640, size: 34, text: "**Campaign Auditor:** 213 days of silence. Were posts deleted?" },
      { k: "p", x: 132, y: 660, w: 640, size: 42, text: "**Ruling: buy one.** An honest creator could have taken a break." },
      { k: "p", x: 132, y: 812, w: 860, size: 27, mute: 1, text: `We had faked this record, and the system did not know. In practice weeks the language model got ${words[D.after.practice_rulings.right]} of ${words[D.after.practice_rulings.of]} disputes right, and a fixed rule of one post at most earned more.` },
    ],
    legend: "Each coin is ₹1,000",
    notes: "Here is a dispute from the round where we faked records. The system did not know which. Intel wants two posts. The Auditor sees seven months of silence. The language model rules: buy one, so a mistake stays small. That record was faked. The other dispute that touched our plan, it got wrong: it trusted a fake. In practice a plain rule did better. So a person still decides." });

  const A = cr.find((c) => c.id === "GA-0917"), B = cr.find((c) => c.id === "GA-0279");
  // place of each creator by worth for the money, as the planner sees it
  const byWorth = asPlanner(cr).map((c, i) => [cr[i].id, worth(c, 1, { caution: 0.25, trendSay: 0.1 }) / c.price]).sort((a, b) => b[1] - a[1]).map((x) => x[0]), rankOf = (c) => byWorth.indexOf(c.id) + 1;
  S.push({ id: "risk", field: "stone", say: 16, who: 3,
    form: F.counted([{ x: X(330), y: Y(762), cols: 30, n: 120, c: DULL }, { x: X(1130), y: Y(762), cols: 30, n: 120, c: BRASS }], { d: 0.4, scale: 0.65 }), cam: TOP, go: { order: "random", lift: 3 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 78, text: "Same price, same expected views.\nThe planner ranks the steadier one higher" },
      { k: "p", x: 312, y: 686, w: 520, size: 30, text: `**${A.id}**, ₹1,20,000 for one post` }, { k: "p", x: 1112, y: 686, w: 770, size: 30, text: `**${B.id}**, ₹1,20,000 for one post. **Ranked higher**` },
      { k: "p", x: 132, y: 900, w: 1660, size: 28, mute: 1, text: `We score a creator on the expected result, pulled a quarter of the way towards the low estimate, so a shaky promise is worth less. ${B.id} ranks ${rankOf(B)}th of ${cr.length} for value and ${A.id} ${rankOf(A)}rd. On this date neither made the plan.` },
    ],
    marks: ranges([A, B]),
    notes: "Two real creators, same price, same expected views. But one could fall to thirty-six thousand, the other to a lakh and fifteen thousand. We pull every estimate a quarter of the way towards its low end, so the steady one ranks higher." });

  const T3 = [["Our plan", tot.full, rest.full, 1], ["Our planner, no agents", tot.planner_only, rest.planner_only, 0], ["Most-followed", tot.most_followed, rest.most_followed, 0]];
  S.push({ id: "result", field: "green", say: 20, who: 3,
    form: F.strip([{ n: Math.round(1000 * D.plan.top_share), c: BRASS }, { n: 1000 - Math.round(1000 * D.plan.top_share), c: PALE }], { x0: X(132), x1: X(1790), y: Y(884), rows: 5, scale: 0.5, gap: 0.5 }), cam: TOP, go: { order: "out", lift: 3 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "We beat both baselines.\nThen we asked why" },
      { k: "p", x: 132, y: 330, w: 760, size: 32, text: "**Everything the plans bought**, five dates, million views" },
      { k: "p", x: 1030, y: 330, w: 760, size: 32, text: "**Without the two creators in every plan**, million views" },
      { k: "p", x: 132, y: 704, w: 780, size: 29, text: `One creator, ST-1499, is in every plan and made ${Math.round(100 * D.plan.top_share)}% of our total, mostly with a single post that reached 237 million.` },
      { k: "p", x: 1030, y: 704, w: 760, size: 29, text: `Our picks beat the big names ${n1(rest.full / rest.most_followed)} to 1. Against our own planner without agents, it is a tie.` },
    ],
    marks: [...hbars(T3.map(([a, v, , o]) => [a, v / 1e6, o]), 132, 424, 520, 320), ...hbars(T3.map(([a, , v, o]) => [a, v / 1e6, o]), 1030, 424, 520, 10)],
    legend: "Each coin is a thousandth of our total views. Gold: ST-1499. White: every other creator we bought",
    notes: `By the brief’s rules we beat both baselines. But one creator, in all three plans, made ${Math.round(100 * D.plan.top_share)} percent of our total. Take out what they share, and we beat the big names ${n1(rest.full / rest.most_followed)} to one. Against our own planner without agents, it is a tie. So what are the agents for?` });

  // averages of 100 rounds of faked records; the brief's single round is on the question slides
  const RP = D.repeat, share = (k) => RP.money_on_damaged[k] / 1e6, F0 = share("planner_only"), F1 = share("full_by_rule"), pt = P.planted.total;
  S.push({ id: "worth", field: "green", say: 20, who: 3,
    form: F.counted([{ x: X(810), y: Y(424), cols: 20, n: 500, first: Math.round(500 * F0) }, { x: X(1330), y: Y(424), cols: 20, n: 500, first: Math.round(500 * F1) }], { d: 0.335, scale: 0.54 }), cam: TOP, go: { order: "random", lift: 2.4 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "The Auditor keeps money away\nfrom faked records" },
      { k: "n", x: 128, y: 344, size: 150, text: `${n1(100 * F1)}%`, count: 100 * F1, d: 1, unit: "%" },
      { k: "p", x: 132, y: 494, w: 560, size: 29, text: `of the money reached creators whose records we had faked. With no agents it is **${n1(100 * F0)}%**. One creator in five was faking. Average of 100 test plans, with doubts settled by our fixed rule.` },
      { k: "p", x: 800, y: 350, w: 480, size: 31, text: `**No agents**, ${n1(100 * F0)}% lost` }, { k: "p", x: 1320, y: 350, w: 480, size: 31, text: `**All three agents**, ${n1(100 * F1)}% lost` },
    ],
    marks: table(132, 712, [420, 130], [["Faked round, five dates", "Views"], ["All three agents", `${mil(pt.full_by_rule)}m`], ["Without the Auditor", `${mil(pt.no_audit)}m`], ["Without Influencer Intel", `${mil(pt.no_intel)}m`], ["Without Trend Scout", `${mil(pt.no_trend)}m`]], 25),
    legend: "Each coin is ₹2,000 of a ₹10,00,000 plan. Pink: paid to a faked record", legendAt: [800, 1006],
    notes: `The Auditor. We faked one creator in five, in a hundred test plans. With no agents, ${Math.round(100 * F0)} percent of the money goes to fakes. With all three, under five. Take out the Auditor and the plans lose two million views. Take out either of the others and the total barely moves.` });

  const top = ourPlan.reduce((a, b) => (a.e[a.posts - 1] > b.e[b.posts - 1] ? a : b));
  const pool = asPlanner(cr), noCar = totals(solve(pool.map((c, i) => (cr[i].id === "ST-1499" ? { ...c, cap: 0 } : c))).posts, pool);
  S.push({ id: "human", field: "pink", say: 18, who: 4,
    form: F.piles([{ x: 3.6, y: 3.0, posts: 1, coins: 300 }], { rest: { x: 3.7, y: -2.4, cols: 10 } }), cam: DESK, go: { order: "random", lift: 4 },
    tags: [{ at: [3.6, 3.9, 2.05], text: "₹3,00,000 to ST-1499", sub: "our biggest single bet" }],
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "Our biggest pick crushes\nthings under a car" },
      { k: "p", x: 132, y: 356, w: 740, size: 34, text: "The brief was for a gaming headset. The channel files itself under Science & Technology, and it tags 19 of its last 20 videos “iphone x”. It passes every rule we have." },
      { k: "p", x: 132, y: 574, w: 740, size: 34, text: "It earned the most views in the test. It may still be wrong for the brand. No model can settle that." },
      { k: "p", x: 132, y: 744, w: 740, size: 46, text: "**So a person approves every plan.**" },
    ],
    legend: "Each coin is ₹1,000",
    notes: "Our biggest pick crushes things under a car. It files itself under science and technology, and tags almost every video iphone x. It passes every rule we have. It earned the most views. Is it right for a gaming headset? That is a judgement, so a person decides." });

  S.push({ id: "live", field: "stone", say: 28, who: 4, live: "planner",
    form: F.piles(ouP, { rest: LEFT }), cam: DESK, go: { order: "near", lift: 3.4 }, tags: [...tagsFor(ouP), leftTag(oT.spend)],
    blocks: [{ k: "h", x: 128, y: 104, size: 92, text: "Change your mind.\nThe plan changes with you" }],
    fallback: [
      { k: "p", x: 132, y: 372, w: 500, size: 32, text: `**“Leave out ST-1499.”** Expected views fall from ${mil(oT.expected)} to ${mil(noCar.expected)} million. That is the price of a safer choice for the brand.` },
      { k: "p", x: 132, y: 596, w: 500, size: 32, text: `**“Cut the budget to ₹6,00,000.”** It drops out by itself: one post would break the 35% limit.` },
      { k: "p", x: 132, y: 786, w: 430, size: 27, mute: 1, text: "In the live deck these re-solve the plan on the spot, inside every limit, in about 0.02 seconds." },
    ],
    legend: "Each coin is ₹1,000",
    notes: `This is the real planner, live. Leave out the car channel: expected views fall from ${mil(oT.expected)} to ${mil(noCar.expected)} million. That is the price of a safer choice. Start again. Cut the budget to six lakh: the car channel drops out by itself, because one post would break the thirty-five percent limit. In our prototype you can also just ask: why not this creator?` });

  S.push({ id: "limits", field: "green", say: 20, who: 4,
    form: F.drift(), cam: LOOSE, go: { order: "out", lift: 3 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 92, text: "What we cannot promise" },
      { k: "p", x: 132, y: 262, w: 780, size: 32, text: `**Our picks earned half of what we predicted.** Leaving out ST-1499: ${mil(D.plan.others.expected)} million expected, ${mil(D.plan.others.earned)} earned. Picking the highest forecasts may be part of why.` },
      { k: "p", x: 132, y: 452, w: 780, size: 32, text: "**One viral post can outweigh a plan.** Nobody predicted the 237 million." },
      { k: "p", x: 132, y: 582, w: 780, size: 32, text: "**The past is a hint, not proof.** Past posts suggest what may work. They do not prove what will." },
      { k: "p", x: 1010, y: 262, w: 780, size: 32, text: "**We peeked once.** We saw practice scores for the creators we kept aside before the lock. No model was fitted on them." },
      { k: "p", x: 1010, y: 452, w: 780, size: 32, text: "**We do not know the audience.** Our data has no ages or places, so we claim none." },
      { k: "p", x: 1010, y: 582, w: 780, size: 32, text: "**The data is YouTube, 2016 to 2019,** with no creators under 10,000 followers." },
    ],
    notes: "What we cannot promise. One viral post can outweigh a plan. Leave out that one channel, and our picks earned half of what we forecast. And before the lock we saw practice scores for the creators we had kept aside. No model was fitted on them, but you should know." });

  S.push({ id: "close", field: "pink", say: 9, who: 4,
    form: F.thumbprint({ x: 8.35, y: 0.2, h: 15 }), cam: LOOSE, go: { order: "in", dur: 1.7, stagger: 1.1, lift: 5 },
    blocks: [
      { k: "h", x: 128, y: 270, size: 124, text: "No rupee moves\nuntil a person\nsays yes" },
      { k: "p", x: 134, y: 700, w: 800, size: 34, text: `${team.team}\n${team.members.join(", ")}` },
      { k: "p", x: 134, y: 830, w: 800, size: 28, mute: 1, text: `Code: ${team.repo}\nPrototype: ${team.prototype}` },
    ],
    legend: "The same 1,000 coins. In India a thumbprint can stand for a signature",
    notes: "In India, a thumbprint can stand for a signature. The system recommends. No rupee moves until a person says yes. Thank you." });

  // ---------------------------------------------------------------- for questions
  const sc = D.score.parts;
  S.push({ id: "score", extra: 1, field: "green", form: F.rope(), cam: TOP, go: { order: "out" },
    blocks: [{ k: "h", x: 128, y: 104, size: 76, text: `Scored by the brief’s own table: ${D.score.total} of ${D.score.of}` },
      { k: "p", x: 132, y: 880, w: 1640, size: 26, mute: 1, text: `Our reading of the rules, scored by our own script. Judges score the plan’s reasoning (10 points) and everything outside these tests. A clear win means the 95% interval, resampling creators 1,000 times, stays above zero. The win over the language model on unseen creators is the narrow one: with other random seeds it holds ${Math.round(100 * D.after.win_seeds)} times in 100.` }],
    marks: table(132, 236, [560, 720, 200], [["What is tested", "Ours against the baselines", "Points"],
      ["Error on later posts", `${later.model.toFixed(3)} against ${later.usual.toFixed(3)} usual; ${llm.later_posts.model.toFixed(3)} against ${llm.later_posts.language_model.toFixed(3)} language model`, sc["Error on later posts"]],
      ["Error on unseen creators", `${un.model.toFixed(3)} against ${un.usual.toFixed(3)} usual; ${llm.unseen_creators.model.toFixed(3)} against ${llm.unseen_creators.language_model.toFixed(3)} language model`, sc["Error on unseen creators"]],
      ["Ranges", `${n1(100 * I.ranges.inside)}% inside, ${Math.round(100 * (1 - I.ranges.width / I.ranges.baseline_width))}% narrower than the baseline range`, sc.Ranges],
      ["Trend Scout", `${n1(D.trend.scout)} against ${n1(D.trend.last_month)} last month’s growers and ${n1(D.trend.random)} random`, sc["Trend Scout"]],
      ["Campaign Auditor", `${n1(am.caught)} against ${n1(am.baseline)} for the jump rule`, sc["Campaign Auditor"]],
      ["Spending plan result", `${mil(tot.full)}m views against ${mil(tot.most_followed)}m and ${mil(tot.planner_only)}m`, sc["Spending plan result"]],
    ].map((r) => (typeof r[2] === "object" ? [r[0], r[1], `${r[2].points} of ${r[2].of}`] : r))),
    notes: "Every line is computed by the evaluation script from the frozen models. The narrowest win is against the language model on unseen creators: the interval only just clears zero, and with other random seeds it holds about three times in four." });

  const RC = D.running;
  S.push({ id: "running", extra: 1, field: "stone",
    form: F.strip([{ n: 1, c: BRASS }, { n: 999, c: DULL }], { x0: X(1000), x1: X(1790), y: Y(655), rows: 25, scale: 0.66, gap: 0.8 }), cam: TOP, go: { order: "right", lift: 2.6 },
    blocks: [
      { k: "h", x: 128, y: 104, size: 76, text: `A plan costs a few US cents and ${words[Math.round(RC.plan_seconds)]} seconds` },
      { k: "p", x: 132, y: 280, w: 780, size: 31, text: `**${n1(RC.plan_seconds)} seconds** on a laptop to predict, audit and plan for ${RC.creators_considered} creators, once the data and models are loaded. Loading takes about ${Math.round(RC.load_seconds)} seconds.` },
      { k: "p", x: 132, y: 440, w: 780, size: 31, text: `**${(RC.replan_ms.median / 1000).toFixed(2)} seconds** to re-plan after a change.` },
      { k: "p", x: 132, y: 520, w: 780, size: 31, text: `**$${RC.language_model.dollars_per_plan.toFixed(2)}** for the language model to read a brief, settle one dispute and answer one question, and **$${RC.conversation.toFixed(2)}** for the whole conversation in our video. That is its text only. Its thinking is billed on top, and we could not measure it.` },
      { k: "p", x: 132, y: 716, w: 780, size: 31, text: "**python reproduce.py** rebuilds every scored result from the locked models and the saved language model answers, and compares each number." },
      { k: "p", x: 132, y: 856, w: 780, size: 25, mute: 1, text: "Claude Opus 5.6 at list price: $4 per million tokens in, $20 out. Tokens estimated from text length." },
    ],
    legend: "Making a plan costs less than a hundredth of one ₹1,000 coin",
    notes: "The timings are from our own laptop. The language model figures are estimates from the length of the real prompts, counting every round the model reads. Everything else runs without any paid service." });


  const dt = (d) => new Date(d + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
  S.push({ id: "dates", extra: 1, field: "green", form: F.rope(), cam: TOP, go: { order: "out" },
    blocks: [{ k: "h", x: 128, y: 104, size: 76, text: "Every plan, every date, in million views" },
      { k: "p", x: 132, y: 880, w: 1640, size: 24, mute: 1, text: `Versions with an agent removed settle doubts by a fixed rule, which did slightly better than the language model here (${(pt.full_by_rule / 1e6).toFixed(2)} against ${(pt.full / 1e6).toFixed(2)}). In this single faked round, ${n1(100 * waste("full"))}% of our money reached fakes, against ${n1(100 * waste("planner_only"))}% with no agents. Over 100 test plans, 20 on each date and all settled by the fixed rule, the Auditor added ${(RP.auditor_gain / 1e6).toFixed(2)} million views a plan (standard error ${(RP.auditor_gain_se / 1e6).toFixed(2)}).` }],
    marks: table(132, 212, [560, 175, 175, 175, 175, 175, 200], [["", ...P.clean.dates.map((d) => dt(d.date)), "Total"],
      ...[["Our plan", "full"], ["Without Trend Scout", "no_trend"], ["Without Influencer Intel", "no_intel"], ["Without Campaign Auditor", "no_audit"], ["Planner, no agents", "planner_only"], ["Most-followed", "most_followed"]]
        .map(([a, k]) => [a, ...P.clean.dates.map((d) => (d.earned[k] / 1e6).toFixed(2)), (tot[k] / 1e6).toFixed(2)]),
      ...[["our plan", "full"], ["without Trend Scout", "no_trend"], ["without Influencer Intel", "no_intel"], ["without Campaign Auditor", "no_audit"], ["planner, no agents", "planner_only"], ["most-followed", "most_followed"]]
        .map(([a, k]) => [`Faked records: ${a}`, ...P.planted.dates.map((d) => (d.earned[k] / 1e6).toFixed(2)), (P.planted.total[k] / 1e6).toFixed(2)])], 21),
    notes: "The clean rows are close because one creator dominates every plan. We beat the most-followed plan on all five dates, and the planner without agents on three of five." });

  const er = I.errors;
  S.push({ id: "errors", extra: 1, field: "lavender", form: F.rope(), cam: TOP, go: { order: "out" },
    blocks: [{ k: "h", x: 128, y: 104, size: 76, text: "It struggles most when a creator is erratic" },
      { k: "p", x: 132, y: 236, w: 760, size: 30, text: "**By how steady the creator is**" }, { k: "p", x: 1010, y: 236, w: 760, size: 30, text: "**By how the post turned out**" },
      { k: "p", x: 132, y: 850, w: 1640, size: 28, text: "On ordinary posts, assuming the usual result is actually better than our model. The model earns its keep on the posts that miss or take off. It still falls short on runaway hits: it does not see them coming." }],
    marks: [...pairs(["steadiest", "steady", "jumpy", "jumpiest"].map((k) => [k[0].toUpperCase() + k.slice(1), er.steadiness[k].usual, er.steadiness[k].model]), 132, 310, 1.3),
      ...pairs(["far below usual", "below", "about usual", "above", "far above usual"].map((k) => [k[0].toUpperCase() + k.slice(1), er.size[k].usual, er.size[k].model]), 1010, 310, 2.6)],
    legend: null, key: [["Usual result", "tan"], ["Our model", "blue"]],
    notes: "Error is the average gap between predicted and actual on a log scale. Honest reading: when a post lands about where the creator usually does, guessing the usual result wins. Our model wins everywhere else." });

  S.push({ id: "tools", extra: 1, field: "yellow", form: F.rope(), cam: TOP, go: { order: "out" },
    blocks: [{ k: "h", x: 128, y: 104, size: 76, text: "What we used, and how we read the rules" },
      ...items(132, 226, 800, [["Data", "YouNiverse (Ribeiro and West, 2021), Zenodo record 4650046, CC BY 4.0. Collected 29 October to 23 November 2019.", 2], ["Our models", "Gradient-boosted trees and a linear text classifier, trained from scratch with scikit-learn.", 2],
        ["Language model", "Claude Opus 5.6: the baseline, reading briefs, settling disputes, answering questions, and reviews of our code.", 2], ["For the numbers", "NumPy, pandas, SciPy with the HiGHS solver, scikit-learn, pyarrow, orjson, pytest, Matplotlib.", 2], ["For the deck, app and files", "three.js, scroll-craft (MIT), esbuild, @napi-rs/canvas, pptxgenjs, JSZip, pypdf, Pillow, fontTools, Brotli, Typst, FFmpeg.", 3], ["Typeface", "Anek, by Ek Type, open licence.", 1], ["AI coding tool", "Claude Code wrote the code, the report and this deck.", 1]]),
      ...items(1010, 226, 780, [["Collection date", "Results were gathered over 26 days, so we count back from the earliest.", 2], ["Late views", "We use final results of earlier posts once they are 7 days old, as the brief allows.", 2], ["Left out", "Music, news and non-profit channels, and feeds that post more than three times a day.", 2],
        ["Buying a post", "means the next post a creator publishes from the plan date.", 2], ["A third of a history", "means a third of its time span.", 1], ["Names", "Creators appear as codes. A statistical flag should not follow a real person.", 2]])],
    notes: "The rules ask us to declare every model, library, dataset and AI coding tool. The right column lists each place where the brief could be read more than one way, and the reading we chose." });
  S.forEach((q) => { if (q.marks?.grid) q.grid = q.marks.grid; });
  return S;
}

/** A short list of term and explanation. lines says how tall each one is. */
function items(x, y, w, list) {
  let u = y;
  return list.map(([t, d, lines]) => { const b = { k: "p", x, y: u, w, size: 27, text: `**${t}** ${d}` }; u += lines * 36 + 26; return b; });
}

// ---------------------------------------------------------------- small charts, as plain marks
function errorBars(groups, x, y) {
  const out = [], W = 235, max = 1.0;
  out.push({ m: "text", x, y, size: 25, mute: 1, text: "Every test post" }, { m: "text", x: x + 480, y, size: 25, mute: 1, text: "100 posts, with a language model" });
  groups.forEach(([name, g, L], k) => {
    const y0 = y + 52 + k * 196;
    out.push({ m: "text", x, y: y0, size: 30, wt: 700, text: name });
    [["Usual", g.usual, "Claude", L.language_model, "tan"], ["Ours", g.model, "Ours", L.model, "blue"]].forEach(([n1, v1, n2, v2, c], i) => {
      const yy = y0 + 22 + i * 46;
      [[n1, v1, x, 0], [n2, v2, x + 480, 0.25]].forEach(([n, v, u, dd]) => out.push({ m: "text", x: u, y: yy + 21, size: 26, text: n }, { m: "rect", x: u + 120, y: yy, w: (v / max) * W, h: 24, c, r: 4, grow: "x", d: 0.5 + k * 0.2 + i * 0.12 + dd }, { m: "text", x: u + 132 + (v / max) * W, y: yy + 21, size: 26, wt: 700, text: v.toFixed(3) }));
    });
  });
  out.push({ m: "text", x, y: y + 452, size: 25, mute: 1, text: "Average error on a log scale. Lower is better." });
  return out;
}
function hbars(rows, x, y, W, max) {
  const out = [];
  rows.forEach(([n, v, ours], i) => {
    const yy = y + i * 92;
    out.push({ m: "text", x, y: yy + 4, size: 29, wt: ours ? 700 : 480, text: n }, { m: "rect", x, y: yy + 20, w: Math.max(4, (v / max) * W), h: 24, c: ours ? "blue" : "tan", r: 4, grow: "x", d: 0.5 + i * 0.14 },
      { m: "text", x: x + 14 + (v / max) * W, y: yy + 42, size: 30, wt: 720, text: v.toFixed(1) });
  });
  return out;
}
function pairs(rows, x, y, max) {
  const out = [], W = 420;
  rows.forEach(([n, u, m], i) => {
    const yy = y + i * 108;
    out.push({ m: "text", x, y: yy + 40, size: 27, text: n });
    [[u, "tan"], [m, "blue"]].forEach(([v, c], k) => out.push({ m: "rect", x: x + 230, y: yy + k * 34, w: (v / max) * W, h: 22, c, r: 4, grow: "x", d: 0.3 + i * 0.08 }, { m: "text", x: x + 242 + (v / max) * W, y: yy + 19 + k * 34, size: 24, wt: 650, text: v.toFixed(2) }));
  });
  return out;
}
function ranges([A, B]) {
  const out = [], x0 = 430, W = 1200, max = 530000, px = (v) => x0 + (v / max) * W;
  [0, 100000, 200000, 300000, 400000, 500000].forEach((v) => out.push({ m: "line", x1: px(v), y1: 362, x2: px(v), y2: 600, w: 1, c: "rule" }, { m: "text", x: px(v), y: 636, size: 25, mute: 1, al: "middle", text: v ? `${v / 1000}k` : "0" }));
  [[A, 420, "tan"], [B, 520, "blue"]].forEach(([c, y, col], i) => {
    out.push({ m: "rect", x: px(c.l[0]), y: y - 12, w: px(c.h[0]) - px(c.l[0]), h: 24, r: 12, c: col, grow: "x", d: 0.5 + i * 0.25 }, { m: "dot", x: px(c.e[0]), y, r: 13, c: "ink", d: 0.9 + i * 0.25 },
      { m: "text", x: 132, y: y + 9, size: 27, wt: 700, text: c.id }, { m: "text", x: px(c.l[0]) - 14, y: y + 9, size: 26, wt: 650, al: "end", text: `low ${Math.round(c.l[0]).toLocaleString("en-IN")}` },
      { m: "text", x: px(c.h[0]) + 14, y: y + 9, size: 26, wt: 650, text: `high ${Math.round(c.h[0]).toLocaleString("en-IN")}` });
  });
  out.push({ m: "text", x: px(A.e[0]), y: 372, size: 27, wt: 700, al: "middle", text: `both expected: ${Math.round(A.e[0]).toLocaleString("en-IN")} views` });
  return out;
}
function table(x, y, cols, rows, size = 29) {
  const out = [], h = size * 2.35;
  rows.forEach((r, i) => {
    let u = x;
    const yy = y + i * h;
    r.forEach((t, j) => {
      const num = j > 0 && (cols.length > 3 || j === cols.length - 1);
      out.push({ m: "text", x: num ? u + cols[j] - 12 : u, y: yy + size * 1.4, size, al: num ? "end" : "start", wt: i === 0 ? 700 : j === 0 || j === cols.length - 1 ? 640 : 440, text: t, d: 0.15 + i * 0.05, max: num ? 0 : cols[j] - 20 });
      u += cols[j];
    });
    out.push({ m: "line", x1: x, y1: yy + h - 6, x2: x + cols.reduce((a, b) => a + b, 0), y2: yy + h - 6, w: i === 0 ? 2.5 : 1, c: i === 0 ? "ink" : "rule" });
  });
  out.grid = { x, y, cols, rows, size };
  return out;
}
