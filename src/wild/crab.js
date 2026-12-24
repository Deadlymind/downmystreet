// The crab at the supermarket. Other hermit crabs take a snail shell; this one found a shopping trolley.
import * as THREE from "../../vendor/three.module.min.js";
import { snake } from "../world/furniture.js";
import { between, hang, rig } from "./skin.js";
import { clamp, knee, mix, near, on, smooth, turn } from "./motion.js";

const [BODY, CART, EYE, ARM, LEG, CAN] = [0, 1, 2, 4, 12, 28];
export const BONES = 29;
/** How large it has grown on everything it found. */
const S = 1.55;
const [THIGH, SHIN] = [0.66, 0.92];
const [UPPER, FORE, HAND] = [0.36, 0.34, 0.74];
/** How high it lifts the trolley when it walks. */
const LIFT = 0.36;
const SHELL = "#b8431b";
const PALE = "#e2a56b";
const WIRE = "#9fa9a8";
const UP = new THREE.Vector3(0, 1, 0);
const LONG = { turn: [Math.PI / 2, 0, 0] };
const HIPS = Array.from({ length: 8 }, (_, i) => {
  const [side, k] = [i % 2 ? 1 : -1, i >> 1];
  return { side, k, hip: [side * 0.36, 0.27, 0.5 - k * 0.2], foot: [side * (1.02 + (k === 1 || k === 2 ? 0.16 : 0)), 0, 0.98 - k * 0.55] };
});

export function shape(s) {
  // Itself: a flat body that just fits in below the basket.
  s.ball(1, SHELL, { bone: BODY, gloss: 0.7, grow: 0.25, at: [0, 0.3, 0.24], size: [0.47, 0.2, 0.54] }, 28, 16);
  s.ball(1, PALE, { bone: BODY, gloss: 0.5, at: [0, 0.255, 0.25], size: [0.43, 0.17, 0.5] }, 24, 12);
  for (let i = 0; i < 26; i++) {
    const [a, r] = [i * 2.4, Math.sqrt((i + 0.5) / 26)];
    s.ball(0.022 + (i % 3) * 0.008, "#8d2a10", { bone: BODY, gloss: 0.7, at: [Math.sin(a) * r * 0.42, 0.3 + Math.sqrt(Math.max(0, 1 - r * r)) * 0.198, 0.24 + Math.cos(a) * r * 0.48] }, 7, 5);
  }
  for (const x of [-0.12, -0.05, 0.05, 0.12]) s.add(snake([[x, 0.3, 0.75], [x * 1.3, 0.2, 0.84], [x * 1.1, 0.1, 0.8]], (v) => 0.024 * (1 - v * 0.7), 8, 6), PALE, { bone: BODY, gloss: 0.5, wave: -0.012 });
  for (const x of [-1, 1]) s.add(snake([[x * 0.2, 0.36, 0.72], [x * 0.42, 0.62, 1.0], [x * 0.7, 0.66, 1.3], [x * 0.95, 0.5, 1.5]], (v) => 0.017 * (1 - v * 0.8), 16, 5), "#d9693a", { bone: BODY, gloss: 0.5, wave: (px, py, pz) => -Math.max(0, pz - 0.8) * 0.08 });
  for (const i of [0, 1]) {
    s.tube(0.04, 0.055, 0.34, SHELL, { bone: EYE + i, gloss: 0.6, at: [0, 0.17, 0] }, 10).ball(0.105, "#f3e6c4", { bone: EYE + i, gloss: 0.9, at: [0, 0.4, 0] }, 16, 12).ball(0.062, "#050607", { bone: EYE + i, gloss: 1, at: [0, 0.405, 0.062] }, 14, 10);
    s.ball(0.112, SHELL, { bone: EYE + i, gloss: 0.6, at: [0, 0.425, -0.022], size: [1, 0.9, 1] }, 14, 10);
  }
  // Claws: the right one is for cans, the left one for everything that breaks.
  for (const i of [0, 1]) {
    const [b, k] = [ARM + i * 4, i ? 1.22 : 0.92];
    s.turned([[0.001, -0.02], [0.075, 0], [0.09, 0.12], [0.105, 0.28], [0.085, UPPER], [0.001, UPPER + 0.05]].map(([x, y]) => [x * k, y]), SHELL, { bone: b, gloss: 0.45, grow: 0.2, ...LONG }, 12);
    s.turned([[0.001, -0.03], [0.09, 0], [0.12, 0.12], [0.115, 0.24], [0.085, FORE], [0.001, FORE + 0.05]].map(([x, y]) => [x * k, y]), SHELL, { bone: b + 1, gloss: 0.45, grow: 0.2, ...LONG }, 12);
    s.ball(0.2, SHELL, { bone: b + 2, gloss: 0.55, grow: 0.22, at: [0, 0, 0.23 * k], size: [0.72 * k, 1.02 * k, 1.25 * k] }, 20, 14);
    for (let n = 0; n < 7; n++) s.ball(0.022 * k, "#8d2a10", { bone: b + 2, gloss: 0.7, at: [Math.sin(n * 2.1) * 0.1 * k, (0.12 + Math.cos(n * 1.3) * 0.055) * k, (0.12 + n * 0.035) * k] }, 6, 5);
    // The lower finger is part of the hand, the upper one opens.
    s.add(snake([[0, -0.1, 0.34], [0, -0.17, 0.5], [0, -0.13, 0.66], [0, -0.02, 0.76]].map((p) => p.map((v) => v * k)), (v) => (0.085 * (1 - v) ** 0.7 + 0.008) * k, 14, 9), PALE, { bone: b + 2, gloss: 0.8 });
    s.add(snake([[0, 0, 0], [0, 0.09, 0.14], [0, 0.07, 0.3], [0, -0.05, 0.41]].map((p) => p.map((v) => v * k)), (v) => (0.08 * (1 - v) ** 0.7 + 0.008) * k, 14, 9), SHELL, { bone: b + 3, gloss: 0.8 });
    for (let n = 0; n < 4; n++) s.ball(0.024 * k, "#f3e6c4", { bone: b + 2, gloss: 0.8, at: [0, (-0.105 + n * 0.012) * k, (0.42 + n * 0.07) * k] }, 7, 5).ball(0.022 * k, "#f3e6c4", { bone: b + 3, gloss: 0.8, at: [0, (0.03 - n * 0.014) * k, (0.12 + n * 0.066) * k] }, 7, 5);
  }
  HIPS.forEach((_, i) => {
    const b = LEG + i * 2;
    s.turned([[0.001, -0.03], [0.07, 0], [0.095, 0.2], [0.08, 0.46], [0.062, THIGH], [0.001, THIGH + 0.05]], SHELL, { bone: b, gloss: 0.45, grow: 0.2, ...LONG, size: [0.75, 1, 1.15] }, 10);
    s.ring(0.075, 0.018, PALE, { bone: b, gloss: 0.6, at: [0, 0, 0.5], size: [0.8, 1.15, 1] }, 5, 12);
    s.turned([[0.001, -0.02], [0.062, 0.02], [0.068, 0.16], [0.05, 0.42], [0.028, 0.72], [0.004, SHIN]], SHELL, { bone: b + 1, gloss: 0.45, grow: 0.2, ...LONG }, 9);
    s.turned([[0.031, 0.7], [0.02, 0.8], [0.001, SHIN + 0.01]], "#2a0d08", { bone: b + 1, gloss: 0.8, ...LONG }, 9);
  });

  // The trolley. All of it is wire, so one can see what has been bought.
  const steel = { bone: CART, gloss: 1, grow: 0.45 };
  const wire = (a, b, r = 0.012) => s.bent([a, b], r, WIRE, steel, 1, 5);
  const basket = (t, h) => [mix(0.4, 0.31, t), mix(mix(0.5, 0.58, t), mix(1.0, 0.93, t), h), mix(-0.56, 0.78, t)];
  for (const x of [-1, 1]) {
    for (let i = 0; i <= 14; i++) {
      const [a, b] = [basket(i / 14, 0), basket(i / 14, 1)];
      wire([x * a[0], a[1], a[2]], [x * b[0], b[1], b[2]]);
    }
    for (let h = 0; h <= 5; h++) {
      const [a, b] = [basket(0, h / 5), basket(1, h / 5)];
      wire([x * a[0], a[1], a[2]], [x * b[0], b[1], b[2]], h === 5 ? 0.024 : 0.012);
    }
    // The frame below, and what is left of the wheels.
    s.bent([[x * 0.4, 1.12, -0.74], [x * 0.4, 1.04, -0.6], [x * 0.4, 0.55, -0.52], [x * 0.39, 0.18, -0.55], [x * 0.37, 0.13, -0.4], [x * 0.33, 0.13, 0.3], [x * 0.3, 0.13, 0.74]], 0.024, WIRE, steel, 30, 7);
    for (const [px, pz] of [[0.39, -0.52], [0.3, 0.72]]) {
      s.box(0.07, 0.09, 0.08, "#4c5654", { ...steel, at: [x * px, 0.1, pz] });
      s.tube(0.062, 0.062, 0.035, "#1c1c1b", { bone: CART, gloss: 0.4, grow: 0.5, at: [x * px, 0.062, pz], turn: [0, 0, Math.PI / 2] }, 14);
    }
  }
  for (let h = 0; h <= 5; h++) {
    const [a, b] = [basket(0, h / 5), basket(1, h / 5)];
    wire([-a[0], a[1], a[2]], [a[0], a[1], a[2]], h === 5 ? 0.024 : 0.012);
    wire([-b[0], b[1], b[2]], [b[0], b[1], b[2]], h === 5 ? 0.024 : 0.012);
  }
  for (let i = 1; i < 8; i++) {
    const x = i / 4 - 1;
    const [a, b, c, d] = [basket(0, 0), basket(0, 1), basket(1, 0), basket(1, 1)];
    wire([x * a[0], a[1], a[2]], [x * b[0], b[1], b[2]]);
    wire([x * c[0], c[1], c[2]], [x * d[0], d[1], d[2]]);
    wire([x * a[0], a[1], a[2]], [x * c[0], c[1], c[2]]);
  }
  for (let i = 1; i < 10; i++) {
    const [w, y, z] = basket(i / 10, 0);
    wire([-w, y, z], [w, y, z]);
  }
  s.tube(0.034, 0.034, 0.84, "#c31f22", { bone: CART, gloss: 0.8, grow: 0.15, at: [0, 1.12, -0.74], turn: [0, 0, Math.PI / 2] }, 12);
  for (const x of [-1, 1]) s.tube(0.043, 0.043, 0.06, "#20262a", { bone: CART, gloss: 0.6, at: [x * 0.41, 1.12, -0.74], turn: [0, 0, Math.PI / 2] }, 12);
  s.box(0.24, 0.15, 0.02, "#efe9d6", { bone: CART, gloss: 0.5, grow: 0.3, at: [0, 1.07, -0.71], turn: [-0.5, 0, 0] }).box(0.2, 0.035, 0.024, "#c31f22", { bone: CART, at: [0, 1.09, -0.715], turn: [-0.5, 0, 0] });

  // The shopping of three hundred years.
  const buy = { bone: CART, gloss: 0.5, grow: 0.3 };
  const cone = { ...buy, turn: [0.16, 0, 0.14] };
  const put = (x, y, z) => ({ at: [x, y, z] });
  s.tube(0.03, 0.14, 0.56, "#e2561a", { ...cone, ...put(-0.17, 0.88, -0.26) }, 18).tube(0.072, 0.098, 0.12, "#f1ead8", { ...cone, ...put(-0.18, 0.92, -0.255) }, 18).box(0.34, 0.03, 0.34, "#e2561a", { ...cone, ...put(-0.13, 0.62, -0.3) });
  // A garden gnome that enjoys the ride.
  s.turned([[0.001, 0], [0.12, 0], [0.13, 0.08], [0.1, 0.22], [0.07, 0.29], [0.001, 0.3]], "#2c5b9e", { ...buy, ...put(0.17, 0.6, -0.14) }, 16).ball(0.082, "#e8b08a", { ...buy, ...put(0.17, 0.95, -0.13) }, 14, 10).turned([[0.105, 0], [0.09, 0.05], [0.045, 0.2], [0.001, 0.34]], "#d2231f", { ...buy, at: [0.17, 0.985, -0.14], turn: [-0.12, 0, 0] }, 16);
  s.ball(0.085, "#f3efe2", { ...buy, at: [0.17, 0.89, -0.09], size: [0.9, 1.15, 0.7] }, 14, 10).ball(0.02, "#d98a68", { ...buy, ...put(0.17, 0.955, -0.045) }, 8, 6);
  for (const x of [-1, 1]) s.ball(0.012, "#0a0a0a", { bone: CART, gloss: 1, at: [0.17 + x * 0.03, 0.98, -0.055] }, 7, 5);
  // Tins, a bottle, an umbrella, a duck and an alarm clock.
  for (const [x, y, z, c] of [[-0.18, 0.68, 0.5, "#c8342b"], [-0.06, 0.68, 0.58, "#e8b43a"], [0.05, 0.68, 0.46, "#3d7c4a"], [-0.12, 0.81, 0.54, "#4d87b8"], [0.0, 0.81, 0.53, "#c8342b"]]) s.tube(0.055, 0.055, 0.125, c, { ...buy, gloss: 0.8, ...put(x, y, z) }, 14).tube(0.058, 0.058, 0.012, "#c9ccc8", { ...buy, gloss: 1, ...put(x, y + 0.06, z) }, 14);
  s.turned([[0.001, 0], [0.06, 0], [0.064, 0.05], [0.062, 0.26], [0.024, 0.36], [0.022, 0.46], [0.028, 0.47]], "#1f7a4d", { ...buy, gloss: 1, grow: 0.05, through: 0.9, at: [0.2, 0.64, 0.22], turn: [-0.25, 0, -0.2] }, 14);
  s.turned([[0.004, 0], [0.05, 0.05], [0.062, 0.3], [0.03, 0.62], [0.012, 0.66]], "#7a2f8f", { ...buy, at: [-0.3, 0.62, 0.12], turn: [-0.28, 0, 0.16] }, 12).bent([[-0.4, 1.24, -0.07], [-0.425, 1.42, -0.12], [-0.43, 1.5, -0.1], [-0.43, 1.5, -0.03], [-0.42, 1.44, 0]], 0.014, "#8a5a2c", buy, 14, 6);
  s.ball(0.1, "#f2c51f", { ...buy, gloss: 0.8, grow: 0.05, at: [0.16, 0.92, 0.6], size: [0.85, 0.72, 1.1] }, 16, 12).ball(0.064, "#f2c51f", { ...buy, gloss: 0.8, grow: 0, ...put(0.16, 1.03, 0.655) }, 14, 10).tube(0.008, 0.028, 0.05, "#e2641a", { ...buy, grow: 0, at: [0.16, 1.02, 0.73], turn: [Math.PI / 2, 0, 0], size: [1.2, 1, 0.6] }, 10);
  s.tube(0.09, 0.09, 0.05, "#b98a3a", { ...buy, gloss: 1, at: [0.02, 0.76, 0.14], turn: [Math.PI / 2 - 0.3, 0, 0.1] }, 20).tube(0.078, 0.078, 0.056, "#f4efe0", { ...buy, grow: 0, at: [0.02, 0.761, 0.143], turn: [Math.PI / 2 - 0.3, 0, 0.1] }, 20);
  // The tin it is just picking up.
  s.tube(0.07, 0.07, 0.16, "#d8a02c", { bone: CAN, gloss: 0.8, grow: 0.3 }, 14).tube(0.073, 0.073, 0.014, "#c9ccc8", { bone: CAN, gloss: 1, at: [0, 0.078, 0] }, 14).tube(0.073, 0.073, 0.014, "#c9ccc8", { bone: CAN, gloss: 1, at: [0, -0.078, 0] }, 14);
}

const V = Array.from({ length: 12 }, () => new THREE.Vector3());

export class Crab {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.shopper;
    const [[x, z], [nx, nz]] = den.walk;
    this.p = new THREE.Vector3(x, wild.ground(x, z), z);
    this.yaw = Math.atan2(nx - x, nz - z);
    this.speed = 0;
    this.stop = 0;
    this.way = 1;
    this.pause = 3;
    this.job = -1;
    this.low = 0;
    this.scared = 0;
    this.feet = HIPS.map(() => ({ at: new THREE.Vector3(0, -99, 0), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 }));
    this.can = { p: new THREE.Vector3(), t: 9 };
    this.at = this.p.clone();
    this.front = new THREE.Vector3(0, 0, 1);
    this.size = 2;
    this.meet = 21;
    // targets[0] is the photo at the front door; the others come in the order of the map.
    this.cargo = den.find >= 0 ? wild.game.targets[den.find + 1] : null;
    this.reach = [0, 0].map(() => new THREE.Vector3(0, 0.3, 1));
    this.open = [0.2, 0.2];
  }
  update(dt, time, see) {
    const { wild, first, p, den, feet } = this;
    const far = Math.hypot(see.p.x - p.x, see.p.y - p.y, see.p.z - p.z);
    if (far > 135) return false;
    // It would rather be taken for an old trolley than talk to anybody.
    const loud = see.ping < 2 && Math.abs(see.ping * 78 - far) < 12;
    const rush = far < 9 && see.v.length() > 4.6;
    const bus = see.bus.bus?.mesh.visible && see.bus.bus.head.distanceTo(p) < 24;
    if ((loud && far < 45) || rush || bus) {
      if (this.scared <= 0) wild.sound.rattle(wild.loud(p, 60));
      this.scared = bus ? 4 : 5.5;
    }
    this.scared = Math.max(0, this.scared - dt);
    this.low = near(this.low, this.scared > 0 ? 1 : 0, this.scared > 0 ? 9 : 2.2, dt);
    const { low } = this;

    // From stop to stop, and back again.
    const [tx, tz] = den.walk[this.stop];
    const left = Math.hypot(tx - p.x, tz - p.z);
    let want = 0;
    if (this.pause > 0) {
      this.pause -= dt;
      if (this.pause <= 0) {
        if (this.stop + this.way < 0 || this.stop + this.way >= den.walk.length) this.way = -this.way;
        this.stop += this.way;
      }
    } else if (left < 0.5) {
      this.pause = 5.5 + Math.random() * 3;
      this.job = 0;
    } else {
      const yaw = Math.atan2(tx - p.x, tz - p.z);
      const off = Math.abs(Math.atan2(Math.sin(yaw - this.yaw), Math.cos(yaw - this.yaw)));
      if (low < 0.3) this.yaw = turn(this.yaw, yaw, 1.7, dt);
      want = low < 0.2 ? 1.5 * clamp(1.3 - off) * clamp(left, 0.35, 1) : 0;
    }
    this.speed = near(this.speed, want, 5, dt);
    p.x += Math.sin(this.yaw) * this.speed * dt;
    p.z += Math.cos(this.yaw) * this.speed * dt;
    const ground = wild.ground(p.x, p.z);
    p.y = near(p.y, ground, 6, dt);

    // The body sways over the feet. Low down, the wheels stand on the ground and nothing else is to be seen.
    const lift = LIFT * (1 - low) * S;
    // And the rest of it goes into the sand.
    const sink = 0.3 * low;
    const ahead = 0.9 * S;
    const tilt = clamp((ground - wild.ground(p.x + Math.sin(this.yaw) * ahead, p.z + Math.cos(this.yaw) * ahead)) / ahead, -0.4, 0.4);
    const go = this.speed / 1.5;
    const body = hang(null, p.x, p.y + lift - sink * S + Math.sin(time * 1.9) * 0.02 * (1 - low) + Math.abs(Math.sin(time * 6.3)) * 0.035 * go, p.z, tilt + Math.sin(time * 6.3) * 0.02 * go, this.yaw, Math.sin(time * 3.15) * 0.05 * go * (1 - low), S);
    rig.put(first + BODY, body);
    rig.put(first + CART, hang(body, 0, sink + 0.012 * go * Math.sin(time * 12.6), 0, 0, 0, Math.sin(time * 3.15 + 0.7) * 0.035 * go + Math.sin(time * 1.1) * 0.012 * (1 - low)));

    // Eyes on stalks, one of them always a little late.
    const look = Math.atan2(see.eye.x - p.x, see.eye.z - p.z) - this.yaw;
    const turned = clamp(Math.atan2(Math.sin(look), Math.cos(look)), -1.9, 1.9) * smooth(26, 14, far);
    for (const i of [0, 1]) {
      const x = i ? 0.13 : -0.13;
      const blink = Math.sin(time * 0.9 + i * 1.7) > 0.985 ? 0.5 : 0;
      const out = 1 - Math.max(low * (Math.sin(time * 1.3) > 0.2 && this.scared < 3 && i ? 0.45 : 1), blink);
      rig.put(first + EYE + i, hang(body, x, 0.4 - (1 - out) * 0.36, 0.72 - (1 - out) * 0.1, 0.18 + Math.sin(time * 1.4 + i) * 0.06, turned * (i ? 1 : 0.86) + Math.sin(time * 0.7 + i * 2) * 0.2, (i ? -1 : 1) * 0.22, 0.4 + 0.6 * out));
    }

    // Legs: a foot stays where it is until the body has gone too far.
    let busy = 0;
    for (const foot of feet) if (foot.t < 1) busy++;
    const shrink = 1 - 0.68 * low;
    HIPS.forEach(({ hip, foot, side, k }, i) => {
      const b = first + LEG + i * 2;
      const one = feet[i];
      const rest = on(body, foot[0] * (1 - 0.72 * low), 0, mix(foot[2], 0.24 + (foot[2] - 0.24) * 0.5, low), V[0]);
      rest.x += Math.sin(this.yaw) * this.speed * 0.26;
      rest.z += Math.cos(this.yaw) * this.speed * 0.26;
      rest.y = wild.ground(rest.x, rest.z) + 0.02;
      const off = one.at.distanceTo(rest);
      if (off > 6) one.at.copy(rest);
      else if (one.t >= 1 && off > (0.42 - 0.12 * low) * S * 0.62 && (busy < 4 || low > 0.4) && ((i + k) % 2 === this.beat || busy === 0)) {
        one.from.copy(one.at);
        one.to.copy(rest).addScaledVector(V[1].subVectors(rest, one.at), 0.3);
        one.to.y = wild.ground(one.to.x, one.to.z) + 0.02;
        one.t = 0;
        busy++;
      }
      if (one.t < 1) {
        one.t = Math.min(1, one.t + dt / 0.2);
        one.at.lerpVectors(one.from, one.to, smooth(0, 1, one.t));
        one.at.y += Math.sin(one.t * Math.PI) * 0.28 * S;
        if (one.t >= 1 && far < 26) wild.sound.foot(wild.loud(p, 26));
      }
      const root = on(body, hip[0] * (1 - 0.35 * low), hip[1], hip[2], V[2]);
      const out = V[3].set(side * Math.cos(this.yaw) * 0.5, 1.2, -side * Math.sin(this.yaw) * 0.5);
      const mid = knee(root, one.at, THIGH * S * shrink, SHIN * S * shrink, out, V[4]);
      rig.put(b, between(root, mid, UP, THIGH, S * (1 - 0.4 * low)));
      rig.put(b + 1, between(mid, one.at, UP, SHIN, S * (1 - 0.4 * low)));
    });
    this.beat = Math.floor(time * 4.4) % 2;

    // Shopping: down to the ground, up over the edge, and in.
    let grab = 0;
    if (this.job >= 0) {
      this.job += dt / 3.6;
      if (this.job >= 1 || low > 0.4) this.job = -1;
      else grab = this.job;
    }
    for (const i of [0, 1]) {
      const side = i ? 1 : -1;
      const b = first + ARM + i * 4;
      const goal = V[5].set(side * (0.44 + Math.sin(time * 1.1 + i * 2) * 0.03), 0.22 + Math.sin(time * 1.6 + i * 1.3) * 0.045, 1.0);
      const aim = V[6].set(-side * 0.42, 0.12, 1);
      let open = 0.24 + Math.max(0, Math.sin(time * 1.15 + i * 2.2)) * 0.34;
      if (i && grab > 0) {
        const t = grab;
        const [a, c, d] = [smooth(0, 0.22, t) * (1 - smooth(0.34, 0.56, t)), smooth(0.36, 0.6, t) * (1 - smooth(0.82, 1, t)), smooth(0.22, 0.3, t) * (1 - smooth(0.68, 0.72, t))];
        goal.lerp(V[7].set(0.24, -0.02, 0.98), a).lerp(V[7].set(0.42, 0.92, 0.62), c);
        aim.lerp(V[7].set(-0.1, -0.75, 0.62), a).lerp(V[7].set(-0.62, 0.1, -0.72), c);
        open = mix(0.6, 0.14, d);
      }
      goal.lerp(V[7].set(side * 0.2, 0.26, 0.66), low);
      this.reach[i].lerp(goal, 1 - Math.exp(-dt * 9));
      this.open[i] = near(this.open[i], low > 0.4 ? 0.05 : open, 12, dt);
      const [shoulder, wrist] = [on(body, side * 0.3, 0.28, 0.6, V[8]), on(body, ...this.reach[i].toArray(), V[9])];
      const elbow = knee(shoulder, wrist, UPPER * S, FORE * S, V[10].set(side * Math.cos(this.yaw), 0.25, -side * Math.sin(this.yaw)), V[11]);
      const small = S * (1 - 0.35 * low);
      rig.put(b, between(shoulder, elbow, UP, UPPER, small));
      rig.put(b + 1, between(elbow, wrist, UP, FORE, small));
      const point = on(body, this.reach[i].x + aim.x, this.reach[i].y + aim.y, this.reach[i].z + aim.z, V[10]);
      const hand = between(wrist, point, UP, 0, small);
      const k = i ? 1.22 : 0.92;
      rig.put(b + 2, hand);
      rig.put(b + 3, hang(hand, 0, 0.09 * k, 0.34 * k, -this.open[i], 0, 0));
      if (!i) continue;
      const { can } = this;
      if (grab > 0.02 && grab < 0.7) {
        if (grab < 0.27) {
          // It has been lying there all the time.
          if (can.t) on(body, 0.2, 0, 1.52, can.p), (can.p.y = wild.ground(can.p.x, can.p.z) + 0.1), (can.t = 0);
          rig.put(first + CAN, hang(null, can.p.x, can.p.y, can.p.z, 1.45, this.yaw + 0.5, 0, S));
        } else {
          on(hand, 0, -0.02, 0.6 * k, can.p);
          rig.put(first + CAN, hang(hand, 0, -0.02, 0.6 * k, 0.4, 0, 1.2));
          can.t = 0.001;
        }
      } else if (can.t > 0 && can.t < 0.5 && grab > 0) {
        can.t += dt;
        can.p.y -= dt * (0.8 + can.t * 5);
        if (can.t >= 0.34) {
          can.t = 9;
          far < 30 && wild.sound.tink();
          rig.hide(first + CAN);
        } else rig.put(first + CAN, hang(null, can.p.x, can.p.y, can.p.z, can.t * 5, this.yaw, 0.6, S));
      } else {
        can.t = 9;
        rig.hide(first + CAN);
      }
    }
    this.at.set(p.x, p.y + lift + 0.75 * S, p.z);
    this.front.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.haul(on(body, 0.02, 1.02 + sink, 0.16, V[0]), loud && far < 45, far);
    return true;
  }
  /** The jars the village needs: it got there first, and lets go of them when something gives it a fright. */
  haul(top, fright, far) {
    const { cargo, wild, p } = this;
    if (!cargo) return;
    const { find } = cargo;
    if (cargo.state !== "waiting" || find.state !== "waiting") {
      cargo.carried = false;
      this.cargo = null;
      return;
    }
    cargo.carried = true;
    find.home.copy(top);
    find.mesh.position.copy(top);
    if (cargo.known && far < 18) wild.say("cargo");
    if (!fright || far > 32) return;
    // Beside the trolley, on the side where the boat is.
    const { p: boat } = wild.game.pilot;
    const away = Math.hypot(boat.x - p.x, boat.z - p.z) || 1;
    const [x, z] = [p.x + ((boat.x - p.x) / away) * 2.6, p.z + ((boat.z - p.z) / away) * 2.6];
    find.mesh.position.set(x, top.y + 0.6, z);
    cargo.carried = false;
    this.cargo = null;
    find.drop(wild.solid.topAt(x, z) + 0.02);
    wild.sound.slip();
    if (cargo.known) wild.say("dropped");
  }
  portrait() {
    return { at: this.at.clone().addScaledVector(this.front, 0.55).setY(this.at.y - 0.25), front: this.front, far: 5.6, turn: 0.62, high: 0.75 };
  }
}
