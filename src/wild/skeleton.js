// It hung from the ceiling of the museum for a hundred years. When the roof was gone, it simply swam out.
import * as THREE from "../../vendor/three.module.min.js";
import { rings, through } from "../world/shapes.js";
import { snake } from "../world/furniture.js";
import { chain, hang, rig } from "./skin.js";
import { near, on, roundabout } from "./motion.js";

/** A spine of nine bones, the jaw, two flippers with two bones each, and the brass plate on its wire. */
const [SPINE, JAW, FLIP, PLATE] = [0, 9, 10, 14];
export const BONES = 15;
const STEP = 1.5;
const END = -9.1;
const IVORY = "#d8cba6";
const DARK = "#8f7d55";
const RIBS = 12;

export function shape(s) {
  const bone = chain(0, STEP, 9);
  const ivory = { bone, gloss: 0.35, grow: 0.34 };
  // The skull: a broad back, a long beak, and holes where the eyes were.
  const skull = [[-1.0, 0.02, 0.02, 0.3], [-0.92, 0.42, 0.36, 0.3], [-0.6, 0.74, 0.6, 0.3], [-0.15, 0.84, 0.66, 0.28], [0.3, 0.8, 0.5, 0.2], [0.65, 0.6, 0.3, 0.1], [1.1, 0.46, 0.21, 0.04], [1.8, 0.36, 0.16, 0], [2.6, 0.25, 0.12, 0], [2.95, 0.14, 0.09, 0.01], [3.05, 0.01, 0.01, 0.01]];
  s.add(
    rings(44, 20, (t, a) => {
      const [z, w, h, y] = through(skull, t);
      return [Math.cos(a) * Math.max(0.005, w), y + Math.sin(a) * Math.max(0.005, h) * (Math.sin(a) < 0 ? 0.55 : 1), z];
    }, true),
    IVORY,
    { ...ivory, bone: 0 },
  );
  for (const x of [-1, 1]) s.ball(1, "#1a1710", { bone: 0, at: [x * 0.1, 0.37, 0.72], size: [0.045, 0.05, 0.2] }, 10, 8);
  for (const x of [-1, 1]) {
    s.ball(0.3, "#0b0a08", { bone: 0, at: [x * 0.6, 0.18, 0.44], size: [0.72, 0.8, 1] }, 16, 12).ring(0.29, 0.06, IVORY, { ...ivory, bone: 0, at: [x * 0.735, 0.19, 0.45], turn: [0, Math.PI / 2 - x * 0.5, 0], size: [1, 0.8, 1] }, 8, 20);
    // Teeth, above and below, that fit in between each other.
    for (let i = 0; i < 11; i++) {
      const [z, w] = [0.95 + i * 0.185, 0.45 - i * 0.028];
      s.tube(0.052, 0.006, 0.24, "#efe6cc", { bone: 0, gloss: 0.7, at: [x * w, -0.16, z], turn: [0, 0, x * 0.12] }, 7);
      if (i < 10) s.tube(0.006, 0.05, 0.23, "#efe6cc", { bone: JAW, gloss: 0.7, at: [x * (w - 0.04), -0.27, z + 0.09], turn: [0, 0, x * 0.1] }, 7);
    }
    // Two small lights far inside. Nobody knows who switched them on.
    s.ball(0.055, [0.55, 0.95, 1], { bone: 0, glow: 2.4, at: [x * 0.82, 0.18, 0.5] }, 10, 8);
    s.add(snake([[x * 0.66, 0.02, -0.4], [x * 0.7, -0.26, 0.1], [x * 0.46, -0.42, 0.95], [x * 0.27, -0.4, 2.0], [x * 0.05, -0.34, 2.85]], (v) => 0.02 + 0.15 * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.08)) ** 0.5 * (1 - v * 0.45), 30, 9), IVORY, { ...ivory, bone: JAW });
  }
  // The spine, from the neck to the last small bone of the tail.
  for (let i = 0; i < 34; i++) {
    const t = i / 33;
    const z = -0.75 - t * (-END - 0.75);
    const k = 1 - Math.max(0, t - 0.45) * 1.45;
    s.tube(0.2 * k, 0.2 * k, 0.19, IVORY, { ...ivory, at: [0, 0.1, z], turn: [Math.PI / 2, 0, 0] }, 12);
    s.tube(0.15 * k, 0.15 * k, 0.26, DARK, { ...ivory, at: [0, 0.1, z - 0.1], turn: [Math.PI / 2, 0, 0] }, 8);
    s.box(0.07 * k, 0.52 * k, 0.13, IVORY, { ...ivory, at: [0, 0.1 + 0.4 * k, z - 0.04], turn: [-0.3, 0, 0] });
    if (t < 0.86) for (const x of [-1, 1]) s.box(0.44 * k, 0.05, 0.13, IVORY, { ...ivory, at: [x * 0.33 * k, 0.1, z], turn: [0, x * 0.2, -x * 0.12] });
  }
  for (let i = 0; i < RIBS; i++) {
    const z = -1.15 - i * 0.34;
    const k = Math.sin(Math.PI * (0.24 + (i / RIBS) * 0.62));
    for (const x of [-1, 1]) s.add(snake([[x * 0.12, 0.14, z], [x * 0.95 * k, 0.12, z - 0.1], [x * 1.42 * k, -0.62 * k, z - 0.28], [x * 1.24 * k, -1.42 * k, z - 0.46], [x * 0.62 * k, -1.9 * k, z - 0.52]], (v) => 0.07 * (1 - v ** 6) * (1 - v * 0.4), 20, 7), IVORY, ivory);
  }
  // Flippers: an arm with a hand in it, as everybody has.
  for (const i of [0, 1]) {
    const x = i ? 1 : -1;
    const b = FLIP + i * 2;
    s.add(snake([[x * 0.72, -0.62, -0.95], [x * 0.95, -0.74, -1.2], [x * 1.2, -0.86, -1.45]], (v) => 0.14 * Math.sin(Math.PI * (0.12 + v * 0.76)) ** 0.4, 10, 8), IVORY, { ...ivory, bone: b });
    for (const d of [-0.07, 0.09]) s.add(snake([[x * (1.24 + d), -0.88, -1.48 + d * 1.5], [x * (1.62 + d), -1.04, -2.0 + d * 1.6]], () => 0.055, 6, 7), IVORY, { ...ivory, bone: b + 1 });
    for (let f = 0; f < 4; f++)
      for (let n = 0; n < 5 - Math.abs(f - 1.4); n++) {
        const [l, w] = [0.1 + n * 0.2, (f - 1.5) * 0.105];
        s.tube(0.03, 0.036, 0.165, IVORY, { ...ivory, bone: b + 1, at: [x * (1.72 + l * 0.62 - w * 0.75), -1.08 - l * 0.24, -2.12 - l * 0.78 - w * 0.6], turn: [-1.25, x * 0.67, 0] }, 7);
      }
  }
  // Snapped wires that once held it, and the plate that says what it is.
  for (const [z, long] of [[-0.9, 1.9], [-3.6, 1.3], [-6.2, 2.3]]) s.add(snake([[0, 0.5, z], [0.05, 0.5 + long * 0.4, z - 0.1], [-0.05, 0.5 + long * 0.75, z - 0.35], [0.12, 0.5 + long, z - 0.8]], () => 0.016, 14, 5), "#8d9390", { ...ivory, gloss: 1, wave: (px, py) => Math.max(0, py - 0.6) * 0.14 });
  s.bent([[0, 0, 0], [0, -0.5, 0]], 0.012, "#8d9390", { bone: PLATE, gloss: 1 }, 2, 5).box(0.95, 0.44, 0.035, "#b98a3a", { bone: PLATE, gloss: 1, grow: 0.25, at: [0, -0.72, 0] });
  for (const [y, w] of [[-0.62, 0.7], [-0.73, 0.5], [-0.82, 0.58]]) s.box(w, 0.035, 0.045, "#3a2a10", { bone: PLATE, at: [0, y, 0] });
}

export class Skeleton {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.bones;
    // Always a little higher than the roof it came from.
    this.way = roundabout(wild, den.x, den.z, 3, Math.min(21, Math.max(8, wild.solid.topAt(den.x, den.z) - wild.ground(den.x, den.z) + 3)), 27);
    this.a = (den.z * 0.31) % 6.28;
    this.y = wild.ground(den.x, den.z) + this.way.y;
    this.at = new THREE.Vector3(den.x, this.y, den.z);
    this.front = new THREE.Vector3(0, 0, 1);
    this.spine = Array.from({ length: 9 }, () => new THREE.Vector3());
    this.size = 4;
    this.meet = 34;
  }
  update(dt, time, see) {
    const { den, first, front, wild, way, spine } = this;
    if (Math.hypot(see.p.x - den.x, see.p.z - den.z) > 165) return false;
    this.a -= (1.9 / way.r) * dt;
    const beat = time * 1.15;
    const place = (i, into) => {
      const a = this.a + ((i * STEP) / way.r) * 1;
      const [x, z] = [den.x + Math.sin(a) * way.r, den.z + Math.cos(a) * way.r];
      return into.set(x, this.y + Math.sin(a * 2) * 1.2 + Math.sin(beat - i * 0.55) * (0.08 + (i / 8) ** 2 * 1.15), z);
    };
    this.y = near(this.y, wild.ground(this.at.x, this.at.z) + way.y, 0.7, dt);
    for (let i = 0; i < 9; i++) place(i, spine[i]);
    const ahead = place(-0.5, this.at);
    let head = null;
    for (let i = 0; i < 9; i++) {
      const to = i ? spine[i - 1] : ahead;
      const p = spine[i];
      const yaw = Math.atan2(to.x - p.x, to.z - p.z);
      const up = Math.atan2(to.y - p.y, Math.hypot(to.x - p.x, to.z - p.z));
      const bone = hang(null, p.x, p.y, p.z, -up, yaw, 0.12);
      rig.put(first + SPINE + i, bone, 0, 0, -i * STEP);
      if (!i) (head = bone), front.set(Math.sin(yaw), 0, Math.cos(yaw));
    }
    rig.put(first + JAW, hang(head, 0, 0, -0.4, 0.07 + Math.max(0, Math.sin(time * 0.5)) * 0.24, 0, 0), 0, 0, -0.4);
    for (const i of [0, 1]) {
      const x = i ? 1 : -1;
      const arm = hang(head, x * 0.72, -0.62, -0.95, Math.sin(beat * 0.8) * 0.18, 0, x * Math.sin(beat * 0.8 + 0.5) * 0.3);
      rig.put(first + FLIP + i * 2, arm, x * 0.72, -0.62, -0.95);
      rig.put(first + FLIP + i * 2 + 1, hang(arm, x * 0.5, -0.25, -0.52, Math.sin(beat * 0.8 - 0.6) * 0.22, 0, x * Math.sin(beat * 0.8 - 0.2) * 0.25), x * 1.22, -0.87, -1.47);
    }
    const plate = on(head, 0, -0.5, 0.45);
    rig.put(first + PLATE, hang(null, plate.x, plate.y, plate.z, Math.sin(time * 1.2) * 0.18, Math.atan2(front.x, front.z) + Math.PI / 2 + Math.sin(time * 0.6) * 0.5, Math.sin(time * 0.9) * 0.14));
    this.at.copy(spine[1]);
    // Between its ribs a small boat looks like something it has eaten.
    let rib = spine[0];
    for (const p of spine.slice(1, 5)) if (p.distanceTo(see.p) < rib.distanceTo(see.p)) rib = p;
    this.near = rib.distanceTo(see.p);
    if (this.near < 4.2) wild.hidden(this, 1.9, rib);
    return true;
  }
  portrait() {
    return { at: this.at.clone().addScaledVector(this.front, -1.9).setY(this.at.y - 0.2), front: this.front, far: 12.4, turn: 1.18, high: 0.9 };
  }
}
