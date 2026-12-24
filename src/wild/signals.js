// Garden eels at the crossings. Each has slipped into an old traffic light, and they still take the job seriously.
import * as THREE from "../../vendor/three.module.min.js";
import { rings, skin } from "../world/shapes.js";
import { hang, rig } from "./skin.js";
import { clamp, near, turn } from "./motion.js";

const MANY = 20;
const [SPINE, LAMPS] = [5, 3];
const EACH = SPINE + LAMPS;
export const BONES = MANY * EACH;
/** From the ground to the neck. */
const LONG = 3.3;
const STEP = LONG / (SPINE - 1);
const COLORS = [[1, 0.07, 0.03], [1, 0.52, 0.05], [0.08, 1, 0.42]];

export function shape(s) {
  for (let n = 0; n < MANY; n++) {
    const first = n * EACH;
    const bone = (x, y) => {
      const k = clamp(y / STEP, 0, SPINE - 1.0001);
      return [first + Math.floor(k), first + Math.floor(k) + 1, k % 1];
    };
    const head = first + SPINE - 1;
    // Pale skin with dark bands, like a pole somebody once painted.
    s.add(rings(20, 8, (t, a) => [Math.cos(a) * (0.17 - t * 0.05), -0.5 + t * (LONG + 0.5), Math.sin(a) * (0.17 - t * 0.05)], true), "#ffffff", { bone, gloss: 0.5, grow: 0.12, tint: (v, c) => (Math.sin(v.y * 7.5 + n) > 0.35 ? c.set("#27302f") : v.z > 0.02 ? c.set("#d8d2b4") : c.set("#7e8a78")).toArray() });
    const [position, index] = [[], []];
    for (let i = 0; i <= 24; i++) {
      const y = 0.5 + (i / 24) * (LONG - 0.7);
      position.push(0, y, -0.1, 0, y + 0.03, -0.1 - (0.17 + (i % 2) * 0.03) * Math.min(1, i / 4, (24 - i) / 3));
      if (i) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2, i * 2 - 1, i * 2 + 1);
    }
    s.add(skin(position, index), "#b0452c", { bone, gloss: 0.4, through: 0.8 });
    const box = { bone: head, gloss: 0.6, grow: 0.08 };
    s.box(0.52, 1.36, 0.3, "#1b211f", { ...box, at: [0, LONG + 0.62, 0] }).tube(0.26, 0.26, 0.3, "#1b211f", { ...box, at: [0, LONG + 1.3, 0], turn: [Math.PI / 2, 0, 0] }, 16).tube(0.26, 0.26, 0.3, "#1b211f", { ...box, at: [0, LONG - 0.05, 0], turn: [Math.PI / 2, 0, 0] }, 16).box(0.74, 1.98, 0.03, "#c9c3a8", { ...box, grow: 0.35, at: [0, LONG + 0.62, -0.13] });
    for (let i = 0; i < 3; i++) {
      const y = LONG + 1.12 - i * 0.48;
      s.ring(0.185, 0.03, "#0c0f0e", { ...box, at: [0, y, 0.15] }, 5, 16);
      // A lid over every lamp, and a pupil in it: they look at whoever comes along.
      s.add(
        rings(1, 28, (t, a) => {
          const k = a / Math.PI;
          const [r, along] = k <= 1 ? [0.225, k] : [0.205, 2 - k];
          return [Math.cos(along * 3.4 - 0.13) * r, y + Math.sin(along * 3.4 - 0.13) * r, 0.13 + t * (0.1 + 0.2 * Math.sin(along * 3.14))];
        }),
        "#141a18",
        box,
      );
      s.ball(0.17, COLORS[i], { bone: first + SPINE + i, glow: 1, gloss: 0.9, at: [0, 0, 0], size: [1, 1, 0.42] }, 14, 8).ball(0.075, "#040404", { bone: first + SPINE + i, gloss: 1, at: [0, 0, 0.055], size: [0.5, 1.15, 0.34] }, 8, 6);
    }
  }
}

export class Signals {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.lights;
    this.eels = den.crossings
      .flatMap(({ x, z, posts }) => posts.map(([px, pz], i) => ({ x: px, z: pz, y: wild.ground(px, pz), cx: x, cz: z, yaw: Math.atan2(x - px, z - pz), up: 0, late: (i * 0.37 + Math.abs(px)) % 1, look: 0 })))
      .slice(0, MANY);
    this.at = new THREE.Vector3(den.x, wild.ground(den.x, den.z) + 3.5, den.z);
    this.front = new THREE.Vector3(0, 0, 1);
    this.size = 2;
    this.meet = 30;
    this.now = this.was = 2;
    this.since = 0;
    this.shown = [];
    for (let i = this.eels.length * EACH; i < BONES; i++) rig.hide(this.first + i);
  }
  /** Red, amber, green: how near the Night Bus is, or how soon it will be. */
  sign(see) {
    const { bus, showAt, time } = see;
    if (showAt && showAt - time < 14) return showAt - time < 7 ? 0 : 1;
    if (!bus?.bus.mesh.visible) return 2;
    const far = bus.far ?? 999;
    if (bus.state === "hunt" || far < 62) return 0;
    return far < 105 ? 1 : 2;
  }
  update(dt, time, see) {
    const { eels, first, wild } = this;
    const { p } = see;
    const want = this.sign(see);
    this.since += dt;
    // From green to red there is always amber in between.
    if (want !== this.now && this.since > 1.1) {
      this.was = this.now;
      this.now += Math.sign(want - this.now);
      this.since = 0;
      if (this.now === 0) this.red = true;
    }
    let best = null;
    let any = false;
    this.shown.length = 0;
    eels.forEach((eel, n) => {
      const i = first + n * EACH;
      const far = Math.hypot(eel.x - p.x, eel.y + 2 - p.y, eel.z - p.z);
      if (far > 120) return rig.hide(i, EACH);
      any = true;
      const shy = see.ping < 1.6 && Math.abs(see.ping * 78 - far) < 14 && far < 40;
      if (shy) eel.shy = 2.4;
      eel.shy = Math.max(0, (eel.shy ?? 0) - dt);
      const goal = far < 4.6 || eel.shy > 0 ? 0 : 1;
      eel.up = near(eel.up, goal, goal ? 1.1 + eel.late * 0.5 : 6.5, dt);
      const up = eel.up;
      const seeing = far < 34;
      eel.yaw = turn(eel.yaw, seeing ? Math.atan2(see.eye.x - eel.x, see.eye.z - eel.z) : Math.atan2(eel.cx - eel.x, eel.cz - eel.z), 1.8, dt);
      // The body comes out of the ground and leans into the current.
      const lean = 0.13 + Math.sin(time * 0.6 + eel.late * 5) * 0.05;
      const drop = (1 - up) * (LONG + 1.75);
      let [x, y, z] = [eel.x, eel.y - drop, eel.z];
      for (let k = 0; k < SPINE; k++) {
        const h = k / (SPINE - 1);
        const sway = Math.sin(time * 0.9 - h * 2 + eel.late * 6.28) * 0.2 * h;
        const nod = k === SPINE - 1 ? -0.06 : lean * h * 1.5;
        const m = hang(null, x, y, z, nod, eel.yaw, sway * 0.7);
        rig.put(i + k, m, 0, k * STEP, 0);
        x += Math.sin(eel.yaw) * Math.sin(nod) * STEP - Math.cos(eel.yaw) * Math.sin(sway * 0.7) * STEP;
        z += Math.cos(eel.yaw) * Math.sin(nod) * STEP + Math.sin(eel.yaw) * Math.sin(sway * 0.7) * STEP;
        y += Math.cos(nod) * STEP * Math.cos(sway * 0.7);
        if (k === SPINE - 1) {
          const glance = clamp((see.eye.y - y) / Math.max(4, far), -0.5, 0.5);
          for (let l = 0; l < 3; l++) {
            const on = l === (this.since > eel.late * 0.7 ? this.now : this.was);
            rig.put(i + SPINE + l, hang(m, Math.sin(time * 0.5 + eel.late * 9) * 0.02, 1.12 - l * 0.48 + glance * 0.05, 0.14));
            rig.light(i + SPINE + l, on ? 2.3 : 0.02, on ? 1 : 0.16, on ? 1 : 0.16, on ? 1 : 0.16);
          }
          if (up > 0.4) this.shown.push({ x: x + Math.sin(eel.yaw) * 0.6, y: y - 0.4, z: z + Math.cos(eel.yaw) * 0.6, far });
          if (up > 0.75 && (!best || far < best.far)) best = { far, x, y: y - 0.6, z, yaw: eel.yaw };
        }
      }
    });
    if (best) {
      this.at.set(best.x, best.y + 0.3, best.z);
      this.front.set(Math.sin(best.yaw), 0, Math.cos(best.yaw));
    }
    return any;
  }
  lights(add) {
    const [r, g, b] = COLORS[this.now];
    for (const p of this.shown.sort((a, b2) => a.far - b2.far).slice(0, 3)) add(p.x, p.y, p.z, 12, r * 1.15, g * 1.15, b * 1.15);
  }
  portrait() {
    return { at: this.at.clone().setY(this.at.y - 0.5), front: this.front, far: 5.4, turn: 0.34, high: -0.2, light: 3.4 };
  }
}
