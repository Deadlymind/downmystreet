// Water plants with real leaves. They stand where the simple ones stand, and the slow water moves them in the same way.
import * as THREE from "../../vendor/three.module.min.js";

/** Leaves are cut out of strips: this is half the width of a strip, in metres. */
export const STRIP = 0.12;

/** Half the width of a leaf at a place between its root and its tip. The same sum stands in the shader. */
const blade = (t) => Math.max(0.02 * Math.sqrt(Math.max(0, 1 - ((t - 0.085) / 0.055) ** 2)), 0.1 * Math.max(0, Math.sin(Math.PI * Math.max(0, (t - 0.13) / 0.87) ** 0.62)) ** 0.85);
const strap = (t) => 0.078 * Math.min(1, t / 0.12) * (1 - 0.7 * Math.max(0, (t - 0.55) / 0.45) ** 1.5);
export const leafGlsl = /* glsl */ `
float blade(float t){ float a=(t-.085)/.055; return max(.02*sqrt(max(1.-a*a,0.)),max(.1*pow(max(sin(3.1416*pow(max((t-.13)/.87,0.),.62)),0.),.85),.0045*step(t,.3))); }
float strap(float t){ return .078*min(1.,t/.12)*(1.-.7*pow(max((t-.55)/.45,0.),1.5)); }`;

class Weed {
  constructor(color, through) {
    Object.assign(this, { color, through, position: [], normal: [], leaf: [], index: [] });
  }
  corner(p, n, leaf) {
    this.position.push(...p);
    this.normal.push(...n);
    this.leaf.push(...leaf);
  }
  /** One leaf. `line` gives its middle, the way across and the way its face looks, `wide` half its width. */
  strip(steps, id, from, wide, line) {
    const first = this.position.length / 3;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const [middle, across, face] = line(t, i);
      // The strip is a little wider than the leaf, also between two corners.
      const w = Math.min(STRIP, 0.012 + 1.25 * Math.max(...[-0.5, 0, 0.5].map((k) => wide(Math.min(1, Math.max(0, t + k / steps))))));
      for (const e of [-1, 1]) this.corner(middle.map((v, k) => v + across[k] * w * e), face, [(w * e) / STRIP, from + t, id]);
      if (i) this.index.push(first + i * 2 - 2, first + i * 2 - 1, first + i * 2, first + i * 2 - 1, first + i * 2 + 1, first + i * 2);
    }
  }
  attributes() {
    const count = this.position.length / 3;
    const same = (list) => new Float32Array(count * list.length).map((_, i) => list[i % list.length]);
    return {
      position: new THREE.Float32BufferAttribute(this.position, 3),
      normal: new THREE.Float32BufferAttribute(this.normal, 3),
      aColor: new THREE.BufferAttribute(same(this.color), 3),
      aMat: new THREE.BufferAttribute(same([0.2, 0, 0, this.through]), 4),
      aLeaf: new THREE.Float32BufferAttribute(this.leaf, 3),
    };
  }
}

export const WEEDS = {
  /** Wide straps with ruffled edges, five from one root. */
  low() {
    const weed = new Weed([0.2, 0.34, 0.09], 0.75);
    for (let k = 0; k < 6; k++) {
      const turn = k * 1.15;
      const high = 1 - ((k * 0.37) % 0.55);
      weed.strip(26, k, 2, strap, (t) => {
        const a = turn + 1.57 + t * 1.5 + Math.sin(k + t * 4) * 0.3;
        const off = 0.05 + t * t * (0.34 + k * 0.07) + Math.sin(t * 5 + k * 2) * 0.03 * t;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const lift = Math.sin(t * 17 + k * 2.3) * 0.3 * Math.min(1, t * 4);
        return [[Math.cos(turn) * off, t * high, Math.sin(turn) * off], [c - s * lift, 0, s + c * lift], [-s, 0.3, c]];
      });
    }
    return weed;
  },
  /** Giant kelp: a long rope with a leaf at every step, and a float at the root of every leaf. */
  tall() {
    const weed = new Weed([0.36, 0.33, 0.075], 0.85);
    const rope = 14;
    for (let i = 0; i <= rope; i++) for (let k = 0; k < 4; k++) {
      const a = (k / 4) * 6.283 + i * 0.5;
      const r = 0.017 * (1 - (i / rope) * 0.55);
      weed.corner([Math.cos(a) * r, i / rope, Math.sin(a) * r], [Math.cos(a), 0, Math.sin(a)], [0, -1, i]);
      const next = (k + 1) % 4;
      if (i) weed.index.push(i * 4 - 4 + k, i * 4 + k, i * 4 - 4 + next, i * 4 - 4 + next, i * 4 + k, i * 4 + next);
    }
    const leaves = 36;
    for (let l = 0; l < leaves; l++) {
      const h = 0.03 + (l / leaves) * 0.95;
      const turn = l * 2.4 + Math.sin(l * 5.1) * 0.5;
      const long = (0.42 + 0.42 * Math.sin(h * 3)) * (0.75 + ((l * 7) % 5) * 0.12);
      weed.strip(7, l, 0, blade, (t) => {
        const a = turn + Math.sin(t * 2.6 + l) * 0.35 * t;
        const out = 0.012 + t * long * (1 - 0.12 * t);
        const roll = Math.sin(l * 3.7) * 0.8 + Math.sin(t * 3.4 + l) * 0.55;
        // Some leaves stream upwards, others already hang.
        const rise = 0.075 + 0.055 * Math.sin(l * 2.9);
        const [c, s, u, v] = [Math.cos(a), Math.sin(a), Math.cos(roll), Math.sin(roll)];
        return [[c * out, h + rise * t - 0.085 * t * t, s * out], [-s * u, v * 0.2, c * u], [s * v, u, -c * v]];
      });
    }
    return weed;
  },
};
