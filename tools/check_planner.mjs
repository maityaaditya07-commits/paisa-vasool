// Compares the browser planner with brute force on small cases and with Python on real ones.
//   node tools/check_planner.mjs [cases.json]
import fs from "node:fs";
import { BANDS, broken, mostFollowed, solve, worth } from "../shared/planner.js";

let seed = 7;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const make = (n) => Array.from({ length: n }, () => {
  const followers = Math.exp(Math.log(5e3) + rnd() * Math.log(1e3));
  const price = BANDS.find((b) => followers < b.max).price;
  const e = followers * Math.exp(rnd() * 3 - 2);
  return { followers, price, expected: [e, 1.9 * e, 2.7 * e], low: [e * rnd() * 0.6, e * rnd(), e * rnd() * 1.4], high: [2 * e, 4 * e, 6 * e], trend: rnd() * 0.2 - 0.1 };
});
const opt = { caution: 0.25, trendSay: 0.05 };
const val = (p, C) => p.reduce((s, n, i) => s + (n ? worth(C[i], n, opt) : 0), 0);

let ok = 0;
for (let t = 0; t < 60; t++) {
  const C = make(6), L = { budget: [200000, 400000, 700000][t % 3], minCreators: 3 };
  let best = 0;
  for (let m = 0; m < 4 ** 6; m++) {
    const p = Array.from({ length: 6 }, (_, i) => (m >> (2 * i)) & 3);
    if (!broken(p, C, L).length) best = Math.max(best, val(p, C));
  }
  const r = solve(C, L, opt);
  const good = r.feasible ? !broken(r.posts, C, L).length && Math.abs(val(r.posts, C) - best) < 1e-6 * best : best === 0;
  if (!good) { console.log("MISMATCH", t, r, best); process.exit(1); }
  ok++;
}
console.log(`${ok} small cases match brute force`);
const C = make(350), t0 = performance.now(), r = solve(C, {}, opt);
console.log(`350 creators solved in ${(performance.now() - t0).toFixed(0)} ms, legal: ${!broken(r.posts, C).length}, baseline legal: ${!broken(mostFollowed(C), C).length}`);

if (process.argv[2]) {
  const cases = JSON.parse(fs.readFileSync(process.argv[2]));
  let worst = 0;
  for (const c of cases) {
    const s = solve(c.creators, c.limits, c.opt), gap = (c.python_value - s.value) / c.python_value;
    worst = Math.max(worst, Math.abs(gap));
    if (broken(s.posts, c.creators, c.limits).length || gap > 1e-6) { console.log("MISMATCH with Python", c.name, gap); process.exit(1); }
  }
  console.log(`${cases.length} real plans match Python (largest difference ${(100 * worst).toExponential(1)}%)`);
}
