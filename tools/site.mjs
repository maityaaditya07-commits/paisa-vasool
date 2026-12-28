// Puts the website and the live deck into site/, ready for any static host.
//   node tools/site.mjs [https://your-address]     the address is only needed for link previews
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createCanvas, loadImage, ROOT } from "./coins2d.mjs";
import { execFileSync } from "node:child_process";
const at = (...p) => path.join(ROOT, ...p), out = (...p) => at("site", ...p), URL_ = (process.argv[2] || process.env.SITE_URL || "").replace(/\/+$/, "");
if (URL_ && !/^https:\/\/[\w.-]+(\/[\w./-]*)?$/.test(URL_)) throw new Error("The address must start with https://");
for (const w of ["app", "deck"]) execFileSync(process.execPath, [at("tools/build.mjs"), w]);
fs.mkdirSync(out("deck"), { recursive: true });
const ICON = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#E0087C"/><circle cx="32" cy="32" r="22" fill="#F0B93A" stroke="#7A4E05" stroke-width="2.500"/><path d="M23 21h18M23 28h18M23 21h7c9 0 9 14 0 14h-7l13 11" fill="none" stroke="#5E3B02" stroke-width="3.600"/></svg>`;
function page(from, to, title, words, depth) {
  let h = fs.readFileSync(at(from), "utf8"); const js = [...h.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${crypto.createHash("sha256").update(m[1]).digest("base64")}'`);
  if (js.length !== 1) throw new Error(`${from}: one script expected, ${js.length} found`);
  // only this page's own script may run, and it may talk to nobody
  const csp = `default-src 'none'; script-src ${js[0]}; style-src 'unsafe-inline'; img-src 'self' data: blob:; font-src data:; base-uri 'none'; form-action 'none'`;
  const tags = [`<meta http-equiv="Content-Security-Policy" content="${csp}">`, `<meta name="description" content="${words}">`, `<meta name="theme-color" content="#E0087C">`, `<link rel="icon" href="${depth}favicon.svg" type="image/svg+xml">`,
    `<meta property="og:title" content="${title}">`, `<meta property="og:description" content="${words}">`, `<meta property="og:type" content="website">`, `<meta name="twitter:card" content="summary_large_image">`, ...(URL_ ? [`<meta property="og:url" content="${URL_}/${to.replace("index.html", "")}">`, `<meta property="og:image" content="${URL_}/preview.jpg">`, `<meta property="og:image:alt" content="₹10,00,000 spelled out in gold coins: Who gets it?">`] : [])].join("\n");
  h = h.replace('<meta charset="utf-8">', () => `<meta charset="utf-8">\n${tags}`); if (!h.includes(csp)) throw new Error(`${from}: no head to fill`); fs.writeFileSync(out(to), h);
}
page("app/dist/index.html", "index.html", "Paisa vasool: ₹10,00,000. Who gets it?", "Spend a campaign budget on real creators, meet three trained agents, and get a plan you can question before you approve it.", "");
page("deck/dist/index.html", "deck/index.html", "Paisa vasool: the deck", "The live slides: 1,000 coins show how three trained agents split a creator marketing budget.", "../");
fs.writeFileSync(out("favicon.svg"), ICON); fs.writeFileSync(out(".nojekyll"), "");
fs.writeFileSync(out("404.html"), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Not found | Paisa vasool</title><style>body{margin:0;min-height:100vh;display:grid;place-content:center;gap:20px;padding:24px;background:#E0087C;color:#fff;font:600 20px/1.4 system-ui,sans-serif}h1{margin:0;font-size:clamp(2.6rem,9vw,6rem);line-height:.95}</style><h1>No money on this page</h1><p>Check the address, or start again from the home page.</p></html>`);
// security headers for hosts that read them; the policy above is inside the pages, so it holds everywhere
const HEAD = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "Permissions-Policy": "camera=(), microphone=(), geolocation=()", "Content-Security-Policy": "frame-ancestors 'self'" };
fs.writeFileSync(out("_headers"), `/*\n${Object.entries(HEAD).map(([k, v]) => `  ${k}: ${v}`).join("\n")}\n`);
fs.writeFileSync(at("vercel.json"), JSON.stringify({ $schema: "https://openapi.vercel.sh/vercel.json", framework: null, installCommand: "", buildCommand: "", outputDirectory: "site", headers: [{ source: "/(.*)", headers: Object.entries(HEAD).map(([key, value]) => ({ key, value })) }] }, null, 2) + "\n");
// the picture shown when the link is shared: the video's opening frame
const tmp = path.join(process.env.TMPDIR || "/tmp", "site-preview.png"); execFileSync(process.execPath, [at("tools/video.mjs"), "still", "3.4", tmp]);
const im = await loadImage(tmp), c = createCanvas(1200, 630), g = c.getContext("2d"); g.fillStyle = "#E0087C"; g.fillRect(0, 0, 1200, 630); g.drawImage(im, 40, 0, 1120, 630); fs.writeFileSync(out("preview.jpg"), c.toBuffer("image/jpeg", 88)); fs.rmSync(tmp);
console.log("site/ is ready", URL_ ? `for ${URL_}` : "(no address given, so shared links will have no picture)"); for (const f of fs.readdirSync(at("site"), { recursive: true })) { const s = fs.statSync(out(f)); if (s.isFile()) console.log(" ", f, `${(s.size / 1024).toFixed(0)} KB`); }
