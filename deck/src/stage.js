// The live stage: 1,000 coins in real light. three.js does the drawing, the choreography is ours.
import {
  ACESFilmicToneMapping, CanvasTexture, Color, DataTexture, DirectionalLight, DoubleSide, InstancedMesh, LatheGeometry, Matrix4, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, NeutralToneMapping, PCFSoftShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster, RedFormat,
  Scene, ShaderMaterial, ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer, Plane, Euler,
} from "three";
import { FOV, eye, lerpCam } from "./camera.js";
import { N, R, T, rng } from "./formations.js";
import { COIN, GROUNDS } from "../../shared/palette.js";

export const FIELDS = { red: "#9E1B16", paper: "#FCF0CD", night: "#2A0B0A", gold: "#EFAE2B", ...Object.fromEntries(Object.entries(GROUNDS).map(([k, g]) => [k, g.bg])) };
const TINT = COIN;

const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));

function coinGeometry() {
  const h = T / 2, pts = [[0, h * 0.8], [R * 0.8, h * 0.8], [R * 0.835, h], [R * 0.955, h], [R, h * 0.62], [R, -h * 0.62], [R * 0.955, -h], [R * 0.835, -h], [R * 0.8, -h * 0.8], [0, -h * 0.8]];
  const g = new LatheGeometry(pts.reverse().map((p) => new Vector2(...p)), 36);
  g.rotateX(Math.PI / 2);
  const p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / (2 * R) + 0.5, p.getY(i) / (2 * R) + 0.5);
  return g;
}

/** The rupee sign pressed into the metal, as a normal map. */
function reliefMap(family) {
  const S = 256, c = document.createElement("canvas");
  c.width = c.height = S;
  const g = c.getContext("2d", { willReadFrequently: true });
  g.fillStyle = "#000"; g.fillRect(0, 0, S, S);
  g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `800 ${S * 0.56}px ${family}`;
  g.filter = "blur(1.6px)"; g.fillText("₹", S / 2, S * 0.69);
  g.filter = "none"; g.lineWidth = 2; g.strokeStyle = "rgba(255,255,255,.35)";
  for (let k = 0; k < 40; k++) { const a = (k / 40) * 6.283; g.beginPath(); g.arc(S / 2 + Math.cos(a) * S * 0.36, S / 2 + Math.sin(a) * S * 0.36, 1.6, 0, 7); g.stroke(); }
  const d = g.getImageData(0, 0, S, S), o = g.createImageData(S, S), at = (x, y) => d.data[4 * (((y + S) % S) * S + ((x + S) % S))] / 255;
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const nx = (at(x - 1, y) - at(x + 1, y)) * 2.2, ny = (at(x, y + 1) - at(x, y - 1)) * 2.2, l = Math.hypot(nx, ny, 1), i = 4 * (y * S + x);
    o.data[i] = (nx / l) * 127 + 128; o.data[i + 1] = (ny / l) * 127 + 128; o.data[i + 2] = (1 / l) * 127 + 128; o.data[i + 3] = 255;
  }
  g.putImageData(o, 0, 0);
  const t = new CanvasTexture(c);
  t.anisotropy = 8;
  return t;
}

/** A small photo studio: soft boxes in a dark room, so the metal has something to reflect. */
function studio(renderer) {
  const s = new Scene(), box = (w, h, x, y, z, c, k) => {
    const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(c).multiplyScalar(k), side: DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m);
  };
  s.background = new Color("#4a2d18");
  box(16, 5, -8, 9, 9, "#fff2d8", 7); box(5, 16, 13, 2, 7, "#ffd9a0", 3.2); box(22, 2.4, 0, -12, 8, "#ff9a63", 2.4);
  box(3, 12, -14, -3, 4, "#ffffff", 3); box(13, 11, -3, 3, 16, "#ffe4b0", 2.5); box(7, 7, 9, -8, 13, "#ffcf8a", 1.7);
  const g = new PMREMGenerator(renderer), t = g.fromScene(s, 0.035).texture;
  g.dispose();
  return t;
}

const FIELD_VERT = "varying vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }";
const FIELD_FRAG = `
varying vec2 v; uniform vec3 a, b; uniform float ka, kb, go, aspect, time, dots; uniform vec2 from, cells, grid; uniform vec3 da, db; uniform sampler2D tone;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
vec3 field(vec3 c, float k, vec2 p){
  float r = length((v - 0.5) * vec2(1.25, 1.0));
  if (k > 0.5 && k < 1.5) {                       // ledger paper, faintly ruled
    float rule = smoothstep(0.06, 0.0, abs(fract(p.y * 21.0) - 0.5) - 0.012) * 0.045;
    float fibre = (n(p * vec2(420.0, 90.0)) - 0.5) * 0.022;
    return c * (1.0 + fibre - r * r * 0.10) - vec3(0.05, 0.45, 0.35) * rule;
  }
  if (k > 2.5) return c;                          // one flat colour, as on the website
  float weave = (sin(p.x * 900.0) * sin(p.y * 900.0)) * 0.010 + (n(p * 240.0) - 0.5) * 0.035;   // book cloth
  return c * (1.20 + weave - r * r * 0.42);
}
void main(){
  vec2 p = vec2(v.x * aspect, v.y), o = vec2(from.x * aspect, from.y);
  float d = length(p - o) / length(vec2(aspect, 1.0)) + (n(p * 5.0 + time * 0.2) - 0.5) * 0.10 + (n(p * 22.0) - 0.5) * 0.02;
  float e = go * 1.25 - 0.08, m = smoothstep(e + 0.004, e - 0.004, d);
  vec3 c = mix(field(a, ka, p), field(b, kb, p), m);
  c *= 1.0 - 0.35 * smoothstep(0.09, 0.0, abs(d - e - 0.045)) * step(0.001, go) * step(go, 0.999) * (1.0 - m);
  if (dots > 0.5) {                               // the website: a field of printed dots, sized by app/src/tone.js
    vec2 q = vec2(v.x, 1.0 - v.y) * cells, id = floor(q); float s = texture2D(tone, (id + 0.5) / grid).r * 0.47, w = 0.75 * fwidth(q.x);
    c = mix(c, mix(da, db, m), smoothstep(s + w, s - w, length(fract(q) - 0.5)) * step(0.02, s));
  }
  gl_FragColor = vec4(c, 1.0);
}`;
const KIND = { red: 0, paper: 1, night: 0, gold: 2 };

export class Stage {
  constructor(host, { family = "Anek", still = false, widen = true } = {}) {
    this.host = host; this.still = still; this.widen = widen;
    const r = (this.renderer = new WebGLRenderer({ antialias: true, powerPreference: "high-performance" }));
    r.outputColorSpace = SRGBColorSpace; r.toneMapping = NeutralToneMapping ?? ACESFilmicToneMapping; r.toneMappingExposure = 1.2;
    r.shadowMap.enabled = true; r.shadowMap.type = PCFSoftShadowMap;
    host.append(r.domElement);
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.scene = new Scene();
    this.scene.environment = studio(r);
    this.camera = new PerspectiveCamera(FOV, 16 / 9, 0.5, 240);

    this.mat = new MeshStandardMaterial({ color: 0xffffff, metalness: 0.93, roughness: 0.27, envMapIntensity: 1.75, normalMap: reliefMap(family), normalScale: new Vector2(0.9, 0.9) });
    this.coins = new InstancedMesh(coinGeometry(), this.mat, N);
    this.coins.castShadow = this.coins.receiveShadow = true;
    this.coins.frustumCulled = false;
    this.scene.add(this.coins);

    const page = new Mesh(new PlaneGeometry(200, 140), (this.shade = new ShadowMaterial({ color: "#1c0302", opacity: 0.5 })));
    page.receiveShadow = true;
    this.scene.add(page);

    this.field = new ShaderMaterial({ vertexShader: FIELD_VERT, fragmentShader: FIELD_FRAG, depthTest: false, depthWrite: false, toneMapped: false,
      uniforms: { a: { value: new Color() }, b: { value: new Color() }, ka: { value: 0 }, kb: { value: 0 }, go: { value: 0 }, aspect: { value: 1.78 }, time: { value: 0 }, from: { value: new Vector2(0.5, 0.5) }, dots: { value: 0 }, da: { value: new Color() }, db: { value: new Color() }, cells: { value: new Vector2(1, 1) }, grid: { value: new Vector2(1, 1) }, tone: { value: null } } });
    const back = new Mesh(new PlaneGeometry(2, 2), this.field);
    back.frustumCulled = false; back.renderOrder = -10;
    this.scene.add(back);

    const sun = (this.sun = new DirectionalLight("#fff1d6", 3.6));
    sun.position.set(-15, 18, 27); sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.radius = 5; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.012;
    Object.assign(sun.shadow.camera, { left: -23, right: 23, top: 15, bottom: -15, near: 5, far: 70 });
    this.scene.add(sun, sun.target);

    const f = (n) => new Float32Array(n);
    this.now = { p: f(N * 3), q: f(N * 4), s: f(N), c: f(N * 3) };
    this.a = { p: f(N * 3), q: f(N * 4), s: f(N), c: f(N * 3) };
    this.b = { p: f(N * 3), q: f(N * 4), s: f(N), c: f(N * 3) };
    this.t0 = f(N).fill(-9); this.dur = f(N).fill(0.001); this.lift = f(N); this.turns = f(N); this.axis = f(N * 2); this.side = f(N * 2);
    this.off = f(N * 3); this.vel = f(N * 3); this.busyUntil = 0;
    for (let i = 0; i < N; i++) { this.now.q[4 * i + 3] = 1; this.now.s[i] = 1; }
    this.cam = { x: 0, y: 0, z: 0, view: 18, tilt: 0, yaw: 0 };
    this.camA = this.camB = this.cam; this.camT = 0; this.camD = 0.001;
    this.shift = { x: 0, y: 0 }; this.shiftA = this.shiftB = this.shift;
    this.pointer = { x: 0, y: 0, on: false, wx: 99, wy: 99, stir: 0 }; this.par = { x: 0, y: 0 };
    this.clock = 0; this.last = 0; this.slow = 0; this.frames = 0; this.listeners = new Set();
    this.setField("pink", { instant: true });

    addEventListener("pointermove", (e) => {
      const r = host.getBoundingClientRect(), p = this.pointer;
      p.stir = Math.min(1, p.stir + Math.hypot(e.movementX || 0, e.movementY || 0) / 90);
      p.x = ((e.clientX - r.left) / r.width) * 2 - 1; p.y = 1 - ((e.clientY - r.top) / r.height) * 2;
      p.on = e.pointerType !== "touch" && Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1;
    }, { passive: true });
    addEventListener("pointerleave", () => (this.pointer.on = false));
    new ResizeObserver(() => this.resize()).observe(host);
    this.resize();
    this.ray = new Raycaster(); this.ground = new Plane(new Vector3(0, 0, 1), 0);
  }

  resize() {
    const w = this.host.clientWidth || innerWidth, h = this.host.clientHeight || innerHeight;
    this.w = w; this.h = h;
    this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(w, h);
    this.camera.aspect = w / h; this.field.uniforms.aspect.value = w / h;
    this.dirty = true;
  }

  /** Change the background, washing out from a point (0 to 1 across the screen). */
  setField(name, { x = 0.5, y = 0.5, instant = false, dur = 1.25 } = {}) {
    const u = this.field.uniforms;
    if (this.fieldName === name) return;
    const col = new Color(FIELDS[name]).convertLinearToSRGB();
    if (instant || !this.fieldName) { u.a.value.copy(col); u.b.value.copy(col); u.ka.value = u.kb.value = KIND[name] ?? 3; u.go.value = 0; this.fieldT = null; if (this.inks) { this.ink(u.da.value, name); this.ink(u.db.value, name); } }
    else { if (this.fieldT != null) { u.a.value.copy(u.b.value); u.ka.value = u.kb.value; u.da.value.copy(u.db.value); } u.b.value.copy(col); if (this.inks) this.ink(u.db.value, name); u.kb.value = KIND[name] ?? 3; u.from.value.set(x, 1 - y); u.go.value = 0; this.fieldT = this.clock; this.fieldD = dur; }
    this.fieldName = name;
    this.shadeTo = !(name in KIND) ? 0.3 : name === "paper" || name === "gold" ? 0.3 : 0.52;
    this.dirty = true;
  }

  /** Print a field of dots on the ground. tone: sizes from app/src/tone.js, inks: a colour for each ground. */
  setTone(tone, inks) { this.tone = tone; this.inks = inks; const u = this.field.uniforms; this.ink(u.da.value, this.fieldName); this.ink(u.db.value, this.fieldName); }
  ink(to, name) { to.set(this.inks[name] || FIELDS[name]).convertLinearToSRGB(); }
  print(u) {
    const q = this.tone; if (!q.cols) return; let x = u.tone.value;
    if (!x || x.image.width !== q.cols || x.image.height !== q.rows) { x?.dispose(); x = u.tone.value = new DataTexture(q.v, q.cols, q.rows, RedFormat); u.grid.value.set(q.cols, q.rows); }
    x.image.data = q.v; x.needsUpdate = true; u.cells.value.set(this.w / q.cell, this.h / q.cell); u.dots.value = 1;
  }

  setCamera(cam, { dur = 1.6, shift = { x: 0, y: 0 } } = {}) {
    this.camA = { ...this.cam }; this.camB = { z: 0, yaw: 0, ...cam }; this.camT = this.clock; this.camD = Math.max(dur, 0.001);
    this.shiftA = { ...this.shift }; this.shiftB = shift;
  }

  /**
   * Send every coin to its place in formation f. order decides who leaves first:
   * "left", "right", "out", "in", "near" or "random". map[j] can name the coin for target j.
   */
  go(f, { dur = 1.25, stagger = 0.75, order = "near", lift = 2.6, turns = 1, instant = false, map = null, swirl = 0.5, seed = 1 } = {}) {
    const { now, a, b } = this, q = rng(seed), E = new Euler(), Q = new Quaternion(), t = this.clock;
    const to = map || this.match(f);
    let cx = 0, cy = 0;
    for (let i = 0; i < N; i++) { cx += now.p[3 * i] / N; cy += now.p[3 * i + 1] / N; }
    for (let j = 0; j < N; j++) {
      const i = to[j];
      a.p.set(now.p.subarray(3 * i, 3 * i + 3), 3 * i); a.q.set(now.q.subarray(4 * i, 4 * i + 4), 4 * i); a.s[i] = now.s[i]; a.c.set(now.c.subarray(3 * i, 3 * i + 3), 3 * i);
      b.p.set(f.p.subarray(3 * j, 3 * j + 3), 3 * i); b.s[i] = f.s[j]; b.c.set(TINT[f.c[j]], 3 * i);
      Q.setFromEuler(E.set(f.r[3 * j], f.r[3 * j + 1], f.r[3 * j + 2]));
      b.q.set([Q.x, Q.y, Q.z, Q.w], 4 * i);
      const x0 = a.p[3 * i], y0 = a.p[3 * i + 1], x1 = b.p[3 * i], y1 = b.p[3 * i + 1], d = Math.hypot(x1 - x0, y1 - y0);
      const same = d < 0.04 && Math.abs(a.p[3 * i + 2] - b.p[3 * i + 2]) < 0.04;
      const turn = same && Math.abs(a.c[3 * i] - b.c[3 * i]) + Math.abs(a.c[3 * i + 1] - b.c[3 * i + 1]) + Math.abs(a.c[3 * i + 2] - b.c[3 * i + 2]) > 0.05;
      const stay = same && !turn;                                  // a coin that only changes colour flips where it lies
      const w = order === "left" ? (x0 + 18) / 36 : order === "right" ? (18 - x0) / 36 : order === "out" ? Math.hypot(x1, y1) / 16
        : order === "in" ? 1 - Math.hypot(x0 - cx, y0 - cy) / 18 : order === "near" ? d / 26 : q();
      const land = b.p[3 * i + 2] * 0.12;                         // upper coins in a stack arrive later
      this.t0[i] = stay ? t - 9 : t + (turn ? ((x0 + 18) / 36) * 0.9 : clamp(w) * stagger) + q() * 0.16 + land;
      this.dur[i] = instant ? 0.001 : dur * (0.8 + 0.35 * clamp(d / 18)) * (0.92 + q() * 0.16);
      this.lift[i] = stay ? 0 : turn ? 0.9 : lift * (0.35 + 0.8 * clamp(d / 14)) * (0.75 + q() * 0.5);
      this.turns[i] = stay ? 0 : Math.max(1, Math.round(turns * (0.6 + d / 11)));
      const u = d || 1; this.axis[2 * i] = -(y1 - y0) / u; this.axis[2 * i + 1] = (x1 - x0) / u;
      const s = swirl * (q() - 0.5) * 2 * clamp(d / 8); this.side[2 * i] = (-(y1 - y0) / u) * s; this.side[2 * i + 1] = ((x1 - x0) / u) * s;
      if (instant) this.t0[i] = t - 1;
      this.busyUntil = Math.max(this.busyUntil, this.t0[i] + this.dur[i]);
    }
    this.target = f; this.slot = to; this.dirty = true;
  }

  /** Put the coins where a formation has them, at once. slot[j] names the coin for place j. */
  place(f, slot) {
    const n = this.now, E = new Euler(), Q = new Quaternion();
    for (let j = 0; j < N; j++) { const i = slot[j]; n.p.set(f.p.subarray(3 * j, 3 * j + 3), 3 * i); n.s[i] = f.s[j]; n.c.set(TINT[f.c[j]], 3 * i); Q.setFromEuler(E.set(f.r[3 * j], f.r[3 * j + 1], f.r[3 * j + 2])); n.q.set([Q.x, Q.y, Q.z, Q.w], 4 * i); }
  }

  /** Pair coins pile by pile, so money that stays with a creator does not move. */
  matchPiles(f) {
    const was = this.target?.own;
    if (!was || !f.own) return this.match(f);
    const have = new Map(), map = new Uint16Array(N), free = [], open = [];
    for (let j = 0; j < N; j++) (have.get(was[j]) || have.set(was[j], []).get(was[j])).push(this.slot[j]);
    for (let j = 0; j < N; j++) { const h = have.get(f.own[j]); if (h && h.length) map[j] = h.shift(); else open.push(j); }
    for (const h of have.values()) free.push(...h);
    open.forEach((j, k) => (map[j] = free[k]));
    return map;
  }

  /** Pair coins with places so neighbours travel together (both sides walked along a space-filling curve). */
  match(f) {
    const code = (x, y) => {
      let X = Math.floor(clamp((x + 24) / 48) * 1023), Y = Math.floor(clamp((y + 16) / 32) * 1023), d = 0;
      for (let s = 512; s > 0; s >>= 1) {
        const rx = (X & s) > 0 ? 1 : 0, ry = (Y & s) > 0 ? 1 : 0;
        d += s * s * ((3 * rx) ^ ry);
        if (!ry) { if (rx) { X = 1023 - X; Y = 1023 - Y; } [X, Y] = [Y, X]; }
      }
      return d;
    };
    const idx = [...Array(N).keys()], from = idx.map((i) => code(this.now.p[3 * i], this.now.p[3 * i + 1]) + this.now.p[3 * i + 2] * 0.01),
      to = idx.map((j) => code(f.p[3 * j], f.p[3 * j + 1]) + f.p[3 * j + 2] * 0.01);
    const A = [...idx].sort((x, y) => from[x] - from[y]), B = [...idx].sort((x, y) => to[x] - to[y]), m = new Uint16Array(N);
    for (let k = 0; k < N; k++) m[B[k]] = A[k];
    return m;
  }

  /** Where a point on the page lands on screen, in CSS pixels. */
  project(x, y, z = 0) {
    const v = new Vector3(x, y, z).project(this.camera);
    return [((v.x + 1) / 2) * this.w, ((1 - v.y) / 2) * this.h];
  }

  placeCamera(dt) {
    const k = ease(clamp((this.clock - this.camT) / this.camD));
    this.cam = lerpCam(this.camA, this.camB, k);
    this.shift = { x: this.shiftA.x + (this.shiftB.x - this.shiftA.x) * k, y: this.shiftA.y + (this.shiftB.y - this.shiftA.y) * k };
    const soft = this.still ? 1 : 1 - Math.exp(-dt * 3);
    this.par.x += ((this.pointer.on ? this.pointer.x : 0) - this.par.x) * soft;
    this.par.y += ((this.pointer.on ? this.pointer.y : 0) - this.par.y) * soft;
    // on narrow screens step back so the page still fits across
    const a = this.w / this.h, wide = this.widen && a < 16 / 9 ? 16 / 9 / a : 1;
    // coins that line up with an axis or a caption hold still; the others sway with the pointer
    const sway = (this.camB.tilt > 5 || this.camB.loose ? 1 : 0) * k;
    const c = { ...this.cam, view: this.cam.view * Math.min(wide, 2.3), yaw: this.cam.yaw + this.par.x * 1.6 * sway, tilt: Math.max(0, this.cam.tilt - this.par.y * 1.4 * sway) };
    const e = eye(c);
    this.camera.position.set(...e.pos); this.camera.up.set(...e.up); this.camera.lookAt(...e.target);
    this.camera.setViewOffset(this.w, this.h, -this.shift.x * this.w, this.shift.y * this.h, this.w, this.h);
    this.camera.updateMatrixWorld();
  }

  tick(ms) {
    // the choreography follows real time, so a slow laptop drops frames instead of slowing down;
    // only the springs under the pointer need small steps
    const s = ms / 1000, real = clamp(s - this.last, 0, 0.25), dt = Math.min(real, 0.034);
    this.last = s; this.clock += real;
    const { now, a, b, off, vel } = this, t = this.clock, M = (this._m ||= new Matrix4()), P = (this._p ||= new Vector3()), Q = (this._q ||= new Quaternion()), F = (this._f ||= new Quaternion()), G = (this._g ||= new Quaternion()), S = (this._s ||= new Vector3()), A = (this._a ||= new Vector3()), C = (this._c ||= new Color());
    this.placeCamera(dt);
    if (this.pointer.on) {
      this.ray.setFromCamera(this._xy ? this._xy.set(this.pointer.x, this.pointer.y) : (this._xy = new Vector2(this.pointer.x, this.pointer.y)), this.camera);
      if (this.ray.ray.intersectPlane(this.ground, P)) { this.pointer.wx = P.x; this.pointer.wy = P.y; }
    }
    // a moving pointer stirs the coins; once it rests they settle back into place
    this.pointer.stir *= Math.exp(-dt * 2.6);
    const reach = 2.1, push = this.pointer.on && !this.still ? this.pointer.stir : 0;
    for (let i = 0; i < N; i++) {
      const u = clamp(((this.hold ?? t) - this.t0[i]) / this.dur[i]), e = ease(u), arc = Math.sin(Math.PI * e), i3 = 3 * i, i4 = 4 * i;
      let x = a.p[i3] + (b.p[i3] - a.p[i3]) * e + this.side[2 * i] * arc * 3, y = a.p[i3 + 1] + (b.p[i3 + 1] - a.p[i3 + 1]) * e + this.side[2 * i + 1] * arc * 3;
      let z = a.p[i3 + 2] + (b.p[i3 + 2] - a.p[i3 + 2]) * e + arc * this.lift[i];
      Q.set(a.q[i4], a.q[i4 + 1], a.q[i4 + 2], a.q[i4 + 3]); G.set(b.q[i4], b.q[i4 + 1], b.q[i4 + 2], b.q[i4 + 3]); Q.slerp(G, e);
      if (u > 0 && u < 1 && this.turns[i]) { F.setFromAxisAngle(A.set(this.axis[2 * i], this.axis[2 * i + 1], 0), 6.2831853 * this.turns[i] * e); Q.premultiply(F); }
      now.p[i3] = x; now.p[i3 + 1] = y; now.p[i3 + 2] = z;
      now.q[i4] = Q.x; now.q[i4 + 1] = Q.y; now.q[i4 + 2] = Q.z; now.q[i4 + 3] = Q.w;
      const sc = (now.s[i] = a.s[i] + (b.s[i] - a.s[i]) * e);
      // coins near the pointer lift and lean away, then spring back
      const dx = x - this.pointer.wx, dy = y - this.pointer.wy, dd = Math.hypot(dx, dy) || 0.001, near = push * clamp(1 - dd / reach), n2 = near * near;
      const fx = (dx / dd) * n2 * 26, fy = (dy / dd) * n2 * 26, fz = n2 * 42;
      for (let k = 0; k < 3; k++) {
        const f = (k === 0 ? fx : k === 1 ? fy : fz) - 70 * off[i3 + k] - 9.5 * vel[i3 + k];
        vel[i3 + k] += f * dt; off[i3 + k] += vel[i3 + k] * dt;
      }
      if (n2 > 0.001) { F.setFromAxisAngle(A.set(dy / dd, -dx / dd, 0), n2 * 0.9); Q.premultiply(F); }
      M.compose(P.set(x + off[i3], y + off[i3 + 1], Math.max(z + off[i3 + 2], T * 0.4)), Q, S.set(sc, sc, sc));
      this.coins.setMatrixAt(i, M);
      const r = a.c[i3] + (b.c[i3] - a.c[i3]) * e, g = a.c[i3 + 1] + (b.c[i3 + 1] - a.c[i3 + 1]) * e, l = a.c[i3 + 2] + (b.c[i3 + 2] - a.c[i3 + 2]) * e;
      now.c[i3] = r; now.c[i3 + 1] = g; now.c[i3 + 2] = l;
      this.coins.setColorAt(i, C.setRGB(r, g, l));
    }
    this.coins.instanceMatrix.needsUpdate = true; this.coins.instanceColor.needsUpdate = true;
    const U = this.field.uniforms;
    U.time.value = t;
    if (this.fieldT != null) { const k = clamp((t - this.fieldT) / this.fieldD); U.go.value = 1 - (1 - k) ** 2.4; if (k >= 1) { U.a.value.copy(U.b.value); U.ka.value = U.kb.value; U.da.value.copy(U.db.value); U.go.value = 0; this.fieldT = null; } }
    if (this.tone) this.print(U);
    this.shade.opacity += ((this.shadeTo ?? 0.5) - this.shade.opacity) * (1 - Math.exp(-dt * 4));
    if (!this.still) this.scene.environmentRotation.set(Math.sin(t * 0.23) * 0.35, Math.cos(t * 0.17) * 0.35, t * 0.05);
    this.renderer.render(this.scene, this.camera);
    for (const f of this.listeners) f(t, dt);
    this.adapt(real);
  }

  /** Step the resolution down on slower machines so the motion stays smooth. */
  adapt(dt) {
    this.frames++;
    if (this.frames < 40) return;
    this.slow = this.slow * 0.95 + (dt > 0.026 ? 1 : 0) * 0.05; this.fps = (this.fps || 60) * 0.95 + (1 / Math.max(dt, 0.001)) * 0.05;
    if (this.slow > 0.6 && this.dpr > 1) { this.dpr = Math.max(1, this.dpr - 0.35); this.slow = 0; this.frames = 0; this.resize(); }
    else if (this.slow > 0.75 && this.sun.shadow.mapSize.x > 1024) { this.sun.shadow.mapSize.set(1024, 1024); this.sun.shadow.map?.dispose(); this.sun.shadow.map = null; this.slow = 0; this.frames = 0; }
  }

  start() {
    const loop = (ms) => { this.raf = requestAnimationFrame(loop); this.tick(ms); };
    this.last = performance.now() / 1000;
    this.raf = requestAnimationFrame(loop);
  }
}
