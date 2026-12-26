// The furniture of your house, put together from simple shapes. Each piece stands on the floor, hangs on a wall or under
// a ceiling, and looks along +z; the plan of the rooms says where it goes and which way it turns.
import * as THREE from "../../vendor/three.module.min.js";
import { dice } from "../map/shape.js";
import { PIECES, SHEET } from "./pictures.js";
import { Shape } from "./shapes.js";
import { STUFF, stuffOf } from "./stuff.js";

const [WOOD, DARK, HONEY, CREAM, BRASS, IRON] = ["#6b4124", "#2b1911", "#b07a40", "#e8dcc1", "#c4923a", "#2a2f31"];
const [RED, BLUE, GREEN, YELLOW] = ["#b8372a", "#2f5f8c", "#5f8f78", "#e2a62f"];
const FLAT = [-Math.PI / 2, 0, 0];

/** A box whose edges are a little round, so that they catch the light. */
function bevel(w, h, d, r = 0.012) {
  const half = [w / 2, h / 2, d / 2];
  r = Math.min(r, ...half.map((v) => v * 0.9));
  const position = [];
  const normal = [];
  const index = [];
  const sign = (corner, axis) => ((corner >> axis) & 1 ? 1 : -1);
  for (let corner = 0; corner < 8; corner++)
    for (let axis = 0; axis < 3; axis++)
      for (let i = 0; i < 3; i++) {
        position.push(sign(corner, i) * (i === axis ? half[i] : half[i] - r));
        normal.push(i === axis ? sign(corner, i) : 0);
      }
  const at = (n, i) => position[n * 3 + i];
  const face = (a, b, c) => {
    const [ux, uy, uz, vx, vy, vz] = [0, 1, 2].map((i) => at(b, i) - at(a, i)).concat([0, 1, 2].map((i) => at(c, i) - at(a, i)));
    const out = (uy * vz - uz * vy) * (at(a, 0) + at(b, 0) + at(c, 0)) + (uz * vx - ux * vz) * (at(a, 1) + at(b, 1) + at(c, 1)) + (ux * vy - uy * vx) * (at(a, 2) + at(b, 2) + at(c, 2));
    index.push(...(out > 0 ? [a, b, c] : [a, c, b]));
  };
  for (let axis = 0; axis < 3; axis++) {
    const [b, c] = [(axis + 1) % 3, (axis + 2) % 3];
    for (const s of [0, 1 << axis]) {
      const loop = [s, s | (1 << b), s | (1 << b) | (1 << c), s | (1 << c)].map((corner) => corner * 3 + axis);
      face(loop[0], loop[1], loop[2]);
      face(loop[0], loop[2], loop[3]);
    }
    for (const s of [0, 1 << axis, 1 << b, (1 << axis) | (1 << b)]) {
      const loop = [s * 3 + axis, (s | (1 << c)) * 3 + axis, (s | (1 << c)) * 3 + b, s * 3 + b];
      face(loop[0], loop[1], loop[2]);
      face(loop[0], loop[2], loop[3]);
    }
  }
  for (let corner = 0; corner < 8; corner++) face(corner * 3, corner * 3 + 1, corner * 3 + 2);
  return skin(position, index, normal);
}
const skin = (position, index, normal) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  if (normal) g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  else g.computeVertexNormals();
  return g;
};
/** A net of points, closed into a skin. */
export function net(columns, rows, point) {
  const position = [];
  const index = [];
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i <= columns; i++) {
      position.push(...point(i / columns, j / rows));
      if (!i || !j) continue;
      const a = j * (columns + 1) + i;
      index.push(a - columns - 2, a - columns - 1, a, a - columns - 2, a, a - 1);
    }
  return skin(position, index);
}
/** Something soft and stuffed. */
const pillow = (w, h, d, full = 0.36) => {
  const side = (s) =>
    net(9, 9, (u, v) => {
      const [x, y] = [u * 2 - 1, v * 2 - 1];
      const thick = Math.max(0, (1 - x ** 4) * (1 - y ** 4)) ** full;
      return [((x * w) / 2) * (1 - 0.07 * y * y) * s, ((y * h) / 2) * (1 - 0.07 * x * x), (thick * d * s) / 2];
    });
  return [side(1), side(-1)];
};

/** A tube along a line of points that is not equally thick everywhere: arms, tails, necks. */
export function snake(points, thick, along = 16, sides = 8) {
  const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  const { normals, binormals } = curve.computeFrenetFrames(along);
  const at = Array.from({ length: along + 1 }, (_, i) => curve.getPointAt(i / along));
  return net(sides, along, (u, v) => {
    const i = Math.round(v * along);
    const [a, r] = [u * Math.PI * 2, thick(v)];
    const [n, b] = [Math.cos(a) * r, Math.sin(a) * r];
    return [at[i].x + normals[i].x * n + binormals[i].x * b, at[i].y + normals[i].y * n + binormals[i].y * b, at[i].z + normals[i].z * n + binormals[i].z * b];
  });
}

let parts = 0;
export class Thing extends Shape {
  /** `usual` is what its dull parts are made of. With `all` everything is, but for metal and eyes. */
  constructor(usual = "paint", all = false) {
    super();
    this.sway = [];
    // Where a corner lies on its own part, the longest way first, and the number of that part: so the grain of the wood
    // runs along every leg and every board, whichever way it is turned.
    this.own = [];
    this.usual = usual;
    this.all = all;
  }
  add(geometry, color, options = {}) {
    const { gloss = 0.1, through = 0, sway, size = 1 } = options;
    const first = this.position.length / 3;
    const guess = stuffOf(color, gloss, through, this.usual);
    const made = STUFF.indexOf(options.made ?? (this.all && guess !== "metal" && color !== "#0a0a0a" ? this.usual : guess));
    super.add(geometry, color, { ...options, grow: made });
    for (let i = first * 3; i < this.position.length; i += 3) this.sway.push(sway ? sway(this.position[i], this.position[i + 1], this.position[i + 2]) : 0);
    geometry.computeBoundingBox();
    const { min, max } = geometry.boundingBox;
    const scale = Array.isArray(size) ? size : [size, size, size];
    const long = [0, 1, 2].map((a) => (max.getComponent(a) - min.getComponent(a)) * Math.abs(scale[a]));
    const [a, b, c] = [0, 1, 2].sort((p, q) => long[q] - long[p] || p - q);
    const { array } = geometry.attributes.position;
    const part = (++parts * 0.6180339) % 1;
    for (let i = 0; i < array.length; i += 3) this.own.push((array[i + a] - min.getComponent(a)) * scale[a], (array[i + b] - min.getComponent(b)) * scale[b], (array[i + c] - min.getComponent(c)) * scale[c], part);
    return this;
  }
  block(w, h, d, color, options, r) {
    return this.add(bevel(w, h, d, r), color, options);
  }
  pillow(w, h, d, color, options, full) {
    for (const half of pillow(w, h, d, full)) this.add(half, color, options);
    return this;
  }
  geometry() {
    return super.geometry().setAttribute("aSway", new THREE.BufferAttribute(new Float32Array(this.sway), 1)).setAttribute("aOwn", new THREE.BufferAttribute(new Float32Array(this.own), 4));
  }
}

/** Flat pictures from the sheet. */
class Pictures {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.gloss = [];
    this.index = [];
  }
  put(name, w, h, { at = [0, 0, 0], turn = [0, 0, 0], gloss = 0.05, round = false, wave = 0, cut = [0, 1] } = {}) {
    const [left, top, wide, high] = PIECES[name];
    const g = round ? new THREE.CircleGeometry(w / 2, 40) : new THREE.PlaneGeometry(w, h, wave ? 14 : 1, wave ? 20 : 1);
    const p = g.attributes.position;
    // A carpet is never quite flat, least of all after three hundred years.
    if (wave) for (let i = 0; i < p.count; i++) p.setZ(i, wave * (0.5 + 0.5 * Math.sin(p.getX(i) * 5.1 + p.getY(i) * 2.3) * Math.cos(p.getY(i) * 4.3 - p.getX(i))));
    if (wave) g.computeVertexNormals();
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(1, 1, 1));
    const v = new THREE.Vector3();
    const first = this.position.length / 3;
    for (let i = 0; i < p.count; i++) {
      const [a, b] = [g.attributes.uv.getX(i), cut[0] + g.attributes.uv.getY(i) * (cut[1] - cut[0])];
      this.uv.push((left + 1 + a * (wide - 2)) / SHEET[0], 1 - (top + 1 + (1 - b) * (high - 2)) / SHEET[1]);
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.position.push(v.x, v.y, v.z);
      v.fromBufferAttribute(g.attributes.normal, i).transformDirection(matrix);
      this.normal.push(v.x, v.y, v.z);
      this.gloss.push(gloss);
    }
    for (const i of g.index.array) this.index.push(first + i);
    return this;
  }
}

const box4 = (x, z) => [[-x, -z], [x, -z], [-x, z], [x, z]];
const speckle = (hex, amount = 0.25) => {
  const base = new THREE.Color(hex).toArray();
  return (v) => base.map((c) => c * (1 - amount + amount * 2 * (0.5 + 0.5 * Math.sin(v.x * 91 + v.y * 57 + v.z * 73))));
};
const plate = [[0.001, 0.007], [0.06, 0.006], [0.1, 0.016], [0.112, 0.021], [0.11, 0.027], [0.062, 0.014], [0.001, 0.014]];
const cup = [[0.001, 0], [0.024, 0], [0.026, 0.006], [0.037, 0.03], [0.041, 0.068], [0.038, 0.068], [0.034, 0.032], [0.022, 0.012], [0.001, 0.01]];
const leg = [[0.02, 0], [0.026, 0.02], [0.02, 0.05], [0.034, 0.16], [0.024, 0.24], [0.03, 0.5], [0.038, 0.62], [0.034, 0.72]];

const MAKE = {
  chair({ hard: s }, { tone = "#7d4a25", high }) {
    const o = { gloss: 0.4 };
    s.tube(0.2, 0.19, 0.03, tone, { ...o, at: [0, 0.455, 0] }, 22).ring(0.2, 0.015, tone, { ...o, at: [0, 0.462, 0], turn: FLAT }, 6, 22).tube(0.165, 0.165, 0.006, "#c9a468", { gloss: 0.1, at: [0, 0.473, 0], made: "wicker" }, 18);
    for (const [x, z] of box4(0.14, 0.14)) s.bent([[x * 0.95, 0.45, z * 0.95], [x * 1.04, 0.24, z * 1.08], [x * 1.25, 0, z * 1.32]], 0.014, tone, o, 5, 6);
    s.ring(0.158, 0.008, tone, { ...o, at: [0, 0.21, 0], turn: FLAT }, 5, 18);
    s.bent([[-0.17, 0.45, -0.11], [-0.195, 0.68, -0.19], [-0.14, 0.88, -0.23], [0, 0.94, -0.24], [0.14, 0.88, -0.23], [0.195, 0.68, -0.19], [0.17, 0.45, -0.11]], 0.014, tone, o, 20, 6);
    s.bent([[-0.09, 0.45, -0.15], [-0.105, 0.64, -0.19], [-0.06, 0.78, -0.21], [0, 0.81, -0.215], [0.06, 0.78, -0.21], [0.105, 0.64, -0.19], [0.09, 0.45, -0.15]], 0.009, tone, o, 14, 5);
    if (high) s.pillow(0.36, 0.36, 0.11, "#d8a33a", { at: [0, 0.52, 0], turn: FLAT, made: "cloth" }).pillow(0.34, 0.34, 0.1, "#3f6f8c", { at: [0.01, 0.6, 0.01], turn: [FLAT[0], 0, 0.3], made: "cloth" });
  },
  party({ hard: s, soft }, one, seed) {
    const [w, d, h] = [0.96, 1.95, 0.76];
    for (const [x, z] of box4(0.4, 0.88)) s.turned(leg, DARK, { at: [x, 0, z], gloss: 0.4 }, 10);
    s.block(w, 0.03, d, CREAM, { at: [0, h - 0.015, 0], gloss: 0.04 });
    // The cloth hangs over the edge in folds, longest at the corners.
    const round = (t) => {
      const [a, b] = [w / 2, d / 2];
      let k = t * 4 * (a + b);
      for (const [x, z, dx, dz, long] of [[-a, b, 1, 0, 2 * a], [a, b, 0, -1, 2 * b], [a, -b, -1, 0, 2 * a], [-a, -b, 0, 1, 2 * b]]) {
        if (k <= long) return [x + dx * k, z + dz * k, -dz, dx, Math.min(k, long - k)];
        k -= long;
      }
      return [-a, b, 0, 1, 0];
    };
    const base = new THREE.Color(CREAM).toArray();
    const band = new THREE.Color("#b0382a").toArray();
    soft.add(net(210, 6, (u, v) => {
      const [x, z, nx, nz, corner] = round(Math.min(0.99999, u));
      const down = v * (0.23 + 0.09 * Math.exp(-corner * 14));
      const out = 0.004 + v * (0.018 + 0.016 * Math.sin(u * 190) + 0.05 * Math.exp(-corner * 12));
      const [cx, cz] = [Math.abs(x) > w / 2 - 0.001 ? Math.sign(x) : 0, Math.abs(z) > d / 2 - 0.001 ? Math.sign(z) : 0];
      const l = Math.hypot(cx, cz) || 1;
      return [x + (cx || nx * 0) * (out / l), h + 0.001 - down, z + (cz || nz * 0) * (out / l)];
    }), CREAM, { sway: (x, y) => (h - y) * 0.05, tint: (v) => (v.y < h - 0.17 && v.y > h - 0.2 ? band : base) });
    for (const x of [-0.31, 0.31])
      for (const z of [-0.62, 0, 0.62]) {
        const colour = [RED, BLUE, YELLOW][Math.floor(seed() * 3)];
        const [px, pz] = [x + seed() * 0.03, z + seed() * 0.06];
        const rim = new THREE.Color(colour).toArray();
        const white = new THREE.Color("#ece5d3").toArray();
        s.turned(plate, CREAM, { at: [px, h, pz], gloss: 0.8, tint: (v) => (Math.hypot(v.x - px, v.z - pz) > 0.092 ? rim : white) }, 22);
        const over = seed() < 0.3;
        s.turned(cup, colour, { at: [x * 0.62, h + (over ? 0.04 : 0), z + 0.19], turn: over ? [0, 0, 1.6] : [0, 0, 0], gloss: 0.8 }, 14);
        for (const [i, dz] of [[0, -0.14], [1, 0.14]]) s.block(0.15, 0.004, i ? 0.012 : 0.018, "#c9c6bb", { at: [px, h + 0.004, pz + dz], turn: [0, seed() * 0.2 - 0.1, 0], gloss: 1 }, 0.002);
        if (seed() < 0.75) s.tube(0.002, 0.058, 0.14, [RED, BLUE, YELLOW, "#d9d0b4"][Math.floor(seed() * 4)], { at: [px * 0.96, h + 0.09, pz], turn: [seed() * 0.3, 0, seed() * 0.3 - 0.15], made: "paper" }, 14, true);
      }
    // The cake has turned into a sponge. A real one.
    s.turned([[0.001, 0], [0.09, 0], [0.03, 0.02], [0.02, 0.09], [0.2, 0.11], [0.205, 0.12], [0.001, 0.12]], "#d6dcd4", { at: [0, h, 0], gloss: 0.9 }, 26);
    for (const [r, y, tall] of [[0.165, 0.12, 0.11], [0.105, 0.22, 0.09]]) {
      const g = new THREE.SphereGeometry(1, 34, 18);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, py, z] = [p.getX(i), p.getY(i), p.getZ(i)];
        const a = Math.atan2(z, x);
        const lump = 1 + 0.05 * Math.sin(a * 7 + py * 5) + 0.045 * Math.sin(a * 13 - py * 9) + 0.03 * Math.sin(a * 23 + py * 17);
        const q = Math.min(1, Math.hypot(x, z) * 1.5);
        const l = Math.hypot(x, z) || 1;
        p.setXYZ(i, (x / l) * q * r * lump, (Math.max(-0.8, Math.min(0.8, py * 1.1)) * 0.5 + 0.4) * tall * (1 + (lump - 1) * 0.8), (z / l) * q * r * lump);
      }
      g.computeVertexNormals();
      s.add(g, "#e0a23c", { at: [0, h + y, 0], through: 0.5, tint: speckle("#e8a838", 0.34), made: "sponge" });
    }
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * 6.283;
      s.tube(0.0055, 0.0055, 0.075, ["#d6503a", "#e8e0cc", "#4f8fb0"][i % 3], { at: [Math.cos(a) * 0.075, h + 0.335, Math.sin(a) * 0.075], turn: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.1], gloss: 0.3, made: "rubber" }, 7);
    }
  },
  rug({ art }, { w, d }) {
    art.put("rug", w, d, { at: [0, 0.012, 0], turn: FLAT, wave: 0.022 });
  },
  runner({ art }, { w, d }) {
    for (const s of [-1, 1]) art.put("runner", w, d / 2, { at: [0, 0.01, (s * d) / 4], turn: FLAT, wave: 0.012 });
  },
  kidrug({ art, hard: s }) {
    s.tube(0.71, 0.71, 0.014, "#d9cfb2", { at: [0, 0.007, 0] }, 40);
    art.put("kidrug", 1.4, 1.4, { at: [0, 0.0155, 0], turn: FLAT, round: true });
  },
  piano({ hard: s, art }) {
    const [c, o] = ["#341a10", { gloss: 0.8 }];
    s.block(1.46, 1.16, 0.27, c, { ...o, at: [0, 0.63, -0.155] }, 0.02).block(1.52, 0.036, 0.36, c, { ...o, at: [0, 1.222, -0.12] }, 0.014).block(1.44, 0.09, 0.32, c, { ...o, at: [0, 0.655, 0.12] }).block(1.46, 0.09, 0.46, c, { ...o, at: [0, 0.045, -0.06] });
    s.block(1.3, 0.02, 0.15, "#eadfc3", { at: [0, 0.708, 0.195], gloss: 0.7 }, 0.004).block(1.32, 0.05, 0.022, c, { ...o, at: [0, 0.73, 0.108] }).block(1.3, 0.004, 0.012, "#8e2b22", { at: [0, 0.72, 0.124] }, 0.002);
    for (let i = 1; i < 36; i++) {
      s.box(0.0022, 0.004, 0.148, "#4d4636", { at: [-0.65 + (i * 1.3) / 36, 0.7175, 0.195] });
      if (![0, 3].includes(i % 7)) s.block(0.019, 0.017, 0.092, "#0c0a09", { at: [-0.65 + (i * 1.3) / 36, 0.726, 0.168], gloss: 0.8 }, 0.004);
    }
    for (const x of [-0.7, 0.7]) {
      s.block(0.055, 0.15, 0.3, c, { ...o, at: [x, 0.72, 0.13] }, 0.02).turned(leg.map(([r, y]) => [r * 1.25, y * 0.85]), c, { ...o, at: [x, 0, 0.23] }, 12);
      s.bent([[x * 0.8, 0.98, -0.02], [x * 0.8, 0.96, 0.06], [x * 0.8, 1.0, 0.1]], 0.007, BRASS, { gloss: 1 }, 8, 6).turned([[0.001, 0], [0.034, 0.004], [0.012, 0.012], [0.014, 0.04], [0.001, 0.04]], BRASS, { at: [x * 0.8, 1.0, 0.1], gloss: 1 }, 12).tube(0.011, 0.012, 0.1, CREAM, { at: [x * 0.8, 1.08, 0.1], gloss: 0.3 }, 8);
    }
    for (const x of [-0.36, 0.36]) s.block(0.6, 0.38, 0.012, "#44230f", { ...o, at: [x, 0.36, -0.016] }, 0.02).block(0.5, 0.28, 0.014, c, { ...o, at: [x, 0.36, -0.01] }, 0.02);
    s.block(0.72, 0.012, 0.05, c, { ...o, at: [0, 0.86, 0.01] }).block(0.72, 0.26, 0.012, c, { ...o, at: [0, 0.98, -0.005], turn: [-0.14, 0, 0] });
    art.put("notes", 0.4, 0.26, { at: [0, 0.995, 0.012], turn: [-0.14, 0, 0.03] });
    for (const x of [-0.07, 0.07]) s.block(0.035, 0.012, 0.11, BRASS, { at: [x, 0.06, 0.2], gloss: 1 }, 0.005);
  },
  stool({ hard: s }) {
    s.tube(0.17, 0.17, 0.02, DARK, { at: [0, 0.47, 0], gloss: 0.6 }, 22).add(new THREE.SphereGeometry(0.17, 22, 8), "#8e2f28", { at: [0, 0.48, 0], size: [1, 0.3, 1] }).turned([[0.03, 0.12], [0.045, 0.16], [0.02, 0.24], [0.03, 0.46]], DARK, { gloss: 0.6 }, 12);
    for (let i = 0; i < 3; i++) s.bent([[0, 0.17, 0], [Math.sin(i * 2.09) * 0.12, 0.15, Math.cos(i * 2.09) * 0.12], [Math.sin(i * 2.09) * 0.2, 0.01, Math.cos(i * 2.09) * 0.2]], 0.017, DARK, { gloss: 0.6 }, 8, 6);
  },
  sofa({ hard: s, soft }) {
    const c = "#c04a2c";
    const o = { gloss: 0.06 };
    s.block(1.72, 0.22, 0.76, c, { ...o, at: [0, 0.25, 0] }, 0.05).block(1.74, 0.5, 0.2, c, { ...o, at: [0, 0.52, -0.3], turn: [-0.13, 0, 0] }, 0.09);
    for (const x of [-0.42, 0.42]) s.pillow(0.88, 0.7, 0.26, c, { ...o, at: [x, 0.41, 0.06], turn: FLAT }, 0.2);
    for (const x of [-0.89, 0.89]) {
      s.block(0.17, 0.42, 0.78, c, { ...o, at: [x, 0.33, 0] }, 0.05).tube(0.105, 0.105, 0.8, c, { ...o, at: [x, 0.55, 0], turn: [Math.PI / 2, 0, 0] }, 18).tube(0.03, 0.03, 0.81, "#8a3018", { ...o, at: [x, 0.55, 0], turn: [Math.PI / 2, 0, 0] }, 10);
      for (const z of [-0.3, 0.3]) s.turned([[0.018, 0], [0.034, 0.05], [0.026, 0.14]], DARK, { at: [x * 0.96, 0, z], gloss: 0.5 }, 10);
    }
    for (let i = 0; i < 9; i++) s.ball(0.014, "#8a3018", { at: [-0.72 + i * 0.18, 0.6 + (i % 2) * 0.08, -0.185 - (i % 2) * 0.012] }, 8, 6);
    s.pillow(0.4, 0.4, 0.16, "#d9a233", { at: [-0.62, 0.66, -0.06], turn: [-0.35, 0.3, 0.12] }).pillow(0.38, 0.38, 0.15, "#1f4e52", { at: [0.6, 0.65, -0.05], turn: [-0.4, -0.35, -0.2] });
    // A blanket over the back, for one who never got up again to put it away.
    const [a, b] = ["#e3d5b2", "#5a7f86"].map((hex) => new THREE.Color(hex).toArray());
    soft.add(net(16, 16, (u, v) => {
      const x = 0.08 + u * 0.52;
      const k = v * 1.25;
      const [y, z] = k < 0.45 ? [0.36 + k, -0.445 + k * 0.05] : k < 0.65 ? [0.81 - Math.abs(k - 0.55) * 0.12, -0.42 + (k - 0.45) * 1.05] : [0.795 - (k - 0.65) * 0.62, -0.21 + (k - 0.65) * 0.2];
      return [x + Math.sin(v * 9) * 0.012, y + Math.sin(u * 22) * 0.006, z + Math.sin(u * 19 + v * 3) * 0.008];
    }), "#e3d5b2", { tint: (v) => (Math.sin(v.x * 60) > 0.35 || Math.sin(v.y * 52) > 0.6 ? b : a) });
  },
  lamp({ hard: s }) {
    s.turned([[0.001, 0.03], [0.05, 0.03], [0.13, 0.012], [0.14, 0]], BRASS, { gloss: 0.9 }, 20).tube(0.011, 0.011, 1.42, BRASS, { at: [0, 0.73, 0], gloss: 0.9 }, 8);
    s.turned([[0.12, 0.3], [0.128, 0.29], [0.2, 0.02], [0.205, 0]], "#dcae5e", { at: [0.01, 1.32, 0], turn: [0.09, 0, -0.07], through: 1 }, 24).turned([[0.196, 0], [0.118, 0.29]], "#dcae5e", { at: [0.01, 1.32, 0], turn: [0.09, 0, -0.07], through: 1 }, 24);
    for (let i = 0; i < 20; i++) s.bent([[Math.sin(i * 0.314) * 0.205, 1.32, Math.cos(i * 0.314) * 0.205], [Math.sin(i * 0.314) * 0.206, 1.28, Math.cos(i * 0.314) * 0.206]], 0.004, "#a4442c", {}, 2, 4);
  },
  books({ hard: s }, one, seed) {
    const [w, h, d] = [1.3, 2.05, 0.33];
    const o = { gloss: 0.35 };
    for (const x of [-w / 2 + 0.018, w / 2 - 0.018]) s.block(0.036, h - 0.06, d, WOOD, { ...o, at: [x, h / 2 - 0.02, 0] });
    s.block(w, h - 0.1, 0.02, "#4a2b17", { at: [0, h / 2, -d / 2 + 0.012] }).block(w + 0.07, 0.05, d + 0.04, WOOD, { ...o, at: [0, h - 0.025, 0.01] }, 0.018).block(w + 0.03, 0.09, d + 0.02, WOOD, { ...o, at: [0, 0.045, 0.01] });
    const floors = [0.1, 0.47, 0.84, 1.18, 1.5, 1.78];
    floors.forEach((y, row) => {
      s.block(w - 0.07, 0.024, d - 0.03, WOOD, { ...o, at: [0, y - 0.012, 0.005] });
      let x = -w / 2 + 0.05;
      const top = (floors[row + 1] ?? h - 0.06) - y - 0.05;
      while (x < w / 2 - 0.12) {
        const roll = seed();
        const c = ["#8c2f24", "#2c4d63", "#bb8a3a", "#3d5a3c", "#d6c7a2", "#5c3350", "#a5542c", "#26343a"][Math.floor(seed() * 8)];
        if (roll < 0.08) {
          // A few lie on their sides.
          for (let i = 0; i < 3; i++) s.block(0.21, 0.032, 0.16, ["#8c2f24", "#d6c7a2", "#2c4d63"][i], { made: "cloth", at: [x + 0.12, y + 0.017 + i * 0.033, 0.02], turn: [0, seed() * 0.3 - 0.15, 0] }, 0.005);
          x += 0.25;
          continue;
        }
        if (roll < 0.13) {
          x += 0.1 + seed() * 0.1;
          continue;
        }
        const thick = 0.02 + seed() * 0.032;
        const tall = Math.min(top, 0.17 + seed() * 0.13);
        const deep = 0.14 + seed() * 0.06;
        const lean = seed() < 0.12 ? 0.16 : 0;
        s.block(thick - 0.002, tall, deep, c, { at: [x + thick / 2 + lean * 0.06, y + tall / 2, 0.13 - deep / 2 + seed() * 0.02], turn: [0, 0, -lean], gloss: 0.2, made: "cloth" }, 0.005);
        if (seed() < 0.6) s.block(thick - 0.001, 0.008, deep + 0.002, BRASS, { at: [x + thick / 2 + lean * 0.06, y + tall * 0.78, 0.13 - deep / 2 + 0.01], turn: [0, 0, -lean], gloss: 0.9 }, 0.001);
        x += thick + lean * 0.12;
      }
    });
    // A globe on top.
    const land = new THREE.Color("#8d8a4a").toArray();
    const water = new THREE.Color("#2f6b86").toArray();
    s.ball(0.12, BLUE, { at: [0.34, h + 0.2, 0], gloss: 0.6, tint: (v) => (Math.sin(v.x * 31) + Math.sin(v.y * 27 + 1) + Math.sin(v.z * 29 + v.x * 12) > 0.7 ? land : water) }, 26, 18).ring(0.135, 0.006, BRASS, { at: [0.34, h + 0.2, 0], turn: [0, 0.6, 0.4], gloss: 1 }, 6, 28).turned([[0.001, 0.05], [0.014, 0.045], [0.02, 0.02], [0.075, 0.01], [0.08, 0]], DARK, { at: [0.34, h, 0], gloss: 0.6 }, 16);
  },
  clock({ hard: s, art }) {
    const [c, o] = ["#5a2f18", { gloss: 0.6 }];
    s.block(0.5, 0.32, 0.36, c, { ...o, at: [0, 0.16, 0] }, 0.018).block(0.44, 0.03, 0.32, c, { ...o, at: [0, 0.335, 0] }).block(0.36, 1.06, 0.26, c, { ...o, at: [0, 0.87, -0.02] }).block(0.24, 0.9, 0.012, "#0d0f0e", { at: [0, 0.87, 0.113], gloss: 0.9 }).block(0.48, 0.05, 0.35, c, { ...o, at: [0, 1.42, 0] }, 0.02).block(0.46, 0.44, 0.31, c, { ...o, at: [0, 1.66, 0] });
    for (const [x, y, w, h] of [[-0.135, 0.87, 0.03, 0.96], [0.135, 0.87, 0.03, 0.96], [0, 1.335, 0.3, 0.03], [0, 0.405, 0.3, 0.03]]) s.block(w, h, 0.02, HONEY, { ...o, at: [x, y, 0.116] }, 0.008);
    s.tube(0.004, 0.004, 0.62, BRASS, { at: [0.035, 1.02, 0.122], turn: [0, 0, 0.09], gloss: 1 }, 6).tube(0.052, 0.052, 0.012, BRASS, { at: [0.062, 0.7, 0.122], turn: [Math.PI / 2, 0, 0], gloss: 1 }, 20);
    art.put("clock", 0.34, 0.34, { at: [0, 1.66, 0.158], round: true, gloss: 0.5 });
    s.ring(0.175, 0.014, BRASS, { at: [0, 1.66, 0.158], gloss: 1 }, 8, 30);
    for (const x of [-0.215, 0.215]) s.turned([[0.017, 0], [0.012, 0.06], [0.019, 0.2], [0.012, 0.34], [0.017, 0.4]], HONEY, { ...o, at: [x, 1.46, 0.15] }, 10);
    s.pushed([[0.16, 0], [0.16, 0.05], [-0.16, 0.05], [-0.16, 0]], 0.5, c, { ...o, at: [0, 1.88, 0] }, 0.01);
    for (const x of [-1, 1]) s.bent([[x * 0.24, 1.93, 0.12], [x * 0.2, 2.0, 0.12], [x * 0.1, 2.02, 0.12], [x * 0.05, 1.96, 0.12]], 0.022, c, o, 10, 8);
    s.ball(0.03, BRASS, { at: [0, 2.02, 0.1], gloss: 1 }, 12, 10);
  },
  gifts({ hard: s }) {
    for (const [w, h, d, x, y, z, a, c, r] of [[0.42, 0.26, 0.34, 0, 0, 0, 0.2, "#2f6f8c", "#e5b53c"], [0.28, 0.2, 0.26, 0.05, 0.26, 0.02, -0.3, "#c43f2e", "#efe5cc"], [0.24, 0.16, 0.2, -0.34, 0, 0.16, 0.7, "#e2a62f", "#2f5d3c"]]) {
      const at = [x, y + h / 2, z];
      s.block(w, h, d, c, { at, turn: [0, a, 0], gloss: 0.35, made: "paper" }, 0.008).block(0.035, h + 0.006, d + 0.006, r, { at, turn: [0, a, 0], gloss: 0.6, made: "cloth" }, 0.004).block(w + 0.006, h + 0.006, 0.035, r, { at, turn: [0, a, 0], gloss: 0.6, made: "cloth" }, 0.004);
      for (const k of [-1, 1]) s.ring(0.04, 0.009, r, { at: [x + Math.cos(a) * 0.035 * k, y + h + 0.03, z - Math.sin(a) * 0.035 * k], turn: [0.3, a + 0.4 * k, 0], size: [1, 0.75, 1.6], gloss: 0.6, made: "cloth" }, 5, 14);
    }
  },
  pendant({ hard: s }, { drop, tone = "#e0b45c" }) {
    s.tube(0.004, 0.004, drop, "#1a1512", { at: [0, -drop / 2, 0] }, 5).turned([[0.001, 0], [0.05, -0.004], [0.045, -0.03], [0.001, -0.035]], BRASS, { gloss: 0.8 }, 16);
    const shade = [[0.03, 0.02], [0.07, 0.0], [0.19, -0.09], [0.235, -0.19], [0.242, -0.2]];
    s.turned(shade, tone, { at: [0, -drop, 0], through: 1, gloss: 0.45, made: "china" }, 30).turned([...shade].reverse().map(([x, y]) => [Math.max(0.001, x - 0.006), y - 0.004]), "#f0e2c0", { at: [0, -drop, 0], through: 1, made: "china" }, 30).ball(0.038, "#dfe3da", { at: [0, -drop - 0.08, 0], gloss: 0.9 }, 12, 10).ring(0.24, 0.006, BRASS, { at: [0, -drop - 0.198, 0], turn: FLAT, gloss: 1 }, 6, 34);
  },
  portrait({ hard: s, art }) {
    frame(s, 1.02, 0.74, 0.07, "#a87a30");
    art.put("portrait", 1.02, 0.74, { at: [0, 0, 0.014], gloss: 0.25 });
  },
  frame({ hard: s, art }, { pick }) {
    const [w, h, c] = [[0.26, 0.32, DARK], [0.3, 0.36, "#a87a30"], [0.24, 0.3, CREAM], [0.26, 0.32, "#a87a30"], [0.28, 0.34, DARK], [0.24, 0.3, "#7a2f22"], [0.28, 0.34, CREAM]][pick - 1];
    frame(s, w, h, 0.032, c);
    art.put(`frame${pick}`, w, h, { at: [0, 0, 0.012], gloss: 0.4 });
  },
  curtain({ hard: s, soft }, { w, h, tone }) {
    s.tube(0.012, 0.012, w + 0.16, BRASS, { turn: [0, 0, Math.PI / 2], gloss: 0.9 }, 10);
    for (const x of [-1, 1]) {
      s.ball(0.026, BRASS, { at: [x * (w / 2 + 0.09), 0, 0], gloss: 0.9 }, 12, 9);
      const wide = Math.min(0.36, w * 0.26);
      const g = net(30, 14, (u, v) => {
        // Gathered by a band a little above the middle.
        const held = Math.exp(-(((v - 0.58) / 0.16) ** 2));
        const spread = wide * (1 - 0.62 * held) * (0.94 + 0.1 * v);
        const edge = w / 2 - (wide - spread) * 0.15;
        return [x * (edge - u * spread), -v * h, Math.sin(u * 34 + v * 1.4) * 0.024 * (1 - 0.5 * held) + 0.012 * Math.sin(u * 13 + v * 5)];
      });
      soft.add(g, tone, { through: 0.8, sway: (px, y) => Math.min(1, -y * 0.9) * 0.05 });
      soft.bent([[x * (w / 2 + 0.01), -h * 0.57, -0.04], [x * (w / 2 - wide * 0.2), -h * 0.585, 0.045], [x * (w / 2 - wide * 0.45), -h * 0.58, -0.02]], 0.014, BRASS, { gloss: 0.5, sway: () => 0.02 }, 8, 6);
    }
  },
  counter({ hard: s }, one, seed) {
    const [c, o] = ["#7fa594", { gloss: 0.3 }];
    s.block(2.5, 0.78, 0.54, c, { ...o, at: [-0.35, 0.47, -0.02] }).block(2.46, 0.08, 0.5, "#2c3a35", { at: [-0.35, 0.04, -0.03] }).block(2.54, 0.04, 0.62, HONEY, { at: [-0.35, 0.88, 0], gloss: 0.3 }, 0.014);
    for (const [i, x] of [-1.3, -0.72, 0.1, 0.62].entries()) {
      const open = i === 3 ? -1.1 : 0;
      const wide = 0.5;
      s.block(wide, 0.54, 0.022, "#8fb4a2", { ...o, at: [x + (open ? wide / 2 - (Math.cos(open) * wide) / 2 : 0), 0.38, 0.262 + (open ? (Math.sin(-open) * wide) / 2 : 0)], turn: [0, -open, 0] }, 0.008);
      if (!open) s.block(wide - 0.12, 0.42, 0.012, c, { ...o, at: [x, 0.38, 0.272] }, 0.006).ball(0.016, BRASS, { at: [x + 0.19, 0.5, 0.292], gloss: 1 }, 10, 8);
      s.block(wide, 0.14, 0.022, "#8fb4a2", { ...o, at: [x, 0.75, 0.262] }, 0.008).ball(0.016, BRASS, { at: [x, 0.75, 0.285], gloss: 1 }, 10, 8);
    }
    // The sink, with a tap that has seen enough water.
    s.block(0.68, 0.24, 0.6, "#ece7d8", { at: [-0.31, 0.79, 0.03], gloss: 0.8 }, 0.03).block(0.56, 0.01, 0.42, "#6f8580", { at: [-0.31, 0.908, 0.04], gloss: 0.5 }, 0.004);
    s.bent([[-0.31, 0.9, -0.22], [-0.31, 1.1, -0.22], [-0.31, 1.2, -0.15], [-0.31, 1.18, -0.06], [-0.31, 1.13, -0.05]], 0.015, BRASS, { gloss: 1 }, 14, 8);
    for (const x of [-0.43, -0.19]) s.tube(0.012, 0.016, 0.07, BRASS, { at: [x, 0.94, -0.22], gloss: 1 }, 8).box(0.07, 0.012, 0.014, BRASS, { at: [x, 0.98, -0.22], gloss: 1 });
    // The stove.
    s.block(0.64, 0.86, 0.6, "#e9e3d2", { at: [1.24, 0.45, 0], gloss: 0.75, made: "enamel" }, 0.03).block(0.62, 0.02, 0.58, "#2b3032", { at: [1.24, 0.89, 0], gloss: 0.5 }).block(0.5, 0.4, 0.02, "#e9e3d2", { at: [1.24, 0.42, 0.305], gloss: 0.75, made: "enamel" }, 0.01).block(0.34, 0.2, 0.01, "#101517", { at: [1.24, 0.44, 0.318], gloss: 1 }).tube(0.012, 0.012, 0.44, "#c9c6bb", { at: [1.24, 0.65, 0.345], turn: [0, 0, Math.PI / 2], gloss: 1 }, 8);
    for (let i = 0; i < 4; i++) s.tube(0.024, 0.026, 0.024, "#20272a", { at: [1.05 + i * 0.125, 0.78, 0.312], turn: [Math.PI / 2, 0, 0], gloss: 0.6 }, 14);
    for (const [x, z] of box4(0.15, 0.13)) s.ring(0.08, 0.012, "#15191a", { at: [1.24 + x, 0.905, z], turn: FLAT }, 6, 18);
    s.turned([[0.001, 0], [0.105, 0], [0.112, 0.02], [0.112, 0.15], [0.118, 0.155], [0.106, 0.155], [0.102, 0.02], [0.001, 0.014]], "#b8402c", { at: [1.09, 0.918, 0.13], gloss: 0.8, made: "enamel" }, 26).turned([[0.001, 0.05], [0.012, 0.045], [0.016, 0.03], [0.06, 0.022], [0.116, 0]], "#b8402c", { at: [1.13, 1.075, 0.12], turn: [0.1, 0, -0.16], gloss: 0.8, made: "enamel" }, 26);
    for (const x of [-1, 1]) s.bent([[1.09 + x * 0.11, 1.04, 0.13], [1.09 + x * 0.155, 1.045, 0.13], [1.09 + x * 0.11, 1.0, 0.13]], 0.008, DARK, {}, 8, 5);
    s.turned([[0.001, 0], [0.09, 0], [0.098, 0.03], [0.08, 0.12], [0.035, 0.155], [0.03, 0.165], [0.012, 0.17], [0.014, 0.19], [0.001, 0.195]], "#3f7fa0", { at: [1.39, 0.918, -0.13], gloss: 0.9, made: "enamel" }, 24).bent([[1.31, 0.97, -0.13], [1.25, 1.0, -0.13], [1.23, 1.06, -0.13]], 0.014, "#3f7fa0", { gloss: 0.9 }, 8, 7).bent([[1.33, 1.05, -0.13], [1.33, 1.17, -0.13], [1.45, 1.17, -0.13], [1.45, 1.05, -0.13]], 0.008, DARK, {}, 12, 6);
    // Bread box, jars, a bowl.
    s.block(0.36, 0.2, 0.24, "#d8c9a0", { at: [-1.34, 1.0, -0.1], gloss: 0.4 }, 0.06).tube(0.006, 0.006, 0.12, DARK, { at: [-1.34, 1.0, 0.03], turn: [0, 0, Math.PI / 2] }, 6);
    [0.075, 0.066, 0.058].forEach((r, i) => s.tube(r, r, 0.12 + 0.05 * (2 - i), CREAM, { at: [-0.98 + i * 0.16, 0.96 + 0.025 * (2 - i), -0.18], gloss: 0.7 }, 18).tube(r * 1.05, r * 1.05, 0.02, "#a5542c", { at: [-0.98 + i * 0.16, 1.03 + 0.05 * (2 - i), -0.18], gloss: 0.4 }, 18));
    s.turned([[0.001, 0], [0.05, 0], [0.1, 0.05], [0.13, 0.09], [0.124, 0.09], [0.09, 0.05], [0.001, 0.012]], "#e4dcc4", { at: [0.42, 0.9, 0.05], gloss: 0.8 }, 24);
    for (let i = 0; i < 5; i++) s.ball(0.036, ["#c9482f", "#d98f2f", "#8f9f3f"][i % 3], { at: [0.42 + Math.cos(i * 1.3) * 0.045, 0.965 + (i > 3 ? 0.05 : 0), 0.05 + Math.sin(i * 1.3) * 0.045], gloss: 0.4, made: "flesh" }, 12, 9);
    s.block(0.3, 0.02, 0.2, "#c79a5c", { at: [0.72, 0.91, 0.1], turn: [0, 0.3, 0] }).block(0.16, 0.003, 0.03, "#d0cdc4", { at: [0.72, 0.923, 0.1], turn: [0, 0.9, 0], gloss: 1 }, 0.001).tube(0.01, 0.012, 0.1, DARK, { at: [0.64, 0.93, 0.18], turn: [0, 0.9, Math.PI / 2] }, 7);
    void seed;
  },
  cupboards({ hard: s }) {
    const [c, o] = ["#8fb4a2", { gloss: 0.3 }];
    for (const x of [-0.7, 0, 0.7]) {
      const open = x === 0.7;
      s.block(0.68, 0.02, 0.32, "#7fa594", { ...o, at: [x, 0.71, -0.02] }).block(0.68, 0.02, 0.32, "#7fa594", { ...o, at: [x, 0.01, -0.02] }).block(0.68, 0.7, 0.02, "#7fa594", { ...o, at: [x, 0.36, -0.17] }).block(0.66, 0.014, 0.28, "#7fa594", { ...o, at: [x, 0.36, -0.02] });
      for (const k of [-0.335, 0.335]) s.block(0.02, 0.72, 0.32, "#7fa594", { ...o, at: [x + k, 0.36, -0.02] });
      if (!open) s.block(0.66, 0.68, 0.02, c, { ...o, at: [x, 0.36, 0.15] }, 0.008).block(0.52, 0.54, 0.012, "#7fa594", { ...o, at: [x, 0.36, 0.158] }, 0.006).ball(0.016, BRASS, { at: [x + 0.27, 0.2, 0.17], gloss: 1 }, 10, 8);
      else {
        s.block(0.02, 0.68, 0.64, c, { ...o, at: [x + 0.36, 0.36, 0.44], turn: [0, 0.22, 0] }, 0.008);
        for (let i = 0; i < 6; i++) s.turned(cup, [RED, CREAM, BLUE][i % 3], { at: [x - 0.24 + (i % 3) * 0.2, i < 3 ? 0.02 : 0.37, 0.02], size: 1.35, gloss: 0.8 }, 14);
      }
    }
  },
  wallclock({ hard: s, art }) {
    s.tube(0.17, 0.17, 0.05, "#b8432c", { at: [0, 0, 0.02], turn: [Math.PI / 2, 0, 0], gloss: 0.7 }, 32).ring(0.16, 0.016, "#d9d3c2", { at: [0, 0, 0.045], gloss: 0.9 }, 8, 34);
    art.put("clock", 0.29, 0.29, { at: [0, 0, 0.0475], round: true, gloss: 0.5 });
  },
  fridge({ hard: s, art }) {
    const c = "#dfe3d2";
    s.block(0.64, 1.52, 0.6, c, { at: [0, 0.84, -0.02], gloss: 0.8, made: "enamel" }, 0.085).block(0.6, 1.4, 0.05, c, { at: [0, 0.85, 0.3], gloss: 0.8, made: "enamel" }, 0.07).block(0.05, 0.2, 0.05, "#c9c6bb", { at: [-0.22, 1.02, 0.34], gloss: 1 }, 0.02).block(0.2, 0.04, 0.012, "#b8372a", { at: [0.06, 1.42, 0.328], gloss: 0.8 });
    for (const [x, z] of box4(0.24, 0.22)) s.tube(0.022, 0.018, 0.09, IRON, { at: [x, 0.045, z] }, 8);
    art.put("paper3", 0.2, 0.16, { at: [0.08, 1.14, 0.3275], turn: [0, 0, -0.06] });
    s.tube(0.014, 0.014, 0.012, RED, { at: [0.08, 1.205, 0.332], turn: [Math.PI / 2, 0, 0], gloss: 0.8 }, 12);
  },
  dresser({ hard: s }) {
    const [c, o] = ["#d9c08a", { gloss: 0.25 }];
    s.block(1.36, 0.78, 0.42, c, { ...o, at: [0, 0.45, 0] }).block(1.4, 0.035, 0.45, WOOD, { at: [0, 0.86, 0], gloss: 0.4 }).block(1.3, 0.06, 0.38, DARK, { at: [0, 0.03, 0] });
    for (const x of [-0.45, 0, 0.45]) s.block(0.41, 0.14, 0.02, "#e4cf9c", { ...o, at: [x, 0.75, 0.21] }, 0.007).ball(0.015, BRASS, { at: [x, 0.75, 0.228], gloss: 1 }, 10, 8).block(0.41, 0.52, 0.02, "#e4cf9c", { ...o, at: [x, 0.38, 0.21] }, 0.007).block(0.29, 0.4, 0.012, c, { ...o, at: [x, 0.38, 0.219] }, 0.006).ball(0.015, BRASS, { at: [x + 0.15, 0.42, 0.23], gloss: 1 }, 10, 8);
    s.block(1.3, 1.0, 0.02, "#b99a5e", { at: [0, 1.38, -0.19] }).block(1.4, 0.05, 0.3, c, { ...o, at: [0, 1.88, -0.07] }, 0.02);
    for (const x of [-0.65, 0.65]) s.block(0.03, 1.0, 0.24, c, { ...o, at: [x, 1.38, -0.09] });
    const white = new THREE.Color("#ebe4d0").toArray();
    const blue = new THREE.Color("#2c5c96").toArray();
    for (const y of [1.2, 1.53]) {
      s.block(1.28, 0.022, 0.22, c, { ...o, at: [0, y, -0.09] });
      for (let i = 0; i < 5; i++) {
        const [px, py] = [-0.5 + i * 0.25, y + 0.125];
        s.turned(plate, CREAM, { at: [px, py, -0.15], turn: [Math.PI / 2 - 0.16, 0, 0], size: 1.05, gloss: 0.9, tint: (v) => { const r = Math.hypot(v.x - px, v.y - py); return (r > 0.096 && r < 0.11) || r < 0.034 || (r < 0.07 && Math.sin(Math.atan2(v.y - py, v.x - px) * 8) > 0.2) ? blue : white; } }, 26);
      }
      for (let i = 0; i < 6; i++) s.turned(cup, [RED, YELLOW, BLUE][i % 3], { at: [-0.52 + i * 0.21, y - 0.1, -0.02], turn: [0.3, i, 0.4], gloss: 0.8 }, 14);
    }
    s.turned([[0.001, 0], [0.06, 0], [0.1, 0.05], [0.09, 0.13], [0.04, 0.18], [0.045, 0.24], [0.038, 0.24], [0.03, 0.18], [0.001, 0.02]], "#3f7f86", { at: [-0.36, 0.878, 0.03], gloss: 0.9 }, 24);
  },
  round({ hard: s, art }) {
    s.tube(0.35, 0.345, 0.028, HONEY, { at: [0, 0.726, 0], gloss: 0.45 }, 36).turned([[0.13, 0.02], [0.05, 0.05], [0.03, 0.12], [0.05, 0.3], [0.026, 0.5], [0.06, 0.71]], WOOD, { gloss: 0.4 }, 14);
    for (let i = 0; i < 3; i++) s.bent([[0, 0.12, 0], [Math.sin(i * 2.09) * 0.16, 0.1, Math.cos(i * 2.09) * 0.16], [Math.sin(i * 2.09) * 0.27, 0.015, Math.cos(i * 2.09) * 0.27]], 0.022, WOOD, { gloss: 0.4 }, 8, 7);
    art.put("news", 0.3, 0.24, { at: [0.12, 0.7425, 0.1], turn: [FLAT[0], 0, 0.5] });
    s.turned(cup, "#e8e0cc", { at: [-0.16, 0.746, 0.13], size: 1.1, gloss: 0.8 }, 16).turned(plate, "#e8e0cc", { at: [-0.16, 0.74, 0.13], size: 0.66, gloss: 0.8 }, 18);
    s.turned([[0.001, 0], [0.045, 0], [0.082, 0.04], [0.08, 0.09], [0.04, 0.125], [0.036, 0.13], [0.012, 0.14], [0.012, 0.155], [0.001, 0.158]], "#b8503a", { at: [-0.05, 0.742, -0.1], gloss: 0.85 }, 24).bent([[0.02, 0.79, -0.1], [0.075, 0.81, -0.1], [0.09, 0.865, -0.1]], 0.012, "#b8503a", { gloss: 0.85 }, 8, 7).bent([[-0.12, 0.85, -0.1], [-0.18, 0.84, -0.1], [-0.17, 0.78, -0.1], [-0.13, 0.775, -0.1]], 0.008, "#b8503a", { gloss: 0.85 }, 10, 6);
  },
  coats({ hard: s, soft }) {
    s.block(1.02, 0.11, 0.024, WOOD, { at: [0, 0, 0.012], gloss: 0.4 });
    const coat = (x, tone, long, wide, hood) => {
      const o = { through: 0.15, sway: (px, y) => Math.max(0, -y - 0.05) * 0.085 };
      const g = net(26, 14, (u, v) => {
        const a = u * Math.PI * 2;
        const r = wide * (0.32 + 0.68 * Math.min(1, v * 5) ** 0.6) * (0.82 + 0.3 * v) + Math.sin(a * 5 + v * 2) * 0.008 * v;
        return [x + Math.cos(a) * r, -0.04 - v * long, 0.1 + Math.sin(a) * r * 0.42];
      });
      soft.add(g, tone, o);
      for (const k of [-1, 1]) soft.bent([[x + k * wide * 0.6, -0.1, 0.1], [x + k * wide * 1.05, -0.26, 0.11], [x + k * wide * 1.1, -long * 0.62, 0.12]], wide * 0.27, tone, o, 9, 8);
      for (let i = 0; i < 4; i++) soft.ball(0.011, DARK, { ...o, at: [x + 0.01, -0.17 - (i * long) / 5.5, 0.1 + wide * 0.45], gloss: 0.6 }, 8, 6);
      if (hood) soft.add(new THREE.SphereGeometry(wide * 0.62, 14, 10), tone, { ...o, at: [x, -0.09, 0.13], size: [1, 1.1, 0.7] });
      s.bent([[x, -0.02, 0.02], [x, -0.05, 0.05], [x, -0.03, 0.09], [x, 0.0, 0.09]], 0.007, BRASS, { gloss: 1 }, 8, 6);
    };
    coat(-0.36, "#2b3a4a", 0.98, 0.155, false);
    coat(-0.02, "#a43a2a", 0.86, 0.14, false);
    coat(0.31, "#e6b02c", 0.56, 0.115, true);
    s.turned([[0.001, 0.11], [0.06, 0.105], [0.082, 0.05], [0.085, 0.01], [0.15, 0.0], [0.152, -0.008], [0.001, -0.004]], "#4a3a2c", { at: [-0.36, 0.1, 0.12], turn: [0.34, 0, 0.12], made: "cloth" }, 22);
  },
  shoes({ hard: s }) {
    const boot = (x, z, k, tone, a) => s.tube(0.042 * k, 0.045 * k, 0.24 * k, tone, { at: [x, 0.15 * k, z - 0.03 * k], turn: [0, a, 0], gloss: 0.55, made: "rubber" }, 12, true).tube(0.036 * k, 0.04 * k, 0.22 * k, "#1c1a18", { at: [x, 0.155 * k, z - 0.03 * k], made: "cloth" }, 10).add(new THREE.SphereGeometry(0.052 * k, 12, 8), tone, { at: [x + Math.sin(a) * 0.03 * k, 0.034 * k, z + 0.022 * k], turn: [0, a, 0], size: [0.92, 0.72, 2.0], gloss: 0.55, made: "rubber" });
    [[-0.4, 1.12, "#23303a"], [-0.02, 1, "#7a2c22"], [0.3, 0.68, "#e6b02c"]].forEach(([x, k, tone], i) => (boot(x - 0.06 * k, 0.02, k, tone, 0.1 - i * 0.1), boot(x + 0.06 * k, 0.0 + i * 0.02, k, tone, -0.12)));
  },
  phone({ hard: s }) {
    s.block(0.5, 0.03, 0.32, WOOD, { at: [0, 0.745, 0], gloss: 0.5 }).block(0.44, 0.1, 0.27, WOOD, { at: [0, 0.68, 0], gloss: 0.4 }).ball(0.013, BRASS, { at: [0, 0.68, 0.145], gloss: 1 }, 10, 8);
    for (const [x, z] of box4(0.2, 0.11)) s.bent([[x, 0.66, z], [x * 1.04, 0.36, z * 1.08], [x * 1.12, 0, z * 1.24]], 0.015, WOOD, { gloss: 0.4 }, 6, 7);
    s.pushed([[-0.075, 0], [0.085, 0], [0.075, 0.03], [-0.01, 0.085], [-0.07, 0.085]], 0.17, "#141414", { at: [0.02, 0.76, 0], gloss: 0.85 }, 0.012).tube(0.05, 0.052, 0.012, "#d9d3c2", { at: [0.02, 0.813, 0.043], turn: [1.02, 0, 0], gloss: 0.8 }, 22);
    for (let i = 0; i < 10; i++) s.tube(0.0068, 0.0068, 0.004, "#141414", { at: [0.02 + Math.sin(i * 0.56 + 0.4) * 0.036, 0.8195 + Math.cos(i * 0.56 + 0.4) * 0.019, 0.047 - Math.cos(i * 0.56 + 0.4) * 0.0305], turn: [1.02, 0, 0] }, 8);
    // Somebody was still talking.
    s.bent([[-0.05, 0.79, 0.03], [-0.17, 0.77, 0.12], [-0.21, 0.66, 0.19], [-0.2, 0.5, 0.2]], 0.005, "#141414", { gloss: 0.5 }, 18, 5).bent([[-0.2, 0.5, 0.2], [-0.225, 0.46, 0.2], [-0.225, 0.36, 0.2], [-0.2, 0.32, 0.2]], 0.015, "#141414", { gloss: 0.85 }, 10, 8);
    for (const y of [0.505, 0.315]) s.tube(0.03, 0.026, 0.03, "#141414", { at: [-0.19, y, 0.2], turn: [0, 0, Math.PI / 2], gloss: 0.85 }, 14);
  },
  mirror({ hard: s, art }) {
    frame(s, 0.42, 0.66, 0.045, "#b08836");
    art.put("mirror", 0.42, 0.66, { at: [0, 0, 0.012], gloss: 1 });
  },
  backdoor({ hard: s }) {
    s.block(0.94, 2.1, 0.04, CREAM, { at: [0, 1.05, 0.0], gloss: 0.3 }).block(0.78, 1.98, 0.05, "#5f7f6e", { at: [0, 0.995, 0.014], gloss: 0.35 });
    for (const x of [-0.17, 0.17]) s.block(0.27, 0.78, 0.012, "#9fd6cd", { at: [x, 1.42, 0.04], gloss: 0.9, glow: 0.055 }).block(0.27, 0.6, 0.014, "#6f9180", { at: [x, 0.52, 0.042], gloss: 0.35 }, 0.01);
    s.ball(0.03, BRASS, { at: [0.33, 1.0, 0.075], gloss: 1 }, 14, 10).block(0.2, 0.025, 0.012, "#3c4a42", { at: [0, 0.96, 0.044], gloss: 0.8 });
  },
  closed({ hard: s }) {
    s.block(0.9, 2.08, 0.034, CREAM, { at: [0, 1.04, 0.0], gloss: 0.3 }).block(0.76, 1.98, 0.04, "#cdbf9d", { at: [0, 0.99, 0.012], gloss: 0.35 });
    for (const [y, h] of [[1.42, 0.86], [0.5, 0.62]]) s.block(0.54, h, 0.012, "#dccfae", { at: [0, y, 0.034], gloss: 0.35 }, 0.012);
    s.ball(0.03, BRASS, { at: [-0.31, 1.0, 0.07], gloss: 1 }, 14, 10);
  },
  stairs({ hard: s }, { x0, x1, z0, run, rise, steps }) {
    const wide = x1 - x0;
    const mid = (x0 + x1) / 2;
    const [carpet, o] = ["#8f2c22", { gloss: 0.3 }];
    for (let i = 0; i < steps; i++) {
      const [y, z] = [(i + 1) * rise, z0 + i * run];
      s.block(wide, 0.032, run + 0.03, HONEY, { ...o, at: [mid, y - 0.016, z + run / 2 - 0.012] }, 0.01).box(wide - 0.02, rise - 0.03, 0.014, CREAM, { at: [mid, y - rise / 2 - 0.016, z + 0.01] });
      s.block(wide * 0.62, 0.008, run + 0.034, carpet, { at: [mid, y + 0.002, z + run / 2 - 0.013], made: "cloth" }, 0.003).box(wide * 0.62, rise - 0.02, 0.008, carpet, { at: [mid, y - rise / 2, z - 0.001], made: "cloth" });
      s.tube(0.0055, 0.0055, wide * 0.68, BRASS, { at: [mid, y - rise + 0.012, z - 0.008], turn: [0, 0, Math.PI / 2], gloss: 1 }, 6);
      for (const k of [0.25, 0.75]) s.turned([[0.012, 0], [0.012, 0.1], [0.018, 0.2], [0.009, 0.42], [0.011, 0.84 + rise * (k - 0.25)]], CREAM, { at: [x1 - 0.035, y, z + run * k], gloss: 0.3 }, 6);
    }
    const [long, high] = [steps * run, steps * rise];
    // The wall under the stairs, with a little door for whatever needs hiding.
    s.pushed([[z0 + 0.012, 0], [z0 + long, 0], [z0 + long, high - 0.24], [z0 + 0.012, 0.0]], 0.022, CREAM, { at: [x1 - 0.012, 0, 0], gloss: 0.25 }, 0);
    s.pushed([[z0 - 0.02, 0], [z0 + 0.12, 0], [z0 + long, high - 0.12], [z0 + long, high + 0.05], [z0 - 0.02, 0.12]], 0.03, HONEY, { ...o, at: [x1 - 0.006, 0, 0] }, 0.006);
    s.block(0.014, 0.86, 0.6, "#c9ba95", { at: [x1 + 0.004, 0.5, z0 + long - 0.62], gloss: 0.3 }, 0.006).ball(0.016, BRASS, { at: [x1 + 0.02, 0.52, z0 + long - 0.86], gloss: 1 }, 10, 8);
    s.turned([[0.045, 0], [0.045, 0.16], [0.03, 0.2], [0.042, 0.4], [0.026, 0.8], [0.04, 0.98], [0.04, 1.02], [0.02, 1.04], [0.042, 1.09], [0.03, 1.13], [0.001, 1.14]], WOOD, { at: [x1 - 0.035, 0, z0 - 0.03], gloss: 0.6 }, 14);
    s.bent([[x1 - 0.035, 0.99, z0 - 0.02], [x1 - 0.035, rise * 1.5 + 0.9, z0 + run * 1.2], [x1 - 0.035, high * 0.5 + 0.9, z0 + long * 0.5], [x1 - 0.035, high + 0.9, z0 + long + 0.03]], 0.028, WOOD, { gloss: 0.7 }, 30, 8);
  },
  banister({ hard: s }, { x0, x1, z0, run, steps }) {
    const [from, to] = [z0 + 0.06, z0 + steps * run + 0.05];
    const posts = [[x1 - 0.035, to], [x1 - 0.035, from], [x0 + 0.04, from]];
    for (const [x, z] of posts) s.turned([[0.036, 0], [0.036, 0.14], [0.024, 0.18], [0.034, 0.4], [0.026, 0.72], [0.038, 0.9], [0.02, 0.93], [0.04, 0.98], [0.001, 1.02]], WOOD, { at: [x, 0, z], gloss: 0.6 }, 12);
    s.block(0.055, 0.04, to - from, WOOD, { at: [x1 - 0.035, 0.88, (from + to) / 2], gloss: 0.7 }, 0.018).block(x1 - x0 - 0.05, 0.04, 0.055, WOOD, { at: [(x0 + x1) / 2, 0.88, from], gloss: 0.7 }, 0.018);
    const bar = (x, z) => s.turned([[0.012, 0], [0.012, 0.1], [0.018, 0.22], [0.009, 0.5], [0.011, 0.87]], CREAM, { at: [x, 0, z], gloss: 0.3 }, 6);
    for (let z = from + 0.12; z < to - 0.06; z += 0.125) bar(x1 - 0.035, z);
    for (let x = x0 + 0.14; x < x1 - 0.1; x += 0.125) bar(x, from);
  },
  chest({ hard: s }) {
    s.block(0.86, 0.66, 0.32, "#7a4a2a", { at: [0, 0.4, 0], gloss: 0.45 }).block(0.9, 0.03, 0.36, DARK, { at: [0, 0.742, 0], gloss: 0.6 });
    for (const y of [0.2, 0.41, 0.62]) s.block(0.78, 0.18, 0.02, "#8c5833", { at: [0, y, y === 0.62 ? 0.2 : 0.162], gloss: 0.45 }, 0.008).ball(0.014, BRASS, { at: [-0.22, y, y === 0.62 ? 0.218 : 0.18], gloss: 1 }, 10, 8).ball(0.014, BRASS, { at: [0.22, y, y === 0.62 ? 0.218 : 0.18], gloss: 1 }, 10, 8);
    for (const [x, z] of box4(0.38, 0.12)) s.tube(0.02, 0.014, 0.08, DARK, { at: [x, 0.04, z] }, 8);
    s.turned([[0.001, 0], [0.05, 0], [0.085, 0.07], [0.08, 0.15], [0.035, 0.22], [0.05, 0.27], [0.044, 0.27], [0.028, 0.22], [0.001, 0.03]], "#2f6a86", { at: [-0.22, 0.757, 0], gloss: 0.9 }, 24);
  },
  hamper({ hard: s }) {
    const [a, b] = ["#c9a468", "#8f6a36"].map((hex) => new THREE.Color(hex).toArray());
    s.add(net(36, 14, (u, v) => { const r = 0.18 + v * 0.03 + 0.006 * Math.sin(u * 113 + Math.floor(v * 14) * 3.14); return [Math.cos(u * 6.2832) * r, v * 0.48, -Math.sin(u * 6.2832) * r]; }), "#c9a468", { tint: (v) => (Math.floor(v.y / 0.034) % 2 ? a : b), through: 0.2, made: "wicker" });
    s.ring(0.21, 0.014, "#8f6a36", { at: [0, 0.485, 0], turn: FLAT, made: "wicker" }, 7, 28).pillow(0.36, 0.34, 0.2, "#d8d3c2", { at: [0, 0.46, 0], turn: FLAT, made: "cloth" }).pillow(0.2, 0.3, 0.08, "#5a7f9c", { at: [0.1, 0.52, 0.06], turn: [-1.2, 0.3, 0.6], made: "cloth" });
  },
  tub({ hard: s }) {
    const o = { gloss: 0.9, size: [1.83, 1, 0.81], made: "enamel" };
    s.turned([[0.001, 0.1], [0.18, 0.1], [0.36, 0.18], [0.435, 0.4], [0.445, 0.53], [0.47, 0.545], [0.47, 0.565], [0.45, 0.572]], "#3f7d8c", o, 44).turned([[0.45, 0.572], [0.425, 0.55], [0.4, 0.38], [0.33, 0.22], [0.2, 0.16], [0.001, 0.155]], "#eee9da", o, 44);
    for (const [x, z] of box4(0.52, 0.2)) s.bent([[x * 0.9, 0.2, z * 0.9], [x * 1.12, 0.13, z * 1.2], [x * 1.06, 0.04, z * 1.16], [x * 1.16, 0.015, z * 1.3]], 0.024, BRASS, { gloss: 1 }, 10, 8).ball(0.03, BRASS, { at: [x * 1.16, 0.022, z * 1.32], gloss: 1 }, 10, 8);
    s.bent([[0.8, 0, -0.24], [0.8, 0.6, -0.24], [0.76, 0.74, -0.2], [0.64, 0.75, -0.14], [0.62, 0.7, -0.13]], 0.014, BRASS, { gloss: 1 }, 18, 8).bent([[0.8, 0.0, -0.1], [0.8, 0.6, -0.12], [0.77, 0.72, -0.16]], 0.011, BRASS, { gloss: 1 }, 14, 7);
    for (const z of [-0.26, -0.08]) s.tube(0.026, 0.026, 0.018, "#e8e2cf", { at: [0.78, 0.77, z], gloss: 0.8 }, 12);
  },
  basin({ hard: s }) {
    const c = "#ece7d8";
    s.turned([[0.12, 0], [0.1, 0.03], [0.06, 0.1], [0.055, 0.5], [0.08, 0.7]], c, { gloss: 0.85, at: [0, 0, -0.06] }, 22).turned([[0.06, 0.68], [0.2, 0.74], [0.27, 0.83], [0.275, 0.855], [0.262, 0.86], [0.22, 0.82], [0.14, 0.77], [0.001, 0.76]], c, { gloss: 0.85, size: [1, 1, 0.78] }, 34);
    for (const x of [-0.12, 0.12]) s.tube(0.012, 0.016, 0.07, BRASS, { at: [x, 0.89, -0.17], gloss: 1 }, 8).box(0.06, 0.012, 0.014, BRASS, { at: [x, 0.93, -0.17], gloss: 1 });
    s.bent([[0, 0.85, -0.18], [0, 0.95, -0.17], [0, 0.95, -0.09], [0, 0.92, -0.08]], 0.013, BRASS, { gloss: 1 }, 10, 8);
    // Four toothbrushes in a glass.
    s.tube(0.03, 0.027, 0.09, "#9fc3bd", { at: [0.2, 0.9, -0.1], gloss: 1, through: 0.7 }, 14, true);
    [RED, BLUE, YELLOW, GREEN].forEach((c2, i) => s.tube(0.004, 0.004, 0.17, c2, { at: [0.2 + Math.cos(i * 1.6) * 0.012, 0.95, -0.1 + Math.sin(i * 1.6) * 0.012], turn: [Math.sin(i * 1.6) * 0.2, 0, -Math.cos(i * 1.6) * 0.2], gloss: 0.7 }, 6));
  },
  cabinet({ hard: s, art }) {
    s.block(0.5, 0.62, 0.1, CREAM, { at: [0, 0.02, 0], gloss: 0.4 }, 0.014);
    art.put("mirror", 0.4, 0.52, { at: [0, 0.02, 0.0515], gloss: 1 });
  },
  toilet({ hard: s }) {
    const c = "#ece7d8";
    s.turned([[0.1, 0], [0.11, 0.05], [0.085, 0.18], [0.14, 0.32], [0.19, 0.39], [0.19, 0.405], [0.15, 0.4], [0.1, 0.32], [0.001, 0.26]], c, { gloss: 0.9, at: [0, 0, 0.08], size: [0.95, 1, 1.25] }, 28).ring(0.17, 0.022, WOOD, { at: [0, 0.415, 0.08], turn: FLAT, size: [0.95, 1.25, 0.6], gloss: 0.5 }, 8, 30).tube(0.18, 0.18, 0.018, WOOD, { at: [0, 0.6, -0.17], turn: [1.4, 0, 0], size: [0.95, 1, 1.25], gloss: 0.5 }, 28);
    s.block(0.4, 0.3, 0.16, c, { at: [0, 1.62, -0.25], gloss: 0.9 }, 0.03).tube(0.018, 0.018, 1.2, BRASS, { at: [0, 0.95, -0.28], gloss: 1 }, 8).tube(0.0035, 0.0035, 0.7, BRASS, { at: [0.17, 1.2, -0.18], gloss: 1 }, 5).turned([[0.001, 0], [0.013, 0.01], [0.016, 0.05], [0.006, 0.08]], "#e8e2cf", { at: [0.17, 0.78, -0.18], gloss: 0.8 }, 10);
  },
  mat({ hard: s }) {
    s.block(0.72, 0.022, 0.46, "#c4553a", { at: [0, 0.011, 0] }, 0.01).block(0.56, 0.024, 0.3, "#e4d8b8", { at: [0, 0.012, 0] }, 0.01);
  },
  towels({ hard: s, soft }) {
    s.tube(0.011, 0.011, 0.86, BRASS, { at: [0, 0, 0.07], turn: [0, 0, Math.PI / 2], gloss: 1 }, 9);
    for (const x of [-0.43, 0.43]) s.tube(0.009, 0.02, 0.08, BRASS, { at: [x, 0, 0.035], turn: [Math.PI / 2, 0, 0], gloss: 1 }, 10);
    for (const [x, w, h, tone, stripe] of [[-0.2, 0.34, 0.62, "#d9d2bd", "#b8432c"], [0.2, 0.3, 0.46, "#3f7f9c", "#e4d8b8"]]) {
      const [a, b] = [tone, stripe].map((hex) => new THREE.Color(hex).toArray());
      for (const [side, long] of [[1, h], [-1, h * 0.8]]) soft.add(net(12, 10, (u, v) => [x + (u - 0.5) * w * side, 0.013 - v * long, 0.07 + side * (0.014 + 0.012 * v + 0.006 * Math.sin(u * 15 + v * 4))]), tone, { through: 0.3, sway: (px, y) => Math.max(0, -y) * 0.06, tint: (v) => (v.y < 0.013 - long * 0.78 && v.y > 0.013 - long * 0.9 ? b : a) });
    }
  },
  bed({ hard: s, soft }) {
    const [w, d] = [0.96, 1.98];
    const o = { gloss: 0.35 };
    for (const [z, h] of [[-d / 2 + 0.03, 0.96], [d / 2 - 0.03, 0.62]]) {
      s.block(w - 0.06, h - 0.32, 0.035, "#e2d6b6", { ...o, at: [0, 0.26 + (h - 0.32) / 2, z] }, 0.014).tube(0.022, 0.022, w - 0.06, "#e2d6b6", { ...o, at: [0, h - 0.05, z], turn: [0, 0, Math.PI / 2] }, 10);
      for (const x of [-w / 2 + 0.035, w / 2 - 0.035]) s.turned([[0.022, 0], [0.034, 0.06], [0.03, h - 0.08], [0.018, h - 0.05], [0.038, h], [0.026, h + 0.03], [0.001, h + 0.04]], "#e2d6b6", { ...o, at: [x, 0, z] }, 14);
    }
    for (const x of [-w / 2 + 0.04, w / 2 - 0.04]) s.block(0.03, 0.14, d - 0.08, "#e2d6b6", { ...o, at: [x, 0.3, 0] });
    s.block(w - 0.1, 0.17, d - 0.12, "#d9d2bf", { at: [0, 0.41, 0] }, 0.05);
    s.pillow(0.66, 0.38, 0.2, "#e9e4d4", { at: [0.02, 0.56, -0.74], turn: [-1.25, 0, 0.05] });
    // A blanket sewn from everything the family ever wore out.
    const tones = [RED, BLUE, YELLOW, "#e4d8b8", GREEN, "#a4543a", "#5c3f63", "#d58a4a"];
    const roll = dice(0.61);
    for (let j = 0; j < 9; j++)
      for (let i = 0; i < 6; i++) {
        const [x, z] = [-0.405 + i * 0.162, -0.4 + j * 0.155];
        const edge = i === 0 || i === 5;
        s.block(0.163, 0.05, 0.157, tones[Math.floor(roll() * tones.length)], { at: [x, 0.505 - (edge ? 0.015 : 0) + Math.sin(j * 0.9 + i) * 0.008, z], turn: [0, 0, i === 0 ? 0.28 : i === 5 ? -0.28 : 0] }, 0.024);
      }
    // A whale that is allowed to sleep in the bed.
    s.add(new THREE.SphereGeometry(0.13, 20, 14), "#4f7f9c", { at: [0.24, 0.63, -0.5], turn: [0, 0.7, 0], size: [0.9, 0.78, 1.45] }).add(new THREE.SphereGeometry(0.122, 18, 10), "#e4dcc6", { at: [0.24, 0.615, -0.495], turn: [0, 0.7, 0], size: [0.88, 0.72, 1.42] });
    for (const k of [-1, 1]) s.add(new THREE.SphereGeometry(0.05, 10, 8), "#4f7f9c", { at: [0.24 - 0.17 + k * 0.035, 0.68, -0.5 - 0.17 - k * 0.04], turn: [0, 0.7 + k * 0.7, 0], size: [0.7, 0.3, 1.3] }).ball(0.011, "#111111", { at: [0.24 + 0.09 + k * 0.075, 0.655, -0.5 + 0.12 - k * 0.065], gloss: 1 }, 8, 6);
    void soft;
  },
  wardrobe({ hard: s, soft }) {
    const [w, h, d] = [1.18, 1.96, 0.56];
    const [c, light, o] = ["#8fb3c2", "#c3d6d6", { gloss: 0.3 }];
    s.block(w, 0.1, d, c, { ...o, at: [0, 0.05, 0] }).block(w, 0.03, d - 0.02, c, { ...o, at: [0, h - 0.06, 0] }).block(w, h - 0.12, 0.02, "#5f8291", { at: [0, h / 2, -d / 2 + 0.012] }).block(w + 0.07, 0.045, d + 0.05, c, { ...o, at: [0, h - 0.0225, 0.01] }, 0.016);
    for (const x of [-w / 2 + 0.015, w / 2 - 0.015]) s.block(0.03, h - 0.12, d, c, { ...o, at: [x, h / 2, 0] });
    const door = (at, turn) => {
      const place = (x, y, z) => [at[0] + Math.cos(turn) * x + Math.sin(turn) * z, y, at[1] - Math.sin(turn) * x + Math.cos(turn) * z];
      const r = [0, turn, 0];
      s.block(0.56, h - 0.22, 0.024, c, { ...o, at: place(0, h / 2, 0), turn: r }, 0.01);
      for (const [y, tall] of [[1.38, 0.72], [0.56, 0.72]]) s.block(0.4, tall, 0.012, light, { ...o, at: place(0, y, 0.014), turn: r }, 0.008);
      s.add(star5(0.1, 0.012), "#e9b53a", { at: place(0, 1.42, 0.024), turn: r, gloss: 0.4 }).add(star5(0.05, 0.01), "#e9b53a", { at: place(0.1, 1.22, 0.024), turn: r, gloss: 0.4 }).add(star5(0.04, 0.01), "#e9b53a", { at: place(-0.09, 1.6, 0.024), turn: r, gloss: 0.4 });
    };
    door([-0.29, d / 2], 0);
    door([0.29 + 0.13, d / 2 + 0.24], 1.05);
    s.ball(0.017, BRASS, { at: [-0.05, 1.0, d / 2 + 0.03], gloss: 1 }, 10, 8).tube(0.01, 0.01, w - 0.06, BRASS, { at: [0, 1.7, 0], turn: [0, 0, Math.PI / 2], gloss: 1 }, 8);
    ["#c9533a", "#e4d8b8", "#4f8f7a", "#d9a233"].forEach((tone, i) => soft.add(net(14, 8, (u, v) => { const r = 0.06 + v * 0.1; return [0.1 + i * 0.12 + Math.cos(u * 6.2832) * r * 0.5, 1.66 - v * 0.6, -Math.sin(u * 6.2832) * r]; }), tone, { through: 0.2, sway: (px, y) => (1.66 - y) * 0.04 }));
  },
  desk({ hard: s, art }) {
    s.block(1.16, 0.028, 0.54, HONEY, { at: [0, 0.606, 0], gloss: 0.4 }).block(1.08, 0.1, 0.46, HONEY, { at: [0, 0.54, 0], gloss: 0.3 });
    for (const [x, z] of box4(0.52, 0.21)) s.tube(0.024, 0.017, 0.52, HONEY, { at: [x, 0.26, z], gloss: 0.3 }, 9);
    art.put("paper4", 0.3, 0.24, { at: [-0.06, 0.6225, 0.06], turn: [FLAT[0], 0, 0.2] }).put("paper1", 0.3, 0.24, { at: [0.3, 0.6215, 0.0], turn: [FLAT[0], 0, -0.4] });
    // Pencils, some in their jar.
    s.tube(0.04, 0.037, 0.1, "#3f7f86", { at: [-0.42, 0.67, -0.08], gloss: 0.8 }, 16, true).tube(0.036, 0.034, 0.012, "#1c2c2e", { at: [-0.42, 0.63, -0.08] }, 14);
    const pencil = (tone, at, turn) => s.tube(0.0055, 0.0055, 0.16, tone, { at, turn, gloss: 0.4 }, 6);
    [RED, BLUE, YELLOW, GREEN, "#d58a4a"].forEach((tone, i) => (i < 3 ? pencil(tone, [-0.42 + Math.cos(i * 2.1) * 0.02, 0.73, -0.08 + Math.sin(i * 2.1) * 0.02], [Math.sin(i * 2.1) * 0.2, 0, -Math.cos(i * 2.1) * 0.2]) : pencil(tone, [-0.12 + i * 0.09, 0.628, 0.18 - i * 0.02], [Math.PI / 2, 0, 0.6 * i])));
    s.turned([[0.001, 0.02], [0.05, 0.018], [0.07, 0.004], [0.072, 0]], "#c4553a", { at: [0.46, 0.62, -0.14], gloss: 0.7 }, 18).bent([[0.46, 0.63, -0.14], [0.47, 0.8, -0.16], [0.42, 0.92, -0.12], [0.36, 0.94, -0.06]], 0.008, "#c9c6bb", { gloss: 1 }, 14, 6).turned([[0.02, 0.03], [0.03, 0.025], [0.07, -0.05], [0.066, -0.05], [0.02, 0.02]], "#c4553a", { at: [0.33, 0.92, -0.02], turn: [0.5, 0, 0.5], gloss: 0.7 }, 18);
    // Its little chair, pushed back.
    const z = 0.5;
    s.block(0.3, 0.022, 0.28, "#d9a233", { at: [0.04, 0.33, z], gloss: 0.4 }, 0.01).block(0.28, 0.1, 0.018, "#d9a233", { at: [0.04, 0.56, z + 0.15], gloss: 0.4 }, 0.008);
    for (const [x, dz] of box4(0.12, 0.12)) s.tube(0.012, 0.011, dz > 0 ? 0.6 : 0.33, "#d9a233", { at: [0.04 + x, dz > 0 ? 0.3 : 0.165, z + dz * 1.12], gloss: 0.4 }, 7);
  },
  low({ hard: s }) {
    const c = "#dccba0";
    for (const y of [0.012, 0.36, 0.708]) s.block(1.3, 0.024, 0.32, c, { at: [0, y, 0], gloss: 0.3 });
    for (const x of [-0.638, -0.21, 0.21, 0.638]) s.block(0.024, 0.7, 0.31, c, { at: [x, 0.36, 0], gloss: 0.3 });
    s.block(1.28, 0.7, 0.014, "#b99f6c", { at: [0, 0.36, -0.15] });
    const roll = dice(0.27);
    const tones = [RED, BLUE, YELLOW, GREEN, "#e4d8b8"];
    // Building blocks, stacked into a tower on top.
    for (let i = 0; i < 6; i++) s.block(0.062, 0.062, 0.062, tones[i % 5], { at: [-0.44 + Math.sin(i * 2) * 0.006, 0.752 + i * 0.062, 0.02], turn: [0, i * 0.5, 0], gloss: 0.4 }, 0.007);
    for (let i = 0; i < 9; i++) s.block(0.06, 0.06, 0.06, tones[Math.floor(roll() * 5)], { at: [-0.54 + (i % 5) * 0.072, 0.054 + Math.floor(i / 5) * 0.062, 0.04 + roll() * 0.05], turn: [0, roll(), 0], gloss: 0.4 }, 0.007);
    s.ball(0.1, RED, { at: [0, 0.126, 0.02], gloss: 0.5, tint: (v, k) => k.set(Math.abs(v.y - 0.126) < 0.03 ? "#e9e0c6" : v.y > 0.126 ? "#b8372a" : "#2f5f8c").toArray() }, 24, 16);
    // A tin whale spout, a ring stack, a row of picture books.
    [0.075, 0.063, 0.051, 0.039].forEach((r, i) => s.ring(r, 0.017, tones[i], { at: [0.42, 0.4 + i * 0.032, 0.03], turn: FLAT, gloss: 0.6 }, 9, 22));
    s.tube(0.008, 0.008, 0.2, HONEY, { at: [0.42, 0.47, 0.03] }, 7).ball(0.02, RED, { at: [0.42, 0.57, 0.03], gloss: 0.5 }, 10, 8);
    for (let i = 0; i < 9; i++) s.block(0.016, 0.19 + roll() * 0.06, 0.17, tones[(i * 3) % 5], { at: [-0.18 + i * 0.022, 0.49, 0.03], gloss: 0.3, made: "cloth" }, 0.004);
    for (let i = 0; i < 8; i++) s.block(0.016, 0.2 + roll() * 0.05, 0.17, tones[(i * 2 + 1) % 5], { at: [0.27 + i * 0.026, 0.14, 0.03], turn: [0, 0, i === 7 ? -0.2 : 0], gloss: 0.3, made: "cloth" }, 0.004);
    // A wooden boat.
    s.pushed([[-0.15, 0.03], [-0.11, 0], [0.1, 0], [0.17, 0.05], [0.14, 0.055], [-0.14, 0.05]], 0.09, "#b8432c", { at: [0.32, 0.722, 0.02], turn: [0, 1.3, 0], gloss: 0.5 }, 0.012).tube(0.005, 0.005, 0.24, HONEY, { at: [0.32, 0.89, 0.02] }, 6);
    s.add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.008, 0), new THREE.Vector2(0.12, 0.01), new THREE.Vector2(0.008, 0.2)])), CREAM, { at: [0.32, 0.8, 0.02], turn: [0, 0.2, 0], through: 1 }).add(new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0.008, 0), new THREE.Vector2(0.008, 0.2), new THREE.Vector2(0.12, 0.01)])), CREAM, { at: [0.32, 0.8, 0.02], turn: [0, 0.2, 0], through: 1 });
  },
  horse({ hard: s }) {
    const [c, red, mane, o] = ["#d8c6a0", "#b8331f", "#3c2517", { gloss: 0.4 }];
    for (const x of [-0.14, 0.14]) s.bent([[x, 0.17, 0.56], [x, 0.05, 0.32], [x, 0.02, 0], [x, 0.05, -0.32], [x, 0.17, -0.56]], 0.018, red, { gloss: 0.6 }, 20, 7);
    for (const z of [-0.3, 0.3]) s.block(0.3, 0.02, 0.05, red, { at: [0, 0.062, z], gloss: 0.6 });
    for (const x of [-1, 1]) for (const [z, to] of [[0.17, 0.31], [-0.19, -0.31]]) s.bent([[x * 0.08, 0.5, z], [x * 0.11, 0.3, (z + to) / 2 + 0.01], [x * 0.125, 0.09, to]], 0.027, c, o, 8, 8).ball(0.034, mane, { at: [x * 0.127, 0.09, to], size: [1, 0.8, 1.2], gloss: 0.5 }, 10, 8);
    s.add(new THREE.SphereGeometry(0.155, 22, 16), c, { ...o, at: [0, 0.55, 0], size: [0.88, 0.95, 1.8] });
    s.add(snake([[0, 0.5, 0.16], [0, 0.66, 0.27], [0, 0.8, 0.33], [0, 0.89, 0.35]], (t) => 0.115 - 0.05 * t, 10, 14), c, o);
    s.add(snake([[0, 0.93, 0.29], [0, 0.915, 0.36], [0, 0.86, 0.46], [0, 0.805, 0.545], [0, 0.785, 0.575]], (t) => 0.002 + 0.076 * Math.min(1, t * 6) ** 0.5 * (1 - 0.42 * t) * Math.min(1, (1 - t) * 9) ** 0.5, 16, 14), c, o);
    for (const x of [-1, 1]) {
      s.add(snake([[x * 0.036, 0.955, 0.31], [x * 0.047, 0.995, 0.3], [x * 0.05, 1.035, 0.305]], (t) => 0.021 * (1 - t) + 0.001, 6, 8), c, o);
      s.ball(0.017, "#0e0b09", { at: [x * 0.056, 0.905, 0.395], gloss: 1 }, 12, 9).ball(0.0045, "#ffffff", { at: [x * 0.07, 0.913, 0.402], gloss: 1 }, 6, 5).ball(0.007, "#5b3a2a", { at: [x * 0.023, 0.803, 0.569] }, 7, 5);
    }
    for (let i = 0; i < 11; i++) s.add(new THREE.SphereGeometry(0.034, 9, 7), mane, { at: [Math.sin(i * 1.9) * 0.012, 0.965 - i * 0.04, (i < 2 ? 0.335 : 0.3) - i * 0.017 - Math.max(0, i - 4) * 0.01], size: [0.7, 1.3, 1] });
    s.bent([[0, 0.6, -0.26], [0, 0.62, -0.36], [0.01, 0.48, -0.42], [0.02, 0.36, -0.4]], 0.028, mane, {}, 12, 8);
    s.block(0.24, 0.05, 0.26, red, { at: [0, 0.695, -0.01], gloss: 0.5 }, 0.022).tube(0.01, 0.01, 0.28, HONEY, { at: [0, 0.8, 0.33], turn: [0, 0, Math.PI / 2], gloss: 0.5 }, 9);
    // The bridle.
    s.ring(0.057, 0.0065, red, { at: [0, 0.835, 0.5], turn: [0.95, 0, 0], gloss: 0.5 }, 6, 20);
    for (const x of [-1, 1]) s.bent([[x * 0.055, 0.84, 0.495], [x * 0.071, 0.87, 0.41], [x * 0.085, 0.79, 0.27], [x * 0.05, 0.74, 0.12]], 0.0055, red, { gloss: 0.5 }, 12, 5);
  },
  papers({ hard: s, art }) {
    for (const [name, x, y, a] of [["paper1", -0.42, 0.1, 0.06], ["paper2", 0.02, 0.04, -0.03], ["paper3", 0.42, 0.13, -0.09], ["paper4", 0.24, -0.24, 0.05]]) {
      art.put(name, 0.36, 0.288, { at: [x, y, 0.004 + x * 0.002], turn: [0, 0, a] });
      s.ball(0.009, RED, { at: [x, y + 0.13, 0.01], gloss: 0.8 }, 8, 6);
    }
  },
  marks({ art }) {
    art.put("marks", 0.078, 1.3, { at: [0, 0.78, 0.006], gloss: 0.2 });
  },
  wheel({ hard: s }) {
    s.ring(0.17, 0.016, WOOD, { at: [0, 0, 0.05], gloss: 0.6 }, 8, 30).ring(0.17, 0.006, BRASS, { at: [0, 0, 0.066], gloss: 1 }, 6, 30).tube(0.036, 0.036, 0.05, BRASS, { at: [0, 0, 0.045], turn: [Math.PI / 2, 0, 0], gloss: 1 }, 16);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      s.tube(0.009, 0.009, 0.24, WOOD, { at: [Math.sin(a) * 0.12, Math.cos(a) * 0.12, 0.05], turn: [0, 0, -a], gloss: 0.6 }, 7).add(new THREE.SphereGeometry(0.014, 8, 6), WOOD, { at: [Math.sin(a) * 0.245, Math.cos(a) * 0.245, 0.05], turn: [0, 0, -a], size: [1, 2, 1], gloss: 0.6 });
    }
  },
  bunting({ hard: s, soft }, { to: [bx, by, bz] }) {
    // Little flags on a string, from one corner of the room to the other.
    const long = Math.hypot(bx, bz);
    const n = Math.max(6, Math.round(long / 0.26));
    const at = (t) => [bx * t, by * t - Math.sin(t * Math.PI) * long * 0.075, bz * t];
    const sway = (x, y) => 0.004 + Math.max(0, 0.03 - y * 0.02);
    soft.bent(Array.from({ length: 12 }, (_, i) => at(i / 11)), 0.0035, "#d8ccb0", { sway: () => 0.012 }, 30, 4);
    for (let i = 0; i < n; i++) {
      const [a, b] = [at((i + 0.12) / n), at((i + 0.88) / n)];
      const low = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 0.2, (a[2] + b[2]) / 2 + 0.01];
      soft.add(net(3, 5, (u, v) => [0, 1, 2].map((k) => (a[k] + (b[k] - a[k]) * (0.5 + (u - 0.5) * (1 - v * 0.98))) * (1 - v) + (low[k] + (b[k] - a[k]) * (u - 0.5) * (1 - v)) * v)), [RED, YELLOW, "#4f8fb0", "#e8dfc8", GREEN][i % 5], { through: 1, sway });
    }
    void s;
  },
  weed({ soft }, one, seed) {
    for (let i = 0; i < 9; i++) {
      const [a, tall, lean] = [seed() * 6.283, 0.45 + seed() * 0.75, 0.1 + seed() * 0.22];
      const [ox, oz] = [Math.cos(a) * 0.05, Math.sin(a) * 0.05];
      const wide = 0.018 + seed() * 0.016;
      soft.add(net(2, 11, (u, v) => {
        const out = lean * v * v + Math.sin(v * 7 + i) * 0.03 * v;
        const w = wide * Math.sin(Math.min(1, v * 1.4 + 0.25) * 1.9) * (1 - v ** 6);
        const turn = a + v * 1.7;
        return [ox + Math.cos(a) * out + Math.sin(turn) * (u - 0.5) * 2 * w, v * tall, oz + Math.sin(a) * out - Math.cos(turn) * (u - 0.5) * 2 * w];
      }), i % 3 ? "#4f6d2a" : "#7c7a2c", { through: 1, gloss: 0.3, made: "leaf", sway: (x, y) => y * 0.16 });
    }
  },
  anemone({ soft }, { seed: s0 }, seed) {
    const [tone, tip] = [["#c94f6a", "#f3c7b0"], ["#d98a32", "#f6e3b0"], ["#7a5bb0", "#d5c4ee"], ["#5fa08a", "#e4f0c8"]][Math.floor(s0 * 4)].map((hex) => new THREE.Color(hex).toArray());
    soft.turned([[0.001, 0.07], [0.05, 0.075], [0.062, 0.05], [0.05, 0.02], [0.066, 0]], tone, { through: 0.4, made: "flesh" }, 16);
    for (let i = 0; i < 40; i++) {
      const a = i * 2.4;
      const r = Math.sqrt(i / 40) * 0.056;
      const out = 0.03 + r * 2.1 + seed() * 0.02;
      const tall = 0.17 + seed() * 0.06 - r * 0.7;
      soft.bent([[Math.cos(a) * r, 0.068, Math.sin(a) * r], [Math.cos(a) * (r + out * 0.55), 0.068 + tall * 0.6, Math.sin(a) * (r + out * 0.55)], [Math.cos(a) * (r + out), 0.068 + tall, Math.sin(a) * (r + out)]], 0.0062, "#ffffff", { through: 0.9, made: "flesh", sway: (x, y) => Math.max(0, y - 0.06) * 0.22, tint: (v) => { const k = Math.min(1, Math.max(0, (v.y - 0.07) / 0.17)) ** 2; return tone.map((c, n) => c + (tip[n] - c) * k); } }, 6, 4);
    }
  },
  coral({ hard: s }, { seed: s0 }, seed) {
    const tone = ["#d1492f", "#e08a3a", "#9a4f8e", "#d9b04a", "#d66a78"][Math.floor(s0 * 5)];
    const grow = (from, dir, long, r, level) => {
      const to = from.map((v, i) => v + dir[i] * long);
      const mid = from.map((v, i) => (v + to[i]) / 2 + (seed() - 0.5) * long * 0.22);
      s.bent([from, mid, to], r, tone, { through: 0.25, gloss: 0.1, made: "crust" }, 4, 6).ball(r * 1.08, tone, { at: to, through: 0.3, made: "crust" }, 7, 5);
      if (level < 3) for (let i = 0; i < (level ? 2 : 4); i++) {
        const next = new THREE.Vector3(dir[0] + (seed() - 0.5) * 1.5, Math.max(0.25, dir[1] + seed() * 0.4), dir[2] + (seed() - 0.5) * 1.5).normalize();
        grow(i ? to : mid, next.toArray(), long * (0.66 + seed() * 0.2), r * 0.74, level + 1);
      }
    };
    grow([0, -0.02, 0], [0, 1, 0], 0.09, 0.02, 0);
    grow([0.04, -0.02, 0.02], [0.35, 0.92, 0.1], 0.08, 0.017, 1);
  },
  /** Sand that came in under the door, and what the years left along the walls. */
  drift({ hard: s }, { w, d, high }, seed) {
    const shift = seed() * 9;
    s.add(net(18, 14, (u, v) => {
      const [x, z] = [(0.5 - u) * w, v * d];
      const side = Math.min(1, (0.5 - Math.abs(u - 0.5)) * 5);
      const bumps = 0.78 + 0.2 * Math.sin(x * 7 + shift + z * 3.1) + 0.1 * Math.sin(z * 11 - x * 5 + shift);
      return [x, high * (1 - v) ** 1.6 * (3 - 2 * side) * side * side * bumps - 0.004, z];
    }), [0.33, 0.32, 0.24], { gloss: 0, made: "sand" });
  },
  star({ hard: s }, { seed: s0, tilt }) {
    const g = new THREE.SphereGeometry(1, 60, 9);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      const a = Math.atan2(z, x);
      const flat = Math.hypot(x, z);
      const r = 0.026 + 0.064 * Math.abs(Math.cos(a * 2.5)) ** 1.7;
      p.setXYZ(i, Math.cos(a + tilt) * r * flat, Math.sin(a + tilt) * r * flat, Math.abs(y) * 0.022 * (1.2 - flat * 0.5));
    }
    g.computeVertexNormals();
    s.add(g, ["#d8562f", "#c7483a", "#e0a03a", "#8c4f86"][Math.floor(s0 * 4)], { gloss: 0.15, made: "crust", tint: speckle(["#d8562f", "#c7483a", "#e0a03a", "#8c4f86"][Math.floor(s0 * 4)], 0.22) });
  },
};

/** A flat star with five points. */
function star5(r, deep) {
  const outline = new THREE.Shape(Array.from({ length: 10 }, (_, i) => new THREE.Vector2(Math.sin((i / 10) * 6.283) * r * (i % 2 ? 0.44 : 1), Math.cos((i / 10) * 6.283) * r * (i % 2 ? 0.44 : 1))));
  return new THREE.ExtrudeGeometry(outline, { depth: deep, bevelEnabled: false });
}
function frame(s, w, h, wide, tone) {
  const o = { gloss: 0.55 };
  for (const x of [-1, 1]) s.block(wide, h + wide * 2, 0.03, tone, { ...o, at: [(x * (w + wide)) / 2, 0, 0.012] }, 0.011);
  for (const y of [-1, 1]) s.block(w, wide, 0.03, tone, { ...o, at: [0, (y * (h + wide)) / 2, 0.012] }, 0.011);
}

/** Frames around doors and windows, open doors, sills, and the last glass in the windows. */
function joinery(k, plan) {
  const { hard: s } = k;
  const { size, doors, windows, whole, side } = plan;
  const paint = "#ddd1b4";
  const o = { gloss: 0.32 };
  for (const { at, to, hole: [z0, z1, y0, y1], kind } of doors) {
    const [a, b] = [Math.min(at, to), Math.max(at, to)];
    for (const [x, dir] of [[a, -1], [b, 1]]) {
      for (const z of [z0, z1]) s.block(0.022, y1 - y0 + 0.09, 0.09, paint, { ...o, at: [x + dir * 0.008, (y0 + y1 + 0.09) / 2, z + (z === z0 ? -0.045 : 0.045)] }, 0.008);
      s.block(0.026, 0.1, z1 - z0 + 0.22, paint, { ...o, at: [x + dir * 0.01, y1 + 0.05, (z0 + z1) / 2] }, 0.01);
    }
    if (kind === "wide") continue;
    // The door itself stands open against the wall of the room.
    const out = Math.abs(at) > Math.abs(to) ? at : to;
    const dir = Math.sign(out);
    const [wide, high, turn] = [z1 - z0 - 0.02, y1 - y0 - 0.03, 0.12];
    const mid = [out + dir * (0.05 + (Math.sin(turn) * wide) / 2), y0 + 0.012 + high / 2, z1 + 0.05 + (Math.cos(turn) * wide) / 2];
    const tone = kind === "door" && y0 > 1 ? "#cfc2a0" : "#8fb4a2";
    s.block(0.036, high, wide, tone, { ...o, at: mid, turn: [0, dir * turn, 0] }, 0.01);
    for (const [y, tall] of [[0.27, 0.4], [-0.24, 0.42]]) for (const f of [-1, 1]) s.block(0.012, high * tall, wide - 0.24, tone, { gloss: 0.4, at: [mid[0] + f * 0.017, mid[1] + y * high, mid[2]], turn: [0, dir * turn, 0] }, 0.012);
    for (const f of [-1, 1]) s.ball(0.026, BRASS, { at: [mid[0] + f * 0.05 + dir * Math.sin(turn) * wide * 0.42, y0 + 0.98, mid[2] + wide * 0.42], gloss: 1 }, 12, 9);
  }
  windows.slice(1).forEach(({ x, y, w, h }) => {
    for (const k2 of [-1, 1]) {
      s.block(0.05, h, 0.05, paint, { ...o, at: [x + (k2 * (w - 0.05)) / 2, y, 0.09] }, 0.008).block(w, 0.05, 0.05, paint, { ...o, at: [x, y + (k2 * (h - 0.05)) / 2, 0.09] }, 0.008);
      s.block(0.09, h + 0.18, 0.022, paint, { ...o, at: [x + k2 * (w / 2 + 0.045), y, 0.309] }, 0.008);
    }
    s.block(0.032, h, 0.034, paint, { ...o, at: [x, y, 0.09] }, 0.008).block(w, 0.032, 0.034, paint, { ...o, at: [x, y + h * 0.16, 0.09] }, 0.008).block(w + 0.24, 0.1, 0.026, paint, { ...o, at: [x, y + h / 2 + 0.05, 0.31] }, 0.01).block(w + 0.22, 0.03, 0.2, paint, { ...o, at: [x, y - h / 2 + 0.005, 0.3] }, 0.01);
  });
  void whole;
  void side;
  void size;
}

/** Everything that stands, hangs and grows in the house, as three nets: hard things, soft things and pictures. */
/** The tin box on the wardrobe, and its lid, which hangs at the back edge. */
export function tinBox() {
  const [box, lid] = [new Thing(), new Thing()];
  const [w, h, d, wall] = [0.36, 0.14, 0.25, 0.008];
  const tin = { gloss: 0.75, made: "enamel" };
  for (const x of [-1, 1]) box.block(wall, h, d, "#a8342a", { ...tin, at: [(x * (w - wall)) / 2, h / 2, 0] }, 0.003);
  for (const z of [-1, 1]) box.block(w, h, wall, "#a8342a", { ...tin, at: [0, h / 2, (z * (d - wall)) / 2] }, 0.003);
  box.block(w - 0.01, 0.008, d - 0.01, "#7a2620", { at: [0, 0.005, 0] }, 0.002).add(star5(0.05, 0.008), YELLOW, { at: [0, 0.065, 0.126], gloss: 0.8 });
  lid.block(w + 0.016, 0.042, d + 0.016, "#c04432", { ...tin, at: [0, 0.02, d / 2] }, 0.014).block(0.04, 0.05, 0.012, BRASS, { at: [0, 0.0, d + 0.012], gloss: 1 });
  lid.bent([[-0.06, 0.04, d / 2], [-0.05, 0.075, d / 2], [0.05, 0.075, d / 2], [0.06, 0.04, d / 2]], 0.007, BRASS, { gloss: 1 }, 10, 6);
  return [box.geometry(), lid.geometry(), h, d];
}

export function furnish(plan) {
  const all = { hard: new Thing(), soft: new Thing(), art: new Pictures() };
  // In these the dull parts are of cloth, everywhere else they are painted.
  const wool = new Set(["party", "kidrug", "stool", "sofa", "lamp", "mat", "bed", "horse"]);
  const turn = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const v = new THREE.Vector3();
  const pour = (into, from, matrix) => {
    const first = into.position.length / 3;
    const straight = new THREE.Matrix3().getNormalMatrix(matrix);
    for (let i = 0; i < from.position.length; i += 3) {
      v.set(from.position[i], from.position[i + 1], from.position[i + 2]).applyMatrix4(matrix);
      into.position.push(v.x, v.y, v.z);
      v.set(from.normal[i], from.normal[i + 1], from.normal[i + 2]).applyMatrix3(straight).normalize();
      into.normal.push(v.x, v.y, v.z);
    }
    for (const name of ["color", "mat", "sway", "own", "uv", "gloss"]) if (from[name]) for (const one of from[name]) into[name].push(one);
    for (const i of from.index) into.index.push(first + i);
  };
  const tones = ["#b8432c", "#2f6f7e", "#d29a35", "#5f7f4a", "#8a4a26", "#7a3f4a"];
  let chairs = 0;
  plan.items.forEach((one, i) => {
    const seed = dice(((one.seed ?? (i * 0.6180339) % 1) * 0.98 + 0.01) % 1);
    const kit = { hard: new Thing(wool.has(one.kind) ? "cloth" : "paint"), soft: new Thing("cloth"), art: new Pictures() };
    const matrix = new THREE.Matrix4();
    const lift = new THREE.Matrix4();
    let { kind } = one;
    if (kind === "fallen" || kind === "upchair") {
      // Wood floats: some of the chairs went up with the water and are still there.
      lift.makeRotationFromEuler(kind === "fallen" ? new THREE.Euler(-Math.PI / 2 + 0.08, 0, 0) : new THREE.Euler(Math.PI - 0.12, 0, 0.09));
      lift.setPosition(0, kind === "fallen" ? 0.255 : -0.03, kind === "fallen" ? 0.4 : 0);
      kind = "chair";
    }
    if (!MAKE[kind]) throw new Error(`No such thing: ${kind}`);
    MAKE[kind](kit, kind === "chair" ? { ...one, tone: tones[chairs++ % tones.length] } : one, seed);
    matrix.compose(new THREE.Vector3(one.x, one.y, one.z), turn.setFromAxisAngle(up, one.turn), new THREE.Vector3(1, 1, 1).multiplyScalar(one.scale ?? 1));
    // The stairs come in the measures of the house itself, only mirrored with it.
    if (kind === "stairs" || kind === "banister") matrix.makeScale(plan.side, 1, 1).setPosition(0, one.y, 0);
    matrix.multiply(lift);
    for (const name of ["hard", "soft", "art"]) pour(all[name], kit[name], matrix);
    if (matrix.determinant() < 0) for (const name of ["hard", "soft", "art"]) flip(all[name].index, kit[name].index.length);
  });
  joinery(all, plan);
  const pack = (thing) => ({
    position: new Float32Array(thing.position),
    normal: new Float32Array(thing.normal),
    index: new Uint32Array(thing.index),
    ...(thing.uv ? { uv: new Float32Array(thing.uv), gloss: new Float32Array(thing.gloss) } : { color: new Float32Array(thing.color), mat: new Float32Array(thing.mat), sway: new Float32Array(thing.sway), own: new Float32Array(thing.own) }),
  });
  return { hard: pack(all.hard), soft: pack(all.soft), art: pack(all.art) };
}
/** Mirrored faces look the other way, so their corners are counted backwards. */
function flip(index, count) {
  for (let i = index.length - count; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2], index[i + 1]];
}
