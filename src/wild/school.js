// A school of fish. Two by two, everybody with a cap and a satchel, and a teacher in front who knows the way.
import * as THREE from "../../vendor/three.module.min.js";
import { fin, rings, skin, through } from "../world/shapes.js";
import { hang, rig } from "./skin.js";
import { clamp, near } from "./motion.js";

const PUPILS = 18;
const ALL = PUPILS + 2;
export const BONES = ALL * 2;
const COLORS = [["#e8743a", "#fbe2b4"], ["#3f8fc4", "#e6eef0"], ["#e9b53a", "#fbf0cc"], ["#c9506a", "#f7d9d6"], ["#58a66b", "#e7efcf"], ["#8a63b0", "#ece0ee"]];
const BAGS = ["#a8321f", "#24528f", "#8a5a2c", "#2f7a52", "#c98a1c"];

/** Half width, height above, height below and the middle, from the nose (z = .5) to the tail (z = -.36). */
const BODY = [[0.5, 0.004, 0.004, 0.004, 0], [0.47, 0.05, 0.055, 0.05, 0], [0.38, 0.095, 0.13, 0.12, 0], [0.22, 0.125, 0.19, 0.18, 0], [0.02, 0.12, 0.195, 0.18, 0], [-0.16, 0.08, 0.135, 0.12, 0], [-0.3, 0.035, 0.06, 0.055, 0], [-0.36, 0.022, 0.05, 0.05, 0]];

/** One small fish on two bones: a pupil, a teacher, or a guest of the cinema. */
export function fish(s, first, color, belly, { bag, old = 0, last, guest, corn }) {
  const bone = (x, y, z) => [first, first + 1, clamp((0.06 - z) / 0.22)];
  const flesh = { bone, gloss: 0.6 };
  const [a, b] = [new THREE.Color(color), new THREE.Color(belly)];
  s.add(rings(18, 12, (t, r) => {
    const [z, w, up, down] = through(BODY, t);
    return [Math.cos(r) * Math.max(0.003, w), Math.sin(r) * Math.max(0.003, Math.sin(r) > 0 ? up : down), z];
  }), color, { ...flesh, tint: (v, c) => c.copy(a).lerp(b, clamp(0.35 - v.y * 5)).multiplyScalar(Math.sin(v.z * 30) > 0.75 && v.z < 0.2 ? 0.55 : 1).toArray() });
  // Tail and fins.
  s.add(skin([0, 0, -0.33, 0, 0.17, -0.56, 0, 0.05, -0.5, 0, -0.05, -0.5, 0, -0.17, -0.56], [0, 1, 2, 0, 2, 3, 0, 3, 4]), color, { bone: first + 1, through: 0.7, wave: (x, y, z) => (z < -0.4 ? 0.03 : 0.001) });
  s.add(skin([0, 0.17, 0.14, 0, 0.3, -0.02, 0, 0.26, -0.16, 0, 0.12, -0.16], [0, 1, 2, 0, 2, 3]), color, { ...flesh, through: 0.7 });
  for (const x of [-1, 1]) s.add(fin([[x * 0.11, -0.05, 0.2, x * 0.1, -0.09, 0.1, 0.012], [x * 0.2, -0.12, 0.13, x * 0.19, -0.14, 0.03, 0.006], [x * 0.27, -0.17, 0.05, x * 0.265, -0.18, 0.0, 0.002]], [0, 1], x < 0), color, { bone: first, through: 0.6, wave: -0.025 });
  for (const x of [-1, 1]) s.ball(0.045, "#f7f3e6", { bone: first, gloss: 1, at: [x * 0.083, 0.045, 0.38] }, 10, 8).ball(0.026, "#050505", { bone: first, gloss: 1, at: [x * 0.112, 0.05, 0.395] }, 8, 6);
  if (guest) {
    // Glasses with one red and one blue pane, because somebody said the film was in 3D.
    for (const x of [-1, 1]) s.box(0.09, 0.075, 0.012, x < 0 ? [0.85, 0.05, 0.04] : [0.05, 0.35, 0.9], { bone: first, gloss: 1, glow: 0.25, through: 0.8, at: [x * 0.1, 0.055, 0.44], turn: [0, x * 0.75, 0] });
    s.bent([[-0.135, 0.095, 0.4], [-0.05, 0.1, 0.475], [0.05, 0.1, 0.475], [0.135, 0.095, 0.4]], 0.01, "#f2ede0", { bone: first }, 10, 5);
    if (corn) {
      s.tube(0.075, 0.05, 0.13, "#d2231f", { bone: first, at: [0, -0.2, 0.32] }, 10);
      for (let i = 0; i < 8; i++) s.ball(0.024, "#f6e7a8", { bone: first, at: [Math.sin(i * 2.4) * 0.045, -0.125 + (i % 3) * 0.012, 0.32 + Math.cos(i * 2.4) * 0.045] }, 6, 5);
    }
  } else if (!old) {
    // A yellow cap, so that nobody gets lost.
    const cap = { bone: first, gloss: 0.4, glow: 0.1 };
    s.add(new THREE.SphereGeometry(0.105, 14, 6, 0, Math.PI * 2, 0, Math.PI / 2), "#f4c21c", { ...cap, at: [0, 0.115, 0.3], turn: [0.3, 0, 0], size: [1, 0.86, 1.05] }).tube(0.105, 0.105, 0.012, "#f4c21c", { ...cap, at: [0, 0.112, 0.39], turn: [0.42, 0, 0], size: [0.9, 1, 1.15] }, 14).ball(0.017, "#b32018", { ...cap, at: [0, 0.205, 0.275] }, 7, 5);
    // The satchel sits on its back, with a strap round the belly.
    s.box(0.17, 0.15, 0.13, bag, { bone: first, gloss: 0.4, at: [0, 0.235, 0.08], turn: [0.1, 0, 0] }).box(0.178, 0.075, 0.138, bag, { bone: first, gloss: 0.5, at: [0, 0.28, 0.079], turn: [0.1, 0, 0] });
    for (const x of [-0.045, 0.045]) s.box(0.02, 0.05, 0.012, "#e8d9a8", { bone: first, gloss: 0.9, at: [x, 0.235, 0.153] });
    s.ring(0.17, 0.012, "#5a3d20", { bone: first, at: [0, 0.01, 0.08], size: [0.78, 1.14, 1] }, 5, 18);
  } else {
    // Glasses, a bun, and a flag that says: this way.
    for (const x of [-1, 1]) s.ring(0.056, 0.009, "#1b1b1b", { bone: first, gloss: 0.9, at: [x * 0.118, 0.05, 0.395], turn: [0, x * 1.05, 0] }, 6, 18);
    s.bent([[-0.09, 0.06, 0.44], [0, 0.075, 0.475], [0.09, 0.06, 0.44]], 0.008, "#1b1b1b", { bone: first }, 8, 5);
    s.ball(0.075, "#6d5a4a", { bone: first, gloss: 0.4, at: [0, 0.19, 0.2], size: [1.2, 0.7, 1.3] }, 12, 8).ball(0.05, "#6d5a4a", { bone: first, gloss: 0.4, at: [0, 0.25, 0.14] }, 10, 8);
    if (!last) {
      s.tube(0.007, 0.009, 0.62, "#8a6a40", { bone: first, at: [0.2, 0.2, 0.16], turn: [0.1, 0, -0.12] }, 6);
      s.add(skin([0.236, 0.5, 0.185, 0.226, 0.32, 0.17, 0.232, 0.41, -0.12], [0, 1, 2]), "#d2231f", { bone: first, through: 0.7, wave: (x, y, z) => (z < 0 ? 0.05 : 0.001) });
    } else s.box(0.2, 0.13, 0.05, "#6d4a26", { bone: first, gloss: 0.4, at: [0.19, -0.2, 0.12] });
  }
}

export function shape(s) {
  fish(s, 0, "#7d8f8a", "#d9dccb", { old: 1 });
  for (let i = 0; i < PUPILS; i++) fish(s, 2 + i * 2, ...COLORS[(i * 5 + (i >> 2)) % COLORS.length], { bag: BAGS[(i * 3) % BAGS.length] });
  fish(s, (ALL - 1) * 2, "#9a7f63", "#e6d8bd", { old: 1, last: true });
}

export class School {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.trip;
    const { path } = den;
    const line = [];
    for (let i = 0; i < path.length; i += 2) line.push([path[i], path[i + 1]]);
    // There on one side of the street, and back on the other.
    this.loop = [];
    const n = line.length;
    for (let i = 0; i < n * 2; i++) {
      const k = i < n ? i : 2 * n - 1 - i;
      const [a, b] = [line[Math.max(0, k - 1)], line[Math.min(n - 1, k + 1)]];
      const long = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const way = i < n ? 1 : -1;
      const [nx, nz] = [(-(b[1] - a[1]) / long) * way * 1.5, ((b[0] - a[0]) / long) * way * 1.5];
      this.loop.push([line[k][0] + nx, line[k][1] + nz]);
    }
    this.long = this.loop.length * 2;
    this.s = this.long * 0.25 + 8;
    this.fish = Array.from({ length: ALL }, (_, i) => ({ p: new THREE.Vector3(), o: new THREE.Vector3(), v: new THREE.Vector3(), yaw: 0, y: null, late: (i * 0.618) % 1 }));
    this.at = new THREE.Vector3(den.x, wild.ground(den.x, den.z) + 2, den.z);
    this.front = new THREE.Vector3(0, 0, 1);
    this.size = 1.6;
    this.meet = 20;
  }
  place(s) {
    const { loop, long } = this;
    const k = ((((s % long) + long) % long) / 2) % loop.length;
    const i = Math.floor(k);
    const [a, b] = [loop[i], loop[(i + 1) % loop.length]];
    return [a[0] + (b[0] - a[0]) * (k - i), a[1] + (b[1] - a[1]) * (k - i)];
  }
  update(dt, time, see) {
    const { first, wild, fish, at, front } = this;
    const { p } = see;
    const middle = this.place(this.s - 7);
    const far = Math.hypot(middle[0] - p.x, middle[1] - p.z);
    if (far > 130) return false;
    // The teacher waits when somebody is watching: that is worth a lesson.
    this.pace = near(this.pace ?? 1, far < 7 ? 0.35 : 1.15, 1, dt);
    this.s += this.pace * dt;
    const scare = (see.ping < 1.4 && Math.abs(see.ping * 78 - far) < 10 && far < 50) || (far < 12 && see.v.length() > 6.2);
    if (scare && !(this.calm > 0)) {
      this.calm = 3;
      wild.sound.giggle(wild.loud(at, 45));
      for (const one of fish.slice(1, -1)) {
        const [a, b] = [Math.random() * 6.283, Math.random()];
        one.v.set(Math.sin(a) * (4 + b * 5), 2 + Math.random() * 4, Math.cos(a) * (4 + b * 5));
      }
    }
    this.calm = Math.max(0, (this.calm ?? 0) - dt);
    at.set(0, 0, 0);
    let close = 99;
    fish.forEach((one, i) => {
      const row = i ? Math.floor((i - 1) / 2) : -1;
      const side = i === 0 || i === ALL - 1 ? 0 : (i - 1) % 2 ? 1 : -1;
      const s = this.s - (i ? 2.3 + row * 1.42 : 0) - (i === ALL - 1 ? 0.6 : 0);
      const [x, z] = this.place(s);
      const [ax, az] = this.place(s + 0.9);
      const long = Math.hypot(ax - x, az - z) || 1;
      const [dx, dz] = [(ax - x) / long, (az - z) / long];
      const ground = wild.ground(x, z);
      one.y = one.y === null ? ground : near(one.y, ground, 3, dt);
      // Whoever got scared comes back into line after a while.
      const pull = this.calm > 1.6 ? 0.5 : 3.4;
      one.v.addScaledVector(one.o, -pull * dt).multiplyScalar(Math.exp(-dt * 1.7));
      one.o.addScaledVector(one.v, dt);
      const away = one.o.length();
      if (away > 6) one.o.multiplyScalar(6 / away);
      const wag = Math.sin(time * (4.4 + one.late) + i * 1.9);
      one.p.set(x - dz * side * 0.55 + one.o.x, one.y + 1.75 + (i ? 0 : 0.35) + Math.sin(time * 1.3 + one.late * 6.28) * 0.09 + Math.max(-1.2, one.o.y), z + dx * side * 0.55 + one.o.z);
      const speed = one.v.length();
      const want = speed > 1.2 ? Math.atan2(one.v.x, one.v.z) : Math.atan2(dx, dz) + (side && one.late > 0.72 && Math.sin(time * 0.7 + i) > 0.5 ? -side * 0.6 : 0);
      one.yaw += Math.atan2(Math.sin(want - one.yaw), Math.cos(want - one.yaw)) * (1 - Math.exp(-dt * 6));
      const size = i === 0 ? 2.15 : i === ALL - 1 ? 1.8 : 1.15 + one.late * 0.16;
      const body = hang(null, one.p.x, one.p.y, one.p.z, 0, one.yaw + wag * 0.05, wag * 0.04, size);
      rig.put(first + i * 2, body);
      rig.put(first + i * 2 + 1, hang(body, 0, 0, -0.02, 0, wag * (0.3 + Math.min(0.4, speed * 0.08)), 0), 0, 0, -0.02);
      if (i > 2 && i < 13) at.addScaledVector(one.p, 0.1);
      if (!i) front.set(dx, 0, dz);
      if (away < 1.5) close = Math.min(close, one.p.distanceTo(p));
    });
    // In the middle of a school nobody sees a single small boat.
    if (close < 2.6 && at.distanceTo(p) < 6.5) wild.hidden(this, this.pace, at);
    return true;
  }
  portrait() {
    return { at: this.fish[0].p.clone().addScaledVector(this.front, -3.1), front: this.front, far: 6.6, turn: 0.72, high: 1.5 };
  }
}
