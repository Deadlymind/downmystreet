// Puts a built town on screen.
import * as THREE from "../../vendor/three.module.min.js";
import { shared } from "../render/water.js";
import { CHUNK } from "./build.js";
import { houseMaterials, sandMaterial, streetMaterial } from "./materials.js";
import { makeLoose } from "./props.js";

const geometryOf = ({ position, normal, uv, info, more, index }) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("aNormal", new THREE.BufferAttribute(normal, 4, true));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.setAttribute("aInfo", new THREE.BufferAttribute(info, 4));
  g.setAttribute("aMore", new THREE.BufferAttribute(more, 4));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
};

export class TownView {
  constructor(town, world, { amount = 1 } = {}) {
    this.group = new THREE.Group();
    this.casters = [];
    this.houses = houseMaterials();
    this.world = world;
    const cast = (mesh, shadow) => {
      mesh.userData.shadow = shadow;
      mesh.layers.enable(1);
      this.casters.push(mesh);
    };
    this.chunks = world.chunks.map(({ houses }) => {
      const mesh = new THREE.Mesh(geometryOf(houses), this.houses.picture);
      cast(mesh, this.houses.shadow);
      this.group.add(mesh);
      return mesh;
    });
    this.streets = new THREE.Mesh(geometryOf(world.streets), streetMaterial());
    this.group.add(this.streets);

    const sand = sandMaterial();
    const w = world.cells + 1;
    const index = [];
    for (let j = 0; j < world.cells; j++)
      for (let i = 0; i < world.cells; i++) {
        const a = j * w + i;
        index.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      }
    const shape = new THREE.BufferAttribute(new Uint16Array(index), 1);
    this.heights = new Map();
    for (const { i, j, heights } of world.grounds) {
      this.heights.set(`${i},${j}`, heights);
      const position = new Float32Array(w * w * 3);
      const normal = new Float32Array(w * w * 3);
      for (let b = 0; b < w; b++)
        for (let a = 0; a < w; a++) {
          const k = b * w + a;
          position[k * 3] = i * CHUNK + a * world.step;
          position[k * 3 + 1] = heights[k];
          position[k * 3 + 2] = j * CHUNK + b * world.step;
          const dx = (heights[b * w + Math.min(w - 1, a + 1)] - heights[b * w + Math.max(0, a - 1)]) / (world.step * (a === 0 || a === w - 1 ? 1 : 2));
          const dz = (heights[Math.min(w - 1, b + 1) * w + a] - heights[Math.max(0, b - 1) * w + a]) / (world.step * (b === 0 || b === w - 1 ? 1 : 2));
          const l = Math.hypot(dx, 1, dz);
          normal[k * 3] = -dx / l;
          normal[k * 3 + 1] = 1 / l;
          normal[k * 3 + 2] = -dz / l;
        }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.BufferAttribute(position, 3));
      g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
      g.setIndex(shape);
      g.computeBoundingSphere();
      this.group.add(new THREE.Mesh(g, sand));
    }
    // Beyond the town there is only sand.
    const plain = new THREE.Mesh(new THREE.RingGeometry(560, 2400, 48, 6).rotateX(-Math.PI / 2), sand);
    plain.position.y = -0.4;
    this.group.add(plain);

    this.loose = makeLoose(world.loose, amount);
    for (const one of this.loose) {
      this.group.add(one.mesh);
      if (one.mesh.layers.isEnabled(1)) this.casters.push(one.mesh);
    }
    this.last = new THREE.Vector3(1e9, 0, 0);
  }

  groundAt(x, z) {
    const { cells, step } = this.world;
    const i = Math.floor(x / CHUNK);
    const j = Math.floor(z / CHUNK);
    const heights = this.heights.get(`${i},${j}`);
    if (!heights) return -0.4;
    const a = Math.min(cells - 1e-3, (x - i * CHUNK) / step);
    const b = Math.min(cells - 1e-3, (z - j * CHUNK) / step);
    const p = Math.floor(a);
    const q = Math.floor(b);
    const f = a - p;
    const g = b - q;
    const w = cells + 1;
    return (heights[q * w + p] * (1 - f) + heights[q * w + p + 1] * f) * (1 - g) + (heights[(q + 1) * w + p] * (1 - f) + heights[(q + 1) * w + p + 1] * f) * g;
  }

  update(camera, above = false) {
    const reach = above ? 480 : shared.uPing.value.w < 8 ? 330 : 190;
    this.streets.visible = !above;
    for (const mesh of this.chunks) {
      const s = mesh.geometry.boundingSphere;
      mesh.visible = s.center.distanceTo(camera.position) - s.radius < reach;
    }
    if (this.last.distanceTo(camera.position) > 5) {
      this.last.copy(camera.position);
      for (const one of this.loose) one.update(camera.position.x, camera.position.z);
    }
  }

  dispose() {
    this.group.traverse((mesh) => mesh.geometry?.dispose());
    for (const one of this.loose) one.dispose();
    this.houses.picture.dispose();
    this.houses.shadow.dispose();
    this.streets.material.dispose();
  }
}
