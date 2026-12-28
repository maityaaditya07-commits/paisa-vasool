// Checks the prototype's page: what is locked and when, how approval behaves, and that no late answer can change an approved plan.
// Runs the real app/src/main.js on a tiny stand-in page; only the 3D stage is replaced.
//   node tools/check_page.mjs
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { install } from "./page/dom.mjs";
const at = (p) => new URL(`../${p}`, import.meta.url), file = (p) => decodeURIComponent(at(p).pathname), tmp = fs.mkdtempSync(path.join(os.tmpdir(), "page-"));
const stage = { name: "stage", setup(b) { b.onLoad({ filter: /deck\/src\/stage\.js$/ }, () => ({ contents: "export class Stage{constructor(){this.w=900;this.h=420;this.listeners=new Set();this.target=null;this.slot=[];this.vel=new Float32Array(3000)}setCamera(){}go(f){this.target=f}start(){}project(){return[100,100]}matchPiles(){return null}} export const FIELDS={};", loader: "js" })); } };
await build({ entryPoints: [file("app/src/main.js")], bundle: true, format: "esm", outfile: path.join(tmp, "main.mjs"), target: "es2022", nodePaths: [file("tools/node_modules")], plugins: [stage], logLevel: "error" });
let bad = 0, n = 0, page = 0;
const ok = (c, what, got) => { n++; if (!c) { bad++; console.log("FAIL", what, "->", typeof got === "string" ? got.slice(0, 260) : JSON.stringify(got)); } }, wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function open(model = null) {
  install(fs.readFileSync(at("app/src/index.html"), "utf8")); globalThis.window = model ? { claude: { use: async () => model } } : {};
  await import(`${pathToFileURL(path.join(tmp, "main.mjs"))}?${++page}`); for (let i = 0; i < 200 && !window.app; i++) await wait(5); await wait(80);
  const $ = (q) => document.querySelector(q), A = window.app, idle = async () => { for (let i = 0; i < 600 && ($("#msg").disabled || $("#make").disabled); i++) await wait(5); await wait(25); };
  const U = { $, A, wait, idle, now: () => A.now(), log: () => $("#log").children.map((p) => p.textContent), sign: () => $("#signh").textContent, line: () => $("#line").textContent, plan: () => A.now().p.chosen.map((c) => `${c.id}x${c.posts}`).join(" "),
    open: () => A.now().p.chosen.filter((c) => A.E.C[c.i].r >= 0.4 && !A.now().s.rulings.has(c.id)).map((c) => c.id),
    async send(t) { $("#msg").value = t; $("#ask").fire("submit"); await idle(); return U.log().at(-1); }, async brief(t) { $("#brief").value = t; $("#brief").fire("input"); $("#make").click(); await idle(); },
    async press(ms) { $("#thumb").fire("pointerdown"); await wait(ms); for (let i = 0; ms > 1300 && i < 80 && U.sign() !== "Approved"; i++) await wait(50); /* a busy computer needs a longer hold: only live frames count */ $("#thumb").fire("pointerup"); await wait(20); return U.sign(); }, slide(q, v) { $(q).value = v; $(q).fire("input"); return wait(90); },
    async act(id, label) { const r = () => $(`.row[data-id="${id}"]`); if (!r().querySelector(".acts")) { r().querySelector("button").click(); await wait(5); } return r().querySelectorAll(".acts button").find((b) => b.textContent === label)?.click(); } };
  return U;
}
const SHOES = (b) => `Launching new cricket shoes for college students. Sports and football creators. Budget ₹${b}.`, NO = "Only you can approve this";

await Promise.resolve();
{ // the simple path: a short press does nothing, a hold approves, an approved plan is fixed until it is reopened
  const U = await open(); ok(/8 creators, 20 posts, ₹9,96,000/.test(U.line()), "opens on the tested plan", U.line());
  ok((await U.press(500)) === NO, "a short press does not approve", U.sign()); ok((await U.press(1450)) === "Approved", "a hold approves", U.sign());
  const was = U.plan(); ok(U.$("#bud").disabled && U.$("#msg").disabled && U.$("#make").disabled, "an approved plan locks the controls"); await U.act("ST-1499", "Leave out"); ok(U.plan() === was, "and its ledger"); ok(U.A.change({ budget: 600000 }).legal === false && U.plan() === was, "and refuses changes");
  U.$("#undo").click(); ok(U.sign() === NO && !U.$("#bud").disabled, "until it is reopened"); await U.slide("#bud", 600000); ok(/₹6,00,000/.test(U.line()), "and then changes again", U.line());
  await U.act(U.now().p.chosen[0].id, "Leave out"); const hints = U.$("#hints").textContent; ok(!hints.includes(`Why is ${[...U.now().s.out][0]} here`), "suggestions follow the plan", hints); }
{ // someone the Auditor doubts, held by the manager: a ruling first, then approval
  const U = await open(), a = await U.send("Keep GA-1618"); ok(U.now().p.posts[U.A.E.at.get("GA-1618")] > 0, "a doubtful creator can be held", a); ok(U.now().s.rulings.has("GA-1618") && /You asked for GA-1618, but the Auditor puts the risk/.test(U.log().join(" ")), "the ruling is shown", U.log().at(-1)); ok((await U.press(1450)) === "Approved", "and the plan can be approved", U.sign()); }
{ // the plan moves under the thumb
  const U = await open(); await U.brief(SHOES("9,00,000")); U.$("#thumb").fire("pointerdown"); await wait(60); await U.slide("#bud", 1000000); await wait(1500); U.$("#thumb").fire("pointerup"); ok(U.sign() === NO, "a plan that changes during the hold is not approved", U.sign()); await wait(700); ok(!U.open().length, "and a doubt it brought in is settled", U.open()); ok((await U.press(1450)) === "Approved", "after which it can be approved", U.sign()); }
{ // an old suggestion does not reach a new brief
  const U = await open(); await U.send("What if we cut the budget to 6 lakh?"); await U.brief("Kids toys and dolls. Budget ₹8,00,000."); await U.send("ok"); ok(U.now().s.limits.budget === 800000, "a waiting what-if is forgotten with the old brief", U.now().s.limits); }
const slow = (ms, say, rule) => Object.assign(async (q, o) => { await wait(ms); return { text: typeof say === "function" ? await say(q, o) : say }; }, { json: async (q) => { await wait(ms); if (/Two agents/.test(q)) return rule || { decision: "cap", reason: "The record has a gap." }; throw { code: "rate_limited" }; } });
{ // nothing moves while Claude is answering
  const facts = (q) => JSON.parse(q.match(/FACTS: (\{.*\})\n/)[1]), G = {}, gate = new Promise((go) => (G.go = go)), U = await open(slow(1, async (q) => { await gate; return `We expect ${(facts(q).expected_views / 1e6).toFixed(1)} million views.`; })); await wait(60); const was = U.plan();
  U.$("#msg").value = "What does the plan bring?"; U.$("#ask").fire("submit"); await wait(50); await U.act("ST-1499", "Leave out"); await U.slide("#bud", 500000); ok(U.plan() === was, "ledger buttons and sliders wait for the answer", U.line()); U.$("#thumb").fire("pointerdown"); await wait(1500); U.$("#thumb").fire("pointerup"); G.go(); await U.idle();
  ok(/17\.6 million/.test(U.log().at(-1)) && /17\.6 million/.test(U.line()), "so the answer describes the plan on screen", [U.log().at(-1), U.line()]); }
{ // a ruling that arrives late
  const U = await open(slow(700, () => { throw { code: "rate_limited" }; }, { decision: "drop", reason: "The record has a long gap." })); U.A.T.model = null; await U.brief(SHOES("9,00,000")); U.A.T.model = slow(700, () => { throw { code: "rate_limited" }; }, { decision: "drop", reason: "The record has a long gap." });
  U.$("#thumb").fire("pointerdown"); await wait(60); await U.slide("#bud", 1000000); await wait(1450); U.$("#thumb").fire("pointerup"); const signed = U.sign(), was = U.plan(); await wait(1800); ok(!(signed === "Approved" && U.plan() !== was), "a late ruling never changes an approved plan", [signed, was, U.plan()]); ok(!U.open().length, "no doubt is left open", U.open()); }
{ // Claude says nothing, or that it did something it did not do
  const U = await open(slow(20, "")); await wait(60); ok((await U.send("Why is ST-1499 here?")).length > 30, "an empty answer is never shown", U.log().at(-1)); U.A.T.model = slow(20, "Done: ST-1499 is out."); await U.send("Drop ST-1499"); ok(U.now().s.out.has("ST-1499") && !/ST-1499/.test(U.line()), "a false Done is replaced by the real change", U.log().at(-1)); }
{ // a brief nobody can read must not leave the old plan ready to approve
  const U = await open(); await U.brief("Qwerty asdf zxcv."); ok(/could not tell/.test(U.$("#status").textContent) && /Budget gaming headset/.test(U.$("#status").textContent), "says whose plan is still shown", U.$("#status").textContent); ok((await U.press(1450)) !== "Approved", "and it cannot be approved", U.sign()); await U.brief(SHOES("8,00,000")); ok(!U.open().length && (await U.press(1450)) === "Approved", "until a brief is read", U.sign()); }
{ // conditions the tool cannot apply are named
  const U = await open(); await U.brief("Mountain bike launch, only micro creators. No crypto. Budget 6 lakh."); ok(/I could not use .*micro creators/.test(U.$("#status").textContent), "an unused condition is named", U.$("#status").textContent); }
{ // hindsight, and copying the plan
  const U = await open(); U.$("#show").click(); ok(/earned 23\.0 million views; we expected 17\.6 million/.test(U.$("#real").textContent), "shows what happened", U.$("#real").textContent); await U.press(1450); await U.$("#copy").click(); await wait(20); ok(/^Approved plan: Budget gaming headset/.test(globalThis.clip || "") && /ST-1499: 1 post, ₹3,00,000/.test(globalThis.clip), "copies the approved plan", globalThis.clip); }
fs.rmSync(tmp, { recursive: true }); console.log(`${n - bad} of ${n} page checks pass`); process.exit(bad ? 1 : 0);
