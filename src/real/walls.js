// Reads walls and roofs back out of the triangles of a town, so windows, cornices and gutters can be hung on them.
import * as THREE from "../../vendor/three.module.min.js";

const fract = (v) => v - Math.floor(v);
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (a, b, v) => {
  const k = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
/** A number between 0 and 1 that belongs to some other numbers. */
export const chance = (...list) => {
  let h = 2166136261;
  for (const v of list) h = Math.imul(h ^ Math.round(v * 7919), 16777619) ^ (h >>> 13);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};

/** The same for one window of the evening. The shader of the far walls counts in the same way, so a light that is on near by is also on far away. */
export const lot = (part, col, storey, k) => {
  const first = Math.floor(Math.fround(part * 997));
  let h = (Math.imul(first, 374761393) + Math.imul(col, 668265263) + Math.imul(storey, 2246822519) + Math.imul(k, 3266489917)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 8) / 16777216;
};
export const lotGlsl = /* glsl */ `
float lot(float part,float col,float storey,uint k){ uint h=uint(part*997.)*374761393u+uint(col)*668265263u+uint(storey)*2246822519u+k*3266489917u; h=(h^(h>>13u))*1274126177u; return float((h^(h>>16u))>>8u)/16777216.; }`;

/** All walls and roof faces of one block of houses. `lay` tells the shader of every wall how many windows stand beside each other and which one is a door. */
export function readHouses({ position, normal, uv, info, more }) {
  const n = info.length / 4;
  const lay = new Float32Array(n * 4).fill(-1);
  const walls = [];
  const roofs = [];
  const same = (a, b) => {
    for (let k = 0; k < 4; k++) if (info[a * 4 + k] !== info[b * 4 + k] || more[a * 4 + k] !== more[b * 4 + k]) return false;
    return normal[a * 4] === normal[b * 4] && normal[a * 4 + 1] === normal[b * 4 + 1] && normal[a * 4 + 2] === normal[b * 4 + 2];
  };
  for (let i = 0; i < n; ) {
    const kind = info[i * 4 + 1];
    const [seed, L, fh] = [info[i * 4], info[i * 4 + 2], info[i * 4 + 3]];
    const [cut, decay, high, code] = [more[i * 4], more[i * 4 + 1], more[i * 4 + 2], more[i * 4 + 3]];
    const s = Math.floor(seed) / 1024;
    const part = fract(seed);
    if (kind === 2) {
      let end = i + 1;
      while (end < n && same(i, end)) end++;
      const points = [];
      for (let k = i; k < end; k++) points.push([position[k * 3], position[k * 3 + 1], position[k * 3 + 2], uv[k * 2], uv[k * 2 + 1]]);
      const [nx, ny, nz] = [normal[i * 4] / 127, normal[i * 4 + 1] / 127, normal[i * 4 + 2] / 127];
      // The two halves of a roof can have the same numbers when it is flat; four corners are one face.
      if (points.length >= 3 && points.length < 24 && ny > 0.3) roofs.push({ points, nx, ny, nz, s, decay, long: fh, wide: L, holy: code > 31 });
      i = end;
      continue;
    }
    if (kind !== 0) {
      i++;
      continue;
    }
    const flags = code % 128;
    const [holy, gable] = [flags % 64 > 31, flags % 32 > 15];
    const four = i + 3 < n && uv[i * 2] === 0 && uv[i * 2 + 6] === 0 && uv[i * 2 + 2] === uv[i * 2 + 4] && uv[i * 2 + 1] === uv[i * 2 + 3] && uv[i * 2 + 5] === uv[i * 2 + 7] && !gable;
    if (four) {
      const [x, z] = [position[i * 3], position[i * 3 + 2]];
      const [bx, bz] = [position[i * 3 + 3], position[i * 3 + 5]];
      const wide = Math.hypot(bx - x, bz - z) || 1;
      const [tx, tz] = [(bx - x) / wide, (bz - z) / wide];
      const [front, shop, home] = [flags % 8 > 3.5, flags % 2 > 0.5, flags % 4 > 1.5];
      let count = 0;
      let door = -1;
      const tall = holy ? 0 : smooth(26, 40, high);
      if (!holy) {
        count = Math.floor((L - 0.5) / mix(mix(2.25, 3.5, fract(s * 7.31)), 1.7, tall));
        if (front && count < 2) count = Math.max(count, Math.floor((L - 0.5) / 2));
        count = Math.max(0, count);
        if (front) door = Math.floor(count / 2);
        else if (count && chance(part, 31) < 0.85) door = Math.floor(chance(part, 77) * count);
      }
      for (let k = i; k < i + 4; k++) lay.set([count, door, 0, 0], k * 4);
      walls.push({ x, z, tx, tz, nx: tz, nz: -tx, L: wide, fh, high, cut, decay, s, part, count, door, tall, front, shop, home, holy, foot: position[i * 3 + 1], top: position[i * 3 + 7], up: position[i * 3 + 1] - uv[i * 2 + 1] });
      i += 4;
      continue;
    }
    let end = i + 1;
    while (end < n && same(i, end)) end++;
    if (gable && !holy && L > 4.5) {
      // Where the foot of the gable begins.
      let at = i;
      for (let k = i; k < end; k++) if (uv[k * 2] < uv[at * 2] || (uv[k * 2] === uv[at * 2] && uv[k * 2 + 1] < uv[at * 2 + 1])) at = k;
      const [tx, tz] = [-normal[i * 4 + 2] / 127, normal[i * 4] / 127];
      const long = Math.hypot(tx, tz) || 1;
      walls.push({ x: position[at * 3], z: position[at * 3 + 2], tx: tx / long, tz: tz / long, nx: tz / long, nz: -tx / long, L, fh, high, cut, decay, s, part, count: 0, door: -1, tall: 0, gable: true, foot: uv[at * 2 + 1], top: high, up: 0 });
    }
    i = end;
  }
  return { lay: new THREE.BufferAttribute(lay, 4), walls, roofs };
}

/** The size of one opening, and what it is. The same sums stand in houses.js. */
export function openingOf({ L, fh, s, count, tall, door, shop }, col, storey) {
  const cw = L / count;
  const is = !storey && col === door;
  if (is) return { w: Math.min(1.02, cw * 0.8), h: Math.min(2.12, fh * 0.8), sill: 0, door: true, shop: false };
  if (!storey && shop) return { w: cw * 0.8, h: Math.min(2.05, fh * 0.7), sill: 0.42, door: false, shop: true };
  if (tall > 0.5) return { w: cw * 0.84, h: fh * 0.7, sill: 0.55, door: false, shop: false };
  return { w: Math.min(cw * 0.62, mix(0.95, 1.55, fract(s * 3.7))), h: Math.min(fh * 0.56, mix(1.35, 1.75, fract(s * 11.3))), sill: 0.86, door: false, shop: false };
}

/** Does this window have shutters? */
export const shuttered = (wall, col, storey) => {
  const { part, s, tall } = wall;
  const nailed = chance(part, col + 1, storey + 1);
  const { door, shop } = openingOf(wall, col, storey);
  return tall <= 0.5 && !door && !shop && !(nailed > 0.84 && nailed < 0.95) && fract(s * 53) < 0.55;
};
/** Does a ledge run along this wall above the ground floor? */
export const bandOf = ({ high, fh, s, shop, cut }) => high > fh * 1.7 && fract(s * 41) < 0.6 && !shop && cut > fh + 1;

/** Every opening of a wall within reach of a place. `whole` is for the evening the sea came, when no wall had fallen yet. */
export function openingsNear(wall, x, z, reach, out, whole = false) {
  const { L, fh, high, s, part, count, tall, tx, tz, nx, nz, up, cut } = wall;
  // Nearest point of the wall first: most of them are too far away.
  const along = Math.max(0, Math.min(L, (x - wall.x) * tx + (z - wall.z) * tz));
  if ((wall.x + tx * along - x) ** 2 + (wall.z + tz * along - z) ** 2 > (reach + 1) ** 2) return;
  const add = (at, y, w, h, sill, more) => {
    const [px, pz] = [wall.x + tx * at, wall.z + tz * at];
    if (Math.hypot(px - x, pz - z) >= reach) return;
    out.push({ x: px, y: y + sill + up, z: pz, tx, tz, nx, nz, w, h, sill, wall, along: at, ...more });
  };
  if (wall.gable) return void (L > 4.5 && add(L / 2, high - L * 0.31 - 0.42, 0.72, 0.84, 0, { col: 0, storey: 0, cw: 3, door: false, small: true, high: 2.6 }));
  if (count < 1) return;
  const cw = L / count;
  for (let storey = 0; (storey + 1) * fh < high + 0.35; storey++) {
    if (!whole && storey * fh > cut + 1) break;
    for (let col = 0; col < count; col++) {
      const { w, h, sill, door, shop } = openingOf(wall, col, storey);
      add((col + 0.5) * cw, storey * fh, w, h, sill, { col, storey, cw, door, shop, high: fh });
    }
  }
}
