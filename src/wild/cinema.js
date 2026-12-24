// The cinema is still open. An anglerfish runs it: the light on its rod is a projector, and the wall is the screen.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { fin, rings, through } from "../world/shapes.js";
import { snake } from "../world/furniture.js";
import { fish } from "./school.js";
import { coat, hang, rig, SCREEN } from "./skin.js";
import { clamp, near, on } from "./motion.js";

const GUESTS = 13;
const [BODY, JAW, TAIL, ROD, LENS, REEL, SIDE, WALL, GUEST] = [0, 1, 2, 3, 5, 6, 8, 10, 11];
export const BONES = GUEST + GUESTS * 2;
const S = 1.25;
const SKIN = "#4a3238";
const BRASS = "#b98a3a";
/** From the nose to the tail: [z, half width, up, down, middle]. */
const ROWS = [[1.18, 0.62, 0.2, 0.05, 0.08], [1.12, 0.74, 0.36, 0.08, 0.1], [0.8, 0.92, 0.66, 0.1, 0.1], [0.3, 0.98, 0.84, 0.86, 0.02], [-0.3, 0.84, 0.76, 0.86, 0], [-0.8, 0.52, 0.48, 0.52, 0], [-1.15, 0.22, 0.26, 0.24, 0], [-1.35, 0.12, 0.2, 0.18, 0]];

export function shape(s) {
  const bone = (x, y, z) => [BODY, TAIL, clamp((-0.3 - z) / 0.8)];
  const hide = { bone, gloss: 0.5, grow: 0.16 };
  const spots = (v, c) => (Math.sin(v.x * 9) * Math.sin(v.y * 8 + 1) * Math.sin(v.z * 7) > 0.25 ? c.set("#2b1b22") : v.y < -0.35 ? c.set("#8a6a5e") : c.set(SKIN)).toArray();
  s.add(rings(34, 26, (t, a) => {
    const [z, w, up, down, y] = through(ROWS, t);
    return [Math.cos(a) * w, y + Math.sin(a) * (Math.sin(a) > 0 ? up : down), z];
  }), SKIN, { ...hide, tint: spots });
  for (let i = 0; i < 30; i++) {
    const [t, a] = [0.16 + ((i * 0.7549) % 1) * 0.6, ((i * 0.5698) % 1) * 6.283];
    const [z, w, up, down, y] = through(ROWS, t);
    s.ball(0.035 + (i % 4) * 0.012, "#6d4c4c", { ...hide, at: [Math.cos(a) * w, y + Math.sin(a) * (Math.sin(a) > 0 ? up : down), z] }, 7, 5);
  }
  // A mouth like a letterbox for whales. Inside it is dark red.
  s.add(rings(12, 24, (t, a) => [Math.cos(a) * (0.7 - t * 0.35), 0.02 + Math.sin(a) * (0.16 - t * 0.1), 1.12 - t * 0.9], true), "#3a0d10", { bone: BODY, gloss: 0.7 });
  s.add(rings(16, 24, (t, a) => {
    const z = 0.1 + t * 1.24;
    const w = 0.9 * (1 - Math.max(0, t - 0.45) ** 2 * 1.35);
    return [Math.cos(a) * w * Math.min(1, 0.4 + t * 2), -0.32 + t * 0.13 + Math.sin(a) * (Math.sin(a) > 0 ? 0.16 : 0.44 - t * 0.2) * Math.sin(Math.PI * Math.min(1, 0.25 + t * 0.72)), z];
  }, true), SKIN, { bone: JAW, gloss: 0.5, grow: 0.12, tint: spots });
  for (let i = 0; i < 17; i++) {
    const a = (i / 16 - 0.5) * 2.5;
    const [x, z] = [Math.sin(a) * 0.72, 0.42 + Math.cos(a) * 0.8];
    const long = 0.2 + 0.2 * Math.abs(Math.sin(i * 2.3));
    s.tube(0.004, 0.034, long, "#e9e2cf", { bone: JAW, gloss: 0.9, at: [x, -0.13 + long / 2, z], turn: [0.12, 0, -x * 0.1] }, 6);
    if (i % 2) s.tube(0.03, 0.004, long * 0.8, "#e9e2cf", { bone: BODY, gloss: 0.9, at: [x * 0.96, 0.17 - long * 0.36, z - 0.04], turn: [-0.1, 0, 0] }, 6);
  }
  for (const x of [-1, 1]) {
    s.ball(0.13, "#d8d3a2", { bone: BODY, gloss: 1, glow: 0.15, at: [x * 0.6, 0.53, 0.82] }, 16, 12).ball(0.06, "#050505", { bone: BODY, gloss: 1, at: [x * 0.645, 0.545, 0.925] }, 10, 8);
    s.add(rings(4, 16, (t, a) => [x * 0.6 + Math.cos(a) * (0.15 - t * 0.02), 0.55 + Math.sin(a) * (0.15 - t * 0.02), 0.78 + t * 0.06]), SKIN, { bone: BODY, gloss: 0.4 });
    s.add(fin([[x * 0.86, -0.1, 0.1, x * 0.8, -0.2, -0.3, 0.05], [x * 1.15, -0.2, 0.0, x * 1.12, -0.3, -0.45, 0.03], [x * 1.5, -0.36, -0.2, x * 1.42, -0.42, -0.62, 0.01]], [0, 1], x < 0), "#7a4a48", { bone: SIDE + (x > 0 ? 1 : 0), through: 0.6, gloss: 0.4, wave: -0.03 });
  }
  s.pushed([[-1.2, 0.16], [-1.75, 0.5], [-1.9, 0.12], [-1.86, -0.2], [-1.7, -0.46], [-1.2, -0.14]], 0.05, "#7a4a48", { bone: TAIL, through: 0.6, gloss: 0.4, wave: (x, y, z) => Math.max(0, -z - 1.3) * 0.12 }, 0.018);

  // The projector on its back: two reels, a lamp house, and the film that runs through its forehead.
  s.box(0.34, 0.3, 0.62, "#23282b", { bone: BODY, gloss: 0.6, grow: 0.2, at: [0, 0.9, 0.22] }).box(0.37, 0.05, 0.66, BRASS, { bone: BODY, gloss: 1, at: [0, 0.76, 0.22] });
  for (let i = 0; i < 4; i++) s.box(0.35, 0.02, 0.06, "#0b0d0e", { bone: BODY, at: [0, 0.96, 0.02 + i * 0.13] });
  [[0.5, 0], [0.42, 1]].forEach(([r, i]) => {
    const b = { bone: REEL + i, gloss: 1, grow: 0.12 };
    for (const x of [-0.075, 0.075]) {
      s.ring(r, 0.026, "#8f9691", { ...b, at: [x, 0, 0], turn: [0, Math.PI / 2, 0] }, 7, 34);
      for (let k = 0; k < 5; k++) s.box(0.014, r * 0.95, 0.1, "#8f9691", { ...b, at: [x, Math.cos(k * 1.2566) * r * 0.5, Math.sin(k * 1.2566) * r * 0.5], turn: [k * 1.2566, 0, 0] });
    }
    s.tube(r * 0.72, r * 0.72, 0.12, "#17120f", { ...b, gloss: 0.7, turn: [0, 0, Math.PI / 2] }, 30).tube(0.07, 0.07, 0.2, BRASS, { ...b, turn: [0, 0, Math.PI / 2] }, 12);
  });
  s.bent([[0, 1.62, 0.62], [0, 1.3, 0.72], [0, 1.0, 0.6]], 0.02, "#17120f", { bone: BODY }, 8, 5).bent([[0, 0.98, -0.1], [0, 1.1, -0.34], [0, 1.24, -0.5]], 0.02, "#17120f", { bone: BODY }, 8, 5);
  for (const [y, z] of [[1.24, 0.42], [1.13, -0.3]]) s.box(0.05, 0.7, 0.07, "#23282b", { bone: BODY, gloss: 0.6, at: [0, y, z], turn: [z > 0 ? 0.24 : -0.38, 0, 0] });
  // The rod, and at its end the lens.
  const rod = (x, y, z) => [ROD, ROD + 1, clamp((z - 0.9) / 0.7)];
  s.add(snake([[0, 0.72, 0.86], [0, 1.25, 1.1], [0, 1.42, 1.6], [0, 1.18, 2.02]], (v) => 0.055 * (1 - v * 0.55), 26, 8), SKIN, { bone: rod, gloss: 0.5 });
  s.turned([[0.001, -0.26], [0.12, -0.26], [0.15, -0.2], [0.15, 0.08], [0.18, 0.1], [0.18, 0.2], [0.15, 0.22], [0.13, 0.3], [0.17, 0.32], [0.17, 0.4], [0.13, 0.4], [0.12, 0.34]], BRASS, { bone: LENS, gloss: 1, turn: [Math.PI / 2, 0, 0] }, 24).ball(0.125, [0.95, 0.97, 1], { bone: LENS, glow: 5, at: [0, 0, 0.33], size: [1, 1, 0.4] }, 16, 10);

  // One screen, as large as the wall allows, with a wooden frame.
  s.add(new THREE.PlaneGeometry(1, 0.72).translate(0.5, 0.36, 0), "#ffffff", { bone: WALL, kind: SCREEN });
  const wood = { bone: WALL, gloss: 0.3, grow: 0.35 };
  s.box(1.04, 0.02, 0.022, "#3d2a1c", { ...wood, at: [0.5, 0.73, -0.004] }).box(1.04, 0.02, 0.022, "#3d2a1c", { ...wood, at: [0.5, -0.01, -0.004] }).box(1, 0.72, 0.006, "#6f6a5c", { ...wood, at: [0.5, 0.36, -0.006] });
  for (const x of [-0.01, 1.01]) s.box(0.02, 1.02, 0.022, "#3d2a1c", { ...wood, at: [x, 0.23, -0.004] });
  // And everybody who has nothing better to do tonight.
  const colors = [["#5f8f9c", "#dfe6d6"], ["#b5673a", "#f0dcb8"], ["#7d6aa0", "#e6dcea"], ["#8f9a4a", "#edebc8"], ["#a34a52", "#f0d2cc"]];
  for (let i = 0; i < GUESTS; i++) fish(s, GUEST + i * 2, ...colors[(i * 3) % 5], { guest: true, corn: i % 5 === 1 });
}

const V = Array.from({ length: 8 }, () => new THREE.Vector3());
const SLICES = 9;

/** The light between the lens and the wall: thin sheets, one behind the other, with dust in them. */
function makeBeam() {
  const at = [];
  const uv = [];
  for (const across of [0, 1])
    for (let i = 0; i < SLICES; i++) {
      const k = i / (SLICES - 1);
      for (const [far, side] of [[0, 0], [1, 0], [1, 1]]) at.push(far, across ? k : side, across ? side : k), uv.push(across, k);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute("aSlice", new THREE.Float32BufferAttribute(uv, 2));
  const own = { uFilmLens: { value: new THREE.Vector3() }, uFilmLow: { value: new THREE.Vector3() }, uFilmRight: { value: new THREE.Vector3() }, uFilmHigh: { value: 1 }, uFilmOn: { value: 0 } };
  const material = new THREE.ShaderMaterial({
    uniforms: uniformsWith(own),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
attribute vec2 aSlice; uniform vec3 uFilmLens, uFilmLow, uFilmRight; uniform float uFilmHigh; varying vec3 vPos; varying float vFar, vSlice;
void main(){ vec3 end=uFilmLow+uFilmRight*position.y+vec3(0.,uFilmHigh*position.z,0.); vPos=mix(uFilmLens,end,position.x); vFar=position.x; vSlice=aSlice.x*7.+aSlice.y; gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.); }`,
    fragmentShader: /* glsl */ `
${waterGlsl}
uniform float uFilmOn; varying vec3 vPos; varying float vFar, vSlice;
void main(){
  float dust=noise4(vPos.xy*.55+vPos.z*.4+vec2(uTime*.02,-uTime*.03)).r, beat=.8+.2*noise4(vec2(uTime*.9,vSlice)).g, slow=.55+.45*sin(uTime*.7+vSlice*9.);
  float a=(1.-vFar*.72)*smoothstep(0.,.05,vFar)*(.35+dust)*beat*slow/(1.+vFar*2.4);
  gl_FragColor=vec4(vec3(.62,.72,.80)*a*uFilmOn*.34*exp(-length(vPos-uCam)*uFog),1.);
}`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 3;
  return { mesh, own };
}
let beam = null;

export class Cinema {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.film;
    beam ??= makeBeam();
    this.extra = beam.mesh;
    const { x, z, nx, nz, room, high } = den;
    const ground = Math.max(wild.ground(x + nx * 1.5, z + nz * 1.5), wild.ground(x + nx * 5, z + nz * 5));
    this.wide = clamp((high - 1.5) / 0.72, 3.4, 6.2);
    this.yaw = Math.atan2(nx, nz);
    this.right = new THREE.Vector3(nz, 0, -nx);
    this.low = new THREE.Vector3(x + nx * 0.62, ground + clamp(high - 0.4 - this.wide * 0.72, 0.9, 1.7), z + nz * 0.62).addScaledVector(this.right, -this.wide / 2);
    const back = Math.min(room - 1.5, 11);
    this.seat = new THREE.Vector3(x + nx * back, wild.ground(x + nx * back, z + nz * back) + 2.7, z + nz * back);
    this.at = this.seat.clone();
    this.front = new THREE.Vector3(-nx, 0, -nz);
    this.size = 2;
    this.meet = 26;
    this.guests = Array.from({ length: GUESTS }, (_, i) => {
      const row = i % 3;
      const off = ((i - 6) / 6) * (2.6 + row * 0.5) + (row - 1) * 0.2;
      const far = 3.4 + row * 1.35;
      const [gx, gz] = [x + nx * far + this.right.x * off, z + nz * far + this.right.z * off];
      return { x: gx, y: wild.ground(gx, gz) + 0.75 + row * 0.3, z: gz, yaw: this.yaw + Math.PI, late: (i * 0.618) % 1 };
    });
    this.shade = 0;
  }
  update(dt, time, see) {
    const { first, wild, seat, low, right, wide, den, at } = this;
    const { p } = see;
    const far = at.distanceTo(p);
    if (far > 130) return false;
    const { shade, reel } = coat();
    reel.value = time % 990;
    const lit = 0.93 + Math.sin(time * 1.7) * 0.05;
    const yaw = this.yaw + Math.PI;
    const tail = Math.sin(time * 1.8);
    at.set(seat.x, seat.y + Math.sin(time * 0.9) * 0.14, seat.z);
    const body = hang(null, at.x, at.y, at.z, Math.sin(time * 0.6) * 0.03, yaw + Math.sin(time * 0.43) * 0.05, 0, S);
    rig.put(first + BODY, body);
    rig.put(first + JAW, hang(body, 0, -0.2, 0.1, 0.1 + Math.sin(time * 0.9) * 0.05, 0, 0), 0, -0.2, 0.1);
    rig.put(first + TAIL, hang(body, 0, 0, -0.5, 0, tail * 0.3, 0), 0, 0, -0.5);
    for (const i of [0, 1]) {
      const x = i ? 1 : -1;
      rig.put(first + SIDE + i, hang(body, x * 0.84, -0.15, -0.1, Math.sin(time * 2.2 + i) * 0.2, 0, x * (Math.sin(time * 2.2) * 0.3 - 0.1)), x * 0.84, -0.15, -0.1);
      rig.put(first + REEL + i, hang(body, 0, i ? 1.5 : 1.75, i ? -0.52 : 0.5, time * (i ? 1.5 : 1.25), 0, 0));
    }
    const rod = hang(body, 0, 0.72, 0.86, Math.sin(time * 0.8) * 0.02, 0, 0);
    rig.put(first + ROD, rod, 0, 0.72, 0.86);
    rig.put(first + ROD + 1, rod, 0, 0.72, 0.86);
    // Whatever the fish does: the lens always looks at the middle of the wall.
    const lens = on(rod, 0, 1.18 - 0.72, 2.04 - 0.86, V[0]);
    const middle = V[1].copy(low).addScaledVector(right, wide / 2).setY(low.y + wide * 0.36);
    const way = V[2].subVectors(middle, lens);
    rig.put(first + LENS, hang(null, lens.x, lens.y, lens.z, -Math.atan2(way.y, Math.hypot(way.x, way.z)), Math.atan2(way.x, way.z), 0, S));
    rig.light(first + LENS, 0.9 + Math.sin(time * 1.7) * 0.1);
    rig.put(first + WALL, hang(null, low.x, low.y, low.z, 0, this.yaw, 0, wide));
    rig.light(first + WALL, lit);

    // A boat between the lens and the wall is part of the film.
    const { nx, nz } = den;
    const glass = V[3].copy(lens).addScaledVector(way.normalize(), 0.5);
    const [a, b] = [(low.x - glass.x) * nx + (low.z - glass.z) * nz, (p.x - glass.x) * nx + (p.z - glass.z) * nz];
    let on1 = 0;
    if (b < -0.6 && a / b >= 1) {
      const t = a / b;
      const hit = V[4].subVectors(p, glass).multiplyScalar(t).add(glass);
      const u = hit.sub(low).dot(right) / wide;
      const v = hit.y / wide;
      shade.set(u, v, Math.min(0.6, (1.5 * t) / wide), 0);
      on1 = u > -0.25 && u < 1.25 && v > -0.3 && v < 1 ? 1 : 0;
    }
    this.shade = near(this.shade, on1, 9, dt);
    shade.w = this.shade;
    if (on1 && see.playing) {
      this.stands = (this.stands ?? 0) + dt;
      if (this.stands > 0.8) wild.say("shadow");
    }
    const { own } = beam;
    own.uFilmLens.value.copy(glass);
    own.uFilmLow.value.copy(low);
    own.uFilmRight.value.copy(right).multiplyScalar(wide);
    own.uFilmHigh.value = wide * 0.72;
    own.uFilmOn.value = lit;

    // The guests look at the film, or at whoever is standing in it.
    this.guests.forEach((one, i) => {
      const wag = Math.sin(time * (2.6 + one.late) + i * 2);
      const rude = this.shade > 0.5 || (far < 9 && see.v.length() > 5);
      const want = rude ? Math.atan2(p.x - one.x, p.z - one.z) : yaw + Math.sin(time * 0.3 + i * 1.9) * 0.16;
      one.yaw += Math.atan2(Math.sin(want - one.yaw), Math.cos(want - one.yaw)) * (1 - Math.exp(-dt * (2 + one.late * 3)));
      const m = hang(null, one.x, one.y + Math.sin(time * 1.1 + one.late * 6.28) * 0.07, one.z, rude ? -0.12 : -0.2, one.yaw + wag * 0.03, 0, 1.15 + one.late * 0.35);
      rig.put(first + GUEST + i * 2, m);
      rig.put(first + GUEST + i * 2 + 1, hang(m, 0, 0, -0.02, 0, wag * 0.22, 0), 0, 0, -0.02);
    });
    this.lens = (this.lens ?? new THREE.Vector3()).copy(glass);
    this.middle = (this.middle ?? new THREE.Vector3()).copy(middle);
    return true;
  }
  lights(add) {
    const { middle, lens, den } = this;
    if (!middle) return;
    add(middle.x + den.nx * 2.2, middle.y, middle.z + den.nz * 2.2, 14, 0.85, 0.95, 1.1);
    add(lens.x, lens.y + 0.3, lens.z, 7, 0.7, 0.74, 0.8);
  }
  portrait() {
    // From behind the last row: the fish, the light and the film in one picture.
    const mid = this.at.clone().lerp(this.middle ?? this.at, 0.3);
    return { at: mid, front: this.front.clone().negate(), far: 11.8, turn: 0.95, high: 0.9, light: 1.4 };
  }
}
