// The window of a church, a mosque or a temple got away. Now it flies round its tower as a ray.
import * as THREE from "../../vendor/three.module.min.js";
import { rings, skin } from "../world/shapes.js";
import { snake } from "../world/furniture.js";
import { GLASS, hang, rig } from "./skin.js";
import { near, on, roundabout } from "./motion.js";

/** Bones: the body, three in each wing, six in the tail and the lantern on it. */
const [BODY, LEFT, RIGHT, TAIL, LAMP] = [0, 1, 4, 7, 13];
export const BONES = 14;
const HALF = 3.7;
const STEP = 1.15;
const FIRST = 0.5;
const SLATE = "#28323a";
const LEAD = "#15181b";
const STYLES = { rose: 0, star: 1, lotus: 2 };

const front = (t) => 1.2 - 1.75 * t ** 1.75;
const back = (t) => -1.3 + 0.5 * t + 0.42 * Math.sin(t * Math.PI);
const bend = (t) => Math.max(0, (t * HALF - FIRST) / STEP);
/** Which bones hold a place in the wing. */
const wing = (x) => {
  const s = Math.min(2.9999, bend(Math.abs(x) / HALF));
  const i = Math.floor(s);
  const first = x < 0 ? LEFT : RIGHT;
  return [i ? first + i - 1 : BODY, first + i, s - i];
};

export function shape(s) {
  for (const side of [-1, 1]) {
    const place = (t, v) => [side * (0.18 + t * (HALF - 0.18)), front(t) + (back(t) - front(t)) * v];
    for (const top of [1, -1]) {
      const [n, m] = [34, 14];
      const [position, index] = [[], []];
      for (let i = 0; i <= n; i++)
        for (let k = 0; k <= m; k++) {
          const [t, v] = [i / n, k / m];
          const [x, z] = place(t, v);
          position.push(x, top * (0.24 * (1 - t) ** 1.3 + 0.015) * Math.sin(Math.PI * Math.min(1, v * 1.15 + 0.02) ** 0.7) + 0.05 * (1 - t), z);
          if (!i || !k) continue;
          const [a, b, c, d] = [(i - 1) * (m + 1) + k - 1, (i - 1) * (m + 1) + k, i * (m + 1) + k - 1, i * (m + 1) + k];
          if (top * side > 0) index.push(a, b, c, b, d, c);
          else index.push(a, c, b, b, c, d);
        }
      s.add(skin(position, index), "#ffffff", { kind: GLASS, glow: 0.62, gloss: 0.8, bone: wing });
    }
    // Lead all around the glass, and along the ribs.
    const edge = [...Array.from({ length: 19 }, (_, i) => place(i / 18, 0)), ...Array.from({ length: 19 }, (_, i) => place(1 - i / 18, 1))].map(([x, z]) => [x, 0.05 * (1 - Math.abs(x) / HALF), z]);
    s.bent(edge, 0.045, LEAD, { bone: wing, gloss: 0.8 }, 90, 6);
    for (const t of [0.3, 0.62]) s.bent(Array.from({ length: 9 }, (_, i) => place(t, i / 8)).map(([x, z], i) => [x, 0.05 * (1 - t) + 0.25 * (1 - t) ** 1.3 * Math.sin((Math.PI * i) / 8), z]), 0.024, LEAD, { bone: wing, gloss: 0.8 }, 16, 5);
    // The two lobes beside its mouth, and an eye behind each.
    s.add(snake([[side * 0.42, 0.02, 1.0], [side * 0.52, -0.02, 1.4], [side * 0.46, -0.1, 1.72], [side * 0.34, -0.2, 1.86]], (v) => 0.15 * (1 - v * 0.75) * (0.6 + 0.4 * Math.sin(Math.PI * Math.min(1, v + 0.4))), 14, 9), SLATE, { bone: BODY, gloss: 0.6, wave: -0.02 });
    s.ball(0.12, SLATE, { bone: BODY, gloss: 0.6, at: [side * 0.62, 0.06, 0.95] }, 14, 10).ball(0.075, "#050607", { bone: BODY, gloss: 1, at: [side * 0.7, 0.07, 0.99] }, 12, 9).ball(0.03, [1, 0.86, 0.5], { bone: BODY, glow: 1.6, at: [side * 0.762, 0.085, 1.02] }, 8, 6);
  }
  s.add(
    rings(26, 18, (t, a) => {
      const z = 1.28 - t * 2.75;
      const w = 0.46 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.1)) ** 0.7;
      return [Math.cos(a) * w * (t < 0.04 ? 0.92 : 1), 0.03 + Math.sin(a) * w * 0.62, z];
    }),
    SLATE,
    { bone: BODY, gloss: 0.6, grow: 0.12, tint: (v, c) => (v.y < -0.06 ? c.set("#8c9694") : c.set(SLATE)).toArray() },
  );
  s.ball(1, "#050505", { bone: BODY, gloss: 0.4, at: [0, 0.0, 1.22], size: [0.36, 0.07, 0.1] }, 16, 8);
  for (const x of [-1, 1]) for (let i = 0; i < 5; i++) s.box(0.17, 0.012, 0.03, "#0c0e10", { bone: BODY, at: [x * 0.2, -0.235 + i * 0.008, 0.7 - i * 0.13], turn: [0, x * 0.3, 0] });
  // Its tail, with the lantern that used to hang at the door.
  const tail = (x, y, z) => {
    const k = Math.max(0, Math.min(4.9999, (-1.3 - z) / 0.72));
    return [TAIL + Math.floor(k), TAIL + Math.floor(k) + 1, k % 1];
  };
  s.add(snake(Array.from({ length: 9 }, (_, i) => [0, 0, -1.2 - i * 0.47]), (v) => 0.085 * (1 - v * 0.72), 44, 8), SLATE, { bone: tail, gloss: 0.6 });
  const brass = { bone: LAMP, gloss: 1, grow: 0.1 };
  s.ring(0.07, 0.014, "#b98a3a", { ...brass, at: [0, -0.06, 0] }, 6, 16).turned([[0.03, -0.12], [0.06, -0.14], [0.2, -0.24], [0.2, -0.27], [0.001, -0.27]], "#b98a3a", brass, 8).turned([[0.001, -0.72], [0.19, -0.72], [0.2, -0.68], [0.17, -0.66]], "#b98a3a", brass, 8);
  for (let i = 0; i < 8; i++) s.box(0.018, 0.42, 0.018, "#b98a3a", { ...brass, at: [Math.sin(i * 0.785) * 0.175, -0.47, Math.cos(i * 0.785) * 0.175] });
  s.ball(0.095, [1, 0.62, 0.22], { bone: LAMP, glow: 4, at: [0, -0.5, 0], size: [0.8, 1.35, 0.8] }, 12, 10);
}

export class Ray {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.window;
    this.way = roundabout(wild, den.x, den.z, 4.2, 8, 26);
    this.a = (den.x * 0.37 + den.z * 0.21) % 6.28;
    this.r = this.way.r;
    this.y = wild.ground(den.x, den.z) + this.way.y;
    this.at = new THREE.Vector3(den.x, this.y, den.z);
    this.front = new THREE.Vector3(0, 0, 1);
    this.tail = Array.from({ length: 6 }, () => new THREE.Vector3(0, -999, 0));
    this.tips = [0, 0, 0].map(() => new THREE.Vector3());
    this.size = 3.4;
    this.meet = 34;
    for (let i = 0; i < BONES; i++) rig.light(this.first + i, 1, i >= LAMP ? 1 : STYLES[den.glass] ?? 0);
    // Only panes read the style from the tint of their bone.
    this.style = STYLES[den.glass] ?? 0;
  }
  update(dt, time, see) {
    const { den, first, at, front, wild, way } = this;
    if (Math.hypot(see.p.x - den.x, see.p.z - den.z) > 165) return false;
    const speed = 2.9;
    this.a += (speed / way.r) * dt;
    const wave = Math.sin(this.a * 3 + 1) * 1.1;
    const [px, pz] = [den.x + Math.sin(this.a) * way.r, den.z + Math.cos(this.a) * way.r];
    this.y = near(this.y, wild.ground(px, pz) + way.y, 0.8, dt);
    at.set(px, this.y + wave, pz);
    front.set(Math.cos(this.a), 0, -Math.sin(this.a));
    const yaw = Math.atan2(front.x, front.z);
    const beat = time * 1.55;
    const body = hang(null, at.x, at.y + Math.sin(beat - 0.6) * 0.16, at.z, -Math.cos(this.a * 3 + 1) * 0.16, yaw, -0.24);
    const glow = 1 + Math.sin(time * 0.8) * 0.12;
    rig.put(first + BODY, body);
    rig.light(first + BODY, glow, this.style);
    for (const side of [-1, 1]) {
      let bone = body;
      let x = 0;
      for (let i = 0; i < 3; i++) {
        const to = FIRST + i * STEP;
        const lift = Math.sin(beat - i * 0.75) * [0.2, 0.3, 0.42][i] + [0.06, 0.05, 0.04][i];
        bone = hang(bone, side * (to - x), 0, 0, Math.cos(beat - i * 0.75) * 0.07, 0, side * lift);
        x = to;
        const k = first + (side < 0 ? LEFT : RIGHT) + i;
        rig.put(k, bone, side * to, 0, 0);
        rig.light(k, glow, this.style);
      }
      on(bone, side * 0.6, 0, 0, this.tips[side < 0 ? 0 : 1]);
    }
    // The tail follows where the body has been.
    let last = on(body, 0, 0, -1.3, this.tips[2]);
    this.tail.forEach((p, i) => {
      if (p.distanceTo(last) > 4) p.copy(last).addScaledVector(front, -0.72 * i);
      if (!i) p.copy(last);
      else {
        p.y += Math.sin(time * 1.4 - i) * 0.12 * dt - 0.1 * dt;
        const d = p.distanceTo(last) || 1;
        p.sub(last).multiplyScalar(0.72 / d).add(last);
      }
      const next = i ? last : null;
      const dir = next ? Math.atan2(last.x - p.x, last.z - p.z) : yaw;
      const up = next ? Math.asin(Math.max(-1, Math.min(1, (last.y - p.y) / 0.72))) : 0;
      rig.put(first + TAIL + i, hang(null, p.x, p.y, p.z, -up, dir, 0), 0, 0, -1.3 - i * 0.72);
      last = p;
    });
    const end = this.tail[5];
    rig.put(first + LAMP, hang(null, end.x, end.y, end.z, Math.sin(time * 1.3) * 0.2, yaw, Math.sin(time * 1.7) * 0.16));
    return true;
  }
  lights(add) {
    const [[a, b, c], [d, e, f]] = [[[0.25, 0.4, 1.5], [1.5, 0.22, 0.16]], [[0.1, 0.9, 1.0], [1.2, 0.85, 0.3]], [[1.4, 0.35, 0.4], [1.1, 0.25, 0.9]]][this.style];
    add(this.tips[0].x, this.at.y - 1.6, this.tips[0].z, 19, a * 1.5, b * 1.5, c * 1.5);
    add(this.tips[1].x, this.at.y - 1.6, this.tips[1].z, 19, d * 1.5, e * 1.5, f * 1.5);
    const end = this.tail[5];
    add(end.x, end.y - 0.6, end.z, 11, 1.1, 0.62, 0.24);
  }
  portrait() {
    return { at: this.at.clone(), front: this.front, far: 9.5, turn: 0.75, high: 3.4 };
  }
}
