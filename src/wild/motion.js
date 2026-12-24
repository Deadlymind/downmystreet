// Small helpers for everything down there that moves by itself.
import * as THREE from "../../vendor/three.module.min.js";

export const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const mix = (a, b, k) => a + (b - a) * k;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/** Goes towards a number, quicker the further away it still is. */
export const near = (now, want, speed, dt) => now + (want - now) * (1 - Math.exp(-dt * speed));
/** The same for a direction, always the short way round. */
export const turn = (now, want, speed, dt) => now + Math.atan2(Math.sin(want - now), Math.cos(want - now)) * (1 - Math.exp(-dt * speed));

const [way, side] = [new THREE.Vector3(), new THREE.Vector3()];
/** Where the knee is when both ends and both lengths are known. It bends towards `out`. */
export function knee(from, to, a, b, out, into) {
  way.subVectors(to, from);
  const far = clamp(way.length(), Math.abs(a - b) + 1e-3, a + b - 1e-3);
  way.normalize();
  const x = (a * a - b * b + far * far) / (2 * far);
  side.copy(out).addScaledVector(way, -out.dot(way)).normalize();
  return into.copy(from).addScaledVector(way, x).addScaledVector(side, Math.sqrt(Math.max(0, a * a - x * x)));
}
/** A place in the frame of a bone, in the town. */
export const on = (matrix, x, y, z, into = new THREE.Vector3()) => into.set(x, y, z).applyMatrix4(matrix);
/** A way round a place that something large fits through: how far out and how high above the ground. */
export function roundabout({ solid, ground }, x, z, room, low, high) {
  let best = null;
  for (const r of [11, 15, 19, 24])
    for (let y = low; y <= high; y += 3) {
      let shut = 0;
      for (let i = 0; i < 20; i++) {
        const [px, pz] = [x + Math.sin(i * 0.314) * r, z + Math.cos(i * 0.314) * r];
        if (solid.blocked(px, pz, ground(px, pz) + y, room)) shut++;
      }
      const score = shut * 12 + (y - low) + Math.abs(r - 15) * 0.3;
      if (!best || score < best.score) best = { score, r, y };
    }
  return best;
}
