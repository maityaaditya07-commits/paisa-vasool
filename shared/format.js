// Numbers the way an Indian brand team writes them.
export const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
export const lakh = (n) => (n >= 1e7 ? `₹${+(n / 1e7).toFixed(2)} crore` : n >= 1e5 ? `₹${+(n / 1e5).toFixed(2)} lakh` : inr(n));
/** Views, short: 9,870 / 48.2k / 1.31 million */
export const views = (n) =>
  n >= 1e6 ? `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2)} million` : n >= 1e4 ? `${(n / 1e3).toFixed(n >= 1e5 ? 0 : 1)}k` : Math.round(n).toLocaleString("en-IN");
export const times = (x) => `${x.toFixed(x >= 10 ? 0 : 1)} times`;
export const pct = (x, d = 0) => `${(100 * x).toFixed(d)}%`;
