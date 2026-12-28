// The worked example in the report: one brief, the plan, and the reasons, exactly as the prototype gives them.
//   node tools/example.mjs     writes report/example.json
import fs from "node:fs";
import team from "../deck/src/team.js";
globalThis.window = {};
const at = (p) => new URL(`../${p}`, import.meta.url);
const { Engine, SAMPLES } = await import(at("app/src/engine.js"));
const E = new Engine(JSON.parse(fs.readFileSync(at("app/src/data.json")))), s = E.start(SAMPLES[0].read), p = E.plan(s);
const test = JSON.parse(fs.readFileSync(at("results/final/plan.json"))).clean.dates.at(-1);
const plan = p.chosen.map((x) => ({ ...x, followers: E.C[x.i].f, usual: E.C[x.i].u, risk: E.C[x.i].r, why: E.whyIn(s, p, x.id), short: `Value rank ${E.rank(p).get(x.i).place}. Expects ${(x.expected / x.posts / E.C[x.i].u).toFixed(1)} times its usual views. Posts about ${E.topicsOf(E.C[x.i]).map((q) => q.n).join(", ")}`, earned: test.full_plan.find((y) => y.creator === x.id && y.posts === x.posts)?.earned ?? null }));
const same = plan.length === test.full_plan.length && plan.every((x) => x.earned !== null);
if (!same) throw new Error("The prototype's plan is not the plan that was tested");
const rejected = E.rejected(s, p, 4).map((r) => ({ ...r, price: E.C[r.i].p, risk: E.C[r.i].r, why: E.whyOut(s, p, r.id) }));
const tip = plan.map((x) => E.tipping(s, p, x.id)).filter(Boolean);
const tips = [...tip].filter((x) => x.drop != null).sort((a, b) => a.drop - b.drop).slice(0, 3);
const on = E.apply(s, { must_match_topics: true });
const key = (q) => q.chosen.map((x) => `${x.id}x${x.posts}`).sort().join(), change = (name, e) => { const r = E.apply(s, e); return { name, same: key(r.p) === key(p), creators: r.p.chosen.length, posts: r.p.t.posts, spend: r.p.t.spend, expected: r.p.t.expected, low: r.p.t.low }; };
const out = { date: test.date, brief: SAMPLES[0].text, read: { categories: s.read.categories, avoid: s.read.avoid, topics: s.read.topics.length }, eligible: p.eligible, total: p.t, earned: plan.reduce((a, x) => a + x.earned, 0), plan, rejected, tips, strict: { expected: on.p.t.expected, creators: on.p.chosen.map((x) => x.id) }, checks: E.checks(s, p),
  pair: ["GA-0279", "GA-0917"].map((id) => { const i = E.at.get(id), c = E.C[i]; return { id, price: c.p, expected: c.e[0], low: c.l[0], high: c.h[0], risk: c.r, rank: E.rank(p).get(i).place }; }),
  changes: [change("Leave out ST-1499", { leave_out: ["ST-1499"] }), change("Cut the budget to ₹6,00,000", { budget: 600000 }), change("At least 12 creators", { min_creators: 12 }), change("At most 20% on one creator", { max_share_percent: 20 }), change("Ignore risk", { caution: 0 }), change("Judge by the low estimate only", { caution: 100 })] };
fs.writeFileSync(at("report/team.json"), JSON.stringify(team));          // the report reads the same names as the deck
fs.writeFileSync(at("report/example.json"), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ ...out, plan: plan.map((x) => [x.id, x.posts, x.amount, Math.round(x.expected), Math.round(x.low), Math.round(x.high), Math.round(x.earned), x.risk, x.why.join(" ")]) }, null, 1));
