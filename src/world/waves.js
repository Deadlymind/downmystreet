// The long waves of the open sea. The shaders and the game count them in the same way, so that boats lie on the water.
const WAVES = [
  [0.34, 0.105, 0.05, 0.62],
  [0.22, -0.07, 0.165, 0.83],
  [0.11, 0.31, 0.23, -1.25],
  [0.05, -0.55, 0.47, 1.9],
];
/** Height of the sea at a place, the same in the shader and here. */
export const waveAt = (x, z, t) => WAVES.reduce((sum, [a, kx, kz, w]) => sum + a * Math.sin(x * kx + z * kz + t * w), 0);
const f = (v) => v.toFixed(4);
export const waveGlsl = `
float swell(vec2 p){ return ${WAVES.map(([a, x, z, w]) => `${f(a)}*sin(p.x*${f(x)}+p.y*${f(z)}+uTime*${f(w)})`).join("+")}; }
vec2 slope(vec2 p){ return ${WAVES.map(([a, x, z, w]) => `${f(a)}*cos(p.x*${f(x)}+p.y*${f(z)}+uTime*${f(w)})*vec2(${f(x)},${f(z)})`).join("+")}; }`;
