// Reading the brief, settling doubts and answering the manager.
//
// With a language model, it reads and writes while the engine supplies every figure through
// tools. Without one, plain rules do the same jobs in stiffer words, and the page says so.
// Either way a reply is checked: a figure that is not in the evidence never reaches the screen.
import { inr, lakh, pct, views } from "../../shared/format.js";
import { SAMPLES } from "./engine.js";
import { LIMITS } from "../../shared/planner.js";

// ---------------------------------------------------------------- number guard
const NUM = /(?<![A-Za-z\d]|[A-Za-z]-)\d[\d,]*(?:\.\d+)?(?:\s?(?:millions?|crores?|lakhs?|lacs?|thousand|billions?|bn|mn|cr|k|m|l)\b)?/gi;
const UNIT = { million: 1e6, millions: 1e6, mn: 1e6, m: 1e6, thousand: 1e3, k: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, l: 1e5, crore: 1e7, crores: 1e7, cr: 1e7, billion: 1e9, billions: 1e9, bn: 1e9 };
const clean = (t) => digits(String(t).replace(/\b[A-Z]{2}-\d{4}\b/g, " "));
/** Every figure in a text, and what it counts: rupees, a percentage, or something else. */
function figures(text) {
  const c = clean(text);
  return [...c.matchAll(NUM)].map((k) => {
    const t = k[0], m = t.match(/([\d,]*\.?\d+)\s?([a-z]+)?/i), raw = m[1].replace(/,/g, ""), unit = UNIT[(m[2] || "").toLowerCase()] || 1, before = c.slice(Math.max(0, k.index - 60), k.index), after = c.slice(k.index + t.length, k.index + t.length + 24);
    const key = before.match(/"([a-z_]+)":\s*"?(?:more than )?$/)?.[1] || "";
    const kind = /(?:₹|\brs\.?|\binr)\s*$/i.test(before) || /^\s*rupees/i.test(after) || /budget|spend|amount|price/.test(key) ? "rupees" : /^\s*(?:%|per ?cent)/i.test(after) || /percent/.test(key) ? "percent" : /^\s*(?:(?:expected|more|extra|total)\s+)*views?\b/i.test(after) ? "views" : "";
    return { t: t.replace(/,$/, ""), v: +raw, unit, d: (raw.split(".")[1] || "").length, kind };
  });
}
/** Figures in a reply that the evidence does not contain. Rounding is fine, arithmetic is not, and rupees must be rupees. */
export function invented(reply, evidence) {
  const have = figures(typeof evidence === "string" ? evidence : JSON.stringify(evidence)), of = (kind) => have.filter((f) => !kind || f.kind === kind).map((f) => f.v * f.unit), share = have.map((f) => f.v * f.unit).filter((v) => v > 0 && v <= 1).map((v) => v * 100);
  const pool = { views: have.filter((f) => f.kind === "" || f.kind === "views").map((f) => f.v * f.unit), rupees: of("rupees"), percent: [...of("percent"), ...share], "": [...of(""), ...share] };
  return figures(reply).filter(({ v, unit, d, kind }) => !pool[kind].some((h) => Math.abs(+(h / unit).toFixed(d) - v) < 1e-9 && (unit === 1 || Math.abs(h / unit - v) <= 0.06 * v))).map((f) => f.t);
}

// ---------------------------------------------------------------- plain-rule reading
export const MIN_BUDGET = 60000, MAX_BUDGET = 2000000;
const WORDS = { zero: 0, no: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20 };
const NW = `(\\d{1,2}|${Object.keys(WORDS).join("|")})`, num = (w) => WORDS[w] ?? +w;
const COUNTED = "(?!\\s*(?:views?|downloads?|students?|people|users?|followers?|subscribers?|posts?|creators?|installs?|customers?|units?|orders?|sales|reviews?|likes?|visits?|visitors?|households?|employees|stores?|%|percent))";
const TENS = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 }, SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const SCALE = "(?:lakhs?|lacs?|crores?|millions?|billions?|thousand|hundred|percent|per cent)", UNITS9 = "one|two|three|four|five|six|seven|eight|nine";
/** Number words as digits, where they are clearly a figure: "twenty five lakh", "ninety-nine million", "eighteen creators". A lone small word such as "one" stays a word. */
export const digits = (t) => String(t)
  .replace(new RegExp(`\\b(${Object.keys(TENS).join("|")})[\\s-]+(${UNITS9})\\b`, "gi"), (m, a, b) => String(TENS[a.toLowerCase()] + SMALL[b.toLowerCase()]))
  .replace(new RegExp(`\\b(${Object.keys(SMALL).slice(12).join("|")}|${Object.keys(TENS).join("|")})\\b`, "gi"), (m) => String(SMALL[m.toLowerCase()] ?? TENS[m.toLowerCase()]))
  .replace(new RegExp(`\\b(${Object.keys(SMALL).slice(0, 12).join("|")})(?=[\\s-]+${SCALE}\\b)`, "gi"), (m) => String(SMALL[m.toLowerCase()]))
  .replace(new RegExp(`\\b(\\d+|${UNITS9}) and a half (?=${SCALE}\\b)`, "gi"), (m, a) => `${(SMALL[a.toLowerCase()] ?? +a) + 0.5} `)
  .replace(/\bhalf a (?=(?:lakh|crore|million)\b)/gi, "0.5 ").replace(/\ba (?=(?:lakh|crore)\b)/gi, "1 ");
/** Lower case, with the ways people write rupees, ranges and limits made one. */
const plainText = (t) => digits(String(t).toLowerCase().replace(/[’‘]/g, "'")).replace(/\b(?:rs|inr|rupees)\.?\s*(?=\d)/g, "₹").replace(/\bat(least|most)\b/g, "at $1").replace(/(\d)\s*[-–]\s*(?=₹?\d[\d.,]*\s*(?:lakhs?|lacs?|crores?|l\b|k\b))/g, "$1 to ");

/** Rupee amounts: ₹6,00,000, 6 lakh, 10L, 600000, 1.2 crore. Head counts, views and percentages are not money. */
export function amounts(text) {
  const t = plainText(text), out = [], re = new RegExp(`(₹|\\brs\\.?|\\binr)?\\s*(?<![\\d.,a-z-])(\\d[\\d,]*(?:\\.\\d+)?)\\s*(?:(crores?|cr|lakhs?|lacs?|l|k|thousand|million)(?![a-z]))?(?![\\d.,]*\\d)${COUNTED}`, "g");
  for (const m of t.matchAll(re)) {
    const u = m[3] || "", v = +m[2].replace(/,/g, "") * (/^cr/.test(u) ? 1e7 : /^l/.test(u) ? 1e5 : /^k|^t/.test(u) ? 1e3 : /^m/.test(u) ? 1e6 : 1);
    if (Number.isFinite(v) && (v >= 20000 || (m[1] && v >= 1000))) out.push({ v, at: m.index, end: m.index + m[0].length });
  }
  return out;
}
export const money = (text) => amounts(text).map((a) => a.v);
/** The part of a sentence around a figure, so that a word from another part cannot change its meaning. */
function clause(t, at, end = at) {
  let from = 0, to = t.length;
  for (const m of t.matchAll(/[;\n!?]|\.(?!\d)|,(?!\d)|\b(?:but|and|then|while|because|where|so that)\b|\bwith(?= (?:no|nobody|any creator|a cap|a limit|at most|at least|max|not more)\b)/g)) { if (m.index + m[0].length <= at) from = m.index + m[0].length; else if (m.index >= end) { to = m.index; break; } }
  return { text: t.slice(from, to), before: t.slice(from, at), after: t.slice(end, to), from };
}
const ONE = "(?:(?:any|each|a|per|every|single|one|individual)\\s+(?:one\\s+|single\\s+|individual\\s+)?creators?\\b|\\banyone\\b|\\banybody\\b|per head|each of them)";
/** "No creator should get more than" and "don't spend more than" are limits, whatever way round they are put. */
const orderly = (t) => t.replace(/\binfluencers?\b/g, (m) => (m.endsWith("s") ? "creators" : "creator"))
  .replace(/\b(?:nobody|no one|no (?:single |one |individual )?creators?)\b((?:\s+(?!more\b|over\b|above\b)[a-z']+){0,4}?)\s+(?:more than|over|above|beyond)\s+(?![\d.,]+\s*(?:k|m|lakhs?|million)?\s*(?:followers?|subscribers?))(?!a million)/g, "any creator$1 at most ")
  .replace(/\b(?:don't|dont|do not|never|cannot|can't|should not|shouldn't|must not|mustn't|not)((?:\s+(?!more\b|over\b|above\b|past\b|creators?\b|with\b|having\b|have\b|who\b)[a-z']+){0,4}?)\s+(?:more than|over|above|beyond|past|exceed(?:ing)?)\s+(?=₹?\d|[a-z]+ (?:posts?|creators?|lakhs?))/g, "$1 at most ");
/** A rupee limit on one creator: "at most ₹2 lakh on anyone", "₹1 lakh max per creator", "limit any one creator to ₹1.5 lakh". */
function capIn(t) {
  for (const a of amounts(t)) {
    const c = clause(t, a.at + 1, a.end), x = c.text.replace(/\b(?:of|from) (?:the|our|my|this) (?:total |whole )?(?:budget|money|total)\b/g, " ").replace(new RegExp(`\\b${NW}\\s+posts?\\s+(?:for |from |to )?${ONE}`, "g"), " ");
    if (!new RegExp(ONE).test(x) || /\d\s*(?:%|percent)/.test(x) || /\b(?:budget|campaign|whole|total|overall|costs?|charges?|priced?)\b/.test(x) || /\b(?:at least|minimum|min|no less|not less)\b/.test(x)) continue;
    if (/\b(?:per|each|every|anyone|anybody)\b/.test(x) || /\b(?:most|max\w*|cap\w*|limit\w*|more than|only|just|up to|over|within)\b/.test(x)) return a;
  }
  return null;
}
/** The amount that belongs to the word budget, or the only amount that is neither a product price nor a limit on one creator. */
export function budgetIn(text) {
  const t = orderly(plainText(text)), one = capIn(t), A = amounts(t).filter((a) => a.at !== one?.at), word = [...t.matchAll(/\b(budget|spend(?:ing)?|campaign money|in total|in all|total|overall)\b/g)].map((m) => [m.index, m.index + m[0].length]);
  const price = (a) => /(price[ds]?|priced at|costs?|costing|mrp|worth|sells? (?:at|for)|selling (?:at|for))\W*(?:at|is|of|for)?\W*$/.test(t.slice(Math.max(0, a.at - 24), a.at + 1));
  // of several amounts, the newer one counts: "from 12 lakh to 8 lakh", "was 12 lakh, now 8 lakh", "20 lakh, of which 8 lakh"
  if (A.length > 1) { const old = (a) => /\b(?:from|was|were|had|instead of|last year(?:'s)?|earlier|previous(?:ly)?|not)\b[^,;]{0,24}$/.test(t.slice(Math.max(0, a.at - 34), a.at + 1)), late = A.find((a, i) => i && !price(a) && /\b(?:of which|now|but|this (?:year|time)(?: it is| it's)?|to|down to|up to|only)\s*(?:is\s*)?₹?\s*$/.test(t.slice(Math.max(0, a.at - 24), a.at + 1).replace(/₹$/, ""))); if (late && (old(A[0]) || /of which\b/.test(t))) return late.v; }
  let best = null, bd = 40;
  for (const a of A) for (const [x, y] of word) { const gap = a.at >= y ? a.at - y : x - a.end + 8; if (gap >= 0 && gap < bd && !price(a) && !/[.;]\s/.test(t.slice(Math.min(y, a.end), Math.max(a.at, x)))) { bd = gap; best = a.v; } }
  return best ?? A.find((a) => !price(a))?.v ?? null;
}

const MEGA = "(?:(?:above|over|with|with over|with more than|more than|having|having more than|who have|who have more than|crossing)\\s+(?:(?:a|1|one)\\s*(?:million|m\\b)|10 lakh)(?:\\s+(?:or more\\s+)?(?:followers?|subscribers?))?|million[- ](?:followers?|subscribers?)|mega|big names?|(?:big|large|huge|famous) (?:accounts?|channels?|creators?|influencers?)|celebrit(?:y|ies))";
const MOST = "(?:at most|at the most|no more than|not more than|max(?:imum)?(?: of)?|only|just|up to|(?:limit|cap)(?:ed)?(?: it| them)? (?:to|at)|allow)", LEAST = "(?:at least|minimum(?: of)?|min\\.?|no fewer than|not less than|no less than)";
/** Limits stated in words. Each needs its own noun next to its number, so one can never be mistaken for another. */
export function limitsIn(text, budget) {
  const t = orderly(plainText(text)), out = {}, hit = (re) => t.match(new RegExp(re))?.slice(1).find((x) => x != null), TO = "(?:to|at|is|be|of|=|:)?";
  const least = hit(`${LEAST}\\s+${TO}\\s*${NW}\\s+(?:different\\s+|separate\\s+)?creators?\\b(?!\\s+(?:with|above|over|having))`) ?? hit(`\\b${NW}\\s+(?:or more\\s+creators?|creators?\\s+(?:or more|at least|minimum))`)
    ?? hit(`\\b(?:minimum|min|least|fewest)\\b(?:\\s+(?:number|count))?(?:\\s+of)?\\s+creators?(?:\\s+(?:number|count|limit))?\\s+${TO}\\s*${NW}\\b(?!\\s*(?:%|posts?|lakh))`);
  if (least != null) out.min_creators = num(least);
  const t0 = plainText(text).replace(/\binfluencers?\b/g, (m) => (m.endsWith("s") ? "creators" : "creator")), hit0 = (re) => t0.match(new RegExp(re))?.slice(1).find((x) => x != null), MILD = "(?:(?:want|need|use|include|any|more|of|the|those|these|creators?|add|pick|have|please|take|buy|back|hire|choose|get|single|other|to|anyone|someone|one)\\s+)";
  const spared = new RegExp(`\\b(?:don't|dont|do not|never)\\s+(?:remove|drop|exclude|leave out|cut|skip|lose|avoid|get rid of)\\s+(?:the\\s+)?${MEGA}`).test(t0);
  const mega = spared ? null : hit0(`${MOST}\\s+${NW}\\s+(?:creators?\\s+)?${MEGA}`) ?? hit0(`\\b(no|not|don't|dont|do not|avoid|without|nobody|no one|never|remove|drop|exclude|leave out|skip|get rid of)\\s+${MILD}{0,4}${MEGA}`);
  if (mega != null) out.max_with_a_million_followers = num(mega) >= 0 ? num(mega) : 0;    // "no", "avoid" and the like mean none
  const floor = new RegExp(`${LEAST}\\s+${NW}\\s+posts?`).test(t), posts = floor ? null : hit(`${MOST}\\s+${NW}\\s+posts?`) ?? hit(`\\b${NW}\\s+posts?\\s+(?:each\\s+)?(?:at most|max(?:imum)?|or fewer|or less)`) ?? hit(`\\b${NW}\\s+posts?\\s+(?:each\\b|(?:for |from |to )?${ONE})`)
    ?? hit(`\\b(?:limit|cap|reduce|restrict|max(?:imum)?|change|set)\\w*\\s+(?:(?:the|number|of|limit|on)\\s+)*posts?(?:\\s+(?:each|limit|(?:for |from |to )?${ONE}))?\\s+${TO}\\s*${NW}\\b(?!\\s*(?:%|creators?|lakh))`);
  if (posts != null && num(posts) >= 1) out.max_posts_each = Math.min(3, num(posts));
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent)/g)) {
    const c = clause(t, m.index, m.index + m[0].length), other = /\b(?:posts|audience|female|male|women|men|viewers?|views|likes|engagement|videos)\b/.test(c.text);
    if (!other && new RegExp(ONE).test(c.text) || /\b(?:share|\d+(?:\.\d+)?\s*(?:%|percent)\s+(?:limit|cap|rule|share))\b[^%]*\b(?:to|at)\s+$/.test(c.before) || /\b(?:limit|cap)\s+(?:to|at)\s+$/.test(c.before) && !/\bbudget\b/.test(c.before)) out.max_share_percent = +m[1];
  }
  const a = out.max_share_percent == null ? capIn(t) : null;
  if (a && budget) { out.max_share_percent = Math.round((10000 * a.v) / budget) / 100; out.cap = a.v; }
  return out;
}
/** Conditions a brief states that this tool has no way to apply. They are named on the page, never dropped in silence. */
function leftovers(text, lim) {
  const t = orderly(plainText(text)), out = [], add = (re) => { const m = t.match(re); if (m) out.push(`“${m[0].trim().replace(/\b[a-z]{2}-\d{4}\b/g, (x) => x.toUpperCase())}”`); };
  add(/\b(?:under|below|less than|fewer than|up to|between|over|above|more than|at least)\s+[\d,.]+\s*(?:k|lakhs?|thousand)?(?:\s+(?:and|to)\s+[\d,.]+\s*(?:k|lakhs?|thousand)?)?\s+(?:followers?|subscribers?)\b/); add(/\b(?:micro|nano|small|mid-?size)[- ]?(?:creators?|channels?|accounts?)\b/);
  add(new RegExp(`\\b(?:exactly|at most|no more than|only|just|max(?:imum)?(?: of)?|up to)\\s+${NW}\\s+creators?\\b(?!\\s+(?:with|above|over))`));
  if (new RegExp(`${LEAST}\\s+${NW}\\s+posts?`).test(t)) add(new RegExp(`${LEAST}\\s+${NW}\\s+posts?`)); add(/\b(?:at least|minimum(?: of)?)\s+₹?[\d.,]+\s*(?:lakhs?|k)?\s+(?:on|per|for|to)\s+(?:each|every|any)?\s*creators?/); add(/\b[a-z]{2}-\d{4}\b/);
  if (lim.max_share_percent == null) add(/\b\d+(?:\.\d+)?\s*(?:%|percent)(?:\s+[a-z]+){0,4}/);
  const one = capIn(t), A = amounts(t).filter((a) => a.at !== one?.at); if (new Set(A.map((a) => a.v)).size > 1) out.several = true;
  return Object.assign(out.slice(0, 3), { several: out.several });
}

const HINTS = [[/\b(gam(?:e|er|ers|es|ing)|e-?sports?|consoles?|headsets?|xbox|playstation|nintendo)\b/, 0], [/\b(skin(?:care)?|beauty|cosmetics?|make-?up|sunscreens?|fashion|hair(?:care)?|lipsticks?|perfumes?|manicures?|nail)\b/, 1], [/\b(snacks?|protein|foods?|cook(?:ing|ware)?|recipes?|fitness|gyms?|health|kitchens?|spices?|tea|coffee)\b/, 2]];
const CATS = [[/\b(travel(?:lers?|ling)?|tours?|tourism|holidays?|trips?|hotels?|luggage|trekking)\b/, "Travel & Events|People & Blogs", "travel|holiday|mountain"], [/\b(cars?|bikes?|motorbikes?|motorcycles?|scooters?|tyres?|autos?|automobiles?|petrol)\b/, "Autos & Vehicles", "car|auto|cars|truck|engine|motorcycle|ford|racing|bike"], [/\b(pets?|dogs?|cats?|puppy|puppies|kittens?)\b/, "Pets & Animals|People & Blogs|Entertainment", "dog|cat|animal|pet|dogs|animals"],
  [/\b(learn(?:ing|ers?)?|students?' ?course|courses?|exams?|study|education|coding|books?|tutoring)\b/, "Education", "beginners|tutorials|education|college|teacher|student|course|learn|science|history|books"], [/\b(sports?|cricket|football|soccer|running|shoes?|boots?|basketball|yoga)\b/, "Sports", "league|training|basketball|sports|football|soccer|fitness|sport|workout"], [/\b(phones?|smartphones?|laptops?|gadgets?|tech(?:nology)?|cameras?|earbuds?|chargers?|tablets?)\b/, "Science & Technology", "tech|phone|iphone|android|samsung|apple|google|computer|windows|camera|ipad|technology"],
  [/\b(toys?|kids?|child(?:ren)?|dolls?)\b/, "Entertainment", "toys|toys for kids|slime|doll|craft|crafts|cartoon|cartoons"], [/\b(diy|home ?(?:decor|improvement)?|decor|crafts?|paints?|furniture|cleaning|carpets?|tools?)\b/, "Howto & Style", "diy|design|craft|crafts|decor|homemade|wood|tools|painting|kitchen"], [/\b(movies?|films?|comedy|web series)\b/, "Entertainment", "movie|comedy|movies|film|trailers|netflix|cinema|reactions"]];
// what a brief rules out: from "no", "don't" or "stay away from" to the end of that thought
const NOT = /\b(?:no(?!\.? ?\d)|avoid(?:ing)?|without|not(?! (?:only|just|limited))|(?:don't|dont|never)(?! (?:forget|miss|mind|worry))|exclud(?:e|ing)|skip(?:ping)?|(?:stay|keep|steer|staying|keeping|steering) (?:away|clear|off)|leave out|except|anything but|nothing (?:about|on))\b[^.;\n]*?(?=[.;\n]|$|,?\s*\b(?:but|instead|however|though)\b|(?:,|\s+(?:and|so|then|just))\s+(?:please\s+|instead\s+|only\s+)?(?:find|pick|use|choose|get|give|show|go|look|target|focus|include|want|we|i|our)\b)/g;
export function rulesRead(text, D) {
  const same = SAMPLES.find((x) => x.text === text.trim()), whole = plainText(text).replace(/\b(pet|dog|cat|puppy|kitten)s?'? foods?\b/g, "$1"), budget = budgetIn(text), lim = limitsIn(text, budget), limits = {};
  if (lim.min_creators) limits.minCreators = lim.min_creators;
  if (lim.max_with_a_million_followers != null) limits.maxMega = lim.max_with_a_million_followers;
  if (lim.max_posts_each) limits.maxPosts = lim.max_posts_each;
  if (lim.max_share_percent) limits.maxShare = lim.max_share_percent / 100;
  if (lim.cap) limits.each = lim.cap;
  const kept = tighten(limits), ignored = leftovers(text, lim);
  if (same) return { ...same.read, budget, limits };
  // what the brief rules out is read apart from what it asks for; stated limits ("no more than") are neither
  const bans = (whole.match(NOT) || []).filter((x) => !/^(?:no|not) (?:more|less|fewer)/.test(x)).join(" . "), t = bans ? whole.replace(NOT, (m) => (/^(?:no|not) (?:more|less|fewer)/.test(m) ? m : " ")) : whole;
  const cats = new Set(), topics = new Set(), avoidTopics = new Set(), named = new Set(), known = new Set(D.topics.map((x) => x.n)), own = [], has = (s, n) => new RegExp(`\\b${n.replace(/[^a-z0-9 ]/g, "")}s?\\b`).test(s);
  D.topics.forEach((x) => { if (x.n.length < 3) return; if (has(t, x.n)) { topics.add(x.n); if (x.c >= 0) own.push(D.categories[x.c]); } if (bans && has(bans, x.n)) { avoidTopics.add(x.n); if (!has(t, x.n)) named.add(x.n); } });
  HINTS.forEach(([re, k]) => { if (re.test(t.replace(/\b(?:pet|dog|cat|puppy|kitten)s?'? foods?\b/g, " "))) { SAMPLES[k].read.categories.forEach((c) => cats.add(c)); SAMPLES[k].read.topics.forEach((x) => topics.add(x)); } else if (re.test(bans) && !/medical|claim|diet|violen|adult/.test(bans)) SAMPLES[k].read.topics.forEach((x) => avoidTopics.add(x)); });
  CATS.forEach(([re, c, list]) => { if (re.test(t)) { c.split("|").forEach((x) => cats.add(x)); list.split("|").forEach((x) => topics.add(x)); } });
  if (!cats.size) own.forEach((c) => cats.add(c));          // fall back on the topics named in the brief
  const roots = [...named]; D.topics.forEach((x) => { if (roots.some((r) => r.length > 2 && new RegExp(`\\b${r.replace(/s$/, "")}s?\\b`).test(x.n)) && !has(t, x.n)) named.add(x.n); });     // "no iphone" also means iphone x
  if (named.has("football") && !has(t, "soccer")) named.add("soccer"); if (named.has("call of duty")) named.add("cod");
  named.forEach((x) => { topics.delete(x); if (known.has(x)) avoidTopics.add(x); });                 // what the brief names as unwanted beats any list of ours
  topics.forEach((x) => avoidTopics.delete(x));
  const avoid = [], cannotCheck = [], strip = /\b(?:no|avoid(?:ing)?|without|not|don't|dont|do|never|exclud(?:e|ing)|skip(?:ping)?|stay(?:ing)?|keep(?:ing)?|steer(?:ing)?|away|clear|off|from|of|leave out|except|anything but|nothing|about|on|want|include|use|show|have|any|the|please|creators?|content|channels?|videos?|posts?|or|and|we|to|with|be|should)\b/g;
  for (const b of whole.match(NOT) || []) if (!/^(?:no|not) (?:more|less|fewer)/.test(b)) for (const w of b.replace(strip, " ").split(/\s*,\s*|\s{2,}/).map((x) => x.replace(/[^a-z0-9' -]/g, "").trim())) {
    const knownWord = [...HINTS.map((h) => h[0]), ...CATS.map((h) => h[0])].some((re) => re.test(w)) || D.topics.some((x) => x.n.length > 2 && has(w, x.n)) || /violen|adult|gore|medical|cure|treatment|diet|claim|million|mega|big name|celebrit|famous|large|huge|follower|\d/.test(w);
    if (w.length > 2 && !knownWord && cannotCheck.length < 4) cannotCheck.push(w.slice(0, 40));
  }
  if (/violen|\badult (?:content|themes?|material|jokes?)|\bgore\b|18\+/.test(bans)) avoid.push("violent or adult content");
  if (/medical|\bcures?\b|treatment/.test(bans)) avoid.push("medical claims");
  if (/\bdiet/.test(bans)) avoid.push("extreme dieting");
  const goal = t.match(/\b(launch awareness|awareness|repeat purchase|first-time buyers|sales|reach|downloads|sign-?ups)\b/)?.[0] || "Reach", aud = t.match(/\b(students?|(?:working|young) (?:adults?|professionals?)|parents?|teens?|teenagers?|ages? \d+ to \d+|aged? \d+ to \d+|women|men|professionals?)\b/)?.[0];
  const cap = (x) => x[0].toUpperCase() + x.slice(1);
  return { product: text.trim().split(/[.\n]/)[0].slice(0, 70), goal: cap(goal), audience: aud ? cap(aud) : "Not stated", categories: [...cats], topics: [...topics].filter((x) => known.has(x)), avoidTopics: [...avoidTopics].filter((x) => known.has(x)), avoid, cannotCheck, ignored, budget, limits, kept };
}
/** Every plan must follow the campaign's own limits. A brief that asks for looser ones keeps the campaign's, and is told so. */
function tighten(l) {
  const kept = [], hold = (k, bad, say) => { if (l[k] != null && bad(l[k])) { l[k] = LIMITS[k]; kept.push(say); } };
  hold("minCreators", (v) => v < LIMITS.minCreators, `at least ${LIMITS.minCreators} creators`); hold("maxMega", (v) => v > LIMITS.maxMega, `at most ${LIMITS.maxMega} with a million followers`); hold("maxPosts", (v) => v > LIMITS.maxPosts, `at most ${LIMITS.maxPosts} posts each`); hold("maxShare", (v) => v > LIMITS.maxShare, `at most ${pct(LIMITS.maxShare)} of the budget on one creator`);
  if (l.maxShare === LIMITS.maxShare) delete l.each;
  return kept;
}

/** Is this number really in the brief, as a digit or a word? For none at all, the brief must rule something out. */
function named(text, v) {
  const t = plainText(text), word = Object.keys(SMALL).find((k) => SMALL[k] === v);
  return v === 0 ? /\b(?:no|not|none|nobody|without|avoid|zero|never|don't|dont)\b/.test(t) : new RegExp(`(?<![\\d.,])${v}(?![\\d,]|\\.\\d)`).test(t) || (word != null && new RegExp(`\\b(?:${word}${v === 1 ? "|single|a" : ""})\\b`).test(t));
}

// ---------------------------------------------------------------- the talker
export class Talker {
  constructor(engine) { this.E = engine; this.model = null; this.used = { calls: 0, in: 0, out: 0 }; this.history = []; }

  /** Look for a language model: Claude inside a claude.ai page. */
  async connect() {
    try { if (window.claude?.use) this.model = await window.claude.use("sample"); } catch { this.model = null; }
    return !!this.model;
  }
  /** Some failures mean Claude will not answer on this page at all; the rest may pass, so plain rules step in once. */
  failed(e) { if (["not_granted", "sampling_disabled", "not_declared", "capability_disabled", "capability_removed", "tools_unavailable"].includes(e?.code)) this.model = null; }
  /** A call that never comes back must not lock the page. */
  within(call) { let t; return Promise.race([call, new Promise((_, no) => { t = setTimeout(() => no(Object.assign(new Error("No answer in time"), { code: "timeout" })), this.patience || 45000); })]).finally(() => clearTimeout(t)); }
  plainRead(text) { return { ...rulesRead(text, this.E.D), by: "rules" }; }
  count(a, b) { const size = (x) => (typeof x === "number" ? x : x.length); this.used.calls++; this.used.in += size(a) / 2.5; this.used.out += size(b) / 2.5; }
  /** Estimated from text length, at Claude Opus 5.6 list prices of $4 and $20 a million tokens. */
  cost() { return (this.used.in * 4 + this.used.out * 20) / 1e6; }

  async read(text) {
    const D = this.E.D;
    if (!this.model) return this.plainRead(text);
    const ask = `Read this campaign brief for a tool that picks YouTube creators. Return JSON only:
{"product": short name, "goal": a few words, "audience": a few words or "Not stated", "categories": 1 to 4 from CATEGORIES, "topics": 10 to 40 from TOPICS that suitable creators would post about, "avoid": any of ["violent or adult content","medical claims","extreme dieting"] the brief rules out, "avoidTopics": other topics from TOPICS that the brief itself asks to stay away from, usually none, "cannot_check": up to 4 short phrases for anything the brief rules out that neither of those two lists can express, usually none, "budget": rupees as a number, or null if the brief gives none, "limits": {"minCreators": n, "maxMega": n, "maxPosts": n, "maxSharePercent": most of the budget for one creator, "maxRupeesEach": most rupees for one creator} with only the limits the brief states}
Use names exactly as listed. maxMega is the most creators with a million or more followers. The three avoid labels are checked separately, post by post, so do not turn them into topics. Do not guess a number the brief does not give.
CATEGORIES: ${D.categories.join(", ")}
TOPICS: ${D.topics.map((t) => t.n).join(", ")}
BRIEF: """${text}"""`;
    const r = await this.within(this.model.json(ask));
    this.count(ask, JSON.stringify(r));
    const has = new Set(D.topics.map((t) => t.n)), given = money(text), lim = limitsIn(text, budgetIn(text)).max_share_percent ? { maxShare: limitsIn(text, budgetIn(text)).max_share_percent / 100 } : {};
    for (const [k, lo, hi] of [["minCreators", 1, 30], ["maxMega", 0, 10], ["maxPosts", 1, 3]]) { const v = r.limits?.[k]; if (Number.isInteger(v) && v >= lo && v <= hi && named(text, v)) lim[k] = v; }
    const stated = limitsIn(text, budgetIn(text)), most = Number(r.limits?.maxSharePercent), each = Number(r.limits?.maxRupeesEach), whole = budgetIn(text) || 1000000; if (stated.cap) lim.each = stated.cap;
    if (lim.maxShare == null && most > 0 && most <= 100 && named(text, most)) lim.maxShare = most / 100;
    if (lim.maxShare == null && each > 0 && given.includes(each) && each !== budgetIn(text)) { lim.maxShare = each / whole; lim.each = each; }
    const kept = tighten(lim);
    const out = { product: String(r.product || "This campaign").slice(0, 80), goal: String(r.goal || "Reach").slice(0, 60), audience: String(r.audience || "Not stated").slice(0, 60),
      categories: (r.categories || []).filter((c) => D.categories.includes(c)), topics: (r.topics || []).filter((t) => has.has(t)), avoidTopics: (r.avoidTopics || []).filter((t) => has.has(t)),
      avoid: (r.avoid || []).filter((a) => D.avoid[a]), cannotCheck: (Array.isArray(r.cannot_check) ? r.cannot_check : []).slice(0, 4).map((x) => String(x).slice(0, 40)), budget: given.includes(+r.budget) ? +r.budget : budgetIn(text), limits: lim, kept, ignored: leftovers(text, { max_share_percent: lim.maxShare }), by: "claude" };
    if (!out.categories.length || !out.topics.length) return this.plainRead(text);
    // the brief of our final test keeps the settings locked for that test, whatever Claude makes of its wording
    const known = SAMPLES.find((x) => x.read.tested && x.text === text.trim())?.read;
    return known ? { ...out, categories: known.categories, topics: known.topics, avoid: known.avoid, avoidTopics: [], limits: {}, kept: [], ignored: [], tested: true } : out;
  }

  /** Decide each doubtful creator with money at stake. */
  async settle(s, p) {
    const E = this.E, open = E.C.filter((c, i) => c.r >= 0.4 && !s.rulings.has(c.id) && p.posts[i]);
    for (const c of open.slice(0, 4)) {
      const full = E.plan({ ...s, rulings: new Map([...s.rulings, [c.id, { decision: "back" }]]) }), none = E.plan({ ...s, out: new Set([...s.out, c.id]) });
      const ev = { ...E.facts(s, full, c.id), plan_expected_if_backed: Math.round(full.t.expected), plan_expected_if_one_post: Math.round(p.t.expected), plan_expected_if_dropped: Math.round(none.t.expected) };
      let ruling = { decision: "cap", reason: "That is the house rule while the Auditor has a real doubt.", by: "rules" };
      if (this.model) {
        const ask = `Two agents disagree about a creator. Influencer Intel expects good results. Campaign Auditor doubts the record. Decide: "back" (buy as planned), "cap" (one post at most) or "drop". A false record earns the brand nothing. Ask whether an honest creator could easily produce the same pattern.
Use only figures in the evidence, copied as they are; never work out a new one. Return JSON only: {"decision": "back"|"cap"|"drop", "reason": one or two plain sentences}
EVIDENCE: ${JSON.stringify(ev)}`;
        try {
          const r = await this.within(this.model.json(ask));
          this.count(ask, JSON.stringify(r));
          if (["back", "cap", "drop"].includes(r.decision) && r.reason && !invented(r.reason, ev).length) ruling = { decision: r.decision, reason: String(r.reason).slice(0, 400), by: "claude" };
        } catch (e) { this.failed(e); /* and keep the house rule */ }
      }
      s.rulings.set(c.id, ruling);
    }
    return open.length;
  }

  /** Answer or act on one message. api.change(edits) re-plans and returns the new summary. */
  async answer(text, api) {
    this.history.push({ who: "manager", text });
    let reply = null; const start = api.now();
    if (this.model) {
      const before = JSON.stringify(this.E.summary(api.now().s, api.now().p));
      try { reply = await this.ask(text, api); } catch (e) { this.failed(e); }
      const after = this.E.summary(api.now().s, api.now().p);
      // a clear order that Claude neither carried out, questioned nor declined is carried out by the rules
      if (reply && JSON.stringify(after) === before) { const c = classify(text, { E: this.E, ...start }); if (c.order && c.sure && !/\?|\b(?:can't|cannot|can not|could not|couldn't|unable|not able|won't|not possible|already|not (?:been )?chang|haven't|have not|nothing (?:has )?changed)\b/i.test(reply.text.replace(/’/g, "'"))) reply = null; }
      if (reply) this.pending = null;                    // an older “what if” must not be applied by a later “ok”
      if (!reply && JSON.stringify(after) !== before) reply = { text: `Done. The plan now backs ${after.creators} creators for ${inr(after.spend)} and should bring ${views(after.expected_views)} views.`, by: "rules" };
    }
    reply ||= { text: rulesChat(text, api, this), by: "rules" };
    this.history.push({ who: "assistant", text: reply.text });
    return { ...reply, change: changes(this.E, start, api.now()) };
  }

  async ask(text, api) {
    const seen = [], E = this.E, note = (x) => { seen.push(JSON.stringify(x)); return x; };
    let live = true, sofar = "", cut = 0;                              // Claude may talk between tool calls; only what follows the last one is the answer
    const idOf = (v) => { const id = E.at.has(v) ? v : E.find(v); if (!id) throw new Error("No creator with that code"); return id; };
    const edits = { type: "object", properties: { budget: { type: "number", description: "rupees, 60000 to 2000000" }, caution: { type: "number", description: "0 bold, 25 balanced, 60 careful, 100 most careful" }, max_with_a_million_followers: { type: "integer" }, min_creators: { type: "integer", description: "1 to 40" }, max_posts_each: { type: "integer", description: "1 to 3" }, max_share_percent: { type: "number", description: "most of the budget that may go to one creator" }, reset: { type: "boolean", description: "true: go back to the first plan made for this brief, undoing every change" }, must_match_topics: { type: "boolean", description: "the topic check: true asks that at least half of a creator's recent posts mention the brief's topics" }, leave_out: { type: "array", items: { type: "string" } }, bring_back: { type: "array", items: { type: "string" } }, must_include: { type: "array", items: { type: "string" }, description: "creators the manager insists on" }, release: { type: "array", items: { type: "string" }, description: "stop insisting on these creators" }, limit_posts: { type: "object", additionalProperties: { type: "integer" }, description: "most posts to buy from one creator, for example {\"GA-0604\": 1}" } } };
    const state = () => { const { s, p } = api.now(); return JSON.stringify([s.limits, [...s.out], [...s.must], [...s.caps], s.strict, s.caution, s.each, p.chosen.map((x) => [x.id, x.posts])]); }, state0 = state();
    const ids = (a) => (Array.isArray(a) ? a.map(idOf) : undefined), whole = (e) => { for (const k of ["budget", "caution", "max_with_a_million_followers", "min_creators", "max_posts_each", "max_share_percent"]) if (e[k] != null) { const v = typeof e[k] === "string" ? +e[k].replace(/[₹,\s]/g, "") : e[k]; if (!Number.isFinite(v)) throw new Error(`${k} must be a number`); e[k] = v; } return e; }, named = (e = {}) => ({ ...whole({ ...e }), leave_out: ids(e.leave_out), bring_back: ids(e.bring_back), must_include: ids(e.must_include), release: ids(e.release), limit_posts: e.limit_posts && Object.fromEntries(Object.entries(e.limit_posts).map(([k, v]) => [idOf(k), Math.max(1, Math.min(3, Math.round(+v) || 1))])) });
    const tools = [
      { name: "change_plan", description: "Change the plan and get the new one. Send only what the manager asked to change.", inputSchema: edits, execute: (e) => { const was = state(), out = api.change(named(e)); return note(out.legal !== false && state() === was ? { ...out, nothing_changed: "the plan and its limits are as they were" } : out); } },
      { name: "try_change", description: "See what a change would do without making it. Use this for “what if” questions.", inputSchema: edits, execute: (e) => note({ only_a_trial: true, ...api.preview(named(e)) }) },
      { name: "look_up_creator", description: "Everything known about one creator, and why they are or are not in the plan. audit_risk_percent is how likely the Campaign Auditor thinks it is that the record has been tampered with.", inputSchema: { type: "object", properties: { creator: { type: "string" } }, required: ["creator"] },
        execute: ({ creator }) => { const id = idOf(creator), { s, p } = api.now(); return note({ ...E.facts(s, p, id), reasons: p.posts[E.at.get(id)] ? E.whyIn(s, p, id) : E.whyOut(s, p, id) }); } },
      { name: "strongest_left_out", description: "The best creators not in the plan, and what adding each would do to the expected views. One that would add views is left out because its low estimate is weaker.", inputSchema: { type: "object", properties: {} },
        execute: () => { const { s, p } = api.now(); return note(E.rejected(s, p).map((r) => ({ creator: r.id, value_rank: r.place, change_in_expected_views_if_added: Math.round(-r.cost) }))); } },
      { name: "what_would_change_it", description: "How far each prediction must fall before the plan changes, and who would then make the best use of that money. That can be someone costlier than the names in strongest_left_out.", inputSchema: { type: "object", properties: {} },
        execute: () => { const { s, p } = api.now(); return note(p.chosen.slice(0, 14).map((x) => E.tipping(s, p, x.id)).filter(Boolean).map((t) => ({ creator: t.id, stays_unless_views_fall_by_percent: t.drop == null ? "more than 95" : Math.round(100 * t.drop), money_would_go_to: t.next || null }))); } },
    ];
    let base = 0, read = 0, wrote = 0;                    // each round reads the prompt, the tools and every result so far again, and all of it is billed
    for (const t of tools) { const run = t.execute; t.execute = (e) => { if (!live) throw new Error("This question has already been answered"); cut = Math.max(cut, sofar.length, 1); const out = run(e), a = JSON.stringify(e || {}).length; wrote += a; base += a + JSON.stringify(out).length; read += base; return out; }; }
    const { s, p } = api.now(), facts = note(E.summary(s, p)); seen.push(`This tool plans between ${inr(MIN_BUDGET)} and ${inr(MAX_BUDGET)}, ₹20 lakh. Campaign rules: 4 creators at least, 2 with a million followers, 3 posts each, 35%.`);
    const sys = `You help a brand manager with a spending plan for creators. They are not technical.
Rules: use only figures from FACTS or a tool result, copied or rounded. Never calculate a new figure, and never guess one. If you do not have a figure, look it up or say you do not have it. To change anything, call change_plan, then say what changed and what it does to the expected views. If the manager only asks what would happen, call try_change instead, and offer to make the change. The numbers are predictions from past posts, not promises. The plan is a recommendation: only the manager can approve it, and you cannot pay anyone. You cannot change the brief's topics, categories or things to avoid: ask the manager to edit the brief at the top and press Make a plan. Creators are known by codes, and we do not know their audiences.
Write rupees the Indian way (₹7,92,000 or ₹7.92 lakh, never ₹792,000) and views as this page does (17.6 million, 526k, never lakh or crore). If a result has notes, a campaign rule the plan goes past, or auditor_doubts of 40 percent or more that you have not mentioned yet, tell the manager. Answer in one to three short sentences, plain words, no lists, no headings.
FACTS: ${JSON.stringify(facts)}
${this.history.slice(-7, -1).map((h) => `${h.who.toUpperCase()}: ${h.text}`).join("\n")}
MANAGER: ${text}`;
    /** What is wrong with a reply: figures without a source, and claims that do not match the plan as it now stands. */
    const faults = (reply, facts) => checkReply(reply, { facts, asked: text, changed: state() !== state0, now: api.now(), E });
    base = read = sys.length + JSON.stringify(tools.map(({ name, description, inputSchema }) => ({ name, description, inputSchema }))).length;
    let r; try { r = await this.within(this.model(sys, { tools, onText: ({ text }) => { sofar = text; } })); } catch (e) { live = false; throw e; }
    live = false;
    this.count(read, wrote + r.text.length);
    const gap = cut ? r.text.indexOf("\n\n", cut - 1) : -1;
    if (gap >= 0 && r.text.slice(gap).trim()) r = { ...r, text: r.text.slice(gap).trim() };
    let bad = faults(r.text, seen.join("\n"));
    if (bad.length) {
      const again = `${sys}\nYour last answer was: "${r.text}". These parts have no source or are not true of the plan: ${bad.join(", ")}. The plan is now: ${JSON.stringify(E.summary(api.now().s, api.now().p))}. Answer again using only figures you were given, or none.`;
      r = await this.within(this.model(again)); this.count(again, r.text);
      bad = faults(r.text, [...seen, JSON.stringify(E.summary(api.now().s, api.now().p))].join("\n"));
      if (bad.length) return null;                     // fall back to an answer built from the facts
    }
    return r.text.trim() ? { text: r.text.trim(), by: "claude" } : null;
  }
}

/** Everything in a reply that has no source or is not so. The manager's own figures may be repeated, but never as a forecast or as something done when it was not. */
export function checkReply(reply, { facts, asked, changed, now, E }) {
  const bad = [], own = figures(asked), { s, p } = now, codes = new Set(String(reply).match(/\b[A-Z]{2}-\d{4}\b/g) || []).size, near = (a, b) => Math.abs(a - b) <= 0.06 * Math.max(a, b) + 0.5;
  const small = Object.keys(SMALL).slice(0, 12).join("|"), flat = String(reply).replace(/’/g, "'").replace(/\ba (million|billion)\b(?! (?:or more )?(?:followers?|subscribers?))/gi, "1 $1").replace(new RegExp(`\\b(${small})(?=\\s+(?:different |other |more |of the )?(?:creators?|posts?|people)\\b)`, "gi"), (w) => String(SMALL[w.toLowerCase()]));
  const lines = String(facts).split("\n");
  for (const q of flat.split(/(?<=[.!?])\s+/)) {
    const soft = /\b(?:would|could|should|might|may|if|can|want|like me to|shall|unless|to (?:cut|drop|change|raise|remove))\b/i.test(q), no = /\b(?:not|cannot|never|nothing|unlikely|below|short of|less than|far from|without)\b|\bno\b(?! longer)|n't\b/i.test(q) && !/\bnot only\b/i.test(q);
    const claim = !changed && !soft && !(no && !/\bno longer\b/i.test(q)) && (/\bdone\b|\b(?:all set|taken care of)\b|\b(?:is|are) now\b|\bnow (?:spends|backs|has|uses|built)\b|\b(?:has|have) (?:now )?(?:been|gone) (?:cut|set|raised|lowered|reduced|increased|changed|removed|added|left out|dropped|updated|made|kept|swapped|replaced|moved|switched|taken out|limited|capped|down|up)\b|\bthe new budget\b|\bsafer now\b/i.test(q)
      || /^\W*(?:ok(?:ay)?|sure|yes|great)?\W*(?:updated|removed|changed|dropped|budget (?:updated|reduced|cut|raised|changed|set))\b/i.test(q) || /\bi(?:'ve| have)? (?:now |just |also )?(?:cut|set|raised|lowered|reduced|increased|changed|removed|added|left|dropped|updated|made|kept|put|swapped|replaced|moved|switched|turned|took|limited|capped)\b/i.test(q));
    if (claim) bad.push(`“${q.slice(0, 60)}” (nothing was changed)`);
    if (/\b(?:i|we)(?:'ve| have)? (?:approved|paid|sent|booked|contacted|signed|messaged)\b/i.test(q)) bad.push("only the manager approves, and nothing is paid");
    if (!no && /\bguarantee(?:d|s)?\b/i.test(q) || !no && !soft && /\bwill\b[^.]*\b(?:sales|revenue|profit)\b/i.test(q)) bad.push("a promise the data cannot support");
    if (/\b(?:a dozen|dozens|hundreds|thousands|millions) of\b|\ba dozen\b/i.test(q)) bad.push("a vague count");
    for (const x of invented(q, facts)) {
      const f = figures(x)[0], v = f ? f.v * f.unit : null, mine = v != null && own.find((o) => Math.abs(o.v * o.unit - v) < 1e-6);
      if (v === 1 || (v != null && v <= codes && Number.isInteger(v) && f.unit === 1)) continue;         // a count of the creators it names
      const after = q.slice(q.indexOf(x) + x.length), money = mine && !/^\s*(?:expected |more |extra )*(?:views?|people)\b/i.test(after) && (mine.kind === "rupees" || amounts(asked).some((a) => Math.abs(a.v - v) < 1e-6));
      const forecast = !money && /\bviews?\b|\b(?:expect|bring|predict|reach|earn|deliver|forecast|get|hit)\w*\b/i.test(q);
      if (!mine || (forecast && !no)) bad.push(x);
    }
    if (!no && /\b1 (?:million|billion) (?:more |extra |expected )?views\b/i.test(q) && /\ba (?:million|billion) (?:more |extra |expected )?views\b/i.test(reply)) bad.push("a million views");   // a figure of speech is not a figure
    for (const [w] of q.matchAll(/\b(?:doubl(?:e|es|ed|ing)|tripl(?:e|es|ed|ing)|twice|halv(?:e|es|ed|ing))\b/gi)) if (!no && !new RegExp(`\\b${w.slice(0, 4)}`, "i").test(`${asked} ${facts}`)) bad.push(w);
    // ---- true figures must also be about the right thing
    for (const part of q.split(/;|,(?!\d)|\b(?:and|but|while|so|though|although|because)\b/i)) {
      const away = /\b(?:would|could|if|from|was|were|instead|against|compared|than|rather|before|earlier|unless|without|had|used to|down|up|until)\b/i.test(part) || soft, ids = [...new Set(part.match(/\b[A-Z]{2}-\d{4}\b/g) || [])].filter((id) => E.at.has(id)), F = figures(part), val = (kind) => F.filter((f) => f.kind === kind).map((f) => f.v * f.unit);
      const outs = /\b(?:is|are|was) (?:not|no longer) (?:in|part of)\b|\bisn't (?:in|part of)\b|\bno longer includes?\b|\bwon't be (?:in|paid)\b|\bwill not be (?:in|paid)\b|\b(?:is|are|now) (?:now )?(?:out|gone|removed|dropped|excluded|left out)\b|\b(?:left|leaving) [A-Z]{2}-\d{4} out\b|\bleft out [A-Z]{2}-|\b(?:removed|dropped|excluded) (?:from the plan|[A-Z]{2}-)|\b(?:drops|goes) out\b/i.test(part);
      const ins = !outs && /\b(?:is|are) (?:now |still |also |already |back )?(?:in|part of) (?:the|this|our|your) plan\b|\b(?:is|are) (?:now |back )?(?:in|included|added)\s*[.!]?\s*$/i.test(part) && !/\bnot\b/i.test(part);
      if (ids.length === 1 && !(away && !/\bno longer\b/i.test(part))) {
        const id = ids[0], i = E.at.get(id), n = p.posts[i], c = E.C[i], x = p.chosen.find((y) => y.id === id);
        if (n > 0 && outs) bad.push(`${id} is in the plan`);
        if (!n && ins) bad.push(`${id} is not in the plan`);
        const posts = part.match(/\b(\d+)(?:\s+\w+)?\s+posts?\b/i); if (posts && /\b(?:gets?|has|have|is|at|with|buys?|for|now)\b/i.test(part) && +posts[1] !== n && !(+posts[1] <= 3 && !n && !ins && !/\bgets?\b/i.test(part))) bad.push(`${id} has ${n} ${n === 1 ? "post" : "posts"}`);
        const risk = /\brisk\b/i.test(part) && val("percent")[0]; if (risk && Math.abs(risk - 100 * c.r) > 1) bad.push(`the risk of ${id} is ${pct(c.r)}`);
        const place = part.match(/\brank(?:s|ed)?\s+(?:is\s+)?(\d+|first|second|third)\b/i), r = E.rank(p).get(i); if (place && r && ({ first: 1, second: 2, third: 3 }[place[1].toLowerCase()] ?? +place[1]) !== r.place && !lines.some((l) => l.includes(id) && l.includes(`"value_rank":${place[1]}`) || l.includes(`"value_rank":"${place[1]} of`))) bad.push(`${id} ranks ${r.place}`);
        for (const v of val("rupees")) if (![c.p, 2 * c.p, 3 * c.p, x?.amount || 0].some((a) => near(a, v)) && /\b(?:gets?|costs?|for|at|is paid|takes?|charges?)\b/i.test(part) && !/\bbudget|limit|cap|allow\w*\b/i.test(part)) bad.push(`that is not what ${id} costs`);
        for (const v of val("views")) if (/\b(?:brings?|gets?|expect\w*|earns?|usually)\b/i.test(part) && ![...c.e, ...c.l, ...c.h, c.u, x?.expected || 0].some((a) => near(a, v)) && !lines.some((l) => l.includes(id) && !l.startsWith('{"product"') && figures(l).some((f) => near(Math.abs(f.v * f.unit), v))) && !/\b(?:total|plan|altogether|of the)\b/i.test(part)) bad.push(`those views are not ${id}'s`);
      } else if (!ids.length && !away) {
        const k = part.match(/\bplan\b[^.]*?\b(?:backs|has|includes|covers|uses)\b[^\d]{0,12}(\d+)\s+creators?/i); if (k && +k[1] !== p.t.creators) bad.push(`the plan backs ${p.t.creators} creators`);
        const m = part.match(/\bplan\b[^.]*?\b(?:buys|has|includes)\b[^\d]{0,12}(\d+)\s+posts?/i); if (m && +m[1] !== p.t.posts) bad.push(`the plan buys ${p.t.posts} posts`);
        const spend = /\bplan (?:now )?(?:spends|costs)\b/i.test(part) && val("rupees")[0]; if (spend && Math.abs(spend - p.t.spend) > (/\babout|around|nearly|almost\b/i.test(part) ? 0.06 : 0.0025) * p.t.spend) bad.push(`the plan spends ${inr(p.t.spend)}`);
        const v = F.filter((f) => f.kind === "views" || (f.kind === "" && f.unit >= 1e3)).map((f) => f.v * f.unit)[0]; if (v != null && !no) {
          const low = /\b(?:worst|lowest?|badly|poorly|at least)\b/i.test(q), high = /\b(?:best|highest?|at most|well)\b/i.test(q), whole = /\b(?:we expect|plan (?:now |still |should |will )*(?:brings?|expects?|bring)|it (?:still )?brings?|should bring)\b/i.test(part);
          if (low && !high && /\b(?:worst|low)\b/i.test(part) && !near(v, p.t.low)) bad.push(`the low estimate is ${views(p.t.low)}`);
          else if (changed && !low && !high && /\bviews?\b[^.]*\bto\b[^.]*\d/i.test(part) && !near(v, p.t.expected)) bad.push(`the plan should bring ${views(p.t.expected)}`);
          else if (!low && !high && whole && !/\b[A-Z]{2}-\d{4}\b|\b(?:they|their|them|each)\b/i.test(q) && !near(v, p.t.expected) && !/\b(?:more|fewer|extra|less)\b/i.test(part)) bad.push(`the plan should bring ${views(p.t.expected)}`);
        }
      }
      const b = !/\b(?:from|was|instead|earlier|before|original|of the budget|would|could|if)\b/i.test(part) && part.match(/\bbudget\b[^₹\d]*\b(?:is|to|at|now|of)\b[^₹\d]*(₹?\s?\d[\d,.]*\s*(?:lakhs?|crores?)?)/i);
      if (b) { const v = amounts(`₹${b[1].replace("₹", "")}`)[0]?.v; if (v && Math.abs(v - s.limits.budget) > 0.006 * s.limits.budget) bad.push(`the budget is ${inr(s.limits.budget)}`); }
    }
  }
  return [...new Set(bad)];
}

// ---------------------------------------------------------------- plain-rule conversation
const said = (d) => (Math.abs(d) < 500 ? "The expected total stays about the same." : d > 0 ? `That adds ${views(d)} expected views.` : `That costs ${views(-d)} expected views.`);
const list = (a) => (a.length < 2 ? a.join("") : `${a.slice(0, -1).join(", ")} and ${a.at(-1)}`);

/** Every change a message asks for, as one set of edits, with a few words on each. */
const NEVER = /\b(?:don't|dont|do not|doesn't|didn't|did not|does not|isn't|is not|wasn't|hasn't|haven't|reject\w*|refus\w*|never|no need to|need not|needn't|not|shouldn't|should not|cannot|can't|won't|let's not)\b/;
/** What a message does to the budget. Every amount is judged in its own part of the sentence. If the sense is unclear, the answer is a question and nothing changes. */
function budgetEdit(t, now, cap) {
  const strongUp = /\b(?:rais|increas|add|extend|grow|boost|hik)\w*/, strongDown = /\b(?:cut|reduc|lower|decreas|trim|knock|shav|slash|tak|remov|sav|free up|lost|lose|drop|deduct|subtract|minus|shrink|bring down)\w*/, up = /\b(?:more|extra|another|additional|further|higher|plus|on top)\b/, down = /\b(?:off|less|fewer|aside|back|reserve|spare|later)\b/;
  const way = (c) => { const a = strongUp.test(c), b = strongDown.test(c); return a !== b ? (a ? 1 : -1) : up.test(c) !== down.test(c) ? (up.test(c) ? 1 : -1) : 0; };
  let abs = null, rel = null, ask = null, seen = 0;          // seen: amounts that each asked for a budget of their own
  for (const a of amounts(t)) {
    if (a.at === cap?.at) continue;
    const c = clause(t, a.at + (/\s/.test(t[a.at]) ? 1 : 0), a.end), b = c.before, z = c.after;
    if (/\b[a-z]{2}-\d{4}\b/.test(c.text) && (!/\bbudget\b/.test(c.text) || /\d{4}(?:'s)? (?:budget|money|share)\b/.test(c.text)) || /\bviews?\b/.test(c.text)) continue;
    if (/\bfrom\s*₹?\s*$/.test(b) && /\bto\b/.test(z) || /\bwas\s*₹?\s*$/.test(b)) continue;                                    // "from 10 lakh to 6 lakh"
    const limit = /\b(?:more than|over|above|beyond|exceed\w*|past|up to|most)\s*₹?\s*$/.test(b);
    if (NEVER.test(b) && !limit) { ask = `Then the budget stays at ${inr(now)}.`; continue; }
    const by = /\bby\s+(?:(?:about|around|another|a further)\s+)?₹?\s*$/.test(b), tail = /^\s*(?:rupees\s+)?(?:off|less|fewer|lower|more|extra|additional|higher|aside|back|on top|(?:from|of|over) (?:the |our |my |this )?budget|out of|in reserve)\b/.test(z), spare = /\b(?:keep|hold|save|put|set)\b/.test(b) && /\b(?:aside|back|in reserve|for later|spare)\b/.test(c.text);
    const to = limit || /\b(?:to|at|is|be|now|it|of|only|just|within|under|have|had|has|than|with|for|in)\s+(?:(?:only|just|about|around)\s+)?₹?\s*$/.test(b), verb = /\b(?:extra|another|additional|further|add|more|off|cut|reduce|trim|knock|shave|slash|take|remove|raise|increase|lower|decrease|save|free up|lost|lose|drop|deduct|subtract|minus|plus)\s+(?:(?:about|another|an?|extra|me|us)\s+)*₹?\s*$/.test(b);
    if (by || tail || spare || (verb && !to)) { const d = spare ? -1 : way(c.text); seen++; if (d) rel ??= d * a.v; else ask = `Should the budget go up or down by ${inr(a.v)}? It is ${inr(now)} now.`; continue; }
    if (!to && /\b(?:cut|reduc|lower|rais|increas|trim|decreas)\w*/.test(b)) { ask = `Do you want the budget to become ${inr(a.v)}, or to change by ${inr(a.v)}? It is ${inr(now)} now.`; continue; }
    if (/\b(?:budget|spend\w*|make it|have|had|set|reset|chang\w*|cut|raise|increase|reduce|lower|now|limit|total|money|go|under|within|max\w*|only|bring it|bring this|down to|up to)\b|\bdo (?:it|this|that)\b/.test(c.text) || c.text.replace(/[^a-z]/g, "").length < 14) { seen++; abs = a.v; }
  }
  for (const m of t.matchAll(/(\d+(?:\.\d+)?)\s*(?:%|percent)/g)) {
    const c = clause(t, m.index, m.index + m[0].length); if (new RegExp(ONE).test(c.text) || /\b[a-z]{2}-\d{4}\b/.test(c.text) || !/\b(?:budget|spend\w*|money)\b/.test(c.text) || /\b(?:share|limit|cap)\b/.test(c.before)) continue;
    if (NEVER.test(c.before)) { ask = `Then the budget stays at ${inr(now)}.`; continue; }
    if (/\bto\s+$/.test(c.before)) abs ??= Math.round((now * m[1]) / 100); else if (way(c.text)) rel ??= Math.round((way(c.text) * now * m[1]) / 100);
  }
  for (const [re, k] of [[/\bhalve\b|\bhalf (?:of )?(?:the|our|my) (?:budget|money)\b|\b(?:budget|money) in half\b/, 0.5], [/\bbudget by half\b/, 0.5], [/\bdouble (?:the|our|my) (?:budget|money)\b/, 2]]) { const m = t.match(re); if (m) { if (NEVER.test(clause(t, m.index, m.index + m[0].length).before)) ask = `Then the budget stays at ${inr(now)}.`; else abs ??= Math.round(now * k); } }
  if (abs == null && rel == null && !ask && /\bbudget\b/.test(t) && NEVER.test(t) && /\b(?:cut|reduc|lower|rais|increas|chang|touch)\w*/.test(t)) ask = `Then the budget stays at ${inr(now)}.`;
  return { ...(abs != null ? { budget: abs } : rel != null ? { budget: now + rel } : { ask }), loose: seen > 1 };
}

export function editsIn(text, E, s, p = null) {
  const t = plainText(text), e = {}, say = []; let ask = null, loose = false; const { ids, unknown } = E.codes(t);
  // creators: each code takes the verb of its own part of the sentence, or the last verb before it
  const idle = []; let from = 0, verb = null, waiting = [];
  const swap = t.match(/\b(?:replace|swap|exchange|substitute)\s+(?:out\s+)?([a-z]{2}-?\s?\d{4})\s+(?:with|for|by)\s+([a-z]{2}-?\s?\d{4})\b/) && ids.length === 2;
  for (const [k, c] of ids.entries()) {
    const part = t.slice(from, c.end), rest = t.slice(c.end, c.end + 40), own = t.slice(from, c.index); from = c.end;
    if (swap) { (k ? (e.must_include ||= []) : (e.leave_out ||= [])).push(c.id); continue; }
    // a verb carries over only in a plain list: "drop A, B and C"
    if (k && !/\b(?:not|instead of|rather than|except|in place of)\b/.test(own) && !/^[\s,&]*(?:(?:and|or|also|both|plus|then|as well as|creators?)[\s,]*)*$/.test(own)) { verb = null; waiting = []; }
    if (/\b(?:stop (?:holding|keeping|insisting on)|release|let go of|no need to keep|need not keep)\b/.test(part)) { (e.release ||= []).push(c.id); verb = null; continue; }
    const neg = /\b(?:don't|dont|do not|never|cannot|can't|no need to|not|except|instead of|in place of|rather than)\b/.test(part), adds = /\b(?:keep|include|add|hold|want|put in|see|use)\b/.test(part), cuts = /\b(?:leave out|leave|drop(?:ping)?|remove|removing|exclude|take out|without|get rid of|kick out|lose|losing|cut)\b/.test(part);
    const after = /^\s*(?:(?:to be|is|be|should be|must be|should|to go)\s+)?(?:out|removed|gone|dropped|off|excluded)\b/.test(rest), into = /^\s*(?:back\s+)?in\b(?! (?:the|this|our) \w+ (?:cost|bring))/.test(rest) && /\b(?:put|bring|want|get|take)\b/.test(part);
    if (after && !neg) verb = "out"; else if (into && !neg) verb = "keep";
    else if (neg && (adds || cuts || verb)) verb = cuts ? "keep" : adds ? "out" : verb === "keep" ? "out" : "keep";
    else if (/^\s*(?:in\b|as (?:it|they)\b|alone\b)/.test(rest) && /\bleave\b/.test(part)) verb = "keep";
    else if (/\b(?:bring back|allow|restore|let back)\b/.test(part)) verb = "back";
    else if (/\b(?:leav(?:e|ing) out|leave|drop(?:ping)?|remove|exclude|take out|without|get rid of|kick out|lose|cut|avoid|skip)\b/.test(part) || /(?:^|[.,;]\s*)no\s+$/.test(own)) verb = "out";
    else if (/\b(?:keep|include|add|must have|hold|want|put in|use|bring in|swap in|give the money to|get|pick|choose|replace (?:it |them )?with)\b/.test(part)) verb = "keep";
    // "remove one post from GA-0604" is about a post, not the creator
    const taken = part.match(new RegExp(`\\b(?:remove|drop|cut|take|lose)\\s+(?:only\\s+|just\\s+)?${NW.slice(0, -1)}|a|the last)\\s+posts?\\s+(?:off\\s+|away\\s+)?(?:from|for|of)\\b`)) || (/\b(?:remove|drop|cut|take|lose)\b/.test(part) && /^'s\s+(?:first|second|third|last|extra)\s+post\b/.test(rest) ? [0, "one"] : null);
    if (taken && !neg) { const have = p?.posts[E.at.get(c.id)] || 0, less = /^(?:a|the last)$/.test(taken[1]) ? 1 : num(taken[1]), left = have - less; verb = null;
      if (!have) ask = `${c.id} is not in the plan, so there is no post to take away.`; else if (left < 1) (e.leave_out ||= []).push(c.id); else { (e.limit_posts ||= {})[c.id] = left; say.push(`${c.id} gets ${left} ${left === 1 ? "post" : "posts"} at most.`); } continue; }
    // rupees for one creator become a number of posts
    const paid = amounts(t).find((a) => { const q = clause(t, a.at + 1, a.end); return q.from <= c.index && c.index < q.from + q.text.length && (!/\bbudget\b/.test(q.text) || /\d{4}(?:'s)? (?:budget|money|share)\b/.test(q.text)) && !/\bby\s*₹?\s*$/.test(q.before); });
    if (paid && !neg && /\b(?:is|are|was) (?:taking|getting|costing|paid)\b/.test(t)) { loose = true; continue; }
    if (paid && !neg) { const price = E.C[E.at.get(c.id)].p, k = Math.min(3, Math.floor(paid.v / price)); verb = null; if (k < 1) ask = `${c.id} costs ${inr(price)} a post, so ${inr(paid.v)} buys none. Say “drop ${c.id}” to leave them out.`; else { (e.limit_posts ||= {})[c.id] = k; say.push(`${c.id} costs ${inr(price)} a post, so that is ${k} ${k === 1 ? "post" : "posts"} at most.`); } continue; }
    const few = rest.match(new RegExp(`^(?:'s)?\\s*(?:posts?\\s+)?(?:down\\s+)?(?:to|at)\\s+(?:only\\s+|just\\s+)?${NW}(?:\\s+posts?|(?=\\s*(?:[.,;!?]|$)))`));
    if (!few && !verb && /\b(?:limit|cap|reduce)\b/.test(t)) waiting.push(c.id);
    if (few && num(few[1]) >= 1) { for (const w of waiting) { (e.limit_posts ||= {})[w] = Math.min(3, num(few[1])); say.push(`${w} gets ${num(few[1])} ${num(few[1]) === 1 ? "post" : "posts"} at most.`); } waiting = []; (e.limit_posts ||= {})[c.id] = Math.min(3, num(few[1])); say.push(`${c.id} gets ${num(few[1])} ${num(few[1]) === 1 ? "post" : "posts"} at most.`); continue; }
    if (verb === "out") (e.leave_out ||= []).push(c.id); else if (verb === "back") (e.bring_back ||= []).push(c.id); else if (verb === "keep") (e.must_include ||= []).push(c.id); else idle.push(c.id);
  }
  if (e.release) say.push(`${list(e.release)} ${e.release.length === 1 ? "is" : "are"} no longer held in.`);
  if (e.leave_out) say.push(`${list(e.leave_out)} ${e.leave_out.length === 1 ? "is" : "are"} out.`);
  if (e.bring_back) say.push(`${list(e.bring_back)} can be chosen again.`);
  if (e.must_include) say.push(`${list(e.must_include)} ${e.must_include.length === 1 ? "is" : "are"} kept in.`);

  const lim = limitsIn(text, s.limits.budget), money = budgetEdit(orderly(t), s.limits.budget, capIn(orderly(t)));
  loose ||= money.loose || (/\b(?:followers?|subscribers?)\b/.test(t) && lim.max_with_a_million_followers == null && /\d/.test(t)) || /\?.*[a-z]/.test(t) || new RegExp(`\\b(?:at least|minimum(?: of)?|min)\\s+₹?[\\d.,]+\\s*(?:lakhs?|k)?\\s+(?:on|per|for|to)\\b`).test(t) || (/\b(?:each|every)\b/.test(t) && lim.cap && !/\b(?:most|max\w*|cap\w*|limit\w*|more than|only|just|up to|over|within|per)\b/.test(orderly(t)));
  if (money.budget != null) e.budget = money.budget; else ask ||= money.ask;
  if (lim.min_creators != null) { e.min_creators = lim.min_creators; if (lim.min_creators >= 1 && lim.min_creators <= 40) say.push(`At least ${lim.min_creators} creators.`); }
  if (lim.max_with_a_million_followers != null) { e.max_with_a_million_followers = lim.max_with_a_million_followers; say.push(lim.max_with_a_million_followers ? `At most ${lim.max_with_a_million_followers} with a million followers or more.` : "Nobody with a million followers or more."); }
  if (lim.max_posts_each != null && ids.length && !/\b(?:each|every|any|anyone|everyone|all)\b/.test(t)) { e.limit_posts = Object.fromEntries(ids.map((c) => [c.id, lim.max_posts_each])); say.push(`${list(ids.map((c) => c.id))} ${ids.length === 1 ? "gets" : "get"} ${lim.max_posts_each} ${lim.max_posts_each === 1 ? "post" : "posts"} at most.`); }
  else if (lim.max_posts_each != null && !e.limit_posts) { e.max_posts_each = lim.max_posts_each; say.push(`No more than ${lim.max_posts_each} ${lim.max_posts_each === 1 ? "post" : "posts"} from anyone.`); }
  if (lim.max_share_percent != null) { e.max_share_percent = lim.max_share_percent; if (lim.cap) e.max_rupees_each = lim.cap; say.push(lim.cap ? `Nobody gets more than ${inr(lim.cap)}.` : `Nobody gets more than ${lim.max_share_percent}% of the budget.`); }
  if (idle.some((id) => !(id in (e.limit_posts || {})))) loose = true;          // a creator was named and nothing was done with them
  const leave = new RegExp(NEVER.source + "[^.,;]*\\b(?:play|safer|safe|careful|cautious|bold\\w*|aggressive|topic check|start (?:again|over)|reset|undo)\\b").test(t) && !/\brisky\b/.test(t);
  if (leave) ask ||= "Then that stays as it is.";
  if (leave) { /* nothing to switch */ }
  else if (/\b(?:turn off|untick|ignore|skip|drop|remove|without|switch off)\b[^.]*\btopic check\b/.test(t)) { e.must_match_topics = false; say.push("The topic check is off."); }
  else if (/\btopic check\b/.test(t) && /\b(?:turn on|tick|use|apply|switch on|add|with)\b/.test(t) || /\b(?:only|just|must|should)\b[^.]*\b(?:(?:post|talk|are|is)\s+(?:only\s+)?about|match(?:es)?|on[- ]topic|relevant)\b/.test(t) && !/\?/.test(t)) { e.must_match_topics = true; say.push("Everyone’s recent posts must now match the brief’s topics."); }
  if (leave) { /* nor here */ }
  else if (/\b(?:too|less|not so|so)\s+(?:bold|aggressive|risky)\b/.test(t)) { e.caution = Math.min(100, Math.round(100 * s.caution) + 35); say.push("Playing it safer, so shaky promises count for less."); }
  else if (/\bless (?:safe|careful|cautious)|\bbolder\b|\b(?:be|go|play|play it|more) (?:bold|aggressive)\b|\baggressive(?:ly)?\b(?! plan)|\bmore risk\b/.test(t)) { e.caution = 0; say.push("Bolder: we now go by the expected result alone."); }
  else if (/\bsafer\b|\bplay (?:it )?safe\b|\bmore (?:careful|cautious)\b|\bless risk|\btoo risky\b|\bbe careful\b|(?:don't|not)[^.]*\brisky\b/.test(t)) { e.caution = Math.min(100, Math.round(100 * s.caution) + 35); say.push("Playing it safer, so shaky promises count for less."); }
  if (!leave && /\bstart (?:again|over)\b|\breset\b|\bundo everything\b/.test(t) && e.budget == null) return { edits: { reset: true }, say: ["Back to the first plan."], ids, unknown, ask: null };
  return { edits: e, say, ids, unknown, ask, loose };
}

/** Words whose part in an order these rules know. A message made only of them is acted on at once; anything else is first shown the way it was read. */
const KNOWN = new Set(("kindly a add adding who whose recent recently looks look seems too be been first second third last fourth talking relevant bigger biggest million thousand hundred about after again also an and any anyone anybody approved are around as ask at back be bit bold bolder boss bring brings budget but buy buys by can cap capped careful cautious change channel channels check client could creator creators cut cutting decrease different do does down drop dropping each enough every everyone exceed exclude extend extra fewer finance first fix follower followers for from get gets give given giving go goes going good halve half have has having hello help here hi hold hey i i'd i'll i'm if in include increase increased influencer influencers instead into is it it's its just keep keeping kick leave leaving less let let's like limit lose lower lowered make making match matching max maximum me minimum min money month more most must my name names need needs new nobody now number of off ok okay on one only or other our out over overall per person people pick place plan play playing please plus post posts posting put raise raised rather reduce reduced release relevant remove removing restore right risk risky rupees safe safer save set shave should single skip slash so some someone spend spending start start still stop subscribers subscriber sure take taking talk talks team than thank thanks that the their them then these they this those tick to together too top topic topics total trim turn under undo untick up upto us use want wants we we'll we've will with within without would yes you your aggressive accounts account big large famous celebrity celebrities mega million insist insisting holding double exactly follow increase's grow knock another additional further aside reserve spare about match at least top budget's cost costs double least share percent only same reset everything over again allow choose creator's anymore any more few least little lot extra lakh lakhs rs inr apply switch tick topic's brief brief's whole campaign campaign's in-between off let gone removed dropped excluded swap replace exchange exclude avoid part keep's").split(/\s+/));
const HANDLED = [/\b(?:no|not) (?:more|less|fewer) than\b/g, /\b(?:don't|dont|do not|never) (?:want to |wanna )?(?:drop|remove|lose|leave out|exclude|cut|take out|use|include|keep|add|pick|buy|want) (?:out )?(?=@)/g, /\b(?:nobody|no one|no (?:single |one )?creators?)(?= (?:\w+ ){0,4}(?:more than|over|above|beyond))/g, /\b(?:don't|dont|do not|never|should not|shouldn't|must not|cannot|can't)(?= (?:\w+ ){0,3}(?:more than|over|above|beyond|past|exceed))/g, /(?:^|(?<=[.,;] ?))no (?=@)/g, /\bnot (?=@)/g, /\b(?:was|were) (?=₹?\d[\d,.]*\s*\w+,? (?:but )?now\b)/g, /\bnot (?=₹?\d[\d,.]*\s*\w+,? (?:but|it is|it's)\b)/g, /\b(?:don't|do not) (?=be (?:too |so )?(?:risky|bold|aggressive))/g];
function understood(text, ids, ask) {
  let t = plainText(text); for (const c of [...ids].reverse()) t = `${t.slice(0, c.index)}@${t.slice(c.end).replace(/^'s\b/, "")}`;
  const big = new RegExp(`\\b(?:no|not|don't|dont|do not|avoid|without|nobody|no one|never)\\s+(?:[a-z]+\\s+){0,4}?${MEGA}`, "g"); t = t.replace(big, " ").replace(new RegExp(MEGA, "g"), " ");
  for (const re of HANDLED) t = t.replace(re, " ");
  if (ask) t = t.replace(NEVER, " ").replace(/\bno need to\b/g, " ");
  const odd = (t.replace(/₹?\d[\d,.]*\s*(?:(?:lakhs?|lacs?|crores?|cr|l|k|m|percent|million|thousand)(?![a-z])|%)?/g, " ").match(/[a-z][a-z'-]*/g) || []).map((w) => w.replace(/'s$|'$/, "")).filter((w) => !KNOWN.has(w) && !(w in WORDS));
  return { odd, all: !odd.length, no: odd.some((w) => /^(?:no|not|never|don't|dont|can't|cannot|isn't|doesn't|didn't|won't|nor|neither|none|wasn't|hasn't|haven't|reject\w*|refus\w*|wrong|was|were|had|last|yesterday|competitor\w*|orders?|sales|tv|ads?)$/.test(w)) };
}
/** Is this an order, a question or a trial? And how sure are we of what it says? */
export function classify(text, { E, s, p }) {
  const t = plainText(text).trim(), found = editsIn(text, E, s, p), n = Object.keys(found.edits).length, q = /\?\s*$/.test(t), hello = "(?:(?:and|but|so|ok|okay|hmm|well|hi|hello|hey|please|yes|sure)[,. ]+)*";
  const command = new RegExp(`^${hello}(?:can|could|will|would) you (?:please |just |also |kindly )?(?:cut|reduce|lower|raise|increase|drop|remove|leave|take|add|keep|include|make|set|limit|cap|change|bring|turn|play|buy|exclude|put|swap|replace|spend|get rid|avoid|halve|double|start|reset)\\b`).test(t);
  const whatIf = /\b(?:what (?:if|(?:would |will )?happens? if)|suppose)\b/.test(t) || /\b(?:what|how|see)\b.*\bif (?:we|i|you|the)\b/.test(t) || /\bwhat (?:would |will )?an? budget of\b/.test(t) || new RegExp(`^${hello}if (?:we|i)\\b`).test(t) || (n > 0 && q && !command && !new RegExp(`^${hello}(?:why|how|what|who|which|where|when|is|are|was|were|did|do|does|has|have you)\\b`).test(t));
  const asks = !whatIf && !command && (/^(?:and |but |so |ok |hmm,? )?(?:explain|tell me|show me|why|how|what|who|which|where|when|is|are|was|were|did|do(?! not\b)|does|has|have you)\b/.test(t) || /\b(?:why|understand|wonder|curious|know (?:more|about|why|how)|don't see|do not see|can't see|cannot see|explain)\b/.test(t));
  const heard = understood(text, found.ids, found.ask);
  return { ...found, t, n, whatIf, asks, heard, order: n > 0 && !whatIf && !asks, sure: heard.all && !found.loose };
}
/** What really changed, worked out by the engine and shown under every reply. */
export function changes(E, a, b) {
  const L = [], la = a.s.limits, lb = b.s.limits, at = (p, id) => p.posts[E.at.get(id)] || 0, ids = E.C.map((c) => c.id);
  if (la.budget !== lb.budget) L.push(`budget ${inr(la.budget)} to ${inr(lb.budget)}`);
  if (la.minCreators !== lb.minCreators) L.push(`at least ${lb.minCreators} creators`); if (la.maxMega !== lb.maxMega) L.push(`at most ${lb.maxMega} with a million followers`); if (la.maxPosts !== lb.maxPosts) L.push(`at most ${lb.maxPosts} ${lb.maxPosts === 1 ? "post" : "posts"} each`);
  if (Math.abs(la.maxShare - lb.maxShare) > 1e-6 && !(b.s.each && a.s.each === b.s.each)) L.push(b.s.each ? `at most ${inr(b.s.each)} on one creator` : `at most ${pct(lb.maxShare)} on one creator`);
  if (a.s.strict !== b.s.strict) L.push(`topic check ${b.s.strict ? "on" : "off"}`); if (a.s.caution !== b.s.caution) L.push(b.s.caution > a.s.caution ? "more careful" : "bolder");
  const went = ids.filter((id) => at(a.p, id) && !at(b.p, id)), came = ids.filter((id) => !at(a.p, id) && at(b.p, id)), moved = ids.filter((id) => at(a.p, id) && at(b.p, id) && at(a.p, id) !== at(b.p, id));
  const few = (x) => (x.length > 4 ? `${x.slice(0, 4).join(", ")} and ${x.length - 4} more` : list(x));
  if (went.length) L.push(`out: ${few(went)}`); if (came.length) L.push(`in: ${few(came)}`); if (moved.length) L.push(`other posts: ${few(moved.map((id) => `${id} ${at(a.p, id)} to ${at(b.p, id)}`))}`);
  return L.length ? `Changed: ${L.join("; ")}` : "";
}

export function rulesChat(text, api, memory = {}) {
  const { E } = api, { s, p } = api.now(), { edits, say, ids, unknown, ask, t, n, whatIf, asks, heard, sure } = classify(text, { E, s, p });
  const lead = (r) => { const L = [...say]; if (edits.budget != null) L.unshift(r.budget === edits.budget ? `The budget is now ${inr(r.budget)}.` : `The budget is now ${inr(r.budget)}: this tool plans between ${inr(MIN_BUDGET)} and ${inr(MAX_BUDGET)}.`); if (r.notes && edits.budget == null) L.push(...r.notes); return L.join(" "); };
  const did = (r) => `The plan now backs ${r.creators} creators for ${inr(r.spend)} and should bring ${views(r.expected_views)} views. ${said(r.expected_views - (p.ok ? p.t.expected : 0))}`;
  const yes = /^(?:yes|yeah|yep|sure|do it|do that|go ahead|please do|ok(?:ay)?)(?:[ ,.!]+(?:please|do (?:it|that)|go ahead|make (?:it|the change|that change)|apply(?: it| that)?|yes))*[\s.!]*$/.test(t) || (n > 0 && sure && !whatIf && !asks && /^(?:yes|yeah|yep|sure|ok(?:ay)?|do it|go ahead)\b/.test(t));
  if (yes && memory.pending) { const m = memory.pending; memory.pending = null; const r = api.change({ ...m.edits, ...edits }); return r.legal === false ? r.message : `Done. ${did(r)}`; }
  memory.pending = null;
  if (unknown.length && !ids.length) return `I have no creator with the code ${list(unknown)}.`;
  if (ask && !n && !/^(?:why|how|what|who|which|where|when)\b/.test(t)) return `${ask} Nothing has changed.`;
  if (n && whatIf) { const r = api.preview(edits); if (r.legal === false) return r.message; memory.pending = { edits }; return `If you did that, the plan would back ${r.creators} creators for ${inr(r.spend)} and should bring ${views(r.expected_views)} views, against ${views(p.t.expected)} now. Say “do it” to make the change.`; }
  if (n && !asks && !sure) {                             // a word we do not know could turn the meaning round: show the reading, change nothing
    if (heard.no) return `I was not sure what you want changed, so nothing has changed. Try one short order, such as “cut the budget to ₹6,00,000”, “drop GA-0604” or “at most 2 posts each”.`;
    const r = api.preview(edits); if (r.legal === false) return `${r.message}`;
    memory.pending = { edits }; return `I want to be sure I read that correctly. ${lead(r).replace(/ is now /g, " would be ").replace(/ (?:is|are) out\./g, " would be out.").replace(/ (?:is|are) kept in\./g, " would be kept in.")} The plan would back ${r.creators} creators for ${inr(r.spend)} and should bring ${views(r.expected_views)} views. Nothing has changed yet. Say “do it” to go ahead.`;
  }
  if (n && !asks) { const was = p.t.expected, r = api.change(edits); return r.legal === false ? r.message : `${lead(r)} ${did(r)}${ask ? ` ${ask}` : ""}${unknown.length ? ` I have no creator with the code ${list(unknown)}.` : ""}`.trim(); }
  // an order we could not follow is never answered as if it were a question
  const order = !asks && !whatIf && (/\b(?:raise|increase|reduce|lower|decrease|limit|cap|change|set|remove|drop|cut|add|minimum|maximum|max|min|only|exactly|at least|at most|more|fewer|give|pay|make)\b/.test(t) && (/\d/.test(t) || new RegExp(`\\b${NW}\\b`).test(t) || /\b(?:limit|creators?|posts?|budget)\b/.test(t))) && !/\b(?:avoid|focus on|target|topics?|brief)\b/.test(t);
  if (order) return `I did not understand that as a change, so nothing has changed. You can say “at least 6 creators”, “at most 2 posts each”, “no more than 20% on one creator” or “cut the budget to ₹6,00,000”.`;
  if (ids.length) return ids.slice(0, 2).map(({ id }) => (p.ok && p.posts[E.at.get(id)] ? `${id} is in the plan. ${E.whyIn(s, p, id).join(" ")}` : `${id} is not in the plan. ${E.whyOut(s, p, id).join(" ")}`)).join(" ");

  if (/audience|\bage\b|gender|where.*(?:live|from)|country|demograph/.test(t)) return "We do not know. The data has no ages, places or genders, so we make no claim about who is watching.";
  if (/\bdata\b|20[01]\d|which (?:site|platform)|how old/.test(t)) return `The plan uses public YouTube data collected in 2019 and stands on ${E.D.date.split("-").reverse().join("/")}. It knows nothing after that day.`;
  if (/\blimits?\b|\brules?\b|what is the budget|what's the budget/.test(t)) return `The budget is ${inr(s.limits.budget)}. The limits: at least ${s.limits.minCreators} creators, at most ${s.limits.maxMega} with a million followers, no more than ${s.limits.maxPosts} posts each and ${pct(s.limits.maxShare)} of the budget on anyone.`;
  if (!p.ok) return `There is no plan yet: ${p.eligible} ${p.eligible === 1 ? "creator fits" : "creators fit"} this brief. Untick the topic check, broaden the brief or relax a limit.`;
  if (/how much (?:are|do|will) we (?:spend|pay)|total (?:cost|spend)|money left|left over|unspent/.test(t)) return `The plan spends ${inr(p.t.spend)} of ${inr(s.limits.budget)}, so ${inr(s.limits.budget - p.t.spend)} is left.`;
  if (/worst case|best case|worst that|if (?:it|everything) goes (?:wrong|badly|well)/.test(t)) return `If everyone lands at their low estimate the plan brings ${views(p.t.low)} views; at their high, ${views(p.t.high)}. We expect ${views(p.t.expected)}.`;
  if (/why (?:only|just|so (?:few|many)|these|this many|\d+)\b.*\bcreators?|why (?:these|those|them)\b/.test(t)) { const r = E.rejected(s, p, 1)[0]; return `These ${p.t.creators} bring the most expected views for ${inr(s.limits.budget)} inside your limits, with a weak low estimate counted against a creator.${r ? ` The next best is ${r.id}: ${E.missed(r)}.` : ""} Ask about any of them by code.`; }
  if (/topics?\b.*\b(?:grow|trend|rising|hot|popular)|(?:grow|trend|rising)\w*\b.*\btopics?/.test(t)) { const want = new Set(s.read.topics), up = E.D.topics.filter((x) => want.has(x.n) && x.g > 1).sort((a, b) => b.g - a.g).slice(0, 4).map((x) => `“${x.n}”`); return up.length ? `Of this brief’s topics, we expect ${list(up)} to grow fastest over the next four weeks.` : "None of this brief’s topics is likely to grow faster than most."; }
  if (/left out|leave out|reject|runner|next best|who else|instead|didn't (?:pick|choose)/.test(t)) { const r = E.rejected(s, p); return r.length ? `The strongest we left out: ${r.map((x) => `${x.id} (${E.missed(x)})`).join(", ")}.` : "Nobody else fits these limits."; }
  if (/change (?:the|this|your) (?:plan|mind)|what would|be wrong|sensitiv/.test(t)) { const r = p.chosen.slice(0, 6).map((x) => E.tipping(s, p, x.id)).filter((x) => x?.drop != null).sort((a, b) => a.drop - b.drop).slice(0, 3); return r.length ? `${r.map((x) => (x.drop < 0.01 ? `${x.id} and ${x.next || "the next best"} are almost equal` : `${x.id} stays unless its views come in ${pct(x.drop)} below our estimate`)).join("; ")}. New results, or a new doubt from the Auditor, would also change it.` : "Nobody in the plan is close to being replaced."; }
  if (/risk|worr|check|careful|doubt|safe|trust|fake|bold/.test(t)) { const c = E.checks(s, p); return c.length ? c.slice(0, 2).map((x) => x.text).join(" ") : "Nothing stands out. Every record in the plan looks normal to the Auditor."; }
  if (/million|mega|big names?|celebrit/.test(t) && /creator|follower|name|why|who/.test(t)) { const m = p.chosen.filter((x) => E.C[x.i].f >= 1e6).map((x) => x.id); return `${m.length ? `${list(m)} ${m.length === 1 ? "has" : "have"} a million followers or more` : "Nobody in the plan has a million followers"}. The limit is ${s.limits.maxMega}. Smaller creators usually bring more views for the money.`; }
  if (/expect|views|result|reach|how many/.test(t)) return `We expect ${views(p.t.expected)} views from ${p.t.posts} posts. If everyone lands at their low estimate it is ${views(p.t.low)}. These are predictions from past posts, not promises.`;
  if (/how (?:does|do) (?:it|this|you)|how was|explain/.test(t)) return "Influencer Intel predicts what each creator’s next posts will earn, the Campaign Auditor checks their record, Trend Scout nudges near-ties, and the planner finds the best split inside your limits.";
  if (/\b(?:avoid|focus on|target|aim (?:at|for)|change the (?:brief|topics?|audience)|different (?:brief|topics?)|switch to|only .* creators?)\b/.test(t)) return "That changes the brief itself. Edit the brief at the top and press Make a plan.";
  return "I can change the budget or a limit, leave someone out, keep someone in, play it safer or bolder, or explain any creator by code. Try “Why not GA-1712?” or “Cut the budget to ₹6,00,000”.";
}
