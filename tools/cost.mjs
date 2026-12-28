// What one plan costs to run, from the app's real prompts. Writes results/running_cost.json.
// Text only: the model's own thinking is billed too, and only the API can count it.
//   node tools/cost.mjs
import fs from "node:fs";
globalThis.window = {};
const at = (p) => new URL(`../${p}`, import.meta.url);
const { Engine, SAMPLES } = await import(at("app/src/engine.js")), { Talker } = await import(at("app/src/talk.js"));
const D = JSON.parse(fs.readFileSync(at("app/src/data.json"))), E = new Engine(D), T = new Talker(E), part = {};
const PRICE = { model: "claude-opus-5-6", input_per_million: 4, output_per_million: 20, characters_per_token: 2.5 };
let s = E.start(SAMPLES[0].read), p = E.plan(s), mark = { in: 0, out: 0 };
const api = { E, now: () => ({ s, p }), change(e) { const r = E.apply(s, e); s = r.s; p = r.p; return { legal: true, ...E.summary(s, p) }; }, preview: () => ({}) };
const took = (name) => { const a = Math.round(T.used.in - mark.in), b = Math.round(T.used.out - mark.out); part[name] = { input_tokens: a, output_tokens: b, dollars: +((a * PRICE.input_per_million + b * PRICE.output_per_million) / 1e6).toFixed(4) }; mark = { in: T.used.in, out: T.used.out }; };

T.model = Object.assign(async (q, { tools } = {}) => { const r = tools.find((t) => t.name === "change_plan").execute({ budget: 600000 }); return { text: `Done. The plan now backs ${r.creators} creators for ₹6,00,000 and should bring ${(r.expected_views / 1e6).toFixed(2)} million views, which is less than before because the budget is smaller.` }; },
  { json: async (q) => (/^Read this/.test(q) ? { product: "Budget gaming headset", goal: "Launch awareness", audience: "Students", categories: SAMPLES[0].read.categories, topics: SAMPLES[0].read.topics.slice(0, 30), avoid: SAMPLES[0].read.avoid, budget: 1000000, limits: {} } : { decision: "cap", reason: "A silence of 213 days could be deleted posts, but an honest creator could also have taken a long break. Buying one post keeps most of the value while limiting the damage if the record is false." }) });
await T.read(SAMPLES[0].text); took("reading_the_brief");
// one dispute: the featured date has none, so raise one creator's risk into the doubtful zone to size the prompt
const c = E.C[p.chosen[1].i], was = c.r; c.r = 0.5; const q = E.plan(s); await T.settle(s, q); c.r = was; s.rulings.clear(); took("settling_one_dispute");
await T.answer("Cut the budget to ₹6,00,000", api); took("answering_one_question");
const times = []; for (let i = 0; i < 40; i++) times.push(E.plan(E.start(SAMPLES[0].read)).ms); times.sort((a, b) => a - b);
const f = at("results/running_cost.json"), old = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f)) : {};
const out = { ...old, language_model: { ...PRICE, parts: part, dollars_per_plan: +Object.values(part).reduce((a, x) => a + x.dollars, 0).toFixed(3), note: "estimated from text length; excludes the model's own thinking" }, replan_ms: { median: +times[20].toFixed(1), slowest: +times.at(-1).toFixed(1) } };
fs.writeFileSync(f, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1));
