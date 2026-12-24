// There is a letterbox near every front door. In this town it has legs, and it only uses them while nobody is looking.
import * as THREE from "../../vendor/three.module.min.js";
import { rings } from "../world/shapes.js";
import { between, hang, rig } from "./skin.js";
import { clamp, knee, mix, near, on, smooth, turn } from "./motion.js";

const [BODY, FLAP, EYE, CLAW, LEG] = [0, 1, 2, 4, 8];
export const BONES = LEG + 12;
const S = 1.3;
const [THIGH, SHIN] = [0.42, 0.56];
const LONG = { turn: [Math.PI / 2, 0, 0] };
const UP = new THREE.Vector3(0, 1, 0);
const LEGS = Array.from({ length: 6 }, (_, i) => {
  const [side, k] = [i % 2 ? 1 : -1, i >> 1];
  return { side, k, hip: [side * 0.24, 0.1, 0.2 - k * 0.2], foot: [side * (0.72 + (k === 1 ? 0.12 : 0)), 0, 0.55 - k * 0.5] };
});
/** How far up the slot is, and how far in front. */
const SLOT = { pillar: [1.34, 0.4], chest: [1.02, 0.36], box: [1.18, 0.24] };

/** The same animal lives in whatever hangs or stands at the corner in this country. */
export function shape(s, { form, paint }) {
  const tin = { bone: BODY, gloss: 0.65, grow: 0.22 };
  const at = (x, y, z) => ({ ...tin, at: [x, y, z] });
  const [high, deep] = SLOT[form];
  if (form === "pillar") {
    s.turned([[0.001, 0], [0.42, 0], [0.42, 0.24], [0.39, 0.27]], "#161a1b", tin, 30);
    s.turned([[0.385, 0.26], [0.38, 0.3], [0.38, 1.52], [0.4, 1.54], [0.47, 1.56], [0.48, 1.64], [0.44, 1.68], [0.36, 1.75], [0.16, 1.82], [0.001, 1.83]], paint, tin, 30);
    for (let i = 0; i < 30; i++) s.ball(0.022, paint, { ...tin, at: [Math.sin(i * 0.2094) * 0.475, 1.545, Math.cos(i * 0.2094) * 0.475] }, 6, 4);
    s.bent(Array.from({ length: 9 }, (_, i) => [Math.sin((i / 8 - 0.5) * 1.2) * 0.388, 0.42, Math.cos((i / 8 - 0.5) * 1.2) * 0.388]), 0.012, "#1a1a1a", { bone: BODY }, 10, 5);
    s.bent(Array.from({ length: 9 }, (_, i) => [Math.sin((i / 8 - 0.5) * 1.2) * 0.388, 1.16, Math.cos((i / 8 - 0.5) * 1.2) * 0.388]), 0.012, "#1a1a1a", { bone: BODY }, 10, 5);
  } else if (form === "chest") {
    // A round-topped box on four short legs.
    s.pushed([[-0.34, 0.16], [0.34, 0.16], [0.34, 1.04], [0.31, 1.18], [0.24, 1.29], [0.13, 1.36], [0, 1.385], [-0.13, 1.36], [-0.24, 1.29], [-0.31, 1.18], [-0.34, 1.04]], 0.72, paint, tin, 0.025);
    for (const x of [-1, 1]) for (const z of [-1, 1]) s.box(0.07, 0.2, 0.07, paint, at(x * 0.3, 0.08, z * 0.28));
    s.box(0.6, 0.02, 0.02, "#1a1a1a", at(0, 0.84, 0.345)).box(0.44, 0.16, 0.012, "#e9e4d2", at(0, 0.52, 0.346)).box(0.36, 0.03, 0.016, "#7a1f1a", at(0, 0.55, 0.348));
  } else {
    // A box on a post, with a small roof against the rain.
    s.tube(0.055, 0.055, 0.7, "#4c5654", at(0, 0.35, -0.02), 12).tube(0.2, 0.24, 0.06, "#4c5654", at(0, 0.03, -0.02), 16);
    s.pushed([[-0.22, 0.62], [0.2, 0.62], [0.2, 1.4], [0.12, 1.5], [-0.22, 1.54]], 0.66, paint, tin, 0.03);
    s.box(0.74, 0.03, 0.52, paint, { ...tin, at: [0, 1.545, 0.0], turn: [0.16, 0, 0] });
    s.box(0.4, 0.2, 0.012, "#e9e4d2", at(0, 0.86, 0.234)).box(0.3, 0.025, 0.016, "#1a1a1a", at(0, 0.91, 0.236)).box(0.3, 0.025, 0.016, "#1a1a1a", at(0, 0.86, 0.236)).box(0.2, 0.025, 0.016, "#1a1a1a", at(-0.05, 0.81, 0.236));
  }
  if (form === "pillar") s.box(0.24, 0.28, 0.02, "#f0ead8", at(0, 0.86, 0.392)).box(0.17, 0.02, 0.026, "#1a1a1a", at(0, 0.94, 0.393)).box(0.17, 0.02, 0.026, "#1a1a1a", at(0, 0.88, 0.393)).box(0.12, 0.02, 0.026, "#1a1a1a", at(-0.025, 0.82, 0.393));
  // The slot, the flap over it, and a letter that never was collected.
  s.box(0.4, 0.13, 0.06, "#050505", { bone: BODY, at: [0, high, deep - 0.02] }).box(0.46, 0.03, 0.05, paint, at(0, high - 0.08, deep)).box(0.46, 0.03, 0.05, paint, at(0, high + 0.08, deep));
  s.box(0.41, 0.13, 0.018, paint, { bone: FLAP, gloss: 0.7, at: [0, -0.065, 0.01] }).box(0.12, 0.018, 0.03, "#c9ccc6", { bone: FLAP, gloss: 1, at: [0, -0.1, 0.025] });
  s.box(0.2, 0.012, 0.16, "#efe7d0", { bone: BODY, gloss: 0.1, at: [0.08, high - 0.045, deep + 0.05], turn: [0.25, 0.2, 0] });
  // Whoever lives in it.
  for (const i of [0, 1]) {
    s.add(rings(6, 10, (t, a) => [Math.cos(a) * 0.026, Math.sin(a) * 0.026, -0.2 + t * 0.2]), "#c8552a", { bone: EYE + i, gloss: 0.6 });
    s.ball(0.062, "#f3e6c4", { bone: EYE + i, gloss: 1, glow: 0.35, at: [0, 0, 0.03] }, 14, 10).ball(0.034, "#050505", { bone: EYE + i, gloss: 1, at: [0, 0.002, 0.072] }, 10, 8);
    const b = CLAW + i * 2;
    s.turned([[0.001, -0.02], [0.05, 0], [0.06, 0.12], [0.045, 0.3], [0.001, 0.33]], "#c8552a", { bone: b, gloss: 0.5, ...LONG }, 9);
    s.ball(0.1, "#c8552a", { bone: b + 1, gloss: 0.6, at: [0, 0, 0.12], size: [0.7, 1, 1.4] }, 12, 9).tube(0.045, 0.004, 0.2, "#e2a56b", { bone: b + 1, gloss: 0.7, at: [0, -0.045, 0.3], turn: [-Math.PI / 2 + 0.1, 0, 0] }, 8).tube(0.045, 0.004, 0.2, "#c8552a", { bone: b + 1, gloss: 0.7, at: [0, 0.06, 0.29], turn: [-Math.PI / 2 - 0.3, 0, 0] }, 8);
  }
  LEGS.forEach((_, i) => {
    const b = LEG + i * 2;
    s.turned([[0.001, -0.02], [0.045, 0], [0.058, 0.14], [0.04, THIGH], [0.001, THIGH + 0.03]], "#c8552a", { bone: b, gloss: 0.5, grow: 0.15, ...LONG }, 9);
    s.turned([[0.001, -0.02], [0.04, 0.02], [0.042, 0.12], [0.022, 0.4], [0.002, SHIN]], "#a8431f", { bone: b + 1, gloss: 0.5, grow: 0.15, ...LONG }, 8);
  });
}

const V = Array.from({ length: 9 }, () => new THREE.Vector3());

export class Letterbox {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.post;
    this.p = new THREE.Vector3(den.x, wild.ground(den.x, den.z), den.z);
    this.yaw = den.yaw;
    this.up = 0;
    this.peek = 0;
    this.moved = 0;
    this.unseen = 0;
    this.still = 0;
    this.at = this.p.clone().setY(this.p.y + 1.2);
    this.front = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.feet = LEGS.map(() => ({ at: new THREE.Vector3(0, -99, 0), from: new THREE.Vector3(), to: new THREE.Vector3(), t: 1 }));
    this.size = 1.4;
    this.meet = 12;
    this.shy = true;
  }
  /** Is anybody looking at it? */
  watched(see) {
    const { wild, at } = this;
    const v = V[0].copy(at).project(wild.game.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.12 || Math.abs(v.y) > 1.16) return false;
    const way = V[1].subVectors(at, see.eye);
    const long = way.length();
    return long < 46 && wild.solid.look(see.eye, way.divideScalar(long), long, 0.05) > long - 2.4;
  }
  update(dt, time, see) {
    const { wild, first, p, den, feet, at } = this;
    const far = Math.hypot(see.p.x - p.x, see.p.z - p.z);
    if (far > 110) return false;
    const seen = this.watched(see);
    this.unseen = seen ? 0 : this.unseen + dt;
    // Not one step while somebody is looking. As soon as nobody is, it comes closer.
    let run = 0;
    if (see.playing && this.unseen > 0.25 && far > 6.8 && Math.hypot(p.x - den.x, p.z - den.z) < 34 && this.peek < 0.1) {
      const want = Math.atan2(see.p.x - p.x, see.p.z - p.z);
      let best = null;
      for (const off of [0, 0.5, -0.5, 1, -1, 1.6, -1.6]) {
        const a = want + off;
        const [x, z] = [p.x + Math.sin(a) * 1.3, p.z + Math.cos(a) * 1.3];
        if (Math.hypot(x - den.x, z - den.z) > 33) continue;
        if (!wild.solid.blocked(x, z, wild.ground(x, z) + 0.9, 0.85)) {
          best = a;
          break;
        }
      }
      if (best !== null) {
        run = 1;
        this.yaw = turn(this.yaw, best, 9, dt);
        const step = Math.min(3.1 * dt, Math.max(0, far - 6.6));
        p.x += Math.sin(this.yaw) * step;
        p.z += Math.cos(this.yaw) * step;
        this.moved += step;
        if (time > (this.tick ?? 0)) {
          this.tick = time + 0.075;
          wild.sound.foot(wild.loud(p, 34) * 1.2);
        }
      }
    } else if (!seen && far < 12) this.yaw = turn(this.yaw, Math.atan2(see.p.x - p.x, see.p.z - p.z), 6, dt);
    if (seen && this.moved > 3.5) {
      this.moved = 0;
      this.trips = (this.trips ?? 0) + 1;
      wild.say("moved");
    }
    p.y = near(p.y, wild.ground(p.x, p.z), 8, dt);
    // Caught in the act it drops down at once, and has always been standing there.
    this.up = near(this.up, run, run ? 14 : 26, dt);
    if (seen) this.up = 0;
    // Whoever stays with it for a while gets to see who it is.
    const calm = seen && far < 10 && see.v.length() < 2.4;
    this.still = calm ? this.still + dt : Math.max(0, this.still - dt * 0.4);
    this.peek = near(this.peek, this.still > 1.6 && far < 12.5 ? 1 : 0, this.still > 1.6 ? 3 : 8, dt);
    const { up, peek } = this;
    this.shy = peek < 0.7;
    const shake = peek * (1 - peek) * 0.25;
    const lift = (up * 0.3 + peek * 0.05) * S;
    const body = hang(null, p.x, p.y + lift + Math.abs(Math.sin(time * 19)) * 0.05 * up, p.z, up * 0.1, this.yaw + Math.sin(time * 31) * shake, Math.sin(time * 19) * 0.06 * up + (up < 0.05 && peek < 0.05 ? 0.035 : 0), S);
    rig.put(first + BODY, body);
    const [high, deep] = SLOT[den.form];
    rig.put(first + FLAP, hang(body, 0, high + 0.065, deep + 0.03, -1.35 * smooth(0, 0.5, peek), 0, 0));
    const look = Math.atan2(see.eye.x - p.x, see.eye.z - p.z) - this.yaw;
    const turned = clamp(Math.atan2(Math.sin(look), Math.cos(look)), -0.8, 0.8);
    const out = smooth(0.35, 1, peek);
    const lid = Math.sin(time * 1.1) > 0.98 ? 0.4 : 1;
    for (const i of [0, 1]) {
      const x = i ? 1 : -1;
      if (out > 0.01) rig.put(first + EYE + i, hang(body, x * 0.085, high + Math.sin(time * 1.6 + i) * 0.008, deep - 0.09 + out * 0.16, -0.05, turned, 0, lid));
      else rig.hide(first + EYE + i);
      // One claw comes out below, and waves.
      const show = Math.max(up, i ? smooth(0.6, 1, peek) * smooth(3.2, 4.4, this.still) : 0);
      const b = first + CLAW + i * 2;
      if (show > 0.02) {
        const [sx, sy, sz] = [x * 0.26, 0.12, 0.26];
        const wave = i && up < 0.3 ? Math.sin(time * 7) * 0.16 : 0;
        const root = on(body, sx, sy, sz, V[2]);
        const mid = on(body, sx + x * 0.2 * show, sy + 0.1 * show, sz + 0.24 * show, V[3]);
        const tip = on(body, sx + x * (0.24 + wave) * show, sy + (up > 0.3 ? 0.12 : 0.52) * show, sz + 0.4 * show, V[4]);
        rig.put(b, between(root, mid, UP, 0.31, S * show));
        rig.put(b + 1, between(mid, tip, UP, 0, S * show));
      } else rig.hide(b, 2);
    }
    LEGS.forEach(({ hip, foot, side, k }, i) => {
      const b = first + LEG + i * 2;
      const one = feet[i];
      if (up < 0.03) return rig.hide(b, 2);
      const rest = on(body, foot[0] * up, 0, foot[2], V[5]);
      rest.x += Math.sin(this.yaw) * 0.16;
      rest.z += Math.cos(this.yaw) * 0.16;
      rest.y = wild.ground(rest.x, rest.z);
      const off = one.at.distanceTo(rest);
      if (off > 2.5) one.at.copy(rest);
      else if (one.t >= 1 && off > 0.3 && (i + k) % 2 === Math.floor(time * 9) % 2) {
        one.from.copy(one.at);
        one.to.copy(rest).addScaledVector(V[6].subVectors(rest, one.at), 0.5);
        one.t = 0;
      }
      if (one.t < 1) {
        one.t = Math.min(1, one.t + dt / 0.1);
        one.at.lerpVectors(one.from, one.to, one.t);
        one.at.y += Math.sin(one.t * Math.PI) * 0.2;
      }
      const root = on(body, ...hip, V[7]);
      const mid = knee(root, one.at, THIGH * S, SHIN * S, V[6].set(side * Math.cos(this.yaw) * 0.6, 1.1, -side * Math.sin(this.yaw) * 0.6), V[8]);
      rig.put(b, between(root, mid, UP, THIGH, S * mix(0.4, 1, up)));
      rig.put(b + 1, between(mid, one.at, UP, SHIN, S * mix(0.4, 1, up)));
    });
    at.set(p.x, p.y + 1.05 * S, p.z);
    this.front.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    return true;
  }
  portrait() {
    return { at: this.at.clone().setY(this.at.y + 0.1), front: this.front, far: 4.1, turn: 0.42, high: 0.5 };
  }
}
