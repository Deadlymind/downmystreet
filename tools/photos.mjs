// Turns photo materials from polyhaven.com (CC0) into the few small files the realistic look needs.
//   node tools/photos.mjs <folder with one folder per material>
// Every material becomes one square in five tall pictures: its colour, its slope sideways and upwards, how rough it is, and how
// high every point lies. Poly Haven gives no height with these three maps, so it is summed up from the slopes.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const [from] = process.argv.slice(2);
const N = 1024;
/** The small ones come first in the game, the middle ones are for phones. */
const SIZES = [1024, 512, 256];
const out = fileURLToPath(new URL("../photos/", import.meta.url));
/** Name in the game, name at Poly Haven, how many metres one picture shows. */
export const LIST = [
  ["brick", "red_bricks_04", 2.5], ["plaster", "plaster_grey_04", 1.5], ["stone", "medieval_blocks_03", 2.0], ["tiles", "roof_09", 4.0], ["wood", "old_planks_02", 2.0], ["asphalt", "asphalt_02", 3.0],
  ["cobble", "cobblestone_floor_08", 2.0], ["slabs", "concrete_pavement", 1.8], ["sand", "shell_floor_01", 3.0], ["rust", "rusty_metal_04", 2.0], ["moss", "mossy_rock", 3.0], ["crust", "coral_fort_wall_02", 1.0],
];
if (!from) throw new Error("Which folder?");
const raw = (path) => execFileSync("ffmpeg", ["-v", "error", "-i", path, "-vf", `scale=${N}:${N}:flags=area`, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { maxBuffer: N * N * 3 + 1 });

/** A fast Fourier transform in place, over a row or a column. */
function fft(re, im, at, step, back) {
  for (let i = 1, j = 0; i < N; i++) {
    let bit = N >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) for (const list of [re, im]) [list[at + i * step], list[at + j * step]] = [list[at + j * step], list[at + i * step]];
  }
  for (let size = 2; size <= N; size <<= 1) {
    const half = size >> 1;
    for (let k = 0; k < half; k++) {
      const a = ((back ? 2 : -2) * Math.PI * k) / size;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      for (let i = k; i < N; i += size) {
        const [p, q] = [at + i * step, at + (i + half) * step];
        const [x, y] = [re[q] * c - im[q] * s, re[q] * s + im[q] * c];
        re[q] = re[p] - x;
        im[q] = im[p] - y;
        re[p] += x;
        im[p] += y;
      }
    }
  }
}
const whole = (re, im, back) => {
  for (let j = 0; j < N; j++) fft(re, im, j * N, 1, back);
  for (let i = 0; i < N; i++) fft(re, im, i, N, back);
};

/** The height whose slopes are the ones in the picture, without its slow waves. */
function heights(normal) {
  const [ar, ai, br, bi] = Array.from({ length: 4 }, () => new Float64Array(N * N));
  for (let i = 0; i < N * N; i++) {
    const [x, y] = [normal[i * 3] / 127.5 - 1, normal[i * 3 + 1] / 127.5 - 1];
    const z = Math.max(0.2, Math.sqrt(Math.max(0, 1 - x * x - y * y)));
    ar[i] = -x / z;
    br[i] = y / z;
  }
  whole(ar, ai);
  whole(br, bi);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = j * N + i;
      const [u, v] = [i < N / 2 ? i : i - N, j < N / 2 ? j : j - N];
      const l = u * u + v * v;
      const w = l ? (1 - Math.exp(-l / 12)) / l : 0;
      const [r, m] = [(u * ai[k] + v * bi[k]) * w, -(u * ar[k] + v * br[k]) * w];
      ar[k] = r;
      ai[k] = m;
    }
  whole(ar, ai, true);
  const sorted = Float64Array.from(ar).sort();
  const [low, high] = [sorted[Math.floor(N * N * 0.01)], sorted[Math.floor(N * N * 0.99)]];
  return Uint8Array.from(ar, (v) => Math.max(0, Math.min(255, ((v - low) / (high - low)) * 255)));
}

const tall = N * LIST.length;
const colour = Buffer.alloc(N * tall * 3);
const planes = Object.fromEntries(["side", "up", "rough", "high", "hollow"].map((name) => [name, Buffer.alloc(N * tall)]));
const linear = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const facts = LIST.map(([name, file, metres], k) => {
  const [c, n, a] = ["Diffuse", "nor_gl", "arm"].map((map) => raw(`${from}/${file}/${map}.jpg`));
  const at = k * N * N;
  c.copy(colour, at * 3);
  Buffer.from(heights(n)).copy(planes.high, at);
  const mean = [0, 0, 0];
  for (let i = 0; i < N * N; i++) {
    planes.side[at + i] = n[i * 3];
    planes.up[at + i] = n[i * 3 + 1];
    planes.rough[at + i] = a[i * 3 + 1];
    // Only the rusty sheet is metal, and it has no hollows: there this place tells paint from rust.
    planes.hollow[at + i] = name === "rust" ? a[i * 3 + 2] : a[i * 3];
    for (let m = 0; m < 3; m++) mean[m] += linear(c[i * 3 + m]);
  }
  return { name, file, metres, mean: mean.map((v) => +(v / N / N).toFixed(4)) };
});
mkdirSync(out, { recursive: true });
const write = (name, data, format, quality, size) => {
  const path = `${out}${name}-${size}.webp`;
  const { status, stderr } = spawnSync("ffmpeg", ["-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", format, "-s", `${N}x${tall}`, "-i", "-", "-vf", `scale=${size}:${size * LIST.length}:flags=area`, "-c:v", "libwebp", "-quality", String(quality), "-compression_level", "5", path], { input: data });
  if (status) throw new Error(String(stderr));
  return `${name}-${size} ${(statSync(path).size / 1e6).toFixed(2)} MB`;
};
for (const size of SIZES) {
  console.log(write("colour", colour, "rgb24", 78, size));
  // Roughness, height and hollows are soft, so half the size is enough for them.
  for (const [name, quality, part] of [["side", 70, 1], ["up", 70, 1], ["rough", 60, 2], ["high", 74, 2], ["hollow", 60, 2]]) console.log(write(name, planes[name], "gray", quality, size / part));
}
writeFileSync(`${out}list.json`, JSON.stringify(facts, null, 1) + "\n");
console.log(facts.map((one) => `${one.name} ${one.mean.join(" ")}`).join("\n"));
