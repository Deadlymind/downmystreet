// House numbers and the names of shops have to stay readable. In this look a wall has ledges, frames and shutters,
// so a number that would hang behind one of them moves to the nearest free place beside it.
import * as THREE from "../../vendor/three.module.min.js";
import { bandOf, openingOf, shuttered } from "./walls.js";

/** Everything that stands out from a wall: from, to, lowest, highest, in metres along the wall and up. */
function ledges(wall) {
  const { L, fh, high, count, gable } = wall;
  const list = [];
  if (gable) return list;
  if (count > 0)
    for (let storey = 0; (storey + 1) * fh < high + 0.35 && storey < 3; storey++)
      for (let col = 0; col < count; col++) {
        const { w, h, sill, door, shop } = openingOf(wall, col, storey);
        const [a, y] = [((col + 0.5) * L) / count, storey * fh + sill];
        const side = w / 2 + (shop ? 0.3 : shuttered(wall, col, storey) ? w / 2 + 0.07 : 0.22);
        list.push([a - side, a + side, door ? 0 : y - 0.12, y + h + (shop ? 0.7 : 0.29)]);
      }
  if (bandOf(wall)) list.push([0, L, fh - 0.1, fh + 0.16]);
  return list;
}
/** The boards over the shops: a number may hang on them where the wall has no room. */
function boards(wall) {
  const { L, fh, high, count, gable } = wall;
  const list = [];
  if (!gable && count > 0 && fh < high + 0.35)
    for (let col = 0; col < count; col++) {
      const { h, sill, shop } = openingOf(wall, col, 0);
      if (shop) list.push([((col + 0.5) * L) / count, sill + h + 0.39]);
    }
  return list;
}
/** Every step away from a place, the shortest first. */
const STEPS = [];
for (let a = -30; a <= 30; a++) for (let y = -8; y <= 18; y++) STEPS.push([a * 0.08, y * 0.08, Math.hypot(a, y * 1.2)]);
STEPS.sort((p, q) => p[2] - q[2]);

/** Finds the wall behind every sign and tells it what hangs there. Gives back the shape of the signs with the numbers in their new places.
 *  If your own number hangs in this town, it is the first one. */
export function hangPlates(mesh, walls, { plates }) {
  const simple = mesh.geometry;
  const { position, normal, aBox, aKind } = simple.attributes;
  const places = new Float32Array(position.array);
  const signs = [];
  for (let from = 0, end; from < aKind.count; from = end) {
    // The faces of a board come first, then its four edges.
    for (end = from; end < aKind.count && aKind.getY(end) >= 0; ) end += 4;
    while (end < aKind.count && aKind.getY(end) < 0) end += 4;
    const kind = aKind.getY(from);
    if (kind < 1) continue;
    const mid = [0, 1, 2].map((k) => [0, 1, 2, 3].reduce((sum, i) => sum + places[(from + i) * 3 + k] / 4, 0));
    const [nx, nz] = [normal.getX(from), normal.getZ(from)];
    let [wall, a, near] = [null, 0, 0.5];
    for (const one of walls) {
      if (one.gable || one.nx * nx + one.nz * nz < 0.98) continue;
      const [dx, dz] = [mid[0] - one.x, mid[2] - one.z];
      const [out, along] = [dx * one.nx + dz * one.nz, dx * one.tx + dz * one.tz];
      if (out < -0.1 || out > near || along < -0.3 || along > one.L + 0.3) continue;
      [wall, a, near] = [one, along, out];
    }
    if (wall) signs.push({ from, end, kind, wall, a, y: mid[1] - wall.up, w: aBox.getZ(from) / 2, h: aBox.getW(from) / 2 });
  }
  const known = new Map();
  let mine = plates[0]?.from !== undefined;
  // The names of shops stay where they are, the numbers make way for them.
  for (const { from, end, kind, wall, a, y, w, h } of signs.sort((p, q) => p.kind - q.kind)) {
    wall.signs ??= [];
    let [da, dy, out] = [0, 0, 0];
    if (kind === 2) {
      if (!known.has(wall)) known.set(wall, ledges(wall));
      const others = known.get(wall);
      const taken = [...others, ...wall.signs];
      const roof = Math.min(wall.high, wall.cut - 0.7) - 0.4;
      const free = (b, v) => b - w > 0.3 && b + w < wall.L - 0.3 && v - h > 0.9 && v + h < roof && !taken.some(([a0, a1, y0, y1]) => b + w + 0.03 > a0 && b - w - 0.03 < a1 && v + h + 0.03 > y0 && v - h - 0.03 < y1);
      const step = STEPS.find(([p, q]) => free(a + p, y + q));
      if (step) [da, dy] = step;
      else {
        const board = boards(wall)
          .filter(([b, v]) => ![...wall.signs, ...others.filter(([, , y0]) => y0 < -5)].some(([a0, a1, y0, y1]) => b + w > a0 && b - w < a1 && v + h > y0 && v - h < y1))
          .sort((p, q) => Math.abs(p[0] - a) - Math.abs(q[0] - a))[0];
        if (board) [da, dy, out] = [board[0] - a, board[1] - y, 0.06];
      }
      // Two numbers side by side would be a riddle, above all at your own door.
      const apart = mine ? 2.2 : 1.1;
      others.push([a + da - apart, a + da + apart, -9, 99]);
      mine = false;
      for (let i = from; i < end; i++) {
        places[i * 3] += wall.tx * da + wall.nx * out;
        places[i * 3 + 1] += dy;
        places[i * 3 + 2] += wall.tz * da + wall.nz * out;
      }
    }
    wall.signs.push([a + da - w, a + da + w, y + dy - h, y + dy + h]);
  }
  const g = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(simple.attributes)) g.setAttribute(name, attribute);
  g.setAttribute("position", new THREE.BufferAttribute(places, 3));
  g.setIndex(simple.index);
  return g;
}

/** Is there a sign in this part of a wall? */
export const signIn = ({ signs }, a0, a1, y0, y1) => !!signs?.some(([b0, b1, v0, v1]) => a1 > b0 && a0 < b1 && y1 > v0 && y0 < v1);
