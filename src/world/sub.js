// The submarine: an enamel kettle of a boat, cream with a blue rim.
import * as THREE from "../../vendor/three.module.min.js";
import { solidMaterial } from "./materials.js";
import { Shape } from "./shapes.js";

const CREAM = "#e9dcc0";
const BLUE = "#173d9c";
const BRASS = "#a8752c";
const IRON = "#20262a";
const WARM = [1, 0.62, 0.27];

function hull() {
  const s = new Shape();
  const enamel = { gloss: 0.8 };
  // The body lies along z, nose forward.
  const outline = [[0.001, -1.95], [0.16, -1.93], [0.34, -1.8], [0.56, -1.45], [0.78, -0.9], [0.92, -0.25], [0.95, 0.3], [0.9, 0.8], [0.79, 1.18], [0.66, 1.4]];
  s.turned(outline, CREAM, { ...enamel, turn: [Math.PI / 2, 0, 0] }, 36);
  const rim = (z, r, t, color = BLUE) => s.ring(r, t, color, { gloss: 0.8, at: [0, 0, z] }, 8, 40);
  rim(1.4, 0.68, 0.075);
  rim(0.62, 0.935, 0.03);
  rim(-0.72, 0.84, 0.03);
  // Rivets along the seams.
  for (const [z, r] of [[0.74, 0.915], [0.5, 0.945], [-0.62, 0.862], [-0.84, 0.80]]) for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    s.ball(0.022, CREAM, { gloss: 0.7, at: [Math.cos(a) * r, Math.sin(a) * r, z] }, 6, 4);
  }
  // The front window, and someone sitting behind it.
  s.ring(0.6, 0.06, BRASS, { gloss: 0.9, at: [0, 0, 1.46] }, 8, 36);
  s.add(new THREE.CircleGeometry(0.62, 44), WARM, { gloss: 0.9, glow: 0.85, at: [0, 0, 1.4] });
  const who = new THREE.Shape();
  who.absarc(0, 0, 0.59, -Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7, false);
  who.bezierCurveTo(0.4, -0.22, 0.22, -0.2, 0.09, -0.15);
  who.absarc(0, 0.05, 0.185, -1.05, Math.PI + 1.05, false);
  who.bezierCurveTo(-0.22, -0.2, -0.4, -0.22, -0.38, -0.45);
  s.add(new THREE.ShapeGeometry(who, 20), "#170c08", { at: [0, 0, 1.44] });
  // What they hold on to.
  s.ring(0.19, 0.022, BRASS, { gloss: 0.9, at: [0, -0.34, 1.49], turn: [-0.5, 0, 0] }, 6, 26);
  // Round windows in the sides: warm, so you can see that someone is home.
  for (const x of [-1, 1]) for (const [z, r, high] of [[0.22, 0.9, 0.2], [-0.32, 0.86, 0.2]]) {
    const a = 0.24;
    const at = [x * Math.cos(a) * (r + 0.02), Math.sin(a) * r + high * 0.2, z];
    const turn = [0, (x * Math.PI) / 2, 0];
    s.tube(0.2, 0.2, 0.07, BRASS, { gloss: 0.9, at, turn: [0, 0, (x * Math.PI) / 2 - x * a * -1] }, 20);
    s.tube(0.145, 0.145, 0.09, WARM, { glow: 1.5, at, turn: [0, 0, (x * Math.PI) / 2 - x * a * -1] }, 18);
    void turn;
  }
  // The hatch: a pot lid with a knob.
  s.turned([[0.001, 0.62], [0.05, 0.62], [0.075, 0.57], [0.05, 0.52], [0.09, 0.5], [0.3, 0.46], [0.44, 0.38], [0.5, 0.3], [0.52, 0.26], [0.47, 0.24], [0.46, 0.0], [0.5, -0.14]], CREAM, { ...enamel, at: [0, 0.88, -0.05] }, 28);
  s.ring(0.505, 0.035, BLUE, { gloss: 0.8, at: [0, 1.14, -0.05], turn: [Math.PI / 2, 0, 0] }, 8, 32);
  s.ball(0.075, BRASS, { gloss: 0.9, at: [0, 1.52, -0.05] }, 12, 8);
  // Two small windows in the tower, one behind so the player sees it.
  for (const [x, z, a] of [[0, -0.52, Math.PI], [0, 0.42, 0]]) {
    s.tube(0.115, 0.115, 0.05, BRASS, { gloss: 0.9, at: [x, 1.0, z], turn: [Math.PI / 2, a, 0] }, 16);
    s.tube(0.08, 0.08, 0.065, WARM, { glow: 1.6, at: [x, 1.0, z], turn: [Math.PI / 2, a, 0] }, 14);
  }
  // A handle like that of a kettle, and a bent pipe.
  s.bent([[-0.5, 0.92, -0.05], [-0.64, 1.42, -0.05], [-0.36, 1.86, -0.05], [0, 1.96, -0.05], [0.36, 1.86, -0.05], [0.64, 1.42, -0.05], [0.5, 0.92, -0.05]], 0.034, BLUE, { gloss: 0.8 }, 30, 8);
  s.tube(0.055, 0.055, 0.34, "#5b3a20", { gloss: 0.5, at: [0, 1.96, -0.05], turn: [0, 0, Math.PI / 2] }, 10);
  s.bent([[0.3, 0.8, 0.34], [0.34, 1.3, 0.36], [0.33, 1.56, 0.42], [0.33, 1.6, 0.66]], 0.045, CREAM, { gloss: 0.8 }, 16, 10);
  s.tube(0.065, 0.065, 0.06, BRASS, { gloss: 0.9, at: [0.33, 1.6, 0.68], turn: [Math.PI / 2, 0, 0] }, 12).tube(0.045, 0.045, 0.07, "#06100f", { gloss: 1, at: [0.33, 1.6, 0.69], turn: [Math.PI / 2, 0, 0] }, 12);
  // Tanks along the sides.
  for (const x of [-1, 1]) {
    s.add(new THREE.CapsuleGeometry(0.19, 1.45, 6, 16), BLUE, { gloss: 0.8, at: [x * 0.78, -0.6, -0.12], turn: [Math.PI / 2, 0, 0] });
    for (const z of [-0.5, 0.35]) s.ring(0.2, 0.022, BRASS, { gloss: 0.9, at: [x * 0.78, -0.6, z] }, 6, 18);
  }
  // Fins with a blue edge.
  const fin = [[-1.86, 0.1], [-1.2, 0.16], [-1.55, 0.86], [-1.98, 0.92]];
  for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const g = new THREE.ExtrudeGeometry(new THREE.Shape(fin.map(([z, y]) => new THREE.Vector2(z, y))), { depth: 0.035, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.015, bevelSegments: 1 });
    g.translate(0, 0, -0.0175);
    g.rotateY(-Math.PI / 2);
    s.add(g, CREAM, { gloss: 0.7, turn: [0, 0, a + Math.PI / 4] });
  }
  // The ring around the propeller.
  s.ring(0.72, 0.05, BLUE, { gloss: 0.8, at: [0, 0, -2.05], size: [1, 1, 2.2] }, 8, 40);
  s.tube(0.13, 0.2, 0.34, IRON, { gloss: 0.5, at: [0, 0, -2.0], turn: [Math.PI / 2, 0, 0] }, 14);
  // Runners and a basket for what you bring back.
  for (const x of [-0.42, 0.42]) s.bent([[x, -1.12, 1.0], [x, -1.2, 0.7], [x, -1.2, -1.0], [x, -1.08, -1.3]], 0.032, BRASS, { gloss: 0.8 }, 12, 7).box(0.045, 0.42, 0.06, BRASS, { gloss: 0.8, at: [x, -1.02, 0.5] }).box(0.045, 0.42, 0.06, BRASS, { gloss: 0.8, at: [x, -1.0, -0.7] });
  for (let i = 0; i < 6; i++) s.bent([[-0.42, -1.2, 0.55 - i * 0.24], [0, -1.27, 0.55 - i * 0.24], [0.42, -1.2, 0.55 - i * 0.24]], 0.014, BRASS, { gloss: 0.8 }, 6, 5);
  // The arm of the lamp.
  s.bent([[0, -0.72, 1.0], [0, -0.98, 1.34], [0, -0.86, 1.62]], 0.045, IRON, { gloss: 0.5 }, 10, 8);
  return s;
}

/** What people build in later. Each piece shows, so you can see how far you have come. */
const EXTRAS = [
  [1, (s) => {
    // A second pair of air tanks, high on the flanks.
    for (const x of [-1, 1]) {
      s.add(new THREE.CapsuleGeometry(0.2, 1.05, 6, 16), "#a3261c", { gloss: 0.85, at: [x * 0.77, 0.74, -0.42], turn: [Math.PI / 2, 0, 0] });
      for (const z of [-0.78, -0.08]) s.ring(0.21, 0.024, BRASS, { gloss: 0.9, at: [x * 0.77, 0.74, z] }, 6, 18).box(0.05, 0.2, 0.06, BRASS, { gloss: 0.8, at: [x * 0.66, 0.6, z], turn: [0, 0, x * 0.7] });
      s.ball(0.07, BRASS, { gloss: 0.9, at: [x * 0.77, 0.74, -1.16] }, 10, 8).bent([[x * 0.77, 0.74, -1.16], [x * 0.62, 0.86, -1.12], [x * 0.46, 0.96, -0.7]], 0.022, BRASS, { gloss: 0.9 }, 10, 6);
    }
  }],
  [4, (s) => {
    // The third one lies across the back.
    s.add(new THREE.CapsuleGeometry(0.24, 0.78, 6, 16), "#c98f35", { gloss: 0.85, at: [0, 1.0, -1.08], turn: [0, 0, Math.PI / 2] });
    for (const x of [-0.3, 0.3]) s.ring(0.25, 0.026, IRON, { gloss: 0.7, at: [x, 1.0, -1.08], turn: [0, Math.PI / 2, 0] }, 6, 20).box(0.06, 0.24, 0.1, IRON, { gloss: 0.6, at: [x, 0.8, -1.05] });
    s.bent([[0, 1.24, -1.08], [0, 1.4, -0.96], [0, 1.3, -0.6], [0, 1.22, -0.5]], 0.026, IRON, { gloss: 0.6 }, 12, 6);
  }],
  [5, (s) => {
    // Copper plates over the places where it bites.
    for (const [from, wide, z, long] of [[0.42, 0.62, 0.36, 0.46], [2.1, 0.62, 0.36, 0.46], [2.62, 0.5, -0.32, 0.42], [6.68 - Math.PI * 2, 0.5, -0.32, 0.42], [3.5, 0.6, 0.3, 0.5], [5.2, 0.6, 0.3, 0.5]]) {
      const r = z > 0 ? 0.972 : 0.945;
      const g = new THREE.CylinderGeometry(r, r, long, 10, 1, true, Math.PI / 2 - from - wide, wide);
      s.add(g, "#b5562a", { gloss: 1, at: [0, 0, z], turn: [Math.PI / 2, 0, 0] });
      for (const e of [0.05, 0.35, 0.65, 0.95]) for (const side of [-1, 1]) {
        const a = -(from + wide * e);
        s.ball(0.02, BRASS, { gloss: 1, at: [Math.cos(a) * (r + 0.004), Math.sin(a) * (r + 0.004), z + side * (long / 2 - 0.035)] }, 6, 4);
      }
    }
  }],
  [6, (s) => {
    // A brass ear for the sonar.
    s.turned([[0.03, 0.0], [0.05, 0.02], [0.16, 0.1], [0.27, 0.24], [0.3, 0.32]], BRASS, { gloss: 1, at: [-0.34, 1.5, 0.2], turn: [1.1, 0, 0.25] }, 24).turned([[0.29, 0.32], [0.255, 0.24], [0.14, 0.11], [0.001, 0.06]], "#e7c67a", { gloss: 1, glow: 0.06, at: [-0.34, 1.5, 0.2], turn: [1.1, 0, 0.25] }, 24);
    s.bent([[-0.3, 0.95, 0.1], [-0.36, 1.25, 0.14], [-0.34, 1.5, 0.2]], 0.032, IRON, { gloss: 0.6 }, 10, 7).ball(0.045, [1, 0.62, 0.27], { glow: 1.2, at: [-0.36, 1.6, 0.42] }, 10, 8);
  }],
];

function propeller(blades = 3, size = 1, color = BRASS) {
  const s = new Shape();
  for (let i = 0; i < blades; i++) {
    const g = new THREE.SphereGeometry(0.3, 12, 8);
    g.scale(0.42 * (blades > 3 ? 0.82 : 1), size, 0.09);
    g.rotateY(0.62);
    g.translate(0, 0.36 * size, 0);
    g.rotateZ((i / blades) * Math.PI * 2);
    s.add(g, color, { gloss: 0.9 });
  }
  return s.turned([[0.001, 0.2], [0.07, 0.14], [0.1, 0], [0.1, -0.08]], BRASS, { gloss: 0.9, turn: [-Math.PI / 2, 0, 0] }, 14);
}

/** The lamp is an old enamel shade, white inside. */
function lampHead() {
  const s = new Shape();
  s.turned([[0.001, -0.3], [0.1, -0.29], [0.13, -0.16], [0.17, -0.1], [0.34, 0.1], [0.37, 0.16]], "#12382f", { gloss: 0.8, turn: [Math.PI / 2, 0, 0] }, 26);
  s.turned([[0.36, 0.16], [0.33, 0.1], [0.15, -0.08], [0.001, -0.1]], [1, 0.9, 0.72], { gloss: 0.5, glow: 1.1, turn: [Math.PI / 2, 0, 0] }, 26);
  s.ring(0.37, 0.018, CREAM, { gloss: 0.8, at: [0, 0, 0.16] }, 6, 28);
  return s.ball(0.11, [1, 0.86, 0.6], { glow: 9, at: [0, 0, 0.04] }, 14, 10);
}

export class Submarine {
  constructor() {
    this.group = new THREE.Group();
    this.group.rotation.order = "YXZ";
    const make = (shape) => {
      const { picture, shadow } = solidMaterial({ side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(shape.geometry(), picture);
      mesh.userData.shadow = shadow;
      return mesh;
    };
    this.body = make(hull());
    this.propeller = make(propeller());
    this.propeller.position.z = -2.12;
    this.lamp = make(lampHead());
    this.lamp.position.set(0, -0.86, 1.72);
    this.better = make(propeller(5, 1.02, "#c0432c"));
    this.better.position.z = -2.12;
    this.extras = EXTRAS.map(([from, build]) => {
      const shape = new Shape();
      build(shape);
      return { from, mesh: make(shape) };
    });
    this.group.add(this.body, this.propeller, this.better, this.lamp, ...this.extras.map((one) => one.mesh));
    this.fit(0);
    this.lampPoint = new THREE.Vector3();
    this.spin = 0;
  }

  /** Shows what has been built in after this many things came home. */
  fit(n) {
    for (const { from, mesh } of this.extras) mesh.visible = n >= from;
    this.propeller.visible = n < 2;
    this.better.visible = n >= 2;
    this.lamp.scale.setScalar(n > 2 ? 1.34 : 1);
  }

  /** Points the lamp in a direction of the world. */
  aim(direction) {
    const local = direction.clone().transformDirection(this.group.matrixWorld.clone().invert());
    local.z = Math.max(local.z, 0.12);
    this.lamp.lookAt(this.lamp.getWorldPosition(new THREE.Vector3()).add(local.transformDirection(this.group.matrixWorld)));
  }

  setLamp(power) {
    this.lamp.material.uniforms.uGlow.value = power;
  }

  update(dt, turning) {
    this.spin += dt * turning;
    this.propeller.rotation.z = this.better.rotation.z = this.spin;
    this.group.updateMatrixWorld();
    this.lampPoint.set(0, 0, 0.3).applyMatrix4(this.lamp.matrixWorld);
  }
}
