// The deck as a PDF: rendered coins underneath, real text on top.
//   node tools/pdf.mjs [out.pdf]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { createCanvas, drawCoins, loadImage, ROOT } from "./coins2d.mjs";
import { background, drawBlock, drawLegend, drawMark, drawTag, SHADE, SLIDES } from "./draw.mjs";
import { projector } from "../deck/src/camera.js";

const { PDFDocument } = createRequire(import.meta.url)("@napi-rs/canvas");
const W = 960, H = 540, PX = 2400, out = process.argv[2] || path.join(ROOT, "submission/Paisa-vasool-deck.pdf");

/** Field and coins only, as a picture. */
export function plate(s, w = PX, q = 84) {
  const c = createCanvas(w, (w * 9) / 16), g = c.getContext("2d");
  g.scale(w / 1920, w / 1920);
  background(g, s.field);
  drawCoins(g, s.form, s.cam, 1920, 1080, SHADE);
  return c.toBuffer("image/jpeg", q);
}

if (process.argv[1].endsWith("pdf.mjs")) {
  const doc = new PDFDocument({ title: "Paisa vasool: a spending plan you can question", subject: "EnCode, UDGAM 27: Spend It Right", creator: "Paisa vasool" });
  for (const s of SLIDES) {
    const img = await loadImage(plate(s)), g = doc.beginPage(W, H);
    g.scale(W / 1920, H / 1080);
    g.drawImage(img, 0, 0, 1920, 1080);
    (s.marks || []).forEach((m) => drawMark(g, m, s.field));
    [...s.blocks, ...(s.fallback || [])].forEach((b) => drawBlock(g, b, s.field));
    const P = projector(s.cam, 1920, 1080);
    (s.tags || []).forEach((t) => drawTag(g, t, P, s.field));
    drawLegend(g, s, s.field);
    doc.endPage();
  }
  const b = doc.close();
  fs.writeFileSync(out, b);
  console.log(path.relative(ROOT, out), SLIDES.length, "pages", (b.length / 1e6).toFixed(1), "MB");
}
