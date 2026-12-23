// The things people of the floating village ask for, and the chain that leads home.
import * as THREE from "../../vendor/three.module.min.js";
import { SEA } from "../render/water.js";
import { solidMaterial } from "./materials.js";
import { Shape } from "./shapes.js";
import { Atlas, boardMaterial, Boards, enamel } from "./signs.js";

const BRASS = "#b07a2a";
const makers = {
  photo(s) {
    // A picture frame, sealed in a big preserving jar.
    s.turned([[0.001, 0], [0.34, 0], [0.4, 0.06], [0.4, 0.82], [0.33, 0.95], [0.31, 1.02]], [0.12, 0.2, 0.18], { gloss: 1, through: 1, glow: 0.05 }, 26);
    s.tube(0.35, 0.35, 0.12, BRASS, { gloss: 0.9, at: [0, 1.06, 0] }, 24).ring(0.36, 0.03, "#8c1d17", { at: [0, 1.0, 0], turn: [Math.PI / 2, 0, 0] });
    s.box(0.5, 0.62, 0.05, "#c9962f", { gloss: 0.8, at: [0, 0.48, 0.41] }).box(0.4, 0.52, 0.055, [0.75, 0.62, 0.42], { glow: 0.5, at: [0, 0.48, 0.415] });
    for (const [x, h, w] of [[-0.09, 0.22, 0.1], [0.05, 0.26, 0.11], [0.0, 0.14, 0.08]]) s.box(w, h, 0.02, "#3a2415", { at: [x, 0.24 + h / 2, 0.445] }).ball(w * 0.42, "#3a2415", { at: [x, 0.28 + h, 0.445], size: [1, 1.1, 0.25] }, 10, 8);
  },
  bell(s) {
    s.turned([[0.001, 1.02], [0.12, 1.0], [0.22, 0.9], [0.27, 0.62], [0.32, 0.36], [0.44, 0.14], [0.5, 0.08], [0.46, 0.05], [0.4, 0.12], [0.27, 0.4], [0.2, 0.86], [0.001, 0.9]], BRASS, { gloss: 1 }, 32);
    s.ring(0.455, 0.022, "#7c5418", { gloss: 1, at: [0, 0.17, 0], turn: [Math.PI / 2, 0, 0] }).ring(0.29, 0.016, "#7c5418", { gloss: 1, at: [0, 0.6, 0], turn: [Math.PI / 2, 0, 0] });
    s.ring(0.1, 0.03, "#5c4a30", { gloss: 0.6, at: [0, 1.1, 0] }).box(0.86, 0.12, 0.14, "#4a3520", { at: [0, 1.22, 0] }).ball(0.09, "#2a2a28", { gloss: 0.6, at: [0, 0.06, 0] });
  },
  medicine(s) {
    s.box(0.92, 0.6, 0.42, "#e9e6da", { gloss: 0.8, at: [0, 0.34, 0] }).box(0.96, 0.05, 0.46, "#9fa69c", { gloss: 0.8, at: [0, 0.46, 0] });
    s.box(0.1, 0.32, 0.01, "#13684a", { gloss: 0.7, glow: 0.12, at: [0, 0.27, 0.215] }).box(0.32, 0.1, 0.012, "#13684a", { gloss: 0.7, glow: 0.12, at: [0, 0.27, 0.216] });
    for (const x of [-0.3, 0.3]) s.box(0.08, 0.12, 0.05, BRASS, { gloss: 0.9, at: [x, 0.45, 0.225] });
    s.bent([[-0.17, 0.64, 0], [-0.13, 0.76, 0], [0.13, 0.76, 0], [0.17, 0.64, 0]], 0.022, "#35302a", {}, 10, 6);
  },
  books(s) {
    s.box(1.0, 0.44, 0.6, "#4b2f1a", { gloss: 0.3, at: [0, 0.24, 0] });
    for (const x of [-0.38, 0, 0.38]) s.box(0.07, 0.47, 0.64, BRASS, { gloss: 0.8, at: [x, 0.24, 0] });
    const spines = ["#7d1f1a", "#1d4a6b", "#c08a2a", "#2f5a3a", "#5b2a55", "#a8542b", "#d9caa0"];
    spines.forEach((color, i) => s.box(0.1, 0.36 + (i % 3) * 0.05, 0.34, color, { gloss: 0.2, glow: 0.06, at: [-0.36 + i * 0.12, 0.62 + (i % 3) * 0.02, 0], turn: [0, 0, i === 6 ? -0.25 : 0] }));
  },
  tin(s) {
    s.tube(0.36, 0.36, 0.62, "#b8431f", { gloss: 0.8, at: [0, 0.33, 0] }, 28).tube(0.375, 0.375, 0.12, "#e2c777", { gloss: 0.8, at: [0, 0.68, 0] }, 28).ball(0.06, BRASS, { gloss: 0.9, at: [0, 0.78, 0] });
    s.ring(0.362, 0.02, "#e2c777", { gloss: 0.8, at: [0, 0.12, 0], turn: [Math.PI / 2, 0, 0] }).box(0.36, 0.26, 0.02, "#e2c777", { gloss: 0.6, glow: 0.1, at: [0, 0.36, 0.355] });
  },
  case(s) {
    s.add(new THREE.CapsuleGeometry(0.24, 0.62, 6, 16), "#3b1d14", { gloss: 0.6, at: [0, 0.22, 0], turn: [0, 0, Math.PI / 2], size: [0.8, 1, 1.15] });
    s.add(new THREE.CapsuleGeometry(0.17, 0.34, 6, 14), "#3b1d14", { gloss: 0.6, at: [0.52, 0.2, 0], turn: [0, 0, Math.PI / 2], size: [0.8, 1, 1] });
    for (const x of [-0.28, 0.05, 0.38]) s.box(0.09, 0.09, 0.03, BRASS, { gloss: 1, at: [x, 0.24, 0.27] });
    s.bent([[-0.2, 0.41, 0], [-0.12, 0.52, 0], [0.12, 0.52, 0], [0.2, 0.41, 0]], 0.022, BRASS, { gloss: 0.8 }, 10, 6);
  },
  clock(s) {
    s.tube(0.5, 0.5, 0.2, "#1b2b33", { gloss: 0.8, at: [0, 0.56, 0], turn: [Math.PI / 2, 0, 0] }, 36);
    for (const z of [0.105, -0.105]) {
      s.tube(0.43, 0.43, 0.01, [0.86, 0.82, 0.68], { gloss: 0.6, glow: 0.22, at: [0, 0.56, z], turn: [Math.PI / 2, 0, 0] }, 36);
      for (let i = 0; i < 12; i++) s.box(0.025, i % 3 ? 0.06 : 0.1, 0.014, "#14181a", { at: [Math.sin(i * 0.5236) * 0.36, 0.56 + Math.cos(i * 0.5236) * 0.36, z * 1.06], turn: [0, 0, -i * 0.5236] });
      s.box(0.035, 0.3, 0.016, "#14181a", { at: [0.06, 0.69, z * 1.1], turn: [0, 0, -0.45] }).box(0.045, 0.2, 0.016, "#14181a", { at: [-0.08, 0.6, z * 1.12], turn: [0, 0, 1.15] });
    }
    s.ring(0.5, 0.035, BRASS, { gloss: 1, at: [0, 0.56, 0.1] }, 8, 36).box(0.12, 0.2, 0.1, "#1b2b33", { gloss: 0.6, at: [0, 1.12, 0] });
  },
  candles(s) {
    s.box(0.82, 0.3, 0.52, "#6d4d2c", { at: [0, 0.16, 0] });
    for (let i = 0; i < 12; i++) s.tube(0.045, 0.045, 0.34 + (i % 4) * 0.05, "#efe3c2", { gloss: 0.4, glow: 0.14, through: 0.6, at: [-0.3 + (i % 6) * 0.12, 0.42 + (i % 4) * 0.02, i < 6 ? -0.1 : 0.1] }, 10);
  },
  jars(s) {
    for (const [x, z, color] of [[-0.28, 0, "#8a5a1c"], [0.06, 0.12, "#5f7a2c"], [0.32, -0.08, "#a33a1e"]]) {
      s.tube(0.15, 0.15, 0.4, color, { gloss: 1, through: 0.5, glow: 0.1, at: [x, 0.22, z] }, 18).tube(0.12, 0.12, 0.08, "#e9dcc0", { gloss: 0.7, at: [x, 0.47, z] }, 16);
    }
  },
  kettle(s) {
    s.turned([[0.001, 0], [0.34, 0], [0.42, 0.12], [0.4, 0.3], [0.24, 0.5], [0.15, 0.53], [0.12, 0.6], [0.001, 0.62]], "#b5562a", { gloss: 1 }, 30);
    s.ball(0.05, "#20262a", { gloss: 0.6, at: [0, 0.67, 0] }).bent([[0.34, 0.2, 0], [0.55, 0.3, 0], [0.6, 0.5, 0], [0.7, 0.54, 0]], 0.05, "#b5562a", { gloss: 1 }, 12, 10).bent([[-0.25, 0.48, 0], [-0.22, 0.86, 0], [0.22, 0.86, 0], [0.25, 0.48, 0]], 0.028, "#20262a", { gloss: 0.6 }, 16, 8);
  },
};

export class Find {
  constructor(thing) {
    const s = new Shape();
    (makers[thing] ?? makers.case)(s);
    const { picture, shadow } = solidMaterial({ side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(s.geometry(), picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.layers.enable(1);
    this.home = new THREE.Vector3();
    this.state = "waiting";
    this.away = 0;
  }
  put(x, y, z, turn) {
    this.home.set(x, y, z);
    this.turn = turn;
    this.mesh.position.copy(this.home);
    this.mesh.rotation.set(0.05, turn, 0.07);
    this.mesh.scale.setScalar(1.15);
    this.mesh.layers.enable(1);
    this.state = "waiting";
  }
  /** Flies into the basket under the boat and stays there. */
  update(dt, time, sub, slot) {
    if (this.state === "waiting") {
      this.mesh.rotation.z = 0.07 + Math.sin(time * 0.7) * 0.02;
      return;
    }
    if (this.state === "gone") return;
    // In the basket it throws no shadow of its own.
    this.mesh.layers.disable(1);
    this.away = Math.min(1, this.away + dt * 1.1);
    const k = this.away * this.away * (3 - 2 * this.away);
    const to = sub.group.localToWorld(new THREE.Vector3((slot - 0.5) * 0.42, -1.2, 0.15 - slot * 0.42));
    this.mesh.position.copy(this.home).lerp(to, k);
    this.mesh.position.y += Math.sin(k * Math.PI) * 0.9;
    this.mesh.rotation.set(0.05 * (1 - k), this.turn * (1 - k) + sub.group.rotation.y * k + (1 - k) * k * 6, 0);
    this.mesh.scale.setScalar(1.15 - k * 0.52);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.userData.shadow.dispose();
  }
}

/** The chain of the buoy, with the depth on enamel plates. */
export class Chain {
  constructor() {
    const link = new Shape().ring(0.085, 0.022, "#4c4438", { gloss: 0.5, grow: 0.7, size: [0.72, 1.35, 1] }, 6, 12);
    const { picture, shadow } = solidMaterial({ many: true, fade: true });
    const base = link.geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    this.count = Math.ceil(SEA / 0.19);
    this.where = new THREE.InstancedBufferAttribute(new Float32Array(this.count * 4), 4);
    g.setAttribute("iPlace", this.where);
    g.setAttribute("iShape", new THREE.InstancedBufferAttribute(new Float32Array(this.count * 4).fill(1), 4));
    g.instanceCount = this.count;
    this.links = new THREE.Mesh(g, picture);
    this.links.userData.shadow = shadow;
    this.links.frustumCulled = false;
    this.links.layers.enable(1);

    const atlas = new Atlas(1024, 256);
    const boards = new Boards();
    for (let depth = 10; depth < SEA; depth += 10) {
      const at = atlas.room(190, 76);
      if (!at) break;
      atlas.pen.font = "700 58px 'Alumni Sans','Segoe UI',sans-serif";
      enamel(atlas.pen, at, [`${depth} m`], 58);
      boards.add(0.75, SEA - depth, 0.03, 0, 1, 1.25, 0.5, 0.06, atlas.uv(at), depth * 0.013, 0, true);
    }
    const texture = new THREE.CanvasTexture(atlas.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const look = boardMaterial(texture);
    this.plates = new THREE.Mesh(boards.geometry(), look.picture);
    this.plates.userData.shadow = look.shadow;
    this.plates.frustumCulled = false;
    this.plates.layers.enable(1);

    const weight = new Shape().turned([[0.001, 0.75], [0.3, 0.75], [0.62, 0.55], [0.8, 0.1], [0.8, -0.2], [0.001, -0.2]], "#5d5a50", { grow: 0.9 }, 18).ring(0.17, 0.045, "#4c4438", { gloss: 0.5, grow: 0.6, at: [0, 0.86, 0] });
    const stone = solidMaterial();
    this.weight = new THREE.Mesh(weight.geometry(), stone.picture);
    this.weight.userData.shadow = stone.shadow;
    this.weight.layers.enable(1);
    this.group = new THREE.Group();
    this.group.add(this.links, this.plates, this.weight);
    this.casters = [this.links, this.plates, this.weight];
  }
  /** Hangs from the sea to the ground at a place; the plates look towards the street. */
  put(x, z, ground, nx, nz) {
    for (let i = 0; i < this.count; i++) {
      const y = SEA - 1.3 - i * 0.19;
      this.where.setXYZW(i, x, Math.max(y, ground + 0.8), z, (i % 2) * 1.5708 + 0.3);
    }
    this.where.needsUpdate = true;
    this.plates.position.set(x, 0, z);
    this.plates.rotation.y = Math.atan2(nx, nz);
    this.weight.position.set(x, ground, z);
  }
}
