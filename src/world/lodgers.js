// Who lives in your house now, and what never came to rest: the grandchildren of a goldfish, somebody in the bath,
// seahorses at the rocking horse, a crab in a cup, and balloons that are still under the ceiling.
// All places are in the measures of the house.
import * as THREE from "../../vendor/three.module.min.js";
import { net, snake, Thing } from "./furniture.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const mixed = (a, b) => {
  const [one, two] = [a, b].map((hex) => new THREE.Color(hex).toArray());
  return (k) => one.map((v, i) => v + (two[i] - v) * clamp(k, 0, 1));
};

function fishShape() {
  const s = new Thing("flesh", true);
  const paint = mixed("#ff8a1f", "#fff0d8");
  s.add(new THREE.SphereGeometry(0.5, 14, 10), "#ffffff", { size: [0.17, 0.36, 0.72], gloss: 0.85, tint: (v) => paint(-v.y * 5 - 0.25 + (v.z > 0.24 ? 0.4 : 0)) });
  const fin = (points, at = [0, 0, 0], turn = [0, 0, 0]) => s.add(new THREE.ShapeGeometry(new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)))).rotateY(-Math.PI / 2), "#ff9d3a", { at, turn, through: 1, gloss: 0.3 });
  fin([[-0.3, 0], [-0.52, 0.2], [-0.74, 0.27], [-0.62, 0.03], [-0.66, 0], [-0.62, -0.03], [-0.74, -0.27], [-0.52, -0.2]]);
  fin([[0.12, 0.14], [0.0, 0.31], [-0.2, 0.25], [-0.22, 0.1]]);
  fin([[0.0, -0.14], [-0.12, -0.27], [-0.2, -0.1]]);
  for (const x of [-1, 1]) s.ball(0.032, "#0a0a0a", { at: [x * 0.066, 0.045, 0.235], gloss: 1 }, 8, 6);
  return s.geometry();
}
function seahorseShape() {
  const s = new Thing("flesh", true);
  // It looks along +z; the tail rolls up in front of it.
  const line = [[0, 0.33, 0.02], [0, 0.29, -0.035], [0, 0.2, -0.05], [0, 0.08, 0.005], [0, -0.05, 0.015], [0, -0.17, -0.02], [0, -0.26, 0.0], [0, -0.29, 0.06], [0, -0.25, 0.1], [0, -0.21, 0.07], [0, -0.23, 0.045]];
  const thick = (t) => 0.03 + 0.055 * Math.exp(-(((t - 0.36) / 0.15) ** 2)) - 0.024 * t + 0.004 * Math.sin(t * 90);
  const paint = mixed("#ffd27a", "#c56a2a");
  s.add(snake(line, thick, 44, 10), "#ffffff", { gloss: 0.4, tint: (v) => paint(0.5 + 0.5 * Math.sin(v.y * 95) * 0.7 + v.z * -4) });
  s.add(new THREE.SphereGeometry(0.052, 14, 10), "#ffc566", { at: [0, 0.345, 0.03], size: [0.8, 0.9, 1.15], gloss: 0.4 });
  s.add(snake([[0, 0.34, 0.06], [0, 0.322, 0.12], [0, 0.312, 0.165]], (t) => 0.021 - 0.008 * Math.sin(t * 3.1), 6, 9), "#ffc566", { gloss: 0.4 });
  for (const x of [-1, 1]) s.ball(0.013, "#0a0a0a", { at: [x * 0.041, 0.352, 0.05], gloss: 1 }, 9, 7);
  for (let i = 0; i < 5; i++) s.tube(0.002, 0.008, 0.035, "#c56a2a", { at: [0, 0.4 - i * 0.022, 0.035 - i * 0.024], turn: [-0.35 - i * 0.35, 0, 0] }, 6);
  s.add(new THREE.CircleGeometry(0.06, 12, -1.2, 2.4).rotateY(Math.PI / 2), "#ffe3a8", { at: [0, 0.1, -0.065], through: 1, size: [1, 1.2, 1] });
  return s.geometry();
}

function balloonShape() {
  const s = new Thing("rubber", true);
  s.turned([[0.001, -0.165], [0.012, -0.155], [0.05, -0.13], [0.1, -0.07], [0.13, 0.0], [0.135, 0.05], [0.115, 0.105], [0.07, 0.143], [0.001, 0.157]], "#ffffff", { through: 0.95, gloss: 0.9 }, 22).tube(0.004, 0.018, 0.022, "#ffffff", { at: [0, -0.171, 0], through: 0.6 }, 8);
  s.add(snake([[0, -0.18, 0], [0.012, -0.32, 0.01], [-0.012, -0.5, 0], [0.014, -0.68, -0.012], [0, -0.84, 0.01]], () => 0.0022, 20, 4), "#d8d0ba");
  return s.geometry();
}
function umbrellaShape() {
  const s = new Thing("cloth");
  const paint = [new THREE.Color("#c23a2a").toArray(), new THREE.Color("#efe5cc").toArray()];
  const canopy = (inside) =>
    net(48, 9, (u, v) => {
      const a = u * Math.PI * 2 * (inside ? -1 : 1);
      const rib = Math.abs(Math.cos(a * 4));
      const r = 0.5 * v * (0.955 + 0.045 * rib);
      return [Math.cos(a) * r, 0.3 - 0.25 * v * v - 0.03 * (1 - rib) * v * v - (inside ? 0.006 : 0), -Math.sin(a) * r];
    });
  for (const inside of [false, true]) s.add(canopy(inside), "#ffffff", { through: 1, gloss: 0.25, tint: (v) => paint[Math.floor(((Math.atan2(v.z, v.x) / 6.2832 + 1.0625) % 1) * 8) % 2] });
  s.tube(0.007, 0.007, 0.86, "#c9c6bb", { at: [0, -0.1, 0], gloss: 1 }, 8).ball(0.013, "#a8752c", { at: [0, 0.335, 0], gloss: 1 }, 8, 6).add(snake([[0, -0.5, 0], [0, -0.6, 0], [0.012, -0.66, 0], [0.05, -0.68, 0], [0.085, -0.65, 0], [0.09, -0.61, 0]], () => 0.014, 16, 8), "#6b3a1c", { gloss: 0.7 });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.bent([[0, 0.12, 0], [Math.cos(a) * 0.17, 0.215, Math.sin(a) * 0.17], [Math.cos(a) * 0.24, 0.225, Math.sin(a) * 0.24]], 0.003, "#c9c6bb", { gloss: 1 }, 5, 4);
  }
  return s.geometry();
}
function duckShape() {
  const s = new Thing("rubber", true);
  const [yellow, o] = ["#f2c02e", { gloss: 0.8 }];
  s.add(new THREE.SphereGeometry(0.06, 20, 14), yellow, { ...o, at: [0, 0, 0], size: [0.95, 0.72, 1.3] }).add(snake([[0, 0.012, -0.05], [0, 0.03, -0.08], [0, 0.055, -0.098]], (t) => 0.026 * (1 - t) + 0.002, 7, 9), yellow, o);
  s.ball(0.04, yellow, { ...o, at: [0, 0.062, 0.045] }, 18, 14).add(new THREE.SphereGeometry(0.018, 12, 8), "#d8571f", { ...o, at: [0, 0.056, 0.086], size: [1.1, 0.42, 1.1] });
  for (const x of [-1, 1]) s.ball(0.006, "#0a0a0a", { at: [x * 0.022, 0.073, 0.076], gloss: 1 }, 8, 6).add(new THREE.SphereGeometry(0.03, 12, 8), yellow, { ...o, at: [x * 0.052, 0.008, -0.012], size: [0.35, 0.62, 1.2] });
  return s.geometry();
}

function crabShape() {
  // The cup it has moved into, and what looks out of it.
  const cup = new Thing();
  cup.turned([[0.001, 0.062], [0.026, 0.06], [0.03, 0.052], [0.044, 0.02], [0.047, -0.012], [0.044, -0.013], [0.041, 0.018], [0.026, 0.05], [0.001, 0.052]], "#e9e2cf", { gloss: 0.9, turn: [-0.5, 0, 0], at: [0, 0.052, -0.012] }, 24).ring(0.022, 0.005, "#e9e2cf", { gloss: 0.9, at: [0.052, 0.066, -0.026], size: [0.85, 1.1, 1] }, 7, 16).ring(0.0462, 0.0022, "#2c5c96", { gloss: 0.9, at: [0, 0.0445, 0.0015], turn: [Math.PI / 2 - 0.5, 0, 0] }, 5, 26);
  const crab = new Thing("flesh", true);
  const [red, dark] = ["#c9542c", "#7d2f1a"];
  crab.add(new THREE.SphereGeometry(0.024, 14, 10), red, { at: [0, 0.03, 0.028], size: [1.1, 0.8, 1], gloss: 0.4 });
  for (const x of [-1, 1]) {
    crab.add(snake([[x * 0.009, 0.042, 0.042], [x * 0.012, 0.058, 0.05], [x * 0.013, 0.068, 0.054]], () => 0.0026, 5, 5), red).ball(0.0052, "#0a0a0a", { at: [x * 0.013, 0.071, 0.055], gloss: 1 }, 8, 6);
    for (let i = 0; i < 3; i++) crab.add(snake([[x * 0.018, 0.028, 0.034 - i * 0.012], [x * (0.045 + i * 0.004), 0.04, 0.044 - i * 0.02], [x * (0.064 + i * 0.004), 0.003, 0.052 - i * 0.026]], (t) => 0.0052 - 0.003 * t, 8, 6), i % 2 ? dark : red, { gloss: 0.4, sway: () => i * x });
    crab.add(snake([[x * 0.016, 0.028, 0.042], [x * 0.034, 0.03, 0.062], [x * 0.026, 0.026, 0.08]], () => 0.0065, 6, 7), red, { gloss: 0.4 }).add(new THREE.SphereGeometry(0.0135, 10, 8), red, { at: [x * 0.022, 0.026, 0.093], size: [0.75, 0.8, 1.5], gloss: 0.4 });
  }
  return [cup.geometry(), crab.geometry()];
}

/** The one in the bath: a head, six arms over the edge, and two that are busy. */
function octopusShape(rim) {
  const s = new Thing("flesh", true);
  const along = (list) => {
    const line = new THREE.SplineCurve(list.map((v, i) => new THREE.Vector2(i, v)));
    return (t) => Math.max(0.002, line.getPoint(t).y);
  };
  const breath = (x, y) => clamp((y - 0.2) * 0.12, 0, 0.03);
  // Face, neck and the big soft bag behind it.
  s.add(snake([[0, -0.05, 0.13], [0, 0.04, 0.125], [0, 0.13, 0.105], [0, 0.22, 0.06], [0, 0.31, -0.01], [0, 0.41, -0.09], [0, 0.5, -0.15], [0, 0.55, -0.18]], along([0.1, 0.132, 0.13, 0.12, 0.138, 0.174, 0.182, 0.15, 0.085, 0.002]), 40, 28), "#ffffff", { gloss: 0.42, sway: breath });
  // Rims around the eyes, and the pipe it breathes out of.
  for (const x of [-1, 1]) s.add(new THREE.SphereGeometry(0.056, 18, 14), "#ffffff", { at: [x * 0.094, 0.232, 0.118], size: [0.95, 1.12, 0.86], gloss: 0.42 });
  s.add(snake([[0.09, 0.1, 0.03], [0.16, 0.14, 0.03], [0.19, 0.18, 0.05]], (t) => 0.036 - 0.012 * t, 8, 10), "#ffffff", { gloss: 0.42 });
  // Arms: over the edge, down the side of the bath, and the tips curl up.
  const arms = [[-0.62, -0.3, 1], [-0.37, -0.39, -1], [-0.13, -0.33, 1], [0.12, -0.41, -1], [0.38, -0.31, -1], [0.64, -0.36, 1]];
  arms.forEach(([x, low, way], i) => {
    const out = 0.42 - Math.abs(x) * 0.1;
    const line = [[x * 0.12, 0.0, 0.09], [x * 0.45, -0.01, 0.17], [x * 0.8, rim - 0.02, out - 0.14], [x * 0.92, rim + 0.05, out - 0.01], [x, rim - 0.03, out + 0.055], [x + 0.015 * way, rim - 0.2, out + 0.04], [x + 0.03 * way, low + 0.06, out + 0.03], [x + 0.055 * way, low, out + 0.075], [x + 0.085 * way, low + 0.02, out + 0.125], [x + 0.095 * way, low + 0.075, out + 0.12], [x + 0.08 * way, low + 0.085, out + 0.085]];
    const wide = (t) => 0.06 * (1 - t) ** 0.85 + 0.0045;
    const sway = (px, py) => clamp((rim - 0.05 - py) * 0.12, 0, 0.05);
    s.add(snake(line, wide, 46, 12), "#ffffff", { gloss: 0.42, sway });
    // Suckers underneath: they only show where an arm curls.
    const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
    const [ahead, side] = [new THREE.Vector3(), new THREE.Vector3(1, 0, 0)];
    for (let k = 0; k < 22; k++) {
      const t = 0.36 + k * 0.0275;
      const p = curve.getPointAt(t);
      curve.getTangentAt(t, ahead);
      const under = new THREE.Vector3().crossVectors(side, ahead).normalize();
      const r = wide(t);
      const w = (k % 2 ? 1 : -1) * r * 0.42;
      s.ball(r * 0.34, "#ffffff", { at: [p.x + w, p.y + under.y * r * 0.86, p.z + under.z * r * 0.86], glow: 0.0001, sway: () => sway(0, p.y) }, 7, 5);
    }
    void i;
  });
  return s.geometry();
}
/** An arm that holds the brush. Its hand is at the middle, so that it turns from there. */
function brushShape() {
  const s = new Thing("flesh");
  s.add(snake([[0, -0.1, 0], [0.008, 0.02, 0], [0, 0.13, 0.004]], () => 0.0085, 8, 7), "#b07a40", { gloss: 0.4 }).add(new THREE.SphereGeometry(0.045, 16, 10), "#b07a40", { at: [0, 0.175, 0.006], size: [0.72, 1.15, 0.34], gloss: 0.4 }).add(new THREE.SphereGeometry(0.042, 16, 10), "#e9dfc6", { at: [-0.018, 0.175, 0.006], size: [0.5, 1.0, 0.66] });
  // The hand goes round the handle twice.
  const coil = Array.from({ length: 11 }, (_, i) => [Math.cos(i * 1.2) * 0.026, 0.028 - i * 0.0062, Math.sin(i * 1.2) * 0.026]);
  s.add(snake([[0.17, -0.36, -0.06], [0.2, -0.22, -0.02], [0.17, -0.09, 0.02], [0.09, 0.0, 0.035], ...coil], (t) => 0.043 * (1 - t) ** 0.9 + 0.006, 52, 10), "#ffffff", { gloss: 0.55, made: "flesh", sway: () => 0 });
  return s.geometry();
}
export class Lodgers {
  /** `material` makes the materials of the rooms; it is handed over so that nothing here needs to know about light. */
  constructor(plan, material) {
    const { size, side, table, loose } = { ...plan, table: plan.size.table };
    this.plan = plan;
    this.group = new THREE.Group();
    this.casters = [];
    this.spare = new THREE.Object3D();
    this.v = new THREE.Vector3();
    const add = (mesh, shadow) => {
      mesh.frustumCulled = false;
      if (shadow) {
        mesh.userData.shadow = shadow;
        mesh.layers.enable(2);
        this.casters.push(mesh);
      }
      this.group.add(mesh);
      return mesh;
    };
    const many = (geometry, count, options, tones = ["#ffffff"]) => {
      const { picture, shadow } = material({ dust: 0, ...options });
      const mesh = new THREE.InstancedMesh(geometry, picture, count);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      for (let i = 0; i < count; i++) mesh.setColorAt(i, new THREE.Color(tones[i % tones.length]));
      return add(mesh, shadow);
    };
    const one = (geometry, options) => {
      const { picture, shadow } = material({ dust: 0, ...options });
      return add(new THREE.Mesh(geometry, picture), shadow);
    };

    // The goldfish: around the lamp over the table. The silver ones: up and down the stairs.
    const lamp = plan.items.find((item) => item.kind === "pendant" && Math.abs(item.x - table.x * side) < 0.01);
    this.swarms = [
      { mesh: many(fishShape(), 34, { move: "fish" }), centre: new THREE.Vector3(table.x * side, lamp.y - lamp.drop - 0.02, table.z), wide: 0.62, high: 0.3, speed: 0.62, size: 0.105, box: [size.k, 0.2, 0.4, size.R, size.H - 0.1, size.deep.living - 0.1] },
      { mesh: many(fishShape(), 26, { move: "fish" }, ["#6f9ab8", "#8fb4c4", "#5a86ac"]), path: this.stairway(), speed: 0.55, size: 0.085, gone: 0 },
    ];
    for (const swarm of this.swarms) {
      swarm.fish = Array.from({ length: swarm.mesh.count }, (_, i) => {
        const a = (i / swarm.mesh.count) * 6.283;
        const start = swarm.path ? swarm.path.getPointAt((0.12 + i * 0.006) % 1) : swarm.centre;
        return { p: new THREE.Vector3(start.x + Math.cos(a) * 0.4 * (swarm.path ? 0.2 : 1), start.y + ((i * 7) % 10) * 0.03 - 0.15, start.z + Math.sin(a) * 0.4 * (swarm.path ? 0.2 : 1)), v: new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.4), a: i * 2.4, t: 0.12 + ((i * 7) % 26) * 0.0035, size: swarm.size * (0.8 + ((i * 13) % 10) * 0.05) };
      });
    }

    this.seahorses = many(seahorseShape(), 5, {}, ["#ffffff", "#ffd2b0", "#f2e6a0", "#ffb9a0", "#ffffff"]);
    const horse = plan.items.find((item) => item.kind === "horse");
    this.horse = new THREE.Vector3(horse.x, horse.y, horse.z);

    const tones = ["#d8382c", "#f0b52c", "#3f7fb8", "#efe7d2", "#e2702c", "#4f9a6a"];
    this.balloons = loose.filter((item) => item.kind === "balloon").map((item, i) => ({ home: new THREE.Vector3(item.x, item.top - 0.165, item.z), p: new THREE.Vector3(item.x, item.top - 0.165, item.z), v: new THREE.Vector3(), tone: tones[item.tone], seed: i * 1.7 }));
    this.balloonMesh = many(balloonShape(), this.balloons.length, { move: "balloon" }, this.balloons.map((b) => b.tone));

    const umbrella = loose.find((item) => item.kind === "umbrella");
    this.umbrella = one(umbrellaShape(), { move: "umbrella" });
    this.umbrellaAt = { home: new THREE.Vector3(umbrella.x, umbrella.y, umbrella.z), p: new THREE.Vector3(umbrella.x, umbrella.y, umbrella.z), v: new THREE.Vector3() };
    const duck = loose.find((item) => item.kind === "duck");
    this.duck = one(duckShape(), {});
    this.duckAt = { home: new THREE.Vector3(duck.x, duck.y - 0.045, duck.z), p: new THREE.Vector3(duck.x, duck.y - 0.045, duck.z), v: new THREE.Vector3(), turn: 0.6 };

    const [cup, crab] = crabShape();
    this.crab = new THREE.Group();
    this.cup = one(cup, {});
    this.legs = one(crab, { move: "crab" });
    this.crab.add(this.cup, this.legs);
    this.group.add(this.crab);
    const kitchen = -(size.L + size.k) / 2;
    this.crabAt = { p: new THREE.Vector3((kitchen + 0.55) * side, 0.004, 1.5), turn: 0, to: null, rest: 2, hide: 0, area: [[-(size.L - 0.95) * side, -(size.k + 0.45) * side], [0.95, 1.95]] };

    const tub = plan.items.find((item) => item.kind === "tub");
    this.octopus = new THREE.Group();
    this.octopus.position.set(tub.x - 0.06 * side, tub.y + 0.42, tub.z + 0.02);
    this.octopus.rotation.y = tub.turn;
    // Its head sinks into the bath while the arms hold on to the edge.
    this.octopusBody = one(octopusShape(0.15), { skin: "octopus", move: "octopus" });
    const eyeball = new Thing();
    eyeball.ball(0.041, "#f4e3b8", { gloss: 0.95 }, 18, 14).add(new THREE.SphereGeometry(0.026, 16, 10), "#080605", { at: [0, 0, 0.0215], size: [1.12, 0.44, 0.82], gloss: 1 }).ball(0.0055, "#ffffff", { at: [0.011, 0.013, 0.0395], glow: 0.25, gloss: 1 }, 7, 6);
    const lid = eyeball.geometry();
    this.eyes = [-1, 1].map((x) => {
      const eye = one(lid, {});
      eye.position.set(x * 0.101, 0.236, 0.136);
      this.octopus.add(eye);
      return eye;
    });
    this.brush = one(brushShape(), { skin: "brush" });
    this.octopus.add(this.octopusBody, this.brush);
    this.group.add(this.octopus);
    this.shy = 0;
    this.known = 0;
  }

  /** The line the silver fish follow: up the stairs, along the landing, and down again over the rail. */
  stairway() {
    const { size, stairs, side } = this.plan;
    const [mid, open] = [((stairs.x0 + stairs.x1) / 2) * side, ((stairs.x1 + size.h) / 2) * side];
    const long = stairs.steps * stairs.run;
    const line = [[open * 0.2, 1.3, 1.3], [mid, 1.55, stairs.z0 + 0.4], [mid, size.U * 0.5 + 1.15, stairs.z0 + long * 0.5], [mid, size.U + 1.1, stairs.z0 + long], [open * 0.4, size.U + 1.25, stairs.z0 + long + 0.7], [open, size.U + 1.3, stairs.z0 + long * 0.7], [open, size.U + 1.45, stairs.z0 + 0.4], [mid * 0.6, size.U + 1.2, 1.35], [mid * 0.5, size.U + 0.6, stairs.z0 + 0.9], [open * 0.5, size.H - 0.3, stairs.z0 + 1.4], [open, 1.7, stairs.z0 + 1.6], [open, 1.35, stairs.z0 - 0.2]];
    return new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)), true);
  }

  /** `eye` is where you are, `lamp` where your light falls, both in the measures of the house. */
  update(dt, time, eye, lamp) {
    const { v, spare } = this;
    const place = (mesh, i, p, turn = 0, tilt = 0, roll = 0, scale = 1) => {
      spare.position.copy(p);
      spare.rotation.set(tilt, turn, roll, "YXZ");
      spare.scale.setScalar(scale);
      spare.updateMatrix();
      mesh.setMatrixAt(i, spare.matrix);
    };
    for (const swarm of this.swarms) {
      swarm.fish.forEach((fish, i) => {
        const { p } = fish;
        let quick = swarm.speed;
        if (swarm.path) {
          // They hurry when somebody comes, and wait at the top.
          const near = p.distanceTo(eye);
          quick *= 1 + 3.2 * clamp(1.4 - near, 0, 1);
          fish.t = (fish.t + (dt * quick) / swarm.path.getLength()) % 1;
          swarm.path.getPointAt(fish.t, v);
          v.x += Math.sin(fish.a + time * 0.7) * 0.16;
          v.y += Math.sin(fish.a * 1.7 + time * 0.9) * 0.2;
          v.z += Math.cos(fish.a * 1.3 + time * 0.6) * 0.18;
          v.sub(p).multiplyScalar(2.2);
        } else {
          const { centre, wide, high } = swarm;
          const [dx, dz] = [p.x - centre.x, p.z - centre.z];
          const far = Math.hypot(dx, dz) || 1;
          const want = wide * (0.62 + 0.38 * Math.sin(fish.a * 3.1 + time * 0.21));
          const pull = (want - far) * 1.6;
          v.set((-dz / far) * quick + (dx / far) * pull, (centre.y + Math.sin(fish.a + time * 0.5) * high - p.y) * 1.2, (dx / far) * quick + (dz / far) * pull);
        }
        const [ax, ay, az] = [p.x - eye.x, p.y - eye.y, p.z - eye.z];
        const near = Math.hypot(ax, ay, az) || 1;
        if (near < 0.95) v.addScaledVector(spare.position.set(ax / near, (ay / near) * 0.5, az / near), (0.95 - near) * 3.4);
        fish.v.lerp(v, ease(3.2, dt));
        p.addScaledVector(fish.v, dt);
        const flat = Math.hypot(fish.v.x, fish.v.z);
        place(swarm.mesh, i, p, Math.atan2(fish.v.x, fish.v.z), clamp(-Math.atan2(fish.v.y, flat + 0.05), -0.7, 0.7), 0, fish.size);
      });
      swarm.mesh.instanceMatrix.needsUpdate = true;
    }

    for (let i = 0; i < 5; i++) {
      const a = i * 1.257 + time * 0.13 * (i % 2 ? 1 : -1);
      const r = i ? 0.52 + 0.1 * Math.sin(time * 0.3 + i) : 0;
      // One of them sits in the saddle.
      const at = i ? v.set(this.horse.x + Math.cos(a) * r, this.horse.y + 0.78 + 0.24 * Math.sin(time * 0.37 + i * 2.2), this.horse.z + Math.sin(a) * r) : v.set(this.horse.x, this.horse.y + 0.88 + Math.sin(time * 0.8) * 0.012, this.horse.z);
      const horse = this.plan.items.find((item) => item.kind === "horse");
      place(this.seahorses, i, at, i ? -a + Math.PI * (i % 2 ? 1 : 0) : horse.turn, Math.sin(time * 0.9 + i) * 0.08, 0, i ? 0.36 + (i % 3) * 0.07 : 0.46);
    }
    this.seahorses.instanceMatrix.needsUpdate = true;

    this.bumped = 0;
    this.balloons.forEach((b, i) => {
      this.float(b, dt, eye, 0.42, 0.35);
      for (const other of this.balloons) if (other !== b) {
        const [x, z] = [b.p.x - other.p.x, b.p.z - other.p.z];
        const far = Math.hypot(x, z) || 0.01;
        if (far < 0.29) (b.v.x += (x / far) * (0.29 - far) * 3), (b.v.z += (z / far) * (0.29 - far) * 3);
      }
      place(this.balloonMesh, i, v.set(b.p.x, b.p.y - 0.004 - 0.006 * Math.sin(time * 0.8 + b.seed), b.p.z), b.seed, clamp(b.v.z * 0.5, -0.5, 0.5), clamp(-b.v.x * 0.5, -0.5, 0.5));
    });
    this.balloonMesh.instanceMatrix.needsUpdate = true;

    this.float(this.umbrellaAt, dt, eye, 0.9, 0.22);
    const { p } = this.umbrellaAt;
    this.umbrella.position.set(p.x, p.y + 0.09 * Math.sin(time * 1.15 - 0.9) + 0.07 * Math.sin(time * 0.31), p.z + 0.16 * Math.sin(time * 0.17));
    this.umbrella.rotation.set(0.14 * Math.sin(time * 0.4) + this.umbrellaAt.v.z * 0.4, time * 0.1, 0.14 * Math.cos(time * 0.33) - this.umbrellaAt.v.x * 0.4);
    const { duckAt } = this;
    this.float(duckAt, dt, eye, 0.5, 0.3);
    duckAt.turn += dt * (0.12 + Math.hypot(duckAt.v.x, duckAt.v.z) * 2);
    this.duck.position.copy(duckAt.p);
    this.duck.rotation.set(0.05 * Math.sin(time), duckAt.turn, 0.06 * Math.cos(time * 0.8));

    this.walk(dt, eye, lamp);

    this.bathe(dt, time, eye, lamp);
  }

  /** The octopus: first it is not there. Then it sees that you see it, blushes and ducks. After a while it goes on scrubbing its back. */
  bathe(dt, time, eye, lamp) {
    const at = this.octopus.position;
    const far = this.v.copy(at).setY(at.y + 0.1).distanceTo(eye);
    const seen = lamp.on && far < 4 ? clamp(1.4 - this.v.distanceTo(lamp.at) / 0.6, 0, 1) : 0;
    if (!this.known && (far < 1.5 || (seen > 0.4 && far < 3.2))) this.known = 0.001;
    if (this.known) this.known += dt;
    const k = this.known;
    this.shy = clamp((k - 0.25) / 1.5, 0, 1);
    for (const mesh of [this.octopusBody, this.brush]) mesh.material.uniforms.uMood.value = this.shy;
    const smooth = (a, b) => ((x) => x * x * (3 - 2 * x))(clamp((k - a) / (b - a), 0, 1));
    const under = smooth(1.3, 1.9) - smooth(4.4, 6.0);
    const [open, blink] = [0.05 + 0.95 * smooth(0, 0.22) - 0.3 * smooth(6, 7), Math.sin(time * 0.83) > 0.988 ? 0.08 : 1];
    const eyes = this.v.copy(eye);
    this.group.parent.localToWorld(eyes);
    for (const one of this.eyes) {
      one.lookAt(eyes);
      one.scale.set(1, open * blink, 1);
    }
    const scrub = 1 - smooth(0, 0.2) + smooth(6, 7);
    const low = -0.175 * under;
    for (const one of this.eyes) one.position.y = 0.236 + low;
    this.octopusBody.material.uniforms.uDip.value = low;
    this.beat = (this.beat ?? 0) + dt * 5.2 * scrub;
    this.brush.position.set(0.235, 0.4 + low * 1.5 + 0.045 * Math.sin(this.beat), -0.1);
    this.brush.rotation.set(-0.25, 0.25, 0.12 + 0.1 * Math.cos(this.beat));
  }

  /** Something light under a ceiling: it stays about where it is, and makes way. */
  float(one, dt, eye, room, back) {
    const [x, y, z] = [one.p.x - eye.x, one.p.y - eye.y, one.p.z - eye.z];
    const far = Math.hypot(x, y * 0.7, z) || 0.01;
    if (far < room) {
      const push = (room - far) * 5.5 * dt;
      const flat = Math.hypot(x, z) || 0.01;
      one.v.x += (x / flat) * push;
      one.v.z += (z / flat) * push;
      this.bumped = Math.max(this.bumped ?? 0, room - far);
    }
    one.v.x += (one.home.x - one.p.x) * back * dt;
    one.v.z += (one.home.z - one.p.z) * back * dt;
    one.v.multiplyScalar(Math.exp(-dt * 0.9));
    one.p.addScaledVector(one.v, dt);
    const { size, side } = this.plan;
    // Nobody pushes it through a wall.
    const rooms = this.plan.rooms.find(({ box: b }) => one.home.x > b[0] && one.home.x < b[3] && one.home.y > b[1] - 0.1 && one.home.y < b[4] + 0.1 && one.home.z > b[2] && one.home.z < b[5]);
    if (rooms) {
      const [x0, , z0, x1, , z1] = rooms.box;
      one.p.x = clamp(one.p.x, x0 + 0.16, x1 - 0.16);
      one.p.z = clamp(one.p.z, z0 + 0.42, z1 - 0.16);
    }
    void size;
    void side;
  }

  /** The crab goes for a walk on the kitchen floor, and pulls the cup over its head when the light finds it. */
  walk(dt, eye, lamp) {
    const { crabAt: c } = this;
    const near = Math.hypot(c.p.x - eye.x, c.p.y - eye.y, c.p.z - eye.z);
    const scared = near < 0.85 || (lamp.on && near < 3 && c.p.distanceTo(lamp.at) < 0.28);
    c.fear = clamp((c.fear ?? 0) + dt * (scared ? 3 : -0.45), 0, 1.6);
    const hide = c.fear > 0.5;
    c.hide += ((hide ? 1 : 0) - c.hide) * ease(hide ? 14 : 3, dt);
    let going = 0;
    if (!hide) {
      if (c.rest > 0) c.rest -= dt;
      else if (!c.to) {
        const [[x0, x1], [z0, z1]] = c.area;
        c.to = [x0 + (x1 - x0) * Math.random(), z0 + (z1 - z0) * Math.random()];
      } else {
        const [dx, dz] = [c.to[0] - c.p.x, c.to[1] - c.p.z];
        const far = Math.hypot(dx, dz);
        if (far < 0.05) {
          c.to = null;
          c.rest = 1 + Math.random() * 4;
        } else {
          going = 1;
          const want = Math.atan2(dx, dz);
          c.turn += ((((want - c.turn) % 6.28318) + 9.42478) % 6.28318 - 3.14159) * ease(4, dt);
          c.p.x += Math.sin(c.turn) * 0.11 * dt;
          c.p.z += Math.cos(c.turn) * 0.11 * dt;
        }
      }
    }
    this.crab.position.copy(c.p);
    this.crab.rotation.y = c.turn;
    this.crab.scale.setScalar(1.7);
    this.cup.position.y = 0.012 * (1 - c.hide) + (going ? 0.002 * Math.sin(c.p.x * 90 + c.p.z * 90) : 0);
    this.cup.rotation.x = 0.42 * c.hide;
    this.legs.position.z = -0.03 * c.hide;
    this.legs.scale.setScalar(1 - 0.75 * c.hide);
    this.legs.material.uniforms.uMood.value = going;
  }
}
