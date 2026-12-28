// Draws the 1,000 coins without a browser, for the PDF, the PowerPoint file and the video.
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { projector } from "../deck/src/camera.js";
import { N, R, T } from "../deck/src/formations.js";

const require = createRequire(import.meta.url);
export const { createCanvas, GlobalFonts, Path2D, loadImage } = require("@napi-rs/canvas");
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
for (const [f, n] of [["latin", "Anek"], ["latinext", "Anek Ext"], ["deva", "Anek Deva"]])
  GlobalFonts.register(fs.readFileSync(path.join(ROOT, `deck/fonts/anek-${f}.woff2`)), n);
export const FAMILY = '"Anek", "Anek Ext", "Anek Deva"';

// light, body, shade, edge light, edge shade
export const METAL = [
  ["#FFE9A6", "#E9B03F", "#A86C17", "#F6CB6A", "#8A5410"],   // brass
  ["#FFFFFF", "#C6CFDB", "#7D8899", "#E4EAF2", "#677184"],   // silver
  ["#FF9CCB", "#E01478", "#8A0547", "#F55CA6", "#6B0437"],   // pink
  ["#9FB4FF", "#3350D8", "#16246F", "#6F88F2", "#101B57"],   // ink blue
  ["#FFFFFF", "#F3F1EC", "#B5B0A6", "#FFFFFF", "#98938A"],   // white
];
const mix = (a, b, t) => {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return "#" + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, "0")).join("");
};

const normal = (rx, ry) => [Math.sin(ry), -Math.sin(rx) * Math.cos(ry), Math.cos(rx) * Math.cos(ry)];

// the rupee sign as a path, so it can be pressed into the coin face at any angle
let RUPEE = null;
function rupee() {
  if (RUPEE) return RUPEE;
  const c = createCanvas(256, 256), g = c.getContext("2d");
  g.font = `800 200px ${FAMILY}`; g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillStyle = "#000";
  g.fillText("₹", 128, 198);
  RUPEE = c;
  return c;
}
const faces = new Map();
/** A flat coin face, pre-lit for a given brightness, cached. */
function face(metal, lit) {
  const key = metal * 100 + lit;
  if (faces.has(key)) return faces.get(key);
  const [hi, mid, lo, eh, es] = METAL[metal], S = 160, c = createCanvas(S, S), g = c.getContext("2d"), m = S / 2, r = S / 2 - 1;
  const b = lit / 10;
  const grad = g.createLinearGradient(S * 0.15, S * 0.05, S * 0.85, S * 0.95);
  grad.addColorStop(0, mix(mid, hi, Math.min(1, 0.45 + 0.7 * b)));
  grad.addColorStop(0.42, mix(lo, mid, Math.min(1, 0.55 + 0.6 * b)));
  grad.addColorStop(0.58, mix(mid, hi, 0.35 * b));
  grad.addColorStop(1, mix(lo, mid, 0.25 + 0.5 * b));
  g.fillStyle = grad; g.beginPath(); g.arc(m, m, r, 0, 7); g.fill();
  g.lineWidth = S * 0.055; g.strokeStyle = mix(mid, eh, 0.5 + 0.5 * b); g.beginPath(); g.arc(m, m, r - S * 0.03, 0, 7); g.stroke();
  g.lineWidth = S * 0.018; g.strokeStyle = es; g.globalAlpha = 0.55; g.beginPath(); g.arc(m, m, r - S * 0.075, 0, 7); g.stroke();
  g.globalAlpha = 0.5; g.beginPath(); g.arc(m, m, r - 0.5, 0, 7); g.stroke(); g.globalAlpha = 1;
  const stamp = (dx, dy, col, a) => {
    const t = createCanvas(S, S), q = t.getContext("2d");
    q.drawImage(rupee(), S * 0.2 + dx, S * 0.2 + dy, S * 0.6, S * 0.6);
    q.globalCompositeOperation = "source-in"; q.fillStyle = col; q.fillRect(0, 0, S, S);
    g.globalAlpha = a; g.drawImage(t, 0, 0); g.globalAlpha = 1;
  };
  stamp(1.6, 1.8, mix(mid, hi, 0.9), 0.85); stamp(-0.8, -0.8, es, 0.8); stamp(0.2, 0.2, mix(lo, mid, 0.45), 1);
  faces.set(key, c);
  return c;
}

const LIGHT = (() => { const v = [-0.42, 0.5, 0.76], l = Math.hypot(...v); return v.map((x) => x / l); })();

/**
 * Draw a formation. f: {p, r, s, c}, cam as in camera.js. Options: shadow strength, metals to use.
 */
export function drawCoins(g, f, cam, W, H, { shadow = 0.42, shade = "20,4,2", metals = null, order = null, light = 0 } = {}) {
  const P = projector(cam, W, H), { eye } = P.basis;
  const items = [];
  for (let i = 0; i < N; i++) {
    const s = f.s[i];
    if (s <= 0.001) continue;
    const p = [f.p[3 * i], f.p[3 * i + 1], f.p[3 * i + 2]], q = P(p);
    if (q[2] < 0.5 || q[0] < -90 || q[0] > W + 90 || q[1] < -90 || q[1] > H + 90) continue;
    items.push({ i, p, q, s });
  }
  // shadows are gathered first and blurred together, like one soft light
  if (shadow > 0) {
    const k = 0.5, sc = createCanvas(Math.ceil(W * k), Math.ceil(H * k)), sg = sc.getContext("2d");
    sg.scale(k, k); sg.fillStyle = "#000";
    for (const { p, s, q } of items) {
      const z = Math.max(p[2], 0), a = P([p[0] + (0.42 / 0.76) * z + 0.05, p[1] - (0.5 / 0.76) * z - 0.06, 0]);
      const rr = R * s * a[3], sq = Math.cos((cam.tilt * Math.PI) / 180);
      sg.globalAlpha = Math.max(0.12, 1 - z / 7);
      sg.beginPath(); sg.ellipse(a[0], a[1], rr * (1 + z * 0.03), rr * (0.12 + 0.88 * sq) * (1 + z * 0.03), 0, 0, 7); sg.fill();
    }
    const bl = createCanvas(sc.width, sc.height), bg = bl.getContext("2d");
    bg.filter = `blur(${Math.max(1.5, H / 420)}px)`; bg.drawImage(sc, 0, 0);
    bg.filter = "none"; bg.globalCompositeOperation = "source-in"; bg.fillStyle = `rgb(${shade})`; bg.fillRect(0, 0, bl.width, bl.height);
    g.globalAlpha = shadow; g.drawImage(bl, 0, 0, W, H); g.globalAlpha = 1;
  }
  items.sort((a, b) => b.q[2] - a.q[2] || a.p[2] - b.p[2]);
  for (const { i, p, q, s } of items) {
    const n = normal(f.r[3 * i], f.r[3 * i + 1]), m = (metals || [0, 1, 2, 3, 4])[f.c[i]];
    const v = [eye[0] - p[0], eye[1] - p[1], eye[2] - p[2]], vl = Math.hypot(...v);
    let facing = (n[0] * v[0] + n[1] * v[1] + n[2] * v[2]) / vl;
    const sgn = facing < 0 ? -1 : 1, nn = n.map((x) => x * sgn);
    facing = Math.abs(facing);
    const rad = R * s * q[3], th = T * s;
    const up = P([p[0] + (nn[0] * th) / 2, p[1] + (nn[1] * th) / 2, p[2] + (nn[2] * th) / 2]);
    const dn = P([p[0] - (nn[0] * th) / 2, p[1] - (nn[1] * th) / 2, p[2] - (nn[2] * th) / 2]);
    // direction on screen in which the disc is squashed
    const nx = P([p[0] + nn[0] * 0.2, p[1] + nn[1] * 0.2, p[2] + nn[2] * 0.2]);
    const ang = Math.atan2(nx[1] - q[1], nx[0] - q[0]) + Math.PI / 2, minor = Math.max(0.05, facing);
    const [, mid, lo, eh, es] = METAL[m];
    if (Math.hypot(up[0] - dn[0], up[1] - dn[1]) > 0.35) {   // the milled edge
      const eg = g.createLinearGradient(q[0] - rad, 0, q[0] + rad, 0);
      eg.addColorStop(0, eh); eg.addColorStop(0.28, mid); eg.addColorStop(0.62, lo); eg.addColorStop(1, es);
      g.fillStyle = eg;
      g.beginPath(); g.ellipse(dn[0], dn[1], rad, rad * minor, ang, 0, 7); g.fill();
      const cx = Math.cos(ang) * rad, cy = Math.sin(ang) * rad;
      g.beginPath(); g.moveTo(dn[0] - cx, dn[1] - cy); g.lineTo(up[0] - cx, up[1] - cy); g.lineTo(up[0] + cx, up[1] + cy); g.lineTo(dn[0] + cx, dn[1] + cy); g.fill();
    }
    const lit = Math.max(0, nn[0] * LIGHT[0] + nn[1] * LIGHT[1] + nn[2] * LIGHT[2]);
    const spec = Math.max(0, 1 - Math.hypot(nn[0] - LIGHT[0] * 0.55, nn[1] - LIGHT[1] * 0.55) * 1.35);
    const wave = 0.12 * Math.sin(p[0] * 0.55 + p[1] * 0.35 - light); const glint = light ? Math.max(0, Math.sin(p[0] * 0.32 + p[1] * 0.22 + p[2] * 0.12 - light)) ** 30 : 0;   // a band of light that crosses the table      // the studio light rolls across the field
    const level = Math.round(10 * Math.min(1, Math.max(0, 0.18 + 0.5 * lit + 0.45 * spec + wave)));
    g.save();
    g.translate(up[0], up[1]); g.rotate(ang); g.scale(1, minor); g.rotate(-ang + f.r[3 * i + 2] * 0.0);
    g.drawImage(face(m, level), -rad, -rad, 2 * rad, 2 * rad);
    if (glint > 0.03) { const a = g.globalAlpha; g.globalAlpha = a * 0.72 * glint; g.fillStyle = "#FFF9E0"; g.beginPath(); g.arc(0, 0, rad, 0, 7); g.fill(); g.globalAlpha = a; }
    g.restore();
  }
}
