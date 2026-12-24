// The books of the library. They sit on the edge of the roof like pigeons, and when somebody comes they all fly up.
import * as THREE from "../../vendor/three.module.min.js";
import { hang, rig } from "./skin.js";
import { clamp, near, turn } from "./motion.js";

const MANY = 15;
export const BONES = MANY * 3;
const COVERS = ["#8e1f1b", "#1f4a7d", "#2d6b45", "#7a4a1f", "#4a2a63", "#b5832a", "#22585c", "#9c3a57"];

export function shape(s) {
  for (let n = 0; n < MANY; n++) {
    const first = n * 3;
    const color = COVERS[(n * 5) % COVERS.length];
    const [h, w, d] = [0.78 + ((n * 37) % 10) * 0.022, 0.54 + ((n * 23) % 10) * 0.012, 0.085 + ((n * 13) % 5) * 0.012];
    // The spine is its back, with a few golden lines on it.
    s.add(new THREE.CylinderGeometry(d * 1.15, d * 1.15, h, 12, 1, false, Math.PI / 2, Math.PI), color, { bone: first, gloss: 0.45, grow: 0.12, at: [0, 0.01, 0], turn: [Math.PI / 2, 0, 0] });
    for (const z of [-0.36, -0.28, 0.12, 0.3, 0.37]) s.add(new THREE.CylinderGeometry(d * 1.2, d * 1.2, 0.022, 12, 1, false, Math.PI / 2, Math.PI), "#d2a13c", { bone: first, gloss: 1, at: [0, 0.01, z * h], turn: [Math.PI / 2, 0, 0] });
    for (const x of [-1, 1]) {
      const bone = first + (x < 0 ? 1 : 2);
      s.box(w, 0.024, h, color, { bone, gloss: 0.45, grow: 0.14, at: [x * (w / 2 + d * 0.6), 0.022, 0] });
      // Its pages hang in below the cover, and those at the edge are loose.
      s.box(w - 0.05, d * 0.8, h - 0.06, "#e8dcba", { bone, gloss: 0.15, at: [x * (w / 2 + d * 0.4), -d * 0.4 + 0.004, 0] });
      for (let k = 1; k < 5; k++) s.box(w - 0.045, 0.004, h - 0.052, "#a8987a", { bone, at: [x * (w / 2 + d * 0.41), -d * 0.8 * (k / 5) + 0.006, 0] });
      for (let k = 0; k < 9; k++) s.box(w * (0.55 + ((k * 7) % 4) * 0.08), 0.004, 0.014, "#3b3326", { bone, at: [x * (w / 2 + d * 0.32), -d * 0.8 - 0.001, (k / 8 - 0.5) * h * 0.74] });
      for (const [a, b, c, e] of [[w * 0.76, 0.018, 0, h * 0.42], [w * 0.76, 0.018, 0, -h * 0.42]]) s.box(a, 0.028, b, "#d2a13c", { bone, gloss: 1, at: [x * (w / 2 + d * 0.6) + c, 0.0225, e] });
      s.add(new THREE.BoxGeometry(w * 0.9, 0.003, h * 0.92), "#efe5c6", { bone, through: 0.8, wave: -0.045, at: [x * (w / 2 + d * 0.3), -d * 0.95, 0], turn: [0, 0, -x * 0.1] });
    }
  }
}

export class Books {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.books;
    const { x, z, nx, nz, from, to } = den;
    const ground = wild.ground(x + nx * 2, z + nz * 2);
    const wide = to - from;
    this.list = Array.from({ length: MANY }, (_, i) => {
      const [k, late] = [(i + 0.5) / MANY, (i * 0.618) % 1];
      let u = from + 0.5 + k * (wide - 1);
      let out = -0.25;
      let y = ground + den.y + 0.42;
      if (!den.y) {
        // The roof is too high to look up to: they sit in front of the door, some of them on top of each other.
        const step = i % 5;
        u = clamp((step - 2) * 1.25 + (i > 4 ? 0.4 : 0), from + 0.5, to - 0.5);
        out = 2 + Math.floor(i / 5) * 1.15 + late * 0.4;
      }
      const seat = new THREE.Vector3(x - nz * u + nx * out, y, z + nx * u + nz * out);
      if (!den.y) seat.y = wild.ground(seat.x, seat.z) + 0.44;
      else seat.y = Math.max(wild.solid.topAt(seat.x, seat.z), y - 0.42) + 0.42;
      return { p: seat.clone(), v: new THREE.Vector3(), seat, late, yaw: Math.atan2(nx, nz) + (late - 0.5) * 1.1, tilt: 0, roll: 0, sits: true, wait: late * 0.7, flap: late * 6 };
    });
    this.up = 0;
    this.home = new THREE.Vector3(x + nx * 5, ground + Math.max(5.5, den.y + 3), z + nz * 5);
    this.at = this.home.clone();
    this.front = new THREE.Vector3(nx, 0, nz);
    this.size = 2.2;
    this.meet = 24;
  }
  update(dt, time, see) {
    const { den, first, wild, list, home, at } = this;
    const { p } = see;
    const far = Math.hypot(den.x - p.x, den.z - p.z);
    if (far > 130) return false;
    const near1 = Math.min(...list.map((one) => one.seat.distanceTo(p)));
    const loud = see.ping < 1.6 && far < 60 && Math.abs(see.ping * 78 - far) < 14;
    if (near1 < 11 || loud) {
      if (this.up <= 0) wild.sound.flutter(wild.loud(home, 60));
      this.up = 9;
    }
    this.up = Math.max(0, this.up - dt);
    // Light to read by! Whoever holds still in front of them gets all of them in the lamp.
    const calm = see.lamp && see.v.length() < 2.6 && see.p.distanceTo(home) < 26;
    this.read = near(this.read ?? 0, calm && this.up > 0 ? 1 : 0, 0.7, dt);
    if (this.read > 0.6) this.up = Math.max(this.up, 4);
    if (this.read > 0.85 && see.playing) wild.say("read");
    const middle = V[0].copy(home);
    if (this.read > 0.02) middle.lerp(V[1].copy(see.from).addScaledVector(see.aim, 8.5), this.read);
    at.set(0, 0, 0);
    list.forEach((one, i) => {
      const { v, seat, late } = one;
      const fly = this.up > late * 1.5 && !(one.sits && (one.wait -= dt) > 0 && this.up > 8);
      let open;
      if (fly) {
        one.sits = false;
        // Each on a round of its own, and none of them through the others.
        const a = time * (0.5 + late * 0.35) * (i % 2 ? 1 : -1) + late * 6.283;
        const r = (3.2 + (i % 4) * 1.15) * (1 - this.read * 0.55);
        const goal = V[2].set(middle.x + Math.sin(a) * r, middle.y + Math.sin(time * 0.7 + i) * 1.1 + ((i % 5) - 2) * 0.62, middle.z + Math.cos(a) * r);
        v.addScaledVector(V[3].subVectors(goal, one.p), dt * 2.6).multiplyScalar(Math.exp(-dt * 1.5));
        const pace = v.length();
        if (pace > 5.5) v.multiplyScalar(5.5 / pace);
        const floor = wild.ground(one.p.x, one.p.z) + 1;
        if (one.p.y < floor) v.y += (floor - one.p.y) * dt * 20;
        one.p.addScaledVector(v, dt);
        const yaw = Math.atan2(v.x, v.z);
        const bend = Math.atan2(Math.sin(yaw - one.yaw), Math.cos(yaw - one.yaw));
        one.yaw = turn(one.yaw, yaw, 3.4, dt);
        one.roll = near(one.roll, clamp(-bend * 0.9, -0.7, 0.7), 3, dt);
        one.tilt = near(one.tilt, clamp(-v.y * 0.16, -0.6, 0.6) - 0.1, 4, dt);
        one.flap += dt * (6.4 + clamp(v.y, -1, 2) * 1.6 + late * 1.2);
        const glide = Math.sin(time * 0.5 + i * 2.1) > 0.45 ? 0.35 : 1;
        open = 0.12 + Math.sin(one.flap) * 0.72 * glide;
      } else {
        const left = V[3].subVectors(seat, one.p);
        const d = left.length();
        if (d > 0.05) {
          one.p.addScaledVector(left, Math.min(1, (dt * 2.4) / Math.max(0.3, d)));
          one.flap += dt * 8;
          open = 0.2 + Math.sin(one.flap) * 0.6 * clamp(d);
          if (d < 0.35) one.sits = true;
        } else {
          one.sits = true;
          one.wait = late * 0.7;
          // They fidget, as pigeons do.
          const hop = Math.max(0, Math.sin(time * (0.5 + late * 0.4) + i * 2.3) - 0.93) * 14;
          one.yaw = turn(one.yaw, Math.atan2(den.nx, den.nz) + (late - 0.5) * 1.3 + Math.sin(time * 0.23 + i) * 0.4, 2, dt);
          open = -0.92 + hop * 0.5 * Math.abs(Math.sin(time * 9));
        }
        if (one.sits) open = Math.min(open, near(one.open ?? 0, -0.92, 5, dt) + 0.3);
        one.roll = near(one.roll, 0, 4, dt);
        one.tilt = near(one.tilt, 0, 4, dt);
        v.set(0, 0, 0);
      }
      one.open = open;
      const body = hang(null, one.p.x, one.p.y, one.p.z, one.tilt, one.yaw, one.roll, 1.25);
      rig.put(first + i * 3, body);
      rig.put(first + i * 3 + 1, hang(body, 0, 0, 0, 0, 0, -open));
      rig.put(first + i * 3 + 2, hang(body, 0, 0, 0, 0, 0, open));
      at.addScaledVector(one.p, 1 / MANY);
    });
    return true;
  }
  portrait() {
    const best = this.list[Math.floor(MANY / 2)];
    const at = this.up > 1 ? this.at.clone() : best.p.clone().lerp(this.at, 0.5);
    return { at, front: this.front, far: 7.5, turn: 0.5, high: this.den.y ? 0.6 : 1.6 };
  }
}
const V = Array.from({ length: 4 }, () => new THREE.Vector3());
