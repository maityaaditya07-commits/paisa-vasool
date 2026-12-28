// Bundles a page into one self-contained HTML file: scripts, styles, fonts and data inside,
// so it opens from a pen drive with no internet.
//   node tools/build.mjs deck|app|<entry.js> [out.html]
import { build } from "esbuild";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = (...p) => path.join(ROOT, ...p);
const b64 = (f) => fs.readFileSync(at("deck/fonts", f)).toString("base64");
const RANGE = {
  latin: "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215",
  latinext: "U+0100-02BA,U+20A0-20AB,U+20AD-20C4",
  deva: "U+0900-097F,U+1CD0-1CF9,U+200C-200D,U+20B9,U+25CC,U+A830-A839",
};
const NOTICE = "/* Anek: Copyright 2021 The Anek Project Authors (https://github.com/EkType/Anek). SIL Open Font License 1.1, https://scripts.sil.org/OFL */";
export const fontCss = (names = ["latin", "latinext", "deva"]) => NOTICE + names.map((n) =>
  `@font-face{font-family:Anek;font-weight:100 800;font-stretch:75% 125%;font-display:block;src:url(data:font/woff2;base64,${b64(`anek-${n}.woff2`)}) format("woff2");unicode-range:${RANGE[n]}}`).join("");

export async function page({ entry, html, css = [], fonts, define = {} }) {
  const js = await build({ entryPoints: [entry], bundle: true, format: "iife", minify: true, target: "es2022", write: false, define,
    loader: { ".json": "json" }, nodePaths: [at("tools/node_modules")], legalComments: "eof", logLevel: "warning" });
  const code = js.outputFiles[0].text.replaceAll("</script", "<\\/script");
  const style = fontCss(fonts) + css.map((f) => fs.readFileSync(f, "utf8")).join("\n");
  return html.replace("/*STYLE*/", () => style).replace("/*SCRIPT*/", () => code);
}

const PAGES = {
  deck: { entry: at("deck/src/main.js"), html: at("deck/src/index.html"), css: [at("deck/src/deck.css")], out: at("deck/dist/index.html") },
  app: { entry: at("app/src/main.js"), html: at("app/src/index.html"), css: [at("app/src/vendor/scrollcraft.css"), at("app/src/app.css")], out: at("app/dist/index.html") },
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const w = process.argv[2], p = PAGES[w] || { entry: path.resolve(w), html: null, css: [], out: path.resolve(process.argv[3]) };
  const html = p.html ? fs.readFileSync(p.html, "utf8") : `<!doctype html><meta charset="utf-8"><title>test</title><style>/*STYLE*/ html,body{margin:0;height:100%;background:#9E1B16}</style><body><script>/*SCRIPT*/</script>`;
  const out = await page({ ...p, html });
  fs.mkdirSync(path.dirname(p.out), { recursive: true });
  fs.writeFileSync(p.out, out);
  console.log(p.out, (out.length / 1e6).toFixed(2) + " MB");
}
