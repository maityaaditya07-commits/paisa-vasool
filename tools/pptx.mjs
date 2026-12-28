// The deck as an editable PowerPoint file: native titles, text, tables, charts and speaker notes
// over rendered coins. Fonts are Impact and Arial, which come with Office.
//   node tools/pptx.mjs [out.pptx]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
import { createCanvas, GlobalFonts, ROOT } from "./coins2d.mjs";
import { DATA as D, GROUNDS, mark, SLIDES } from "./draw.mjs";
import { plate } from "./pdf.mjs";
import { projector } from "../deck/src/camera.js";

const require = createRequire(import.meta.url), Pptx = require("pptxgenjs");
const out = process.argv[2] || path.join(ROOT, "submission/Paisa-vasool-deck.pptx");
const IN = 13.333 / 1920, PT = 0.5;                                  // page pixels to inches and to points
const hex = (c) => c.slice(1), G = GROUNDS, THEME = { name: "Paisa vasool", headFontFace: "Impact", bodyFontFace: "Arial", colors: { dk1: hex(G.stone.on), lt1: "FFFFFF", dk2: hex(G.pink.bg), lt2: hex(G.stone.bg), accent1: hex(G.stone.ours), accent2: hex(G.blue.bg), accent3: hex(G.lavender.bg), accent4: "F0B93A", accent5: hex(G.green.bg), accent6: hex(G.yellow.bg), hlink: hex(G.stone.ours), folHlink: hex(G.stone.mute) } };

// measure with the real fonts, so every block keeps the room it has on the page
const SYS = "/System/Library/Fonts/Supplemental/", g = createCanvas(10, 10).getContext("2d");
for (const [f, n] of [["Arial.ttf", "PX Arial"], ["Arial Bold.ttf", "PX Arial Bold"], ["Arial Black.ttf", "PX Black"]]) if (fs.existsSync(SYS + f)) GlobalFonts.registerFromPath(SYS + f, n);
const width = (t, size, font) => { g.font = `${size}px "${font}"`; return g.measureText(t).width; };
function lines(text, size, w) {
  let n = 0;
  for (const para of text.split("\n")) {
    let x = 0, bold = false; n++;
    for (const word of para.split(" ")) {
      let m = 0;
      word.split(/(\*\*)/).forEach((q) => { if (q === "**") bold = !bold; else m += width(q, size, bold ? "PX Arial Bold" : "PX Arial"); });
      const sp = x ? width(" ", size, "PX Arial") : 0;
      if (x && x + sp + m > w) { n++; x = m; } else x += sp + m;
    }
  }
  return n;
}
const runs = (text, opt = {}) => { const o = []; let bold = false; text.split(/(\*\*)/).forEach((t) => { if (t === "**") bold = !bold; else if (t) o.push({ text: t, options: { ...opt, bold } }); }); return o; };

const pres = new Pptx(), C = pres.SchemeColor;
const look = (on) => ({ barDir: "bar", barGapWidthPct: 45, showValue: true, dataLabelFontFace: "+mn-lt", dataLabelFontSize: 13, dataLabelFontBold: true, dataLabelColor: on, dataLabelPosition: "outEnd", catAxisLabelFontFace: "+mn-lt", catAxisLabelFontSize: 13, catAxisLabelColor: on, catAxisOrientation: "maxMin", valAxisHidden: true, valGridLine: { style: "none" }, catGridLine: { style: "none" }, catAxisLineShow: false, valAxisLineShow: false, valAxisMinVal: 0 });
pres.layout = "LAYOUT_WIDE"; pres.title = "Paisa vasool: a spending plan you can question"; pres.author = "Paisa vasool"; pres.theme = { headFontFace: THEME.headFontFace, bodyFontFace: THEME.bodyFontFace };
const onDark = (f) => G[f].on === "#FFFFFF", text = (f) => (onDark(f) ? C.background1 : C.text1), quiet = (f) => hex(G[f].mute);
const kindOf = (s) => (s.id === "title" ? "cover" : s.id === "close" ? "close" : s.blocks[0].text.includes("\n") ? "title" : "single"), layout = (s) => `${s.field[0].toUpperCase()}${s.field.slice(1)} ${kindOf(s)}`;
const FRAME = { title: [100, 212, 46], single: [100, 100, 42], cover: [226, 420, 96], close: [250, 420, 60] }, made = new Set();
for (const s of SLIDES) {
  const kind = kindOf(s), [y, h, size] = FRAME[kind]; if (made.has(layout(s))) continue; made.add(layout(s));
  pres.defineSlideMaster({ title: layout(s), background: { color: hex(G[s.field].bg) },
    objects: [{ placeholder: { options: { name: "title", type: "title", x: 128 * IN, y: y * IN, w: (kind === "cover" ? 1100 : kind === "close" ? 1080 : 1680) * IN, h: h * IN, fontSize: size, color: text(s.field), align: "left", valign: "top", margin: 0, fontFace: "+mj-lt", lineSpacingMultiple: 0.88 }, text: "Title" } }] });
}
pres.addSection({ title: "The talk" }); pres.addSection({ title: "For questions" });

const small = (b) => b.k === "p" || b.k === "c";
SLIDES.forEach((s, k) => {
  const on = text(s.field), mute = quiet(s.field), h = s.blocks[0];
  const sl = pres.addSlide({ masterName: layout(s), sectionTitle: s.extra ? "For questions" : "The talk" });
  sl.background = { data: `image/jpeg;base64,${plate(s, 1920, 82).toString("base64")}` };
  sl.addText(h.text.split("\n").map((t, i, a) => ({ text: t, options: { breakLine: i < a.length - 1 } })), { placeholder: "title" });
  const all = [...s.blocks.slice(1), ...(s.fallback || [])];
  all.forEach((b, i) => {
    if (b.k === "n") { sl.addText(b.text, { isTextBox: true, objectName: "Key figure", x: b.x * IN, y: (b.y - 14) * IN, w: 520 * IN, h: b.size * 1.12 * IN, fontSize: Math.round(b.size * 0.96 * PT), fontFace: "+mj-lt", color: on, margin: 0, valign: "top", fit: "none" }); return; }
    if (!small(b)) return;
    // room until the next block below that shares this column
    const under = all.filter((q) => q !== b && small(q) && q.y > b.y && q.x < b.x + b.w && q.x + (q.w || 0) > b.x).map((q) => q.y), room = Math.min(...under, 1040) - b.y - 8;
    let size = b.size * 0.93;
    while (size > 22 && lines(b.text, size, b.w - 6) * size * 1.22 > room) size -= 0.5;
    const n = lines(b.text, size, b.w - 6);
    sl.addText(runs(b.text), { isTextBox: true, objectName: `Text ${i + 1}`, x: b.x * IN, y: b.y * IN, w: b.w * IN, h: (n * size * 1.22 + 6) * IN, fontSize: Math.round(size * PT * 2) / 2, color: b.mute ? mute : on, align: b.k === "c" ? "center" : "left", valign: "top", margin: 0, fit: "none" });
  });
  const P = projector(s.cam, 1920, 1080);
  (s.tags || []).forEach((t) => { const [x, y] = P(t.at); sl.addText([{ text: t.text, options: { bold: true, fontSize: 13, color: on, breakLine: true } }, { text: t.sub, options: { fontSize: 10.5, color: mute } }], { isTextBox: true, objectName: `Label ${t.text}`, x: (x - 150) * IN, y: (y - 62) * IN, w: 300 * IN, h: 62 * IN, align: "center", valign: "bottom", margin: 0 }); });
  if (s.legend) sl.addText(s.legend, { isTextBox: true, objectName: "What a coin means", x: 164 * IN, y: 966 * IN, w: 1180 * IN, h: 32 * IN, fontSize: 12, color: mute, margin: 0, valign: "middle" });
  if (s.legend) sl.addShape(pres.ShapeType.ellipse, { objectName: "Coin", x: 128 * IN, y: 971 * IN, w: 22 * IN, h: 22 * IN, fill: { color: C.accent4 }, line: { color: "A86C17", width: 1 } });
  if (s.grid) table(sl, s, on); else charts(sl, s, on, mute);
  sl.addNotes(`${s.who ? `Speaker ${s.who}. About ${s.say} seconds.\n\n` : "For questions.\n\n"}${s.notes}`);
});

function table(sl, s, on) {
  const { x, y, cols, rows, size } = s.grid, fs_ = Math.min(14, size * PT);
  sl.addTable(rows.map((r, i) => r.map((t, j) => ({ text: String(t), options: { bold: i === 0 || j === 0 || j === r.length - 1, align: j > 0 && (cols.length > 3 || j === cols.length - 1) ? "right" : "left", border: [{ type: "none" }, { type: "none" }, { type: "solid", pt: i === 0 ? 1.5 : 0.5, color: hex(i === 0 ? G[s.field].on : G[s.field].rule) }, { type: "none" }] } }))),
    { x: x * IN, y: y * IN, w: cols.reduce((a, b) => a + b, 0) * IN, colW: cols.map((c) => c * IN), rowH: size * 2.35 * IN, fontSize: fs_, color: on, valign: "middle", margin: [0, 4, 0, 0], objectName: "Results table" });
}
function charts(sl, s, on, mute) {
  const I = D.intel;
  if (s.id === "intel") {
    sl.addChart(pres.charts.BAR, [{ name: "Usual result", labels: ["Later posts", "Unseen creators"], values: [I.later_posts.usual, I.unseen_creators.usual] }, { name: "Our model", labels: ["Later posts", "Unseen creators"], values: [I.later_posts.model, I.unseen_creators.model] }],
      { x: 120 * IN, y: 330 * IN, w: 860 * IN, h: 430 * IN, ...look(on), chartColors: [hex(G[s.field].base), hex(G[s.field].ours)], dataLabelFormatCode: "0.000", valAxisMaxVal: 1, showLegend: true, legendPos: "t", legendFontFace: "+mn-lt", legendFontSize: 13, legendColor: on, altText: "Average error, lower is better" });
    const m = I.llm;
    sl.addText(`Average error on a log scale; lower is better. On 100 posts from each group a language model scored ${m.later_posts.language_model.toFixed(3)} and ${m.unseen_creators.language_model.toFixed(3)}; ours ${m.later_posts.model.toFixed(3)} and ${m.unseen_creators.model.toFixed(3)}.`, { isTextBox: true, objectName: "Chart note", x: 132 * IN, y: 790 * IN, w: 840 * IN, h: 110 * IN, fontSize: 13, color: mute, margin: 0, valign: "top" });
    (s.marks || []).filter((q) => q.plot && q.m === "text").forEach((q) => sl.addText(q.text, { isTextBox: true, objectName: "Axis label", x: (q.al === "middle" ? q.x - 150 : q.al === "end" ? q.x - 300 : q.x) * IN, y: (q.y - q.size) * IN, w: 300 * IN, h: q.size * 1.3 * IN, fontSize: 12, bold: (q.wt || 0) > 600, color: q.mute ? mute : on, align: q.al === "middle" ? "center" : q.al === "end" ? "right" : "left", margin: 0 }));
    (s.marks || []).filter((q) => q.plot && q.m === "line" && q.c === "soft").forEach((q) => sl.addShape(pres.ShapeType.line, { objectName: "Axis", x: Math.min(q.x1, q.x2) * IN, y: Math.min(q.y1, q.y2) * IN, w: Math.abs(q.x2 - q.x1) * IN, h: Math.abs(q.y2 - q.y1) * IN, line: { color: mute, width: 1 } }));
    return;
  }
  if (s.id === "result") {
    const t = D.plan.clean.total, r = D.rest.total, L = ["Our plan", "Our planner, no agents", "Most-followed"], K = ["full", "planner_only", "most_followed"];
    [[t, 120], [r, 1018]].forEach(([v, x]) => sl.addChart(pres.charts.BAR, [{ name: "Million views", labels: L, values: K.map((k) => +(v[k] / 1e6).toFixed(1)) }], { x: x * IN, y: 376 * IN, w: 800 * IN, h: 310 * IN, ...look(on), chartColors: [hex(G[s.field].ours), hex(G[s.field].base), hex(G[s.field].base)], dataLabelFormatCode: "0.0", showLegend: false, altText: "Million views by plan" }));
    return;
  }
  if (s.id === "errors") {
    const cap = (t) => t[0].toUpperCase() + t.slice(1);
    [["steadiness", ["steadiest", "steady", "jumpy", "jumpiest"], 120], ["size", ["far below usual", "below", "about usual", "above", "far above usual"], 1000]].forEach(([k, L, x]) => sl.addChart(pres.charts.BAR, [{ name: "Usual result", labels: L.map(cap), values: L.map((q) => I.errors[k][q].usual) }, { name: "Our model", labels: L.map(cap), values: L.map((q) => I.errors[k][q].model) }],
      { x: x * IN, y: 282 * IN, w: 800 * IN, h: 550 * IN, ...look(on), chartColors: [hex(G[s.field].base), hex(G[s.field].ours)], dataLabelFormatCode: "0.00", showLegend: true, legendPos: "b", legendFontFace: "+mn-lt", legendFontSize: 12, legendColor: on, altText: "Average error by group" }));
    return;
  }
  for (const q of s.marks || []) {
    if (q.m === "rect") sl.addShape(q.r > 8 ? pres.ShapeType.roundRect : pres.ShapeType.rect, { objectName: "Range", x: q.x * IN, y: q.y * IN, w: q.w * IN, h: q.h * IN, fill: { color: hex(mark(s.field, q.c)) }, ...(q.r > 8 ? { rectRadius: (q.h / 2) * IN } : {}) });
    else if (q.m === "dot") sl.addShape(pres.ShapeType.ellipse, { objectName: "Expected", x: (q.x - q.r) * IN, y: (q.y - q.r) * IN, w: 2 * q.r * IN, h: 2 * q.r * IN, fill: { color: on }, line: { color: hex(G[s.field].bg), width: 1.5 } });
    else if (q.m === "line") sl.addShape(pres.ShapeType.line, { objectName: "Gridline", x: q.x1 * IN, y: q.y1 * IN, w: (q.x2 - q.x1) * IN, h: (q.y2 - q.y1) * IN, line: { color: hex(mark(s.field, q.c)), width: 0.75 } });
    else sl.addText(q.text, { isTextBox: true, objectName: "Chart label", x: (q.al === "middle" ? q.x - 260 : q.al === "end" ? q.x - 520 : q.x) * IN, y: (q.y - q.size * 1.05) * IN, w: 520 * IN, h: q.size * 1.35 * IN, fontSize: Math.max(12, q.size * PT * 0.94), bold: (q.wt || 0) > 600, color: q.mute ? mute : on, align: q.al === "middle" ? "center" : q.al === "end" ? "right" : "left", margin: 0 });
  }
}

await pres.writeFile({ fileName: out });
// PowerPoint keeps its colours in a theme file the library cannot write, so they are put in afterwards
const { default: JSZip } = await import("jszip"), zip = await JSZip.loadAsync(fs.readFileSync(out)), SLOTS = ["dk1", "lt1", "dk2", "lt2", "accent1", "accent2", "accent3", "accent4", "accent5", "accent6", "hlink", "folHlink"];
for (const f of Object.keys(zip.files).filter((k) => /^ppt\/theme\/theme\d+\.xml$/.test(k))) {
  const x = await zip.file(f).async("string"), y = x.replace(/<a:clrScheme name="[^"]*">[\s\S]*?<\/a:clrScheme>/, `<a:clrScheme name="${THEME.name}">${SLOTS.map((k) => `<a:${k}><a:srgbClr val="${THEME.colors[k]}"/></a:${k}>`).join("")}</a:clrScheme>`).replace(/(<a:theme [^>]*name=")[^"]*/, `$1${THEME.name}`);
  if (x === y) throw new Error(`No colours to replace in ${f}`);
  zip.file(f, y);
}
// empty folder entries can stop cloud services from opening the file, so only real files are written back
const tidy = new JSZip(), names = Object.keys(zip.files).filter((f) => !zip.files[f].dir).sort((a, b) => (b === "[Content_Types].xml") - (a === "[Content_Types].xml"));
for (const f of names) tidy.file(f, await zip.file(f).async("nodebuffer"), { createFolders: false });
fs.writeFileSync(out, await tidy.generateAsync({ type: "nodebuffer", compression: "DEFLATE" }));
console.log(path.relative(ROOT, out), SLIDES.length, "slides", (fs.statSync(out).size / 1e6).toFixed(1), "MB");
