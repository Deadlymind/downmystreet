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
  s.ball(0.56, "#0a1a1c", { gloss: 1, at: [0, 0, 1.34], size: [1, 1, 0.62] }, 24, 16);
  s.ball(0.5, WARM, { glow: 0.55, at: [0, -0.06, 1.42], size: [0.95, 0.8, 0.6] }, 20, 14);
  s.ball(0.17, "#170c08", { at: [0, 0.03, 1.71], size: [1, 1.12, 0.5] }, 12, 10).ball(0.27, "#170c08", { at: [0, -0.31, 1.66], size: [1, 0.72, 0.4] }, 12, 10);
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

function propeller() {
  const s = new Shape();
  for (let i = 0; i < 3; i++) {
    const g = new THREE.SphereGeometry(0.3, 12, 8);
    g.scale(0.42, 1, 0.09);
    g.rotateY(0.62);
    g.translate(0, 0.36, 0);
    g.rotateZ((i / 3) * Math.PI * 2);
    s.add(g, BRASS, { gloss: 0.9 });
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
    this.group.add(this.body, this.propeller, this.lamp);
    this.lampPoint = new THREE.Vector3();
    this.spin = 0;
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
    this.propeller.rotation.z = this.spin;
    this.group.updateMatrixWorld();
    this.lampPoint.set(0, 0, 0.3).applyMatrix4(this.lamp.matrixWorld);
  }
}
