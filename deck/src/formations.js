// Where the 1,000 coins go. Pure maths, shared by the live deck and the offline renderer.
//
// The world is a ledger page lying flat: x to the right, y up the page, z towards the viewer.
// At the default camera the page is 32 units wide and 18 tall. A coin has radius R and
// thickness T. Every formation places exactly N coins; none is ever added or removed.

export const N = 1000, R = 0.3, T = 0.085;

/** Colour roles. Each slide says what they mean. */
export const BRASS = 0, DULL = 1, HOT = 2, INK = 3, PALE = 4;

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function blank() {
  return { p: new Float32Array(N * 3), r: new Float32Array(N * 3), s: new Float32Array(N).fill(1), c: new Uint8Array(N) };
}
const put = (f, i, x, y, z, rx = 0, ry = 0, rz = 0) => {
  f.p[3 * i] = x; f.p[3 * i + 1] = y; f.p[3 * i + 2] = z;
  f.r[3 * i] = rx; f.r[3 * i + 1] = ry; f.r[3 * i + 2] = rz;
};

/** Points given as [x, y] pairs in a unit box, scaled into the world. */
export function fromPoints(pts, { x = 0, y = 0, h = 14, scale = 1, seed = 1, jitter = 0.12 } = {}) {
  const f = blank(), q = rng(seed);
  for (let i = 0; i < N; i++) {
    const [u, v] = pts[i];
    put(f, i, x + u * h, y + v * h, T / 2 + (i % 3) * 0.012, (q() - 0.5) * jitter, (q() - 0.5) * jitter, q() * 6.283);
    f.s[i] = scale;
  }
  return f;
}

/** Coins lying where they fell, in a wide loose field. */
export function scatter({ x = 0, y = 0, w = 34, h = 20, seed = 3, scale = 1, gap = null } = {}) {
  const f = blank(), q = rng(seed);
  // best-candidate sampling keeps an even, natural spread
  const pts = [];
  const cell = 1.2, grid = new Map(), key = (a, b) => `${Math.floor(a / cell)},${Math.floor(b / cell)}`;
  const near = (a, b) => {
    let d = 9;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const p of grid.get(key(a + i * cell, b + j * cell)) || [])
      d = Math.min(d, (p[0] - a) ** 2 + (p[1] - b) ** 2);
    return d;
  };
  for (let i = 0; i < N; i++) {
    let best = null, bd = -1;
    for (let k = 0; k < 7; k++) {
      const a = (q() - 0.5) * w, b = (q() - 0.5) * h;
      if (gap && Math.abs(a + x - gap.x) < gap.w / 2 && Math.abs(b + y - gap.y) < gap.h / 2) continue;
      const d = near(a, b);
      if (d > bd) { bd = d; best = [a, b]; }
    }
    if (!best) { i--; continue; }
    pts.push(best);
    const k = key(...best);
    grid.set(k, [...(grid.get(k) || []), best]);
    put(f, i, x + best[0], y + best[1], T / 2 + q() * 0.2, (q() - 0.5) * 0.35, (q() - 0.5) * 0.35, q() * 6.283);
    f.s[i] = scale;
  }
  return f;
}

/** Hexagonal cluster offsets, nearest first. */
function hex(n, d) {
  const out = [];
  for (let a = -8; a <= 8; a++) for (let b = -8; b <= 8; b++) out.push([d * (a + b / 2), d * b * 0.866]);
  out.sort((p, q) => p[0] ** 2 + p[1] ** 2 - q[0] ** 2 - q[1] ** 2 || p[1] - q[1] || p[0] - q[0]);
  return out.slice(0, n);
}

/**
 * Money in piles. piles: [{x, y, posts, coins, c}] where coins is coins per post.
 * Every post is its own tower or towers, so three posts at ₹12,000 are three towers of 12.
 * Coins left over (money not spent) go to `rest`.
 */
export function piles(list, { rest = { x: 0, y: -7 }, tall = 20, scale = 1, seed = 5 } = {}) {
  const f = blank(), q = rng(seed);
  f.own = new Array(N).fill("rest");                 // which pile each place belongs to, for the live planner
  let i = 0;
  const d = 2 * R * scale * 1.05;
  for (const P of list) {
    const per = Math.ceil(P.coins / tall), towers = per * P.posts;
    const at = hex(towers, d);
    for (let k = 0; k < towers; k++) {
      const inPost = Math.floor(k / per), j = k - inPost * per;
      const h = Math.min(tall, P.coins - j * tall);
      for (let z = 0; z < h; z++) {
        put(f, i, P.x + at[k][0] + (q() - 0.5) * 0.03, P.y + at[k][1] + (q() - 0.5) * 0.03, (z + 0.5) * T * scale, 0, 0, q() * 6.283);
        f.c[i] = P.c || BRASS; f.s[i] = scale; f.own[i] = P.id; i++;
      }
    }
  }
  const left = N - i;
  if (left > 40) {                                   // money that is waiting stands in a tidy tray
    const high = rest.tall || tall, towers = Math.ceil(left / high), cols = rest.cols || Math.ceil(towers / 4);
    for (let k = 0; i < N; k++, i++) {
      const w = Math.floor(k / high), z = k % high, a = w % cols - (cols - 1) / 2, b = Math.floor(w / cols);
      const e = rest.scale || scale, dd = (d / scale) * e;
      put(f, i, rest.x + a * dd + (q() - 0.5) * 0.03, rest.y - b * dd + (q() - 0.5) * 0.03, (z + 0.5) * T * e, 0, 0, q() * 6.283);
      f.c[i] = rest.c ?? DULL; f.s[i] = e;
    }
    return f;
  }
  if (left && rest.stack !== false) {                // a few coins left over make one short stack
    for (let k = 0; i < N; k++, i++) { put(f, i, rest.x, rest.y, (k + 0.5) * T * scale, 0, 0, q() * 6.283); f.c[i] = rest.c ?? PALE; f.s[i] = scale; }
    return f;
  }
  for (let k = 0; i < N; k++, i++) {
    const a = k * 2.39996, r = 0.34 * Math.sqrt(k + 0.5) * (left > 200 ? 0.8 : 1);
    put(f, i, rest.x + r * Math.cos(a), rest.y + r * Math.sin(a) * 0.9, T / 2 + (k % 4) * 0.02, (q() - 0.5) * 0.2, (q() - 0.5) * 0.2, q() * 6.283);
    f.c[i] = rest.c ?? DULL; f.s[i] = scale;
  }
  return f;
}

/** Equal stacks in a grid: n stacks of N / n coins. marks: colour for each stack. */
export function stacks(cols, rows, { x = 0, y = 0, dx = 2, dy = 2, marks = [], scale = 1.25, seed = 8, lean = [] } = {}) {
  const f = blank(), q = rng(seed), n = cols * rows, h = N / n;
  for (let i = 0; i < N; i++) {
    const k = Math.floor(i / h), z = i % h, a = (k % cols) - (cols - 1) / 2, b = (rows - 1) / 2 - Math.floor(k / cols);
    const L = lean[k] || 0;
    put(f, i, x + a * dx + (q() - 0.5) * 0.05 + L * z * 0.02, y + b * dy + (q() - 0.5) * 0.05, (z + 0.5) * T * scale, 0, 0, q() * 6.283);
    f.c[i] = marks[k] ?? BRASS; f.s[i] = scale;
  }
  return f;
}

/** Ten blocks of 100 coins, each a 10 by 10 tile seen from above. on: which blocks are lit. */
export function tens(on, { x = 0, y = 0, cols = 5, dx = 3.4, dy = 3.6, d = 0.3, scale = 0.5, seed = 9 } = {}) {
  const f = blank(), q = rng(seed), rows = Math.ceil(10 / cols);
  for (let i = 0; i < N; i++) {
    const k = Math.floor(i / 100), j = i % 100, a = (k % cols) - (cols - 1) / 2, b = (rows - 1) / 2 - Math.floor(k / cols);
    put(f, i, x + a * dx + ((j % 10) - 4.5) * d, y + b * dy + (4.5 - Math.floor(j / 10)) * d, T / 2, 0, 0, q() * 6.283);
    f.c[i] = on[k] ? BRASS : DULL; f.s[i] = scale;
  }
  return f;
}

/** Each coin is one item on a pair of axes. pts: [u, v, colour] with u and v from 0 to 1. */
export function plot(pts, { x0, y0, x1, y1, scale = 0.42, seed = 10 }) {
  const f = blank(), q = rng(seed);
  for (let i = 0; i < N; i++) {
    const [u, v, c = 0] = pts[i % pts.length];
    put(f, i, x0 + u * (x1 - x0), y0 + v * (y1 - y0), T / 2 + (i % 5) * 0.01, 0, 0, q() * 6.283);
    f.c[i] = c; f.s[i] = scale;
  }
  return f;
}

/** A strip of time. parts: [{n, c}] in order; coins are packed in columns from left to right. */
export function strip(parts, { x0 = -13, x1 = 13, y = 0, rows = 10, scale = 0.62, seed = 12, gap = 1.1 } = {}) {
  const f = blank(), q = rng(seed), cols = parts.map((p) => Math.ceil(p.n / rows));
  const total = cols.reduce((a, b) => a + b, 0), step = (x1 - x0 - gap * (parts.length - 1)) / total;
  let i = 0, x = x0;
  parts.forEach((p, k) => {
    for (let j = 0; j < p.n; j++, i++) {
      put(f, i, x + (Math.floor(j / rows) + 0.5) * step, y + ((j % rows) - (rows - 1) / 2) * 0.42, T / 2, 0, 0, q() * 6.283);
      f.c[i] = p.c ?? BRASS; f.s[i] = scale;
    }
    x += cols[k] * step + gap;
  });
  return f;
}

/** Three wreaths of coins and a heap: three agents, one planner. */
export function rings(centres, { r = 2.6, core = { x: 0, y: 0, n: 90 }, scale = 0.72, seed = 14, lanes = 3, layers = 2 } = {}) {
  const f = blank(), q = rng(seed), each = Math.floor((N - core.n) / centres.length);
  let i = 0;
  centres.forEach((c, k) => {
    const n = k === centres.length - 1 ? N - core.n - each * (centres.length - 1) : each, per = Math.ceil(n / (lanes * layers));
    for (let j = 0; j < n; j++, i++) {
      const lane = j % lanes, layer = Math.floor(j / lanes) % layers, a = (Math.floor(j / (lanes * layers)) / per) * 6.283 + lane * 0.05 + layer * 0.03;
      const rr = r - lane * 0.4 * (scale / 0.72);
      put(f, i, c.x + rr * Math.cos(a), c.y + rr * Math.sin(a), T / 2 + layer * T * 1.4 + (j % 2) * 0.02, (q() - 0.5) * 0.25, (q() - 0.5) * 0.25, a);
      f.s[i] = scale; f.c[i] = c.c ?? BRASS;
    }
  });
  for (let j = 0; i < N; j++, i++) {
    const layer = j % 3, m = Math.floor(j / 3), a = m * 2.39996 + layer, rr = 0.36 * scale / 0.72 * Math.sqrt(m + 0.5) * (1 - layer * 0.16);
    put(f, i, core.x + rr * Math.cos(a), core.y + rr * Math.sin(a), T / 2 + layer * 0.12, (q() - 0.5) * 0.3, (q() - 0.5) * 0.3, q() * 6.283);
    f.s[i] = scale;
  }
  return f;
}

/** A thumbprint: how a ledger is signed. Coins sit along the ridges. */
export function thumbprint({ x = 0, y = 0, h = 14, scale = 0.62, seed = 16 } = {}) {
  const ridges = [], q = rng(seed), W = h * 0.36, H = h * 0.5;
  const inside = (a, b) => (a / W) ** 2 + (b < 0 ? (b / H) ** 2 : (b / (H * 0.98)) ** 2) < 1;
  const gap = h * 0.0455;
  // loops around a core a little above the middle, opening towards the base
  for (let k = 0; k < 19; k++) {
    const rx = gap * (k + 0.35), ry = rx * 1.22, cy = h * 0.06;
    const line = [];
    for (let a = -0.5; a <= Math.PI + 0.5; a += 0.012) {
      const px = rx * Math.cos(a), py = cy + ry * Math.sin(a);
      line.push([px, py]);
    }
    const L = line[line.length - 1], S = line[0];
    for (let t = 0.02; t < 1.6; t += 0.012) {
      const drop = h * 0.5 * t, bend = Math.sin(t * 1.9) * gap * (0.5 + k * 0.09);
      line.push([L[0] + bend * 0.9 - t * gap * 0.4, L[1] - drop]);
      line.unshift([S[0] + bend * 0.7 + t * gap * 0.5, S[1] - drop]);
    }
    ridges.push(line.filter(([a, b]) => inside(a, b)));
  }
  // small breaks make it read as skin rather than a drawing
  const paths = ridges.map((l, k) => l.filter((_, i) => {
    const c = Math.sin(i * 0.021 + k * 2.3) + Math.sin(i * 0.0083 + k * 1.1);
    return c > -1.72;
  }));
  const len = paths.map((l) => l.reduce((s, p, i) => s + (i && Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) < gap ? Math.hypot(p[0] - l[i - 1][0], p[1] - l[i - 1][1]) : 0), 0));
  const total = len.reduce((a, b) => a + b, 0), step = total / N, pts = [];
  paths.forEach((l) => {
    let acc = step * q();
    for (let i = 1; i < l.length; i++) {
      const d = Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]);
      if (d >= gap) continue;
      acc += d;
      if (acc >= step) { acc -= step; pts.push(l[i]); }
    }
  });
  while (pts.length < N) pts.push(pts[Math.floor(q() * pts.length)]);
  const f = blank();
  for (let i = 0; i < N; i++) {
    put(f, i, x + pts[i][0], y + pts[i][1], T / 2 + (i % 3) * 0.02, (q() - 0.5) * 0.15, (q() - 0.5) * 0.15, q() * 6.283);
    f.s[i] = scale;
  }
  return f;
}

/** Flat rows, like coins being counted out. blocks: [{x, y, cols, n, c}] from the top left. The rest line the page foot. */
export function counted(blocks, { d = 0.62, scale = 1, seed = 22, first = 0 } = {}) {
  const f = rope({ seed }), q = rng(seed);
  let i = 0;
  for (const b of blocks) for (let k = 0; k < b.n; k++, i++) {
    put(f, i, b.x + (k % b.cols) * d, b.y - Math.floor(k / b.cols) * d * 1.06, T / 2, 0, 0, q() * 6.283);
    // `first` coins are marked, filling whole columns from the left so the share reads as an area
    const rows = Math.ceil(b.n / b.cols), rank = (k % b.cols) * rows + Math.floor(k / b.cols);
    f.c[i] = rank < (b.first ?? first) ? HOT : b.c ?? BRASS; f.s[i] = scale;
  }
  return f;
}

/** A border of coins along the foot of the page, for slides that are mostly words. */
export function rope({ y = -8.62, scale = 0.62, seed = 24, c = BRASS } = {}) {
  const f = blank(), q = rng(seed), per = N / 4;
  for (let i = 0; i < N; i++) {
    const lane = i % 4, k = Math.floor(i / 4);
    put(f, i, -16.6 + ((k + lane * 0.5) / per) * 33.2, y + (lane - 1.5) * 0.2, T / 2 + (lane % 2) * T * 0.7 + (k % 2) * 0.02, (q() - 0.5) * 0.25, (q() - 0.5) * 0.25, q() * 6.283);
    f.s[i] = scale; f.c[i] = c;
  }
  return f;
}

/** Coins washed up along the foot of the page. */
export function drift({ seed = 26, top = -5.4, scale = 0.95 } = {}) {
  const f = blank(), q = rng(seed);
  for (let i = 0; i < N; i++) {
    const x = (q() - 0.5) * 34, hill = top + Math.sin(x * 0.32 + 1.2) * 0.55 + Math.sin(x * 0.11) * 0.5, y = -9.1 + (hill + 9.1) * q() ** 1.35;
    put(f, i, x, y, T / 2 + q() * 0.5, (q() - 0.5) * 0.6, (q() - 0.5) * 0.6, q() * 6.283);
    f.s[i] = scale;
  }
  return f;
}

/** A heap: the whole budget poured out in one place. */
export function heap({ x = 0, y = 0, spread = 0.36, scale = 1, seed = 20, c = BRASS } = {}) {
  const f = blank(), q = rng(seed);
  for (let i = 0; i < N; i++) {
    const k = N - 1 - i, a = k * 2.39996 + q() * 0.4, rr = spread * Math.sqrt(k) * 0.52;
    const top = Math.max(0, 1 - rr / (spread * 17)) ** 1.4 * 5.2;
    const z = T + top * q() ** 0.55;
    put(f, i, x + rr * Math.cos(a), y + rr * Math.sin(a), z, (q() - 0.5) * 0.9, (q() - 0.5) * 0.9, q() * 6.283);
    f.s[i] = scale; f.c[i] = c;
  }
  return f;
}
