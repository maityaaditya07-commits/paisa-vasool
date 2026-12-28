// Everything the app knows and can explain. No language model in here: every figure a person
// sees comes from these functions, the exported predictions or the planner.
import { BANDS, LIMITS, broken, solve, totals, worth } from "../../shared/planner.js";
import { inr, pct, views } from "../../shared/format.js";

export const DOUBT = 0.4, BLOCK = 0.8;                 // the thresholds frozen before the final test
export const RULING = { back: "buy as planned", cap: "one post at most", drop: "spend nothing" };
export const FIT_MIN = 0.6, AVOID_MAX = 0.1, MATCH_MIN = 0.5;
const TREND = 0.1, SURE = 1e13;

export const SAMPLES = [
  { name: "Gaming headset", text: "We are launching a budget gaming headset for students. We want awareness at launch, through gaming and technology review creators. Avoid violent or adult content. Our budget is ₹10,00,000.",
    // this is the brief of our final test, which used the category and avoid rules only
    read: { tested: true, product: "Budget gaming headset", goal: "Launch awareness", audience: "Students", categories: ["Gaming", "Science & Technology"], avoid: ["violent or adult content"],
      topics: "walkthrough|playthrough|fortnite|mobile|xbox|nintendo|playstation|minecraft|ps4|mod|twitch|roleplay|mods|simulator|royale|racing|pokemon|nba|roblox|livestream|strategy|legends|dlc|survival|nintendo switch|modded|pubg mobile|multiplayer|nba 2k19|zombies|dragon ball|rpg|glitch|retro|call of duty|gta|cod|sega|weapons|assassin|fnaf|tournament|pvp|ops 4|indie|console|walkthrough part 1|arcade|fps|ps4live|madden|sniper|combat|mario|ps4share|steam|glitches|shooter|graphics|tech|phone|iphone|android|ios|samsung|apple|google|computer|windows|camera|ipad|technology|trolling|memes|montage|sniper|league|booster|cutscenes".split("|") } },
  { name: "Sunscreen", text: "Sunscreen for daily use. We want to reach first-time buyers aged 18 to 30 who care about skincare, beauty and outdoor life. No medical claims. Budget ₹10,00,000.",
    read: { product: "Sunscreen for daily use", goal: "Reach first-time buyers", audience: "Ages 18 to 30", categories: ["Howto & Style", "Travel & Events", "People & Blogs"], avoid: ["medical claims"],
      topics: "makeup|makeup tutorial|hair|beauty|fashion|shopping|haul|lifestyle|travel|holiday|care|clothing".split("|") } },
  { name: "Protein snack", text: "A high-protein snack for working adults. We want repeat purchase, with creators in fitness, cooking and daily routines. Avoid extreme dieting. Budget ₹10,00,000.",
    read: { product: "High-protein snack", goal: "Repeat purchase", audience: "Working adults", categories: ["Sports", "Howto & Style", "People & Blogs"], avoid: ["extreme dieting"],
      topics: "recipe|recipes|cooking|homemade|kitchen|fitness|bike|workout|motivation|gym|training|bodybuilding|food|health|healthy|eating|eat|tasty|foods|vegan|cook|chicken|sport|curry|street food|weight loss".split("|") } },
];

export class Engine {
  constructor(D) {
    this.D = D;
    this.C = D.creators;
    this.at = new Map(this.C.map((c, i) => [c.id, i]));
    this.topicAt = new Map(D.topics.map((t, i) => [t.n, i]));
  }

  /** Every creator code in a sentence: "GA-1202", "ga 1202" or a bare 4-digit number that is not a year. */
  codes(text) {
    const t = String(text).toUpperCase(), out = [], unknown = [], seen = [];
    for (const m of t.matchAll(/\b([A-Z]{2})(-|\s)?(\d{1,4})\b(?![,.]?\d)/g)) {
      const id = `${m[1]}-${m[3].padStart(4, "0")}`;
      if (this.at.has(id)) { out.push({ id, index: m.index, end: m.index + m[0].length }); seen.push([m.index, m.index + m[0].length]); }
      else if (m[2] === "-" || (this.D.codes.includes(m[1]) && m[3].length === 4)) { unknown.push(id); seen.push([m.index, m.index + m[0].length]); }
    }
    for (const m of t.matchAll(/(^|[^\d,.₹A-Z-])(\d{4})(?![\d,]|\s*(?:RUPEES|RS|VIEWS|LAKH|L\b|K\b|%|FOLLOWERS|PEOPLE|STUDENTS))/g)) {
      const at = m.index + m[1].length, n = +m[2];
      if ((n >= 1990 && n <= 2035 && !/CREATOR\s*$/.test(t.slice(0, at))) || seen.some(([a, b]) => at >= a && at < b)) continue;
      const c = this.C.find((x) => x.id.endsWith(m[2]));
      if (c) out.push({ id: c.id, index: at, end: at + 4 });
    }
    out.sort((a, b) => a.index - b.index);
    return { ids: out, unknown };
  }
  find(text) { return this.codes(text).ids[0]?.id ?? null; }

  start(read, { each = null, ...limits } = {}) {               // each: a cap per creator given in rupees, which stays in rupees when the budget moves
    const L = { ...LIMITS, budget: 1000000, ...limits }; if (each) L.maxShare = Math.min(1, each / L.budget);
    return { read, limits: L, each, caution: 0.25, out: new Set(), must: new Set(), caps: new Map(), strict: !read.tested, rulings: new Map(), first: { read, limits: { each, ...limits } } };
  }

  /**
   * Try a set of edits on a copy. Returns the new state and plan, or a message if no legal plan
   * fits. The caller's state is never touched, so a refused change leaves nothing behind.
   */
  apply(s, e) {
    const n = e.reset ? this.start(s.first.read, s.first.limits) : { ...s, limits: { ...s.limits }, out: new Set(s.out), must: new Set(s.must), caps: new Map(s.caps), rulings: new Map(s.rulings) };
    // a value outside what the planner can do is brought to the nearest one it can, and that is said out loud
    const notes = [], set = (k, v, lo, hi) => { if (!Number.isFinite(v)) return; const w = Math.max(lo, Math.min(hi, v)), show = k === "budget" ? inr : String; n.limits[k] = w; if (w !== v) notes.push(`${{ budget: "The budget", minCreators: "The least number of creators", maxMega: "The number with a million followers", maxPosts: "Posts from one creator" }[k]} can only be between ${show(lo)} and ${show(hi)}, so it is now ${show(w)}.`); };
    set("budget", e.budget, 60000, 2000000); set("minCreators", e.min_creators, 1, 40); set("maxMega", e.max_with_a_million_followers, 0, 40); set("maxPosts", e.max_posts_each, 1, 3);
    if (Number.isFinite(e.max_share_percent)) n.limits.maxShare = Math.max(1, Math.min(100, e.max_share_percent)) / 100;
    if (Number.isFinite(e.max_rupees_each)) n.each = e.max_rupees_each; else if (Number.isFinite(e.max_share_percent)) n.each = null;
    if (n.each) n.limits.maxShare = Math.min(1, n.each / n.limits.budget);
    if (typeof e.must_match_topics === "boolean") n.strict = e.must_match_topics;
    if (Number.isFinite(e.caution)) n.caution = Math.max(0, Math.min(100, e.caution)) / 100;
    // the manager may go past the campaign's rules, but never without being told
    const L = n.limits, was = s.limits, rule = (now, before, bad, say) => { if (now !== before && bad) notes.push(`That is looser than the campaign’s own rule: ${say}.`); };
    if (!e.reset) { rule(L.minCreators, was.minCreators, L.minCreators < LIMITS.minCreators, `at least ${LIMITS.minCreators} creators`); rule(L.maxMega, was.maxMega, L.maxMega > LIMITS.maxMega, `at most ${LIMITS.maxMega} with a million followers`); rule(L.maxShare, was.maxShare, L.maxShare > LIMITS.maxShare + 1e-9, `at most ${pct(LIMITS.maxShare)} of the budget on one creator`); }
    for (const id of e.release || []) n.must.delete(id);
    for (const id of e.leave_out || []) { n.out.add(id); n.must.delete(id); }
    for (const id of e.bring_back || []) n.out.delete(id);
    for (const id of e.must_include || []) { n.out.delete(id); n.must.add(id); }
    for (const [id, k] of Object.entries(e.limit_posts || {})) n.caps.set(id, k);
    const p = this.plan(n);
    if (p.ok) return { s: n, p, notes };
    const stuck = [...n.must].filter((id) => !p.posts[this.at.get(id)]), c = stuck.length ? this.C[this.at.get(stuck[0])] : null;
    return { message: c ? (c.p > n.limits.maxShare * n.limits.budget ? `${c.id} costs ${inr(c.p)} a post, more than the ${inr(n.limits.maxShare * n.limits.budget)} we may spend on one creator. I left the plan as it was.` : `I cannot fit ${c.id} in together with the other limits, so I left the plan as it was.`)
      : "No legal plan fits that together with the other limits, so I left the plan as it was." };
  }

  /** What a change led to, in the form the conversation uses. */
  report(r) { return r.message ? { legal: false, message: r.message } : { legal: true, ...(r.notes.length ? { notes: r.notes } : {}), ...this.summary(r.s, r.p) }; }

  /** How well each creator fits this brief, and the first reason they do not. */
  fit(s) {
    const { D } = this, cats = s.read.categories.map((c) => D.categories.indexOf(c)).filter((i) => i >= 0);
    const want = new Set(s.read.topics.map((t) => this.topicAt.get(t)).filter((x) => x != null)), shun = new Set((s.read.avoidTopics || []).map((t) => this.topicAt.get(t)).filter((x) => x != null));
    return this.C.map((c, i) => {
      const cat = cats.reduce((a, k) => a + c.m[k], 0) / 100, n = c.k.length || 1;
      const match = c.k.filter((p) => p.some((t) => want.has(t))).length / n;
      const bad = Math.max(0, ...s.read.avoid.map((a) => D.avoid[a]?.[i] ?? 0), shun.size ? c.k.filter((p) => p.some((t) => shun.has(t))).length / n : 0);
      const why = cat < FIT_MIN ? "category" : bad > AVOID_MAX ? "avoid" : s.strict && match < MATCH_MIN ? "topic" : null;
      return { cat, match, bad, why };
    });
  }

  /** The plan for a state, with everything needed to explain it. */
  plan(s, tweak = null) {
    const t0 = performance.now(), fit = this.fit(s);
    const items = this.C.map((c, i) => {
      let cap = fit[i].why ? 0 : c.r >= BLOCK ? 0 : c.r >= DOUBT ? { back: 3, cap: 1, drop: 0 }[s.rulings.get(c.id)?.decision || "cap"] : 3;
      if (s.out.has(c.id)) cap = 0;
      if (s.must.has(c.id)) cap = Math.max(cap, 1);
      if (s.caps.has(c.id)) cap = Math.min(cap, s.caps.get(c.id));
      const k = tweak?.id === c.id ? tweak.times ?? 1 : 1;
      return { price: c.p, followers: c.f, expected: c.e.map((x) => x * k), low: c.l.map((x) => x * k), high: c.h, trend: c.t, cap, must: s.must.has(c.id) || tweak?.force === c.id };
    });
    if (tweak?.force) { const i = this.at.get(tweak.force); items[i].cap = Math.max(1, items[i].cap); }
    // someone who must be in gets a value nothing else can outbid, for the first post only
    const opt = { caution: s.caution, trendSay: TREND };
    const live = items.map((x) => (x.must ? { ...x, expected: x.expected.map((e) => e + SURE), low: x.low.map((e) => e + SURE) } : x));
    const r = solve(live, s.limits, opt), ok = r.feasible && !broken(r.posts, items, s.limits).length && [...s.must].every((id) => r.posts[this.at.get(id)] > 0);
    const t = totals(r.posts, items);
    const chosen = r.posts.map((n, i) => (n ? { i, id: this.C[i].id, posts: n, amount: n * this.C[i].p, expected: items[i].expected[n - 1], low: items[i].low[n - 1], high: items[i].high[n - 1] } : null)).filter(Boolean)
      .sort((a, b) => b.amount - a.amount || b.expected - a.expected);
    return { ok, posts: r.posts, items, fit, chosen, t, opt, limits: s.limits, ms: performance.now() - t0, eligible: fit.filter((f) => !f.why).length };
  }

  rank(p) {
    if (p.rank) return p.rank;
    const v = this.C.map((c, i) => [i, p.fit[i].why ? -1 : worth(p.items[i], 1, p.opt) / c.p]).filter((x) => x[1] >= 0).sort((a, b) => b[1] - a[1]);
    p.rank = new Map(v.map(([i, x], k) => [i, { place: k + 1, of: v.length, value: x }]));
    return p.rank;
  }

  band(c) { return BANDS.find((b) => c.f < b.max).label; }

  topicsOf(c, n = 3) {
    const m = new Map();
    c.k.forEach((p) => p.forEach((t) => m.set(t, (m.get(t) || 0) + 1)));
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([t, k]) => ({ ...this.D.topics[t], share: k / (c.k.length || 1) }));
  }

  /** Plain facts about one creator, for a person or for the language model. */
  facts(s, p, id) {
    const i = this.at.get(id), c = this.C[i], f = p.fit[i], r = this.rank(p).get(i), n = p.posts[i], q = Math.max(n, 1) - 1;
    return { creator: id, category: this.D.categories[c.m.indexOf(Math.max(...c.m))], followers: c.f, price_per_post: c.p, in_plan_posts: n, amount: n * c.p,
      usual_views_per_post: Math.round(c.u), for_posts: q + 1, expected_views: Math.round(c.e[q]), low_views: Math.round(c.l[q]), high_views: Math.round(c.h[q]),
      value_rank: r ? `${r.place} of ${r.of}` : "does not fit the brief", audit_risk_percent: Math.round(100 * c.r), audit_notes: c.w?.facts || [],
      recent_topics: this.topicsOf(c).map((t) => t.n), posts_matching_brief_topics_percent: Math.round(100 * f.match), posts_in_brief_categories_percent: Math.round(100 * f.cat) };
  }

  /** Why someone is in the plan, as short sentences. */
  whyIn(s, p, id) {
    const i = this.at.get(id), c = this.C[i], x = p.chosen.find((y) => y.id === id), r = this.rank(p).get(i), out = [];
    if (r && s.must.has(id)) out.push("You asked us to keep this creator.");
    if (r) out.push(`Ranks ${r.place} of ${r.of} creators who fit for value: expected views for the money, with a weak low estimate counted against them.`);
    else out.push("You asked for this creator, although they do not fit the brief.");
    const per = x.expected / x.posts / (c.u || 1);
    out.push(per > 1.15 ? `We expect about ${per.toFixed(1)} times their usual ${views(c.u)} views a post.` : per < 0.87 ? `Usually gets ${views(c.u)} views a post. We expect less than that, and they are still good value.` : `Usually gets ${views(c.u)} views a post, and we expect about the same.`);
    const tp = this.topicsOf(c), up = tp.find((t) => t.g && t.g > 1.04);
    if (tp.length) out.push(`Recent posts are about ${tp.map((t) => t.n).join(", ")}${up ? `. We expect “${up.n}” to grow faster than most topics` : ""}.`);
    if (!s.strict && p.fit[i].match < MATCH_MIN) out.push(`${p.fit[i].match < 0.005 ? "None" : `Only ${pct(p.fit[i].match)}`} of their recent posts mention the brief’s topics.`);
    out.push(c.r < 0.15 ? "The Auditor sees nothing unusual in their record." : `The Auditor puts the risk at ${pct(c.r)}: ${c.w?.facts?.[0] || "an unusual pattern"}.`);
    return out;
  }

  /** Why someone is not in the plan. Always ends with what forcing them in would cost. */
  whyOut(s, p, id) {
    const i = this.at.get(id), c = this.C[i], f = p.fit[i], out = [];
    const dear = c.p > p.limits.maxShare * p.limits.budget ? `One post costs ${inr(c.p)}, more than the ${inr(p.limits.maxShare * p.limits.budget)} we allow on one creator (${pct(p.limits.maxShare)} of the budget).` : null;
    if (s.out.has(id)) { out.push("You left this creator out."); if (dear) out.push(`They would not fit now in any case: ${dear[0].toLowerCase()}${dear.slice(1)}`); }
    else if (f.why === "category") out.push(`Only ${pct(f.cat)} of their recent posting is in the brief’s categories. We ask for at least ${pct(FIT_MIN)}.`);
    else if (f.why === "avoid") out.push(`${pct(f.bad)} of their recent posts touch something the brief avoids. We allow ${pct(AVOID_MAX)} at most.`);
    else if (f.why === "topic") out.push(`Only ${pct(f.match)} of their recent posts mention the brief’s topics. We ask for at least ${pct(MATCH_MIN)}.`);
    else if (c.r >= BLOCK) out.push(`The Auditor puts the risk at ${pct(c.r)}: ${c.w?.facts?.[0]}. From ${pct(BLOCK)} we do not spend.`);
    else {
      if (c.r >= DOUBT) out.push(`The Auditor puts the risk at ${pct(c.r)}: ${c.w?.facts?.[0]}. ${s.rulings.has(id) ? `Ruling: ${RULING[s.rulings.get(id).decision]}. ${s.rulings.get(id).reason}` : "We would buy one post at most until that is settled."}`);
      if (dear) out.push(dear);
      const r = this.rank(p).get(i), mega = c.f >= 1e6, megaIn = p.chosen.filter((x) => this.C[x.i].f >= 1e6).length;
      if (mega && megaIn >= p.limits.maxMega) out.push(`The plan already has ${megaIn} ${megaIn === 1 ? "creator" : "creators"} with a million followers or more, which is the limit.`);
      const worst = Math.min(...p.chosen.map((x) => worth(p.items[x.i], x.posts, p.opt) / x.amount));
      out.push(`Ranks ${r.place} of ${r.of} for value. One post costs ${inr(c.p)} and should bring ${views(c.e[0])} views, but could bring only ${views(c.l[0])}.`);
      if (r.value < worst && p.chosen.every((x) => x.expected / x.amount > c.e[0] / c.p)) out.push("Everyone in the plan brings more for the money.");
    }
    const q = this.plan(s.out.has(id) ? { ...s, out: new Set([...s.out].filter((x) => x !== id)) } : s, { force: id });
    if (q.ok && q.posts[i]) {
      const d = p.t.expected - q.t.expected, gone = p.chosen.filter((x) => q.posts[x.i] < x.posts).map((x) => x.id);
      out.push(d > 0 ? `Adding them would lower the plan’s expected total by ${views(d)} views${gone.length ? ` and take money from ${gone.slice(0, 2).join(" and ")}` : ""}.` : `Adding them would raise the expected total by ${views(-d)} views${q.t.low < p.t.low ? ", but with a weaker low estimate" : ""}.`);
    } else out.push("There is no legal plan with them in it under these limits.");
    return out;
  }

  /** The strongest creators we left out, best value first. Each could legally be in the plan. */
  rejected(s, p, n = 4) {
    const out = []; let tries = 0;
    for (const [i, { place }] of this.rank(p)) {
      const c = this.C[i]; if (out.length >= n || tries > 24) break;
      if (p.posts[i] || s.out.has(c.id) || c.r >= BLOCK || s.rulings.get(c.id)?.decision === "drop" || c.p > p.limits.maxShare * p.limits.budget) continue;
      tries++; const q = this.plan(s, { force: c.id });
      if (q.ok && q.posts[i]) out.push({ id: c.id, i, cost: p.t.expected - q.t.expected, weaker: q.t.low < p.t.low - 500, place });
    }
    return out;
  }
  /** What adding one of them would do, in words. */
  missed(r) { return r.cost > 500 ? `adding them costs ${views(r.cost)} views` : r.cost < -500 ? `they would add ${views(-r.cost)} views, but ${r.weaker ? "their low estimate is weaker" : "we expect their topics to grow less"}` : "almost a tie with who is in"; }
  tip(t) { return t.drop < 0.01 ? `${t.id} and ${t.next || "the next best"} are almost equal.` : `If ${t.id} brings ${pct(t.drop)} fewer views than we expect, ${t.next ? `${t.next} is the better buy` : "the money is better spent elsewhere"}.`; }

  /** Campaign rules this plan goes past. Allowed, because the manager decides, but never in silence. */
  broken(p) {
    const big = p.chosen.filter((x) => x.amount > LIMITS.maxShare * p.limits.budget + 1), mega = p.chosen.filter((x) => this.C[x.i].f >= 1e6), out = [];
    if (big.length) out.push(`${big[0].id} gets ${pct(big[0].amount / p.limits.budget)} of the budget, and the campaign rule is ${pct(LIMITS.maxShare)} at most`);
    if (p.chosen.length < LIMITS.minCreators) out.push(`it backs ${p.chosen.length} creators, and the campaign rule is at least ${LIMITS.minCreators}`);
    if (mega.length > LIMITS.maxMega) out.push(`it backs ${mega.length} creators with a million followers, and the campaign rule is ${LIMITS.maxMega} at most`);
    return out;
  }

  /** How wrong a prediction would have to be before the plan changes. */
  tipping(s, p, id) {
    const i = this.at.get(id), has = (k) => this.plan(s, { id, times: k }).posts[i] > 0;
    if (s.must.has(id)) return null;
    if (has(0.05)) return { id, drop: null };
    let a = 0.05, b = 1;
    for (let k = 0; k < 6; k++) { const m = (a + b) / 2; has(m) ? (b = m) : (a = m); }
    const q = this.plan(s, { id, times: a }), next = q.chosen.filter((x) => x.posts > p.posts[x.i]).sort((x, y) => y.amount - x.amount)[0];
    return { id, drop: 1 - b, next: next?.id };
  }

  /** Things a person should look at before saying yes. */
  checks(s, p) {
    if (!p.ok) return [];
    const out = this.broken(p).map((t) => ({ id: null, text: `This plan goes past a campaign rule: ${t}.` }));
    for (const x of p.chosen) {
      const c = this.C[x.i], f = p.fit[x.i], top = this.topicsOf(c), want = new Set(s.read.topics);
      // passing the rule is not the same as belonging: some channels tag every post with popular words
      if (f.why) out.push({ id: x.id, text: `You asked for ${x.id}, who does not fit the brief: ${f.why === "category" ? `only ${pct(f.cat)} of its recent posts are in the brief’s categories` : f.why === "avoid" ? `${pct(f.bad)} of its recent posts touch something the brief avoids` : `only ${pct(f.match)} of its recent posts mention your topics`}.` });
      else if (!s.strict && f.match < MATCH_MIN) out.push({ id: x.id, text: `${x.id} is in the right category, but ${f.match < 0.005 ? "none" : `only ${pct(f.match)}`} of its recent posts mention your topics${top.length ? `. It posts about ${top.map((t) => t.n).join(", ")}` : ""}. Turn on the topic check to rule out creators like this.` });
      else if (top.length && !top.some((t) => want.has(t.n))) out.push({ id: x.id, text: `${x.id} passes our fit rule, but its most common topics are ${top.map((t) => t.n).join(", ")}. Does it belong in this campaign?` });
      if (x.expected / p.t.expected > 0.4) out.push({ id: x.id, text: `${x.id} brings ${pct(x.expected / p.t.expected)} of the expected views. If it disappoints, so does the plan.` });
      if (c.r >= DOUBT) out.unshift({ id: x.id, text: `The Auditor doubts ${x.id} (risk ${pct(c.r)}): ${c.w?.facts?.[0]}. ${s.rulings.has(x.id) ? `Ruling: ${RULING[s.rulings.get(x.id).decision]}` : "Until that is settled we buy one post at most"}.` });
      else if (c.r >= 0.15) out.push({ id: x.id, text: `The Auditor has a mild doubt about ${x.id} (risk ${pct(c.r)}): ${c.w?.facts?.[0]}.` });
    }
    return out;
  }

  /** What the bought posts went on to earn. The plan date is in the past, so we can look. */
  outcome(p) {
    const rows = p.chosen.map((x) => ({ ...x, earned: this.C[x.i].a[x.posts - 1] }));
    return { rows, total: rows.reduce((a, r) => a + r.earned, 0) };
  }

  summary(s, p) {
    return { product: s.read.product, budget: s.limits.budget, spend: p.t.spend, creators: p.t.creators, posts: p.t.posts, expected_views: Math.round(p.t.expected), if_everyone_lands_low: Math.round(p.t.low), if_everyone_lands_high: Math.round(p.t.high),
      caution_percent: Math.round(100 * s.caution), limits: { min_creators: s.limits.minCreators, max_with_a_million_followers: s.limits.maxMega, max_posts_each: s.limits.maxPosts, max_share_percent: Math.round(100 * s.limits.maxShare) }, left_out_by_you: [...s.out], topic_check: s.strict ? "on" : "off", creators_who_fit: p.eligible, held_for_you: [...s.must], campaign_rules_this_plan_goes_past: this.broken(p),
      auditor_doubts: p.chosen.filter((x) => this.C[x.i].r >= 0.15).map((x) => ({ creator: x.id, risk_percent: Math.round(100 * this.C[x.i].r), evidence: this.C[x.i].w?.facts || [], ruling: s.rulings.has(x.id) ? RULING[s.rulings.get(x.id).decision] : this.C[x.i].r >= DOUBT ? "one post at most until it is settled" : "none needed" })),
      plan: p.chosen.map((x) => ({ creator: x.id, posts: x.posts, amount: x.amount, expected_views: Math.round(x.expected), low: Math.round(x.low), high: Math.round(x.high) })) };
  }
}
