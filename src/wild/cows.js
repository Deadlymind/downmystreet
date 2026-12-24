// Sea cows. The meadow is under water now, and they have noticed no difference.
import * as THREE from "../../vendor/three.module.min.js";
import { fin, rings, through } from "../world/shapes.js";
import { snake } from "../world/furniture.js";
import { hang, rig } from "./skin.js";
import { clamp, near, turn } from "./motion.js";

const HERD = 5;
const EACH = 8;
export const BONES = HERD * EACH;
/** From the nose to the root of the tail: [z, half width, up, down, middle]. */
const ROWS = [[1.72, 0.05, 0.06, 0.08, -0.08], [1.66, 0.22, 0.17, 0.22, -0.08], [1.48, 0.27, 0.24, 0.27, -0.05], [1.22, 0.3, 0.3, 0.3, 0], [0.92, 0.44, 0.42, 0.42, 0.02], [0.4, 0.66, 0.6, 0.62, 0.03], [-0.1, 0.7, 0.62, 0.66, 0.03], [-0.6, 0.55, 0.5, 0.52, 0.02], [-1.0, 0.33, 0.3, 0.3, 0], [-1.3, 0.2, 0.14, 0.14, 0], [-1.42, 0.17, 0.07, 0.07, 0]];

export function shape(s) {
  for (let n = 0; n < HERD; n++) {
    const first = n * EACH;
    const bone = (x, y, z) => (z > 1.12 ? [first + 1, first + 2, clamp((z - 1.12) / 0.3)] : z > 0.3 ? [first, first + 1, clamp((z - 0.3) / 0.8)] : z > -0.3 ? first : z > -1.15 ? [first, first + 3, clamp((-0.3 - z) / 0.7)] : [first + 3, first + 4, clamp((-1.15 - z) / 0.25)]);
    const brown = n % 3 === 1;
    const patch = (v, c) => {
      const k = Math.sin(v.x * 3.3 + n * 2.1) + Math.sin(v.z * 3.1 + n * 1.3 + v.x) + Math.sin(v.y * 4.1 + n * 3.7 + v.z * 1.2);
      if (v.z > 1.5) return c.set("#d59a88").toArray();
      if (Math.abs(v.x) < 0.09 && v.z > 1) return c.set("#f1eadb").toArray();
      return (k > 0.35 ? c.set(brown ? "#7a3b1c" : "#191716") : c.set("#f1eadb")).toArray();
    };
    const hide = { bone, gloss: 0.35, grow: 0.12 };
    s.add(rings(52, 26, (t, a) => {
      const [z, w, up, down, y] = through(ROWS, t);
      return [Math.cos(a) * Math.max(0.01, w), y + Math.sin(a) * Math.max(0.01, Math.sin(a) > 0 ? up : down), z];
    }), "#f1eadb", { ...hide, tint: patch });
    // The round paddle behind, and two arms in front.
    s.add(rings(16, 14, (t, a) => {
      const w = [0.17, 0.4, 0.52, 0.5, 0.3, 0.02];
      const [half] = through(w.map((v) => [v]), t);
      return [Math.cos(a) * Math.max(0.01, half), Math.sin(a) * 0.05 * (1 - t * 0.7), -1.38 - t * 0.92];
    }, false), "#f1eadb", { bone: (x, y, z) => [first + 3, first + 4, clamp((-1.15 - z) / 0.25)], gloss: 0.35, tint: patch });
    for (const x of [-1, 1]) {
      s.add(fin([[x * 0.46, -0.34, 0.78, x * 0.44, -0.42, 0.42, 0.07], [x * 0.68, -0.62, 0.7, x * 0.66, -0.68, 0.36, 0.05], [x * 0.8, -0.9, 0.58, x * 0.78, -0.94, 0.34, 0.03]], [1, 0.4], x > 0), "#191716", { bone: first + (x < 0 ? 5 : 6), gloss: 0.35, tint: (v, c) => (v.y < -0.72 ? c.set("#d9cdb8") : c.set(brown ? "#7a3b1c" : "#191716")).toArray() });
      s.ball(0.05, "#060505", { bone: first + 2, gloss: 1, at: [x * 0.255, 0.12, 1.36] }, 10, 8).ball(0.014, "#ffffff", { bone: first + 2, glow: 0.4, at: [x * 0.292, 0.145, 1.385] }, 6, 5);
      s.ball(0.032, "#5a2f28", { bone: first + 2, at: [x * 0.085, -0.02, 1.7] }, 8, 6);
      // Ears with a number, and very small horns.
      s.add(fin([[x * 0.2, 0.17, 1.2, x * 0.2, 0.15, 1.08, 0.03], [x * 0.36, 0.2, 1.17, x * 0.36, 0.16, 1.03, 0.025], [x * 0.5, 0.13, 1.12, x * 0.49, 0.11, 1.04, 0.01]], [0, 1], x < 0), "#d59a88", { bone: first + 2, gloss: 0.3, wave: -0.02 });
      s.box(0.1, 0.085, 0.012, "#f2c21c", { bone: first + 2, gloss: 0.6, glow: 0.12, at: [x * 0.42, 0.1, 1.115], turn: [0.15, 0, 0] });
      s.add(snake([[x * 0.13, 0.26, 1.14], [x * 0.18, 0.38, 1.13], [x * 0.14, 0.47, 1.16]], (v) => 0.035 * (1 - v * 0.8), 8, 7), "#e9dfc6", { bone: first + 2, gloss: 0.7 });
    }
    // Something is always hanging out of its mouth.
    for (let i = 0; i < 6; i++) s.add(snake([[(i - 2.5) * 0.05, -0.17, 1.66], [(i - 2.5) * 0.08, -0.26, 1.76], [(i - 2.5) * 0.12, -0.42 - (i % 3) * 0.05, 1.74]], (v) => 0.013 * (1 - v * 0.6), 7, 4), i % 2 ? "#4f8a2e" : "#6da33a", { bone: first + 2, gloss: 0.4, through: 0.6, wave: 0.012 });
    // The bell on its leather strap.
    s.ring(0.36, 0.024, "#5a2f16", { bone: first + 1, gloss: 0.4, at: [0, 0.01, 1.04], turn: [0.15, 0, 0], size: [1, 1.02, 1] }, 6, 26);
    s.turned([[0.03, 0.02], [0.07, 0], [0.085, -0.08], [0.12, -0.2], [0.13, -0.24], [0.1, -0.235]], "#b98a3a", { bone: first + 7, gloss: 1, grow: 0.15, size: [1, 1, 0.8] }, 14).ball(0.035, "#5a4a2a", { bone: first + 7, gloss: 0.8, at: [0, -0.24, 0] }, 8, 6);
  }
}

export class Cows {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.cows;
    this.herd = Array.from({ length: HERD }, (_, i) => {
      const [a, r] = [i * 2.4 + den.x, den.r * (0.22 + 0.13 * i)];
      const [x, z] = [den.x + Math.sin(a) * r, den.z + Math.cos(a) * r];
      return { x, z, y: wild.ground(x, z), yaw: i * 1.9, tx: x, tz: z, late: (i * 0.618) % 1, head: 0, wait: 2 + i * 1.7, size: i === 3 ? 0.62 : 1.05 + (i % 2) * 0.14, speed: 0 };
    });
    this.at = new THREE.Vector3(den.x, wild.ground(den.x, den.z) + 1, den.z);
    this.front = new THREE.Vector3(0, 0, 1);
    this.size = 2;
    this.meet = 22;
    this.friends = 0;
  }
  update(dt, time, see) {
    const { den, first, wild, herd } = this;
    const { p } = see;
    const far = Math.hypot(den.x - p.x, den.z - p.z);
    if (far > 130) return false;
    const quiet = far < den.r + 9 && p.y - wild.ground(p.x, p.z) < 9 && see.v.length() < 1.8;
    this.friends = near(this.friends, quiet ? 1 : 0, quiet ? 0.35 : 0.8, dt);
    if (this.friends > 0.85 && see.playing) wild.say("friends");
    let best = null;
    herd.forEach((cow, i) => {
      const k = first + i * EACH;
      const away = Math.hypot(cow.x - p.x, cow.z - p.z);
      const comes = this.friends > 0.5 && (i === 0 || i === 3 || i === 4);
      if (comes) {
        // Who sits still long enough is a cow as well.
        const a = Math.atan2(cow.x - p.x, cow.z - p.z);
        const r = 3.6 + cow.late * 1.4;
        [cow.tx, cow.tz] = [p.x + Math.sin(a) * r, p.z + Math.cos(a) * r];
      } else if ((cow.wait -= dt) < 0) {
        cow.wait = 7 + cow.late * 9;
        const [a, r] = [time * 1.7 + i * 2.2, den.r * (0.25 + 0.65 * ((time * 0.37 + cow.late) % 1))];
        [cow.tx, cow.tz] = [den.x + Math.sin(a) * r, den.z + Math.cos(a) * r];
      }
      const left = Math.hypot(cow.tx - cow.x, cow.tz - cow.z);
      let want = left > 0.6 ? Math.min(comes ? 0.95 : 0.4, left * 0.4) : 0;
      let yaw = left > 0.6 ? Math.atan2(cow.tx - cow.x, cow.tz - cow.z) : comes ? Math.atan2(p.x - cow.x, p.z - cow.z) : cow.yaw;
      // They do not walk through each other.
      for (const other of herd) {
        if (other === cow) continue;
        const [dx, dz] = [cow.x - other.x, cow.z - other.z];
        const d = Math.hypot(dx, dz) || 1;
        if (d < 2.9) (cow.x += (dx / d) * (2.9 - d) * dt * 0.7), (cow.z += (dz / d) * (2.9 - d) * dt * 0.7);
      }
      if (away < 2.6) (cow.x += ((cow.x - p.x) / away) * dt), (cow.z += ((cow.z - p.z) / away) * dt);
      if (Math.abs(Math.atan2(Math.sin(yaw - cow.yaw), Math.cos(yaw - cow.yaw))) > 1.2) want *= 0.3;
      cow.yaw = turn(cow.yaw, yaw, 0.8, dt);
      cow.speed = near(cow.speed, want, 1.2, dt);
      const [nx, nz] = [cow.x + Math.sin(cow.yaw) * cow.speed * dt, cow.z + Math.cos(cow.yaw) * cow.speed * dt];
      if (!wild.solid.blocked(nx, nz, cow.y + 1.4, 1.1)) [cow.x, cow.z] = [nx, nz];
      cow.y = near(cow.y, wild.ground(cow.x, cow.z), 2, dt);
      // Head down to the grass, and up again when something is going on.
      const alert = away < 12 && !comes ? 0.8 : comes ? 1 : Math.max(0, Math.sin(time * 0.21 + i * 1.7) - 0.6) * 2;
      cow.head = near(cow.head, alert, 1.6, dt);
      const up = cow.head;
      const chew = Math.sin(time * 5.2 + i) * 0.035;
      const beat = Math.sin(time * 1.1 + i * 1.4);
      const high = (0.98 + up * 0.3 + (comes ? 0.4 : 0) + beat * 0.05) * cow.size;
      const body = hang(null, cow.x, cow.y + high, cow.z, (0.17 - up * 0.32) + beat * 0.02, cow.yaw, Math.sin(time * 0.6 + i) * 0.04, cow.size);
      rig.put(k, body);
      const look = clamp(Math.atan2(Math.sin(Math.atan2(p.x - cow.x, p.z - cow.z) - cow.yaw), Math.cos(Math.atan2(p.x - cow.x, p.z - cow.z) - cow.yaw)), -0.8, 0.8) * (away < 16 ? up : 0);
      const neck = hang(body, 0, 0.02, 0.75, 0.34 - up * 0.5, look * 0.4, 0);
      rig.put(k + 1, neck, 0, 0.02, 0.75);
      rig.put(k + 2, hang(neck, 0, 0, 0.45, 0.3 - up * 0.42 + chew, look * 0.45, chew * 0.6), 0, 0.02, 1.2);
      const tail = hang(body, 0, 0, -0.6, beat * 0.1, 0, 0);
      rig.put(k + 3, tail, 0, 0, -0.6);
      rig.put(k + 4, hang(tail, 0, 0, -0.65, Math.sin(time * 1.1 + i * 1.4 - 0.8) * (0.16 + cow.speed * 0.3), 0, 0), 0, 0, -1.25);
      for (const x of [-1, 1]) rig.put(k + (x < 0 ? 5 : 6), hang(body, x * 0.45, -0.36, 0.6, Math.sin(time * 0.9 + i + x) * 0.22, 0, x * 0.1), x * 0.45, -0.36, 0.6);
      const swing = Math.sin(time * 2.1 + i * 2) * (0.12 + cow.speed * 0.35);
      rig.put(k + 7, hang(neck, 0, -0.38, 0.32, -0.2 + swing * 0.6, 0, swing));
      cow.bell = (cow.bell ?? cow.late * 4) - dt * (1 + cow.speed * 3);
      if (cow.bell < 0) {
        cow.bell = 2.4 + cow.late * 3;
        if (away < 46) wild.sound.cowbell(1 - away / 46, i);
      }
      if (cow.size > 0.9 && (!best || away < best.away)) best = { away, cow, high };
    });
    if (time > (this.nextMoo ?? 0) && best.away < 40) {
      this.nextMoo = time + 9 + Math.random() * 12;
      wild.sound.moo(1 - best.away / 40);
    }
    const { cow, high } = best;
    this.best = cow;
    this.at.set(cow.x, cow.y + high, cow.z);
    this.front.set(Math.sin(cow.yaw), 0, Math.cos(cow.yaw));
    return true;
  }
  portrait() {
    return { at: this.at.clone().addScaledVector(this.front, -0.3), front: this.front, far: 7, turn: 0.95, high: 1.1, others: this.herd.filter((cow) => cow !== this.best).map(({ x, z, y }) => ({ x, z, foot: y, top: y + 2.4, wide: 1.4 })) };
  }
}
