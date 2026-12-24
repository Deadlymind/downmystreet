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
  bottle(s) {
    // Green glass, a cork under sealing wax, and a rolled sheet inside.
    s.turned([[0.001, 0], [0.2, 0], [0.24, 0.04], [0.24, 0.54], [0.21, 0.67], [0.1, 0.8], [0.08, 0.88], [0.08, 1.02], [0.105, 1.03], [0.105, 1.09], [0.07, 1.1]], [0.07, 0.3, 0.2], { gloss: 1, through: 1, glow: 0.09 }, 30);
    s.tube(0.075, 0.065, 0.16, "#8a6238", { at: [0, 1.15, 0] }, 14).turned([[0.09, 1.16], [0.095, 1.2], [0.07, 1.25], [0.001, 1.26]], "#a3261c", { gloss: 0.9 }, 16);
    for (const a of [0.6, 2.4, 4.4]) s.tube(0.016, 0.012, 0.12, "#a3261c", { gloss: 0.9, at: [Math.sin(a) * 0.09, 1.12, Math.cos(a) * 0.09] }, 8);
    // Seen through the glass: the sheet lies close behind it.
    s.add(new THREE.CylinderGeometry(0.2425, 0.2425, 0.44, 14, 1, true, -0.62, 1.24), "#f1e6cf", { gloss: 0.8, glow: 0.42, at: [0, 0.3, 0] });
    for (const y of [0.13, 0.2, 0.27, 0.34]) s.add(new THREE.CylinderGeometry(0.2435, 0.2435, 0.014, 12, 1, true, -0.44, y > 0.3 ? 0.55 : 0.88), "#26417c", { gloss: 0.8, glow: 0.2, at: [0, 0.52 - y + 0.06, 0] });
    s.ring(0.246, 0.012, "#a3261c", { gloss: 0.6, at: [0, 0.3, 0], turn: [Math.PI / 2, 0, 0] }, 6, 30);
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
  projector(s) {
    s.box(0.34, 0.5, 0.62, "#5a7a80", { gloss: 0.7, at: [0, 0.36, 0] }).box(0.44, 0.08, 0.74, "#2c3a3e", { gloss: 0.6, at: [0, 0.07, 0] });
    s.tube(0.1, 0.12, 0.28, BRASS, { gloss: 1, at: [0, 0.44, 0.42], turn: [Math.PI / 2, 0, 0] }, 18).ball(0.085, [1, 0.85, 0.55], { glow: 0.9, gloss: 1, at: [0, 0.44, 0.55], size: [1, 1, 0.4] }, 12, 8);
    for (const [y, z, r] of [[0.9, 0.3, 0.3], [0.84, -0.32, 0.25]]) {
      s.box(0.05, 0.46, 0.07, "#1c2528", { gloss: 0.6, at: [0.1, y - 0.2, z * 0.8] }).tube(r * 0.78, r * 0.78, 0.07, "#15100c", { gloss: 0.7, at: [0.2, y, z], turn: [0, 0, Math.PI / 2] }, 26);
      for (const x of [0.15, 0.25]) {
        s.ring(r, 0.02, "#a9b0a6", { gloss: 0.9, at: [x, y, z], turn: [0, Math.PI / 2, 0] }, 6, 28);
        for (let i = 0; i < 4; i++) s.box(0.014, r * 1.95, 0.036, "#a9b0a6", { gloss: 0.9, at: [x, y, z], turn: [(i / 4) * Math.PI, 0, 0] });
      }
    }
  },
  lamp(s) {
    // A surgeon's lamp on a heavy foot.
    const head = { at: [0, 1.02, 0.3], turn: [-0.9, 0, 0] };
    s.turned([[0.001, 0.1], [0.28, 0.08], [0.34, 0.02], [0.34, 0], [0.001, 0]], "#24393a", { gloss: 0.8 }, 28).bent([[0, 0.05, -0.05], [0, 0.6, -0.12], [0, 1.02, -0.06], [0, 1.12, 0.18]], 0.035, "#c9cfc6", { gloss: 1 }, 18, 8);
    s.turned([[0.02, 0.21], [0.17, 0.18], [0.31, 0.06], [0.37, -0.07]], "#dfe5da", { gloss: 1, ...head }, 30).turned([[0.355, -0.065], [0.29, 0.04], [0.15, 0.14], [0.001, 0.16]], [1, 0.93, 0.76], { gloss: 0.9, glow: 0.3, ...head }, 30);
    s.ball(0.085, [1, 0.88, 0.62], { glow: 2.2, at: [0, 1.015, 0.31] }, 12, 8).ring(0.365, 0.018, BRASS, { gloss: 1, at: [0, 0.977, 0.355], turn: [Math.PI / 2 - 0.9, 0, 0] }, 6, 30);
    for (const a of [0, 1.05, 2.09]) s.box(0.7, 0.012, 0.012, BRASS, { gloss: 1, at: [0, 0.977, 0.355], turn: [Math.PI / 2 - 0.9, 0, a] });
  },
  letters(s) {
    s.turned([[0.001, 0], [0.33, 0], [0.42, 0.15], [0.41, 0.4], [0.27, 0.62], [0.2, 0.67], [0.28, 0.8], [0.25, 0.82], [0.001, 0.7]], "#8d7850", { gloss: 0.1 }, 22).ring(0.215, 0.028, "#3f311d", { at: [0, 0.67, 0], turn: [Math.PI / 2, 0, 0] }, 7, 24);
    s.box(0.2, 0.13, 0.02, "#173d9c", { gloss: 0.3, at: [0, 0.32, 0.415], turn: [-0.05, 0, 0] });
    for (const [x, y, z, a, b, c] of [[-0.1, 0.86, 0.04, 0.2, 0.3, 0.25], [0.1, 0.89, -0.02, -0.15, -0.2, -0.3], [0.02, 0.92, -0.1, -0.3, 0.1, 0.05], [0.42, 0.05, 0.34, -1.35, 0.4, 0], [-0.4, 0.045, 0.4, -1.4, -0.5, 0]])
      s.box(0.32, 0.21, 0.014, "#e9dfc4", { gloss: 0.2, glow: 0.06, at: [x, y, z], turn: [a, b, c] }).ball(0.03, "#a3261c", { gloss: 0.9, glow: 0.08, at: [x + Math.sin(b) * 0.012, y + (a < -1 ? 0.014 : 0), z + (a < -1 ? 0 : 0.014)], size: [1, 1, 0.6] }, 8, 6);
  },
  toys(s) {
    s.tube(0.36, 0.31, 0.42, "#2c5c86", { gloss: 0.85, at: [0, 0.22, 0] }, 28).ring(0.36, 0.024, "#e2c777", { gloss: 0.9, at: [0, 0.43, 0], turn: [Math.PI / 2, 0, 0] }, 7, 30).ring(0.336, 0.016, "#c23a2a", { gloss: 0.8, at: [0, 0.2, 0], turn: [Math.PI / 2, 0, 0] }, 6, 30);
    // A bear looks over the rim.
    s.ball(0.17, "#7d4f29", { at: [-0.11, 0.6, 0.05] }, 14, 10);
    for (const x of [-0.23, 0.01]) s.ball(0.062, "#7d4f29", { at: [x, 0.74, 0.04] }, 10, 8);
    s.ball(0.075, "#c79a6a", { at: [-0.11, 0.565, 0.19], size: [1, 0.8, 0.7] }, 10, 8).ball(0.026, "#120c08", { gloss: 1, at: [-0.11, 0.59, 0.245] }, 8, 6);
    for (const x of [-0.17, -0.05]) s.ball(0.02, "#120c08", { gloss: 1, at: [x, 0.645, 0.2] }, 8, 6);
    s.ball(0.15, "#c23a2a", { gloss: 0.9, at: [0.18, 0.53, 0.06] }, 16, 12).ring(0.151, 0.018, "#f1e6cf", { gloss: 0.8, at: [0.18, 0.53, 0.06], turn: [0.5, 0.6, 0] }, 6, 24);
    // Blocks beside it.
    for (const [x, z, a, color] of [[0.48, 0.2, 0.4, "#c98f35"], [0.42, -0.12, 1.1, "#3f6a58"], [0.46, 0.05, 0.7, "#a3261c"]]) s.box(0.14, 0.14, 0.14, color, { gloss: 0.4, at: [x, color === "#a3261c" ? 0.21 : 0.07, z], turn: [0, a, 0] });
  },
  tools(s) {
    s.box(0.88, 0.3, 0.4, "#a3261c", { gloss: 0.7, grow: 0.15, at: [0, 0.17, 0] }).box(0.92, 0.055, 0.44, "#7c1a13", { gloss: 0.7, grow: 0.15, at: [0, 0.34, 0] });
    s.bent([[-0.3, 0.35, 0], [-0.26, 0.58, 0], [0.26, 0.58, 0], [0.3, 0.35, 0]], 0.024, "#2a2a28", { gloss: 0.7 }, 14, 8).tube(0.038, 0.038, 0.36, "#6b4a2c", { gloss: 0.3, at: [0, 0.58, 0], turn: [0, 0, Math.PI / 2] }, 10);
    for (const x of [-0.27, 0.27]) s.box(0.1, 0.12, 0.03, BRASS, { gloss: 1, at: [x, 0.29, 0.21] });
    // A hammer and a spanner lean on it.
    s.tube(0.022, 0.028, 0.66, "#8a6238", { gloss: 0.3, at: [0.52, 0.33, 0.12], turn: [0.1, 0, 0.28] }, 9).box(0.24, 0.085, 0.085, "#9aa19e", { gloss: 1, at: [0.43, 0.66, 0.15], turn: [0.1, 0, 0.28] });
    s.box(0.05, 0.5, 0.02, "#9aa19e", { gloss: 1, at: [-0.5, 0.26, 0.16], turn: [0.16, 0, -0.22] }).ring(0.06, 0.022, "#9aa19e", { gloss: 1, at: [-0.44, 0.53, 0.2], turn: [0.16, 0, -0.22] }, 6, 16);
  },
  blankets(s) {
    s.tube(0.3, 0.3, 0.92, "#8c2f24", { gloss: 0.05, at: [0, 0.31, 0], turn: [0, 0, Math.PI / 2] }, 28);
    for (const [x, color, w] of [[-0.33, "#d9c48e", 0.1], [0, "#2c4f66", 0.16], [0.33, "#d9c48e", 0.1]]) s.tube(0.306, 0.306, w, color, { gloss: 0.05, at: [x, 0.31, 0], turn: [0, 0, Math.PI / 2] }, 28);
    for (const x of [-0.463, 0.463]) for (const r of [0.24, 0.17, 0.1]) s.ring(r, 0.014, "#d9c48e", { gloss: 0.05, at: [x, 0.31, 0], turn: [0, Math.PI / 2, 0] }, 5, 24);
    for (const x of [-0.2, 0.2]) s.ring(0.312, 0.022, "#3b1d14", { gloss: 0.5, at: [x, 0.31, 0], turn: [0, Math.PI / 2, 0] }, 6, 30).box(0.08, 0.07, 0.03, BRASS, { gloss: 1, at: [x, 0.36, 0.315] });
    s.box(0.66, 0.1, 0.44, "#3f6a58", { gloss: 0.05, at: [0, 0.66, 0], turn: [0, 0.06, 0] }).box(0.64, 0.1, 0.42, "#c98f35", { gloss: 0.05, at: [0.02, 0.76, 0.01], turn: [0, -0.08, 0.02] });
  },
  painting(s) {
    // A small sea picture in a gilded frame, leaning back a little.
    const lean = (x, y, z) => ({ at: [x, 0.02 + y * 0.97 + z * 0.1, z - y * 0.2 + 0.1], turn: [-0.2, 0, 0] });
    const gold = "#c2922e";
    s.box(1.0, 0.72, 0.03, "#2f6a86", { gloss: 0.9, glow: 0.12, ...lean(0, 0.46, 0) });
    s.box(0.98, 0.34, 0.034, [0.86, 0.6, 0.36], { gloss: 0.9, glow: 0.22, ...lean(0, 0.65, 0.001) }).box(0.98, 0.1, 0.036, "#1c4258", { gloss: 0.9, glow: 0.1, ...lean(0, 0.17, 0.001) });
    s.ball(0.075, [1, 0.86, 0.5], { glow: 0.7, ...lean(0.24, 0.62, 0.02), size: [1, 1, 0.1] }, 16, 10);
    for (const [x, y, w, h, color] of [[-0.18, 0.41, 0.26, 0.045, "#3b1d14"], [-0.2, 0.56, 0.018, 0.28, "#3b1d14"]]) s.box(w, h, 0.012, color, { gloss: 0.6, ...lean(x, y, 0.022) });
    const sail = new THREE.Shape([[-0.19, 0], [-0.19, 0.25], [-0.02, 0.01]].map(([x, y]) => new THREE.Vector2(x, y)));
    s.add(new THREE.ExtrudeGeometry(sail, { depth: 0.012, bevelEnabled: false }), "#f1e6cf", { gloss: 0.5, glow: 0.2, ...lean(0, 0.45, 0.024) });
    for (const [x, y, w, h] of [[0, 0.86, 1.16, 0.12], [0, 0.06, 1.16, 0.12], [-0.53, 0.46, 0.12, 0.74], [0.53, 0.46, 0.12, 0.74]]) s.box(w, h, 0.09, gold, { gloss: 0.9, grow: 0.05, ...lean(x, y, 0.01) });
    for (const x of [-0.53, 0.53]) for (const y of [0.06, 0.86]) s.ball(0.085, gold, { gloss: 1, ...lean(x, y, 0.04), size: [1, 1, 0.6] }, 12, 8);
  },
  kettle(s) {
    s.turned([[0.001, 0], [0.34, 0], [0.42, 0.12], [0.4, 0.3], [0.24, 0.5], [0.15, 0.53], [0.12, 0.6], [0.001, 0.62]], "#b5562a", { gloss: 1 }, 30);
    s.ball(0.05, "#20262a", { gloss: 0.6, at: [0, 0.67, 0] }).bent([[0.34, 0.2, 0], [0.55, 0.3, 0], [0.6, 0.5, 0], [0.7, 0.54, 0]], 0.05, "#b5562a", { gloss: 1 }, 12, 10).bent([[-0.25, 0.48, 0], [-0.22, 0.86, 0], [0.22, 0.86, 0], [0.25, 0.48, 0]], 0.028, "#20262a", { gloss: 0.6 }, 16, 8);
  },
};

/** Where things lie in the basket under the boat. */
const SLOTS = [[-0.2, 0.28], [0.2, -0.12], [-0.17, -0.56]];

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
    this.fell = 0;
  }
  put(x, y, z, turn) {
    this.home.set(x, y, z);
    this.turn = turn;
    this.mesh.position.copy(this.home);
    this.mesh.rotation.set(0.05, turn, 0.07);
    this.mesh.scale.setScalar(1.15);
    this.mesh.layers.enable(1);
    this.state = "waiting";
    this.away = 0;
  }
  /** Tumbles out of the basket and stays where it lands. */
  drop(floor) {
    this.from = this.mesh.position.clone();
    this.home.set(this.from.x, Math.min(floor, this.from.y), this.from.z);
    this.state = "falling";
    this.fell = this.away = 0;
  }
  /** Flies into the basket under the boat and stays there. */
  update(dt, time, sub, slot) {
    if (this.state === "falling") {
      this.fell += dt;
      const t = this.fell;
      const y = Math.max(this.home.y, this.from.y - 0.5 * t - 1.1 * t * t);
      this.mesh.position.set(this.home.x + Math.sin(t * 2.1) * 0.3 * Math.min(1, y - this.home.y), y, this.home.z);
      this.mesh.rotation.set(Math.sin(t * 2.6) * 0.5, this.turn + t * 0.8, Math.cos(t * 2.2) * 0.4);
      this.mesh.scale.setScalar(Math.min(1.15, 0.63 + t * 0.6));
      if (y <= this.home.y) this.put(this.home.x, this.home.y, this.home.z, this.mesh.rotation.y);
      return;
    }
    if (this.state === "waiting") {
      this.mesh.rotation.z = 0.07 + Math.sin(time * 0.7) * 0.02;
      return;
    }
    if (this.state === "gone") return;
    // In the basket it throws no shadow of its own.
    this.mesh.layers.disable(1);
    this.away = Math.min(1, this.away + dt * 1.1);
    const k = this.away * this.away * (3 - 2 * this.away);
    const to = sub.group.localToWorld(new THREE.Vector3(SLOTS[slot % 3][0], -1.2, SLOTS[slot % 3][1]));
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
