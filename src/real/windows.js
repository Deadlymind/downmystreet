// Windows and doors one can look into: a hole in the wall with thick sides, a stone frame, wood that rots, glass that broke, and the room behind.
import * as THREE from "../../vendor/three.module.min.js";
import { shared, uniformsWith, waterGlsl } from "../render/water.js";
import { houseHelpers } from "../world/materials.js";
import { grownGlsl, wetGlsl } from "./grown.js";
import { lights } from "./light.js";
import { signIn } from "./plates.js";
import { twigs } from "./twigs.js";
import { chance, lot, openingsNear, shuttered } from "./walls.js";

/** How far from the player windows are built, and how thick a wall is. */
export const REACH = 46;
const THICK = 0.27;
const MOST = 700;
const fract = (v) => v - Math.floor(v);
const PART = { wall: 0, stone: 1, paint: 2, wood: 3, glass: 4, room: 5, iron: 6, lamp: 7, green: 8, bloom: 9 };

/** Corners that hang on the edges of an opening. So bars and stones stay as thick as they are, however big the window is. */
export class Kit {
  constructor() {
    this.at = [];
    this.off = [];
    this.normal = [];
    this.part = [];
    this.hinge = [];
    this.index = [];
  }
  /** Four corners in a row around the face, each [share of the width, metres, share of the height, metres, metres outwards]. */
  face(corners, normal, part, { id = 0, turn = 0, hinge = [0, 0, 0], along = 0 } = {}) {
    const first = this.off.length / 3;
    for (const [sx, x, sy, y, z] of corners) {
      this.at.push(sx, sy);
      this.off.push(x, y, z);
      this.normal.push(...normal);
      this.part.push(part, id, turn, along);
      this.hinge.push(...hinge);
    }
    for (let k = 2; k < corners.length; k++) this.index.push(first, first + k - 1, first + k);
  }
  /** A small picture that stands in the air: where its foot is, which way it grows and which way it looks, all in metres. */
  card(share, [x, y, z], way, normal, wide, long, part, id) {
    const across = [way[1] * normal[2] - way[2] * normal[1], way[2] * normal[0] - way[0] * normal[2], way[0] * normal[1] - way[1] * normal[0]];
    const size = Math.hypot(...across) || 1;
    const first = this.off.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      this.at.push(share, 0);
      this.off.push(...[x, y, z].map((o, i) => o + (across[i] / size) * (u - 0.5) * wide + way[i] * v * long));
      this.normal.push(...normal);
      this.part.push(part, id, 0, 0);
      this.hinge.push(u, v, id);
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** A block with softened front edges. x and y are [share, metres] for both ends, z goes from the back to the front. */
  block([ax, x0], [bx, x1], [ay, y0], [by, y1], z0, z1, part, more = {}) {
    const e = more.edge ?? 0.008;
    const p = (i, j, z, inset) => [i ? bx : ax, i ? x1 - inset : x0 + inset, j ? by : ay, j ? y1 - inset : y0 + inset, z];
    const f = z1 - e;
    this.face([p(0, 0, z1, e), p(1, 0, z1, e), p(1, 1, z1, e), p(0, 1, z1, e)], [0, 0, 1], part, more);
    if (e > 0) {
      const d = Math.SQRT1_2;
      this.face([p(0, 0, f, 0), p(0, 0, z1, e), p(0, 1, z1, e), p(0, 1, f, 0)], [-d, 0, d], part, more);
      this.face([p(1, 0, z1, e), p(1, 0, f, 0), p(1, 1, f, 0), p(1, 1, z1, e)], [d, 0, d], part, more);
      this.face([p(0, 0, f, 0), p(1, 0, f, 0), p(1, 0, z1, e), p(0, 0, z1, e)], [0, -d, d], part, more);
      this.face([p(0, 1, z1, e), p(1, 1, z1, e), p(1, 1, f, 0), p(0, 1, f, 0)], [0, d, d], part, more);
    }
    this.face([p(0, 0, z0, 0), p(0, 0, f, 0), p(0, 1, f, 0), p(0, 1, z0, 0)], [-1, 0, 0], part, more);
    this.face([p(1, 0, f, 0), p(1, 0, z0, 0), p(1, 1, z0, 0), p(1, 1, f, 0)], [1, 0, 0], part, more);
    this.face([p(0, 0, z0, 0), p(1, 0, z0, 0), p(1, 0, f, 0), p(0, 0, f, 0)], [0, -1, 0], part, more);
    this.face([p(0, 1, f, 0), p(1, 1, f, 0), p(1, 1, z0, 0), p(0, 1, z0, 0)], [0, 1, 0], part, more);
    if (more.back) this.face([p(1, 0, z0, 0), p(0, 0, z0, 0), p(0, 1, z0, 0), p(1, 1, z0, 0)], [0, 0, -1], part, more);
    return this;
  }
  geometry(most) {
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, list, size] of [["aAt", this.at, 2], ["position", this.off, 3], ["normal", this.normal, 3], ["aPart", this.part, 4], ["aHinge", this.hinge, 3]]) g.setAttribute(name, new THREE.Float32BufferAttribute(list, size));
    g.setIndex(this.index);
    for (const name of ["iPlace", "iWay", "iSeed", "iRoom"]) g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage));
    g.instanceCount = 0;
    return g;
  }
}

const [L, R, B, T] = [[-0.5, 0], [0.5, 0], [0, 0], [1, 0]];
const by = ([share], metres) => [share, metres];

/** The hole itself and what is built into the wall around it. */
function hole(kit, { shop = false, door = false } = {}) {
  const deep = -THICK;
  kit.face([[-0.5, 0, 0, 0, 0], [-0.5, 0, 0, 0, deep], [-0.5, 0, 1, 0, deep], [-0.5, 0, 1, 0, 0]], [1, 0, 0], PART.wall);
  kit.face([[0.5, 0, 0, 0, deep], [0.5, 0, 0, 0, 0], [0.5, 0, 1, 0, 0], [0.5, 0, 1, 0, deep]], [-1, 0, 0], PART.wall);
  kit.face([[-0.5, 0, 1, 0, deep], [0.5, 0, 1, 0, deep], [0.5, 0, 1, 0, 0], [-0.5, 0, 1, 0, 0]], [0, -1, 0], PART.wall);
  kit.face([[-0.5, 0, 0, 0, 0], [0.5, 0, 0, 0, 0], [0.5, 0, 0, 0, deep], [-0.5, 0, 0, 0, deep]], [0, 1, 0], PART.wall);
  const w = shop ? 0.16 : 0.13;
  const stone = { id: 1, edge: 0.012 };
  // A frame of stone, and on some houses a small roof of stone above it.
  kit.block(by(L, -w), by(L, 0.012), by(B, door ? 0 : -0.01), by(T, 0.0), -0.02, 0.034, PART.stone, stone);
  kit.block(by(R, -0.012), by(R, w), by(B, door ? 0 : -0.01), by(T, 0.0), -0.02, 0.034, PART.stone, stone);
  kit.block(by(L, -w), by(R, w), by(T, -0.012), by(T, w + 0.02), -0.02, 0.04, PART.stone, { ...stone, along: 1 });
  kit.block(by(L, -w - 0.03), by(R, w + 0.03), by(T, w + 0.02), by(T, w + 0.075), -0.02, 0.085, PART.stone, { id: 2, edge: 0.018, along: 1 });
  kit.block(by(L, -w - 0.07), by(R, w + 0.07), by(T, w + 0.075), by(T, w + 0.125), -0.02, 0.15, PART.stone, { id: 2, edge: 0.014, along: 1 });
  if (door) kit.block(by(L, -0.24), by(R, 0.24), by(B, -0.5), by(B, 0.05), -THICK, 0.36, PART.stone, { edge: 0.02, along: 1 });
  else kit.block(by(L, -w - 0.05), by(R, w + 0.05), by(B, -0.085), by(B, 0.004), -THICK, 0.105, PART.stone, { edge: 0.014, along: 1 });
  if (shop) {
    // The board that carried the name of the shop.
    kit.block(by(L, -w - 0.06), by(R, w + 0.06), by(T, w + 0.04), by(T, w + 0.42), -0.02, 0.07, PART.paint, { along: 1 });
    kit.block(by(L, -w - 0.12), by(R, w + 0.12), by(T, w + 0.42), by(T, w + 0.5), -0.02, 0.17, PART.paint, { along: 1, edge: 0.016 });
    kit.block(by(L, -w - 0.12), by(R, w + 0.12), by(T, w - 0.02), by(T, w + 0.04), -0.02, 0.11, PART.paint, { along: 1, edge: 0.012 });
  }
  kit.face([[-0.5, 0, 0, 0, deep], [0.5, 0, 0, 0, deep], [0.5, 0, 1, 0, deep], [-0.5, 0, 1, 0, deep]], [0, 0, 1], PART.room, { id: 9 });
  return kit;
}
/** The fixed wood in the opening. */
function frame(kit, bars, rows, thick = 0.055) {
  const [z0, z1] = [-0.2, -0.13];
  const upright = { edge: 0.01 };
  const lying = { edge: 0.01, along: 1 };
  kit.block(by(L, 0), by(L, thick), B, T, z0, z1, PART.paint, upright);
  kit.block(by(R, -thick), by(R, 0), B, T, z0, z1, PART.paint, upright);
  kit.block(by(L, thick), by(R, -thick), by(T, -thick), T, z0, z1, PART.paint, lying);
  kit.block(by(L, thick), by(R, -thick), B, by(B, thick), z0, z1, PART.paint, lying);
  for (const x of bars) kit.block([x, -thick * 0.45], [x, thick * 0.45], by(B, thick), by(T, -thick), z0 + 0.005, z1 - 0.006, PART.paint, upright);
  for (const y of rows) kit.block(by(L, thick), by(R, -thick), [y, -thick * 0.45], [y, thick * 0.45], z0 + 0.01, z1 - 0.012, PART.paint, lying);
  return kit;
}
/** Two wings with panes, each hung on its own side. */
function wings(kit, low = 0, high = 0.66) {
  for (const side of [-1, 1]) {
    const t = 0.04;
    const [a, b] = side < 0 ? [[-0.5, 0.05], [0, -0.022]] : [[0, 0.022], [0.5, -0.05]];
    const [y0, y1] = [[low, low ? 0.03 : 0.055], [high, -0.028]];
    const turn = { id: side < 0 ? 3 : 4, turn: side < 0 ? 1 : 2, hinge: [side * 0.5, -side * 0.05, -0.115], back: true, edge: 0.007 };
    const [z0, z1] = [-0.125, -0.09];
    kit.block(a, [a[0], a[1] + t], y0, y1, z0, z1, PART.paint, turn);
    kit.block([b[0], b[1] - t], b, y0, y1, z0, z1, PART.paint, turn);
    kit.block([a[0], a[1] + t], [b[0], b[1] - t], y0, [y0[0], y0[1] + t], z0, z1, PART.paint, { ...turn, along: 1 });
    kit.block([a[0], a[1] + t], [b[0], b[1] - t], [y1[0], y1[1] - t], y1, z0, z1, PART.paint, { ...turn, along: 1 });
    const mid = [(y0[0] + y1[0]) / 2, (y0[1] + y1[1]) / 2];
    kit.block([a[0], a[1] + t], [b[0], b[1] - t], [mid[0], mid[1] - 0.012], [mid[0], mid[1] + 0.012], z0 + 0.006, z1 - 0.006, PART.paint, { ...turn, along: 1, edge: 0.004 });
    const z = (z0 + z1) / 2;
    const c = (p, q) => [p[0], p[1], q[0], q[1], z];
    kit.face([c([a[0], a[1] + t], [y0[0], y0[1] + t]), c([b[0], b[1] - t], [y0[0], y0[1] + t]), c([b[0], b[1] - t], [y1[0], y1[1] - t]), c([a[0], a[1] + t], [y1[0], y1[1] - t])], [0, 0, 1], PART.glass, turn);
  }
  return kit;
}
/** Shutters with slats, some straight, some hanging on one nail. */
function shutters(kit) {
  for (const side of [-1, 1]) {
    const t = 0.06;
    const [a, b] = side < 0 ? [[-0.5, -0.01], [0, -0.006]] : [[0, 0.006], [0.5, 0.01]];
    const [y0, y1] = [[0, -0.015], [1, 0.02]];
    const turn = { id: side < 0 ? 5 : 6, turn: side < 0 ? 3 : 4, hinge: [side * 0.5, side * 0.01, 0.06], back: true, edge: 0.006 };
    const [z0, z1] = [0.045, 0.08];
    kit.block(a, [a[0], a[1] + t], y0, y1, z0, z1, PART.paint, turn);
    kit.block([b[0], b[1] - t], b, y0, y1, z0, z1, PART.paint, turn);
    for (const share of [0, 0.5, 1]) {
      const y = share ? (share < 1 ? [0.5, -0.04] : [1, 0.02 - 0.085]) : [0, -0.015];
      kit.block([a[0], a[1] + t], [b[0], b[1] - t], y, [y[0], y[1] + 0.085], z0, z1, PART.paint, { ...turn, along: 1 });
    }
    const slats = 11;
    for (const half of [0, 1])
      for (let k = 0; k < slats; k++) {
        const share = half * 0.5 + ((k + 0.5) / slats) * 0.5;
        const at = (half ? 0.045 : 0.07) + ((k + 0.5) / slats) * (half ? -0.115 : -0.115);
        const [d, u] = [0.031, 0.02];
        const slat = (z, y) => [[a[0], a[1] + t, share, at + y, z], [b[0], b[1] - t, share, at + y, z]];
        const [p0, p1] = slat(z1 - 0.004, -d);
        const [q0, q1] = slat(z0 + 0.004, u);
        const n = Math.hypot(d + u, z1 - z0 - 0.008);
        const normal = [0, (z1 - z0 - 0.008) / n, (d + u) / n];
        const more = { ...turn, along: 1, id: turn.id + 0.01 * (half * slats + k + 1) };
        kit.face([p0, p1, q1, q0], normal, PART.paint, more);
        kit.face([p1, p0, q0, q1], normal.map((v) => -v), PART.paint, more);
      }
  }
  return kit;
}
/** Planks somebody nailed over a window on the last evening. */
function boards(kit) {
  for (let k = 0; k < 6; k++) {
    const y = [(k + 0.5) / 6, (fract(k * 0.618) - 0.5) * 0.05];
    const half = 0.075 + 0.02 * fract(k * 0.37);
    kit.block([-0.5, -0.12 - 0.1 * fract(k * 0.71)], [0.5, 0.12 + 0.1 * fract(k * 0.43)], [y[0], y[1] - half], [y[0], y[1] + half], 0.036 + 0.004 * (k % 3), 0.06 + 0.004 * (k % 3), PART.wood, { along: 1, back: true, edge: 0.004, turn: 5, id: 10 + k, hinge: [0, 0, 0.05] });
  }
  return kit;
}
function leaf(kit) {
  const turn = { id: 0, turn: 6, hinge: [-0.5, 0.05, -0.15], back: true, edge: 0.006 };
  const [z0, z1] = [-0.17, -0.13];
  const planks = 5;
  for (let k = 0; k < planks; k++) {
    const [a, b] = [k / planks, (k + 1) / planks];
    const at = (share) => [-0.5 + share, 0.05 - share * 0.1];
    kit.block([at(a)[0], at(a)[1] + 0.003], [at(b)[0], at(b)[1] - 0.003], by(B, 0.05), by(T, -0.05), z0, z1, PART.paint, turn);
  }
  for (const y of [0.18, 0.84]) kit.block([-0.5, 0.055], [0.5, -0.055], [y, -0.02], [y, 0.02], z1, z1 + 0.012, PART.iron, { ...turn, along: 1, edge: 0.004 });
  kit.block([0.5, -0.17], [0.5, -0.13], [0.48, -0.02], [0.48, 0.02], z1, z1 + 0.06, PART.iron, { ...turn, edge: 0.014 });
  return kit;
}
/** A box full of flowers on the sill, as people had them then. */
function flowers(kit) {
  let a = 91;
  const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
  const unit = (v) => v.map((k) => k / Math.hypot(...v));
  const wood = { along: 1, edge: 0.006, back: true };
  kit.block(by(L, -0.01), by(R, 0.01), by(B, -0.15), by(B, 0.045), 0.115, 0.285, PART.wood, wood);
  kit.block(by(L, -0.02), by(R, 0.02), by(B, 0.028), by(B, 0.052), 0.105, 0.297, PART.wood, wood);
  for (const x of [-0.36, 0.36]) kit.block([x, -0.012], [x, 0.012], by(B, -0.17), by(B, -0.15), 0.03, 0.3, PART.iron, { edge: 0.002 });
  for (let i = 0; i < 34; i++) {
    const hang = i % 3 === 0;
    const way = unit([(r() - 0.5) * 1.1, hang ? -0.25 - 0.5 * r() : 0.35 + 0.6 * r(), hang ? 0.55 : 0.1 + 0.6 * r()]);
    const side = unit([(r() - 0.5) * 0.9, hang ? 0.35 : 0.5 * r(), 0.9]);
    kit.card(-0.47 + 0.94 * ((i + r()) / 34), [0, 0.03, hang ? 0.25 : 0.15 + 0.11 * r()], way, side, 0.17 + 0.06 * r(), 0.17 + 0.1 * r(), PART.green, Math.floor(r() * 4));
  }
  for (let i = 0; i < 20; i++) {
    const low = i % 4 === 0;
    const size = 0.095 + 0.05 * r();
    kit.card(-0.46 + 0.92 * ((i + r()) / 20), [0, low ? -0.12 + 0.1 * r() : 0.09 + 0.13 * r(), low ? 0.31 + 0.05 * r() : 0.2 + 0.13 * r()], unit([(r() - 0.5) * 0.5, 1, -0.25]), unit([(r() - 0.5) * 0.7, 0.35, 1]), size, size, PART.bloom, i);
  }
  return kit;
}
/** The lamp over your own door. It only burns on the evening the sea came. */
function lantern(kit) {
  const [c, up] = [(m) => [0, m], (m) => [1, m]];
  const iron = { edge: 0.004, back: true };
  kit.block(c(-0.045), c(0.045), up(0.5), up(0.76), 0, 0.018, PART.iron, iron);
  kit.block(c(-0.012), c(0.012), up(0.69), up(0.715), 0.018, 0.225, PART.iron, iron);
  kit.block(c(-0.03), c(0.03), up(0.655), up(0.69), 0.17, 0.23, PART.iron, iron);
  kit.block(c(-0.1), c(0.1), up(0.6), up(0.625), 0.1, 0.3, PART.iron, iron);
  kit.block(c(-0.07), c(0.07), up(0.625), up(0.655), 0.13, 0.27, PART.iron, iron);
  kit.block(c(-0.07), c(0.07), up(0.375), up(0.392), 0.13, 0.27, PART.iron, iron);
  for (const x of [-0.068, 0.056]) for (const z of [0.132, 0.256]) kit.block(c(x), c(x + 0.012), up(0.392), up(0.6), z, z + 0.012, PART.iron, { edge: 0, back: true });
  kit.block(c(-0.057), c(0.057), up(0.392), up(0.6), 0.143, 0.257, PART.lamp, { edge: 0, back: true });
  return kit;
}

const vertex = /* glsl */ `
attribute vec2 aAt; attribute vec3 aHinge; attribute vec4 aPart, iPlace, iWay, iSeed, iRoom; uniform float uDoor;
varying vec3 vPos, vNor, vT, vU, vLocal; flat varying vec4 vPart, vSeed, vRoom; flat varying vec3 vSide; flat varying vec2 vSize; flat varying float vLife;
#ifdef FILM
varying vec2 vCard; uniform float uTime;
#endif
float roll(float k){ return fract(sin(iSeed.z*917.31+k*37.719+1.7)*4375.8545); }
void main(){
  vec2 size=iWay.zw; vec3 p=vec3(aAt*size,0.)+position, n=normal; float id=floor(aPart.y), turn=aPart.z, code=iSeed.w; bool away=false;
  float trim=mod(code,4.), state=floor(code/4.); vLocal=p; vSide=normal;
  if((id==1.&&trim<.5)||(id==2.&&trim<1.5)) away=true;
  float a=0., tilt=0.; vLife=iPlace.w;
#ifdef FILM
  // Nothing is broken yet. The shutters stand open, most of them, and what is glass is part of the room behind it.
  if(turn>2.5&&turn<4.5) a=(turn<3.5?1.:-1.)*(roll(41.)<.13?.015:mix(2.93,3.03,roll(turn+44.))); else if(turn>4.5&&turn<5.5) tilt=(roll(id+50.)-.5)*.09;
  if(aPart.x>3.5&&aPart.x<4.5) away=true; vCard=aHinge.xy; if(aPart.x>7.5) p+=vec3(.012,.004,.010)*aHinge.y*sin(uTime*vec3(1.1,1.7,1.3)+iPlace.xyz+aPart.y*2.);
#else
  // Slats that fell out.
  if(id>4.5&&id<6.5&&fract(aPart.y)>.001&&roll(aPart.y*31.)<.16+.3*iRoom.w) away=true;
  if(id>9.5&&roll(id)<.34) away=true;
  if(turn>.5&&turn<2.5){ float r=roll(turn+20.); if(r<.24) away=true; a=(turn<1.5?1.:-1.)*(r<.46?.04:r<.75?mix(.3,1.2,roll(turn+30.)):mix(1.2,2.2,roll(turn+31.))); }
  else if(turn>2.5&&turn<4.5){ float r=roll(turn+40.); if(r<.13) away=true; a=(turn<3.5?1.:-1.)*(r<.30?roll(turn+42.)*.12:r<.45?mix(.6,2.,roll(turn+43.)):mix(2.75,3.02,roll(turn+44.))); if(roll(turn+45.)<.24) tilt=(turn<3.5?1.:-1.)*mix(.03,.13,roll(turn+46.)); }
  else if(turn>4.5&&turn<5.5) tilt=(roll(id+50.)-.5)*.13;
  else if(turn>5.5){ if(state>1.5) a=0.; else a=mix(.25,1.5,roll(60.)); if(state>1.5&&uDoor>.5) away=true; }
  if(aPart.x>4.5&&aPart.x<5.5&&state>1.5&&uDoor>.5) away=true;
#endif
  vec3 h=vec3(aHinge.x*size.x+aHinge.y,turn>4.5&&turn<5.5?p.y:turn<4.5?size.y:0.,aHinge.z), t1=vec3(1.,0.,0.), u1=vec3(0.,1.,0.);
  // The frame of the photo on this face: right and up.
  if(abs(n.x)>.8) t1=vec3(0.,0.,-sign(n.x)); else if(abs(n.y)>.8) u1=vec3(0.,0.,-sign(n.y)); else t1=normalize(vec3(n.z,0.,-n.x)); u1=normalize(cross(n,t1));
  if(turn>.5){ p-=h; float c=cos(tilt), s=sin(tilt); mat2 z1=mat2(c,s,-s,c); p.xy=z1*p.xy; n.xy=z1*n.xy; t1.xy=z1*t1.xy; u1.xy=z1*u1.xy; c=cos(a); s=sin(a); mat2 y1=mat2(c,s,-s,c); p.xz=y1*p.xz; n.xz=y1*n.xz; t1.xz=y1*t1.xz; u1.xz=y1*u1.xz; p+=h; }
  vec3 Tw=vec3(iWay.x,0.,iWay.y), Nw=vec3(iWay.y,0.,-iWay.x);
  vPos=iPlace.xyz+Tw*p.x+vec3(0.,p.y,0.)+Nw*p.z; vNor=Tw*n.x+vec3(0.,n.y,0.)+Nw*n.z; vT=Tw*t1.x+vec3(0.,t1.y,0.)+Nw*t1.z; vU=Tw*u1.x+vec3(0.,u1.y,0.)+Nw*u1.z;
  vPart=aPart; vSeed=iSeed; vRoom=iRoom; vSize=size;
  gl_Position=away?vec4(2.,2.,2.,1.):projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;

/** The glass that is still there: teeth along the edges of a pane. */
const shardGlsl = /* glsl */ `
bool broken(vec2 q,vec2 lo,vec2 hi,float seed){
  float whole=fract(seed*7.31); if(whole>.88) return false;
  vec2 a=q-lo, b=hi-q; float m=min(min(a.x,b.x),min(a.y,b.y)); float edge=m==a.x||m==b.x?q.y*1.03+(m==a.x?3.7:9.1):q.x*1.07+(m==a.y?1.3:6.9);
  float tooth=edge*(4.3+whole*5.)+seed*40., k=floor(tooth), f=fract(tooth), r=hash2(vec2(k,floor(seed*919.))), peak=.2+.6*hash2(vec2(k,floor(seed*313.)+7.));
  return m>.012+r*r*.30*(f<peak?f/peak:(1.-f)/(1.-peak));
}`;

const fragment = /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor, vT, vU, vLocal; flat varying vec4 vPart, vSeed, vRoom; flat varying vec3 vSide; flat varying vec2 vSize; flat varying float vLife;
${houseHelpers}
${grownGlsl}
#ifdef FILM
${wetGlsl}
uniform sampler2D uTwig, uTwigBend; varying vec2 vCard;
#endif
${shardGlsl}
vec3 print1(int k,vec2 p,float fw,out vec3 n){ float m=1./uStuff[k].w, l=log2(max(fw*m*1024.,1.)); vec3 at=vec3(p.x*m,-p.y*m,float(k)); vec4 a=textureLod(uPhoto,at,l), b=textureLod(uRelief,at,l); n=vec3(b.rg*2.-1.,1.); return a.rgb/uStuff[k].rgb*mix(1.,a.a,.6); }
/** The room behind a window. q is the place in the window (from its middle, above the floor), win its size, mid the height of its middle, size the room. */
vec3 chamber(vec3 T,vec3 N,vec2 q,vec2 win,float mid,vec2 size,float s,float fw,float on,float office){
  vec3 V=normalize(vPos-uCam), v=vec3(dot(V,T),V.y,max(-dot(V,N),.02)); v.xy=mix(v.xy,vec2(1e-3),step(abs(v.xy),vec2(1e-3)));
  float far=length(vPos-uCam), deep=2.7+fract(s*37.)*2.4, half1=size.x*(.5+.35*fract(s*5.3)), off=(fract(s*91.)-.5)*size.x*.4; vec3 o=vec3(q.x-off,q.y,0.);
  vec3 t=vec3(((v.x>0.?half1:-half1)-o.x)/v.x,((v.y>0.?size.y-.12:0.)-o.y)/v.y,deep/v.z); t=max(t,vec3(0.));
  float k=min(t.x,min(t.y,t.z)); vec3 h=o+v*k, n, c, r; vec2 at; float what=0.;
  if(k==t.z){ n=vec3(0.,0.,-1.); at=h.xy; } else if(k==t.x){ n=vec3(-sign(v.x),0.,0.); at=h.zy; } else { n=vec3(0.,v.y>0.?-1.:1.,0.); at=h.xz; what=v.y>0.?2.:1.; }
  // What stood in there: something tall against the back, something low on the floor.
  for(int i=0;i<3;i++){
    float a=fract(s*(17.3+float(i)*7.7)), b=fract(s*(41.9+float(i)*3.1)), d=fract(s*(67.1+float(i)*5.9)); if(a<.22) continue; vec3 lo, hi;
    if(i==0){ float w=.45+.55*b; lo=vec3(mix(-half1,half1-w*2.,d),0.,deep-.52); hi=vec3(lo.x+w*2.,1.0+1.1*a,deep); if(w>half1) continue; }
    else if(i==1){ float w=.55+.6*b; lo=vec3(mix(-half1+.1,half1-w-.1,d),0.,deep*(.25+.3*a)); hi=lo+vec3(w,.42+.36*b,.6+.5*d); }
    else { lo=vec3(mix(-half1+.1,half1-.5,d),0.,deep*.15+.3*b); hi=lo+vec3(.42,.46,.42); }
    vec3 p=(lo-o)/v, u=(hi-o)/v, m0=min(p,u), m1=max(p,u); float t0=max(m0.x,max(m0.y,m0.z)), t1=min(m1.x,min(m1.y,m1.z));
    if(t0<t1&&t0>0.&&t0<k){ k=t0; h=o+v*k; what=3.+float(i)*.1; if(t0==m0.x){ n=vec3(-sign(v.x),0.,0.); at=h.yz; } else if(t0==m0.y){ n=vec3(0.,-sign(v.y),0.); at=h.zx; } else { n=vec3(0.,0.,-1.); at=h.yx; }
      if(i==0&&t0==m0.z){ vec2 e=fract((h.xy-lo.xy)/vec2((hi.x-lo.x)*.5,.42)); float gap=min(min(e.x,1.-e.x)*(hi.x-lo.x)*.5,min(e.y,1.-e.y)*.42); if(a>.6?gap>.03:gap<.008) what=4.; } }
  }
  // One photo for the surface, and a second one for the sand on the floor and the laths over the ceiling.
  float f=fw*(far+k)/max(far,.1); bool low1=what>.5&&what<1.5, lid=what>1.5&&what<2.5; vec3 r2=vec3(0.,0.,1.), p2=vec3(1.), p=print1(what<.5||lid?PLASTER:WOOD,at,f,r); if(low1||lid) p2=print1(low1?SAND:WOOD,low1?at:at.yx,f,r2);
#ifdef FILM
  // The same room on the last evening: whole paper, a clean floor, a rug.
  if(what<.5){ c=paper(s,at)*mix(vec3(1.),p,.35)*.78; if(at.y<.12) c=vec3(.42,.38,.31)*p;
    if(k==t.z){ vec2 g=abs(h.xy-vec2(half1*(fract(s*3.3)-.5),1.))-vec2(.42,1.02); float m=max(g.x,g.y); if(fract(s*7.9)>.5&&m<.09) c=m<0.?mix(vec3(.30,.26,.20),vec3(.16,.09,.05),step(.5,fract(s*77.)))*p:vec3(.46,.42,.34)*p; vec2 e=abs(h.xy-vec2((fract(s*71.)-.5)*half1,1.62))-vec2(.24,.31); float w=max(e.x,e.y); if(fract(s*5.7)>.45&&w<0.) c=w>-.045?vec3(.22,.13,.05):mix(vec3(.10,.17,.22),vec3(.52,.38,.20),noise4(h.xy*18.+s*9.).r); } }
  else if(what<1.5){ c=vec3(.30,.18,.095)*p; vec2 g=abs(at-vec2((fract(s*23.)-.5)*half1,deep*.55))-vec2(.9,.62); float m=max(g.x,g.y); if(m<0.) c=mix(vec3(.34,.07,.05),vec3(.08,.13,.22),step(.5,fract(s*49.)))*(m>-.09?1.5:.8+.35*step(.5,fract((at.x+at.y)*3.)))*(.7+.4*p2.r); }
  else if(what<2.5) c=vec3(.60,.565,.49)*mix(vec3(1.),p,.4);
  else if(what<3.9) c=mix(vec3(.22,.12,.06),vec3(.42,.36,.26),fract(s*29.+what*7.))*p;
  else { c=vec3(.10,.06,.035); vec2 g=h.xy*vec2(19.,1.); c=mix(c,vec3(.10,.10,.09)+.36*vec3(hash1(floor(g.x)),hash1(floor(g.x)+7.),hash1(floor(g.x)+13.))*vec3(1.,.6,.4),step(.2,fract(g.x))*step(fract(h.y/.42),.55+.25*hash1(floor(g.x)+3.))); }
  c=mix(c,vec3(.44,.44,.42),office*.75);
#else
  if(what<.5){ c=wallpaper(s,at)*.62; float bare=smoothstep(.54,.60,noise4(at*3.1+s*50.).r*.7+noise4(at*13.).g*.3); c=mix(c*mix(vec3(1.),p,.7),vec3(.27,.245,.20)*p,bare); c*=.75+.25*smoothstep(0.,.5,at.y);
    if(k==t.z){ vec2 g=abs(h.xy-vec2(half1*(fract(s*3.3)-.5),1.))-vec2(.42,1.02); float m=max(g.x,g.y); if(fract(s*7.9)>.5){ if(m<0.) c=vec3(.004); else if(m<.09) c=vec3(.21,.18,.13)*p; } vec2 e=abs(h.xy-vec2((fract(s*71.)-.5)*half1,1.62))-vec2(.24,.31); float w=max(e.x,e.y); if(fract(s*5.7)>.45&&w<0.) c=w>-.045?vec3(.16,.10,.045):mix(vec3(.05,.09,.11),vec3(.20,.16,.10),noise4(h.xy*18.+s*9.).r); } }
  else if(what<1.5){ c=vec3(.17,.12,.075)*p; vec3 sand=vec3(.27,.235,.18)*p2; float w=smoothstep(.36,.58,noise4(at*2.1+s*60.).r*.7+.32*smoothstep(1.6,.0,h.z)+.1*noise4(at*17.).b); c=mix(c,sand,w); r=mix(r,r2,w); }
  else if(what<2.5) { c=vec3(.23,.215,.18)*p; float lath=smoothstep(.56,.60,noise4(at*1.7+s*80.).r); c=mix(c,vec3(.10,.07,.045)*p2*step(.2,fract(at.x/.055)),lath); }
  else if(what<3.9){ c=mix(vec3(.13,.085,.05),vec3(.20,.17,.125),fract(s*29.+what*7.))*p; if(n.y>.5) c=mix(c,vec3(.25,.22,.17),.75); }
  else { c=vec3(.006); r=vec3(0.,0.,1.); }
#endif
  vec3 bn=n; if(abs(n.z)>.5) n=normalize(vec3(r.x,r.y,-1.)); else if(abs(n.x)>.5) n=normalize(vec3(n.x,r.y,r.x)); else n=normalize(vec3(r.x,n.y,r.y));
#ifdef FILM
  // A lamp hangs from the ceiling, and a little of the evening comes in.
  vec3 warm=mix(mix(vec3(1.,.50,.17),vec3(1.,.68,.38),fract(s*7.7)),vec3(.80,.90,1.),office*.55); if(fract(s*19.3)>.92&&office<.5) warm=vec3(.24,.42,1.)*(.55+.7*noise4(vec2(uTime*3.1,s*50.)).b);
  vec3 bulb=vec3((fract(s*43.)-.5)*half1*.6,size.y-.72,min(deep*.45,1.7)), to=bulb-h; float d=length(to), b=max(dot(bulb-o,v)/dot(v,v),0.); vec3 miss=o+v*b-bulb;
  vec3 sum=c*(warm*on*(max(dot(n,to/d),0.)*2.7/(1.+d*d*.30)+.34)*(.55+.45*smoothstep(.0,.5,h.y))+skyIn(N,6.)*.35*exp(-h.z*.7)*max(-n.z*.4+.6,0.));
  // Its shade, and the bright paper it is made of.
  if(b<k&&office<.5){ float wide=mix(.09,.21,smoothstep(.13,-.13,miss.y)), e=smoothstep(wide+.012,wide-.012,length(miss.xz))*step(abs(miss.y),.13); sum=mix(sum,mix(vec3(.62,.55,.42),warm,.6)*(on*(1.9+1.6*smoothstep(.02,-.13,miss.y))+.03),e); sum+=warm*on*exp(-length(miss)*4.)*.22; }
  if(office>.5) sum+=vec3(.9,.95,1.)*on*step(k,t.y+.001)*step(0.,v.y)*step(.62,fract(h.x*.8))*step(.5,fract(h.z*.6))*1.6;
  return sum;
#else
  // The lamp shines through the window, and its frame throws a shadow on the wall.
  vec3 to=uLampPos-vPos, lamp=vec3(dot(to,T)+o.x,to.y+o.y,-dot(to,N)); float open1=openness(vPos+N);
  vec3 sum=c*uTop*(.10+.35*exp(-h.z*.8))*uDay*uAmbient*(.3+.7*open1)*(.6+.4*max(dot(n,normalize(vec3(0.,.3,-1.))),0.));
  if(lamp.z<-.05){
    float a=lamp.z/(lamp.z-h.z); vec2 i=mix(lamp.xy,h.xy,a); vec2 hole=i-vec2(-off,mid); float blur=.02+.03*h.z; vec2 e=smoothstep(win*.5+blur,win*.5-blur,abs(hole));
    vec3 l; float d; vec3 P=vPos+V*k; float cone=lampCone(P,l,d); vec3 dir=normalize(lamp-h), gate=vPos+T*(i.x-o.x)+vec3(0.,i.y-o.y,0.); float through=0.;
    if(e.x*e.y*cone>.001){ float turn=hash2(gl_FragCoord.xy)*6.283; for(int j=0;j<4;j++){ float w=turn+float(j)*1.571, m=blur*.55*(.4+.6*fract(float(j)*.618)); through+=lampShadow(gate+(T*cos(w)+vec3(0.,1.,0.)*sin(w))*m+N*.03)*.25; } }
    vec3 l2; float d2; float cone2=lampCone(vPos,l2,d2);
    sum+=c*uLampColor*(lampFade(d)*cone*e.x*e.y*through*max(dot(n,dir),0.)*step(0.,dot(bn,dir))+lampFade(d2+2.)*cone2*(.10/(1.+k*.35)));
  }
  return sum*clearness(k)+openWater(V,vPos.y)*(1.-exp(-k*uFog))*.35;
#endif
}
#ifdef FILM
/** What a pane of glass mirrors: the sky over the roofs, and below them the houses across the street with their own lights. */
vec3 across(vec3 r,vec3 N,float seed){
  float open1=openness(vPos+N*4.), way=atan(r.x,r.z), line1=(1.-open1)*.85+.10*(hash1(floor(way*7.))-.5)+.02*sin(way*40.); vec2 g=vec2(way*22.,r.y*26./max(line1,.12)*.35), c=floor(g), f=abs(fract(g)-.5);
  float on=step(.62,hash2(c+3.))*step(max(f.x-.24,f.y-.30),0.); vec3 wall=skyIn(vec3(N.x,.4,N.z),7.)*.16+vec3(1.,.55,.22)*on*.55; return mix(wall,skyIn(r,.4),smoothstep(-.012,.012,r.y-line1));
}
#endif

void main(){
#ifndef FILM
  // The windows of your own house only make way once you are in there. Until then nobody sees its rooms from the street.
  if(uHouseSize.z<0.&&indoors(vPos)) discard; if(clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4)<hash2(floor(gl_FragCoord.xy))) discard;
#endif
  float s=vSeed.x, w1=vSeed.z, trim=mod(vSeed.w,4.), state=floor(vSeed.w/4.), decay=vRoom.w, metal=0., grow=.22, sandy=.12, through=0.; int part=int(vPart.x+.5);
  vec3 N=normalize(vNor), T=normalize(vT), U=normalize(vU); vec2 fwp=vec2(length(dFdx(vPos)),length(dFdy(vPos))); float fw=max(fwp.x,fwp.y);
  // Right and up on this face, in metres. Wood grows along the longer way.
  vec2 p=abs(vSide.x)>.8?vec2(-sign(vSide.x)*vLocal.z,vLocal.y):abs(vSide.y)>.8?vec2(vLocal.x,-sign(vSide.y)*vLocal.z):vLocal.xy; if(vPart.w>.5){ p=vec2(-p.y,p.x); vec3 k=T; T=-U; U=k; } p+=vec2(floor(w1*61.)*.37+vPart.y*.313,floor(w1*37.)*.53);
  vec2 dx=dFdx(p), dy=dFdy(p); Stuff m=Stuff(vec3(0.),vec3(0.,0.,1.),1.,.95,.5); vec3 n=N, behind=vec3(0.); bool thin=part==4||part==5||part>6;
  // How much the light on the surface itself counts, beside what one sees through it.
  float share=1.;
#ifdef FILM
  float young=1.-smoothstep(.04,.9,uAge);
  if(part==7){
    // Old glass with a warm light behind it, brightest where the flame is.
    vec3 r=reflect(normalize(vPos-uCam),N); float on=burns(vPos.y-.3,.9,.9)*young, y=(vLocal.y-vSize.y-.392)/.208; behind=vec3(1.,.60,.25)*on*(2.2+9.*exp(-dot(vec2(vLocal.x*14.,(y-.42)*2.6),vec2(vLocal.x*14.,(y-.42)*2.6))))+skyIn(r,1.)*.06; share=0.;
  }
  else if(part>7){
    vec3 V=normalize(uCam-vPos); if(dot(N,V)<0.) N=-N; vec2 q=vCard;
    if(part==8){
      vec2 uv=(vec2(floor(mod(vPart.y+.5,2.)),floor((vPart.y+.5)*.5))+clamp(q,.003,.997))*.5; vec4 a=texture2D(uTwig,uv), b=texture2D(uTwigBend,uv); if(a.a<.42) discard; m.c=a.rgb/a.a; m.c*=m.c*vec3(1.5,1.7,1.4); vec3 k=b.xyz/a.a*2.-1.; n=normalize(N+(T*k.x+U*k.y)*.8+vec3(0.,.3,0.)); m.hollow=.35+.65*smoothstep(-.1,.2,vLocal.y);
    } else {
      // A ball of many small blossoms with five leaves each.
      q=(q*2.-1.)*2.4; vec2 f=floor(q); float best=9.; vec2 where; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 e=f+vec2(float(i),float(j)), h=vec2(hash2(e+vPart.y*3.1),hash2(e+vPart.y*5.7+9.)), o=e+.2+.6*h, v=q-o; if(length(o)>1.95) continue; float w=length(v)/(.62+.13*cos(atan(v.y,v.x)*5.+h.x*6.)); if(w<best){ best=w; where=v+o*.45; } }
      if(best>1.) discard; float k=fract(s*47.)*.7+fract(w1*83.)*.3; m.c=k<.46?vec3(.60,.030,.022):k<.64?vec3(.62,.10,.20):k<.82?vec3(.66,.62,.55):vec3(.70,.22,.05); m.c*=(.55+.6*best)*(.75+.5*hash1(vPart.y)); n=normalize(N+(T*where.x+U*where.y)*.55); m.hollow=.9;
    }
    m.rough=.75; through=.6;
  }
  else if(part==5){
    float mid=vRoom.z+vSize.y*.5, office=abs(vRoom.z-.55)<.02?1.:0.; vec2 q=vec2(vLocal.x,vLocal.y+vRoom.z); vec3 V=normalize(vPos-uCam);
    float on=step(.01,vLife)*burns(vPos.y-vLocal.y,vLife,s)*young*mix(1.,1.35,step(vRoom.z,.45)); behind=chamber(vT,vNor,q,vSize.xy,mid,vec2(max(vRoom.x,vSize.x+.5),max(vRoom.y,vRoom.z+vSize.y+.25)),fract(w1*7.7+vSeed.y),fw,on,office);
    // Curtains, half drawn or nearly all the way, with the light behind them.
    float cur=fract(w1*31.7), side=q.x<0.?0.:1., open1=cur<.14?.06:mix(.25,.8,fract(w1*77.)), e=abs(q.x)/(vSize.x*.5), veil=cur<.66&&office<.5&&vRoom.z>.5?smoothstep(open1-.012,open1+.012,e+.02*sin(q.y*5.+w1*9.)):0.; float wave=q.x*36.*(1.+.5*(1.-e))+sin(q.y*2.1+w1*20.+side)*.7+noise4(vec2(q.x*4.,q.y*.5)+w1*50.).r*3.;
    vec3 cloth=mix(mix(vec3(.62,.54,.38),vec3(.46,.11,.07),step(.5,fract(w1*59.))),vec3(.22,.29,.20),step(.72,fract(w1*61.))), warm=mix(vec3(1.,.50,.17),vec3(1.,.68,.38),fract(fract(w1*7.7+vSeed.y)*7.7));
    behind=mix(behind,cloth*warm*on*(.62+.34*sin(wave+1.2))*(1.05+.35*smoothstep(mid,mid+.8,q.y)),veil); m.c=cloth*(.55+.30*sin(wave))*veil; n=normalize(N+T*cos(wave)*.7); m.hollow=.75+.25*sin(wave);
    // Old glass is never quite flat, and every pane sits a little differently.
    vec2 pane=vec2(step(0.,q.x),floor((q.y-vRoom.z)/vSize.y*3.)); vec4 g=noise4(q*1.7+w1*40.), g2=noise4(q*4.3+w1*9.); vec3 G=normalize(N+T*((hash2(pane+w1*50.)-.5)*.030+(g.r-.5)*.045+(g2.g-.5)*.012)+U*((hash2(pane+w1*70.)-.5)*.030+(g.g-.5)*.045+(g2.r-.5)*.012)), r=reflect(V,G); if(dot(r,N)<0.) r=reflect(r,N);
    float f=.05+.95*pow(1.-clamp(-dot(V,G),0.,1.),5.); vec3 mirrored=across(normalize(r),N,w1)+vec3(3.1,1.22,.44)*6.*smoothstep(.9994,.9998,dot(r,normalize(uSun)))*sunAt(vPos+N*.3);
    float film=.05+.10*g.b*g2.b; behind=behind*(1.-f)*(1.-film)+mirrored*f*1.15+skyIn(N,6.)*film*.10; if(vPos.y-flood(vPos.xz)<.0) behind*=.25; m.rough=.9; share=1.-f;
  } else
#else
  if(part==5){
    float mid=vRoom.z+vSize.y*.5; vec2 q=vec2(vLocal.x,vLocal.y+vRoom.z); behind=chamber(vT,vNor,q,vSize,mid,vec2(max(vRoom.x,vSize.x+.5),max(vRoom.y,vRoom.z+vSize.y+.25)),fract(w1*7.7+vSeed.y),fw,0.,0.);
    // Rags of the curtains.
    float cur=fract(w1*31.7); if(cur<.5&&state<.5){
      float side=q.x<0.?0.:1., open1=mix(.25,.9,fract(w1*(77.+side*9.))), e=abs(q.x)/(vSize.x*.5), top=(mid+vSize.y*.5-q.y)/vSize.y, rag=noise4(vec2(q.x*3.1+w1*70.,side*9.)).r*.9+noise4(vec2(q.x*17.,w1*50.)).g*.35-.12;
      float wave=q.x*38.+sin(q.y*2.3+w1*20.)*.9; vec2 hole=q*4.+w1*90.; if(e>open1+.05*sin(q.y*5.+w1*9.)&&top<rag&&noise4(hole).r*.7+noise4(hole*4.).g*.3<.62){ vec3 cloth=mix(mix(vec3(.30,.25,.16),vec3(.25,.07,.05),step(.5,fract(w1*59.))),vec3(.12,.15,.11),step(.72,fract(w1*61.))); n=normalize(N+T*cos(wave)*.8); behind=vec3(0.); m.c=cloth*(.5+.8*noise4(q*9.).r)*(.55+.45*sin(wave+1.)); m.hollow=.7+.3*sin(wave); through=.35; }
    }
    if(state>.5&&state<1.5){ // The glass is whole, but nobody has cleaned it.
      vec4 a=noise4(q*5.1+w1*33.), b=noise4(q*23.+w1*9.); float film=smoothstep(.22,.72,a.r*.6+b.g*.25+a.b*.25); n=normalize(N+T*(a.g-.5)*.06+U*(b.r-.5)*.06); behind=behind*(1.-film*.9)*vec3(.75,.9,.82); m.c=mix(vec3(.05,.06,.035),vec3(.15,.145,.09),b.b)*film; m.rough=.12+.6*film; through=.3;
    } else if(m.c.r+m.c.g<=0.) share=0.;
  } else
#endif
  if(dot(N,uCam-vPos)<0.){ N=-N; T=-T; }
  if(part==4){
    vec2 q=vLocal.xy; float side=vPart.y<3.5?0.:1., seed=fract(w1*13.7+side*.37); vec2 lo=side<.5?vec2(-vSize.x*.5+.09,.095):vec2(.062,.095), hi=side<.5?vec2(-.062,vSize.y*.66-.068):vec2(vSize.x*.5-.09,vSize.y*.66-.068); float mid=(lo.y+hi.y)*.5; if(q.y>mid){ lo.y=mid+.012; seed=fract(seed+.41); } else hi.y=mid-.012;
    if(broken(q,lo,hi,seed)) discard; vec4 a=noise4(q*7.+w1*33.); n=normalize(N+T*(fract(seed*51.)-.5)*.14+U*(fract(seed*77.)-.5)*.14);
    m.c=mix(vec3(.012,.022,.018),vec3(.09,.10,.06),a.r*a.g*1.6); m.rough=.10+.35*a.r; through=.45;
  }
  if(!thin){
  float kind; vec3 tone=wallColor(s,kind); tone=mix(vec3(dot(tone,vec3(.34,.50,.16))),tone,.82); vec4 wide=noise4(p*.9+w1*50.);
  bool rough1=part==1||(part==0&&kind<=.5); float z=rough1?part==1?1.3:.72:part==0||part>3?1.:1.15; int k1=rough1?PLASTER:part==0?BRICK:part>3?RUST:WOOD;
  if(rough1) m=loose(PLASTER,p*z,dx*z,dy*z,s); else m=photo(k1,p*z,dx*z,dy*z);
  if(part==0){
    if(kind>.5) dye(m,BRICK,tone*.8,.42); else dye(m,PLASTER,tone*(.82+.36*wide.r),1.);
    // The deeper in the wall, the less light from around.
    m.hollow*=mix(1.,.42,smoothstep(0.,-${THICK.toFixed(2)},vLocal.z)); if(vSide.y>.5) sandy=.45;
  } else if(part==1){
    float k=fract(s*9.1); vec3 stone=mix(vec3(.31,.285,.235),tone*1.05,k*.7); dye(m,PLASTER,stone*(.75+.5*wide.r),1.); m.n.xy*=1.2; sandy=.42; grow=.30; m.hollow*=mix(.5,1.,smoothstep(-.02,.03,vLocal.z));
  } else if(part==2||part==3){
    m.n.xy*=.8;
    if(part==2){
      float r=fract(s*29.); vec3 coat=state>1.5?vec3(.018,.060,.185):vPart.z>5.5||vRoom.z<.5?(r<.34?vec3(.16,.028,.02):r<.67?vec3(.028,.085,.062):vec3(.13,.075,.035)):vPart.z>2.5?(fract(s*59.)<.34?vec3(.035,.095,.07):fract(s*59.)<.67?vec3(.055,.095,.15):vec3(.17,.05,.033)):mix(vec3(.37,.355,.31),mix(vec3(.05,.085,.065),vec3(.085,.048,.027),step(.5,fract(s*67.))),step(.62,fract(s*21.)));
      // Paint stays longest in quiet corners; where it came off, the wood is grey.
      float left=smoothstep(.40,.48,noise4(p*vec2(9.,1.7)+w1*77.).r*.55+noise4(p*vec2(27.,6.)).g*.30+wide.g*.25+(m.high-.5)*.12-decay*.05);
#ifdef FILM
      left=mix(left,1.,.93*young); coat*=mix(1.,state>1.5?1.5:1.55,young);
#endif
 vec3 bare=m.c*vec3(1.15,1.2,1.2); dye(m,WOOD,coat*(.8+.4*wide.r),1.); m.c=mix(bare,m.c,left); m.rough=mix(.92,.62,left); m.n.xy*=mix(1.3,.5,left); m.hollow*=mix(.85,1.,left);
    } else m.c*=1.1;
    grow=.12; sandy=.10; through=0.; if(vLocal.z<-.08&&vPart.z<.5) m.hollow*=.72;
  } else { m.c*=.8; metal=.35; grow=.1; }
#ifdef FILM
  vec3 none=vec3(0.), none2=vec3(0.); n=turned(m.n,T,U,N,1.); wetted(m,n,vPos,length(vPos-uCam),none,none2,false); m.hollow=mix(1.,m.hollow,.85);
#else
  sunken(m,metal,p*1.7+w1*50.,dx*1.7,dy*1.7,grow+decay*.10,s); n=turned(m.n,T,U,N,1.1); silted(m,n,N,sandy); m.hollow=mix(1.,m.hollow,.85);
#endif
  }
  if(share>0.) behind+=lit(m.c,n,N,vPos,m.rough,metal,m.hollow,through)*share;
  gl_FragColor=vec4(submerge(behind,vPos),1.);
}`;

const shadow = /* glsl */ `
varying vec3 vPos, vNor, vT, vU, vLocal; flat varying vec4 vPart, vSeed, vRoom; flat varying vec3 vSide; flat varying vec2 vSize; flat varying float vLife;
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
void main(){ int part=int(vPart.x+.5); if(part==4||part>7) discard;
#ifndef SUNNY
  if(part==5) discard;
#endif
  gl_FragColor=vec4(1.); }`;

/** The materials of all windows in all towns, down there and on the evening the sea came, when nothing was broken. */
export function windowMaterials() {
  const material = (fragmentShader, film, more) => new THREE.ShaderMaterial({ uniforms: uniformsWith(film && { ...twigs }), defines: { REAL: 1, ...(film && { FILM: 1 }), ...more }, vertexShader: vertex, fragmentShader, side: THREE.DoubleSide });
  return { picture: material(fragment), shadow: material(shadow), then: { picture: material(fragment, true), shadow: material(shadow, true, { SUNNY: 1 }) } };
}

export class Windows {
  constructor(walls, materials) {
    this.walls = walls;
    Object.assign(this, materials);
    this.group = new THREE.Group();
    this.casters = [];
    const kits = {
      window: [frame(hole(new Kit()), [0], [0.66]), MOST],
      shop: [frame(hole(new Kit(), { shop: true }), [-0.17, 0.17], [0.78], 0.07), MOST],
      office: [frame(hole(new Kit()), [-0.25, 0.25], [0.3], 0.06), MOST],
      door: [leaf(frame(hole(new Kit(), { door: true }), [], [], 0.06)), MOST],
      wings: [wings(new Kit()), MOST],
      shutters: [shutters(new Kit()), MOST],
      boards: [boards(new Kit()), MOST],
      lantern: [lantern(new Kit()), 4],
      flowers: [flowers(new Kit()), 220],
    };
    this.kits = {};
    for (const [name, [kit, most]] of Object.entries(kits)) {
      const mesh = Object.assign(new THREE.Mesh(kit.geometry(most), this.picture), { frustumCulled: false });
      mesh.userData.shadow = this.shadow;
      mesh.layers.enable(1);
      this.group.add(mesh);
      this.casters.push(mesh);
      this.kits[name] = { mesh, most, count: 0 };
    }
    this.at = new THREE.Vector3(1e9, 0, 0);
  }
  /** Goes to the evening the sea came, or back. */
  young(on) {
    this.film = on;
    for (const { mesh } of Object.values(this.kits)) {
      mesh.material = on ? this.then.picture : this.picture;
      mesh.userData.shadow = on ? this.then.shadow : this.shadow;
    }
    this.at.setX(1e9);
  }
  /** Finds the openings around a place. */
  find(p) {
    this.at.copy(p);
    const list = [];
    const most = REACH * lights.uReach.value;
    for (const wall of this.walls) openingsNear(wall, p.x, p.z, most, list, this.film);
    // In a town of towers there are more than fit: then only the nearest ones are built.
    for (const one of list) one.far = Math.hypot(one.x - p.x, one.z - p.z);
    list.sort((a, b) => a.far - b.far);
    const reach = list.length > MOST ? list[MOST].far : most;
    this.near = list.filter((one) => one.far < reach);
    lights.uNearby.value.set(p.x, p.z, reach, 0);
  }
  /** Builds those that can be seen. */
  update(p, sight) {
    const moved = Math.hypot(p.x - this.at.x, p.z - this.at.z) > 4;
    if (moved) this.find(p);
    else if (sight.version === this.version) return false;
    this.version = sight.version;
    for (const kit of Object.values(this.kits)) kit.count = 0;
    for (const one of this.near) {
      const { wall, col, storey, w, h, sill } = one;
      if (!sight.sees(one.x, one.y + h / 2, one.z, w + h / 2)) continue;
      const { s, part, tall, decay, cut } = wall;
      const nailed = chance(part, col + 1, storey + 1);
      const w1 = this.film ? lot(part, col, storey, 1) : nailed;
      const mine = wall.front && one.door;
      const trim = tall > 0.5 ? 0 : fract(s * 9.7) < 0.16 ? 0 : fract(s * 9.7) < 0.66 || one.small ? 1 : 2;
      const closed = !this.film && w1 > 0.7 && w1 < 0.84;
      // Where somebody has left the light on: in your own house everywhere, in dark offices rarely.
      const w2 = lot(part, col, storey, 2);
      const dark = tall > 0.5 ? 0.46 : one.shop ? 0.08 : wall.front ? 0 : wall.home ? 0.07 : 0.42;
      const life = (tall > 0.5 ? lot(part, Math.floor(col / 5), storey, 3) * 0.7 + w2 * 0.3 : w2) > dark ? 0.02 + w2 * 0.98 : 0;
      const put = (name, state) => {
        const kit = this.kits[name];
        if (kit.count >= kit.most) return;
        const { iPlace, iWay, iSeed, iRoom } = kit.mesh.geometry.attributes;
        const i = kit.count++;
        iPlace.setXYZW(i, one.x, one.y, one.z, life);
        iWay.setXYZW(i, one.tx, one.tz, w, h);
        iSeed.setXYZW(i, s, part, w1, trim + state * 4);
        iRoom.setXYZW(i, one.cw, one.high, one.small ? 1.1 : sill, decay);
      };
      if (!this.film && one.y + h > cut - 0.7) {
        // Up here the wall is broken anyway.
        continue;
      }
      if (one.door) {
        put("door", mine ? 2 : 0);
        if (mine && this.film) put("lantern", 2);
        continue;
      }
      put(one.shop ? "shop" : tall > 0.5 ? "office" : "window", closed ? 1 : 0);
      if (tall > 0.5) continue;
      if (!closed && !one.shop) put("wings", 0);
      if (one.small) continue;
      if (this.film && !one.shop && storey > 0 && fract(s * 6.3) < 0.62 && lot(part, col, storey, 4) < 0.72 && !signIn(wall, one.along - w * 0.6, one.along + w * 0.6, one.y - wall.up - 0.4, one.y - wall.up + 0.35)) put("flowers", 0);
      if (nailed > 0.84 && nailed < 0.95 && !this.film) put("boards", 0);
      else if (shuttered(wall, col, storey) && !signIn(wall, one.along - w, one.along + w, one.y - wall.up, one.y - wall.up + h)) put("shutters", 0);
    }
    for (const { mesh, count } of Object.values(this.kits)) {
      const g = mesh.geometry;
      g.instanceCount = count;
      mesh.visible = count > 0;
      for (const name of ["iPlace", "iWay", "iSeed", "iRoom"]) {
        const attribute = g.attributes[name];
        attribute.clearUpdateRanges();
        attribute.addUpdateRange(0, count * 4);
        attribute.needsUpdate = true;
      }
    }
    return true;
  }
  dispose() {
    for (const { mesh } of Object.values(this.kits)) mesh.geometry.dispose();
  }
}
