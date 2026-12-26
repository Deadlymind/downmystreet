// Turns a town into triangles. Runs in the worker.
import earcut from "../../vendor/earcut.js";
import { boundsOf, dice, distanceTo, hash, inside } from "../map/shape.js";
import { REACH } from "../map/town.js";
import { fbm2, noise2, sandAt } from "./noise.js";

export const CHUNK = 96;
const NEVER = 9999;
export const KIND = { wall: 0, flat: 1, tiles: 2 };

/** A growing list of corners and triangles. */
class Mesh {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.info = [];
    this.more = [];
    this.index = [];
    this.count = 0;
  }
  corner(x, y, z, nx, ny, nz, u, v, info, more) {
    this.position.push(x, y, z);
    this.normal.push(Math.round(nx * 127), Math.round(ny * 127), Math.round(nz * 127), 0);
    this.uv.push(u, v);
    this.info.push(info[0], info[1], info[2], info[3]);
    this.more.push(more[0], more[1], more[2], more[3]);
    return this.count++;
  }
  triangle(a, b, c) {
    this.index.push(a, b, c);
  }
  pack() {
    return {
      position: new Float32Array(this.position),
      normal: new Int8Array(this.normal),
      uv: new Float32Array(this.uv),
      info: new Float32Array(this.info),
      more: new Float32Array(this.more),
      index: new Uint32Array(this.index),
    };
  }
}

const onEdge = (house, ax, az, bx, bz) => {
  const [x0, z0, x1, z1] = house.edge;
  const e = 0.02;
  return (Math.abs(ax - x0) < e && Math.abs(bx - x0) < e) || (Math.abs(ax - x1) < e && Math.abs(bx - x1) < e) || (Math.abs(az - z0) < e && Math.abs(bz - z0) < e) || (Math.abs(az - z1) < e && Math.abs(bz - z1) < e);
};

function slab(mesh, house, y, kind, more) {
  const flat = [...house.ring];
  const holes = [];
  for (const hole of house.holes) {
    holes.push(flat.length / 2);
    flat.push(...hole);
  }
  const triangles = earcut(flat, holes.length ? holes : null, 2);
  const first = mesh.count;
  const info = [Math.floor(house.seed * 1024) + 0.5, kind, Math.sqrt(house.area), house.floor];
  for (let i = 0; i < flat.length; i += 2) mesh.corner(flat[i], y, flat[i + 1], 0, 1, 0, flat[i], flat[i + 1], info, more);
  for (let i = 0; i < triangles.length; i += 3) mesh.triangle(first + triangles[i], first + triangles[i + 2], first + triangles[i + 1]);
}

/** Whether the box around a house leaves corners that are not house at all, so that a roof over the box would hang in the air there. */
function angled({ box, ring }) {
  const { x, z, ux, uz, hw, hl } = box;
  for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]]) if (distanceTo(ring, x + ux * a * hl - uz * b * hw, z + uz * a * hl + ux * b * hw) > 1.2) return true;
  return false;
}

/** The part of an outline on the good side of a line: p * a + q * b + r >= 0. */
function clip(ring, [p, q, r]) {
  const out = [];
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    const from = p * ring[i] + q * ring[i + 1] + r;
    const to = p * ring[j] + q * ring[j + 1] + r;
    if (from >= 0) out.push(ring[i], ring[i + 1]);
    if (from >= 0 !== to >= 0) {
      const t = from / (from - to);
      out.push(ring[i] + (ring[j] - ring[i]) * t, ring[i + 1] + (ring[j + 1] - ring[i + 1]) * t);
    }
  }
  return out;
}

/** A pitched roof cut to the outline of the house, and the walls that reach up to it. */
function fitted(mesh, house, plain) {
  const { box, ring, slope, eaves, seed, decay, floor } = house;
  const { x, z, ux, uz, hw, hl } = box;
  const over = 0.34;
  const hip = house.roof === "hip";
  const ridge = hl - hw;
  // From here on a runs along the ridge and b across it.
  const flat = [];
  for (let i = 0; i < ring.length; i += 2) flat.push((ring[i] - x) * ux + (ring[i + 1] - z) * uz, (ring[i + 1] - z) * ux - (ring[i] - x) * uz);
  const n = flat.length;
  const outward = (i) => {
    const j = (i + 2) % n;
    const long = Math.hypot(flat[j] - flat[i], flat[j + 1] - flat[i + 1]) || 1;
    return [(flat[j + 1] - flat[i + 1]) / long, -(flat[j] - flat[i]) / long];
  };
  const wide = [];
  for (let i = 0; i < n; i += 2) {
    const [ax, ay] = outward((i + n - 2) % n);
    const [bx, by] = outward(i);
    const k = over / Math.max(0.45, 1 + ax * bx + ay * by);
    wide.push(flat[i] + (ax + bx) * k, flat[i + 1] + (ay + by) * k);
  }
  const lean = Math.hypot(1, slope);
  const info = [Math.floor(seed * 1024) + hash(seed * 77.7) * 0.999, KIND.tiles, hl * 2, (hw + over) * lean];
  const faces = hip
    ? [
        [0, 1, [0, 1, 0], [-1, 1, ridge], [1, 1, ridge]],
        [0, -1, [0, -1, 0], [-1, -1, ridge], [1, -1, ridge]],
        [1, 0, [1, -1, -ridge], [1, 1, -ridge]],
        [-1, 0, [-1, -1, -ridge], [-1, 1, -ridge]],
      ]
    : [[0, 1, [0, 1, 0]], [0, -1, [0, -1, 0]]];
  for (const [oa, ob, ...lines] of faces) {
    let part = wide;
    for (const line of lines) if (part.length > 4) part = clip(part, line);
    if (part.length < 6) continue;
    const first = mesh.count;
    for (let i = 0; i < part.length; i += 2) {
      const [a, b] = [part[i], part[i + 1]];
      const inward = oa ? hl - a * oa : hw - b * ob;
      mesh.corner(x + ux * a - uz * b, eaves + inward * slope, z + uz * a + ux * b, ((ux * oa - uz * ob) * slope) / lean, 1 / lean, ((uz * oa + ux * ob) * slope) / lean, oa ? b + hw : a + hl, (inward + over) * lean, info, plain);
    }
    const triangles = earcut(part, null, 2);
    for (let i = 0; i < triangles.length; i += 3) mesh.triangle(first + triangles[i], first + triangles[i + 2], first + triangles[i + 1]);
  }
  const bends = hip ? [[0, 1, 0], [-1, 1, ridge], [1, 1, ridge], [-1, -1, ridge], [1, -1, ridge]] : [[0, 1, 0]];
  const rise = (a, b) => Math.max(0, Math.min(hw - Math.abs(b), hip ? hl - Math.abs(a) : 99) * slope);
  const top = eaves + hw * slope;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const [a0, b0, a1, b1] = [flat[i], flat[i + 1], flat[j], flat[j + 1]];
    const long = Math.hypot(a1 - a0, b1 - b0);
    if (long < 0.05) continue;
    const at = [0, 1];
    for (const [p, q, r] of bends) {
      const from = p * a0 + q * b0 + r;
      const to = p * a1 + q * b1 + r;
      if (from > 0 !== to > 0) at.push(from / (from - to));
    }
    at.sort((one, two) => one - two);
    if (at.every((t) => rise(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t) < 0.06)) continue;
    const [nx, nz] = [(ring[j + 1] - ring[i + 1]) / long, -(ring[j] - ring[i]) / long];
    // A real gable gets its small window, a wall that only reaches up to the roof has none.
    const gable = !hip && long > 4.5 && Math.abs(b0 + b1) < 1.2;
    const w = [Math.floor(seed * 1024) + 0.5, KIND.wall, gable ? long : 1, floor];
    const more = [NEVER, decay, top, 16 + (house.home ? 2 : 0)];
    at.forEach((t, k) => {
      const [px, pz] = [ring[i] + (ring[j] - ring[i]) * t, ring[i + 1] + (ring[j + 1] - ring[i + 1]) * t];
      const high = eaves + rise(a0 + (a1 - a0) * t, b0 + (b1 - b0) * t);
      const e = mesh.corner(px, eaves, pz, nx, 0, nz, long * t, eaves, w, more);
      mesh.corner(px, high, pz, nx, 0, nz, long * t, high, w, more);
      if (!k) return;
      mesh.triangle(e - 2, e + 1, e);
      mesh.triangle(e - 2, e - 1, e + 1);
    });
  }
}

function raise(mesh, house, gate) {
  const { seed, floor, decay } = house;
  const foot = house.base > 0.5 ? house.base : -1.6;
  const top = house.eaves + ((house.roof === "flat" && house.area > 60) || (house.holy && house.roof !== "spire" && !house.halls?.[0].whole) ? 0.55 : 0);
  const cut = house.ruin || NEVER;
  // What a wall needs to know: where it breaks off, how worn it is, how high it is, and whether it has shop windows.
  const shop = house.shop && !house.holy ? 1 : 0;
  const more = [cut, decay, house.eaves, shop + (house.home ? 2 : 0) + (house.holy ? 32 : 0) + (house.part === "tower" ? 64 : house.part === "minaret" ? 128 : 0)];
  let along = 0;
  for (const ring of [house.ring, ...house.holes]) {
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      const ax = ring[i];
      const az = ring[i + 1];
      const bx = ring[j];
      const bz = ring[j + 1];
      const wide = Math.hypot(bx - ax, bz - az);
      if (wide < 0.05 || onEdge(house, ax, az, bx, bz)) continue;
      const nx = (bz - az) / wide;
      const nz = -(bx - ax) / wide;
      const info = [hash(seed * 31.7 + along * 0.017) * 0.999, KIND.wall, wide, floor];
      // The seed of the house itself travels in the whole part, so all its walls share one colour.
      info[0] += Math.floor(seed * 1024);
      // The wall where the chain comes down always has a front door.
      const front = house.home && !house.holy && gate && Math.abs((gate.wx - ax) * nx + (gate.wz - az) * nz) < 0.05 && Math.hypot(gate.wx - (ax + bx) / 2, gate.wz - (az + bz) / 2) < wide / 2;
      const tell = front ? [more[0], more[1], more[2], more[3] + 4] : more;
      const a = mesh.corner(ax, foot, az, nx, 0, nz, 0, foot, info, tell);
      mesh.corner(bx, foot, bz, nx, 0, nz, wide, foot, info, tell);
      mesh.corner(bx, top, bz, nx, 0, nz, wide, top, info, tell);
      mesh.corner(ax, top, az, nx, 0, nz, 0, top, info, tell);
      mesh.triangle(a, a + 2, a + 1);
      mesh.triangle(a, a + 3, a + 2);
      along += wide;
    }
  }
  const plain = [NEVER, decay, house.eaves, house.home ? 2 : 0];
  if (house.halls || house.domes || house.cap) return crown(mesh, house);
  if (house.roof === "flat") {
    if (house.ruin) {
      const whole = Math.max(1, Math.floor((house.ruin - 0.4) / floor)) * floor;
      slab(mesh, house, whole, KIND.flat, [whole, decay, house.eaves, 0]);
      // Scraps of the next floors still hang on.
      for (let y = whole + floor, k = 0; y < house.height - 0.5 && k < 3; y += floor, k++) slab(mesh, house, y, KIND.flat, [y, 0.62 + k * 0.13, house.eaves, 4]);
      // The roof it had before.
      slab(mesh, house, house.eaves, KIND.flat, [house.ruin, decay, house.eaves, 64]);
    } else slab(mesh, house, house.eaves, KIND.flat, plain);
    if (house.base > 0.5) slab(mesh, house, house.base, KIND.flat, plain);
    return;
  }

  // A pitched roof over the box of the house.
  const { box, slope, eaves } = house;
  const over = 0.42;
  const { x, z, ux, uz } = box;
  const vx = -uz;
  const vz = ux;
  const hl = box.hl + (house.roof === "hip" ? over : over * 0.7);
  const hw = box.hw + over;
  const low = eaves - over * slope;
  const high = eaves + box.hw * slope;
  const long = Math.hypot(hw, high - low);
  const ny = hw / long;
  const side = (high - low) / long;
  const ridge = house.roof === "hip" ? Math.max(0, hl - hw) : hl;
  const info = [Math.floor(seed * 1024) + hash(seed * 77.7) * 0.999, KIND.tiles, hl * 2, long];
  const at = (a, b) => [x + ux * a + vx * b, z + uz * a + vz * b];
  slab(mesh, house, eaves - 0.12, KIND.flat, [eaves, 0.1, eaves, 8]);
  if (angled(house)) return fitted(mesh, house, plain);
  for (const s of [1, -1]) {
    const n = [vx * s * side, ny, vz * s * side];
    const [ax, az] = at(-hl, hw * s);
    const [bx, bz] = at(hl, hw * s);
    const [cx, cz] = at(ridge, 0);
    const [dx, dz] = at(-ridge, 0);
    const a = mesh.corner(ax, low, az, ...n, 0, 0, info, plain);
    mesh.corner(bx, low, bz, ...n, hl * 2, 0, info, plain);
    mesh.corner(cx, high, cz, ...n, hl + ridge, long, info, plain);
    mesh.corner(dx, high, dz, ...n, hl - ridge, long, info, plain);
    if (s > 0) {
      mesh.triangle(a, a + 1, a + 2);
      mesh.triangle(a, a + 2, a + 3);
    } else {
      mesh.triangle(a, a + 2, a + 1);
      mesh.triangle(a, a + 3, a + 2);
    }
    if (house.roof === "hip") {
      const m = [ux * s * side, ny, uz * s * side];
      const [ex, ez] = at(hl * s, -hw);
      const [fx, fz] = at(hl * s, hw);
      const [gx, gz] = at(ridge * s, 0);
      const e = mesh.corner(ex, low, ez, ...m, 0, 0, info, plain);
      mesh.corner(fx, low, fz, ...m, hw * 2, 0, info, plain);
      mesh.corner(gx, high, gz, ...m, hw, long, info, plain);
      mesh.triangle(e, e + 1, e + 2);
    } else {
      // The wall under the gable.
      const w = [Math.floor(seed * 1024) + 0.5, KIND.wall, box.hw * 2, floor];
      const [ex, ez] = at(box.hl * s, -box.hw);
      const [fx, fz] = at(box.hl * s, box.hw);
      const [gx, gz] = at(box.hl * s, 0);
      const wallMore = [NEVER, decay, high, 16 + (house.home ? 2 : 0)];
      // The metres along a wall count in the same direction everywhere: to the right for somebody who stands inside.
      const from = s > 0 ? 0 : box.hw * 2;
      const e = mesh.corner(ex, eaves, ez, ux * s, 0, uz * s, from, eaves, w, wallMore);
      mesh.corner(fx, eaves, fz, ux * s, 0, uz * s, box.hw * 2 - from, eaves, w, wallMore);
      mesh.corner(gx, high, gz, ux * s, 0, uz * s, box.hw, high, w, wallMore);
      mesh.triangle(e, e + 1, e + 2);
    }
  }
}

/** A round shape turned around an upright line: a dome, a drum or an onion. */
function lathe(mesh, x, z, y, outline, sides, info, more, turn = 0) {
  let along = 0;
  const first = mesh.count;
  const widest = Math.max(...outline.map(([r]) => r));
  outline.forEach(([r, h], i) => {
    const [r0, h0] = outline[Math.max(0, i - 1)];
    const [r1, h1] = outline[Math.min(outline.length - 1, i + 1)];
    if (i) along += Math.hypot(r - r0, h - h0);
    const l = Math.hypot(r1 - r0, h1 - h0) || 1;
    for (let k = 0; k <= sides; k++) {
      const a = turn + (k / sides) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      mesh.corner(x + c * r, y + h, z + s * r, (c * (h1 - h0)) / l, (r0 - r1) / l, (s * (h1 - h0)) / l, a * widest, along, info, more);
      if (i && k) {
        const at = first + i * (sides + 1) + k;
        mesh.triangle(at, at - 1, at - sides - 1);
        mesh.triangle(at - 1, at - sides - 2, at - sides - 1);
      }
    }
  });
}

const ONION = [[1.04, 0], [1.1, 0.12], [0.96, 0.3], [0.94, 0.5], [1.14, 0.85], [1.2, 1.2], [1.06, 1.62], [0.76, 2.0], [0.42, 2.34], [0.24, 2.62], [0.15, 3.0], [0.03, 3.7]];

/** Roofs over halls, tips on towers, domes. */
function crown(mesh, house) {
  const { seed, decay, eaves, floor } = house;
  const part = Math.floor(seed * 1024);
  const roof = [NEVER, decay, eaves, 32];
  const tiles = (long, wide, i = 0) => [part + hash(seed * 77.7 + i) * 0.999, KIND.tiles, wide, long];
  const quad = (points, n, uvs, info, more) => {
    const a = mesh.count;
    points.forEach(([x, y, z], i) => mesh.corner(x, y, z, ...n, ...uvs[i], info, more));
    for (let i = 2; i < points.length; i++) mesh.triangle(a, a + i - 1, a + i);
  };
  if (!house.cap) slab(mesh, house, eaves - (house.halls?.[0].whole ? 0.1 : 0), KIND.flat, [NEVER, 0.1, eaves, 0]);
  (house.halls ?? []).forEach((hall, i) => {
    const { x, z, ux, uz, hl, hw, low, top, lift, whole } = hall;
    const at = (a, b, y) => [x + ux * a - uz * b, y, z + uz * a + ux * b];
    const over = whole ? 0.42 : 0.28;
    const slope = (top - low) / hw;
    const foot = low - over * slope;
    const long = Math.hypot(hw + over, top - foot);
    const up = (hw + over) / long;
    const out = (top - foot) / long;
    const end = hl + over * 0.6;
    const info = tiles(long, hl * 2, i);
    for (const s of [1, -1]) {
      quad([at(-end, (hw + over) * s, foot), at(end, (hw + over) * s, foot), at(end, 0, top), at(-end, 0, top)], [-uz * s * out, up, ux * s * out], [[0, 0], [end * 2, 0], [end * 2, long], [0, long]], info, roof);
      // The gables, with a round window.
      const wall = [part + 0.5, KIND.wall, hw * 2, floor];
      const more = [NEVER, decay, top, 48];
      quad([at(hl * s, -hw * s, low), at(hl * s, hw * s, low), at(hl * s, 0, top)], [ux * s, 0, uz * s], [[0, low], [hw * 2, low], [hw, top]], wall, more);
      if (lift > 0) {
        // The high walls of the nave, above the roofs of the aisles.
        const side = [part + hash(seed * 11 + s) * 0.999, KIND.wall, hl * 2, floor];
        quad([at(hl * s, hw * s, eaves), at(-hl * s, hw * s, eaves), at(-hl * s, hw * s, low), at(hl * s, hw * s, low)], [-uz * s, 0, ux * s], [[0, 0], [hl * 2, 0], [hl * 2, lift], [0, lift]], side, [NEVER, decay, lift, 32]);
        quad([at(hl * s, -hw * s, eaves), at(hl * s, hw * s, eaves), at(hl * s, hw * s, low), at(hl * s, -hw * s, low)], [ux * s, 0, uz * s], [[0, 0], [hw * 2, 0], [hw * 2, lift], [0, lift]], side, [NEVER, decay, lift, 32]);
      }
    }
  });
  (house.domes ?? []).forEach(({ x, z, r, y }, i) => {
    const drum = r * 0.2;
    lathe(mesh, x, z, y - 0.1, [[r * 0.99, 0], [r * 0.99, drum]], 28, [part + 0.5, KIND.wall, r * 6.28, floor], [NEVER, decay, 2, 32]);
    const outline = [];
    for (let k = 0; k <= 9; k++) outline.push([Math.max(0.02, Math.cos((k / 9) * 1.5708) * r * 1.03), drum - 0.12 + Math.sin((k / 9) * 1.5708) * r * 0.9]);
    lathe(mesh, x, z, y, outline, 28, tiles(r * 1.5, r * 6.28, i), roof);
  });
  if (house.cap === "onion") {
    const { hl, ux, uz } = house.box;
    lathe(mesh, house.x, house.z, eaves, ONION.map(([a, b]) => [a * hl * 1.12, b * hl]), 8, tiles(hl * 5, hl * 7), roof, Math.atan2(uz, ux) + Math.PI / 8);
  } else if (house.cap) {
    const { ring, x, z, top } = house;
    const foot = eaves - 0.25;
    for (let i = 0; i < ring.length; i += 2) {
      const j = (i + 2) % ring.length;
      const [ax, az, bx, bz] = [ring[i], ring[i + 1], ring[j], ring[j + 1]].map((v, k) => (k % 2 ? z + (v - z) * 1.09 : x + (v - x) * 1.09));
      const wide = Math.hypot(bx - ax, bz - az);
      if (wide < 0.05) continue;
      const nx = (bz - az) / wide;
      const nz = -(bx - ax) / wide;
      const run = Math.abs((ax - x) * nx + (az - z) * nz);
      const long = Math.hypot(run, top - foot);
      quad([[ax, foot, az], [bx, foot, bz], [x, top, z]], [(nx * (top - foot)) / long, run / long, (nz * (top - foot)) / long], [[0, 0], [wide, 0], [wide / 2, long]], tiles(long + 9, wide, i), roof);
    }
  }
}

/** A flat band along a line, with the corners filled. */
function band(mesh, line, width, y, info) {
  const half = width / 2;
  const n = line.length / 2;
  let along = 0;
  let before = -1;
  for (let i = 0; i < n; i++) {
    const x = line[i * 2];
    const z = line[i * 2 + 1];
    const a = Math.max(0, i - 1) * 2;
    const b = Math.min(n - 1, i + 1) * 2;
    const inX = x - line[a];
    const inZ = z - line[a + 1];
    const outX = line[b] - x;
    const outZ = line[b + 1] - z;
    const li = Math.hypot(inX, inZ);
    const lo = Math.hypot(outX, outZ);
    if (i > 0) along += li;
    let nx = 0;
    let nz = 0;
    if (li > 0) {
      nx += -inZ / li;
      nz += inX / li;
    }
    if (lo > 0) {
      nx += -outZ / lo;
      nz += outX / lo;
    }
    const long = Math.hypot(nx, nz) || 1;
    nx /= long;
    nz /= long;
    const cos = li > 0 && lo > 0 ? Math.max(0.45, nx * (-inZ / li) + nz * (inX / li)) : 1;
    const reach = half / cos;
    const l = mesh.corner(x + nx * reach, y, z + nz * reach, 0, 1, 0, along, half, info, [0, 0, 0, 0]);
    mesh.corner(x - nx * reach, y, z - nz * reach, 0, 1, 0, along, -half, info, [0, 0, 0, 0]);
    if (before >= 0) {
      mesh.triangle(before, l, before + 1);
      mesh.triangle(l, l + 1, before + 1);
    }
    before = l;
  }
}

export function groundMaker(town) {
  const { front } = town.gate;
  return (x, z) => {
    let y = sandAt(x, z);
    let near = 9;
    for (const house of town.grid.near(x, z, 4)) {
      if (house.base > 2) continue;
      const [x0, z0, x1, z1] = house.bounds;
      if (x < x0 - 4 || x > x1 + 4 || z < z0 - 4 || z > z1 + 4) continue;
      near = Math.min(near, inside(house.ring, x, z) ? 0 : distanceTo(house.ring, x, z));
    }
    // Sand gathers against the walls.
    if (near < 4) y += (1 - near / 4) ** 2 * (0.35 + noise2(x * 0.12 + 40, z * 0.12) * 0.9);
    // But it has never closed your front door.
    if (front) {
      const far = Math.hypot(x - front.x, z - front.z);
      if (far < 3.4) y = Math.min(y, 0.1 + Math.max(0, (far - 1.1) / 2.3) ** 1.5 * 1.9);
    }
    return y;
  };
}

export function buildWorld(town) {
  for (const sign of town.signs) if (sign.kind || /restaurant|shop|cafe|bar|store|hairdresser|bank|clothes|fast_food/.test(sign.sort)) town.buildings[sign.house].shop = true;
  const chunks = new Map();
  const chunkAt = (x, z) => {
    const i = Math.floor(x / CHUNK);
    const j = Math.floor(z / CHUNK);
    const key = `${i},${j}`;
    let chunk = chunks.get(key);
    if (!chunk) {
      chunk = { i, j, houses: new Mesh(), ground: null };
      chunks.set(key, chunk);
    }
    return chunk;
  };
  for (const house of town.buildings) raise(chunkAt(house.x, house.z).houses, house, town.gate.roof ? null : town.gate);

  // Streets: all pavements first, the roadways above them, so crossings stay clean.
  const streets = new Mesh();
  const rank = { service: 1, minor: 2, tertiary: 3, secondary: 4, primary: 5, trunk: 6, motorway: 7, busway: 3 };
  town.roads.forEach((road, i) => {
    const seed = hash(i * 1.37);
    if (road.kind === "path" || road.kind === "track") band(streets, road.line, road.width, 0.035 + (i % 5) * 0.002, [seed, 1, road.width, 0]);
    else if (road.kind === "rail" || road.kind === "transit") band(streets, road.line, 3.4, 0.1 + (i % 5) * 0.003, [seed, 2, 3.4, 0]);
    else {
      if (road.kind !== "service" && road.kind !== "motorway") band(streets, road.line, road.width + 4.2, 0.05 + (i % 7) * 0.0015, [seed, 1, road.width + 4.2, 1]);
      band(streets, road.line, road.width, 0.075 + (rank[road.kind] ?? 1) * 0.004 + (i % 4) * 0.0009, [seed, 0, road.width, rank[road.kind] ?? 1]);
    }
  });

  // A few flagstones from your front door to the street.
  const { gate } = town;
  const door = gate.front ?? { x: gate.wx, z: gate.wz };
  let walk = 0;
  if (!gate.roof) {
    const [x, z] = [(d) => door.x + gate.nx * d, (d) => door.z + gate.nz * d];
    for (walk = 1; walk < 13 && !town.pavedAt(x(walk), z(walk), -0.4) && !town.houseAt(x(walk + 0.5), z(walk + 0.5)); ) walk += 0.5;
    if (walk > 1.4) band(streets, [door.x, door.z, x(walk), z(walk)], 1.24, 0.033, [0.37, 1, 1.24, 0]);
  }

  // The sand.
  const groundAt = groundMaker(town);
  const lawnAt = (x, z) => (town.greenAt(x, z) ? 1 : Math.max(0, Math.min(1, (0.36 - town.densityAt(x, z)) / 0.14)) * 0.92);
  const cells = 24;
  const step = CHUNK / cells;
  const reach = Math.ceil((REACH + 60) / CHUNK);
  const grounds = [];
  for (let j = -reach; j < reach; j++)
    for (let i = -reach; i < reach; i++) {
      const x0 = i * CHUNK;
      const z0 = j * CHUNK;
      if (Math.hypot(x0 + CHUNK / 2, z0 + CHUNK / 2) > REACH + 130) continue;
      const heights = new Float32Array((cells + 1) ** 2);
      // What was there before the sand: 1 a garden and 0 a pavement, then 1 for water.
      const land = new Uint8Array((cells + 1) ** 2 * 2);
      for (let b = 0; b <= cells; b++)
        for (let a = 0; a <= cells; a++) {
          const [x, z, k] = [x0 + a * step, z0 + b * step, b * (cells + 1) + a];
          heights[k] = groundAt(x, z);
          land[k * 2] = lawnAt(x, z) * 255;
          land[k * 2 + 1] = town.waterAt(x, z) ? 255 : 0;
        }
      grounds.push({ i, j, heights, land });
    }
  const heightOf = new Map(grounds.map((one) => [`${one.i},${one.j}`, one.heights]));
  const lie = (x, z) => {
    const i = Math.floor(x / CHUNK);
    const j = Math.floor(z / CHUNK);
    const heights = heightOf.get(`${i},${j}`);
    if (!heights) return sandAt(x, z);
    const a = Math.min(cells - 1e-3, (x - i * CHUNK) / step);
    const b = Math.min(cells - 1e-3, (z - j * CHUNK) / step);
    const p = Math.floor(a);
    const q = Math.floor(b);
    const f = a - p;
    const g = b - q;
    const w = cells + 1;
    const h0 = heights[q * w + p] * (1 - f) + heights[q * w + p + 1] * f;
    const h1 = heights[(q + 1) * w + p] * (1 - f) + heights[(q + 1) * w + p + 1] * f;
    return h0 * (1 - g) + h1 * g;
  };

  // Loose things. Each is [x, y, z, turn, width, height, depth, seed].
  const roll = dice(hash(town.lat * 11.3 + town.lon));
  const loose = { lamps: [], cars: [], buses: [], bins: [], posts: [], bikes: [], stops: [], chimneys: [], vents: [], tanks: [], rubble: [], vanes: [], moons: [], kelp: [], coral: [], trees: [], bushes: [], tufts: [] };
  const add = (list, x, y, z, turn, w = 1, h = 1, d = 1, seed = roll()) => list.push(x, y, z, turn, w, h, d, seed);
  const { things } = town;
  for (const name of ["lamps", "cars", "buses", "bins", "posts", "bikes", "stops"]) for (const one of things[name]) add(loose[name], one.x, Math.max(-0.1, lie(one.x, one.z)) - (name === "cars" || name === "buses" ? 0.12 : 0), one.z, one.yaw, 1, 1, 1, one.seed);

  for (const house of town.buildings) {
    const { box } = house;
    if (!box) continue;
    const s = dice(house.seed);
    if (house.holy) {
      const moon = house.holy === "muslim";
      const size = moon ? 1 : 1 + s() * 0.35;
      if (house.cap) add(moon ? loose.moons : loose.vanes, house.x, house.top - 0.25, house.z, s() * 6.3, size, size, size, s());
      if (house.domes) for (const dome of house.domes) add(loose.moons, dome.x, dome.y + dome.r * 1.07, dome.z, 0, 0.5 + dome.r * 0.09, 0.5 + dome.r * 0.09, 0.5 + dome.r * 0.09, s());
      continue;
    }
    if (house.roof !== "flat") {
      const count = house.area > 95 && s() > 0.4 ? 2 : s() > 0.16 ? 1 : 0;
      for (let k = 0; k < count; k++) {
        const a = (k ? -1 : 1) * box.hl * (house.roof === "hip" ? 0.2 : 0.35 + s() * 0.5);
        const b = (s() - 0.5) * box.hw * 0.7;
        const y = house.eaves + (box.hw - Math.abs(b)) * house.slope;
        const [x, z] = [box.x + box.ux * a - box.uz * b, box.z + box.uz * a + box.ux * b];
        if (!inside(house.ring, x, z)) continue;
        add(loose.chimneys, x, y - 0.7, z, Math.atan2(box.ux, box.uz), 0.55 + s() * 0.35, 1.7 + s() * 0.8, 0.5 + s() * 0.2, s());
      }
      continue;
    }
    if (house.ruin) {
      const count = Math.min(16, 4 + house.area / 90);
      for (let k = 0; k < count; k++) {
        const i = Math.floor(s() * (house.ring.length / 2)) * 2;
        const j = (i + 2) % house.ring.length;
        const t = s();
        const wide = Math.hypot(house.ring[j] - house.ring[i], house.ring[j + 1] - house.ring[i + 1]) || 1;
        const out = 0.4 + s() * s() * 4;
        const x = house.ring[i] + (house.ring[j] - house.ring[i]) * t + ((house.ring[j + 1] - house.ring[i + 1]) / wide) * out;
        const z = house.ring[i + 1] + (house.ring[j + 1] - house.ring[i + 1]) * t - ((house.ring[j] - house.ring[i]) / wide) * out;
        const size = 0.35 + s() * s() * 1.7;
        add(loose.rubble, x, lie(x, z) + size * 0.1, z, s() * 6.3, size * (0.7 + s()), size * (0.4 + s() * 0.5), size, s());
      }
      continue;
    }
    if (house.area < 70 || house.base > 2) continue;
    const spots = Math.min(14, 1 + Math.floor(house.area / 130));
    for (let k = 0; k < spots; k++) {
      const a = (s() * 2 - 1) * box.hl * 0.86;
      const b = (s() * 2 - 1) * box.hw * 0.86;
      const x = box.x + box.ux * a - box.uz * b;
      const z = box.z + box.uz * a + box.ux * b;
      if (!inside(house.ring, x, z) || distanceTo(house.ring, x, z) < 1.1 || house.holes.some((hole) => inside(hole, x, z))) continue;
      const kind = s();
      const turn = Math.atan2(box.ux, box.uz);
      if (kind < 0.13 && house.height > 12) add(loose.tanks, x, house.eaves, z, turn, 1, 1, 1, s());
      else if (kind < 0.34 && house.area > 180) add(loose.vents, x, house.eaves, z, turn, 2.6 + s() * 1.6, 2.4, 3 + s() * 2, s());
      else add(loose.vents, x, house.eaves, z, turn, 0.7 + s() * 1.1, 0.5 + s() * 0.9, 0.7 + s() * 1.3, s());
    }
  }

  // Weed: thick in the parks, thin between the houses, a little on the roofs.
  const lane = (x, z) => town.roadNear(x, z, 6.5, () => true);
  const quiet = [town.gate, ...town.finds];
  const inTheWay = (x, z) => quiet.some((one) => Math.hypot(one.x - x, one.z - z) < 6.5);
  for (let gx = -REACH; gx < REACH; gx += 7)
    for (let gz = -REACH; gz < REACH; gz += 7) {
      const x = gx + roll() * 7;
      const z = gz + roll() * 7;
      if (Math.hypot(x, z) > REACH) continue;
      const patch = fbm2(x * 0.03 + 11, z * 0.03 - 5);
      const green = town.greenAt(x, z);
      const amount = green ? (green.kind === "wood" ? 5 : 3.2) * (patch * 1.6) : patch > 0.56 ? (patch - 0.56) * 13 : 0;
      const house = town.houseAt(x, z);
      if (house) {
        if (house.roof === "flat" && !house.ruin && house.base < 2 && patch > 0.5) for (let k = 0; k < 2; k++) {
          const px = x + (roll() - 0.5) * 3;
          const pz = z + (roll() - 0.5) * 3;
          if (inside(house.ring, px, pz) && distanceTo(house.ring, px, pz) > 0.7) add(roll() < 0.7 ? loose.kelp : loose.coral, px, house.eaves, pz, roll() * 6.3, 0.7 + roll() * 0.5, 1.2 + roll() * 2.6, 1);
        }
        continue;
      }
      const near = lane(x, z);
      const onRoad = near && near.far < near.road.width / 2;
      for (let k = 0; k < Math.round(amount * (onRoad ? 0.22 : 1)); k++) {
        const px = x + (roll() - 0.5) * 6;
        const pz = z + (roll() - 0.5) * 6;
        if (town.houseAt(px, pz) || inTheWay(px, pz)) continue;
        const tall = green?.kind === "wood" ? 7 + roll() * 9 : green ? 2 + roll() * roll() * 10 : 0.8 + roll() * roll() * 5;
        add(loose.kelp, px, lie(px, pz) - 0.1, pz, roll() * 6.3, 0.7 + roll() * 0.8, tall, 1);
      }
      if (roll() < 0.1 + patch * 0.12) add(loose.coral, x + 1, lie(x + 1, z) - 0.05, z, roll() * 6.3, 0.5 + roll() * 1.2, 0.4 + roll() * 0.9, 0.5 + roll() * 1.2);
    }

  // The trees of that evening: in the parks, in the gardens and along the streets.
  const seed = dice(hash(town.lat * 7.7 + town.lon * 3.1));
  const clearOfWalls = (x, z, r) => {
    for (const house of town.grid.near(x, z, r)) if (inside(house.ring, x, z) || distanceTo(house.ring, x, z) < r) return false;
    return true;
  };
  const plant = (x, z, size) => {
    if (Math.hypot(x, z) > REACH * 0.9 || Math.hypot(x - town.gate.x, z - town.gate.z) < 7 || town.waterAt(x, z) || !clearOfWalls(x, z, 1.5 + size * 0.9)) return;
    add(loose.trees, x, lie(x, z), z, seed() * 6.3, size * (0.85 + seed() * 0.3), size, size * (0.85 + seed() * 0.3), seed());
  };
  for (let gx = -REACH; gx < REACH; gx += 9)
    for (let gz = -REACH; gz < REACH; gz += 9) {
      const [x, z, r, size] = [gx + seed() * 8, gz + seed() * 8, seed(), 0.75 + seed() * 0.7];
      const green = town.greenAt(x, z);
      if (r > (green ? (green.kind === "wood" ? 0.85 : 0.2) : town.densityAt(x, z) < 0.26 ? 0.16 : 0.012)) continue;
      if (!town.pavedAt(x, z, 0.6)) plant(x, z, size);
    }
  for (const road of town.roads) {
    if (!["minor", "tertiary", "secondary", "primary"].includes(road.kind)) continue;
    // Whole streets are avenues, others have none.
    if (seed() > 0.5) continue;
    let next = 5 + seed() * 14;
    let run = 0;
    for (let i = 0; i + 3 < road.line.length; i += 2) {
      const [ax, az, bx, bz] = road.line.slice(i, i + 4);
      const long = Math.hypot(bx - ax, bz - az);
      if (!long) continue;
      const [ux, uz] = [(bx - ax) / long, (bz - az) / long];
      for (; next < run + long; next += 11 + seed() * 6)
        for (const side of [1, -1]) {
          if (seed() < 0.25) continue;
          const off = (road.width / 2 + 1.75) * side;
          const [x, z] = [ax + ux * (next - run) - uz * off, az + uz * (next - run) + ux * off];
          const other = town.roadNear(x, z, 5, (one) => one !== road && one.kind !== "path");
          if (!other || other.far > other.road.width / 2 + 1) plant(x, z, 0.62 + seed() * 0.45);
        }
      run += long;
    }
  }

  // Bushes at the corners of the houses, and grass around your own.
  for (const house of town.buildings) {
    if (!house.home || house.holy || house.base > 0.5 || Math.hypot(house.x - gate.x, house.z - gate.z) > 170) continue;
    const { ring } = house;
    for (let i = 0; i < ring.length; i += 2) {
      if (seed() > 0.42) continue;
      const j = (i + 2) % ring.length;
      const long = Math.hypot(ring[j] - ring[i], ring[j + 1] - ring[i + 1]);
      if (long < 3) continue;
      const [ux, uz] = [(ring[j] - ring[i]) / long, (ring[j + 1] - ring[i + 1]) / long];
      const t = 0.7 + seed() * 0.8;
      const [x, z] = [ring[i] + ux * t + uz * 0.62, ring[i + 1] + uz * t - ux * 0.62];
      if (Math.hypot(x - door.x, z - door.z) < 1.5 || lawnAt(x, z) < 0.35 || !clearOfWalls(x, z, 0.4)) continue;
      if (town.pavedAt(x, z, 0.4)) continue;
      const size = 0.7 + seed() * 0.7;
      add(loose.bushes, x, lie(x, z), z, seed() * 6.3, size, size * (0.8 + seed() * 0.5), size, seed());
    }
  }
  if (!gate.roof)
    for (let dx = -33; dx < 33; dx += 0.62)
      for (let dz = -33; dz < 33; dz += 0.62) {
        const [x, z] = [gate.wx + gate.nx * 9 + dx + seed() * 0.6, gate.wz + gate.nz * 9 + dz + seed() * 0.6];
        if (Math.hypot(dx, dz) > 33 || lawnAt(x, z) < 0.5) continue;
        const along = (x - door.x) * gate.nx + (z - door.z) * gate.nz;
        if (along > -0.3 && along < walk + 0.3 && Math.abs((x - door.x) * gate.nz - (z - door.z) * gate.nx) < 0.78) continue;
        if (town.pavedAt(x, z, 0.2) || town.houseAt(x, z) || town.waterAt(x, z)) continue;
        const size = 0.7 + seed() * 0.8;
        add(loose.tufts, x, lie(x, z), z, seed() * 6.3, size, size * (0.7 + seed() * 0.7), size, seed());
      }

  const out = { chunks: [], grounds, cells, step, streets: streets.pack(), loose: {} };
  for (const chunk of chunks.values()) out.chunks.push({ i: chunk.i, j: chunk.j, houses: chunk.houses.pack() });
  for (const [name, list] of Object.entries(loose)) out.loose[name] = new Float32Array(list);
  return out;
}

export { boundsOf };
