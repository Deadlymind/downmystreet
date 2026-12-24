// The 6:04: an eel that has grown into a train. It still keeps to the rails, and it is three hundred years late.
import * as THREE from "../../vendor/three.module.min.js";
import { fin, rings, skin } from "../world/shapes.js";
import { snake } from "../world/furniture.js";
import { between, chain, rig, WAGON } from "./skin.js";

/** Metres between two bones, and how long the head, a carriage and the gap behind it are. */
const [STEP, HEAD, WAGONS, LONG, GAP] = [4, 3.2, 5, 12.2, 1];
const TAIL = HEAD + WAGONS * (LONG + GAP);
const END = TAIL + 7;
export const BONES = Math.ceil(END / STEP) + 1;
const UP = new THREE.Vector3(0, 1, 0);
/** Seconds between two trains. */
const REST = [16, 30];
/** The rails go on into the sand at both ends, deep enough for the whole animal. */
const TUNNEL = 28;

/** Half width, height and depth, so many metres behind the nose. */
const girth = (d) => {
  if (d < HEAD) {
    const t = 1 - d / HEAD;
    return [1.46 * (1 - t ** 2.6) ** 0.6, 0.12 + 1.83 * (1 - t ** 2.1) ** 0.62, 0.16 + 1.4 * (1 - t ** 3) ** 0.55];
  }
  if (d <= TAIL) return [1.46, 1.95, 1.56];
  const t = Math.max(0, 1 - (d - TAIL) / 7);
  return [0.05 + 1.2 * t ** 1.25, 0.12 + 1.6 * t ** 0.75, 0.12 + 1.3 * t ** 0.75];
};
const hull = (d, a, k = 1) => {
  const [w, up, down] = girth(d);
  const [c, s] = [Math.cos(a), Math.sin(a)];
  return [Math.sign(c) * Math.abs(c) ** 0.42 * w * k, Math.sign(s) * Math.abs(s) ** 0.62 * (s > 0 ? up : down) * k, -d];
};
/** Where the skin of the head is at a height. */
const cheek = (d, y) => {
  const [w, up, down] = girth(d);
  const s = Math.min(1, Math.abs(y) / (y > 0 ? up : down)) ** (1 / 0.62);
  return w * Math.sqrt(1 - s * s) ** 0.42;
};

export function shape(s) {
  const bone = chain(0, STEP, BONES);
  const loft = (rows, color, options) => s.add(rings(rows.length - 1, 32, (t, a) => hull(...((row) => [row[0], a, row[1]])(rows[Math.round(t * (rows.length - 1))]))), color, { bone, ...options });
  const span = (from, to, n) => Array.from({ length: n + 1 }, (_, i) => [from + ((to - from) * i) / n, 1]);
  loft([0, 0.03, 0.09, 0.2, 0.36, 0.58, 0.85, 1.2, 1.6, 2.1, 2.6, HEAD].map((d, i) => [d, i ? 1 : 0]), "#ffffff", { kind: WAGON, gloss: 0.6 });
  for (let k = 0; k < WAGONS; k++) {
    const from = HEAD + k * (LONG + GAP);
    const to = from + LONG;
    loft([[from, 0], [from, 0.9], [from + 0.05, 0.97], [from + 0.14, 1], ...span(from + 0.6, to - 0.6, 9), [to - 0.14, 1], [to - 0.05, 0.97], [to, 0.9], [to, 0]], "#ffffff", { kind: WAGON, gloss: 0.6 });
    // Between two carriages it is soft, and breathes.
    loft(Array.from({ length: 13 }, (_, i) => [to - 0.06 + (i / 12) * (GAP + 0.12), i % 2 ? 0.8 : 0.68]), "#7c1f1a", { gloss: 0.35, through: 0.4 });
    // One fin along the roof, and small ones where the wheels were.
    const n = 40;
    const [position, index] = [[], []];
    for (let i = 0; i <= n; i++) {
      const [t, d] = [i / n, from + 0.5 + ((LONG - 1) * i) / n];
      const high = (0.95 + (i % 2) * 0.16) * Math.min(1, t * 7, (1 - t) * 5) ** 0.6;
      position.push(0, 1.86, -d, 0, 1.92 + high * 0.55, -d - 0.12, 0, 1.92 + high, -d - 0.34);
      if (i) for (const j of [0, 1]) index.push(i * 3 + j, i * 3 - 3 + j, i * 3 + j + 1, i * 3 + j + 1, i * 3 - 3 + j, i * 3 - 2 + j);
    }
    let ray = 0;
    s.add(skin(position, index), "#ffffff", { bone, gloss: 0.4, through: 0.85, wave: (x, y) => Math.max(0, y - 1.9) * 0.2, tint: (v, c) => (Math.floor(ray++ / 3) % 2 ? c.set("#b4432a") : c.set("#56160f")).toArray() });
    for (const z of [-from - 2.1, -to + 2.5])
      for (const x of [-1, 1]) {
        const cuts = [[1.2, -0.95, z + 0.8, 1.2, -1.05, z - 0.8, 0.13], [1.85, -1.28, z + 0.5, 1.8, -1.34, z - 1, 0.07], [2.5, -1.7, z - 0.1, 2.45, -1.72, z - 1.2, 0.015]].map(([a, b, c, d, e, f, g]) => [a * x, b, c, d * x, e, f, g]);
        s.add(fin(cuts, [0, 1], x < 0), "#8f3221", { bone, gloss: 0.4, through: 0.6, wave: (px) => -Math.max(0, Math.abs(px) - 1.3) * 0.3 });
      }
  }
  loft([[TAIL, 0], [TAIL, 0.9], [TAIL + 0.1, 1], ...span(TAIL + 0.6, END, 12), [END + 0.05, 0]], "#ffffff", { kind: WAGON, gloss: 0.6 });
  s.pushed([[-TAIL - 2.4, 1.3], [-TAIL - 4.6, 1.75], [-END - 0.6, 1.9], [-END - 1.9, 1.2], [-END - 2.3, 0], [-END - 1.9, -1.1], [-END - 0.6, -1.6], [-TAIL - 4.6, -1.4], [-TAIL - 2.4, -1.1]], 0.06, "#9c3a26", { bone, gloss: 0.4, through: 0.8, wave: (x, y, z) => Math.max(0, -z - TAIL - 4) * 0.035 }, 0.02);
  for (const y of [0.55, 0.05]) s.ball(0.17, [1, 0.06, 0.03], { bone, glow: 3, at: [0, y, -END - 0.1] }, 12, 8);

  // The face: a headlamp, eyes that never close, and more teeth than a train needs.
  s.turned([[0.001, 0.02], [0.3, 0.02], [0.4, 0.2], [0.43, 0.42], [0.36, 0.42], [0.3, 0.28], [0.001, 0.22]], "#b98a3a", { bone: 0, gloss: 1, grow: 0.1, at: [0, 0.92, -0.42], turn: [Math.PI / 2, 0, 0] }, 28).ball(0.3, [1, 0.93, 0.74], { bone: 0, glow: 5, at: [0, 0.92, -0.14], size: [1, 1, 0.45] }, 18, 12);
  for (const x of [-1, 1]) {
    const at = [x * (cheek(1.75, 0.55) - 0.12), 0.55, -1.75];
    s.ball(0.36, "#0a1a16", { bone: 0, gloss: 0.8, at }, 18, 12).ball(0.31, [0.95, 0.62, 0.1], { bone: 0, gloss: 1, glow: 0.5, at: [at[0] + x * 0.085, at[1], at[2] + 0.03] }, 18, 12).ball(0.17, "#020303", { bone: 0, gloss: 1, at: [at[0] + x * 0.25, at[1], at[2] + 0.07] }, 14, 10);
    // Feelers.
    for (const [z, long] of [[-0.5, 1.5], [-0.9, 1.1]]) s.add(snake([[x * 0.42, -0.85, z], [x * 0.75, -1.25, z + 0.25], [x * 1.0, -1.5 - long * 0.12, z - 0.1], [x * 1.25, -1.45, z - long]], (v) => 0.055 * (1 - v * 0.85), 14, 6), "#d9c79a", { bone: 0, gloss: 0.5, wave: (px, py, pz) => Math.max(0, -pz - 0.2) * 0.09 });
  }
  const lip = [];
  for (let i = 0; i <= 22; i++) {
    const t = i / 11 - 1;
    const d = 0.05 + Math.abs(t) ** 1.7 * 2.7;
    const y = -0.36 + Math.abs(t) ** 2.6 * 0.52;
    lip.push([Math.sign(t) * Math.min(cheek(d, y), Math.abs(t) * 2.4), y, -d]);
  }
  s.bent(lip, 0.075, "#12070a", { bone: 0, gloss: 0.7 }, 44, 8);
  lip.slice(1, -1).forEach(([x, y, z], i) => {
    const down = i % 2 ? 1 : -1;
    const long = 0.2 + 0.2 * Math.abs(Math.sin(i * 2.3));
    s.tube(0.004, 0.062, long, "#efe6c8", { bone: 0, gloss: 0.7, at: [x * 1.015, y + down * long * 0.42, z + 0.035], turn: [down > 0 ? 0 : Math.PI, 0, 0] }, 6);
  });
  // The sign over the forehead still says when it left.
  const sign = (p) => [p[0], 2.24 + p[1], -1.02];
  s.box(1.5, 0.62, 0.2, "#101615", { bone: 0, gloss: 0.5, at: [0, 2.24, -1.16] }).box(1.6, 0.06, 0.26, "#b98a3a", { bone: 0, gloss: 1, at: [0, 2.57, -1.16] }).box(1.6, 0.06, 0.26, "#b98a3a", { bone: 0, gloss: 1, at: [0, 1.91, -1.16] });
  const lit = { bone: 0, glow: 2.6 };
  const amber = [1, 0.72, 0.24];
  s.bent([[-0.32, 0.2], [-0.45, 0.16], [-0.53, 0.02], [-0.53, -0.1], [-0.43, -0.2], [-0.32, -0.12], [-0.33, -0.01], [-0.43, 0.03], [-0.52, -0.05]].map(sign), 0.034, amber, lit, 26, 6);
  for (const y of [0.09, -0.11]) s.ball(0.045, amber, { ...lit, at: sign([-0.17, y]) }, 8, 6);
  s.ring(0.15, 0.034, amber, { ...lit, at: sign([0.1, 0]), size: [0.78, 1.38, 1] }, 6, 24);
  for (const [a, b] of [[[0.5, -0.2], [0.5, 0.2]], [[0.5, 0.2], [0.3, -0.07]], [[0.3, -0.07], [0.6, -0.07]]]) s.bent([sign(a), sign(b)], 0.034, amber, lit, 1, 6);
}

const [here, there, best] = Array.from({ length: 3 }, () => new THREE.Vector3());

export class Train {
  constructor(den, wild) {
    this.den = den;
    this.wild = wild;
    this.first = wild.bones.train;
    const { solid, ground } = wild;
    const flat = [];
    for (let i = 0; i < den.path.length; i += 2) flat.push([den.path[i], den.path[i + 1]]);
    // Over the ground, and over the roof of a station that stands in the way.
    const high = flat.map(([x, z]) => {
      const y = ground(x, z) + 2.5;
      return solid.blocked(x, z, y, 1.4) || solid.blocked(x, z, y + 1.8, 1.4) ? solid.topAt(x, z) + 2.7 : y;
    });
    const wide = high.map((_, i) => Math.max(...high.slice(Math.max(0, i - 2), i + 3)));
    const soft = wide.map((_, i) => {
      const some = wide.slice(Math.max(0, i - 4), i + 5);
      return some.reduce((a, b) => a + b, 0) / some.length;
    });
    this.path = flat.map(([x, z], i) => new THREE.Vector3(x, Math.max(soft[i], high[i]), z));
    for (const end of [0, 1]) {
      const [a, b] = end ? [this.path.at(-2), this.path.at(-1)] : [this.path[1], this.path[0]];
      const way = b.clone().sub(a).setY(0).normalize();
      for (let i = 1; i <= TUNNEL; i++) {
        const p = b.clone().addScaledVector(way, i * 4);
        p.y -= 14 * Math.min(1, (i / 11) ** 1.6);
        if (end) this.path.push(p);
        else this.path.unshift(p);
      }
    }
    this.long = (this.path.length - 1) * 4;
    this.halt = den.halt < 0 ? -1 : den.halt + TUNNEL * 4;
    this.way = 1;
    this.s = 0;
    this.speed = 0;
    this.wait = 8;
    this.stop = 0;
    this.at = new THREE.Vector3(0, -99, 0);
    this.front = new THREE.Vector3(0, 0, 1);
    this.back = [];
    this.near = 999;
    this.next = 0;
    this.eager = true;
    this.size = 5;
    this.meet = 34;
  }
  /** A place on the way, so many metres from its beginning. */
  along(s, into) {
    const k = Math.max(0, Math.min(this.path.length - 1.001, s / 4));
    const i = Math.floor(k);
    return into.copy(this.path[i]).lerp(this.path[i + 1], k - i);
  }
  /** The place on the rails that is nearest to somebody. */
  nearest(p) {
    let far = Infinity;
    let at = 0;
    for (let i = TUNNEL; i < this.path.length - TUNNEL; i++) {
      const d = Math.hypot(this.path[i].x - p.x, this.path[i].z - p.z);
      if (d < far) [far, at] = [d, i * 4];
    }
    return { far, at };
  }
  get running() {
    return this.wait <= 0;
  }
  /** Nobody who comes to the rails for the first time has to wait for long. */
  hurry(p) {
    const { far, at } = this.nearest(p);
    if (far > 42) return;
    this.eager = false;
    // From the side that is longer, and from where nobody can see it yet.
    this.way = at > this.long / 2 ? 1 : -1;
    const from = this.way > 0 ? Math.max(0, at - 125) : Math.min(this.long, at + 125);
    this.s = from;
    this.wait = 0;
    this.stop = 0;
    this.speed = 11;
    this.wild.say("hum", { urgent: true });
    this.wild.sound.hum(1);
  }
  update(dt, time, see) {
    const { wild, first, front } = this;
    const { p } = see;
    if (this.eager && (!this.running || this.at.distanceTo(p) > 170)) this.hurry(p);
    if (this.wait > 0) {
      this.wait -= dt;
      if (this.wait > 0) {
        this.near = 999;
        this.at.set(0, -99, 0);
        return false;
      }
      this.way = -this.way;
      this.s = this.way > 0 ? 0 : this.long;
      this.speed = 6;
    }
    // It stops at the station, with its doors at the platform.
    const middle = this.s - this.way * END * 0.45;
    const left = this.halt < 0 ? -1 : (this.halt - middle) * this.way;
    let want = 12.5;
    if (left > 0 && left < 46 && !this.stopped) want = Math.max(1.2, left * 0.32);
    if (left > 0 && left < 0.6 && !this.stopped) {
      this.stopped = true;
      this.stop = 8;
      wild.sound.chime(wild.loud(this.at, 70));
    }
    if (this.stop > 0) {
      this.stop -= dt;
      want = 0;
      this.speed = 0;
      if (this.stop <= 0) wild.sound.hoot(wild.loud(this.at, 110));
    }
    this.speed += (want - this.speed) * (1 - Math.exp(-dt * 0.9));
    this.s += this.way * this.speed * dt;
    if ((this.way > 0 ? this.s - this.long : -this.s) > 0) {
      this.wait = REST[0] + Math.random() * (REST[1] - REST[0]);
      this.stopped = false;
    }
    const lively = 0.35 + 0.65 * Math.min(1, this.speed / 10);
    const spine = (i, into) => {
      const d = i * STEP;
      this.along(this.s - this.way * d, into);
      this.along(this.s - this.way * (d - 1), best).sub(into).setY(0).normalize();
      const swing = Math.sin(d * 0.17 - time * 2.4) * (0.06 + Math.max(0, i / BONES) ** 1.7 * 1.25) * lively;
      into.x += best.z * swing;
      into.z -= best.x * swing;
      into.y += Math.sin(d * 0.11 - time * 1.5) * 0.14;
      return into;
    };
    this.near = 999;
    this.back.length = 0;
    for (let i = 0; i < BONES; i++) {
      spine(i, here);
      spine(i - 0.25, there);
      rig.put(first + i, between(here, there, UP), 0, 0, -i * STEP);
      this.near = Math.min(this.near, here.distanceTo(p));
      if (i % 3 === 1) this.back.push(here.clone());
      if (!i) {
        this.at.copy(here);
        front.subVectors(there, here).normalize();
      }
    }
    const loud = wild.loud(this.at, 120) || (this.near < 60 ? 0.3 : 0);
    if (this.speed > 2 && this.near < 95 && time > this.next) {
      this.next = time + 6.2 / Math.max(5, this.speed);
      wild.sound.wheels(Math.max(0, 1 - this.near / 95), time);
    }
    if (loud > 0 && !this.hooted && this.at.distanceTo(p) < 75 && this.speed > 5) {
      this.hooted = true;
      wild.sound.hoot(loud);
    }
    if (this.at.distanceTo(p) > 130) this.hooted = false;
    if (this.near < 2.9 && this.speed > 3) wild.hit(this, 0.55, front);
    // There is one thing the Night Bus is afraid of.
    const { bus } = see;
    if (this.speed > 4 && bus.bus.mesh.visible && ["roam", "hunt", "search", "lured"].includes(bus.state) && bus.bus.head.distanceTo(this.at) < 30) {
      bus.state = "leave";
      bus.interest = bus.timer = 0;
      bus.calm = 20;
      bus.wander(p, 110, 280);
      if (bus.far < 90) wild.say("scared");
    }
    return this.near < 170;
  }
  lights(add) {
    const k = Math.min(1, this.speed / 4 + 0.6);
    add(this.at.x + this.front.x * 2.4, this.at.y + 1, this.at.z + this.front.z * 2.4, 24, 3.2 * k, 2.7 * k, 1.7 * k);
    for (const p of this.back) add(p.x, p.y + 0.5, p.z, 13, 1.05, 0.62, 0.24);
  }
  portrait() {
    return { at: this.at.clone().addScaledVector(this.front, -4.5).setY(this.at.y + 0.2), front: this.front, far: 13, turn: 0.8, high: 1.2 };
  }
}
