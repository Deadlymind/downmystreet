// Three old petrol pumps, and one of them is not a pump. It has kept the job, though: it fills up tanks.
import * as THREE from "../../vendor/three.module.min.js";
import { snake } from "../world/furniture.js";
import { between, hang, rig } from "./skin.js";
import { clamp, mix, near, on, smooth } from "./motion.js";

const [ARMS, JOINTS] = [8, 6];
const [STAND, HEAD, EYE, LID, ARM, HOSE] = [0, 1, 2, 4, 6, 6 + 8 * 6];
export const BONES = HOSE + 1;
const S = 1.45;
const LONG = 0.46;
const RED = [0.62, 0.05, 0.035];
const CREAM = "#e6dbba";
const UP = new THREE.Vector3(0, 1, 0);
/** The half width and depth of a pump. */
const [WIDE, DEEP] = [0.4, 0.27];

export function shape(s) {
  // The two that really are pumps, and the body of the third.
  for (const k of [-1, 0, 1]) {
    const x = k * 1.8;
    const old = { bone: STAND, gloss: 0.6, grow: k ? 0.5 : 0.2 };
    const at = (px, y, z) => ({ ...old, at: [x + px, y, z] });
    s.box(1.25, 0.16, 0.86, "#8f8d84", { ...old, gloss: 0.1, at: [x, 0.06, 0] });
    s.pushed([[-DEEP, 0], [DEEP, 0], [DEEP, 1.32], [DEEP * 0.82, 1.48], [DEEP * 0.4, 1.56], [-DEEP * 0.4, 1.56], [-DEEP * 0.82, 1.48], [-DEEP, 1.32]], WIDE * 2, RED, { ...old, at: [x, 0.12, 0] }, 0.05);
    for (const z of [-1, 1]) {
      s.box(0.6, 0.42, 0.03, CREAM, at(0, 1.18, z * (DEEP + 0.045))).box(0.48, 0.12, 0.03, "#10130f", at(0, 1.27, z * (DEEP + 0.058))).box(0.48, 0.1, 0.03, "#10130f", at(0, 1.1, z * (DEEP + 0.058)));
      for (let i = 0; i < 5; i++) s.box(0.055, 0.075, 0.02, CREAM, at(-0.18 + i * 0.09, 1.27, z * (DEEP + 0.07)));
      s.box(0.64, 0.035, 0.03, "#c9ccc6", { ...at(0, 0.78, z * (DEEP + 0.05)), gloss: 1 }).box(0.64, 0.035, 0.03, "#c9ccc6", { ...at(0, 0.68, z * (DEEP + 0.05)), gloss: 1 });
    }
    // The hose hangs at the side. The one in the middle is needed.
    s.box(0.07, 0.3, 0.16, "#20262a", at(WIDE + 0.08, 0.98, 0));
    if (k) {
      s.tube(0.05, 0.06, 0.2, "#c9ccc6", { ...at(0, 1.72, 0), gloss: 1 }, 12).ball(0.235, "#f0e9d2", { ...at(0, 1.98, 0), gloss: 0.8, grow: 0.25, glow: 0.12, size: [1, 1, 0.5] }, 20, 14).ring(0.235, 0.03, "#b32018", { ...at(0, 1.98, 0) }, 8, 26);
      s.bent([[0.44, 1.12, 0], [0.62, 1.02, 0.02], [0.7, 0.6, 0.05], [0.6, 0.24, 0.05], [0.5, 0.36, 0], [0.44, 0.62, 0]].map(([a, b, c]) => [x + a, b, c]), 0.03, "#15191a", old, 26, 7).box(0.06, 0.26, 0.07, "#8f9691", { ...at(WIDE + 0.14, 1.03, 0), gloss: 1 });
    }
  }
  // Its head, in the place where the lamp was.
  s.turned([[0.001, 0.98], [0.2, 0.95], [0.36, 0.82], [0.42, 0.62], [0.38, 0.4], [0.27, 0.2], [0.24, 0.06], [0.3, -0.06], [0.34, -0.14], [0.2, -0.22], [0.001, -0.24]], "#ffffff", { bone: HEAD, gloss: 0.55, turn: [-0.5, 0, 0], at: [0, 0.02, -0.04], tint: (v, c) => (Math.sin(v.x * 21) * Math.sin(v.y * 19) * Math.sin(v.z * 23) > 0.32 ? c.set("#b8a08c") : c.set("#ffffff")).toArray() }, 26);
  for (const x of [-1, 1]) {
    s.tube(0.045, 0.06, 0.2, "#e8ddd0", { bone: HEAD, gloss: 0.6, at: [x * 0.17, 0.02, 0.27], turn: [1.2, x * 0.5, 0] }, 10);
    const i = x > 0 ? 1 : 0;
    s.ball(0.115, "#f6d774", { bone: EYE + i, gloss: 1, glow: 0.25 }, 18, 12).box(0.15, 0.036, 0.05, "#050505", { bone: EYE + i, gloss: 1, at: [0, 0, 0.1] });
    // Its lids are the colour of the pump.
    for (const top of [1, -1]) s.add(new THREE.SphereGeometry(0.13, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), "#ffffff", { bone: LID + i, gloss: 0.55, turn: [top > 0 ? 0 : Math.PI, 0, 0], ...(top > 0 ? {} : { size: [0.98, 0.98, 0.98] }) });
    s.tube(0.06, 0.045, 0.24, "#ffffff", { bone: HEAD, gloss: 0.5, at: [0.3 * x * (x > 0 ? 1 : 0.001), 0.06, -0.12], turn: [0.4, 0, -1.1] }, 10);
  }
  // Eight arms. Each joint is as long as the next; the arm gets thinner to the end.
  for (let a = 0; a < ARMS; a++) {
    const first = ARM + a * JOINTS;
    const bone = (x, y, z) => {
      const k = clamp(z / LONG, 0, JOINTS - 1.0001);
      return [first + Math.floor(k), first + Math.floor(k) + 1, k % 1];
    };
    const thick = (v) => 0.105 * (1 - v) ** 0.8 + 0.012;
    s.add(snake(Array.from({ length: 8 }, (_, i) => [0, 0, (i / 7) * LONG * (JOINTS - 0.2)]), thick, 30, 9), "#ffffff", { bone, gloss: 0.55 });
    for (let i = 0; i < 15; i++) {
      const v = 0.05 + i * 0.06;
      const r = thick(v);
      for (const x of [-1, 1]) s.tube(r * 0.34, r * 0.42, 0.022, "#f3dccb", { bone, gloss: 0.6, at: [x * r * 0.42, -r * 0.88, v * LONG * (JOINTS - 0.2)] }, 7);
    }
  }
  // What it holds in one of them.
  s.box(0.075, 0.09, 0.3, "#c9ccc6", { bone: HOSE, gloss: 1, at: [0, 0, 0.1] }).bent([[0, 0, 0.22], [0, 0, 0.4], [0, -0.07, 0.52]], 0.026, "#c9ccc6", { bone: HOSE, gloss: 1 }, 10, 8).bent([[0, -0.04, 0.02], [0, -0.16, 0.06], [0, -0.14, 0.2], [0, -0.04, 0.22]], 0.015, "#20262a", { bone: HOSE, gloss: 0.8 }, 12, 6).tube(0.05, 0.05, 0.09, "#b32018", { bone: HOSE, gloss: 0.7, at: [0, 0, 0.26], turn: [Math.PI / 2, 0, 0] }, 12);
}

const V = Array.from({ length: 10 }, () => new THREE.Vector3());
const AWAKE = [0.95, 0.3, 0.07];

export class Octopus {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.pump;
    const { x, z, ux, uz } = den;
    this.p = new THREE.Vector3(x, Math.min(wild.ground(x, z), wild.ground(x + ux * 2.6, z + uz * 2.6), wild.ground(x - ux * 2.6, z - uz * 2.6)) - 0.02, z);
    this.yaw = Math.atan2(-uz, ux);
    this.at = this.p.clone().setY(this.p.y + 2.4);
    this.front = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    this.awake = 0;
    this.give = 0;
    this.full = false;
    this.size = 1.8;
    this.meet = 17;
    this.nodes = Array.from({ length: ARMS }, () => Array.from({ length: JOINTS + 1 }, () => new THREE.Vector3()));
    this.look = 0;
  }
  update(dt, time, see) {
    const { first, p, wild, nodes, at } = this;
    const { p: boat } = see;
    const far = boat.distanceTo(at);
    if (far > 120) return false;
    const stand = hang(null, p.x, p.y, p.z, 0, this.yaw, 0, S);
    rig.put(first + STAND, stand);
    // As long as somebody only passes by, it is a petrol pump.
    const calm = see.v.length() < 4.2;
    const wakes = far < 15 && (calm || this.awake > 0.5);
    this.awake = near(this.awake, wakes ? 1 : 0, wakes ? 1.6 : 0.7, dt);
    const { awake } = this;
    const wants = see.playing && wild.thirsty() && !this.full && far < 8.4 && calm && awake > 0.8;
    this.give = near(this.give, wants ? 1 : 0, wants ? 1.5 : 2.4, dt);
    const { give } = this;
    if (give > 0.86 && !this.full) {
      this.time = (this.time ?? 0) + dt;
      wild.pour(dt * 24, at);
      if (this.time > 4) {
        this.full = true;
        wild.say("full");
      }
    }
    const look = Math.atan2(see.eye.x - at.x, see.eye.z - at.z) - this.yaw;
    this.look = near(this.look, clamp(Math.atan2(Math.sin(look), Math.cos(look)), -1.3, 1.3) * awake, 3, dt);
    const breath = Math.sin(time * 1.5) * 0.03;
    const head = hang(stand, 0, 1.8 + awake * 0.12 + breath * 0.5, 0, 0.1 * awake + Math.sin(time * 0.7) * 0.04 * awake, this.look, 0, 1 + breath * (0.4 + awake));
    rig.put(first + HEAD, head);
    // Red like the pump; orange, as soon as there is somebody to talk to.
    const wave = 0.85 + Math.sin(time * 2.2) * 0.15 * awake;
    const c = [0, 1, 2].map((i) => mix(RED[i] * 1.05, AWAKE[i] * wave, awake));
    rig.light(first + HEAD, 1, ...c);
    const open = smooth(0.25, 0.8, awake) * (Math.sin(time * 0.83) > 0.982 ? 0.1 : 1);
    for (const i of [0, 1]) {
      const x = i ? 1 : -1;
      const eye = hang(head, x * 0.21, 0.07, 0.37, 0, x * 0.34, 0);
      rig.put(first + EYE + i, hang(eye, 0, 0, 0, clamp((at.y - see.eye.y) / Math.max(5, far), -0.5, 0.5), clamp(look - this.look - x * 0.34, -0.5, 0.5), 0));
      // Closed lids are a ball around the eye; they roll back over it.
      rig.put(first + LID + i, hang(eye, 0, 0, -0.045 * open, 0, 0, 0, 1 - 0.12 * open));
      rig.light(first + LID + i, 1, ...c);
    }

    // The arms lie round the pump like ropes. One of them lets go.
    for (let a = 0; a < ARMS; a++) {
      const side = a % 2 ? 1 : -1;
      const start = (a / ARMS) * 6.283 + 0.39;
      const holds = a === 1;
      const row = nodes[a];
      for (let j = 0; j <= JOINTS; j++) {
        const t = j / JOINTS;
        const turnBy = start + side * t * (2.1 + (a % 3) * 0.35) + Math.sin(time * 0.8 + a * 1.7 - j * 0.6) * 0.07 * (0.4 + awake);
        const [cs, sn] = [Math.cos(turnBy), Math.sin(turnBy)];
        // Round the corners of the box, not through them.
        const r = 1 / Math.max(Math.abs(sn) / (WIDE + 0.13), Math.abs(cs) / (DEEP + 0.15));
        const round = Math.min(r, 0.56) * (j ? 1 : 0.42) + Math.sin(time * 1.1 + a * 2 + j) * 0.02 * awake;
        const y = 1.7 + awake * 0.08 - t * (1.18 + (a % 4) * 0.13) - (j ? 0.06 : 0);
        on(stand, sn * round, y, cs * round, V[0]);
        if (holds || (a === 4 && awake > 0)) {
          // The first one brings the hose to the boat, the fifth waves.
          const from = on(stand, Math.sin(start) * 0.3, 1.72, Math.cos(start) * 0.24, V[1]);
          if (holds) {
            const to = V[2].copy(boat).addScaledVector(V[3].subVectors(at, boat).normalize(), 1.7);
            V[4].lerpVectors(from, to, t);
            V[4].y += Math.sin(t * Math.PI) * 0.7 + Math.sin(time * 1.7 - j) * 0.05;
            V[0].lerp(V[4], smooth(0, 1, give));
          } else {
            const wavy = Math.sin(time * 3.1 - j * 0.5) * 0.24 * t;
            on(stand, Math.sin(start) * (0.3 + t * 0.7) + wavy, 1.72 + Math.sin(t * 1.9) * 1.05, Math.cos(start) * (0.3 + t * 0.7) + 0.5 * t, V[4]);
            V[0].lerp(V[4], smooth(0.45, 1, awake) * (1 - give * 0.6));
          }
        }
        row[j].copy(V[0]);
      }
      for (let j = 0; j < JOINTS; j++) {
        const out = V[5].subVectors(row[j], on(stand, 0, (row[j].y - p.y) / S, 0, V[6]));
        const m = between(row[j], row[j + 1], out.lengthSq() > 0.01 ? out : UP, LONG, S);
        rig.put(first + ARM + a * JOINTS + j, m, 0, 0, j * LONG);
        rig.light(first + ARM + a * JOINTS + j, 1, ...c);
      }
      if (holds) {
        const [e, f] = [row[JOINTS], V[7].subVectors(row[JOINTS], row[JOINTS - 1])];
        if (awake > 0.3) rig.put(first + HOSE, between(e, f.add(e), UP, 0, S * smooth(0.3, 0.7, awake)));
        else rig.hide(first + HOSE);
      }
    }
    at.set(p.x, p.y + 2.05 * S, p.z);
    this.front.set(Math.sin(this.yaw + this.look), 0, Math.cos(this.yaw + this.look));
    // A pump is only a pump until it opens its eyes.
    this.shy = awake < 0.75;
    return true;
  }
  lights(add) {
    for (const k of [-1, 1]) add(this.p.x + this.den.ux * 2.6 * k, this.p.y + 3.2, this.p.z + this.den.uz * 2.6 * k, 8, 0.62, 0.55, 0.38);
  }
  portrait() {
    const { p, den } = this;
    // The other two pumps must not stand in front of it.
    const others = [-2.6, 2.6].map((k) => ({ x: p.x + den.ux * k, z: p.z + den.uz * k, foot: p.y, top: p.y + 3.4, wide: 1 }));
    return { at: this.at.clone().setY(this.at.y - 0.95), front: this.front, far: 6.4, turn: 0.4, high: 0.7, others };
  }
}
