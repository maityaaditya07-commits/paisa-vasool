// Paints any slide as a still picture, for the PDF, the PowerPoint file and the video.
import fs from "node:fs";
import path from "node:path";
import { createCanvas, drawCoins, FAMILY, ROOT } from "./coins2d.mjs";
import { projector } from "../deck/src/camera.js";
import slides from "../deck/src/slides.js";
import { FIGURE, GROUNDS, HEAD, mark } from "../shared/palette.js";

export const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "deck/src/data.json")));
export const SLIDES = slides(DATA);
export { GROUNDS, mark };
export const SHADE = { shade: "27,16,48", shadow: 0.32 };              // coins on a flat, bright ground

export function background(g, field, W = 1920, H = 1080) { g.fillStyle = GROUNDS[field].bg; g.fillRect(0, 0, W, H); }

const WIDE = { narrow: 75, normal: 100, "semi-expanded": 112.5, expanded: 125 };
/** Exact weight and width, as in the browser: the axes are set directly on the variable font. */
export const setFont = (g, wt, size, stretch = "normal") => {
  g.textRendering = "optimizeSpeed";                         // no joined letters, so PDF text stays searchable
  g.font = `400 ${size}px ${FAMILY}`;
  g.fontVariationSettings = `'wght' ${wt}, 'wdth' ${WIDE[stretch]}`;
};

/** Split "**bold** and plain" into words with weights, keeping line breaks. */
function runs(text, base) {
  const out = [];
  let bold = false;
  text.split(/(\*\*|\n| )/).forEach((t) => {
    if (t === "**") bold = !bold;
    else if (t === "\n") out.push({ br: 1 });
    else if (t === " ") out.push({ sp: 1, wt: bold ? 720 : base });
    else if (t) out.push({ t, wt: bold ? 720 : base });
  });
  return out;
}

/** Lines of [text, weight, x] for a paragraph of width w. */
export function wrap(g, text, size, w, base = 440) {
  const lines = [[]];
  let x = 0, space = 0;
  for (const r of runs(text, base)) {
    if (r.br) { lines.push([]); x = 0; space = 0; continue; }
    setFont(g, r.wt, size);
    if (r.sp) { space = x ? g.measureText(" ").width : 0; continue; }
    const m = g.measureText(r.t).width;
    if (x && x + space + m > w) { lines.push([]); x = 0; space = 0; }
    lines.at(-1).push({ t: r.t, wt: r.wt, x: x + space, w: m }); x += space + m; space = 0;
  }
  return lines;
}

export function drawBlock(g, b, field, alpha = 1) {
  const { on, mute } = GROUNDS[field];
  g.save(); g.globalAlpha *= alpha; g.fillStyle = b.mute ? mute : on; g.textBaseline = "alphabetic"; g.textAlign = "left";
  if (b.k === "h" || b.k === "n") {
    const { grow, lead } = b.k === "h" ? HEAD : FIGURE, size = b.size * grow, lh = lead * (b.ls || 1), base = (lh - 1.1) / 2 + 0.9;   // the browser's own baseline: Anek has an ascent of 0.9 and a descent of 0.2
    setFont(g, 800, size, "narrow"); g.letterSpacing = `${-0.02 * size}px`;
    b.text.split("\n").forEach((t, i) => g.fillText(t, b.x, b.y + size * (base + i * lh)));
    g.letterSpacing = "0px";
  } else {
    const L = wrap(g, b.text, b.size, b.w), lh = b.size * 1.32;
    L.forEach((ln, i) => {
      const total = ln.length ? ln.at(-1).x + ln.at(-1).w : 0, off = b.k === "c" ? (b.w - total) / 2 : 0;
      for (const r of ln) { setFont(g, r.wt, b.size); g.fillText(r.t, b.x + off + r.x, b.y + b.size * 1.02 + i * lh); }
    });
    b.bottom = b.y + L.length * lh;
  }
  g.restore();
}

export function drawMark(g, m, field, grow = 1) {
  const { on, mute } = GROUNDS[field];
  g.save();
  if (m.m === "rect") {
    g.fillStyle = mark(field, m.c); const w = m.w * grow, r = Math.min(m.r || 0, w / 2, m.h / 2);
    g.beginPath();
    if (m.r > 8) g.roundRect(m.x, m.y, w, m.h, r); else g.roundRect(m.x, m.y, w, m.h, [0, r, r, 0]);
    g.fill();
  } else if (m.m === "line") { g.strokeStyle = mark(field, m.c); g.lineWidth = m.w; g.beginPath(); g.moveTo(m.x1, m.y1); g.lineTo(m.x2, m.y2); g.stroke(); }
  else if (m.m === "dot") { g.fillStyle = mark(field, m.c); g.strokeStyle = GROUNDS[field].bg; g.lineWidth = 3; g.globalAlpha = grow; g.beginPath(); g.arc(m.x, m.y, m.r, 0, 7); g.fill(); g.stroke(); }
  else if (m.m === "text") { setFont(g, m.wt || 460, m.size); g.globalAlpha = grow; g.fillStyle = m.mute ? mute : on; g.textAlign = m.al === "end" ? "right" : m.al === "middle" ? "center" : "left"; g.fillText(m.text, m.x, m.y); }
  g.restore();
}

export function drawTag(g, t, P, field, alpha = 1) {
  const [x, y] = P(t.at), { on, mute } = GROUNDS[field];
  g.save(); g.globalAlpha = alpha; g.textAlign = "center"; g.fillStyle = on; setFont(g, 650, 28); g.fillText(t.text, x, y - 29);
  g.fillStyle = mute; setFont(g, 470, 23); g.fillText(t.sub, x, y - 3); g.restore();
}

export function drawLegend(g, s, field, alpha = 1) {
  const { on, mute } = GROUNDS[field];
  if (s.key) s.key.forEach(([t, c], i) => { g.fillStyle = mark(field, c); g.fillRect(132 + i * 230, 982, 26, 16); g.fillStyle = on; g.textAlign = "left"; setFont(g, 520, 26); g.fillText(t, 168 + i * 230, 1000); });
  if (!s.legend) return;
  const [x, y] = s.legendAt || [128, 990];
  g.save(); g.globalAlpha = alpha;
  const c = g.createRadialGradient(x + 8, y - 11, 1, x + 11, y - 9, 12);
  c.addColorStop(0, "#FFE9A6"); c.addColorStop(0.55, "#E9B03F"); c.addColorStop(1, "#A86C17");
  g.fillStyle = c; g.beginPath(); g.arc(x + 11, y - 9, 11, 0, 7); g.fill();
  g.fillStyle = mute; g.textAlign = "left"; setFont(g, 520, 26); g.fillText(s.legend, x + 36, y); g.restore();
}

export function drawSlide(g, s, W = 1920, H = 1080, { text = true, coins = true } = {}) {
  g.save(); g.scale(W / 1920, H / 1080);
  background(g, s.field);
  if (coins) drawCoins(g, s.form, s.cam, 1920, 1080, SHADE);
  if (text) {
    (s.marks || []).forEach((m) => drawMark(g, m, s.field));
    [...s.blocks, ...(s.fallback || [])].forEach((b) => drawBlock(g, b, s.field));
    const P = projector(s.cam, 1920, 1080);
    (s.tags || []).forEach((t) => drawTag(g, t, P, s.field));
    drawLegend(g, s, s.field);
  }
  g.restore();
}

const alone = process.argv[1] && path.resolve(process.argv[1]) === path.join(ROOT, "tools/draw.mjs");   // not when another tool imports this
if (alone && process.argv[2] === "sheet") {
  const [from, to] = (process.argv[4] || "0-99").split("-").map(Number), L = SLIDES.slice(from, to + 1), cols = 3, w = 800, h = 450;
  const c = createCanvas(cols * w, Math.ceil(L.length / cols) * h), g = c.getContext("2d");
  L.forEach((s, i) => { const t = createCanvas(1600, 900); drawSlide(t.getContext("2d"), s, 1600, 900); g.imageSmoothingQuality = "high"; g.drawImage(t, (i % cols) * w, Math.floor(i / cols) * h, w, h); });
  fs.writeFileSync(process.argv[3], c.toBuffer("image/jpeg", 88));
  console.log(L.length, "slides drawn");
}
if (alone && process.argv[2] === "one") {
  const s = SLIDES.find((x) => x.id === process.argv[4]), c = createCanvas(1920, 1080);
  drawSlide(c.getContext("2d"), s); fs.writeFileSync(process.argv[3], c.toBuffer("image/jpeg", 90));
}
