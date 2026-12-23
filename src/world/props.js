// The loose things of a drowned street, each built once and drawn many times.
import * as THREE from "../../vendor/three.module.min.js";
import { solidMaterial } from "./materials.js";
import { Shape } from "./shapes.js";

const PAINT = [9, 0, 0]; // Marks car paint: the shader picks a colour for every car.

const paint = /* glsl */ `
vec3 coat(float s){ float k=floor(s*8.); return k<1.?vec3(.46,.07,.05):k<2.?vec3(.62,.58,.50):k<3.?vec3(.09,.17,.32):k<4.?vec3(.42,.43,.44):k<5.?vec3(.10,.24,.19):k<6.?vec3(.62,.40,.08):k<7.?vec3(.08,.08,.09):vec3(.24,.40,.46); }
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
  if(vColor.r>5.) vColor=coat(shape.w);
  // Sunk in a little, never quite level.
  float a=(fract(shape.w*7.)-.5)*.13, b=(fract(shape.w*13.)-.5)*.10; p.y+=p.x*a+p.z*b-.05-fract(shape.w*3.)*.16;
}`;
const lean = /* glsl */ `
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){ float a=(fract(shape.w*7.)-.5)*.055, b=(fract(shape.w*13.)-.5)*.05; if(fract(shape.w*31.)>.86) a*=5.; p.x+=a*p.y*(.4+p.y*.12); p.z+=b*p.y; }`;
const sway = /* glsl */ `
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
  float h=position.y, t=uTime*.55+place.x*.11+place.z*.15+fract(shape.w*9.)*2.; float a=h*sqrt(h)*shape.y;
  vec2 o=vec2(sin(t)*.15+sin(t*1.63+h*3.4)*.07,cos(t*.8+h*2.1)*.11)*a;
  vec3 q=place.xyz+vec3(0.,p.y,0.); vec2 d=q.xz-uSubPos.xz; float r=length(vec3(d,(q.y-uSubPos.y)*.7)); o+=d/max(length(d),.2)*smoothstep(4.2,.6,r)*1.7*h;
  float c=cos(place.w), s=sin(place.w); p.xz+=mat2(c,s,-s,c)*o; p.y-=dot(o,o)/max(shape.y,1.)*.35;
  vColor=mix(aColor,aColor.gbr*vec3(1.2,.9,.5),fract(shape.w*5.)*.35)*(.55+.75*h);
}`;
const stay = /* glsl */ `void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){ vColor=aColor*(.75+.5*fract(shape.w*11.)); }`;
const coralColor = /* glsl */ `
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){ float k=floor(shape.w*6.); vColor=(k<1.?vec3(.95,.34,.20):k<2.?vec3(.86,.22,.42):k<3.?vec3(.96,.62,.18):k<4.?vec3(.52,.26,.68):k<5.?vec3(.86,.78,.62):vec3(.30,.62,.50))*aColor; }`;

function lamp() {
  const metal = "#3a4a44";
  return new Shape()
    .turned([[0.001, 0], [0.2, 0], [0.2, 0.12], [0.13, 0.35], [0.1, 0.9], [0.065, 1.0], [0.05, 5.6], [0.001, 5.6]], metal, { gloss: 0.4, grow: 0.8 }, 9)
    .bent([[0, 5.45, 0], [0.12, 5.95, 0], [0.55, 6.2, 0], [1.05, 6.16, 0]], 0.04, metal, { gloss: 0.4, grow: 0.7 }, 10, 6)
    .turned([[0.001, 0.26], [0.09, 0.24], [0.13, 0.12], [0.27, 0], [0.24, -0.02]], metal, { gloss: 0.4, grow: 0.7, at: [1.12, 6.0, 0] }, 12)
    .ball(0.15, "#9aa593", { gloss: 0.8, grow: 0.3, at: [1.12, 5.96, 0], size: [1, 0.75, 1] }, 10, 7);
}
function car() {
  const s = new Shape();
  const body = [[-2.02, 0.34], [-2.1, 0.62], [-2.0, 0.92], [-1.62, 1.0], [-1.16, 1.05], [-0.72, 1.44], [-0.4, 1.5], [0.42, 1.5], [0.72, 1.42], [1.2, 1.0], [1.92, 0.86], [2.1, 0.66], [2.06, 0.34], [1.72, 0.32], [1.62, 0.6], [1.38, 0.72], [1.12, 0.6], [1.02, 0.32], [-1.0, 0.32], [-1.1, 0.6], [-1.34, 0.72], [-1.58, 0.6], [-1.68, 0.32]];
  s.pushed(body, 1.66, PAINT, { gloss: 0.6, grow: 0.95 }, 0.1);
  s.pushed([[-1.02, 1.07], [-0.64, 1.38], [-0.38, 1.42], [-0.06, 1.42], [-0.06, 1.05]], 1.7, "#0b0f0e", { gloss: 0.9, grow: 0.35 }, 0.02);
  s.pushed([[0.04, 1.05], [0.04, 1.42], [0.38, 1.42], [0.64, 1.36], [1.0, 1.04]], 1.7, "#0b0f0e", { gloss: 0.9, grow: 0.35 }, 0.02);
  s.box(1.38, 0.5, 0.02, "#0b0f0e", { gloss: 0.9, grow: 0.3, at: [0, 1.235, 0.985], turn: [-0.86, 0, 0] });
  s.box(1.34, 0.5, 0.02, "#0b0f0e", { gloss: 0.9, grow: 0.3, at: [0, 1.27, -0.965], turn: [0.86, 0, 0] });
  for (const x of [-0.78, 0.78]) for (const z of [-1.34, 1.37]) s.tube(0.33, 0.33, 0.2, "#141414", { gloss: 0.1, grow: 0.6, at: [x, 0.32, z], turn: [0, 0, Math.PI / 2] }, 14).tube(0.17, 0.17, 0.215, "#5c5c58", { gloss: 0.6, grow: 0.5, at: [x, 0.32, z], turn: [0, 0, Math.PI / 2] }, 10);
  for (const x of [-0.6, 0.6]) s.box(0.34, 0.13, 0.05, "#b9b7a4", { gloss: 0.9, grow: 0.2, at: [x, 0.72, 2.07] }).box(0.3, 0.13, 0.05, "#5a1510", { gloss: 0.7, grow: 0.2, at: [x, 0.78, -2.06] });
  return s;
}
/** The same bus lies dead in the street and swims through it. */
export function bus(window, glow) {
  const s = new Shape();
  s.pushed([[-5.5, 0.4], [-5.6, 0.8], [-5.55, 2.7], [-5.3, 2.98], [5.2, 2.98], [5.5, 2.7], [5.62, 1.4], [5.55, 0.4], [4.2, 0.36], [4.05, 0.8], [3.7, 0.95], [3.35, 0.8], [3.2, 0.36], [-2.6, 0.36], [-2.75, 0.8], [-3.1, 0.95], [-3.45, 0.8], [-3.6, 0.36]], 2.5, "#a9542b", { gloss: 0.5, grow: 0.9 }, 0.12);
  for (let i = 0; i < 8; i++) for (const x of [-1.262, 1.262]) s.box(0.03, 0.86, 1.08, window, { gloss: 0.9, glow, grow: glow ? 0 : 0.35, at: [x, 2.0, -4.55 + i * 1.24] });
  s.box(2.1, 1.15, 0.05, window, { gloss: 0.9, glow, grow: glow ? 0 : 0.3, at: [0, 1.95, 5.6], turn: [-0.08, 0, 0] });
  s.box(1.9, 0.7, 0.05, window, { gloss: 0.9, glow, grow: glow ? 0 : 0.3, at: [0, 2.05, -5.62] });
  for (const x of [-1.05, 1.05]) for (const z of [-3.1, 3.7]) s.tube(0.48, 0.48, 0.3, "#131313", { grow: 0.6, at: [x, 0.48, z], turn: [0, 0, Math.PI / 2] }, 16);
  return s;
}
const bin = () => new Shape().turned([[0.001, 0], [0.2, 0], [0.25, 0.82], [0.28, 0.86], [0.26, 0.9], [0.23, 0.86], [0.18, 0.1]], "#33453c", { gloss: 0.4, grow: 0.9 }, 12);
const post = () => new Shape().box(0.52, 0.95, 0.4, "#a8841c", { gloss: 0.5, grow: 0.75, at: [0, 0.95, 0] }).tube(0.2, 0.2, 0.52, "#a8841c", { gloss: 0.5, grow: 0.75, at: [0, 1.42, 0], turn: [0, 0, Math.PI / 2] }, 14).box(0.36, 0.05, 0.42, "#0c0c0b", { at: [0, 1.3, 0] }).box(0.1, 0.5, 0.1, "#39423e", { at: [0, 0.25, 0], gloss: 0.4, grow: 0.8 });
const bike = () => {
  const s = new Shape();
  const m = { gloss: 0.6, grow: 0.8 };
  for (const z of [-0.52, 0.52]) s.ring(0.33, 0.022, "#4b4a46", { ...m, at: [0, 0.34, z], turn: [0, Math.PI / 2, 0] }, 5, 18);
  s.bent([[0, 0.34, -0.52], [0, 0.42, -0.05], [0, 0.86, 0.38]], 0.022, "#2f5a68", m, 6, 5).bent([[0, 0.42, -0.05], [0, 0.88, -0.2]], 0.022, "#2f5a68", m, 3, 5).bent([[0, 0.8, -0.18], [0, 0.84, 0.36], [0, 0.34, 0.52]], 0.022, "#2f5a68", m, 7, 5);
  return s.box(0.13, 0.05, 0.26, "#221c18", { at: [0, 0.92, -0.2], grow: 0.8 }).bent([[-0.27, 0.95, 0.28], [0, 0.98, 0.4], [0.27, 0.95, 0.28]], 0.018, "#4b4a46", m, 6, 5);
};
const stop = () => new Shape().tube(0.035, 0.045, 2.7, "#59625c", { gloss: 0.5, grow: 0.8, at: [0, 1.35, 0] }, 8).tube(0.26, 0.26, 0.04, "#c79a22", { gloss: 0.5, grow: 0.5, at: [0, 2.75, 0], turn: [0, 0, Math.PI / 2] }, 22).box(0.03, 0.62, 0.42, "#8b9488", { gloss: 0.5, grow: 0.6, at: [0, 1.75, 0.16] });
const chimney = () => new Shape().box(1, 1, 1, "#6d3324", { grow: 0.75, at: [0, 0.5, 0] }).box(1.16, 0.07, 1.2, "#7b7466", { grow: 0.8, at: [0, 0.97, 0] }).tube(0.15, 0.18, 0.18, "#8a4a30", { grow: 0.7, at: [0, 1.08, 0] }, 10);
const vent = () => new Shape().box(1, 1, 1, "#6f746f", { gloss: 0.4, grow: 1, at: [0, 0.5, 0] }).box(1.06, 0.07, 1.06, "#565b57", { gloss: 0.4, grow: 1, at: [0, 0.98, 0] }).box(0.8, 0.5, 1.02, "#23282a", { grow: 0.4, at: [0, 0.52, 0] });
const tank = () => {
  const s = new Shape().tube(1.5, 1.5, 2.6, "#5a4230", { grow: 0.8, at: [0, 4.0, 0] }, 18).tube(0.04, 1.62, 0.9, "#4a4f4b", { gloss: 0.4, grow: 0.9, at: [0, 5.75, 0] }, 18);
  for (const y of [3.1, 4.0, 4.9]) s.ring(1.51, 0.03, "#3b3f3c", { gloss: 0.5, grow: 0.6, at: [0, y, 0], turn: [Math.PI / 2, 0, 0] }, 5, 22);
  for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.14, 2.8, 0.14, "#4a4f4b", { gloss: 0.5, grow: 0.8, at: [x, 1.35, z] });
  return s.box(2.2, 0.1, 0.1, "#4a4f4b", { grow: 0.8, at: [0, 1.4, 1] }).box(0.1, 0.1, 2.2, "#4a4f4b", { grow: 0.8, at: [1, 1.4, 0] });
};
/** The golden cock on a church tower. */
const vane = () => {
  const gold = "#d29a2a";
  const m = { gloss: 0.9, grow: 0.12 };
  return new Shape()
    .tube(0.028, 0.04, 1.5, "#3b3f3c", { gloss: 0.5, grow: 0.4, at: [0, 0.7, 0] }, 7)
    .ball(0.17, gold, { ...m, at: [0, 0.34, 0] }, 14, 9)
    .pushed([[-0.5, 1.5], [-0.62, 1.82], [-0.46, 2.06], [-0.2, 1.98], [-0.14, 1.78], [0.06, 1.74], [0.17, 1.94], [0.23, 2.12], [0.33, 2.16], [0.43, 2.05], [0.56, 1.99], [0.43, 1.94], [0.42, 1.72], [0.3, 1.52], [0.05, 1.4], [-0.02, 1.32], [-0.1, 1.4], [-0.3, 1.45]], 0.07, gold, m, 0.018);
};
/** The crescent on a dome or a minaret. */
const moon = () => {
  const gold = "#d29a2a";
  const m = { gloss: 0.9, grow: 0.12 };
  const arc = [];
  for (let i = 0; i <= 12; i++) {
    const a = -0.9 + (i / 12) * (Math.PI * 2 - 1.34) + Math.PI / 2 + 1.57;
    arc.push([Math.cos(a) * 0.36, 2.0 + Math.sin(a) * 0.36, 0]);
  }
  return new Shape().tube(0.03, 0.05, 1.7, gold, { ...m, at: [0, 0.8, 0] }, 7).ball(0.2, gold, { ...m, at: [0, 0.42, 0], size: [1, 0.8, 1] }, 12, 8).ball(0.14, gold, { ...m, at: [0, 0.84, 0], size: [1, 0.8, 1] }, 12, 8).ball(0.09, gold, { ...m, at: [0, 1.16, 0] }, 10, 7).bent(arc, 0.045, gold, m, 26, 7);
};
function rock() {
  const g = new THREE.IcosahedronGeometry(0.6, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.78 + 0.44 * Math.abs(Math.sin(p.getX(i) * 7.3 + p.getY(i) * 11.1 + p.getZ(i) * 5.7));
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.computeVertexNormals();
  return new Shape().add(g, "#6b6257", { grow: 0.8 });
}
function coral() {
  const s = new Shape();
  let a = 5;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const branch = (from, dir, long, thick, left) => {
    const mid = from.map((v, i) => v + dir[i] * long * 0.5 + (r() - 0.5) * long * 0.25);
    const to = from.map((v, i) => v + dir[i] * long);
    s.bent([from, mid, to], thick, [1, 1, 1], { grow: 0.12, through: 0.3, tint: (v, c) => c.setScalar(0.55 + v.y * 0.5).toArray() }, 4, 5);
    s.ball(thick * 1.25, [1.15, 1.1, 1.05], { at: to, through: 0.3 }, 6, 4);
    if (left > 0) for (let i = 0; i < 2 + (r() > 0.6 ? 1 : 0); i++) {
      const d = [dir[0] + (r() - 0.5) * 1.5, dir[1] * 0.8 + r() * 0.4, dir[2] + (r() - 0.5) * 1.5];
      const l = Math.hypot(...d);
      branch(to, d.map((v) => v / l), long * 0.72, thick * 0.72, left - 1);
    }
  };
  for (let i = 0; i < 4; i++) branch([(r() - 0.5) * 0.25, -0.05, (r() - 0.5) * 0.25], [(r() - 0.5) * 0.9, 0.9, (r() - 0.5) * 0.9], 0.34, 0.055, 2);
  return s;
}
function kelp() {
  const s = new Shape();
  const g = new THREE.BufferGeometry();
  const p = [];
  const n = [];
  const index = [];
  const steps = 14;
  for (let blade = 0; blade < 5; blade++) {
    const turn = blade * 1.33;
    const first = p.length / 3;
    for (let i = 0; i <= steps; i++) {
      const h = i / steps;
      const w = (0.022 + 0.075 * Math.sin(Math.min(1, h * 1.12) * Math.PI) ** 0.6) * (1 - h * 0.45) * (1 + 0.32 * Math.sin(i * 2.4 + blade));
      const a = turn + h * 2.6;
      const off = 0.1 + h * (0.16 + blade * 0.05);
      const cx = Math.cos(turn) * off;
      const cz = Math.sin(turn) * off;
      for (const e of [-1, 1]) {
        p.push(cx + Math.cos(a) * w * e, h * (1 - ((blade * 0.37) % 0.62)), cz + Math.sin(a) * w * e);
        n.push(-Math.sin(a), 0.25, Math.cos(a));
      }
      if (i) index.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2 - 1, first + i * 2 + 1, first + i * 2);
    }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  g.setIndex(index);
  return s.add(g, [0.2, 0.34, 0.09], { through: 0.75, gloss: 0.12 });
}

/** One tall plant: a thin stem with a leaf at every step, turning around it. */
function tallKelp() {
  const g = new THREE.BufferGeometry();
  const p = [];
  const n = [];
  const index = [];
  const stem = 12;
  for (let i = 0; i <= stem; i++) for (let k = 0; k < 3; k++) {
    const a = (k / 3) * 6.283;
    const r = 0.026 * (1 - (i / stem) * 0.6);
    p.push(Math.cos(a) * r, i / stem, Math.sin(a) * r);
    n.push(Math.cos(a), 0, Math.sin(a));
    if (i) for (const [q, w] of [[0, 1]]) {
      const lo = (i - 1) * 3;
      const hi = i * 3;
      const next = (k + 1) % 3;
      index.push(lo + k, hi + k, lo + next, lo + next, hi + k, hi + next);
      void q;
      void w;
    }
  }
  const leaves = 30;
  for (let l = 0; l < leaves; l++) {
    const h = 0.05 + (l / leaves) * 0.95;
    const turn = l * 2.4;
    const long = (0.34 + 0.5 * Math.sin(h * 3.0)) * (0.8 + ((l * 7) % 5) * 0.09);
    const first = p.length / 3;
    const cuts = 4;
    for (let i = 0; i <= cuts; i++) {
      const t = i / cuts;
      const out = 0.03 + t * long;
      const wide = 0.115 * Math.sin(Math.min(1, t * 0.86 + 0.14) * 3.05) + 0.008;
      const bend = turn + Math.sin(t * 2.2 + l) * 0.3;
      const y = h + (0.035 * t - 0.05 * t * t) + (i % 2 ? 0.004 : -0.004);
      for (const e of [-1, 1]) {
        p.push(Math.cos(bend) * out - Math.sin(bend) * wide * e, y + e * 0.008 * Math.cos(l), Math.sin(bend) * out + Math.cos(bend) * wide * e);
        n.push(Math.cos(bend) * 0.35, 0.86, Math.sin(bend) * 0.35);
      }
      if (i) index.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2 - 1, first + i * 2 + 1, first + i * 2);
    }
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(n, 3));
  g.setIndex(index);
  return new Shape().add(g, [0.36, 0.33, 0.075], { through: 0.85, gloss: 0.2 });
}

/** Shows only the things near the player, from lists of many thousands. */
export class Scatter {
  constructor(shape, list, { move = "", radius = 110, most = 1200, cast = true, side = THREE.FrontSide } = {}) {
    this.list = list;
    this.radius = radius;
    this.most = Math.min(most, Math.max(1, list.length / 8));
    const base = shape.geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.shape = new THREE.InstancedBufferAttribute(new Float32Array(this.most * 4), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPlace", this.place);
    g.setAttribute("iShape", this.shape);
    g.instanceCount = 0;
    const { picture, shadow } = solidMaterial({ many: true, move, side, fade: true });
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.frustumCulled = false;
    if (cast) this.mesh.layers.enable(1);
    this.cells = new Map();
    for (let i = 0; i < list.length; i += 8) {
      const key = `${Math.floor(list[i] / 32)},${Math.floor(list[i + 2] / 32)}`;
      const cell = this.cells.get(key);
      if (cell) cell.push(i);
      else this.cells.set(key, [i]);
    }
  }
  update(x, z) {
    if (!this.list.length) return;
    const near = [];
    const r = Math.ceil(this.radius / 32);
    const ci = Math.floor(x / 32);
    const cj = Math.floor(z / 32);
    const list = this.list;
    for (let i = ci - r; i <= ci + r; i++)
      for (let j = cj - r; j <= cj + r; j++)
        for (const at of this.cells.get(`${i},${j}`) ?? []) {
          const far = (list[at] - x) ** 2 + (list[at + 2] - z) ** 2;
          if (far < this.radius ** 2) near.push([far, at]);
        }
    if (near.length > this.most) near.sort((a, b) => a[0] - b[0]);
    const count = Math.min(this.most, near.length);
    const a = this.place.array;
    const b = this.shape.array;
    for (let k = 0; k < count; k++) {
      const at = near[k][1];
      a.set(list.subarray(at, at + 4), k * 4);
      b.set(list.subarray(at + 4, at + 8), k * 4);
    }
    this.place.needsUpdate = true;
    this.shape.needsUpdate = true;
    this.mesh.geometry.instanceCount = count;
    this.mesh.visible = count > 0;
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.userData.shadow.dispose();
  }
}

const pick = (list, want) => {
  const out = [];
  for (let i = 0; i < list.length; i += 8) if (want(list[i + 5], (list[i] * 0.731 + list[i + 2] * 0.317) % 1 < 0 ? ((list[i] * 0.731 + list[i + 2] * 0.317) % 1) + 1 : (list[i] * 0.731 + list[i + 2] * 0.317) % 1)) out.push(...list.subarray(i, i + 8));
  return new Float32Array(out);
};

export function makeLoose(loose, amount = 1) {
  const two = THREE.DoubleSide;
  return [
    new Scatter(lamp(), loose.lamps, { move: lean, radius: 130, most: 220 }),
    new Scatter(car(), loose.cars, { move: paint, radius: 105, most: 130 }),
    new Scatter(bus("#0b0f0e", 0), loose.buses, { move: paint, radius: 140, most: 8 }),
    new Scatter(bin(), loose.bins, { move: lean, radius: 60, most: 60 }),
    new Scatter(post(), loose.posts, { move: stay, radius: 70, most: 20 }),
    new Scatter(bike(), loose.bikes, { move: lean, radius: 50, most: 70 }),
    new Scatter(stop(), loose.stops, { move: lean, radius: 80, most: 30 }),
    new Scatter(chimney(), loose.chimneys, { move: stay, radius: 120, most: 260 }),
    new Scatter(vent(), loose.vents, { move: stay, radius: 120, most: 500 }),
    new Scatter(tank(), loose.tanks, { move: lean, radius: 150, most: 60 }),
    new Scatter(vane(), loose.vanes, { move: stay, radius: 170, most: 16 }),
    new Scatter(moon(), loose.moons, { move: stay, radius: 170, most: 40 }),
    new Scatter(rock(), loose.rubble, { move: stay, radius: 80, most: 500 }),
    new Scatter(coral(), loose.coral, { move: coralColor, radius: 46, most: Math.round(130 * amount) }),
    new Scatter(kelp(), pick(loose.kelp, (h) => h < 2.7), { move: sway, radius: 52, most: Math.round(700 * amount), side: two, cast: false }),
    new Scatter(tallKelp(), pick(loose.kelp, (h, seed) => h >= 2.7 && seed < 0.62), { move: sway, radius: 84, most: Math.round(620 * amount), side: two }),
  ];
}
