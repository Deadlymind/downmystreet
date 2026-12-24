// The inside of your house. The front wall is the real one: its door, its windows and the height of its floors.
// Everything behind it is invented: a hall with stairs, a kitchen, the room where a birthday was, a bathroom,
// and a child's room with a little air left under the ceiling. It needs no page, so the worker can work it out.

/** How thick the front wall, the walls inside and the floors are. */
export const FRONT = 0.3;
const WALL = 0.12;
const SLAB = 0.26;
/** One cell in the net of daylight, in metres. */
const CELL = 0.25;
/** What a surface is made of. */
export const LOOK = { paper: 0, boards: 1, plaster: 2, tiles: 3, checks: 4, paint: 5, stars: 6, rug: 7 };

const fract = (v) => v - Math.floor(v);
const mix = (a, b, k) => a + (b - a) * k;
const smooth = (from, to, v) => {
  const k = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
const colour = (hex) =>
  [1, 3, 5].map((i) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });

/** The wall with your front door, counted out with the same numbers as in the shader that paints it. */
export function frontOf({ ring, eaves, floor, seed }, gate) {
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length;
    const [ax, az, bx, bz] = [ring[i], ring[i + 1], ring[j], ring[j + 1]];
    const long = Math.hypot(bx - ax, bz - az);
    if (long < 0.05) continue;
    const [tx, tz] = [(bx - ax) / long, (bz - az) / long];
    if (Math.abs((gate.wx - ax) * tz - (gate.wz - az) * tx) >= 0.05 || Math.hypot(gate.wx - (ax + bx) / 2, gate.wz - (az + bz) / 2) >= long / 2) continue;
    const s = Math.floor(seed * 1024) / 1024;
    const tall = smooth(26, 40, eaves);
    const gap = mix(mix(2.25, 3.5, fract(s * 7.31)), 1.7, tall);
    let count = Math.floor((long - 0.5) / gap);
    if (count < 2) count = Math.max(count, Math.floor((long - 0.5) / 2));
    if (count < 1 || floor >= eaves + 0.35) return null;
    const wide = long / count;
    const at = Math.floor(count / 2);
    const along = (at + 0.5) * wide;
    return { x: ax + tx * along, z: az + tz * along, tx, tz, count, wide, at, s, tall };
  }
  return null;
}

/** Collects the walls, floors and ceilings that are drawn, and the boxes nobody can swim through. */
class Shell {
  constructor(side) {
    this.side = side;
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.face4 = [];
    this.tone = [];
    this.ink = [];
    this.index = [];
    this.solids = [];
  }
  /**
   * A flat piece across an axis, with holes in it. Walls across x are measured along z and y, walls across z along x and y,
   * floors along x and z.
   */
  face(axis, facing, at, [u0, u1, v0, v1], look, holes = []) {
    if (!look || u1 - u0 < 0.004 || v1 - v0 < 0.004) return;
    const cuts = (from, to, list) => [...new Set([from, to, ...list.filter((v) => v > from && v < to)])].sort((a, b) => a - b);
    const us = cuts(u0, u1, holes.flatMap((hole) => [hole[0], hole[1]]));
    const vs = cuts(v0, v1, holes.flatMap((hole) => [hole[2], hole[3]]));
    const n = axis === "x" ? [facing * this.side, 0, 0] : axis === "y" ? [0, facing, 0] : [0, 0, facing];
    // The corners are counted so that a face can only be seen from its front.
    const onward = axis === "x" ? facing * this.side < 0 : axis === "y" ? facing !== this.side : facing === this.side;
    const corner = (u, v) => {
      const [x, y, z] = axis === "x" ? [at, v, u] : axis === "y" ? [u, at, v] : [u, v, at];
      this.position.push(x * this.side, y, z);
      this.normal.push(...n);
      this.uv.push(u - u0, v - v0);
      this.face4.push(look.kind, look.pattern ?? 0, u1 - u0, v1 - v0);
      this.tone.push(...look.tone);
      this.ink.push(...(look.ink ?? look.tone));
      return this.position.length / 3 - 1;
    };
    for (let i = 0; i + 1 < us.length; i++)
      for (let j = 0; j + 1 < vs.length; j++) {
        const [u, v] = [(us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2];
        if (holes.some(([a, b, c, d]) => u > a && u < b && v > c && v < d)) continue;
        const a = corner(us[i], vs[j]);
        corner(us[i + 1], vs[j]);
        corner(us[i + 1], vs[j + 1]);
        corner(us[i], vs[j + 1]);
        this.index.push(...(onward ? [a, a + 1, a + 2, a, a + 2, a + 3] : [a, a + 2, a + 1, a, a + 3, a + 2]));
      }
  }
  solid(x0, y0, z0, x1, y1, z1, kind = "wall") {
    this.solids.push({ box: [x0, y0, z0, x1, y1, z1], kind });
  }
  /** A wall or a floor between two planes: what it looks like on both sides, and what the edges of its holes look like. */
  slab(axis, from, to, [u0, u1, v0, v1], { low, high, edge, holes = [] }) {
    this.face(axis, -1, from, [u0, u1, v0, v1], low, holes);
    this.face(axis, 1, to, [u0, u1, v0, v1], high, holes);
    for (const [a, b, c, d] of edge ? holes : []) {
      if (axis === "x") {
        this.face("z", 1, a, [from, to, c, d], edge);
        this.face("z", -1, b, [from, to, c, d], edge);
        this.face("y", 1, c, [from, to, a, b], edge);
        this.face("y", -1, d, [from, to, a, b], edge);
      } else if (axis === "z") {
        this.face("x", 1, a, [from, to, c, d], edge);
        this.face("x", -1, b, [from, to, c, d], edge);
        this.face("y", 1, c, [a, b, from, to], edge);
        this.face("y", -1, d, [a, b, from, to], edge);
      } else {
        this.face("x", 1, a, [c, d, from, to], edge);
        this.face("x", -1, b, [c, d, from, to], edge);
        this.face("z", 1, c, [a, b, from, to], edge);
        this.face("z", -1, d, [a, b, from, to], edge);
      }
    }
    // Strips along u, each cut where a hole is.
    const us = [...new Set([u0, u1, ...holes.flatMap((hole) => [hole[0], hole[1]]).filter((v) => v > u0 && v < u1)])].sort((a, b) => a - b);
    for (let i = 0; i + 1 < us.length; i++) {
      const u = (us[i] + us[i + 1]) / 2;
      const gaps = holes.filter(([a, b]) => u > a && u < b).sort((a, b) => a[2] - b[2]);
      let v = v0;
      for (const [, , c, d] of [...gaps, [0, 0, v1, v1]]) {
        if (c - v > 0.004) this.solid(...(axis === "x" ? [from, v, us[i], to, c, us[i + 1]] : axis === "y" ? [us[i], from, v, us[i + 1], to, c] : [us[i], v, from, us[i + 1], c, to]));
        v = Math.max(v, d);
      }
    }
  }
}

export function planRooms(town) {
  const { home, gate } = town;
  const { front } = gate;
  if (!front) return null;
  const { wide, count, at, s, tall } = front;
  const fh = home.floor;
  // The windows as they are on the outside.
  const plain = tall > 0.5 ? { w: wide * 0.84, h: fh * 0.7, sill: 0.55 } : { w: Math.min(wide * 0.62, mix(0.95, 1.55, fract(s * 3.7))), h: Math.min(fh * 0.56, mix(1.35, 1.75, fract(s * 11.3))), sill: 0.86 };
  const street = home.shop ? { w: wide * 0.8, h: Math.min(2.05, fh * 0.7), sill: 0.42 } : plain;
  const door = { w: Math.min(1.02, wide * 0.8), h: Math.min(2.12, fh * 0.8) };
  const storeys = Math.floor((home.eaves + 0.349) / fh);
  // The living room is on the side where there is a window. From here on it is always on the right, x grows towards it.
  const side = at + 1 < count ? 1 : -1;
  const columns = Array.from({ length: count }, (_, k) => side * (k - at) * wide);
  const half = Math.max(street.w, plain.w) / 2;
  const h = count > 1 ? Math.max(0.84, Math.min(1.08, wide - half - 0.17)) : 1.08;
  /** Where the outer wall of a room can stand without cutting through a window. */
  const outer = (sign, want) => {
    const list = columns.map((x) => x * sign).filter((x) => x > 0.1);
    const room = Math.min(0.22, wide / 2 - half - 0.02);
    let best = [Infinity, want];
    for (let x = 3.9; x <= 6.3; x += 0.05) {
      if (list.some((c) => Math.abs(c - x) < half + room)) continue;
      const price = Math.abs(x - want) + (x < want - 0.4 ? 0.5 : 0);
      if (price < best[0]) best = [price, x];
    }
    return best[1];
  };
  const R = outer(1, 4.8);
  const L = outer(-1, 4.35);
  const k = h + WALL;
  const U = storeys > 1 ? fh : Math.max(fh, 2.45 + SLAB);
  const H = U - SLAB;
  const attic = storeys < 2;
  const H2 = Math.max(2.72, attic ? 0 : plain.sill + plain.h + 0.1);
  const top = U + H2;
  /** How deep the rooms are. */
  const deep = { hall: 7, living: 6.4, kitchen: 4.9, bath: 3.3, child: 4.6 };
  /** Up to here the water stands in the child's room: as high as its door. */
  const level = U + 1.8;

  const shell = new Shell(side);
  const wood = { kind: LOOK.paint, tone: colour("#d8ccb0") };
  const looks = {
    hall: { kind: LOOK.paper, pattern: 1, tone: colour("#a3392b"), ink: colour("#d8a24a") },
    living: { kind: LOOK.paper, pattern: 2, tone: colour("#1f5a58"), ink: colour("#d3a84e") },
    kitchen: { kind: LOOK.paper, pattern: 4, tone: colour("#e3bf62"), ink: colour("#f6ead0") },
    child: { kind: LOOK.paper, pattern: 3, tone: colour("#2c4a94"), ink: colour("#f4dc9a") },
    tiles: { kind: LOOK.tiles, pattern: 1, tone: colour("#e6e2d2"), ink: colour("#25569c") },
    splash: { kind: LOOK.tiles, pattern: 2, tone: colour("#e9e3cd"), ink: colour("#2f7f6d") },
    boards: { kind: LOOK.boards, tone: colour("#8a5a32") },
    upper: { kind: LOOK.boards, tone: colour("#9a6b41") },
    checks: { kind: LOOK.checks, pattern: 1, tone: colour("#b34a30"), ink: colour("#ead9b4") },
    bath: { kind: LOOK.checks, pattern: 2, tone: colour("#1d2a30"), ink: colour("#e4e1d5") },
    ceiling: { kind: LOOK.plaster, tone: colour("#cfc7b2") },
    sky: { kind: LOOK.stars, tone: colour("#31508f") },
  };

  const windowsOf = (list, { w, h: high, sill }, y) => list.map((x) => ({ x, y: y + sill + high / 2, w, h: high, floor: y }));
  const near = (x, from, to) => x > from && x < to;
  const low = windowsOf(columns.filter((x) => Math.abs(x) > 0.1 && near(x, -L, R)), street, 0);
  const high = attic ? [] : windowsOf(columns.filter((x) => near(x, -L, R)), plain, U);
  const hole = ({ x, y, w, h: tallness }) => [x - w / 2, x + w / 2, y - tallness / 2, y + tallness / 2];
  const between = (list, from, to) => list.filter(({ x }) => near(x, from, to)).map(hole);

  // Ground floor.
  const toLiving = [1.15, 3.05, 0, Math.min(2.2, H - 0.25)];
  const toKitchen = [0.72, 1.6, 0, 2.02];
  const entry = [-door.w / 2, door.w / 2, 0, door.h];
  shell.slab("z", 0, FRONT, [-L, -k, 0, H], { high: looks.kitchen, edge: wood, holes: between(low, -L, -k) });
  shell.slab("z", 0, FRONT, [-h, h, 0, H], { high: looks.hall, edge: wood, holes: [entry] });
  shell.slab("z", 0, FRONT, [k, R, 0, H], { high: looks.living, edge: wood, holes: between(low, k, R) });
  shell.slab("x", h, k, [FRONT, deep.living, 0, H], { low: null, high: looks.living, edge: wood, holes: [toLiving] });
  shell.face("x", -1, h, [FRONT, deep.hall, 0, H], looks.hall, [toLiving]);
  shell.solid(h, 0, deep.living, k, H, deep.hall);
  shell.slab("x", -k, -h, [FRONT, deep.kitchen, 0, H], { low: looks.kitchen, high: null, edge: wood, holes: [toKitchen] });
  shell.face("x", 1, -h, [FRONT, deep.hall, 0, H], looks.hall, [toKitchen]);
  shell.solid(-k, 0, deep.kitchen, -h, H, deep.hall);
  shell.slab("x", -L - WALL, -L, [0, deep.kitchen, 0, H], { high: looks.splash });
  shell.slab("x", R, R + WALL, [0, deep.living, 0, H], { low: looks.living });
  shell.slab("z", deep.kitchen, deep.kitchen + WALL, [-L, -k, 0, H], { low: looks.kitchen });
  shell.slab("z", deep.living, deep.living + WALL, [k, R, 0, H], { low: looks.living });
  shell.slab("z", deep.hall, deep.hall + WALL, [-k, k, 0, H], { low: looks.hall });
  shell.face("y", 1, 0, [-L, -k, 0, deep.kitchen], looks.checks);
  shell.face("y", 1, 0, [-h, h, 0, deep.hall], looks.boards);
  shell.face("y", 1, 0, [k, R, 0, deep.living], looks.boards);
  shell.solid(-L - 0.2, -0.6, -0.2, R + 0.2, 0, deep.hall + 0.2, "floor");

  // The stairs, along the wall of the kitchen.
  const steps = Math.round(U / 0.19);
  const stairs = { x0: -h, x1: -h + h * 0.92, z0: 2.05, run: 3.75 / steps, rise: U / steps, steps };
  const well = [stairs.x0, stairs.x1, stairs.z0 + 0.1, stairs.z0 + 3.75];

  // The floor between.
  shell.face("y", -1, H, [-L, -k, 0, deep.kitchen], looks.ceiling);
  shell.face("y", -1, H, [k, R, 0, deep.living], looks.ceiling);
  shell.face("y", -1, H, [-h, h, 0, deep.hall], looks.ceiling, [well]);
  shell.face("y", 1, U, [-L, -k, 0, deep.bath], looks.bath);
  shell.face("y", 1, U, [-h, h, 0, deep.hall], looks.upper, [well]);
  shell.face("y", 1, U, [k, R, 0, deep.child], looks.upper);
  shell.slab("y", H, U, [-L, R, 0, deep.hall], { edge: wood, holes: [well] });

  // Upstairs.
  const toChild = [0.85, 1.65, U, level];
  const toBath = [0.72, 1.52, U, U + 2];
  shell.slab("z", 0, FRONT, [-L, -k, U, top], { high: looks.tiles, edge: wood, holes: between(high, -L, -k) });
  shell.slab("z", 0, FRONT, [-h, h, U, top], { high: looks.hall, edge: wood, holes: between(high, -h, h) });
  shell.slab("z", 0, FRONT, [k, R, U, top], { high: looks.child, edge: wood, holes: between(high, k, R) });
  shell.slab("x", h, k, [FRONT, deep.child, U, top], { high: looks.child, edge: wood, holes: [toChild] });
  shell.face("x", -1, h, [FRONT, deep.hall, U, top], looks.hall, [toChild]);
  shell.solid(h, U, deep.child, k, top, deep.hall);
  shell.slab("x", -k, -h, [FRONT, deep.bath, U, top], { low: looks.tiles, edge: wood, holes: [toBath] });
  shell.face("x", 1, -h, [FRONT, deep.hall, U, top], looks.hall, [toBath]);
  shell.solid(-k, U, deep.bath, -h, top, deep.hall);
  shell.slab("x", -L - WALL, -L, [0, deep.bath, U, top], { high: looks.tiles });
  shell.slab("x", R, R + WALL, [0, deep.child, U, top], { low: looks.child });
  shell.slab("z", deep.bath, deep.bath + WALL, [-L, -k, U, top], { low: looks.tiles });
  shell.slab("z", deep.child, deep.child + WALL, [k, R, U, top], { low: looks.child });
  shell.slab("z", deep.hall, deep.hall + WALL, [-k, k, U, top], { low: looks.hall });
  shell.face("y", -1, top, [-L, -k, 0, deep.bath], looks.ceiling);
  shell.face("y", -1, top, [-h, h, 0, deep.hall], looks.ceiling);
  shell.face("y", -1, top, [k, R, 0, deep.child], looks.sky);
  shell.solid(-L - 0.2, top, -0.2, R + 0.2, top + 0.4, deep.hall + 0.2, "roof");
  // The pieces of front wall between the rooms.
  for (const y of [[0, H], [U, top]]) for (const x of [[-k, -h], [h, k]]) shell.solid(x[0], y[0], 0, x[1], y[1], FRONT);
  // Nobody swims out of a window.
  for (const one of [...low, ...high]) shell.solid(one.x - one.w / 2, one.y - one.h / 2, 0.08, one.x + one.w / 2, one.y + one.h / 2, 0.2, "pane");
  for (let i = 0; i < steps; i++) shell.solid(stairs.x0, 0, stairs.z0 + i * stairs.run, stairs.x1, (i + 1) * stairs.rise, stairs.z0 + (i + 1) * stairs.run, "stair");

  // Furniture. Everything looks along +z by itself; `turn` turns it towards +x.
  const items = [];
  const [EAST, WEST, SOUTH] = [Math.PI / 2, -Math.PI / 2, Math.PI];
  const put = (kind, x, y, z, turn = 0, more = {}) => {
    items.push({ kind, x, y, z, turn, ...more });
    if (!more.size) return;
    const [w, high1, d] = more.size;
    const [c, q] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
    const [a, b] = [(w * c + d * q) / 2, (w * q + d * c) / 2];
    shell.solid(x - a, y, z - b, x + a, y + high1, z + b, more.thin ? "thin" : "thing");
  };
  const wideRoom = R - k;
  const tx = k + wideRoom * 0.56;
  const table = { x: tx, z: 4.1, w: 0.96, d: 1.95, h: 0.76 };
  put("party", table.x, 0, table.z, 0, { size: [table.w, table.h, table.d] });
  put("rug", table.x, 0, table.z, 0, { w: Math.min(2.3, wideRoom - 0.5), d: 3 });
  put("chair", table.x - 0.74, 0, table.z - 0.46, EAST + 0.12, { size: [0.42, 0.5, 0.42], thin: true });
  put("chair", table.x - 0.78, 0, table.z + 0.5, EAST - 0.2, { size: [0.42, 0.5, 0.42], thin: true });
  put("chair", table.x + 0.76, 0, table.z + 0.44, WEST - 0.1, { size: [0.42, 0.5, 0.42], thin: true });
  put("chair", table.x + 0.02, 0, table.z + 1.3, SOUTH + 0.08, { size: [0.42, 0.5, 0.42], thin: true, high: true });
  put("fallen", table.x + 0.25, 0, table.z - 1.45, 0.7);
  put("piano", k + 0.31, 0, 4.3, EAST);
  // Low in front, so that one can swim over its keys.
  shell.solid(k, 0, 3.57, k + 0.33, 1.24, 5.03, "thing");
  shell.solid(k + 0.33, 0, 3.57, k + 0.6, 0.73, 5.03, "thing");
  put("stool", k + 0.92, 0, 4.12, EAST);
  put("sofa", R - 0.46, 0, 1.78, WEST, { size: [1.94, 0.74, 0.86] });
  put("lamp", R - 0.3, 0, 0.58);
  put("books", k + 0.78, 0, deep.living - 0.17, SOUTH, { size: [1.3, 2.05, 0.33] });
  put("clock", R - 0.42, 0, deep.living - 0.2, SOUTH, { size: [0.5, 2.05, 0.36] });
  put("gifts", R - 0.52, 0, 5.2, WEST);
  put("pendant", table.x, H, table.z, 0, { drop: Math.min(0.95, H - 1.72) });
  put("portrait", R - 0.012, 1.62, 1.78, WEST);
  for (const [z, y, i] of [[3.72, 1.66, 1], [4.24, 1.78, 2], [4.78, 1.64, 3]]) put("frame", k + 0.012, y, z, EAST, { pick: i });
  for (const one of low.filter(({ x }) => x > 0)) put("curtain", one.x, one.y + one.h / 2 + 0.12, FRONT + 0.09, 0, { w: one.w + 0.5, h: one.y + one.h / 2 + 0.08, tone: "#b8432d" });

  const kx = -(L + k) / 2;
  put("counter", -L + 0.31, 0, 2.2, EAST, { size: [3.2, 0.9, 0.62] });
  put("cupboards", -L + 0.18, 1.46, 2.75, EAST, { size: [2.1, 0.72, 0.36] });
  put("wallclock", -L + 0.02, Math.min(1.98, H - 0.3), 1.22, EAST);
  put("fridge", -L + 0.36, 0, 4.42, EAST, { size: [0.64, 1.62, 0.66] });
  put("dresser", -k - 0.86, 0, deep.kitchen - 0.21, SOUTH, { size: [1.36, 1.9, 0.42] });
  put("round", -k - 0.82, 0, 2.95, 0, { size: [0.7, 0.74, 0.7] });
  put("chair", -k - 0.8, 0, 2.24, 0.1, { size: [0.42, 0.5, 0.42], thin: true });
  put("upchair", kx + 0.35, H, 1.65, 0.7);
  put("upchair", -k - 0.55, H, 3.85, 2.4);
  put("pendant", -k - 0.82, H, 2.95, 0, { drop: Math.min(0.8, H - 1.8), tone: "#c23a2a" });
  for (const one of low.filter(({ x }) => x < 0)) put("curtain", one.x, one.y + one.h / 2 + 0.08, FRONT + 0.08, 0, { w: one.w + 0.36, h: one.h * 0.62, tone: "#e8dcc0" });

  const right = (stairs.x1 + h) / 2;
  put("coats", h - 0.012, 1.72, 3.98, WEST);
  put("shoes", h - 0.16, 0, 3.98, WEST);
  put("phone", h - 0.17, 0, 5.36, WEST, { size: [0.5, 0.76, 0.32] });
  put("mirror", h - 0.012, 1.52, 5.36, WEST);
  put("runner", right, 0, 3.85, 0, { w: Math.min(0.72, h - stairs.x1 - 0.18), d: 5.6 });
  put("backdoor", right, 0, deep.hall - 0.02, SOUTH);
  put("drift", 0, 0, -0.07, 0, { w: 1.9, d: 1.9, high: 0.13 });
  for (const [x, z, turn, w] of [[k + 0.8, FRONT, 0, 1.5], [R - 1.1, FRONT, 0, 1.3], [R - 0.01, 3.4, WEST, 1.6], [-k - 1.0, FRONT, 0, 1.6], [-k - 0.01, 3.95, WEST, 1.4], [h - 0.01, 6.3, WEST, 1.3]]) put("drift", x, 0, z, turn, { w, d: 0.55, high: 0.1 });
  put("pendant", 0, H, 1.05, 0, { drop: 0.5, tone: "#d9b25e" });
  put("stairs", 0, 0, 0, 0, stairs);
  put("banister", 0, U, 0, 0, stairs);
  for (let i = 0; i < 4; i++) put("frame", -h + 0.012, 1.62 + (i * 3.4 * stairs.rise) / 1.35 + 0.35, 2.75 + i * 0.68, EAST, { pick: 4 + i });

  put("chest", h - 0.18, U, 3.3, WEST, { size: [0.86, 0.74, 0.34] });
  put("closed", h - 0.012, U, 6.2, WEST);
  put("hamper", -h + 0.28, U, 6.55, 0.4, { size: [0.4, 0.55, 0.4] });
  for (const one of high.filter(({ x }) => Math.abs(x) < 0.1)) put("curtain", one.x, one.y + one.h / 2 + 0.08, FRONT + 0.08, 0, { w: Math.min(one.w + 0.4, h * 2 - 0.1), h: one.h + 0.5, tone: "#c79a4a" });

  put("tub", -L + 1.03, U, deep.bath - 0.42, SOUTH, { size: [1.72, 0.56, 0.76] });
  put("basin", -L + 0.24, U, 1.72, EAST, { size: [0.56, 0.86, 0.44] });
  put("cabinet", -L + 0.09, U + 1.5, 1.72, EAST);
  put("toilet", -L + 0.36, U, 0.86, EAST, { size: [0.4, 0.42, 0.68] });
  put("mat", -L + 1.05, U, 1.98, 0.08);
  put("towels", -k - 0.02, U + 1.3, 2.35, WEST);

  put("bed", R - 0.5, U, deep.child - 1.02, SOUTH, { size: [0.96, 0.52, 1.98] });
  put("wardrobe", k + 0.72, U, deep.child - 0.3, SOUTH, { size: [1.18, 1.96, 0.56] });
  const deskAt = high.find(({ x }) => x > 0)?.x ?? k + 1.1;
  put("desk", deskAt, U, FRONT + 0.32, 0, { size: [1.16, 0.62, 0.54] });
  put("low", k + 0.17, U, 2.9, EAST, { size: [1.3, 0.72, 0.32] });
  put("horse", (k + R) / 2 + 0.05, U, 2.02, -0.7);
  put("kidrug", (k + R) / 2 + 0.1, U, 2.3);
  put("papers", k + 0.012, U + 1.28, 2.9, EAST);
  put("marks", h - 0.03, U, toChild[1] + 0.045, WEST);
  put("wheel", R - 0.012, U + 1.42, 1.7, WEST);
  // Flags for the birthday, across the living room.
  const flagsAt = H - 0.1;
  put("bunting", k + 0.06, flagsAt, FRONT + 0.25, 0, { to: [wideRoom - 0.12, 0, deep.living - 0.85] });
  put("bunting", R - 0.06, flagsAt, FRONT + 0.25, 0, { to: [-(wideRoom - 0.12), 0.02, deep.living - 1.6] });

  // Weeds, corals and animals: [kind, x, y, z, size, seed].
  const r = (() => {
    let a = Math.floor(s * 2147483646) || 7;
    return () => ((a = (a * 16807) % 2147483647) / 2147483647);
  })();
  const grow = (kind, x, y, z, size = 1, turn = r() * 6.28) => items.push({ kind, x, y, z, turn, scale: size, seed: r() });
  for (const [x, z, size] of [[k + 0.2, 0.62, 1.1], [k + 0.42, 0.5, 0.8], [R - 0.9, 0.5, 0.9], [-0.86 * h, 0.55, 0.9], [-k - 0.3, 0.5, 1], [-L + 0.8, 0.5, 0.75], [h - 0.12, 6.7, 1.2]]) grow("weed", x, 0, z, size);
  for (const [x, y, z, size] of [[R - 0.32, 0.62, 2.62, 0.85], [R - 0.75, 0.42, 0.98, 0.6], [table.x + 0.34, table.h, table.z + 0.82, 0.55], [k + 0.2, 1.24, 4.86, 0.7], [-L + 0.32, 0.9, 0.86, 0.75], [-k - 1.3, 1.9, deep.kitchen - 0.22, 0.8], [stairs.x1 - 0.1, stairs.rise * 2, stairs.z0 + stairs.run * 1.5, 0.6], [-L + 0.32, U + 0.56, deep.bath - 0.3, 0.7], [h - 0.2, U + 0.74, 3.02, 0.6]]) grow(r() < 0.5 ? "anemone" : "coral", x, y, z, size);
  for (const [x, y, z, size] of [[k + 0.4, 0, 5.75, 1], [R - 0.3, 0, 3.15, 0.9], [-L + 0.75, 0, 4.0, 0.8], [h - 0.15, 0, 0.72, 0.7], [-h + 0.2, U, 5.95, 0.7], [-k - 0.25, U, 2.9, 0.8]]) grow("coral", x, y, z, size);
  for (const [x, y, z, turn, tilt] of [[k + 0.02, 0.95, 3.32, EAST, 0.4], [-L + 0.02, 1.2, 4.0, EAST, 1.2], [R - 0.02, 1.0, 4.4, WEST, 0.9], [-h + 0.02, U + 1.2, 4.6, EAST, 0.2]]) items.push({ kind: "star", x, y, z, turn, tilt, scale: 0.8 + r() * 0.5, seed: r() });

  /** Things that hang under a ceiling or swim on the last water: they move when somebody comes near. */
  const loose = [
    ...[[tx - 0.9, 4.95, 0], [tx + 0.42, 3.05, 1], [tx + 0.7, 5.3, 2], [k + 0.55, 2.2, 3], [R - 0.55, 3.75, 4], [tx - 0.25, 5.75, 0], [k + 0.42, 3.3, 5], [0.35, 1.9, 1]].map(([x, z, tone]) => ({ kind: "balloon", x: Math.min(x, R - 0.3), y: H - 0.2, z, tone, top: H })),
    { kind: "umbrella", x: right, y: H - 0.62, z: 3.2, top: H },
    { kind: "duck", x: kx - 0.1, y: top - 0.07, z: 1.7, top },
  ];

  const rooms = [
    { name: "The hall", box: [-h, 0, 0, h, H, deep.hall] },
    { name: "The living room", box: [k, 0, 0, R, H, deep.living] },
    { name: "The kitchen", box: [-L, 0, 0, -k, H, deep.kitchen] },
    { name: "The landing", box: [-h, U, 0, h, top, deep.hall] },
    { name: "The bathroom", box: [-L, U, 0, -k, top, deep.bath] },
    { name: "The small room", box: [k, U, 0, R, top, deep.child] },
  ];
  const windows = [{ x: 0, y: door.h / 2, w: door.w, h: door.h, floor: 0 }, ...low, ...high];
  const light = daylight(shell.solids, windows, { x0: side > 0 ? -L : -R, x1: side > 0 ? R : L, y1: top, z1: deep.hall, side });

  // Out of the drawing and into the house: with the living room on the left everything is the other way round.
  const turned = ([x0, y0, z0, x1, y1, z1]) => (side > 0 ? [x0, y0, z0, x1, y1, z1] : [-x1, y0, z0, -x0, y1, z1]);
  return {
    front: { x: front.x, z: front.z, tx: front.tx, tz: front.tz, s },
    side,
    size: { h, k, L, R, H, U, H2, top, level, attic, deep, table },
    door,
    windows: windows.map((one) => ({ ...one, x: one.x * side })),
    whole: high.filter(({ x }) => x > k).map((one) => ({ ...one, x: one.x * side })),
    doors: [
      { across: "x", at: h * side, to: k * side, hole: toLiving, kind: "wide" },
      { across: "x", at: -k * side, to: -h * side, hole: toKitchen, kind: "door" },
      { across: "x", at: h * side, to: k * side, hole: toChild, kind: "door" },
      { across: "x", at: -k * side, to: -h * side, hole: toBath, kind: "door" },
    ],
    rooms: rooms.map((one) => ({ ...one, box: turned(one.box) })),
    solids: shell.solids.map(({ box, kind }) => ({ box: turned(box), kind })),
    items: items.map((one) => ({ ...one, x: one.x * side, turn: one.turn * side, ...(one.to && { to: [one.to[0] * side, one.to[1], one.to[2]] }) })),
    loose: loose.map((one) => ({ ...one, x: one.x * side })),
    stairs: { ...stairs, side },
    // On the wardrobe, above the water, stands a box that nobody has opened.
    box: { x: (k + 0.72) * side, y: U + 1.96, z: deep.child - 0.34, turn: (SOUTH - 0.12) * side },
    shell: { position: new Float32Array(shell.position), normal: new Float32Array(shell.normal), uv: new Float32Array(shell.uv), face: new Float32Array(shell.face4), tone: new Float32Array(shell.tone), ink: new Float32Array(shell.ink), index: new Uint32Array(shell.index) },
    light,
  };
}

/** Whether something stands between two places. */
function blocked(boxes, ax, ay, az, bx, by, bz) {
  const [dx, dy, dz] = [bx - ax, by - ay, bz - az];
  for (const b of boxes) {
    let from = 0;
    let to = 1;
    if (dx > 1e-7 || dx < -1e-7) {
      const [p, q] = [(b[0] - ax) / dx, (b[3] - ax) / dx];
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    } else if (ax < b[0] || ax > b[3]) continue;
    if (from >= to) continue;
    if (dy > 1e-7 || dy < -1e-7) {
      const [p, q] = [(b[1] - ay) / dy, (b[4] - ay) / dy];
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    } else if (ay < b[1] || ay > b[4]) continue;
    if (from >= to) continue;
    if (dz > 1e-7 || dz < -1e-7) {
      const [p, q] = [(b[2] - az) / dz, (b[5] - az) / dz];
      from = Math.max(from, Math.min(p, q));
      to = Math.min(to, Math.max(p, q));
    } else if (az < b[2] || az > b[5]) continue;
    if (from < to) return true;
  }
  return false;
}

/**
 * How much of the light outside comes in through the windows, and from where: for every place in the house, with everything
 * that stands in the way. Then it is passed on from place to place, as light goes around corners.
 */
function daylight(solids, windows, { x0, x1, y1, z1, side }) {
  const [nx, ny, nz] = [Math.ceil((x1 - x0) / CELL) + 1, Math.ceil(y1 / CELL) + 1, Math.ceil(z1 / CELL) + 1];
  const count = nx * ny * nz;
  const boxes = solids.filter(({ kind }) => kind !== "pane" && kind !== "thin").map(({ box }) => (side > 0 ? box : [-box[3], box[1], box[2], -box[0], box[4], box[5]]));
  const direct = new Float32Array(count);
  const way = new Float32Array(count * 3);
  const near = new Float32Array(count);
  const shut = new Uint8Array(count);
  const at = (i, j, k) => (k * ny + j) * nx + i;
  const place = (i, j, k) => [x0 + i * CELL, j * CELL, k * CELL];
  const inBox = (x, y, z) => boxes.some((b) => x > b[0] && x < b[3] && y > b[1] && y < b[4] && z > b[2] && z < b[5]);
  // Points on every window, so its light has soft edges.
  const spots = windows.flatMap(({ x, y, w, h }) => [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]].map(([a, b]) => [x * side + a * w, y + b * h, 0.06, (w * h) / 4]));
  const rays = Array.from({ length: 12 }, (_, i) => {
    const y = 1 - (i + 0.5) / 6;
    const a = i * 2.39996;
    const flat = Math.sqrt(1 - y * y);
    return [Math.cos(a) * flat, y, Math.sin(a) * flat];
  });
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const [x, y, z] = place(i, j, k);
        const n = at(i, j, k);
        if (inBox(x, y, z)) {
          shut[n] = 1;
          continue;
        }
        for (const [sx, sy, sz, area] of spots) {
          const [dx, dy, dz] = [sx - x, sy - y, sz - z];
          const far2 = dx * dx + dy * dy + dz * dz + 0.05;
          const far = Math.sqrt(far2);
          // It is brighter above than below out there, and a window seen from the side is narrow.
          const amount = ((area * Math.max(0.04, -dz / far)) / far2) * (0.3 + 0.9 * smooth(-0.4, 0.7, dy / far));
          if (amount < 0.002 || blocked(boxes, x, y, z, sx, sy, sz)) continue;
          direct[n] += amount;
          way[n * 3] += (dx / far) * amount;
          way[n * 3 + 1] += (dy / far) * amount;
          way[n * 3 + 2] += (dz / far) * amount;
        }
        let open = 0;
        for (const [a, b, c] of rays) if (!blocked(boxes, x, y, z, x + a * 0.75, y + b * 0.75, z + c * 0.75)) open++;
        near[n] = open / rays.length;
      }
  // Which neighbours can see each other.
  const links = new Uint8Array(count);
  const next = [1, nx, nx * ny];
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const n = at(i, j, k);
        if (shut[n]) continue;
        const [x, y, z] = place(i, j, k);
        if (i + 1 < nx && !shut[n + 1] && !blocked(boxes, x, y, z, x + CELL, y, z)) links[n] |= 1;
        if (j + 1 < ny && !shut[n + nx] && !blocked(boxes, x, y, z, x, y + CELL, z)) links[n] |= 2;
        if (k + 1 < nz && !shut[n + nx * ny] && !blocked(boxes, x, y, z, x, y, z + CELL)) links[n] |= 4;
      }
  const spread = new Float32Array(count);
  for (let round = 0; round < 46; round++)
    for (let m = 0; m < count; m++) {
      const n = round % 2 ? count - 1 - m : m;
      if (shut[n]) continue;
      let sum = 0;
      for (let a = 0; a < 3; a++) {
        const step = next[a];
        sum += links[n] & (1 << a) ? spread[n + step] : spread[n] * 0.42;
        sum += n >= step && links[n - step] & (1 << a) ? spread[n - step] : spread[n] * 0.42;
      }
      spread[n] = (sum / 6) * 0.985 + Math.min(1.2, direct[n]) * 0.045;
    }
  const way8 = new Uint8Array(count * 4);
  const near8 = new Uint8Array(count);
  const write = (n, v) => {
    const all = direct[v] + spread[v] + 1e-5;
    for (let a = 0; a < 3; a++) way8[n * 4 + a] = Math.round(127.5 + 127.5 * Math.max(-1, Math.min(1, way[v * 3 + a] / all)));
    way8[n * 4 + 3] = Math.round(255 * Math.sqrt(Math.min(1, all / 1.6)));
    near8[n] = Math.round(255 * near[v]);
  };
  for (let n = 0; n < count; n++) if (!shut[n]) write(n, n);
  // Places inside a wall take over from the nearest open one, so no dark seams show.
  for (let k = 0; k < nz; k++)
    for (let j = 0; j < ny; j++)
      for (let i = 0; i < nx; i++) {
        const n = at(i, j, k);
        if (!shut[n]) continue;
        let best = null;
        for (let c = -1; c <= 1; c++)
          for (let b = -1; b <= 1; b++)
            for (let a = -1; a <= 1; a++) {
              const [p, q, o] = [i + a, j + b, k + c];
              if (p < 0 || q < 0 || o < 0 || p >= nx || q >= ny || o >= nz || shut[at(p, q, o)]) continue;
              const far = a * a + b * b + c * c;
              if (!best || far < best[0]) best = [far, at(p, q, o)];
            }
        if (best) write(n, best[1]);
      }
  return { size: [nx, ny, nz], from: [x0, 0, 0], cell: CELL, way: way8, near: near8 };
}
