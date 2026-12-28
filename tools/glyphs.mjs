// Turns a letter into exactly 1,000 evenly spaced coin positions.
//   node tools/glyphs.mjs
import fs from "node:fs";
import path from "node:path";
import { createCanvas, FAMILY, ROOT } from "./coins2d.mjs";

function sample(text, { size = 760, W = 900, H = 900, n = 1000, rounds = 26, stretch = "normal", cell = 24 } = {}) {
  const c = createCanvas(W, H), g = c.getContext("2d");
  g.font = `800 ${size}px ${FAMILY}`; g.textAlign = "center"; g.textBaseline = "alphabetic";
  if (stretch === "condensed") { g.font = `400 ${size}px ${FAMILY}`; g.fontVariationSettings = "'wght' 800, 'wdth' 75"; }
  const m = g.measureText(text), y = H / 2 + (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.fillText(text, W / 2, y);
  const px = g.getImageData(0, 0, W, H).data, ink = [];
  for (let b = 0; b < H; b += 2) for (let a = 0; a < W; a += 2) if (px[4 * (b * W + a) + 3] > 128) ink.push([a, b]);
  let s = 11;
  const rnd = () => ((s = (s * 1103515245 + 12345) % 2147483648) / 2147483648);
  let pts = Array.from({ length: n }, () => [...ink[Math.floor(rnd() * ink.length)]]);
  for (let r = 0; r < rounds; r++) {                    // each point moves to the middle of its own territory
    const grid = new Map();
    pts.forEach((p, i) => { const k = Math.floor(p[0] / cell) * 1000 + Math.floor(p[1] / cell); (grid.get(k) || grid.set(k, []).get(k)).push(i); });
    const sum = pts.map(() => [0, 0, 0]);
    for (const [a, b] of ink) {
      const gx = Math.floor(a / cell), gy = Math.floor(b / cell);
      let best = -1, bd = 1e9;
      for (let R = 1; R < 6 && best < 0; R++) for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++)
        for (const q of grid.get((gx + i) * 1000 + gy + j) || []) { const d = (pts[q][0] - a) ** 2 + (pts[q][1] - b) ** 2; if (d < bd) { bd = d; best = q; } }
      if (best >= 0) { sum[best][0] += a; sum[best][1] += b; sum[best][2]++; }
    }
    pts = pts.map((p, i) => (sum[i][2] ? [sum[i][0] / sum[i][2], sum[i][1] / sum[i][2]] : [...ink[Math.floor(rnd() * ink.length)]]));
  }
  const least = (k) => ink.reduce((a, p) => Math.min(a, p[k]), 1e9), most = (k) => ink.reduce((a, p) => Math.max(a, p[k]), -1e9), top = least(1), h = most(1) - top, cx = (least(0) + most(0)) / 2;
  return pts.map(([a, b]) => [+((a - cx) / h).toFixed(4), +(0.5 - (b - top) / h).toFixed(4)]);
}

if (process.argv[2] === "site") {                        // the website's opening number: one line on a wide screen, two on a phone
  const two = (a, b) => { const A = sample(a, { n: 460, stretch: "condensed" }), B = sample(b, { n: 540, W: 2200, size: 760, stretch: "condensed" }); return [...A.map(([x, y]) => [x, y + 0.6]), ...B.map(([x, y]) => [x * 0.8, y * 0.8 - 0.55])]; };
  fs.writeFileSync(path.join(ROOT, "app/src/number.json"), JSON.stringify({ wide: sample("₹10,00,000", { W: 4600, H: 1100, stretch: "condensed", cell: 40 }), tall: two("₹10", "lakh") })); console.log("app/src/number.json written"); process.exit();
}
fs.writeFileSync(path.join(ROOT, "deck/src/glyphs.json"), JSON.stringify({ rupee: sample("₹") }));
console.log("glyphs written");
