// What settled on the houses in three hundred years: sea fans, sponges, anemones, mussels, barnacles, weed, starfish and urchins.
// Every kind is one small sculpture, built once and set down many times around the player.
import * as THREE from "../../vendor/three.module.min.js";
import { shared, uniformsWith, waterGlsl } from "../render/water.js";
import { grownGlsl } from "./grown.js";
import { lights } from "./light.js";
import { rig } from "../wild/skin.js";
import { signIn } from "./plates.js";
import { chance, openingOf } from "./walls.js";

const REACH = 34;
/** Small things would only be a few dots so far away, so they grow in later. */
const SOON = 21;
/** Up to here a plant is drawn with all its corners. */
const CLOSE = 10;
const fract = (v) => v - Math.floor(v);
const mix = (a, b, k) => a + (b - a) * k;
const dice = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** A sculpture: corners, and for every corner how far it is from the root (0) to the tip (1). Below zero is the inside of something hollow. */
class Clay {
  constructor() {
    [this.position, this.tip, this.index, this.normal] = [[], [], [], null];
  }
  corner(x, y, z, tip) {
    this.position.push(x, y, z);
    return this.tip.push(tip) - 1;
  }
  /** Joins two rings of corners. */
  join(a, b, sides, closed = true) {
    for (let k = 0; k < (closed ? sides : sides - 1); k++) {
      const n = (k + 1) % sides;
      this.index.push(a + k, b + k, a + n, a + n, b + k, b + n);
    }
  }
  /** A stem along some points. thick and tip are given for its beginning and its end, or for every point. */
  stem(points, thick, tips, sides = 4) {
    const of = (list, i, n) => (list.length > 2 ? list[i] : mix(list[0], list[1], i / n));
    let last = -1;
    const [d, u, v, p] = [0, 0, 0, 0].map(() => new THREE.Vector3());
    const n = points.length - 1;
    for (let i = 0; i <= n; i++) {
      const [a, b] = [points[Math.max(0, i - 1)], points[Math.min(n, i + 1)]];
      d.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
      u.set(0, 0, 1).cross(d);
      if (u.lengthSq() < 0.01) u.set(1, 0, 0).cross(d);
      u.normalize();
      v.crossVectors(d, u);
      const [wide, tip] = [of(thick, i, n), of(tips, i, n)];
      const first = this.tip.length;
      for (let s = 0; s < sides; s++) {
        const w = (s / sides) * 6.2832;
        p.set(...points[i]).addScaledVector(u, Math.cos(w) * wide).addScaledVector(v, Math.sin(w) * wide);
        this.corner(p.x, p.y, p.z, tip);
      }
      if (last >= 0) this.join(first, last, sides);
      last = first;
    }
  }
  /** Rings of [radius, height, tip] around an axis that leans. bump makes them uneven. */
  turned(rows, sides, { at = [0, 0, 0], lean = [0, 0], bump = () => 1 } = {}) {
    let last = -1;
    rows.forEach(([r, h, tip], i) => {
      const first = this.tip.length;
      for (let s = 0; s < sides; s++) {
        const w = (s / sides) * 6.2832;
        const q = r * bump(w, h, i);
        this.corner(at[0] + Math.cos(w) * q + lean[0] * h * h, at[1] + h, at[2] + Math.sin(w) * q + lean[1] * h * h, tip);
      }
      if (last >= 0) this.join(last, first, sides);
      last = first;
    });
  }
  geometry() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setIndex(this.index);
    if (this.normal) g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    else g.computeVertexNormals();
    g.setAttribute("aTip", new THREE.Float32BufferAttribute(this.tip, 1));
    return g;
  }
}

/** A sea fan: it grows flat, across the current, and fills its plane with twigs. */
function fan(fine) {
  const c = new Clay();
  const r = dice(77);
  const place = (x, y) => [x, y, 0.22 * x * x + 0.025 * Math.sin(y * 9 + x * 6)];
  const grow = (x, y, a, thick, long, left) => {
    const points = [[x, y]];
    for (let i = 0; i < 3; i++) {
      a += (r() - 0.5) * 0.3 - a * 0.05;
      x += Math.sin(a) * long;
      y += Math.cos(a) * long;
      points.push([x, y]);
      if (left < 4) for (const side of [-1, 1]) if (r() < 0.62) {
        const b = a + side * (0.7 + r() * 0.4);
        const far = long * (0.8 + r() * 0.9);
        if (fine) c.stem([place(x, y), place(x + Math.sin(b) * far, y + Math.cos(b) * far)], [thick * 0.5, thick * 0.3], [y, Math.min(1, y + 0.12)], 3);
      }
    }
    const seen = fine ? points : [points[0], points[3]];
    c.stem(seen.map((p) => place(...p)), fine ? [thick, thick * 0.74] : [thick * 1.3, thick * 1.1], [points[0][1], points[3][1]], fine && left > 3 ? 5 : 3);
    if (left > 0) for (const side of [-1, 1]) grow(x, y, a + side * (0.3 + r() * 0.24), thick * 0.72, long * 0.9, left - 1);
  };
  grow(0, -0.03, 0, 0.026, 0.065, 5);
  return c;
}
/** Tube sponges: a family of chimneys, hollow inside. */
function tubes(fine) {
  const c = new Clay();
  const r = dice(1234);
  for (let i = 0; i < 8; i++) {
    const w = i * 2.4;
    const out = i ? 0.1 + 0.13 * r() : 0;
    const [high, wide] = [i ? 0.35 + r() * 0.55 : 1, 0.075 + r() * 0.045];
    const [a, b] = [r() * 6, r() * 6];
    const rows = [[wide * 1.05, -0.05, 0]];
    for (let k = fine ? 1 : 3; k <= 6; k += fine ? 1 : 3) rows.push([wide * (0.78 + 0.05 * k), (high * k) / 6, (0.9 * k) / 6]);
    if (fine) rows.push([wide * 0.98, high * 1.02, 1], [wide * 0.8, high * 1.0, 0.7], [wide * 0.66, high * 0.86, -0.4], [wide * 0.5, high * 0.6, -1]);
    else rows.push([wide * 0.8, high, 0.7], [wide * 0.5, high * 0.7, -1]);
    c.turned(rows, fine ? 12 : 6, { at: [Math.cos(w) * out, 0, Math.sin(w) * out], lean: [Math.cos(w) * out * 1.7, Math.sin(w) * out * 1.7], bump: (q, h) => 1 + 0.09 * Math.sin(q * 3 + a + h * 7) + 0.07 * Math.sin(q * 5 + b - h * 17) });
  }
  return c;
}
/** A cushion of sponge, all lumps. */
function cushion(fine) {
  const c = new Clay();
  const rows = [];
  const n = fine ? 9 : 4;
  for (let i = 0; i <= n; i++) {
    const a = (1.72 * (n - i)) / n;
    rows.push([Math.sin(a) + 0.002, Math.cos(a) * 0.62, 1 - i / n]);
  }
  for (const row of rows) row[2] = Math.max(0, row[1] / 0.62);
  c.turned(rows, fine ? 20 : 9, { bump: (w, h, i) => 1 + 0.15 * Math.sin(w * 2 + 1.3 + h * 3) + (fine ? 0.13 * Math.sin(w * 5 - h * 8) + 0.08 * Math.sin(w * 9 + i * 1.9) : 0) });
  for (let k = 0; k < c.tip.length; k++) c.position[k * 3 + 1] += 0.09 * Math.sin(c.position[k * 3] * 7 + 1) * Math.sin(c.position[k * 3 + 2] * 6 + 2) * c.tip[k];
  return c;
}
/** An anemone: a smooth stalk and a crown of fine arms. */
function anemone(fine) {
  const c = new Clay();
  const r = dice(99);
  const stalk = [[0.25, -0.03, 0], [0.2, 0.02, 0.05], [0.16, 0.1, 0.15], [0.15, 0.2, 0.3], [0.142, 0.3, 0.42], [0.152, 0.4, 0.55], [0.19, 0.48, 0.7], [0.22, 0.52, 0.8], [0.15, 0.53, 0.6], [0.001, 0.5, 0.4]];
  c.turned(fine ? stalk : [0, 2, 5, 7, 9].map((i) => stalk[i]), fine ? 18 : 7, { bump: (w, h, i) => 1 + 0.045 * Math.sin(w * 9 + h * 4) + 0.05 * Math.sin(w * 2 + h * 11) + (i % 2) * 0.03 });
  const arms = fine ? 150 : 34;
  for (let i = 0; i < arms; i++) {
    const w = i * 2.39996;
    const q = Math.sqrt((i + 4) / (arms + 4));
    const [x, z] = [Math.cos(w) * q * 0.215, Math.sin(w) * q * 0.215];
    const long = (0.09 + 0.1 * r()) * (0.7 + 0.5 * q);
    const flat = 0.15 + q * 1.25 + (r() - 0.5) * 0.5;
    const [dx, dy, dz] = [Math.cos(w) * Math.sin(flat), Math.cos(flat), Math.sin(w) * Math.sin(flat)];
    const y = 0.53 - 0.03 * q;
    const end = [x + dx * long * 1.05, y + dy * long * 0.75 - 0.05 * q, z + dz * long * 1.05];
    if (fine) c.stem([[x, y, z], [x + dx * long * 0.55, y + dy * long * 0.55, z + dz * long * 0.55], end], [0.011, 0.0035], [1.1, 2], 3);
    else c.stem([[x, y, z], end], [0.026, 0.012], [1.1, 2], 3);
  }
  return c;
}
/** Mussels stand close together, all with the sharp end down. */
function mussels(fine) {
  const c = new Clay();
  const r = dice(4321);
  const [m, v, e] = [new THREE.Matrix4(), new THREE.Vector3(), new THREE.Euler()];
  const [shells, rows, sides] = fine ? [26, 5, 8] : [15, 3, 5];
  for (let i = 0; i < shells; i++) {
    const q = Math.sqrt((i + 0.5) / shells) * 0.3;
    const w = i * 2.4;
    e.set((r() - 0.5) * 1.1 + Math.sin(w) * q * 2, r() * 6.28, (r() - 0.5) * 1.1 - Math.cos(w) * q * 2);
    const size = (0.75 + r() * 0.5) * (fine ? 1 : 1.3);
    m.makeRotationFromEuler(e).scale(v.setScalar(size)).setPosition(Math.cos(w) * q, 0.0 + r() * 0.02, Math.sin(w) * q);
    let last = -1;
    for (let k = 0; k <= rows; k++) {
      const t = k / rows;
      const wide = Math.sin(Math.min(1, t * 0.93 + 0.05) * 3.1) ** 0.75;
      const first = c.tip.length;
      for (let s = 0; s < sides; s++) {
        const a = (s / sides) * 6.2832;
        v.set(Math.cos(a) * 0.034 * wide + 0.012 * Math.sin(t * 3), t * 0.13 - 0.015, Math.sin(a) * 0.02 * wide * (1 - 0.25 * Math.abs(Math.cos(a)))).applyMatrix4(m);
        c.corner(v.x, v.y, v.z, t);
      }
      if (last >= 0) c.join(last, first, sides);
      last = first;
    }
  }
  return c;
}
/** Stone coral: short thick branches with round ends. */
function branches(fine) {
  const c = new Clay();
  const r = dice(2024);
  const grow = (x, y, z, dx, dy, dz, thick, long, left) => {
    const l = Math.hypot(dx, dy, dz) || 1;
    [dx, dy, dz] = [dx / l, dy / l, dz / l];
    const bend = () => (r() - 0.5) * long * 0.28;
    const at = (k, off = 0) => [x + dx * long * k + off * bend(), y + dy * long * k + off * bend(), z + dz * long * k + off * bend()];
    const end = at(1);
    const round = [0.55, 0.9].map((k) => [end[0] + dx * thick * k, end[1] + dy * thick * k, end[2] + dz * thick * k]);
    const points = [at(-0.12), at(0.35, 1), at(0.7, 1), end, ...round];
    const tip = (p) => Math.max(0, Math.min(1, p[1] * 1.15));
    if (!fine) c.stem([points[0], end, round[1]], [thick * 1.12, thick, thick * 0.3], [tip(points[0]), tip(end), Math.min(1, tip(end) + (left ? 0 : 0.4))], 4);
    else c.stem(points, [thick * 1.12, thick * 0.92, thick * 0.96, thick * 1.02, thick * 0.74, thick * 0.12], points.map((p, i) => Math.min(1, tip(p) + (left ? 0 : 0.1 * i))), 7);
    if (!left) return;
    const n = r() < 0.55 ? 3 : 2;
    const turn = r() * 6.28;
    for (let i = 0; i < n; i++) {
      const w = turn + (i / n) * 6.28 + r() * 0.7;
      const out = 0.62 + r() * 0.42;
      grow(...end, dx * 0.62 + Math.cos(w) * out, dy * 0.7 + 0.34 + r() * 0.2, dz * 0.62 + Math.sin(w) * out, thick * 0.8, long * 0.84, left - 1);
    }
  };
  for (let i = 0; i < 4; i++) grow((r() - 0.5) * 0.2, -0.04, (r() - 0.5) * 0.2, Math.cos(i * 1.7) * 0.75, 0.9, Math.sin(i * 1.7) * 0.75, 0.056, 0.27, 2);
  return c;
}
/** A tuft of thin weed. */
function turf(fine) {
  const c = new Clay();
  c.normal = [];
  const r = dice(31);
  // Several little tufts, each from one root.
  const [hairs, bends, tufts] = fine ? [98, 3, 7] : [36, 2, 6];
  const roots = Array.from({ length: tufts }, (_, i) => [Math.cos(i * 2.4) * Math.sqrt(i / tufts) * 0.2, Math.sin(i * 2.4) * Math.sqrt(i / tufts) * 0.2, 0.55 + r() * 0.6]);
  for (let i = 0; i < hairs; i++) {
    const [rx, rz, big] = roots[i % tufts];
    const w = i * 2.4;
    const q = 0.004 + r() * 0.012;
    const [turn, high, out] = [r() * 6.28, (0.07 + r() * 0.1) * big, (0.01 + r() * 0.075) * big];
    const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
    let last = -1;
    for (let k = 0; k <= bends; k++) {
      const t = k / bends;
      const wide = (0.0034 * (1 - t * t) + 0.0005) * (fine ? 1 : 1.8);
      const [x, y, z] = [rx + Math.cos(w) * (q + out * t * t) + 0.006 * t * Math.sin(t * 5 + i), high * (t - 0.3 * t * t * t) - 0.008, rz + Math.sin(w) * (q + out * t * t) + 0.006 * t * Math.cos(t * 4 + i * 2)];
      const first = c.corner(x - sn * wide, y, z + cs * wide, t);
      c.corner(x + sn * wide, y, z - cs * wide, t);
      c.normal.push(cs * 0.6, 0.8, sn * 0.6, cs * 0.6, 0.8, sn * 0.6);
      if (last >= 0) c.index.push(last, last + 1, first, first, last + 1, first + 1);
      last = first;
    }
  }
  return c;
}
/** Barnacles: little volcanoes. */
function barnacles(fine) {
  const c = new Clay();
  const r = dice(808);
  const many = fine ? 30 : 18;
  for (let i = 0; i < many; i++) {
    const q = Math.sqrt((i + 0.5) / many) * 0.2 * (0.8 + r() * 0.4);
    const w = i * 2.4;
    const size = 0.013 + r() * r() * 0.03;
    const rows = [[size, -0.004, 0], [size * 0.8, size * 0.6, 0.6], [size * 0.5, size * 1.1, 1], [size * 0.36, size * 0.98, -0.3], [size * 0.2, size * 0.45, -1]];
    c.turned(fine ? rows : [rows[0], rows[2], rows[4]], fine ? 8 : 5, { at: [Math.cos(w) * q, 0, Math.sin(w) * q], bump: (a) => 1 + 0.12 * Math.sin(a * 4 + i) });
  }
  return c;
}
/** A starfish, its arms not quite straight. */
function starfish(fine) {
  const c = new Clay();
  const arm = (w) => 0.22 + 0.78 * Math.max(0, Math.cos(w * 2.5 - Math.round((w * 2.5) / Math.PI) * Math.PI)) ** 6;
  let last = -1;
  const [rows, sides] = fine ? [5, 40] : [2, 20];
  for (let k = 0; k <= rows; k++) {
    const t = Math.max(0.01, k / rows);
    const first = c.tip.length;
    for (let s = 0; s < sides; s++) {
      const w = (s / sides) * 6.2832;
      const q = arm(w) * t;
      const bent = w + q * q * 0.3 * Math.sin(Math.round((w / 6.2832) * 5) * 2.3);
      c.corner(Math.cos(bent) * q, 0.17 * (1 - t * t) * (1 - 0.55 * q) + 0.012, Math.sin(bent) * q, 1 - t);
    }
    if (last >= 0) c.join(last, first, sides);
    last = first;
  }
  return c;
}
/** An urchin: a ball full of needles. */
function urchin(fine) {
  const c = new Clay();
  const rows = [];
  const [n, needles] = fine ? [6, 110] : [3, 44];
  for (let i = 0; i <= n; i++) rows.push([Math.sin((i / n) * 3.1) * 0.42 + 0.002, 0.34 - Math.cos((i / n) * 3.1) * 0.32, 0]);
  c.turned(rows, fine ? 10 : 6);
  for (let i = 0; i < needles; i++) {
    const y = 1 - (i / needles) * 1.35;
    const [q, w] = [Math.sqrt(1 - y * y), i * 2.39996];
    const d = [Math.cos(w) * q, y, Math.sin(w) * q];
    const long = 0.85 + 0.25 * Math.sin(i * 7.7);
    c.stem([[d[0] * 0.36, 0.34 + d[1] * 0.28, d[2] * 0.36], [d[0] * long, 0.34 + d[1] * long, d[2] * long]], fine ? [0.016, 0.003] : [0.028, 0.008], [0.2, 1], 3);
  }
  return c;
}
const KINDS = { fan, tubes, cushion, anemone, mussels, branches, turf, barnacles, starfish, urchin };
const NAMES = Object.keys(KINDS);
/** The small ones throw no shadow that anybody could see. */
const SMALL = new Set(["turf", "barnacles", "starfish", "mussels"]);
const LITTLE = NAMES.map((name) => SMALL.has(name) || name === "urchin");
/** What sits on moving things: on their sides, and on whatever looks up. */
const RIDERS = [[0.62, "barnacles", 0.2, "mussels", 0.12, "turf", 0.06, "cushion"], [0.34, "turf", 0.28, "barnacles", 0.26, "anemone", 0.12, "cushion"]];
let sculptures = null;

const vertex = /* glsl */ `
attribute float aTip; attribute vec4 iSpot, iUp, iSide;
varying vec3 vPos, vNor, vLocal, vFace; varying float vTip; flat varying vec3 vRoot, vTop, vX, vY; flat varying vec3 vWhat;
vec3 pick(float k,vec3 a,vec3 b,vec3 c,vec3 d,vec3 e){ return k<.2?a:k<.4?b:k<.6?c:k<.8?d:e; }
void main(){
  // Whatever rides on an animal has twenty more.
  float rides=step(19.5,iSide.w); int kind=int(iSide.w-20.*rides+.5); float s=iSpot.w, k=fract(floor(s*64.)*.61803), v=fract(s*64.), size=iUp.w*(kind==4||kind>5?smoothstep(${SOON}.,${SOON - 5}.,distance(iSpot.xyz,uCam)/uReach):smoothstep(${REACH}.,${REACH - 6}.,distance(iSpot.xyz,uCam)/uReach));
  vec3 Y=iUp.xyz, X=normalize(iSide.xyz-Y*dot(iSide.xyz,Y)), Z=cross(X,Y), p=position*vec3(.85+.3*fract(v*31.),.82+.4*fract(v*57.),.85+.3*fract(v*93.)), n=normal;
  // Soft ones lean with the slow water, each in its own time.
  float soft=kind==0?.05:kind==3?.07:kind==6?.10:0., t=uTime*.7+iSpot.x*.6+iSpot.z*.5+v*4., h=clamp(aTip,0.,1.); vec3 w=(X*p.x+Y*p.y+Z*p.z)*size;
  w+=vec3(sin(t)+.5*sin(t*2.3+p.x*4.),.2*sin(t*1.7+p.x*9.),cos(t*.8+p.z*3.))*soft*h*h*size;
  vPos=iSpot.xyz+w; vNor=X*n.x+Y*n.y+Z*n.z; vFace=n; vX=X; vY=Y; vLocal=p*size+vec3(floor(v*19.)*.31); vTip=aTip; vWhat=vec3(float(kind),v,rides);
  // Dull at the root, clear at the tip.
  vec3 c, d;
  if(kind==0) c=pick(k,vec3(.24,.030,.035),vec3(.42,.13,.030),vec3(.40,.25,.055),vec3(.40,.29,.25),vec3(.17,.055,.16));
  else if(kind==1) c=pick(k,vec3(.36,.22,.055),vec3(.21,.155,.20),vec3(.42,.15,.035),vec3(.17,.11,.06),vec3(.34,.30,.21));
  else if(kind==2) c=pick(k,vec3(.34,.125,.035),vec3(.22,.045,.030),vec3(.30,.245,.080),vec3(.33,.30,.235),vec3(.155,.095,.135));
  else if(kind==3) c=pick(k,vec3(.47,.42,.34),vec3(.36,.165,.065),vec3(.20,.13,.075),vec3(.42,.36,.27),vec3(.32,.17,.14));
  else if(kind==4) c=vec3(.016,.017,.024);
  else if(kind==5) c=pick(k,vec3(.36,.32,.25),vec3(.36,.15,.055),vec3(.33,.20,.155),vec3(.30,.215,.095),vec3(.235,.185,.215));
  else if(kind==6) c=pick(k,vec3(.095,.085,.030),vec3(.14,.055,.030),vec3(.070,.095,.027),vec3(.12,.10,.05),vec3(.10,.05,.035));
  else if(kind==7) c=pick(k,vec3(.33,.31,.26),vec3(.36,.33,.29),vec3(.27,.25,.21),vec3(.33,.28,.24),vec3(.30,.29,.25));
  else if(kind==8) c=pick(k,vec3(.44,.13,.030),vec3(.21,.075,.10),vec3(.33,.05,.03),vec3(.40,.27,.12),vec3(.36,.10,.04));
  else c=pick(k,vec3(.020,.012,.020),vec3(.018,.014,.018),vec3(.075,.085,.040),vec3(.022,.012,.022),vec3(.085,.030,.050));
  d=mix(c,vec3(dot(c,vec3(.33))),.25)*1.55+.02; if(kind==4||kind==9) d=c*1.6; vRoot=c*.62*(.8+.4*fract(v*7.)); vTop=d*(.85+.3*fract(v*11.));
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;
const fragment = /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor, vLocal, vFace; varying float vTip; flat varying vec3 vRoot, vTop, vWhat, vX, vY;
${grownGlsl}
void main(){
  if(indoors(vPos)) discard; if((vWhat.z>.5?clearOf(vPos,.5,1.7):clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4))<hash2(floor(gl_FragCoord.xy))) discard;
  int kind=int(vWhat.x+.5); vec3 N=normalize(vNor); if(dot(N,uCam-vPos)<0.) N=-N; vec3 F=abs(vFace), Z=cross(vX,vY), T=F.y>.6?vX:F.x>F.z?Z:vX, U=F.y>.6?Z:vY; T=normalize(T-N*dot(T,N)+1e-4); U=normalize(U-N*dot(U,N)+1e-4);
  vec2 q=vec2(dot(vPos,T),dot(vPos,U)), dx=vec2(dot(dFdx(vPos),T),dot(dFdx(vPos),U)), dy=vec2(dot(dFdy(vPos),T),dot(dFdy(vPos),U)); float zoom=kind==2||kind==1||kind==5?2.2:kind==6?.8:3.;
  vec2 lo=F.y>.6?vLocal.xz:F.x>F.z?vLocal.zy:vLocal.xy; Stuff m=photo(kind==3||kind==6?PLASTER:CRUST,lo*zoom,dx*zoom,dy*zoom); float grey=clamp(dot(m.c,vec3(3.4))/3.,.35,2.2), tip=clamp(vTip,0.,1.), rough=.85, through=.12, relief=.9;
  vec4 a=noise4(lo*17.+vWhat.y*31.), b=noise4(lo*71.+vWhat.y*11.); vec3 c=mix(vRoot,vTop,tip*tip)*mix(1.,grey,.55); float hollow=mix(.42,1.,smoothstep(0.,.45,tip));
  if(kind==0){ c=mix(c,vTop*1.5,smoothstep(.55,.70,b.r)*.55); through=.35; relief=.3; }
  else if(kind==1||kind==2){ float pore=smoothstep(.62,.72,b.g*.6+a.b*.4); c*=1.-.65*pore; c*=.8+.45*a.r; hollow*=1.-.3*pore; through=.2; }
  else if(kind==3){ relief=.7; rough=.5; through=.3; if(vTip>1.){ c=vTop*mix(.55,1.2,vTip-1.); through=.6; relief=0.; hollow=mix(.45,1.,vTip-1.); } else { c=mix(vRoot,vTop,tip)*vec3(.62,.50,.42)*(.55+.9*a.g)*mix(1.,grey,.5); } }
  else if(kind==4){ float ring=.5+.5*sin(tip*46.+a.r*5.); c=vRoot*(1.2+.8*ring)+vec3(.045,.030,.016)*smoothstep(.45,.0,tip); float worn=smoothstep(.55,.72,a.g*.6+b.r*.4); c=mix(c,vec3(.20,.19,.18)*grey,worn*.7); rough=mix(.26,.85,worn); relief=.25*worn; hollow=mix(.3,1.,smoothstep(.1,.7,tip)); }
  else if(kind==5){ c*=.75+.5*b.g; c=mix(c,vTop*1.3,smoothstep(.75,1.,tip)*.6); relief=1.3; through=.2; }
  else if(kind==6){ relief=0.; through=.6; rough=.6; c*=.6+.9*a.r; }
  else if(kind==7){ c=vTop*grey*(.55+.35*a.r); hollow=1.; }
  else if(kind==8){ c=mix(c,vTop*1.9,smoothstep(.60,.68,b.r)*.7); hollow=1.; rough=.65; }
  else if(kind==9){ relief=.2; rough=.35; hollow=mix(.35,1.,tip); }
  // Down in a tube or a shell it is dark.
  if(vTip<0.){ c*=mix(.5,.06,clamp(-vTip,0.,1.)); hollow=.4; }
  vec3 n=normalize(N+(T*m.n.x+U*m.n.y)*relief); if(kind!=3&&kind!=6&&kind!=9){ m.c=c; m.rough=rough; silted(m,n,N,kind==2||kind==5||kind==1?-.42:-.15); c=m.c; rough=m.rough; }
  gl_FragColor=vec4(submerge(lit(c,n,N,vPos,rough,0.,hollow*mix(1.,m.hollow,.6),through),vPos),1.);
}`;

/** The hills of the sand near the player, the same as in the shader of the ground. */
function hills(x, z) {
  const { data, width } = shared.uNoise.value.image;
  const look = (u, v, layer) => {
    const [a, b] = [fract(u) * width - 0.5, fract(v) * width - 0.5];
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const at = (p, q) => data[((((q + width) % width) * width + ((p + width) % width)) << 2) + layer] / 255;
    return mix(mix(at(i, j), at(i + 1, j), a - i), mix(at(i, j + 1), at(i + 1, j + 1), a - i), b - j) - 0.5;
  };
  return look(x * 0.0052, z * 0.0052, 0) * 0.34 + look(x * 0.0147 + 0.3, z * 0.0147 + 0.3, 1) * 0.17 + look(x * 0.0361 + 0.7, z * 0.0361 + 0.7, 1) * 0.09;
}
/** Where the ground is, sand or stones. */
export const floorAt = (view) => (x, z) => Math.max(0.02, view.groundAt(x, z) + hills(x, z));

/** How large each kind gets, in metres. */
const SIZES = { fan: [0.7, 1.7], tubes: [0.4, 1.0], cushion: [0.13, 0.46], anemone: [0.32, 0.85], mussels: [0.8, 1.6], branches: [0.45, 1.1], turf: [0.9, 2.1], barnacles: [0.7, 1.6], starfish: [0.09, 0.2], urchin: [0.1, 0.19] };
const sizeOf = (name, k) => mix(...SIZES[name], k);
/** Half their width, as a share of their size. */
const WIDE = { fan: 0.5, tubes: 0.4, cushion: 1, anemone: 0.4, mussels: 0.25, branches: 0.5, turf: 0.3, barnacles: 0.25, starfish: 1, urchin: 1.6 };
/** The old ones: three hundred years are a long time to grow. */
const GIANTS = [0.44, "fan", 0.3, "branches", 0.26, "tubes"];
/** Takes one name from a list like [share, name, share, name, ...]. */
function draw(list, k) {
  let i = 0;
  for (; i < list.length - 2; i += 2) if ((k -= list[i]) < 0) break;
  return list[i + 1];
}
const WALLS = [0.2, "anemone", 0.22, "cushion", 0.18, "branches", 0.14, "fan", 0.1, "tubes", 0.16, "mussels"];
const BETWEEN = [0.36, "barnacles", 0.32, "turf", 0.16, "cushion", 0.1, "anemone", 0.06, "starfish"];
const LEDGES = [0.42, "turf", 0.2, "anemone", 0.14, "cushion", 0.1, "branches", 0.08, "fan", 0.06, "mussels"];
const SILLS = [0.46, "turf", 0.2, "anemone", 0.16, "cushion", 0.12, "mussels", 0.06, "tubes"];
const FEET = [0.22, "mussels", 0.24, "turf", 0.16, "cushion", 0.1, "anemone", 0.1, "urchin", 0.07, "starfish", 0.06, "tubes", 0.05, "branches"];
const OPEN = [0.22, "cushion", 0.15, "tubes", 0.17, "turf", 0.14, "anemone", 0.12, "mussels", 0.1, "branches", 0.06, "urchin", 0.04, "starfish"];
const CARS = [0.3, "barnacles", 0.25, "turf", 0.17, "anemone", 0.13, "cushion", 0.08, "mussels", 0.07, "fan"];

/** The materials of everything that grows, in all towns. */
export function reefMaterials() {
  const material = (fragmentShader) => new THREE.ShaderMaterial({ uniforms: uniformsWith(), defines: { REAL: 1 }, vertexShader: vertex.replace("void main(){", "uniform float uTime, uReach; uniform vec3 uCam;\nvoid main(){"), fragmentShader, side: THREE.DoubleSide });
  return { picture: material(fragment), shadow: material("void main(){ gl_FragColor=vec4(1.); }") };
}

export class Reef {
  constructor({ walls, loose, floor }, materials) {
    this.floor = floor;
    Object.assign(this, materials);
    this.group = new THREE.Group();
    this.casters = [];
    sculptures ??= NAMES.map((name) => [KINDS[name](true).geometry(), KINDS[name](false).geometry()]);
    /** For every kind: the fine one for close by, and the light one. */
    const kit = (from, kind, caster) => {
      const g = new THREE.InstancedBufferGeometry();
      for (const [key, attribute] of Object.entries(from.attributes)) g.setAttribute(key, attribute);
      g.setIndex(from.index);
      const mesh = Object.assign(new THREE.Mesh(g, this.picture), { frustumCulled: false, visible: false });
      if (caster && !SMALL.has(NAMES[kind])) {
        mesh.userData.shadow = this.shadow;
        mesh.layers.enable(1);
        this.casters.push(mesh);
      }
      this.group.add(mesh);
      return { mesh, count: 0, room: 0, data: null };
    };
    this.kits = sculptures.map((pair, kind) => pair.map((from) => kit(from, kind, true)));
    this.riding = sculptures.map(([from], kind) => kit(from, kind, false));
    this.plans = new WeakMap();
    this.at = new THREE.Vector3(1e9, 0, 0);
    this.gardens = this.layOut(walls, loose);
  }
  /** Every place where something grows. What exactly is worked out when the player first comes near. */
  layOut(walls, { coral, cars, buses, rubble }) {
    const gardens = [];
    const add = (x, z, reach, plant) => gardens.push({ x, z, reach, plant, plants: null });
    for (const wall of walls) if (!wall.gable && wall.L > 0.8) add(wall.x + (wall.tx * wall.L) / 2, wall.z + (wall.tz * wall.L) / 2, wall.L / 2 + 2, () => this.overgrow(wall));
    const each = (list, reach, plant) => {
      // How it lies there is read when something grows on it: the Night Bus bites cars and shoves them about.
      for (let i = 0; i < list.length; i += 8) add(list[i], list[i + 2], reach, () => plant(...list.slice(i, i + 8)));
    };
    each(coral, 2, (x, y, z, turn, wide, tall, deep, s) => this.overgrowRock(x, z, s));
    each(cars, 3, (x, y, z, turn, wide, tall, deep, s) => this.overgrowCar(x, y, z, turn, tall, s));
    each(buses, 6, (x, y, z, turn, wide, tall, deep, s) => this.overgrowBus(x, y, z, turn, s));
    each(rubble, 1, (x, y, z, turn, wide, tall, deep, s) => {
      if (s < 0.35) this.onTop(s < 0.1 ? "anemone" : s < 0.18 ? "cushion" : s < 0.27 ? "turf" : "urchin", x, this.floor(x, z) + 0.12, z, s, fract(s * 71));
    });
    return gardens;
  }
  /** Sets one down: where, which way up, which way its side looks, how large. The first digits of the seed are its colour. */
  put(name, x, y, z, seed, ux, uy, uz, size, sx, sy, sz) {
    const l = Math.hypot(ux, uy, uz) || 1;
    this.bed.push(x, y, z, seed, ux / l, uy / l, uz / l, size, sx, sy, sz, NAMES.indexOf(name));
  }
  /** One on a wall. The place is given along the wall and up, the size from 0 to 1. */
  onWall(wall, name, a, y, seed, k, out = 0.012, scale = 1) {
    const { x, z, tx, tz, nx, nz, up } = wall;
    const side = (fract(seed * 777) - 0.5) * 0.9;
    const place = [x + tx * a + nx * out, y + up, z + tz * a + nz * out, seed];
    const size = sizeOf(name, k) * scale;
    // Nothing grows over a number or a name. A sea fan stands up from its root.
    const [r, rise] = [size * WIDE[name], name === "fan" ? size * 0.5 : 0];
    if (signIn(wall, a - r, a + r, y + rise - r, y + rise + r)) return;
    if (name === "fan") return this.put(name, ...place, nx + tx * side * 0.6, 0.75, nz + tz * side * 0.6, size, nx * 0.6, -1, nz * 0.6);
    const lift = { tubes: 1.5, anemone: 0.5, turf: -0.1, cushion: 0.1, branches: 0.9 }[name] ?? 0;
    this.put(name, ...place, nx + tx * side * 0.4, lift, nz + tz * side * 0.4, size, tx, 0, tz);
  }
  /** One on something flat. */
  onTop(name, x, y, z, seed, k, scale = 1, along = null) {
    const [a, b] = [fract(seed * 777) - 0.5, fract(seed * 333) - 0.5];
    const w = along === null ? fract(seed * 99) * 6.28 : along + b * 0.9;
    this.put(name, x, y, z, seed, a * 0.5, 1, b * 0.5, sizeOf(name, k) * scale, Math.cos(w), 0, Math.sin(w));
  }
  overgrow(wall) {
    const { L, high, cut, part, decay, top, up, holy, tall, x, z, tx, tz, nx, nz } = wall;
    const h = Math.min(high, cut - 0.6, 14);
    const along = (a, out) => [x + tx * a + nx * out, z + tz * a + nz * out];
    const hue = (k) => Math.floor(k * 64) / 64;
    // Some walls are gardens, others nearly bare.
    const rich = 0.35 + 0.9 * chance(part, 301) ** 2 + decay * 0.35;
    /** A family: some large ones of one kind, and small things between them. */
    const family = (id, ca, cy, wide, tall1, much) => {
      const [tone, main] = [hue(chance(part, id, 305)), draw(WALLS, chance(part, id, 306))];
      const many = Math.round(({ fan: 2, branches: 3, tubes: 3, mussels: 4 }[main] ?? 7) * much);
      for (let k = 0; k < many + 9 * much; k++) {
        const [r1, r2, r3] = [chance(part, id, k, 307), chance(part, id, k, 308), chance(part, id, k, 309)];
        const w = r2 * 6.28;
        const far = (k < many ? 0.5 : 1) * Math.sqrt(r1);
        const [a, y] = [ca + Math.cos(w) * far * wide, cy + Math.sin(w) * far * tall1];
        if (a < 0.04 || a > L - 0.04 || y < 0.05 || y > h || this.open(wall, a, y)) continue;
        const name = k < many ? main : draw(BETWEEN, r3);
        this.onWall(wall, name, a, y, (k < many ? tone : fract(tone + 0.37)) + r3 / 64.5, r1 * 0.5 + r2 * 0.5);
      }
    };
    // Here and there an old one, as large as a person.
    for (let k = 0, n = Math.round((L * h * rich) / 34 + chance(part, 361) * 0.8); k < Math.min(n, 7); k++) {
      const [r1, r2, r3] = [chance(part, k, 362), chance(part, k, 363), chance(part, k, 364)];
      const [a, y] = [0.3 + r1 * (L - 0.6), 0.4 + r2 * Math.max(0.2, h - 1)];
      if (this.open(wall, a, y)) continue;
      const name = draw(GIANTS, r3);
      this.onWall(wall, name, a, y, hue(chance(part, k, 365)) + r1 / 64.5, 0.9 + r2 * 0.3, 0.02, 1.5);
      for (let i = 0; i < 6; i++) {
        const [b, v] = [a + (chance(part, k, i, 366) - 0.5) * 1.1, y + (chance(part, k, i, 367) - 0.5) * 0.9];
        if (b > 0.05 && b < L - 0.05 && v > 0.05 && v < h && !this.open(wall, b, v)) this.onWall(wall, draw(BETWEEN, chance(part, k, i, 368)), b, v, chance(part, k, i, 369), 0.8);
      }
    }
    const families = Math.min(20, Math.round(L * h * 0.065 * rich + chance(part, 302)));
    for (let f = 0; f < families; f++) family(f, chance(part, f, 303) * L, 0.3 + chance(part, f, 304) * Math.max(0.2, h - 0.6), 1.3, 0.85, 1);
    // The corners of a house reach furthest into the current: most of it settles there.
    for (const end of [0, 1]) for (let k = 0, n = Math.round(h / 1.1); k < n; k++) {
      if (chance(part, end, k, 315) > 0.22 + rich * 0.34) continue;
      family(100 + end * 40 + k, end ? L - 0.2 : 0.2, (k + chance(part, end, k, 316)) * 1.1, 0.4, 0.6, 0.55);
    }
    // And on the ledge at the top.
    if (!holy && tall < 0.5 && cut > 9000) {
      const y = (top > high + 0.3 ? top - 0.05 : high - 0.02 + up);
      for (let k = 0, n = Math.round(L / 0.36); k < n; k++) {
        const [r1, r2, r3, r4] = [chance(part, k, 311), chance(part, k, 312), chance(part, k, 313), chance(part, k >> 3, 314)];
        // In groups, with bare stretches between them.
        if (r1 > (r4 < 0.35 + rich * 0.4 ? 0.85 : 0.2)) continue;
        const [px, pz] = along((k + r3) * (L / n), 0.02 + r2 * 0.14);
        const big = r1 < 0.06 ? 1.6 : 1;
        this.onTop(big > 1 ? draw(GIANTS, fract(r4 * 5 + r2 * 0.4)) : draw(LEDGES, fract(r2 * 0.6 + r4 * 7)), px, y, pz, hue(fract(r4 * 9)) + r2 / 64.5, big > 1 ? 0.6 + r2 * 0.4 : r1 * 1.1, big, Math.atan2(tz, tx));
      }
    }
    // The foot of the wall, half in the sand.
    for (let k = 0, n = Math.round(L / 0.8); k < n; k++) {
      const [r1, r2, r3] = [chance(part, k, 321), chance(part, k, 322), chance(part, k, 323)];
      if (r1 > 0.3 + rich * 0.35) continue;
      const [px, pz] = along((k + r3) * (L / n), 0.08 + r2 * r2 * 0.9);
      this.onTop(draw(FEET, fract(r2 * 5)), px, this.floor(px, pz) - 0.01, pz, hue(r3) + r1 / 64.5, r3);
    }
    this.overgrowWindows(wall, hue);
  }
  /** Is there a window or a door at this place of a wall? */
  open(wall, a, y) {
    const { count, L, fh, high } = wall;
    if (count < 1) return false;
    const [col, storey] = [Math.floor((a / L) * count), Math.floor(y / fh)];
    if ((storey + 1) * fh >= high + 0.35) return false;
    const { w, h, sill } = openingOf(wall, col, storey);
    return Math.abs(a - ((col + 0.5) * L) / count) < w / 2 + 0.17 && y - storey * fh > sill - 0.12 && y - storey * fh < sill + h + 0.2;
  }
  /** On the sills of the windows, and above them. */
  overgrowWindows(wall, hue) {
    const { count, L, fh, high, cut, part, decay, x, z, tx, tz, nx, nz, up, tall, holy } = wall;
    if (count < 1 || holy || tall > 0.5) return;
    for (let storey = 0; (storey + 1) * fh < high + 0.35 && storey * fh < cut - 2; storey++)
      for (let col = 0; col < count; col++) {
        const { w, h, sill, door } = openingOf(wall, col, storey);
        const [mid, tone] = [((col + 0.5) * L) / count, hue(chance(part, col, storey, 332))];
        for (const above of [0, 1]) {
          if ((door && !above) || chance(part, col, storey, 331 + above * 4) > 0.45 + decay * 0.3) continue;
          for (let k = 0; k < 6; k++) {
            const [r1, r2] = [chance(part, col, storey, k, 333 + above * 4), chance(part, col, storey, k, 334 + above * 4)];
            if (r1 > 0.6) continue;
            const a = mid + (r1 / 0.6 - 0.5) * (w + above * 0.2);
            const out = above ? 0.06 : 0.055;
            const y = storey * fh + (above ? sill + h + 0.17 : sill + 0.005);
            if (signIn(wall, a - 0.2, a + 0.2, y - 0.1, y + 0.45)) continue;
            this.onTop(draw(SILLS, r2), x + tx * a + nx * out, y + up, z + tz * a + nz * out, tone + r2 / 64.5, r1, above ? 0.75 : 0.62);
          }
        }
      }
  }
  /** Around the corals that stand in the open. */
  overgrowRock(x, z, s) {
    const tone = Math.floor(s * 64) / 64;
    for (let k = 0; k < 13; k++) {
      const [r1, r2, r3] = [chance(s, k, 341), chance(s, k, 342), chance(s, k, 343)];
      const name = k === 0 ? (s > 0.5 ? "tubes" : "fan") : k < 3 ? (r1 < 0.5 ? "branches" : "cushion") : draw(OPEN, r3);
      const far = k ? 0.25 + r1 * 0.9 : 0.1;
      const [px, pz] = [x + Math.cos(r2 * 6.28) * far, z + Math.sin(r2 * 6.28) * far];
      this.onTop(name, px, this.floor(px, pz) - 0.02, pz, (k < 3 ? tone : fract(tone + 0.4)) + r3 / 64.5, 0.3 + r1 * 0.7);
    }
  }
  overgrowCar(x, y, z, turn, tall, s) {
    const [a, b] = [(fract(s * 7) - 0.5) * 0.13, (fract(s * 13) - 0.5) * 0.1];
    const [c, q] = [Math.cos(turn), Math.sin(turn)];
    for (let k = 0; k < 22; k++) {
      const [r1, r2, r3] = [chance(s, k, 351), chance(s, k, 352), chance(s, k, 353)];
      const [front, across] = [mix(-1.95, 1.95, r1), (r2 - 0.5) * 1.35];
      // The outline of a car from the side: boot, rear window, roof, front window, bonnet.
      const high = front > 1.05 ? 0.94 - (front - 1.05) * 0.14 : front > 0.45 ? mix(1.41, 0.94, (front - 0.45) / 0.6) : front > -0.8 ? 1.47 : front > -1.46 ? mix(0.95, 1.41, (front + 1.46) / 0.66) : 0.94;
      const name = draw(CARS, r3);
      // Whatever stood up went with the roof when the Night Bus bit it.
      if (tall < 1 && !["barnacles", "turf"].includes(name)) continue;
      this.onTop(name, x + c * across + q * front, y + high * tall + across * a + front * b - 0.06 - fract(s * 3) * 0.16, z - q * across + c * front, Math.floor(fract(s * 9 + r1 * 0.2) * 64) / 64 + r3 / 64.5, r2, 0.8);
    }
  }
  /** The roof of a bus is a garden, too. */
  overgrowBus(x, y, z, turn, s) {
    const [a, b] = [(fract(s * 7) - 0.5) * 0.13, (fract(s * 13) - 0.5) * 0.1];
    const [c, q] = [Math.cos(turn), Math.sin(turn)];
    for (let k = 0; k < 44; k++) {
      const [r1, r2, r3] = [chance(s, k, 361), chance(s, k, 362), chance(s, k, 363)];
      const [front, across] = [mix(-5.2, 5.1, r1), (r2 - 0.5) * 2];
      this.onTop(draw(CARS, r3), x + c * across + q * front, y + 2.95 + across * a + front * b - 0.06 - fract(s * 3) * 0.16, z - q * across + c * front, Math.floor(fract(s * 9 + r1 * 0.5) * 64) / 64 + r3 / 64.5, r2, 1.15);
    }
  }
  /** A car was bitten, or it is whole again: what grows on it is worked out once more. */
  again(x, z) {
    for (const one of this.gardens) if (Math.hypot(one.x - x, one.z - z) < 0.1) one.plants = null;
    this.at.setX(1e9);
  }
  /** Finds the gardens around a place. */
  find(p) {
    this.at.copy(p);
    this.near = [];
    const reach = REACH * lights.uReach.value;
    for (const one of this.gardens) {
      if (Math.hypot(one.x - p.x, one.z - p.z) > reach + one.reach) continue;
      if (!one.plants) {
        this.bed = [];
        one.plant();
        one.plants = new Float32Array(this.bed);
      }
      this.near.push(one.plants);
    }
  }
  /** Brings what can be seen of the reef: what is close in fine sculptures, the rest in light ones. */
  update(p, sight) {
    const moved = Math.hypot(p.x - this.at.x, p.z - this.at.z) > 3;
    if (moved) this.find(p);
    else if (sight.version === this.version) return;
    this.version = sight.version;
    const { near } = this;
    const reach = lights.uReach.value;
    const far = (list, i) => (list[i] - p.x) ** 2 + (list[i + 1] - p.y) ** 2 + (list[i + 2] - p.z) ** 2;
    // Counts first, so that every kit gets room enough at once.
    const kits = this.kits.flat();
    for (const kit of kits) kit.count = 0;
    const kitOf = (list, i) => {
      const d = far(list, i);
      if (d > ((LITTLE[list[i + 11]] ? SOON : REACH) * reach) ** 2 || !sight.sees(list[i], list[i + 1], list[i + 2], list[i + 7])) return null;
      return this.kits[list[i + 11]][d < (CLOSE * reach) ** 2 ? 0 : 1];
    };
    for (const list of near) for (let i = 0; i < list.length; i += 12) {
      const kit = kitOf(list, i);
      if (kit) kit.count++;
    }
    this.makeRoom(kits);
    for (const list of near) for (let i = 0; i < list.length; i += 12) {
      const kit = kitOf(list, i);
      if (kit) kit.data.array.set(list.subarray(i, i + 12), kit.count++ * 12);
    }
    this.send(kits);
  }
  /** Gives every kit room for as many as were counted, and starts to count from the beginning. */
  makeRoom(kits) {
    for (const kit of kits) {
      const g = kit.mesh.geometry;
      if (kit.count > kit.room) {
        kit.room = Math.ceil(kit.count * 1.4) + 32;
        kit.data = new THREE.InstancedInterleavedBuffer(new Float32Array(kit.room * 12), 12).setUsage(THREE.DynamicDrawUsage);
        ["iSpot", "iUp", "iSide"].forEach((name, k) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(kit.data, 4, k * 4)));
        // three.js remembers how many the old list held, and would never draw more.
        delete g._maxInstanceCount;
      }
      g.instanceCount = kit.count;
      kit.mesh.visible = kit.count > 0;
      kit.count = 0;
    }
  }
  send(kits) {
    for (const kit of kits) if (kit.count) {
      kit.data.clearUpdateRanges();
      kit.data.addUpdateRange(0, kit.count * 12);
      kit.data.needsUpdate = true;
    }
  }
  /** Finds places on whatever is overgrown on an animal. A place belongs to one bone and goes where that goes. */
  plan({ attributes: { position: p, normal: n, aMat: m, aBone: b }, index }) {
    const faces = [];
    let all = 0;
    const [u, v, w] = [0, 0, 0].map(() => new THREE.Vector3());
    for (let i = 0; i < index.count; i += 3) {
      const [a, c, d] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
      // Thin wire and soft parts stay bare.
      if (m.getZ(a) < 0.18 || m.getX(a) > 0.9 || b.getZ(a) + b.getZ(c) + b.getZ(d) > 0 || b.getX(a) !== b.getX(c) || b.getX(a) !== b.getX(d)) continue;
      u.fromBufferAttribute(p, a);
      all += v.fromBufferAttribute(p, c).sub(u).cross(w.fromBufferAttribute(p, d).sub(u)).length() / 2;
      faces.push([all, a, c, d]);
    }
    const list = [];
    const corners = [0, 0, 0].map(() => new THREE.Vector3());
    const [spot, on, flat] = [0, 0, 0].map(() => new THREE.Vector3());
    /** Is there still something to hold on to at this place? */
    const holds = (x, y, z, normal) => faces.some(([, ...three]) => {
      three.forEach((i, e) => corners[e].fromBufferAttribute(p, i));
      flat.subVectors(corners[1], corners[0]).cross(on.subVectors(corners[2], corners[0])).normalize();
      if (Math.abs(flat.x * normal[0] + flat.y * normal[1] + flat.z * normal[2]) < 0.8 || Math.abs(on.set(x, y, z).sub(corners[0]).dot(flat)) > 0.04) return false;
      return THREE.Triangle.containsPoint(spot.set(x, y, z), ...corners);
    });
    for (let k = 0, many = Math.min(80, Math.round(all * 19)); k < many; k++) {
      const [r1, r2, r3, r4, r5] = [401, 402, 403, 404, 405].map((c) => chance(k, c));
      const face = faces.find(([sum]) => sum >= r1 * all);
      let [s, t] = [r2, r3];
      if (s + t > 1) [s, t] = [1 - s, 1 - t];
      const at = (from) => [0, 1, 2].map((e) => from.getComponent(face[1], e) * (1 - s - t) + from.getComponent(face[2], e) * s + from.getComponent(face[3], e) * t);
      const [place, normal] = [at(p), at(n)];
      // The face of the letterbox stays readable.
      if (normal[2] > 0.7 && r4 > 0.25) continue;
      const name = draw(RIDERS[normal[1] > 0.6 ? 1 : 0], r5);
      const size = sizeOf(name, r4) * (name === "cushion" ? 0.24 : name === "anemone" || name === "mussels" ? 0.4 : name === "barnacles" ? 0.42 : 0.52);
      // Barnacles and mussels sit side by side, so all of them need the wall behind them.
      if (name === "barnacles" || name === "mussels") {
        const wide = size * 0.16;
        const [nx, ny, nz] = normal;
        const [tx, tz] = Math.abs(ny) > 0.9 ? [1, 0] : [-nz / Math.hypot(nx, nz), nx / Math.hypot(nx, nz)];
        const up = [ny * tz, nz * tx - nx * tz, -ny * tx];
        if (![[1, 0], [-1, 0], [0, 1], [0, -1]].every(([e, f]) => holds(place[0] + (tx * e + up[0] * f) * wide, place[1] + up[1] * f * wide, place[2] + (tz * e + up[2] * f) * wide, normal))) continue;
      }
      list.push({ bone: b.getX(face[1]), place, normal, name, kind: NAMES.indexOf(name), size, seed: Math.floor(chance(k >> 3, 406) * 64) / 64 + r4 / 64.5 });
    }
    return list;
  }
  /** What sits on the animals goes along with them. */
  ride(animals, eye) {
    const { riding, plans } = this;
    const now = [];
    for (const { mesh, at } of animals) {
      if (!mesh.visible || at.distanceToSquared(eye) > 28 * 28) continue;
      if (!plans.has(mesh.geometry)) plans.set(mesh.geometry, this.plan(mesh.geometry));
      now.push(...plans.get(mesh.geometry));
    }
    if (!now.length && !this.rode) return;
    this.rode = now.length;
    for (const kit of riding) kit.count = 0;
    for (const { kind } of now) riding[kind].count++;
    this.makeRoom(riding);
    for (const { bone, place: [x, y, z], normal: [a, b, c], kind, size, seed } of now) {
      const kit = riding[kind];
      const { data } = rig;
      const row = (k, p, q, r) => data[bone * 16 + k * 4] * p + data[bone * 16 + k * 4 + 1] * q + data[bone * 16 + k * 4 + 2] * r;
      const up = [row(0, a, b, c), row(1, a, b, c), row(2, a, b, c)];
      const l = Math.hypot(...up) || 1;
      const side = Math.abs(b) > 0.8 ? [row(0, 1, 0, 0), row(1, 1, 0, 0), row(2, 1, 0, 0)] : [row(0, 0, 1, 0), row(1, 0, 1, 0), row(2, 0, 1, 0)];
      kit.data.array.set([row(0, x, y, z) + data[bone * 16 + 3], row(1, x, y, z) + data[bone * 16 + 7], row(2, x, y, z) + data[bone * 16 + 11], seed, up[0] / l, up[1] / l, up[2] / l, size * l, ...side, kind + 20], kit.count++ * 12);
    }
    this.send(riding);
  }
  dispose() {
    for (const { mesh } of [...this.kits.flat(), ...this.riding]) mesh.geometry.dispose();
  }
}
