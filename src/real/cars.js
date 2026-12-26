// Cars and buses for the realistic look: sheet metal with round corners, wheels in their arches, bumpers, lamps and mirrors.
// Doors, glass, seals and the grille are painted on the metal by the shader (paintwork.js), so they stay sharp from near.
import * as THREE from "../../vendor/three.module.min.js";
import { ARCH, AXLE, BUS, HUB } from "./paintwork.js";

/** What a part is made of: its colour, how it shines, whether it gives light, how much grows on it. The shader knows the parts by their shine. */
const SHEET = [[9, 0, 0], 0.6, 0, 0.6];
const COACH = [[9, 0, 0], 0.64, 0, 0.6];
const BLACK = [[0.012, 0.012, 0.012], 0.08, 0, 0.3];
const PLASTIC = [[0.018, 0.019, 0.02], 0.2, 0, 0.6];
const TYRE = [[0.011, 0.011, 0.011], 0.1, 0, 0.6];
const RIM = [[0.42, 0.43, 0.44], 0.52, 0, 0.5];
const LARGE_RIM = [[0.36, 0.37, 0.37], 0.56, 0, 0.5];
const PLATE = [[0.62, 0.61, 0.55], 0.44, 0, 0.5];
const LAMP = [[0.5, 0.49, 0.4], 0.92, 1, 0.2];
/** The dark under a car, and under a bus. It lies on the street as long as the wheels do. */
const SHADE = [[0, 0, 0], 0.3, 0, 0];
const LARGE_SHADE = [[0, 0, 0], 0.32, 0, 0];
const TAIL = [[0.2, 0.014, 0.01], 0.92, 1, 0.2];

const mix = (a, b, t) => a + (b - a) * t;
/** A soft line through points [at, value]. */
const line = (points) => (x) => {
  let i = 0;
  while (i < points.length - 2 && x > points[i + 1][0]) i++;
  const [a, b] = [points[i], points[i + 1]];
  const [o, c] = [points[i - 1] ?? a, points[i + 2] ?? b];
  const h = b[0] - a[0];
  const t = Math.min(1, Math.max(0, (x - a[0]) / h));
  const [m, n] = [((b[1] - o[1]) / (b[0] - o[0])) * h, ((c[1] - a[1]) / (c[0] - a[0])) * h];
  return a[1] * (1 + 2 * t) * (1 - t) ** 2 + m * t * (1 - t) ** 2 + b[1] * t * t * (3 - 2 * t) + n * t * t * (t - 1);
};
/** Square with round corners: how far along one axis at an angle. */
const round = (v, k) => Math.sign(v) * Math.abs(v) ** k;

class Body {
  constructor() {
    Object.assign(this, { position: [], normal: [], color: [], mat: [], index: [] });
  }
  /** A net of points. It is smooth all over, and its outside looks away from `inside`. */
  net(rows, columns, point, [color, gloss, glow, grow], inside, { closed = false, hollow = false } = {}) {
    const first = this.position.length / 3;
    const wide = columns + (closed ? 0 : 1);
    const at = [];
    for (let i = 0; i <= rows; i++) for (let k = 0; k < wide; k++) at.push(point(i, k));
    const get = (i, k) => at[Math.min(rows, Math.max(0, i)) * wide + (closed ? (k + wide) % wide : Math.min(wide - 1, Math.max(0, k)))];
    const normals = [];
    let side = 0;
    for (let i = 0; i <= rows; i++) for (let k = 0; k < wide; k++) {
      const [a, b, c, d] = [get(i - 1, k), get(i + 1, k), get(i, k - 1), get(i, k + 1)];
      const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], d[0] - c[0], d[1] - c[1], d[2] - c[2]];
      const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const p = get(i, k);
      side += n[0] * (p[0] - inside[0]) + n[1] * (p[1] - inside[1]) + n[2] * (p[2] - inside[2]);
      normals.push(n);
    }
    const turn = (side > 0) !== hollow ? 1 : -1;
    normals.forEach((n, i) => {
      const long = Math.hypot(...n);
      this.position.push(...at[i]);
      this.normal.push(...(long > 1e-9 ? n.map((v) => (v / long) * turn) : [0, 1, 0]));
      this.color.push(...color);
      this.mat.push(gloss, glow, grow, 0);
    });
    for (let i = 0; i < rows; i++) for (let k = 0; k < columns; k++) {
      const next = closed ? (k + 1) % wide : k + 1;
      const [a, b, c, d] = [first + i * wide + k, first + i * wide + next, first + (i + 1) * wide + k, first + (i + 1) * wide + next];
      if (turn > 0) this.index.push(a, c, b, b, c, d);
      else this.index.push(a, b, c, b, d, c);
    }
    return this;
  }
  /** A cushion with soft edges, which looks forwards. `lean` tips its upper edge backwards. */
  pad([x, y, z], [w, h, d], stuff, { lean = 0, turn = 0, soft = 0.3, fine = 3 } = {}) {
    const [rows, around] = [fine * 2, fine * 4];
    const [c, s] = [Math.cos(turn), Math.sin(turn)];
    return this.net(rows, around, (i, k) => {
      const [a, b] = [(i / rows - 0.5) * Math.PI, (k / around) * Math.PI * 2 + Math.PI / 4];
      const r = Math.max(0, Math.cos(a)) ** soft;
      const [u, v, t] = [(round(Math.sin(b), soft) * r * w) / 2, (round(Math.cos(b), soft) * r * h) / 2, (round(Math.sin(a), 0.7) * d) / 2];
      const back = t - v * lean;
      return [x + u * c + back * s, y + v, z + back * c - u * s];
    }, stuff, [x, y, z], { closed: true });
  }
  /** Something flat with four corners, which looks away from `inside`. */
  flat(corners, stuff, inside) {
    const [a, b, c, d] = corners;
    return this.net(1, 1, (i, k) => (i ? (k ? c : d) : k ? b : a), stuff, inside);
  }
  /** The dark on the ground. */
  shade(w, l, stuff) {
    return this.flat([[-w, 0.03, -l], [w, 0.03, -l], [w, 0.03, l], [-w, 0.03, l]], stuff, [0, -1, 0]);
  }
  box([x, y, z], [w, h, d], stuff) {
    const at = (u, v, t) => [x + (u * w) / 2, y + (v * h) / 2, z + (t * d) / 2];
    for (const e of [-1, 1]) {
      this.flat([at(e, -1, -1), at(e, 1, -1), at(e, 1, 1), at(e, -1, 1)], stuff, [x, y, z]);
      this.flat([at(-1, e, -1), at(1, e, -1), at(1, e, 1), at(-1, e, 1)], stuff, [x, y, z]);
      this.flat([at(-1, -1, e), at(1, -1, e), at(1, 1, e), at(-1, 1, e)], stuff, [x, y, z]);
    }
    return this;
  }
  /** A number plate. */
  plate(y, z, lean) {
    const [w, h] = [0.26, 0.056];
    return this.flat([[-w, y - h, z], [w, y - h, z], [w, y + h, z - 2 * h * lean], [-w, y + h, z - 2 * h * lean]], PLATE, [0, y, 0]);
  }
  /** Something round that turns about the axle. */
  wheel(x, z, side, outline, sides, stuff, inside, hub = HUB) {
    return this.net(outline.length - 1, sides, (i, k) => {
      const [out, r] = outline[i];
      const a = (k / sides) * Math.PI * 2;
      return [side * (x + out), hub + Math.cos(a) * r, z + Math.sin(a) * r];
    }, stuff, [side * (x + inside), hub, z], { closed: true });
  }
  attributes() {
    return {
      position: new THREE.Float32BufferAttribute(this.position, 3),
      normal: new THREE.Float32BufferAttribute(this.normal, 3),
      aColor: new THREE.Float32BufferAttribute(this.color, 3),
      aMat: new THREE.Float32BufferAttribute(this.mat, 4),
    };
  }
}

// The body without its cabin: how high and how wide it is at every place between the back and the front.
const TOP = line([[-2.125, 0.5], [-2.115, 0.62], [-2.09, 0.78], [-2.05, 0.872], [-1.98, 0.912], [-1.85, 0.933], [-1.4, 0.962], [-0.6, 0.965], [0.3, 0.952], [1, 0.934], [1.4, 0.896], [1.75, 0.838], [1.92, 0.79], [2.02, 0.73], [2.08, 0.645], [2.11, 0.545], [2.125, 0.44]]);
const WIDE = line([[-2.125, 0.6], [-2.1, 0.7], [-2.04, 0.765], [-1.9, 0.805], [-1.5, 0.826], [0, 0.835], [1.2, 0.826], [1.7, 0.81], [1.92, 0.782], [2.04, 0.735], [2.1, 0.67], [2.125, 0.58]]);
const foot = (z) => {
  const off = Math.abs(Math.abs(z) - AXLE);
  const sill = 0.25 + 0.11 * Math.max(0, (Math.abs(z) - 1.8) / 0.325) ** 2;
  return off < ARCH ? HUB + Math.sqrt(ARCH * ARCH - off * off) : sill;
};
/** The side of a car is never quite flat, and it stands out a little around the wheels. */
const flank = (wide, y, z) => {
  const lip = Math.abs(Math.hypot(Math.abs(z) - AXLE, y - HUB) - ARCH);
  return wide * (1 - 0.05 * (Math.max(0, y - 0.66) / 0.3) ** 2 - 0.05 * (Math.max(0, 0.66 - y) / 0.4) ** 2) + 0.016 * Math.max(0, 1 - lip / 0.07) ** 2;
};

/** Places along an arch, from its foot to its top and down again. */
const ROUND = [-1.1, -1, -0.966, -0.866, -0.707, -0.5, -0.259, 0, 0.259, 0.5, 0.707, 0.866, 0.966, 1, 1.1];
/** How far a tyre and a rim reach outwards, and how far from their middle. */
const TYRES = [[0.05, 0.19], [0.082, 0.212], [0.097, 0.25], [0.09, 0.286], [0.068, 0.309], [0.03, 0.317], [-0.04, 0.317], [-0.085, 0.3], [-0.095, 0.2]];
const RIMS = [[0.05, 0.001], [0.052, 0.03], [0.04, 0.05], [0.022, 0.07], [0.026, 0.14], [0.05, 0.168], [0.07, 0.186], [0.068, 0.2], [0.05, 0.204]];

function model(fine) {
  const body = new Body();
  const arch = fine ? ROUND : [-1, -0.8, -0.35, 0.35, 0.8, 1];
  const ends = fine ? [1.8, 1.9, 1.98, 2.04, 2.085, 2.113, 2.125] : [1.92, 2.06, 2.125];
  const middle = fine ? [-0.7, -0.35, 0, 0.35, 0.7] : [0];
  const stations = [...ends.map((z) => -z), ...arch.map((k) => -AXLE + k * ARCH), ...middle, ...arch.map((k) => AXLE + k * ARCH), ...ends].sort((a, b) => a - b);
  // Across the car: over the top, round the shoulder, down the side.
  const half = fine
    ? [...[0, 0.3, 0.6, 0.84].map((f) => ["top", f]), ...[0, 0.25, 0.5, 0.75, 1].map((f) => ["edge", f]), ...[0.12, 0.27, 0.43, 0.59, 0.75, 0.9, 1].map((f) => ["side", f])]
    : [["top", 0], ["top", 0.6], ["edge", 0], ["edge", 0.5], ["edge", 1], ["side", 0.35], ["side", 0.7], ["side", 1]];
  const last = half.length - 1;
  const place = (z, [part, f], side) => {
    const [wide, top, low] = [WIDE(z), TOP(z), foot(z)];
    const r = Math.min(0.085, (top - low) * 0.4);
    const start = wide - r * 1.25;
    const lid = (x) => top - 0.036 * (x / wide) ** 2;
    if (part === "top") return [side * start * f, lid(start * f), z];
    const under = lid(start) - r;
    const out = flank(wide, under, z);
    const a = (f * Math.PI) / 2;
    if (part === "edge") return [side * (start + (out - start) * Math.sin(a)), under + r * Math.cos(a), z];
    const y = mix(under, low, f);
    return [side * flank(wide, y, z), y, z];
  };
  body.net(stations.length - 1, last * 2, (i, k) => place(stations[i], half[Math.abs(k - last)], k < last ? -1 : 1), SHEET, [0, 0.6, 0]);
  // From the lower edge inwards: the floor, and the inside of the arches.
  for (const side of [-1, 1]) body.net(stations.length - 1, 1, (i, k) => {
    const [x, y, z] = place(stations[i], ["side", 1], side);
    return k ? [side * 0.54, y + 0.005, z] : [x - side * 0.004, y, z];
  }, BLACK, [0, 0.9, 0]);
  // Nobody can look right through it.
  body.box([0, 0.47, 0], [1.1, 0.44, 3.96], BLACK);
  // The cabin: rings from the belt up to the roof, and then inwards.
  const levels = fine ? [[0, 0], [0.3, 0], [0.6, 0], [0.86, 0], [0.97, 0.012], [1, 0.04], [1, 0.09], [1, 0.18], [1, 0.36], [1, 0.65], [1, 1]] : [[0, 0], [0.55, 0], [0.93, 0], [1, 0.06], [1, 0.3], [1, 1]];
  const around = fine ? 44 : 20;
  body.net(levels.length - 1, around, (i, k) => {
    const [s, q] = levels[i];
    const a = ((k + 0.5) / around) * Math.PI * 2;
    const [front, back] = [mix(1.05, 0.45, s), mix(-1.46, -0.8, s)];
    const [x, z] = [(mix(0.768, 0.588, s) + 0.014 * Math.sin(Math.PI * s)) * (1 - q), ((front - back) / 2) * (1 - q)];
    return [round(Math.sin(a), 0.3) * x, mix(0.905, 1.395, s) + 0.082 * (1 - (1 - q) ** 2.6), (front + back) / 2 + round(Math.cos(a), 0.3) * z];
  }, SHEET, [0, 0.9, -0.2], { closed: true });
  // Wheels.
  const sides = fine ? 24 : 12;
  const tyre = fine ? TYRES : [[0.07, 0.2], [0.095, 0.27], [0.06, 0.315], [-0.08, 0.31]];
  const rim = fine ? RIMS : [[0.045, 0.001], [0.03, 0.12], [0.07, 0.2]];
  for (const side of [-1, 1]) for (const z of [-AXLE, AXLE]) body.wheel(0.728, z, side, tyre, sides, TYRE, 0).wheel(0.728, z, side, rim, sides, RIM, -0.4);
  // Bumpers run around the corners.
  const long = fine ? 18 : 6;
  const thick = fine ? 8 : 4;
  for (const end of [-1, 1]) body.net(long, thick, (i, k) => {
    const u = (i / long - 0.5) * Math.PI;
    const b = ((k + 0.5) / thick) * Math.PI * 2;
    const [x, z] = [0.8 * round(Math.sin(u), 0.34), 1.76 + 0.385 * Math.cos(u) ** 0.34];
    const [nx, nz] = [round(Math.sin(u), 1.6), Math.cos(u) ** 1.6];
    const l = Math.hypot(nx, nz) || 1;
    const out = 0.042 * round(Math.cos(b), 0.55);
    return [x + (nx / l) * out, 0.455 + 0.075 * round(Math.sin(b), 0.55), end * (z + (nz / l) * out)];
  }, PLASTIC, [0, 0.455, end * 1.9], { closed: true });
  const smooth = { soft: fine ? 0.3 : 0.2, fine: fine ? 3 : 1 };
  for (const side of [-1, 1]) {
    body.pad([side * 0.565, 0.632, 2.035], [0.33, 0.135, 0.13], LAMP, { ...smooth, lean: 0.42 });
    body.pad([side * 0.585, 0.735, -2.05], [0.36, 0.15, 0.1], TAIL, { ...smooth, lean: -0.22, turn: side * 0.1 });
    body.pad([side * 0.905, 1.0, 0.72], [0.19, 0.115, 0.085], PLASTIC, { ...smooth, turn: side * 0.18 });
  }
  body.plate(0.452, 2.196, 0).plate(0.67, -2.124, -0.12).shade(0.84, 2.08, SHADE);
  if (fine) body.pad([-0.5, 0.262, -2.1], [0.06, 0.05, 0.22], RIM, { soft: 0.8 });
  return body;
}

/** A city bus of eleven metres. */
function coach() {
  const body = new Body();
  const { front, back, hub, arch } = BUS;
  const END = 5.6;
  /** Its corners are round: 1 at the very end, 0 a little further in. */
  const bend = (z) => 1 - Math.sqrt(1 - Math.min(1, Math.max(0, 1 - (END - Math.abs(z)) / 0.34)) ** 2);
  const foot = (z) => {
    const off = Math.abs(z - (z > 0 ? front : back));
    return off < arch ? hub + Math.sqrt(arch * arch - off * off) : 0.36;
  };
  const corner = [5.27, 5.36, 5.45, 5.52, 5.57, 5.592, END];
  const rows = [...corner.map((z) => -z), ...ROUND.map((k) => back + k * arch), -4.5, -1.6, 0, 1.6, ...ROUND.map((k) => front + k * arch), 4.8, ...corner].sort((a, b) => a - b).map((z) => [z, 1]);
  // The flat faces at both ends close like curtains.
  const face = [[0.004, 0.985], [0.012, 0.9], [0.03, 0.5], [0.035, 0.001]];
  const all = [...face.map(([out, s]) => [-END - out, s]).reverse(), ...rows, ...face.map(([out, s]) => [END + out, s])];
  const half = [...[0, 0.35, 0.7, 0.92].map((f) => ["top", f]), ...[0, 0.25, 0.5, 0.75, 1].map((f) => ["edge", f]), ...[0.06, 0.2, 0.4, 0.6, 0.75, 0.88, 1].map((f) => ["side", f])];
  const last = half.length - 1;
  const place = ([z, s], [part, f], side) => {
    const [wide, top, low] = [1.25 - 0.2 * bend(z), 2.97 - 0.17 * bend(z), foot(z)];
    const [r, a] = [0.2, (f * Math.PI) / 2];
    const [x, y] = part === "top" ? [(wide - r) * f, top - 0.03 * f * f] : part === "edge" ? [wide - r + r * Math.sin(a), top - 0.03 - r + r * Math.cos(a)] : [wide, mix(top - 0.03 - r, low, f)];
    // The windscreen leans back a little.
    return [side * x * s, y, z - (z > 4.5 ? 0.13 * Math.max(0, (y - 1.15) / 1.8) ** 1.4 * Math.min(1, (z - 4.5) / 0.8) : 0)];
  };
  body.net(all.length - 1, last * 2, (i, k) => place(all[i], half[Math.abs(k - last)], k < last ? -1 : 1), COACH, [0, 1.6, 0]);
  for (const side of [-1, 1]) body.net(rows.length - 1, 1, (i, k) => {
    const [x, y, z] = place(rows[i], ["side", 1], side);
    return k ? [side * 0.8, y + 0.005, z] : [x - side * 0.004, y, z];
  }, BLACK, [0, 1.6, 0]);
  body.box([0, 0.73, 0], [1.64, 0.64, 10.6], BLACK);
  const larger = (outline) => outline.map(([out, r]) => [out * 1.5, r * 1.513]);
  for (const side of [-1, 1]) for (const z of [front, back]) body.wheel(1.07, z, side, larger(TYRES), 28, TYRE, 0, hub).wheel(1.07, z, side, larger(RIMS), 28, LARGE_RIM, -0.5, hub);
  for (const end of [-1, 1]) body.pad([0, 0.52, end * 5.6], [2.36, 0.25, 0.2], PLASTIC, { soft: 0.16, fine: 4 });
  for (const side of [-1, 1]) {
    body.pad([side * 0.84, 0.93, 5.62], [0.4, 0.23, 0.07], LAMP);
    body.pad([side * 0.99, 1.1, -5.61], [0.15, 0.5, 0.07], TAIL);
    body.pad([side * 1.4, 2.12, 5.42], [0.2, 0.36, 0.1], PLASTIC, { turn: side * 0.2 }).box([side * 1.26, 2.33, 5.42], [0.3, 0.03, 0.03], PLASTIC);
  }
  for (const z of [-3.2, 1.1]) body.pad([0, 3, z], [0.95, 0.16, 1.15], COACH, { soft: 0.2 });
  return body.shade(1.24, 5.56, LARGE_SHADE);
}

const made = {};
const MAKE = { near: () => model(true), far: () => model(false), bus: coach };
/** The shape of a car that is "near" or "far", or of a "bus". */
export const carShape = (name) => (made[name] ??= MAKE[name]());
