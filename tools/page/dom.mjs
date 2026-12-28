// A very small page, enough to run app/src/main.js as it is, without a browser. Disabled controls ignore clicks, as they do in one.
class Style { setProperty(k, v) { this[k] = v; } }
export class Node_ { constructor() { this.parentNode = null; this.childNodes = []; }
  get textContent() { return this.childNodes.map((c) => c.textContent).join(""); }
  set textContent(v) { this.childNodes.forEach((c) => (c.parentNode = null)); this.childNodes = []; if (v !== "" && v != null) this.append(String(v)); }
  append(...a) { for (let x of a) { if (!(x instanceof Node_)) x = new Text_(String(x)); x.remove(); x.parentNode = this; this.childNodes.push(x); } }
  replaceChildren(...a) { this.childNodes.forEach((c) => (c.parentNode = null)); this.childNodes = []; this.append(...a); }
  remove() { if (!this.parentNode) return; const l = this.parentNode.childNodes, i = l.indexOf(this); if (i >= 0) l.splice(i, 1); this.parentNode = null; }
  get children() { return this.childNodes.filter((c) => c instanceof El); } }
export class Text_ extends Node_ { constructor(t) { super(); this.t = t; } get textContent() { return this.t; } set textContent(v) { this.t = v; } }
export class El extends Node_ {
  constructor(tag) { super(); this.tagName = tag.toUpperCase(); this.attrs = {}; this.style = new Style(); this.dataset = {}; this.L = {}; this.className = ""; this.disabled = false; this.hidden = false; this._value = ""; this.scrollTop = 0; this.checked = false; this.offsetWidth = 80; this.offsetHeight = 30; }
  get id() { return this.attrs.id || ""; }
  get value() { return this._value; } set value(v) { v = String(v); if (this.attrs.type === "range") { const lo = +this.attrs.min, hi = +this.attrs.max, st = +this.attrs.step || 1; let n = Math.max(lo, Math.min(hi, +v)); n = lo + Math.round((n - lo) / st) * st; v = String(n); } this._value = v; }
  get classList() { const e = this, set = () => new Set(e.className.split(/\s+/).filter(Boolean)); return { contains: (c) => set().has(c), add: (c) => { const s = set(); s.add(c); e.className = [...s].join(" "); }, remove: (c) => { const s = set(); s.delete(c); e.className = [...s].join(" "); }, toggle: (c, on) => { const s = set(); (on ?? !s.has(c)) ? s.add(c) : s.delete(c); e.className = [...s].join(" "); } }; }
  setAttribute(k, v) { v = String(v); this.attrs[k] = v; if (k === "class") this.className = v; if (k.startsWith("data-")) this.dataset[k.slice(5)] = v; if (k === "hidden") this.hidden = true; if (k === "checked") this.checked = true; }
  getAttribute(k) { return this.attrs[k] ?? null; } removeAttribute(k) { delete this.attrs[k]; } hasAttribute(k) { return k in this.attrs; }
  addEventListener(t, f) { (this.L[t] ||= []).push(f); }
  fire(type, ev = {}) { const e = { type, target: this, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, ...ev }; const h = this["on" + type]; const out = h ? h.call(this, e) : undefined; (this.L[type] || []).forEach((f) => f.call(this, e)); return out; }
  click() { if (this.disabled) return "DISABLED"; if (this.attrs.type === "checkbox") { this.checked = !this.checked; return this.fire("change"); } return this.fire("click"); }
  focus() { document.activeElement = this; } scrollIntoView() {} animate() { return {}; } getBoundingClientRect() { return { width: 800, height: 400, left: 0, top: 0 }; }
  matches(sel) { return match(this, parse(sel)[0]); }
  querySelectorAll(sel) { const S = parse(sel), out = []; const walk = (n) => n.children.forEach((c) => { if (S.some((q) => match(c, q))) out.push(c); walk(c); }); walk(this); return out; }
  querySelector(sel) { return this.querySelectorAll(sel)[0] ?? null; }
}
const parse = (sel) => sel.split(",").map((s) => { const out = []; let comb = " "; for (const tok of s.trim().replace(/\s*>\s*/g, " > ").split(/\s+/)) { if (tok === ">") { comb = ">"; continue; } out.push({ comb, tok }); comb = " "; } return out; });
const one = (e, tok) => { const m = tok.match(/^([a-zA-Z][\w-]*)?((?:[#.][\w-]+|\[[^\]]+\])*)$/); if (!m) throw new Error("selector " + tok); if (m[1] && e.tagName !== m[1].toUpperCase()) return false; for (const p of m[2].match(/[#.][\w-]+|\[[^\]]+\]/g) || []) { if (p[0] === "#" && e.id !== p.slice(1)) return false; if (p[0] === "." && !e.classList.contains(p.slice(1))) return false; if (p[0] === "[") { const [, k, v] = p.match(/^\[([\w-]+)(?:="?([^"\]]*)"?)?\]$/); const got = k.startsWith("data-") ? e.dataset[k.slice(5)] : e.attrs[k]; if (got == null || (v != null && got !== v)) return false; } } return true; };
const match = (e, q) => { const go = (e, i) => { if (!one(e, q[i].tok)) return false; if (i === 0) return true; let a = e.parentNode; if (q[i].comb === ">") return a instanceof El && go(a, i - 1); for (; a instanceof El; a = a.parentNode) if (go(a, i - 1)) return true; return false; }; return go(e, q.length - 1); };
// a tiny HTML reader for app/src/index.html
export function read(html) { const body = html.slice(html.indexOf("<body>") + 6, html.indexOf("</body>")).replace(/<script>[\s\S]*?<\/script>/g, ""); const root = new El("body"), st = [root]; const VOID = new Set(["input", "br", "rect", "img"]);
  for (const m of body.matchAll(/<\/([a-zA-Z0-9]+)>|<([a-zA-Z0-9]+)((?:\s+[^\s=>\/]+(?:="[^"]*")?)*)\s*(\/)?>|([^<]+)/g)) { if (m[1]) { while (st.length > 1 && st.pop().tagName !== m[1].toUpperCase()); } else if (m[2]) { const e = new El(m[2]); for (const a of m[3].matchAll(/([^\s=]+)(?:="([^"]*)")?/g)) e.setAttribute(a[1], a[2] ?? ""); if (e.attrs.type === "range") e.value = (+e.attrs.min + +e.attrs.max) / 2; st.at(-1).append(e); if (!m[4] && !VOID.has(m[2])) st.push(e); } else if (m[5].trim()) st.at(-1).append(m[5]); } return root; }
export function install(html) {
  const body = read(html); globalThis.document = { body, activeElement: null, createElement: (t) => new El(t), createElementNS: (n, t) => new El(t), createTextNode: (t) => new Text_(t), querySelector: (q) => body.querySelector(q), querySelectorAll: (q) => body.querySelectorAll(q), fonts: { load: () => Promise.resolve() } };
  globalThis.window = globalThis.window || {}; globalThis.innerWidth = 1400; globalThis.matchMedia = () => ({ matches: true }); globalThis.ResizeObserver = class { observe() {} };
  Object.defineProperty(globalThis, "navigator", { value: { clipboard: { writeText: async (t) => { globalThis.clip = t; } } }, configurable: true });
  const q = []; globalThis.requestAnimationFrame = (f) => { const h = setTimeout(() => f(performance.now()), 16); return h; }; globalThis.cancelAnimationFrame = (h) => clearTimeout(h);
  return body;
}
