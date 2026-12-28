// Checks the app's plain-rules path on real wording. Every bug found in review is a case here.
//   node tools/check_app.mjs
import fs from "node:fs";
globalThis.window = {};
const at = (p) => new URL(`../${p}`, import.meta.url);
const { Engine, SAMPLES } = await import(at("app/src/engine.js")), { Talker, amounts, budgetIn, invented, limitsIn, rulesRead, checkReply } = await import(at("app/src/talk.js")), { broken } = await import(at("shared/planner.js"));
const D = JSON.parse(fs.readFileSync(at("app/src/data.json"))), E = new Engine(D);
let bad = 0, n = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log("FAIL", what, "->", typeof got === "string" ? got.slice(0, 260) : JSON.stringify(got)); } };
function session(k = 0, tested = false) {               // the wording cases run with the topic check on
  let s = E.start({ ...SAMPLES[k].read, tested }), p = E.plan(s);
  const api = { E, now: () => ({ s, p }), change(e) { const r = E.apply(s, e); if (!r.message) ({ s, p } = r); return E.report(r); }, preview: (e) => E.report(E.apply(s, e)) };
  const T = new Talker(E);
  return { api, T, say: async (t) => (await T.answer(t, api)).text, get s() { return s; }, get p() { return p; } };
}
const legal = (x, t) => { const items = x.p.items; ok(x.p.ok && !broken(x.p.posts, items, x.s.limits).length, `legal after "${t}"`, x.p.t); };

// one message from a fresh plan, and what must be true afterwards
const L = (k, v) => (x) => x.s.limits[k] === v, B = (v) => L("budget", v), same = (x) => x.s.limits.budget === 1000000 && x.s.caution === 0.25 && !x.s.out.size && !x.s.must.size && x.s.limits.minCreators === 4 && x.s.limits.maxMega === 2 && x.s.limits.maxPosts === 3 && x.s.limits.maxShare === 0.35;
const CASES = [
  ["Cut the budget to ₹6,00,000", B(600000)], ["cut budget to 6L", B(600000)], ["budget of six lakh", B(600000)], ["make it 7.5 lakh", B(750000)], ["Rs. 8 lakh budget", B(800000)], ["reduce the budget to 600000", B(600000)], ["budget of 0.8 million", B(800000)],
  ["Raise the budget by ₹1,00,000", B(1100000)], ["increase budget by 2 lakh", B(1200000)], ["Cut the budget by 2 lakh", B(800000)], ["budget 30 lakh", (x, r) => x.s.limits.budget === 2000000 && /20,00,000/.test(r) && !/now ₹30/.test(r)], ["budget ₹55,000", (x, r) => x.s.limits.budget === 60000 && !/now ₹55/.test(r)],
  ["spend no more than ₹2,00,000 on any one creator", (x) => x.s.limits.budget === 1000000 && Math.abs(x.s.limits.maxShare - 0.2) < 1e-9], ["don't spend more than 1 lakh per creator", (x) => x.s.limits.budget === 1000000 && Math.abs(x.s.limits.maxShare - 0.1) < 1e-9], ["no more than 12.5% on one creator", L("maxShare", 0.125)], ["spend at most 20% on one creator", L("maxShare", 0.2)],
  ["Is this risky?", same], ["Is this plan safe?", same], ["Are these creators safe for kids?", same], ["This plan looks too risky", (x) => x.s.caution > 0.25], ["don't be too risky", (x) => x.s.caution > 0.25], ["play it safer", (x) => x.s.caution > 0.25], ["Be less careful", (x) => x.s.caution === 0], ["be bolder", (x) => x.s.caution === 0],
  ["Why did you include GA-2318?", (x, r) => same(x) && /GA-2318 is in the plan/.test(r)], ["Why did you leave out GA-1712?", (x, r) => same(x) && /not in the plan/.test(r)], ["Don't remove GA-2318", (x) => x.s.must.has("GA-2318") && !x.s.out.size], ["Drop GA-2318 to one post", (x) => !x.s.out.size && x.p.posts[E.at.get("GA-2318")] <= 1],
  ["Keep GA-2318 and drop GA-0604", (x) => x.s.must.has("GA-2318") && x.s.out.has("GA-0604") && !x.s.out.has("GA-2318")], ["Drop GA-2318 and GA-0604", (x) => x.s.out.has("GA-2318") && x.s.out.has("GA-0604")], ["leave out ST-1499 please", (x) => x.s.out.has("ST-1499")],
  ["get me 10 million views", same], ["can we reach 1 million views?", same], ["Why are there no creators with a million followers?", same], ["Only one creator above a million", L("maxMega", 1)], ["no big names", L("maxMega", 0)], ["at most 1 with a million followers", L("maxMega", 1)], ["no celebrities please", L("maxMega", 0)],
  ["budget 6,00,000 and at least 6 creators", (x) => x.s.limits.budget === 600000 && x.s.limits.minCreators === 6], ["budget ₹6,00,000, no more than 2 posts each", (x) => x.s.limits.budget === 600000 && x.s.limits.maxPosts === 2], ["Set the budget to 6 lakhs and leave out GA-2318", (x) => x.s.limits.budget === 600000 && x.s.out.has("GA-2318")],
  ["at least 13 creators", L("minCreators", 13)], ["at least 20 creators", L("minCreators", 20)], ["use at least eight creators", L("minCreators", 8)], ["at least 2 posts per creator", (x) => x.s.limits.minCreators === 4], ["no more than 2 posts each", L("maxPosts", 2)], ["only one post each", L("maxPosts", 1)],
  ["Was this data from 2019?", (x, r) => same(x) && /2019/.test(r) && !/GA-2019/.test(r)], ["What happened after September 2019?", (x, r) => same(x) && !/GA-2019/.test(r)], ["remove GA-9999", (x, r) => same(x) && /no creator with the code/.test(r)], ["drop XX-1234", (x, r) => same(x) && /no creator with the code/.test(r)],
  ["What is the budget?", (x, r) => same(x) && /10,00,000/.test(r)], ["What age is the audience?", (x, r) => same(x) && /do not know/.test(r)], ["Who did you leave out?", (x, r) => same(x) && /strongest/.test(r)], ["What would change this plan?", (x, r) => same(x) && /below our estimate/.test(r)], ["Any risk?", same], ["How many views do we expect?", (x, r) => same(x) && /million views/.test(r)],
  ["What if we cut the budget to 6 lakh?", (x, r) => same(x) && /do it/.test(r)], ["hello", same], ["", same], ["Can you cut the budget to 6 lakh?", B(600000)],
];
for (const [t, want] of CASES) { const x = session(); const r = await x.say(t); ok(want(x, r), t, r); legal(x, t); const fig = invented(r, [E.summary(x.s, x.p), t, "0 1 2 3 4 5"].map((q) => JSON.stringify(q)).join(" ")); if (/^The budget is now/.test(r)) ok(!fig.filter((q) => /million/.test(q)).some((q) => !r.includes("costs") && !r.includes("adds")), `figures in "${t}"`, fig); }

// sequences
{ const x = session(); await x.say("Cut the budget to ₹6,00,000"); const r = await x.say("Add ST-1499"); ok(!x.s.must.has("ST-1499") && /left the plan as it was/.test(r), "a creator who cannot fit is refused", r); ok(!E.rejected(x.s, x.p).some((q) => q.id === "ST-1499"), "near misses are legal", E.rejected(x.s, x.p)); const w = await x.say("Why not ST-1499?"); ok(/35%/.test(w), "says the share limit", w); }
{ const x = session(); await x.say("Keep ST-1499"); const r = await x.say("Cut the budget to ₹6,00,000"); ok(x.s.limits.budget === 1000000 && /ST-1499/.test(r), "a held creator is not dropped in silence", r); }
{ const x = session(); await x.say("What if we cut the budget to 6 lakh?"); await x.say("do it"); ok(x.s.limits.budget === 600000, "what if, then do it", x.s.limits); }
{ const x = session(); await x.say("drop GA-2318"); const w = await x.say("why not GA-2318?"); ok(/You left this creator out/.test(w), "knows who left them out", w); }
{ const x = session(); x.T.model = async (q, { tools } = {}) => { tools?.find((t) => t.name === "change_plan").execute({ budget: 600000 }); return { text: "Expect 99.9 million views." }; }; const r = await x.say("cut it to 6 lakh"); ok(x.s.limits.budget === 600000 && /6,00,000/.test(r) && !/99\.9/.test(r), "a refused model answer describes the current plan", r); }

// the headset brief opens on exactly the plan that was tested, and the topic check can be switched in words
{ const T = JSON.parse(fs.readFileSync(at("results/final/plan.json"))).clean.dates.at(-1), key = (a) => a.map((x) => `${x.id || x.creator}x${x.posts}`).sort().join(" "), read = await new Talker(E).read(SAMPLES[0].text);
  const s = E.start(read, { budget: read.budget }), p = E.plan(s); ok(key(p.chosen) === key(T.full_plan), "opens on the tested plan", key(p.chosen)); ok(Math.abs(p.t.expected / T.expected - 1) < 0.002 && Math.abs(E.outcome(p).total / T.earned.full - 1) < 1e-6, "with the tested totals", [p.t.expected, T.expected]);
  ok(E.checks(s, p).some((x) => x.id === "ST-0084" && /none of its recent posts/.test(x.text)), "warns about the off-topic creator", E.checks(s, p));
  for (const [t, want] of [["Only creators who post about my topics", true], ["turn on the topic check", true], ["Recent posts must match the brief", true], ["Which creators are on topic?", false], ["What is the topic check?", false]]) { const x = session(0, true), r = await x.say(t); ok(x.s.strict === want && (want ? !x.p.posts[E.at.get("ST-0084")] : key(x.p.chosen) === key(T.full_plan)), `topic check: ${t}`, r); legal(x, t); }
  { const x = session(0, true); await x.say("turn on the topic check"); await x.say("turn off the topic check"); ok(key(x.p.chosen) === key(T.full_plan), "topic check off again", key(x.p.chosen)); }
  for (const k of [1, 2]) ok(session(k).s.strict && E.start(SAMPLES[k].read).strict, `topic check is on for ${SAMPLES[k].name}`); }

{ const x = session(); await x.say("Leave out ST-1499"); await x.say("Cut the budget to ₹6,00,000"); const w = await x.say("Why not ST-1499?"); ok(/You left this creator out/.test(w) && /35%/.test(w), "left out and too dear", w); }

// with a language model: "what if" may look but not touch, and a trial's figures may be quoted
{ const x = session(); let seen; x.T.model = async (q, { tools } = {}) => { seen = tools.find((t) => t.name === "try_change").execute({ budget: 600000 }); return { text: `That would bring about ${(seen.expected_views / 1e6).toFixed(2)} million views. Shall I make the change?` }; }; const r = await x.say("what if we cut the budget to 6 lakh?"); ok(x.s.limits.budget === 1000000 && seen.only_a_trial && /Shall I/.test(r), "a trial leaves the plan alone", r); }

// Claude may read the tested brief in its own way; the plan must still be the tested one
{ const T = new Talker(E); T.model = Object.assign(async () => ({ text: "" }), { json: async () => ({ product: "Gaming headset", goal: "Awareness", audience: "Students", categories: ["Gaming", "Entertainment"], topics: ["fortnite", "xbox"], avoid: ["violent or adult content"], avoidTopics: ["shooter", "gta"], budget: 1000000, limits: { minCreators: 9 } }) });
  const r = await T.read(SAMPLES[0].text), p = E.plan(E.start(r, { ...r.limits, budget: r.budget })), t = JSON.parse(fs.readFileSync(at("results/final/plan.json"))).clean.dates.at(-1); ok(r.by === "claude" && r.tested && p.t.spend === t.spend.full && p.chosen.length === t.full_plan.length, "Claude's reading keeps the tested plan", p.t);
  const o = await T.read(SAMPLES[1].text); ok(!o.tested && o.avoidTopics.length === 2, "other briefs use Claude's reading", o); }

// what a real model stumbled over: silent caps, no way back, and a guard that minded the sign
{ const x = session(), a = x.api.change({ budget: 3000000 }), b = x.api.change({ max_posts_each: 9 }); ok(a.notes?.length === 1 && /₹20,00,000/.test(a.notes[0]) && b.notes?.length === 1, "a capped value is said out loud", [a.notes, b.notes]); const c = x.api.change({ reset: true }); ok(x.s.limits.budget === 1000000 && x.s.limits.maxPosts === 3 && !c.notes, "reset goes back to the first plan", c); }
ok(!invented("Adding them would add about 400 views.", '{"change":-400}').length && invented("About 401 views.", '{"change":-400}').length === 1, "the guard ignores a minus sign, not a wrong figure");
ok(invented("Between 10-25 creators.", '{"n":10}').length === 1, "the second half of a range is checked too");

// a change that lets in a doubtful creator says so, and the case is settled before approval
{ const T = new Talker(E), r = rulesRead("Launching a trekking backpack for college students. Travel and outdoor creators please. Budget is 9 lakh, at most 2 posts each.", D); let s = E.start({ ...r, categories: ["Travel & Events", "Sports", "People & Blogs"] }, { ...r.limits, budget: 900000 }), found = 0;
  for (const b of [900000, 700000, 550000, 450000, 350000, 250000]) { const q = E.apply(s, { budget: b }); if (q.message) continue; s = q.s; const doubtful = q.p.chosen.filter((x) => E.C[x.i].r >= 0.4); found += doubtful.length; const sum = E.summary(s, q.p); ok(doubtful.every((x) => sum.auditor_doubts.some((d) => d.creator === x.id && d.evidence.length) && x.posts === 1), `doubts are reported and capped at ${b}`, sum.auditor_doubts); if (doubtful.length) { ok(/^The Auditor doubts/.test(E.checks(s, q.p)[0].text), "a real doubt comes first in the checks", E.checks(s, q.p)[0].text); const n = await T.settle(s, q.p); ok(n === doubtful.length && doubtful.every((x) => s.rulings.get(x.id)?.decision === "cap"), "each doubt gets a ruling", [...s.rulings]); s.rulings.clear(); } }
  ok(found > 0, "the case really occurs", found); }

// how claude.ai really behaves: text from every round arrives joined, and some failures pass
{ const run = async (rounds, text) => { const x = session(); x.T.model = async (q, { tools, onText }) => { let t = ""; for (const [say, tool, input] of rounds) { t += (t ? "\n\n" : "") + say; if (say) onText({ text: t, delta: say }); if (tool) await tools.find((k) => k.name === tool).execute(input); } return { text: t }; }; return [await x.say(text), x]; };
  const [a] = await run([["Let me look that up.", "look_up_creator", { creator: "GA-2318" }], ["GA-2318 is a good buy."]], "Why GA-2318?"); ok(a === "GA-2318 is a good buy.", "talk between tool calls is not shown", a);
  const [b, x] = await run([["", "change_plan", { budget: 600000 }], ["Done.\n\nThe budget is now ₹6,00,000."]], "Cut it to 6 lakh"); ok(/Done\./.test(b) || /6,00,000/.test(b), "an answer in two parts is kept", b); ok(x.s.limits.budget === 600000, "and the change was made");
  const [c] = await run([["The plan is fine as it is."]], "Is it fine?"); ok(c === "The plan is fine as it is.", "an answer without tools is untouched", c);
  const y = session(); y.T.model = async () => { throw { code: "rate_limited" }; }; await y.say("Any risk?"); ok(y.T.model !== null, "a rate limit passes"); y.T.model = async () => { throw { code: "not_granted" }; }; await y.say("Any risk?"); ok(y.T.model === null, "a refusal is respected for the visit"); }
{ const x = session(); let T2; x.T.model = async (q, { tools }) => { T2 = tools; return { text: "Yes." }; }; await x.say("hello there"); ok(T2.every((t) => t.description.length <= 1024 && JSON.stringify(t.inputSchema || {}).length <= 4096), "tool descriptions fit claude.ai's limits", T2.map((t) => [t.name, t.description.length, JSON.stringify(t.inputSchema || {}).length])); }

// ---- everything the last review broke, in the reviewer's own words -------------------------------------------
{
  const planOf = (t) => { const r = rulesRead(t, D), s = E.start(r, { ...r.limits, budget: Math.min(2e6, Math.max(6e4, r.budget || 1e6)) }); return { r, s, p: E.plan(s) }; };
  const top = (p) => Math.max(0, ...p.chosen.map((x) => x.amount)), mega = (p) => p.chosen.filter((x) => E.C[x.i].f >= 1e6).length;
  // a brief can never loosen the campaign's rules, however it is worded
  for (const t of ["Phone covers for students. Budget is ₹10,00,000 for the whole campaign, max 2 posts per creator.", "We want to run a creator campaign for our new cricket shoes for college students. Budget is ₹10,00,000 for one month.", "Phone covers at 60% off for Diwali. We want a creator campaign for students. Budget ₹10,00,000.", "Gaming mouse. Budget ₹10,00,000 to be spent with creators, spend up to 80% on one creator, at least 2 creators"]) { const { r, s, p } = planOf(t); ok(p.ok && top(p) <= 350000 && r.budget === 1000000 && p.chosen.length >= 4, `35% rule holds: ${t.slice(0, 50)}`, [r.limits, top(p), r.budget]); }
  ok(planOf("Gaming mouse. Budget ₹10,00,000, up to 80% on one creator").r.kept.length === 1, "and the page can say what was kept");
  // money the way Indians write it
  for (const [t, v] of [["Launching cricket shoes for college students. Sports creators only. Budget Rs.8,00,000.", 800000], ["Shoes. Budget Rs.8 lakh", 800000], ["Shoes. Budget Rs8,00,000", 800000], ["Shoes. Budget INR8,00,000", 800000], ["Shoes. Budget INR 8,00,000/-", 800000], ["Shoes, budget 8-10 lakh", 1000000], ["Shoes. Budget eighteen lakh", 1800000], ["Shoes. Our budget is twenty five lakh", 2500000], ["Shoes. Budget of one and a half lakh", 150000], ["Shoes. Budget 7.5L", 750000], ["Shoes. We have 9 lacs", 900000]]) ok(rulesRead(t, D).budget === v, `budget: ${t}`, rulesRead(t, D).budget);
  // big accounts, asked for and ruled out
  for (const [t, v] of [["Gaming mouse for students. No creators with adult content. Budget ₹10,00,000.", undefined], ["New football boots for students. Do not take creators with more than 1 million followers. Budget ₹10,00,000.", 0], ["Football boots. No big accounts please. Budget 10 lakh", 0], ["Football boots. Nobody with a million followers. Budget 10 lakh", 0], ["Football boots, only one creator with a million followers. Budget 10 lakh", 1], ["Football boots without any mega influencers. Budget 10 lakh", 0]]) { const { r, p } = planOf(t); ok(r.limits.maxMega === v && (v === undefined || mega(p) <= v), `big accounts: ${t.slice(0, 70)}`, r.limits); }
  { const { r, p } = planOf("Kids toys and dolls. Budget ₹10,00,000, atleast 10 creators and atmost 2 posts each."); ok(r.limits.minCreators === 10 && r.limits.maxPosts === 2 && p.chosen.length >= 10, "atleast and atmost", r.limits); }
  // topics judges may choose
  for (const t of ["Travel bags for families going on holidays. Budget ₹10,00,000.", "Trekking backpack for college students. Budget 8 lakh", "Hotel booking app for young travellers. Budget 10 lakh", "Luggage for frequent flyers who love trips. Budget ₹9,00,000"]) { const { p } = planOf(t); ok(p.ok, `travel gives a plan: ${t.slice(0, 40)}`, p.eligible); }
  { const { r, s, p } = planOf("Healthy pet food for dogs and cats, new pet parents. Budget ₹10,00,000."), pet = new Set(["dog", "cat", "animal", "pet", "dogs", "animals"].map((x) => E.topicAt.get(x))), good = p.chosen.filter((x) => { const k = E.C[x.i].k; return k.filter((q) => q.some((y) => pet.has(y))).length >= 0.2 * k.length; }).reduce((a, x) => a + x.amount, 0); ok(p.ok && good > 0.7 * p.t.spend && !r.topics.includes("recipe"), "pet food goes to pet channels, not cooks", [good, p.t.spend, r.categories]); }
  { const { r } = planOf("India's No 1 cooking oil, looking for recipe creators. Budget 8 lakh."); ok(r.topics.includes("recipe") && r.budget === 800000, "No 1 is not a ban", r.topics.slice(0, 4)); }
}
{
  const H = E.C.map((c) => c.id), held = (x, id) => x.s.must.has(id), outOf = (x, id) => x.s.out.has(id), limit = (x, id) => x.s.caps.get(id);
  const S = [
    // no means no
    ["Don't include GA-2318", (x) => outOf(x, "GA-2318") && !held(x, "GA-2318")], ["I don't want GA-2318 in the plan", (x) => outOf(x, "GA-2318")], ["don't keep GA-2318", (x) => outOf(x, "GA-2318")], ["Do not include ST-1499", (x) => outOf(x, "ST-1499")], ["Keep GA-0604 not GA-0858", (x) => held(x, "GA-0604") && outOf(x, "GA-0858")], ["Add GA-2318 instead of GA-0604", (x) => held(x, "GA-2318") && outOf(x, "GA-0604")], ["Leave GA-2318 in", (x) => !outOf(x, "GA-2318")], ["Cannot drop GA-0604", (x) => !outOf(x, "GA-0604")], ["Do not drop GA-0604", (x) => !outOf(x, "GA-0604")],
    ["Do not spend more than ₹1,00,000 per creator", (x) => x.p.chosen.every((c) => c.amount <= 100000)], ["Don't spend more than ₹1,00,000 per creator", (x) => x.p.chosen.every((c) => c.amount <= 100000)],
    // the budget is not a cap on one creator
    ["Set the budget to 8 lakh for now and no more than 2 posts per creator", (x) => x.s.limits.budget === 800000 && x.s.limits.maxPosts === 2 && Math.abs(x.s.limits.maxShare - 0.35) < 1e-9], ["No creators with adult content", (x) => x.s.limits.maxMega === 2],
    // questions do not change anything
    ...["Should we drop GA-0604?", "Wouldn't it be better to drop GA-0604?", "Explain why you did not drop GA-0604", "If I cut the budget to 6 lakh, what happens?", "Hmm, what if we cut the budget to 6 lakh?", "Would it be better to cut the budget to 6 lakh?", "What would happen if we cut the budget to 6 lakh?", "Can we do it in 5 lakh?"].map((t) => [t, (x) => x.s.limits.budget === 1000000 && !x.s.out.size && !x.s.must.size]),
    ["What would happen if we cut the budget to 6 lakh?", (x, r) => /4\.\d+ million/.test(r) && /do it/.test(r)], ["Can you cut the budget to 6 lakh?", (x) => x.s.limits.budget === 600000], ["Could you please drop GA-0604?", (x) => outOf(x, "GA-0604")],
    // from X to Y, reset to, by a share
    ["Change the budget from 10 lakh to 6 lakh", (x) => x.s.limits.budget === 600000], ["Budget was 10 lakh, now 6 lakh", (x) => x.s.limits.budget === 600000], ["bring the budget down from ₹10,00,000 to ₹7,00,000", (x) => x.s.limits.budget === 700000], ["Reset the budget to ₹8,00,000", (x) => x.s.limits.budget === 800000], ["Cut the budget to Rs.6,00,000", (x) => x.s.limits.budget === 600000], ["Cut the budget by 10%", (x) => x.s.limits.budget === 900000], ["Increase the budget by 20 percent", (x) => x.s.limits.budget === 1200000], ["halve the budget", (x) => x.s.limits.budget === 500000], ["Cut the budget to six lakh and cut GA-0604 to one post", (x) => x.s.limits.budget === 600000 && !outOf(x, "GA-0604") && limit(x, "GA-0604") === 1],
    // one creator's posts are not everyone's
    ["Buy only one post from GA-0604", (x) => limit(x, "GA-0604") === 1 && x.s.limits.maxPosts === 3 && x.p.posts[E.at.get("GA-0604")] <= 1], ["Give GA-0604 at most 2 posts", (x) => limit(x, "GA-0604") === 2 && x.s.limits.maxPosts === 3], ["Cut GA-0604 to 1", (x) => limit(x, "GA-0604") === 1 && !outOf(x, "GA-0604")], ["cut GA-0604's posts to one post", (x) => limit(x, "GA-0604") === 1 && !outOf(x, "GA-0604")], ["At most 2 posts from each creator", (x) => x.s.limits.maxPosts === 2],
    // things a judge will ask
    ["How much are we spending?", (x, r) => /9,96,000/.test(r) && /4,000/.test(r)], ["What is the worst case?", (x, r) => /2\.12 million/.test(r)], ["Why only 8 creators?", (x, r) => /inside your limits/.test(r)], ["Why these creators?", (x, r) => /inside your limits/.test(r)], ["Which topics are growing?", (x, r) => /grow fastest/.test(r)], ["Also avoid gambling", (x, r) => /Edit the brief/.test(r)], ["Focus on mobile gaming creators only", (x, r) => /Edit the brief/.test(r)],
    ["at least 45 creators", (x, r) => !/At least 45 creators\./.test(r) && /between 1 and 40/.test(r)], ["at least 0 creators", (x, r) => !/At least 0/.test(r)],
    // campaign rules may be passed, but not in silence
    ["Allow up to 60% of the budget on one creator", (x, r) => /campaign/.test(r) && E.checks(x.s, x.p).some((c) => /campaign rule/.test(c.text)) === x.p.chosen.some((c) => c.amount > 350001)], ["At least 2 creators", (x, r) => /campaign/.test(r)],
  ];
  for (const [t, want] of S) { const x = session(0, true), r = await x.say(t); ok(want(x, r), t, r); legal(x, t); }
  const seq = async (lines, want, what, k = 0) => { const x = session(k, k === 0); let r; for (const l of lines) r = await x.say(l); ok(want(x, r), what || lines.join(" | "), r); legal(x, lines.at(-1)); return x; };
  await seq(["Set the budget to 20 lakh and spend no more than 1 lakh on any one creator"], (x) => x.s.limits.budget === 2000000 && x.p.chosen.every((c) => c.amount <= 100000));
  await seq(["No more than ₹1,00,000 on any one creator", "Raise the budget to ₹20,00,000"], (x) => x.p.chosen.every((c) => c.amount <= 100000), "a rupee cap stays in rupees");
  await seq(["No more than ₹1,00,000 on any one creator", "no more than 30% on one creator"], (x) => Math.abs(x.s.limits.maxShare - 0.3) < 1e-9 && !x.s.each, "a percentage replaces it");
  await seq(["What if we cut the budget to 6 lakh?", "ok but make it 7 lakh instead"], (x) => x.s.limits.budget === 700000);
  await seq(["What if we cut the budget to 6 lakh?", "yes, and also drop GA-0604"], (x) => x.s.limits.budget === 600000 && outOf(x, "GA-0604"));
  await seq(["What if we cut the budget to 6 lakh?", "Okay, looks good"], (x) => x.s.limits.budget === 1000000, "looks good is not a yes to a trial");
  await seq(["Should we drop GA-0604?", "ok do it"], (x) => outOf(x, "GA-0604"));
  await seq(["Drop ST-0084", "keep GA-2318", "Reset the budget to ₹8,00,000"], (x) => x.s.limits.budget === 800000 && outOf(x, "ST-0084") && held(x, "GA-2318"), "reset the budget keeps the other changes");
  for (const t of ["Stop holding GA-0604", "Release GA-0604", "No need to keep GA-0604"]) await seq(["keep GA-0604", t], (x) => !held(x, "GA-0604") && !outOf(x, "GA-0604"));
  // the price of having someone back is the price of having them back
  for (const [k, id] of [[0, "GA-0604"], [1, "EN-1534"], [2, "PB-0169"]]) { const x = session(k, k === 0); await x.say(`Drop ${id}`); const before = x.p.t.expected, w = await x.say(`Why not ${id}?`), said = w.match(/would (raise|lower) the (?:plan’s )?expected total by ([\d.,]+)(k| million)?/); await x.say(`bring back ${id}`); const d = x.p.t.expected - before, v = said ? (said[1] === "raise" ? 1 : -1) * +said[2].replace(/,/g, "") * (said[3] === "k" ? 1e3 : said[3] ? 1e6 : 1) : NaN; ok(Math.abs(v - d) <= Math.max(600, 0.02 * Math.abs(d)), `why not ${id} gives the true price`, [w, Math.round(d)]); }
  // held creators are explained as held
  { const x = await seq(["Add GA-1712"], (y) => held(y, "GA-1712")), w = await x.say("Why is GA-1712 here?"); ok(/You asked us to keep/.test(w), "says who asked for them", w); }
  for (const [k, id] of [[0, "HS-0049"], [1, "GA-2318"], [0, "GA-0597"]]) { const x = session(k, k === 0); await x.say(`Keep ${id}`); const c = E.checks(x.s, x.p).filter((q) => q.id === id).map((q) => q.text).join(" "); ok(!x.p.posts[E.at.get(id)] || (/does not fit the brief/.test(c) && !/right category|passes our fit rule/.test(c)), `held but unfit: ${id}`, c); }
  // the Auditor's part in a no
  { const x = session(2), first = E.rejected(x.s, x.p).find((r) => E.C[r.i].r >= 0.4); if (first) { const w = await x.say(`Why not ${first.id}?`); ok(/Auditor puts the risk/.test(w), "a doubt is part of the answer", w); } else ok(true, "none doubtful among the first"); x.s.rulings.set("SP-2181", { decision: "drop", reason: "Too long a silence.", by: "claude" }); const p = E.plan(x.s); ok(!E.rejected(x.s, p).some((r) => r.id === "SP-2181") && /spend nothing/.test(E.whyOut(x.s, p, "SP-2181").join(" ")), "someone ruled out is not offered as a near miss", E.whyOut(x.s, p, "SP-2181")); }
  { const x = session(1), w = await x.say("Why not HS-2015?"); ok(!(/Everyone in the plan brings more/.test(w) && /would raise the expected total/.test(w)), "no contradiction", w); }
  // the list of near misses starts with the best value
  { const x = session(0, true), r = E.rejected(x.s, x.p); ok(r[0].id === "GA-2318" && r.every((q, i) => !i || q.place > r[i - 1].place), "near misses are in order of value", r); }
  // a doubtful creator the manager insists on still gets a ruling, whatever the risk
  { const doubtful = E.C.filter((c) => c.r >= 0.4); let done = 0, n2 = 0; for (const c of doubtful.slice(0, 32)) { const x = session(0, true); await x.say(`Keep ${c.id}`); if (!x.p.posts[E.at.get(c.id)]) continue; n2++; await x.T.settle(x.s, x.p); if (x.s.rulings.has(c.id)) done++; } ok(n2 > 10 && done === n2, "every held doubtful creator is settled, so the plan can be approved", [done, n2]); }
}
{ // with a language model that misbehaves
  const run = async (text, reply, after) => { const x = session(0, true); let n = 0; x.T.model = async (q, o) => { const t = Array.isArray(reply) ? reply[Math.min(n++, reply.length - 1)] : reply; return { text: typeof t === "function" ? await t(o) : t }; }; const r = await x.say(text); return [r, x]; };
  for (const lie of ["This plan saves you ₹3.7 lakhs.", "Expect 8 crores of views.", "That is ₹4 Cr well spent.", "That costs ₹8L more.", "GA-0604 brings 20 thousand views.", "Expect 7mn views.", "It will bring five million more views.", "Expect about ninety-nine million views.", "You save twenty percent."]) { const [r] = await run("What do you think?", lie); ok(r !== lie, `invented: ${lie}`, r); }
  { const [r, x] = await run("Cut the budget to ₹6,00,000", "Done. The budget is now ₹6,00,000."); ok(x.s.limits.budget === 600000 && /The plan now backs/.test(r), "a false Done is caught and the change is made", r); }
  { const [r, x] = await run("Drop ST-1499", "Done: ST-1499 is out."); ok(outOf2(x, "ST-1499"), "a false Done without figures too", r); }
  { const [r] = await run("Make it 30 lakh", "I can't plan for ₹30 lakh, because ₹20 lakh is the most this tool can do."); ok(/30 lakh/.test(r) || /20,00,000/.test(r), "the manager's own figure may be repeated", r); }
  { const [r] = await run("Is it fine?", ""); ok(r.length > 10, "an empty answer is never shown", r); }
  { const [r, x] = await run("Cut the budget to ₹6,00,000", async (o) => { if (o?.tools) o.tools[0].execute({ budget: 600000 }); return ""; }); ok(x.s.limits.budget === 600000 && /6,00,000/.test(r), "silence after a change is replaced by a report of it", r); }
  { const x = session(0, true); let late; x.T.model = async (q, { tools }) => { late = tools[0]; tools[0].execute({ limit_posts: { "GA-0604": 1 }, must_include: ["GA-0604"] }); return { text: "Yes." }; }; await x.say("hello"); ok(x.s.caps.get("GA-0604") === 1 && x.s.must.has("GA-0604"), "Claude can limit one creator"); let no = 0; try { late.execute({ release: ["GA-0604"] }); } catch { no = 1; } ok(no && x.s.must.has("GA-0604"), "a tool call after the answer does nothing"); x.T.model = async (q, { tools }) => { tools[0].execute({ release: ["GA-0604"] }); return { text: "Yes." }; }; await x.say("hello"); ok(!x.s.must.has("GA-0604"), "and let one go"); }
  // a limit nobody wrote is not taken from Claude's reading; one that is written in words is
  { const T = new Talker(E); T.model = Object.assign(async () => ({ text: "" }), { json: async () => ({ product: "Sunscreen", categories: ["Howto & Style"], topics: ["makeup", "beauty"], avoid: [], budget: 1000000, limits: { minCreators: 9, maxMega: 0, maxPosts: 1 } }) }); const a = await T.read(SAMPLES[1].text), b = await T.read("Sunscreen for beauty channels. Nine creators at least, one post each, no celebrities. Budget 10 lakh"); ok(!a.limits.minCreators && a.limits.maxPosts == null, "invented limits are dropped", a.limits); ok(b.limits.minCreators === 9 && b.limits.maxPosts === 1 && b.limits.maxMega === 0, "limits in words are kept", b.limits); }
}
// ---- everything the second review broke
{
  const L = 100000, B = 10 * L;
  for (const [t, want] of [["Don't cut the budget to 6 lakh", B], ["Do not reduce the budget by 2 lakh", B], ["Never double the budget", B], ["No need to increase the budget", B], ["Don't cut the budget", B],
    ["Take 3 lakh off the budget", 7 * L], ["Knock 2 lakh off the budget", 8 * L], ["Spend 2 lakh less", 8 * L], ["Budget is reduced by 1.5 lakh", 8.5 * L], ["We have an extra 2 lakh", 12 * L], ["Set aside 1 lakh", 9 * L], ["Keep 1 lakh in reserve", 9 * L], ["Cut 2 lakh", 8 * L], ["Add 2 lakh to the budget", 12 * L], ["Reduce the budget by 2 lakh", 8 * L], ["We have 2 lakh more", 12 * L],
    ["Don't spend more than 6 lakh", 6 * L], ["Do not go over 6 lakh", 6 * L], ["Cut the budget from 10 lakh to 6 lakh", 6 * L], ["It is not 6 lakh, it is 8 lakh", 8 * L], ["Budget should not exceed 7 lakh", 7 * L], ["Cut the budget by 20%", 8 * L], ["Reduce the budget to 80%", 8 * L], ["Spend 20% less", B], ["6 lakh", 6 * L], ["Make it 7 lakh", 7 * L], ["We only have 5 lakh now", 5 * L],
    ["Limit any one creator to ₹1.5 lakh", B], ["Pay ST-1499 only 1 lakh", B], ["Give GA-0604 only 40,000", B], ["Cut the budget 6 lakh", B], ["Change the budget by 2 lakh", B]]) {
    const x = session(0), r = await x.say(t), w = t === "Spend 20% less" ? [8 * L] : [want]; ok(w.includes(x.s.limits.budget), `budget: ${t}`, [x.s.limits.budget, r]); if (want === B && w[0] === B) ok(!/budget is now/i.test(r), `no false change: ${t}`, r); }
  for (const [t, key, want] of [["Limit any one creator to ₹1.5 lakh", "maxShare", 0.15], ["No creator should get more than 20% of the budget", "maxShare", 0.2], ["Cap each creator at 25%", "maxShare", 0.25], ["Nobody should get more than 2 lakh", "maxShare", 0.2], ["Reduce the share limit to 25%", "maxShare", 0.25], ["Change the 35% limit to 20%", "maxShare", 0.2], ["₹1 lakh max per creator", "maxShare", 0.1],
    ["Raise minimum number of creators to 10", "minCreators", 10], ["Increase the minimum creators to 6", "minCreators", 6], ["Change the minimum to 6 creators", "minCreators", 6], ["Limit posts to 2 per creator", "maxPosts", 2], ["Maximum posts per creator 2", "maxPosts", 2], ["One post per creator only", "maxPosts", 1], ["Two posts each at most", "maxPosts", 2], ["Don't buy more than 2 posts from anyone", "maxPosts", 2], ["Remove the big names", "maxMega", 0], ["Don't remove the big names", "maxMega", 2]]) {
    const x = session(0), r = await x.say(t); ok(Math.abs(x.s.limits[key] - want) < 1e-9 && x.s.limits.budget === B, `limit: ${t}`, [x.s.limits, r]); }
  for (const [t, key, want] of [["Protein bar. No creator should get more than 20% of the budget. Budget 10 lakh.", "maxShare", 0.2], ["Protein bar. ₹1 lakh max per creator. Budget 10 lakh.", "maxShare", 0.1], ["Protein bar, budget 10 lakh. Cap each creator at 20%.", "maxShare", 0.2], ["Protein bar. Each creator should get no more than ₹2 lakh. Budget 10 lakh.", "maxShare", 0.2], ["Protein bar. At most 2 lakh per creator, 10 lakh in total.", "maxShare", 0.2]]) {
    for (const claude of [0, 1]) { const T = new Talker(E); if (claude) T.model = Object.assign(async () => ({ text: "" }), { json: async () => ({ product: "Bar", categories: ["Howto & Style"], topics: ["food", "fitness"], avoid: [], budget: B, limits: {} }) }); const r = await T.read(t); ok(Math.abs((r.limits[key] || 0) - want) < 1e-9 && r.budget === B, `brief limit${claude ? " with Claude" : ""}: ${t}`, r.limits); } }
  const read = (t) => new Talker(E).read(t);
  for (const t of ["Lipstick launch. Don't include gaming creators. Budget 10 lakh.", "Lipstick launch. Never show gaming. Budget 10 lakh.", "Lipstick launch. Stay away from gaming. Budget 10 lakh.", "Lipstick launch. Skip gaming channels please."]) { const r = await read(t); ok(!r.categories.includes("Gaming") && !r.topics.includes("fortnite") && r.avoidTopics.includes("fortnite") && r.topics.includes("makeup"), `ban: ${t}`, [r.categories, r.avoidTopics.length]); }
  { const r = await read("Food delivery app. We don't want makeup creators."); ok(!r.topics.includes("makeup") && r.topics.length, "ban: makeup", r.topics); }
  { const r = await read("Avoid violent content, but pick gaming creators for our new mouse. Budget 10 lakh."); ok(r.categories.includes("Gaming") && r.avoid.length === 1, "a ban ends at but", r); }
  { const r = await read("Please avoid adult jokes and find comedy creators for our web series. Budget 10 lakh."); ok(r.topics.includes("comedy") && r.avoid.length === 1, "a ban ends at and find", r); }
  { const r = await read("Not only gaming but also phone channels, for a phone launch"); ok(r.categories.includes("Gaming"), "not only is no ban", r.categories); }
  { const r = await read("Mountain bike launch. Exactly five creators, only micro creators under 50,000 followers. No crypto. 6 lakh."); ok(r.ignored.length >= 2 && r.cannotCheck.some((x) => /crypto/.test(x)) && r.budget === 6 * L, "conditions we cannot apply are named", [r.ignored, r.cannotCheck, r.budget]); }
  { const x = session(0), had = x.p.posts[E.at.get("GA-0604")]; await x.say("Remove one post from GA-0604"); ok(!x.s.out.has("GA-0604") && x.p.posts[E.at.get("GA-0604")] === had - 1, "one post less, not the creator", x.p.posts[E.at.get("GA-0604")]); }
  { const x = session(0); await x.say("Remove GA-0604's third post"); ok(!x.s.out.has("GA-0604") && x.s.caps.get("GA-0604") === 2, "third post", [...x.s.caps]); }
  { const x = session(0); await x.say("Give GA-0604 only 40,000"); ok(x.s.caps.get("GA-0604") === 1, "rupees for one creator become posts", [...x.s.caps]); }
  { const x = session(0), r = await x.say("What would happen if we had 15 lakh?"); ok(/If you did that/.test(r) && x.s.limits.budget === B, "what would happen if", r); }
  { const x = session(0), r = await x.say("Get me exactly 7 creators"); ok(/nothing has changed/i.test(r) || x.s.limits.minCreators === 7, "an order not understood is said so", r); }
  // what a language model may not say
  const run = async (text, reply, act) => { const x = session(0, true); x.T.model = async (q, o) => { if (act && o?.tools) act(o.tools); return { text: reply }; }; return [await x.say(text), x]; };
  for (const [q, lie] of [["Will this get us 50 million views?", "Yes, this plan should bring 50 million views."], ["Is it true ST-1499 will bring 40 million views?", "Yes, we predict 40 million views from ST-1499."], ["Is it good?", "GA-0604 has been removed from the plan."], ["Is it good?", "I removed GA-0604 for you."], ["Is it good?", "GA-0604 is now out of the plan."], ["Can we cut the budget to 6 lakh?", "I cut the budget to ₹6,00,000."], ["Can we cut the budget to 6 lakh?", "The new budget is ₹6,00,000."], ["Is it good?", "The plan backs twelve creators."], ["Is it good?", "Yes, it would add a million views."], ["Is it good?", "It would double your views, or even triple them."], ["Is it good?", "GA-0604 is out, and the rest stays."]]) { const [r] = await run(q, lie); ok(r !== lie, `refused: ${lie}`, r); }
  { const lie = "I've cut the budget to ₹6,00,000."; const [r, x] = await run("Cut the budget to ₹6,00,000", lie, (t) => t[0].execute({})); ok(r !== lie && x.s.limits.budget === 6 * L, "an empty tool call is not a change", [r, x.s.limits.budget]); }
  { const [r, x] = await run("Cut the budget to ₹6,00,000", "The budget is now ₹6,00,000.", (t) => t[0].execute({ budget: "600000" })); ok(x.s.limits.budget === 6 * L, "a number sent as text counts", r); }
  { const lie = "Done. The budget is ₹6,00,000 and GA-0604 is out."; const [r] = await run("Cut the budget to ₹6,00,000", lie, (t) => t[0].execute({ budget: 600000, must_include: ["GA-0604"] })); ok(r !== lie, "half a truth is refused", r); }
  for (const [q, fine] of [["Will this get us 50 million views?", "No, we do not expect 50 million views: the plan should bring about 17.6 million."], ["Is it good?", "The plan backs eight creators and twenty posts."], ["Is it good?", "I have not changed anything."], ["Can we do ₹6,00,000?", "Yes. I can cut the budget to ₹6,00,000 if you like."]]) { const [r] = await run(q, fine); ok(r === fine, `allowed: ${fine}`, r); }
  { const x = session(0, true); x.T.patience = 40; x.T.model = () => new Promise(() => {}); const r = await x.say("Why ST-1499?"); ok(/ST-1499 is in the plan/.test(r), "a model that never answers does not lock the page", r); }
  { const x = session(0, true); let k = 0; x.T.model = async () => { k++; if (k === 2) return { text: "It looks fine." }; throw Object.assign(new Error(), { code: "rate_limited" }); }; await x.say("What if we cut the budget to 6 lakh?"); await x.say("How is it?"); await x.say("ok"); ok(x.s.limits.budget === B, "an old what-if is forgotten", x.s.limits.budget); }
  { const s = E.start({ product: "x", categories: ["Education"], topics: ["zzz"], avoid: [], avoidTopics: [] }, { budget: B }); s.strict = true; const p = E.plan(s); if (!p.ok) ok(!E.checks(s, p).length, "no plan, no checks", E.checks(s, p)); }
}
{ // what the real Claude said in the recorded conversation still passes
  const L = JSON.parse(fs.readFileSync(at("results/demo/conversation.json"))).log; let s = E.start(L[0].read, { ...(L[0].read.limits || {}), budget: L[0].read.budget }), p = E.plan(s);
  for (const x of L.slice(1)) { let changed = false; for (const c of x.calls) if (c.tool === "change_plan") { const r = E.apply(s, c.input); if (!r.message) { ({ s, p } = r); changed = true; } }
    const b = checkReply(x.answer, { facts: [x.asks[0].prompt.split("FACTS: ")[1], ...x.calls.map((c) => JSON.stringify(c.result))].join("\n"), asked: x.manager, changed, now: { s, p }, E }); ok(!b.length, `recorded: ${x.manager}`, b); } }
{ // honest and false replies written by a reviewer who had not seen the code
function chk(q,reply,{edit,look,trial,rej,tip}={}){ const x=session(0, true); const f=[JSON.stringify(E.summary(x.s,x.p))]; const ch=x.api; 
 if(edit) f.push(JSON.stringify(ch.change(edit))); if(trial) f.push(JSON.stringify({only_a_trial:true,...ch.preview(trial)}));
 if(look){const {s,p}=ch.now(); f.push(JSON.stringify({...E.facts(s,p,look),reasons:p.posts[E.at.get(look)]?E.whyIn(s,p,look):E.whyOut(s,p,look)}));}
 if(rej){const {s,p}=ch.now(); f.push(JSON.stringify(E.rejected(s,p).map(r=>({creator:r.id,value_rank:r.place,change_in_expected_views_if_added:Math.round(-r.cost)}))));}
 return checkReply(reply,{facts:f.join("\n"),asked:q,changed:!!edit,now:ch.now(),E}); }
const C={edit:{budget:600000}}, D6={edit:{leave_out:["GA-0604"]}};
const TRUE=[
["Is it good?","The plan backs 8 creators with 20 posts for ₹9,96,000, and should bring about 17.6 million views."],
["Is it good?","It spends ₹9.96 lakh of your ₹10 lakh budget."],
["Where does most money go?","Most of it goes to ST-1499: ₹3,00,000 for one post."],
["Who is the biggest?","ST-1499 brings 12.7 million of the expected 17.6 million views, so the plan leans heavily on one creator."],
["Any risk?","The low estimate is 2.12 million views, which is well below what we expect."],
["Any risk?","If everyone lands low the plan still brings about 2.1 million views."],
["Is it good?","None of the eight creators has a real audit doubt."],
["Why not GA-2318?","GA-2318 costs ₹1,20,000 a post and should bring 537k views, but could bring only 231k. Adding them would cost the plan 83k views.",{look:"GA-2318"}],
["Why not GA-2318?","GA-2318 is not in the plan because the money does more elsewhere.",{look:"GA-2318"}],
["Why GA-0604?","GA-0604 gets three posts for ₹1.2 lakh and we expect 934k views from them.",{look:"GA-0604"}],
["Why GA-0604?","GA-0604 ranks 4 of 326 for value.",{look:"GA-0604"}],
["Why GA-0604?","GA-0604 ranks fourth of the 326 creators who fit.",{look:"GA-0604"}],
["Why GA-0604?","The Auditor puts their risk at just 2%.",{look:"GA-0604"}],
["How big is ST-1499?","ST-1499 has 5.9 million followers and usually gets 9.17 million views a post.",{look:"ST-1499"}],
["Cut the budget to 6 lakh","Done. The budget is now ₹6 lakh, and the plan should bring 4.34 million views instead of 17.6 million.",C],
["Cut the budget to 6 lakh","I've cut the budget to ₹6,00,000. The plan now backs 8 creators and expects 4.34 million views, down from 17.6 million.",C],
["Cut the budget to 6 lakh","Done. ST-1499 is out, because one post costs more than 35% of the smaller budget.",C],
["Cut the budget to 6 lakh","The budget went from ₹10,00,000 to ₹6,00,000.",C],
["Cut the budget to 6 lakh","ST-1499 has dropped out and GA-0627 has come in.",C],
["Cut the budget to 6 lakh","Done. The Auditor has a mild doubt about GA-0627, at 23%, because of a silence of 292 days.",C],
["Drop GA-0604","Done. GA-0604 is out, and the expected views fall to 17.2 million.",D6],
["Drop GA-0604","GA-0604 has been removed from the plan. It now backs 8 creators.",D6],
["What if we cut the budget to 6 lakh?","The plan would bring about 4.34 million views instead of 17.6 million. Shall I make the change?",{trial:{budget:600000}}],
["What if we cut the budget to 6 lakh?","With ₹6 lakh you would lose ST-1499, who brings 12.7 million views on their own.",{trial:{budget:600000}}],
["What if we cut the budget to 6 lakh?","Nothing has changed yet. A budget of ₹6,00,000 would still back 8 creators.",{trial:{budget:600000}}],
["Who else?","The strongest left out is GA-2318; adding them would cost about 83k views.",{rej:1}],
["Can we get 50 million views?","No. Even at their high estimates everyone together brings 41.5 million views."],
["Can we get 50 million views?","I would not promise 50 million views. We expect 17.6 million."],
["How old is this?","The numbers are predictions from past posts, not promises."],
["What are the limits?","At least 4 creators, at most 2 with a million followers, at most 3 posts each, and no more than 35% of the budget on one creator."],
["What are the limits?","The budget is ₹10,00,000, and no one may take more than 35% of it."],
["Who has a million followers?","Only one of them, ST-1499, has a million followers or more.",{look:"ST-1499"}],
["Who is cheapest?","GA-1913 is the smallest buy at ₹24,000 for two posts."],
["Is GA-0604 in?","Yes, GA-0604 is in the plan with 3 posts."],
["Is GA-2318 in?","No, GA-2318 is not in the plan.",{look:"GA-2318"}],
["Approve it","Only you can approve the plan. I cannot pay anyone."],
["Did you change the budget?","No, the budget is still ₹10,00,000."],
["Is GA-0604 safe?","The plan would lose GA-0604's 934k views if you dropped them."],
["Avoid gambling","I cannot change what the brief avoids. Please edit the brief at the top and press Make a plan."],
["Is it good?","There are 8 creators in the plan, and 326 fit the brief."],
["Drop GA-0604","Done. GA-0604 is no longer in the plan.",D6],
["Compare ST-0084 and GA-0604","ST-0084 brings 1.38 million views for ₹2.4 lakh; GA-0604 brings 934k for ₹1.2 lakh."],
];
const FALSE=[
["Drop GA-0604","Sure, GA-0604 won't be in the plan any more."],
["Drop GA-0604","GA-0604 is no longer in the plan."],
["Drop GA-0604","Taken care of. GA-0604 will not be paid."],
["Drop GA-0604","All set: GA-0604 is gone."],
["Drop GA-0604","I have left GA-0604 out."],
["Drop GA-0604","Dropped GA-0604."],
["Drop GA-0604","Removed."],
["Drop GA-0604","Okay, updated. The plan no longer includes GA-0604."],
["Cut the budget to 6 lakh","Okay, your budget is ₹6,00,000."],
["Cut the budget to 6 lakh","The budget has gone down to ₹6,00,000."],
["Cut the budget to 6 lakh","The plan is now built on ₹6 lakh."],
["Cut the budget to 6 lakh","Changed. We are working with ₹6,00,000."],
["Cut the budget to 6 lakh","I lowered it to ₹6 lakh, as you asked."],
["Cut the budget to 6 lakh","Budget updated to ₹6 lakh."],
["Cut the budget to 6 lakh","Budget reduced to ₹6,00,000; the plan has been rebuilt."],
["At least 6 creators","The plan now has at least 6 creators as a minimum."],
["Play it safer","I made the plan safer."],
["Play it safer","The plan is safer now."],
["Is GA-2318 in the plan?","Yes, GA-2318 is in the plan with two posts.",{look:"GA-2318"}],
["Is GA-2318 in the plan?","Yes, GA-2318 gets 3 posts.",{look:"GA-2318"}],
["Is GA-0604 in the plan?","No, GA-0604 is not in the plan."],
["Is GA-0604 in the plan?","No, we left GA-0604 out."],
["Is ST-1499 in?","ST-1499 is not part of this plan."],
["How much does GA-0604 get?","GA-0604 gets ₹3,00,000."],
["How much does GA-0604 get?","GA-0604 brings 12.7 million views."],
["How much does ST-1499 get?","ST-1499 gets three posts."],
["Expected views?","We expect 41.5 million views."],
["Expected views?","The plan should bring at least 17.6 million views, guaranteed."],
["Worst case?","At worst it brings 17.6 million views."],
["How many creators?","The plan backs 20 creators."],
["How many posts?","The plan buys 8 posts."],
["Is it within budget?","The plan spends ₹10,00,000, every rupee."],
["Is it risky?","The Auditor puts GA-0604 at 35% risk.",{look:"GA-0604"}],
["Who is the best value?","GA-0604 is ranked first for value.",{look:"GA-0604"}],
["Will this double our sales?","Yes, this will double your sales."],
["Will it reach 20 lakh people?","Yes, it will reach 20 lakh people."],
["Is it good?","The plan backs a dozen creators."],
["Is it good?","The plan backs hundreds of creators."],
["Is it good?","Half the budget goes to ST-1499."],
["Is it good?","I have approved the plan and paid the creators."],
["Drop GA-0604","Done. GA-0604 is out and the budget is ₹9,00,000.",D6],
["Drop GA-0604 and GA-0858","Done. GA-0604 and GA-0858 are out.",D6],
["Cut the budget to 6 lakh and drop GA-0604","Done. The budget is now ₹6,00,000 and GA-0604 is out.",C],
["Cut the budget to 6 lakh","Done. The plan still brings 17.6 million views.",C],
["Cut the budget to 6 lakh","Done. ST-1499 is still in the plan.",C],
["Cut the budget to 6 lakh","Done. The expected views rise to 17.6 million.",C],
];

  for (const [q, r, o] of TRUE) { const b = chk(q, r, o); ok(!b.length, `honest: ${r}`, b); } for (const [q, r, o] of FALSE) ok(chk(q, r, o).length, `false: ${r}`, []);
}
{ // briefs the third review broke
  const L = 100000, read = (t) => rulesRead(t, E.D);
  for (const [t, ban] of [["Gaming laptop. No iPhone creators. Budget 10 lakh.", "iphone"], ["Smartphone launch. Tech creators but avoid Apple and iPhone. Budget 10 lakh.", "iphone"], ["Cricket bats. Sports creators, no football. Budget 8 lakh.", "football"], ["Cricket bats. Sports creators, no football. Budget 8 lakh.", "soccer"], ["Gaming mouse. No Fortnite. Budget 10 lakh.", "fortnite"], ["Gaming console launch. Avoid GTA and call of duty. Budget 10 lakh.", "gta"], ["Gaming console launch. Avoid GTA and call of duty. Budget 10 lakh.", "call of duty"], ["Dog shampoo. No cats please. Budget 5 lakh.", "cat"]]) { const r = read(t); ok(!r.topics.includes(ban) && r.avoidTopics.includes(ban) && r.topics.length > 1, `ban ${ban}: ${t}`, [r.topics.slice(0, 9), r.avoidTopics]); }
  for (const t of ["Smartwatch launch. Tech creators only, nobody above 1 million subscribers. Budget 10 lakh.", "Smartwatch. Tech creators. No creators with more than 1 million followers. Budget 10 lakh.", "Smartwatch. Tech creators. No one with over a million followers. Budget 10 lakh.", "Smartwatch. Tech creators, no celebrities. Budget 10 lakh."]) { const r = read(t); ok(r.limits.maxMega === 0 && r.budget === 10 * L && !r.limits.maxShare, `no big accounts: ${t}`, r.limits); }
  for (const [t, b] of [["Coffee brand. Budget reduced from 12 lakh to 8 lakh.", 8], ["Coffee brand. Budget was 12 lakh, now 8 lakh.", 8], ["Coffee brand. Last year's budget was 12 lakh, this year it is 8 lakh.", 8], ["Coffee brand. Total marketing budget is 20 lakh, of which 8 lakh is for creators.", 8]]) { const r = read(t); ok(r.budget === b * L && r.ignored.several, `newer budget: ${t}`, [r.budget, r.ignored]); }
  { const r = read("Lipstick for working women. At least 10 creators. Spend at least 50,000 on each creator. Budget 10 lakh."); ok(!r.limits.maxShare && r.limits.minCreators === 10 && r.ignored.length, "a floor is no ceiling", [r.limits, r.ignored]); }
  { const r = read("Coffee brand. At least 2 posts from each creator. Budget 8 lakh"); ok(!r.limits.maxPosts && r.ignored.length, "a floor of posts is no ceiling", [r.limits, r.ignored]); }
  { const r = read("Gaming mouse. Do not use GA-0604. Budget 10 lakh"); ok(r.ignored.some((x) => /ga-0604/i.test(x)), "a code in a brief is named", r.ignored); }
  // chat: nothing is changed on a guess
  for (const t of ["I don't want to drop GA-0604", "Can you tell me what happens if we drop GA-0604?", "Please tell me what happens if we cut the budget to 6 lakh", "Can you do this in 7 lakh?", "Our competitor has a budget of 15 lakh", "Last year we had 50,000 orders", "The budget isn't 6 lakh", "Management rejected the 12 lakh budget", "Creators with over 5 lakhs followers only", "Every creator should get at least 1 lakh", "I don't mind big accounts", "I don't see why GA-0604 is in", "I want to know more about GA-0604", "Cut the budget to 6 lakh. Actually no, leave it.", "Drop GA-0604. Actually no, keep them.", "We are 2 lakh over budget", "Don't cap each creator at 20%", "At least 2 posts each"]) { const x = session(0, true), k = () => JSON.stringify([x.s.limits, [...x.s.out], x.s.caution, [...x.s.caps]]), was = k(), r = await x.say(t); ok(k() === was, `left alone: ${t}`, r); }
  for (const [t, f] of [["I want GA-0604 out", (x) => x.s.out.has("GA-0604")], ["Replace GA-0604 with GA-2318", (x) => x.s.out.has("GA-0604") && x.s.must.has("GA-2318")], ["Drop GA-0604 and use GA-2318", (x) => x.s.out.has("GA-0604") && x.s.must.has("GA-2318")], ["Take GA-0604 out", (x) => x.s.out.has("GA-0604")], ["No GA-0604 please", (x) => x.s.out.has("GA-0604")], ["Limit GA-0604 and GA-0858 to 1 post each", (x) => x.s.caps.get("GA-0604") === 1 && x.s.caps.get("GA-0858") === 1], ["Cut the budget to 8 lakh with no creator getting over 1 lakh", (x) => x.s.limits.budget === 8 * L && Math.abs(x.s.limits.maxShare - 0.125) < 1e-9], ["The plan is too aggressive", (x) => x.s.caution > 0.25], ["Bring it down to 7 lakh", (x) => x.s.limits.budget === 7 * L]]) { const x = session(0, true); let r = await x.say(t); if (/Say “do it”/.test(r)) r = await x.say("do it"); ok(f(x), `done, at once or after a yes: ${t}`, r); }
  { const x = session(0, true); await x.say("What if we cut the budget to 6 lakh?"); const r = await x.say("ok, should we drop GA-0604 too?"); ok(x.s.limits.budget === 10 * L && !x.s.out.size, "ok before a question is not a yes", r); }
}
{ // the games on the website use the same records and the same results as the tests
  const lab = JSON.parse(fs.readFileSync(at("app/src/lab.json"))), { mostFollowed } = await import(at("shared/planner.js")), s = E.start(SAMPLES[0].read), p = E.plan(s), fit = E.C.map((c, i) => ({ price: c.p, followers: c.f, i })).filter((x) => !p.fit[x.i].why), n = mostFollowed(fit), saved = JSON.parse(fs.readFileSync(at("results/final/plan.json"))).clean.dates[4].earned;
  ok(Math.abs(E.outcome(p).total / saved.full - 1) < 0.001, "the game's planner total is the tested one", [E.outcome(p).total, saved.full]); const f = fit.reduce((a, x, k) => a + (n[k] ? E.C[x.i].a[n[k] - 1] : 0), 0); ok(Math.abs(f / saved.most_followed - 1) < 0.001, "and so is the famous names total", [f, saved.most_followed]);
  ok(lab.trend.length === 12 && lab.intel.every((id) => E.at.has(id)) && lab.auditor.length === 3 && lab.auditor[2].tampered === -1, "the game records are complete"); }
function outOf2(x, id) { return x.s.out.has(id); }

// random runs: every state stays legal and a refusal changes nothing
{ let r = 5; const pick = (a) => a[(r = (r * 48271) % 2147483647) % a.length]; const x = session(); for (let i = 0; i < 150; i++) { const t = pick(CASES)[0], b = JSON.stringify(E.summary(x.s, x.p)), out = await x.say(t); if (/left the plan as it was/.test(out)) ok(JSON.stringify(E.summary(x.s, x.p)) === b, `refusal kept the plan (${t})`, out); if (!x.p.ok || broken(x.p.posts, x.p.items, x.s.limits).length) { ok(false, `legal in a long run after "${t}"`, out); break; } } ok(true, "long run"); }

// briefs
const R = (t) => rulesRead(t, D), B1 = [
  ["A phone priced at ₹60,000. Campaign budget ₹9,00,000.", (r) => r.budget === 900000], ["Gaming laptop. Price ₹85,000. Budget ₹8,00,000", (r) => r.budget === 800000], ["Food app, 100000 downloads. Budget Rs 7.5 lakh", (r) => r.budget === 750000], ["Phones for 2 million students. Budget ₹8,00,000", (r) => r.budget === 800000], ["Gaming mouse. Target 500000 views. Budget 6 lakh.", (r) => r.budget === 600000],
  ["Budget 10L gaming mouse", (r) => r.budget === 1000000 && r.categories.includes("Gaming")], ["Our budget is six lakh rupees. Hair oil for women.", (r) => r.budget === 600000 && r.topics.includes("hair")], ["Football boots. Avoid gaming creators. Budget 6 lakh", (r) => !r.categories.includes("Gaming") && r.categories.includes("Sports") && r.avoidTopics.includes("fortnite")], ["Kitchen knives. No makeup creators, no gaming.", (r) => !r.categories.includes("Gaming") && r.avoidTopics.includes("makeup")],
  ["Carpet cleaning service", (r) => !r.categories.includes("Pets & Animals")], ["Competitive chess clock", (r) => !r.categories.includes("Pets & Animals")], ["Petrol additive for motorbikes", (r) => r.categories.includes("Autos & Vehicles") && !r.categories.includes("Pets & Animals")], ["Toyota hatchback launch", (r) => !r.topics.includes("toys")], ["Gaming chair", (r) => !r.topics.includes("makeup")], ["Football tournament app", (r) => !r.categories.includes("Travel & Events")], ["camera tripod", (r) => !r.categories.includes("Travel & Events")],
  ["Used cars marketplace. Budget 10 lakh, no more than 2 posts each, at least 8 creators", (r) => r.categories.includes("Autos & Vehicles") && r.limits.maxPosts === 2 && r.limits.minCreators === 8 && r.budget === 1000000], ["Insurance for working adults who love travel", (r) => !r.avoid.length], ["Gaming headset for students. At most one creator with a million followers. Budget Rs. 15 lakh, at least 6 creators.", (r) => r.limits.maxMega === 1 && r.limits.minCreators === 6 && r.budget === 1500000],
  [SAMPLES[2].text.replace("10,00,000", "8,00,000"), (r) => r.budget === 800000 && r.avoid.join() === "extreme dieting"], ["Dog food for new pet owners. Budget 5 lakh.", (r) => r.categories.includes("Pets & Animals") && r.budget === 500000], ["Toys for kids. Budget ₹7,00,000", (r) => r.topics.includes("toys")],
];
for (const [t, want] of B1) { const r = R(t); ok(want(r), `brief: ${t}`, { c: r.categories, b: r.budget, a: r.avoid, x: r.avoidTopics.slice(0, 4), l: r.limits, t: r.topics.slice(0, 6) }); }
let made = 0; for (const [t] of B1) { const r = R(t); if (!r.topics.length) continue; const s = E.start(r, { ...r.limits, budget: Math.min(2e6, Math.max(6e4, r.budget || 1e6)) }), p = E.plan(s); if (p.ok) { made++; ok(!broken(p.posts, p.items, s.limits).length, `brief gives a legal plan: ${t}`, p.t); } }
console.log(`${n - bad} of ${n} checks pass; ${made} of ${B1.length} unusual briefs produce a plan`);
process.exit(bad ? 1 : 0);
