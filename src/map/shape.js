// Small geometry helpers for flat shapes: rings are [x0, z0, x1, z1, ...] in metres.

export const hash = (n) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};

/** A repeatable stream of random numbers. */
export function dice(seed) {
  let a = Math.floor(seed * 4294967296) >>> 0 || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function areaOf(ring) {
  let sum = 0;
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    sum += ring[i] * ring[j + 1] - ring[j] * ring[i + 1];
  }
  return sum / 2;
}

export function centreOf(ring) {
  let x = 0;
  let z = 0;
  let a = 0;
  const ox = ring[0];
  const oz = ring[1];
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    const x0 = ring[i] - ox;
    const z0 = ring[i + 1] - oz;
    const x1 = ring[j] - ox;
    const z1 = ring[j + 1] - oz;
    const c = x0 * z1 - x1 * z0;
    a += c;
    x += (x0 + x1) * c;
    z += (z0 + z1) * c;
  }
  if (Math.abs(a) < 1e-6) return [ox, oz];
  return [ox + x / (3 * a), oz + z / (3 * a)];
}

export function inside(ring, x, z) {
  let odd = false;
  for (let i = 0, n = ring.length, j = n - 2; i < n; j = i, i += 2) {
    const zi = ring[i + 1];
    const zj = ring[j + 1];
    if (zi > z !== zj > z && x < ((ring[j] - ring[i]) * (z - zi)) / (zj - zi) + ring[i]) odd = !odd;
  }
  return odd;
}

/** The nearest point on a line from a to b, and how far away it is. */
export function nearestOn(ax, az, bx, bz, x, z) {
  const dx = bx - ax;
  const dz = bz - az;
  const long = dx * dx + dz * dz;
  const t = long ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / long)) : 0;
  const px = ax + dx * t;
  const pz = az + dz * t;
  return { x: px, z: pz, t, far: Math.hypot(x - px, z - pz) };
}

export function distanceTo(ring, x, z) {
  let best = Infinity;
  for (let i = 0, n = ring.length; i < n; i += 2) {
    const j = (i + 2) % n;
    best = Math.min(best, nearestOn(ring[i], ring[i + 1], ring[j], ring[j + 1], x, z).far);
  }
  return best;
}

/** Drops points that sit on top of each other or on a straight line. */
export function tidy(ring, close = 0.12) {
  const out = [];
  const n = ring.length / 2;
  for (let i = 0; i < n; i++) {
    const x = ring[i * 2];
    const z = ring[i * 2 + 1];
    const k = out.length;
    if (k && Math.hypot(out[k - 2] - x, out[k - 1] - z) < close) continue;
    out.push(x, z);
  }
  while (out.length >= 4 && Math.hypot(out[0] - out[out.length - 2], out[1] - out[out.length - 1]) < close) out.length -= 2;
  const slim = [];
  const m = out.length / 2;
  for (let i = 0; i < m; i++) {
    const a = ((i + m - 1) % m) * 2;
    const b = i * 2;
    const c = ((i + 1) % m) * 2;
    const ux = out[b] - out[a];
    const uz = out[b + 1] - out[a + 1];
    const vx = out[c] - out[b];
    const vz = out[c + 1] - out[b + 1];
    const cross = Math.abs(ux * vz - uz * vx) / (Math.hypot(ux, uz) * Math.hypot(vx, vz) || 1);
    if (cross > 0.012 || ux * vx + uz * vz < 0) slim.push(out[b], out[b + 1]);
  }
  return slim.length >= 6 ? slim : out;
}

/** Cuts a ring to a box. Neighbouring tiles then meet without overlapping. */
export function cutRing(ring, x0, z0, x1, z1) {
  let points = ring;
  const sides = [
    (x) => x >= x0,
    (x) => x <= x1,
    (_, z) => z >= z0,
    (_, z) => z <= z1,
  ];
  const at = [
    [0, x0],
    [0, x1],
    [1, z0],
    [1, z1],
  ];
  for (let s = 0; s < 4; s++) {
    const next = [];
    const [axis, value] = at[s];
    for (let i = 0, n = points.length; i < n; i += 2) {
      const j = (i + 2) % n;
      const ax = points[i];
      const az = points[i + 1];
      const bx = points[j];
      const bz = points[j + 1];
      const a = sides[s](ax, az);
      const b = sides[s](bx, bz);
      if (a) next.push(ax, az);
      if (a !== b) {
        const t = axis === 0 ? (value - ax) / (bx - ax) : (value - az) / (bz - az);
        next.push(axis === 0 ? value : ax + (bx - ax) * t, axis === 1 ? value : az + (bz - az) * t);
      }
    }
    points = next;
    if (points.length < 6) return [];
  }
  return points;
}

/** Cuts an open line to a box, into one or more lines. */
export function cutLine(line, x0, z0, x1, z1) {
  const out = [];
  let run = null;
  for (let i = 0; i + 3 < line.length; i += 2) {
    const ax = line[i];
    const az = line[i + 1];
    const dx = line[i + 2] - ax;
    const dz = line[i + 3] - az;
    let from = 0;
    let to = 1;
    let gone = false;
    for (const [p, q] of [
      [-dx, ax - x0],
      [dx, x1 - ax],
      [-dz, az - z0],
      [dz, z1 - az],
    ]) {
      if (p === 0) {
        if (q < 0) gone = true;
      } else {
        const r = q / p;
        if (p < 0) from = Math.max(from, r);
        else to = Math.min(to, r);
      }
    }
    if (gone || from >= to) {
      run = null;
      continue;
    }
    if (!run || from > 0) {
      run = [ax + dx * from, az + dz * from];
      out.push(run);
    }
    run.push(ax + dx * to, az + dz * to);
    if (to < 1) run = null;
  }
  return out;
}

/** The smallest box around a ring: centre, long direction, half length, half width. */
export function boxOf(ring) {
  let best = null;
  const n = ring.length;
  for (let i = 0; i < n; i += 2) {
    const j = (i + 2) % n;
    const long = Math.hypot(ring[j] - ring[i], ring[j + 1] - ring[i + 1]);
    if (long < 0.8) continue;
    const ux = (ring[j] - ring[i]) / long;
    const uz = (ring[j + 1] - ring[i + 1]) / long;
    let a0 = Infinity;
    let a1 = -Infinity;
    let b0 = Infinity;
    let b1 = -Infinity;
    for (let k = 0; k < n; k += 2) {
      const a = ring[k] * ux + ring[k + 1] * uz;
      const b = -ring[k] * uz + ring[k + 1] * ux;
      a0 = Math.min(a0, a);
      a1 = Math.max(a1, a);
      b0 = Math.min(b0, b);
      b1 = Math.max(b1, b);
    }
    const area = (a1 - a0) * (b1 - b0);
    if (!best || area < best.area) best = { area, ux, uz, a0, a1, b0, b1 };
  }
  if (!best) return null;
  let { ux, uz, a0, a1, b0, b1, area } = best;
  const ca = (a0 + a1) / 2;
  const cb = (b0 + b1) / 2;
  const x = ca * ux - cb * uz;
  const z = ca * uz + cb * ux;
  let hl = (a1 - a0) / 2;
  let hw = (b1 - b0) / 2;
  if (hw > hl) {
    [hl, hw] = [hw, hl];
    [ux, uz] = [-uz, ux];
  }
  return { x, z, ux, uz, hl, hw, area };
}

/** Finds things near a point quickly. */
export class Grid {
  constructor(size = 24) {
    this.size = size;
    this.cells = new Map();
  }
  key(i, j) {
    return (i + 4096) * 8192 + (j + 4096);
  }
  add(item, x0, z0, x1, z1) {
    const s = this.size;
    for (let i = Math.floor(x0 / s); i <= Math.floor(x1 / s); i++)
      for (let j = Math.floor(z0 / s); j <= Math.floor(z1 / s); j++) {
        const key = this.key(i, j);
        const cell = this.cells.get(key);
        if (cell) cell.push(item);
        else this.cells.set(key, [item]);
      }
  }
  near(x, z, r = 0) {
    const s = this.size;
    const found = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) for (const item of this.cells.get(this.key(i, j)) ?? []) found.add(item);
    return found;
  }
}

export function boundsOf(ring) {
  let x0 = Infinity;
  let z0 = Infinity;
  let x1 = -Infinity;
  let z1 = -Infinity;
  for (let i = 0; i < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]);
    x1 = Math.max(x1, ring[i]);
    z0 = Math.min(z0, ring[i + 1]);
    z1 = Math.max(z1, ring[i + 1]);
  }
  return [x0, z0, x1, z1];
}
