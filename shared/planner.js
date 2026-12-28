// The planner, solved exactly in the browser.
//
// Every price in the rate card is a whole number of thousands, so the budget can be counted
// in steps of ₹1,000 and the best plan found with dynamic programming: for each creator we
// ask "zero, one, two or three posts?" while tracking money left, creators backed so far and
// how many of them have a million followers. No shortcut, no rounding. tools/check_planner.mjs
// compares it with the Python solver.

export const BANDS = [
  { min: 0, max: 1e4, price: 5000, label: "Under 10,000" },
  { min: 1e4, max: 5e4, price: 12000, label: "10,000 to 49,999" },
  { min: 5e4, max: 25e4, price: 40000, label: "50,000 to 249,999" },
  { min: 25e4, max: 1e6, price: 120000, label: "250,000 to 999,999" },
  { min: 1e6, max: Infinity, price: 300000, label: "1,000,000 or more" },
];

export const LIMITS = { budget: 1000000, minCreators: 4, maxMega: 2, maxPosts: 3, maxShare: 0.35 };

const STEP = 1000;

/** Worth of n posts: the expected result pulled towards the low estimate, then nudged by trend. */
export function worth(c, n, opt) {
  const e = c.expected[n - 1], l = c.low[n - 1];
  const w = (1 - opt.caution) * e + opt.caution * l;
  return w * (1 + (opt.trendSay || 0) * Math.tanh((c.trend || 0) / 0.05));
}

/**
 * creators: [{price, followers, expected[3], low[3], trend, cap}] where cap (0 to 3) limits posts.
 * Returns {posts: number[], value, feasible}.
 */
export function solve(creators, limits = LIMITS, opt = { caution: 0.25, trendSay: 0.1 }) {
  const L = { ...LIMITS, ...limits };
  const B = Math.floor(L.budget / STEP);
  const K = Math.min(L.minCreators, 40);            // creators counted up to the minimum
  const M = L.maxMega;
  const items = [];
  creators.forEach((c, i) => {
    const o = [];
    const cap = Math.min(c.cap ?? 3, L.maxPosts, 3);
    for (let n = 1; n <= cap; n++) {
      const cost = n * c.price;
      if (cost <= L.maxShare * L.budget + 1e-6 && cost <= L.budget) {
        const v = worth(c, n, opt);
        if (v > 0) o.push({ n, w: Math.round(cost / STEP), v });
      }
    }
    if (o.length) items.push({ i, o, mega: c.followers >= 1e6 ? 1 : 0 });
  });
  const posts = new Array(creators.length).fill(0);
  if (!items.length) return { posts, value: 0, feasible: false };

  const W = B + 1, S = (M + 1) * (K + 1) * W;
  const at = (m, k) => (m * (K + 1) + k) * W;
  let cur = new Float64Array(S).fill(-1), next = new Float64Array(S);
  cur[at(0, 0)] = 0;                                 // money spent so far, not money left
  const pick = items.map(() => new Uint8Array(S));   // posts chosen, plus 4 if k was already at K
  for (let q = 0; q < items.length; q++) {
    const { o, mega } = items[q], P = pick[q];
    next.set(cur);
    for (let m = 0; m + mega <= M; m++) for (let k = 0; k <= K; k++) {
      const from = at(m, k), k2 = Math.min(k + 1, K), to = at(m + mega, k2), full = k === K ? 4 : 0;
      for (const { n, w, v } of o) for (let b = 0; b + w <= B; b++) {
        const a = cur[from + b];
        if (a < 0) continue;
        const t = to + b + w, x = a + v;
        if (x > next[t]) { next[t] = x; P[t] = n + full; }
      }
    }
    [cur, next] = [next, cur];
  }
  let best = -1, state = -1;
  for (let m = 0; m <= M; m++) for (let b = 0; b <= B; b++) {
    const s = at(m, K) + b;
    if (cur[s] > best) { best = cur[s]; state = s; }
  }
  if (state < 0) return { posts, value: 0, feasible: false };
  for (let q = items.length - 1; q >= 0; q--) {
    const c = pick[q][state];
    if (!c) continue;
    const n = c & 3, wasFull = c & 4, { i, o, mega } = items[q];
    posts[i] = n;
    const w = o.find((x) => x.n === n).w;
    const m = Math.floor(state / ((K + 1) * W)), k = Math.floor((state % ((K + 1) * W)) / W), b = state % W;
    state = at(m - mega, wasFull ? K : k - 1) + b - w;
  }
  return { posts, value: best, feasible: true };
}

/** The brief's first baseline: down the follower ranking, one post at a time. */
export function mostFollowed(creators, limits = LIMITS) {
  const L = { ...LIMITS, ...limits };
  const posts = new Array(creators.length).fill(0);
  let left = L.budget, mega = 0;
  const order = creators.map((_, i) => i).sort((a, b) => creators[b].followers - creators[a].followers || a - b);
  for (let r = 0; r < L.maxPosts; r++) for (const i of order) {
    const c = creators[i];
    if (posts[i] >= L.maxPosts || c.price > left || (posts[i] + 1) * c.price > L.maxShare * L.budget) continue;
    if (!posts[i] && c.followers >= 1e6) { if (mega >= L.maxMega) continue; mega++; }
    posts[i]++;
    left -= c.price;
  }
  return posts;
}

/** Every limit a plan breaks, in words. Empty means legal. */
export function broken(posts, creators, limits = LIMITS) {
  const L = { ...LIMITS, ...limits }, out = [];
  const spend = posts.map((n, i) => n * creators[i].price);
  if (spend.reduce((a, b) => a + b, 0) > L.budget) out.push("over budget");
  if (posts.filter(Boolean).length < L.minCreators) out.push("too few creators");
  if (posts.filter((n, i) => n && creators[i].followers >= 1e6).length > L.maxMega) out.push("too many creators with a million followers");
  if (posts.some((n) => n > L.maxPosts)) out.push("too many posts from one creator");
  if (spend.some((s) => s > L.maxShare * L.budget + 1e-6)) out.push("too much on one creator");
  return out;
}

export function totals(posts, creators) {
  const t = { spend: 0, expected: 0, low: 0, high: 0, creators: 0, posts: 0 };
  posts.forEach((n, i) => {
    if (!n) return;
    const c = creators[i];
    t.spend += n * c.price; t.expected += c.expected[n - 1]; t.low += c.low[n - 1]; t.high += c.high[n - 1];
    t.creators++; t.posts += n;
  });
  return t;
}
