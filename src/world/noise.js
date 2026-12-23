// Smooth noise that gives the same result in the worker and in the game.
const mix = (i, j) => {
  let h = Math.imul(i, 374761393) + Math.imul(j, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
export function noise2(x, z) {
  const i = Math.floor(x);
  const j = Math.floor(z);
  const fx = x - i;
  const fz = z - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fz * fz * (3 - 2 * fz);
  const a = mix(i, j);
  const b = mix(i + 1, j);
  const c = mix(i, j + 1);
  const d = mix(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm2 = (x, z) => noise2(x, z) * 0.55 + noise2(x * 2.13 + 7.1, z * 2.13 - 3.7) * 0.3 + noise2(x * 4.7 - 1.3, z * 4.7 + 9.2) * 0.15;

/** The sand between and over the streets, without the drifts against walls. */
export const sandAt = (x, z) => fbm2(x * 0.045, z * 0.045) * 1.5 - 0.78 + noise2(x * 0.31, z * 0.31) * 0.12;
