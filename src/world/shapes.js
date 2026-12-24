// A small workshop: puts simple shapes together into one mesh with colours in its corners.
import * as THREE from "../../vendor/three.module.min.js";

/** A smooth line through rows of numbers. */
export function through(rows, t) {
  const n = rows.length - 1;
  const at = Math.min(n - 1e-6, Math.max(0, t * n));
  const i = Math.floor(at);
  const f = at - i;
  const [a, b, c, d] = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(n, i + 2)]];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
export const skin = (position, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
/** Joins rings of points into a closed skin; the rings run from the nose back, or from the root out. */
export function rings(count, sides, point, turned = false) {
  const position = [];
  const index = [];
  for (let i = 0; i <= count; i++)
    for (let k = 0; k < sides; k++) {
      position.push(...point(i / count, (k / sides) * Math.PI * 2));
      if (!i) continue;
      const [a, b, c, d] = [(i - 1) * sides + k, (i - 1) * sides + ((k + 1) % sides), i * sides + k, i * sides + ((k + 1) % sides)];
      if (turned) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  return skin(position, index);
}
/** A fin: cuts of [front, back, half thickness] from the root to the tip. */
export const fin = (cuts, thick, turned) =>
  rings(18, 10, (t, a) => {
    const [x0, y0, z0, x1, y1, z1, deep] = through(cuts, t);
    const [c, s] = [Math.cos(a), Math.sin(a) * deep * (0.75 + 0.25 * Math.cos(a))];
    return [(x0 + x1) / 2 + ((x0 - x1) / 2) * c + thick[0] * s, (y0 + y1) / 2 + ((y0 - y1) / 2) * c + thick[1] * s, (z0 + z1) / 2 + ((z0 - z1) / 2) * c];
  }, turned);

export class Shape {
  constructor() {
    this.position = [];
    this.normal = [];
    this.color = [];
    this.mat = [];
    this.index = [];
  }
  /** gloss: shiny, glow: gives light, grow: overgrown, through: light passes through. */
  add(geometry, color, { gloss = 0.1, glow = 0, grow = 0, through = 0, at = [0, 0, 0], turn = [0, 0, 0], size = [1, 1, 1], tint } = {}) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), Array.isArray(size) ? new THREE.Vector3(...size) : new THREE.Vector3(size, size, size));
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrix);
    const p = geometry.attributes.position;
    const n = geometry.attributes.normal;
    const first = this.position.length / 3;
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    const base = Array.isArray(color) ? color : new THREE.Color(color).toArray();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      this.position.push(v.x, v.y, v.z);
      const local = tint ? tint(v, c) : base;
      this.color.push(...local);
      v.fromBufferAttribute(n, i).applyMatrix3(normalMatrix).normalize();
      this.normal.push(v.x, v.y, v.z);
      this.mat.push(gloss, glow, grow, through);
    }
    const flip = matrix.determinant() < 0;
    const list = geometry.index ? geometry.index.array : Array.from({ length: p.count }, (_, i) => i);
    for (let i = 0; i < list.length; i += 3) this.index.push(first + list[i], first + list[i + (flip ? 2 : 1)], first + list[i + (flip ? 1 : 2)]);
    return this;
  }
  box(w, h, d, color, options) {
    return this.add(new THREE.BoxGeometry(w, h, d), color, options);
  }
  tube(top, bottom, h, color, options, sides = 10, open = false) {
    return this.add(new THREE.CylinderGeometry(top, bottom, h, sides, 1, open), color, options);
  }
  ball(r, color, options, w = 14, h = 10) {
    return this.add(new THREE.SphereGeometry(r, w, h), color, options);
  }
  ring(r, t, color, options, a = 8, b = 18) {
    return this.add(new THREE.TorusGeometry(r, t, a, b), color, options);
  }
  turned(points, color, options, sides = 20) {
    return this.add(new THREE.LatheGeometry(points.map(([x, y]) => new THREE.Vector2(x, y)), sides), color, options);
  }
  bent(points, r, color, options, along = 14, sides = 7) {
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), along, r, sides), color, options);
  }
  /** A side view, pushed out to a width. */
  pushed(points, width, color, options = {}, round = 0.06) {
    const outline = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
    const geometry = new THREE.ExtrudeGeometry(outline, { depth: width - round * 2, bevelEnabled: round > 0, bevelSize: round, bevelThickness: round, bevelSegments: 2, curveSegments: 4 });
    geometry.translate(0, 0, -(width - round * 2) / 2);
    geometry.rotateY(-Math.PI / 2);
    return this.add(geometry, color, options);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(this.position), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(this.normal), 3));
    g.setAttribute("aColor", new THREE.BufferAttribute(new Float32Array(this.color), 3));
    g.setAttribute("aMat", new THREE.BufferAttribute(new Float32Array(this.mat), 4));
    g.setIndex(this.position.length / 3 > 65535 ? new THREE.BufferAttribute(new Uint32Array(this.index), 1) : new THREE.BufferAttribute(new Uint16Array(this.index), 1));
    return g;
  }
}
