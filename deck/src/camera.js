// One camera for the live deck and the offline renderer.
// tilt 0 looks straight down on the page; higher tilts sit back in the reader's chair.
export const FOV = 26;

/** cam: {x, y, z, view (page height seen at the target), tilt, yaw} in degrees. */
export function eye(cam) {
  const d = cam.view / 2 / Math.tan((FOV * Math.PI) / 360), t = (cam.tilt * Math.PI) / 180, w = ((cam.yaw || 0) * Math.PI) / 180;
  const back = Math.sin(t) * d;
  return { d, pos: [cam.x + Math.sin(w) * back, cam.y - Math.cos(w) * back, (cam.z || 0) + Math.cos(t) * d],
    target: [cam.x, cam.y, cam.z || 0], up: [-Math.sin(w) * Math.cos(t), Math.cos(w) * Math.cos(t), Math.sin(t)] };
}

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((x) => x / l); };

/** Returns project([x,y,z]) -> [px, py, depth, pixels per unit] for a W by H picture. */
export function projector(cam, W, H) {
  const e = eye(cam), f = unit(sub(e.target, e.pos)), r = unit(cross(f, e.up)), u = cross(r, f);
  const k = H / 2 / Math.tan((FOV * Math.PI) / 360);
  const go = (p) => {
    const v = sub(p, e.pos), z = dot(v, f);
    return [W / 2 + (dot(v, r) * k) / z, H / 2 - (dot(v, u) * k) / z, z, k / z];
  };
  go.basis = { f, r, u, eye: e.pos };
  return go;
}

export const lerpCam = (a, b, t) => Object.fromEntries(["x", "y", "z", "view", "tilt", "yaw"].map((k) => [k, (a[k] || 0) + ((b[k] || 0) - (a[k] || 0)) * t]));
