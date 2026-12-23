// Keeps the submarine out of walls, roofs and the ground.
import { holyRoof } from "../map/church.js";
import { Grid, inside, nearestOn } from "../map/shape.js";

/** The closest point on the walls of a house, courtyards included, and whether a point is within the walls. */
function wallNear(house, x, z) {
  let best = { far: Infinity, x, z };
  for (const ring of [house.ring, ...house.holes])
    for (let i = 0, n = ring.length; i < n; i += 2) {
      const j = (i + 2) % n;
      const one = nearestOn(ring[i], ring[i + 1], ring[j], ring[j + 1], x, z);
      if (one.far < best.far) best = one;
    }
  best.within = inside(house.ring, x, z) && !house.holes.some((hole) => inside(hole, x, z));
  return best;
}

export class Solid {
  constructor(town, groundAt) {
    this.grid = new Grid(24);
    this.groundAt = groundAt;
    for (const house of town.buildings) {
      this.grid.add(house, ...house.bounds);
      // Where the upper floors are gone, the highest whole floor carries.
      house.deck = house.ruin ? Math.max(1, Math.floor((house.ruin - 0.4) / house.floor)) * house.floor : 0;
      house.rim = house.ruin || house.height;
    }
  }

  /** The height of the roof above a point of the house. */
  roofAt(house, x, z) {
    if (house.ruin) return house.deck;
    if (house.holy) return holyRoof(house, x, z);
    if (house.roof === "flat" || !house.box) return house.eaves;
    const { ux, uz, hw, hl } = house.box;
    const dx = x - house.box.x;
    const dz = z - house.box.z;
    const across = Math.abs(dz * ux - dx * uz);
    const along = Math.abs(dx * ux + dz * uz);
    let up = 1 - across / Math.max(0.1, hw);
    if (house.roof === "hip") up = Math.min(up, (hl - along) / Math.max(0.1, hw));
    return house.eaves + (house.top - house.eaves) * Math.max(0, up);
  }

  each(x, z, room, visit) {
    for (const house of this.grid.near(x, z, room)) {
      const [x0, z0, x1, z1] = house.bounds;
      if (x < x0 - room || z < z0 - room || x > x1 + room || z > z1 + room) continue;
      if (visit(house)) return true;
    }
    return false;
  }

  /** The highest solid thing at this place. */
  topAt(x, z) {
    let top = this.groundAt(x, z);
    this.each(x, z, 0.1, (house) => {
      if (inside(house.ring, x, z) && !house.holes.some((hole) => inside(hole, x, z))) top = Math.max(top, this.roofAt(house, x, z));
    });
    return top;
  }

  blocked(x, z, y, room = 0.1) {
    if (y < this.groundAt(x, z) + 0.25) return true;
    return this.each(x, z, room, (house) => {
      if (y > Math.max(house.top, house.rim) + room || (house.base > 0.5 && y < house.base - room)) return false;
      const wall = wallNear(house, x, z);
      if (wall.within) return y < this.roofAt(house, x, z) + room;
      return wall.far < room && y < house.rim;
    });
  }

  /** How far one can see from here in a direction, up to a limit. */
  look(p, d, limit, room = 0.1) {
    let t = 0;
    while (t < limit) {
      if (this.blocked(p.x + d.x * t, p.z + d.z * t, p.y + d.y * t, room)) return t;
      t += t < 8 ? 0.6 : 1.3;
    }
    return limit;
  }

  /** Pushes a ball out of everything solid. Returns how hard it hit. */
  push(p, v, radius) {
    let bump = 0;
    const floor = this.groundAt(p.x, p.z) + radius * 0.8;
    if (p.y < floor) {
      bump = Math.max(bump, -v.y);
      p.y = floor;
      if (v.y < 0) v.y *= -0.15;
    }
    const lift = (to) => {
      if (p.y >= to) return;
      bump = Math.max(bump, -v.y);
      p.y = to;
      if (v.y < 0) v.y *= -0.1;
    };
    for (let pass = 0; pass < 2; pass++)
      this.each(p.x, p.z, radius, (house) => {
        const high = Math.max(house.top, house.rim);
        if (p.y > high + radius) return;
        if (house.base > 0.5 && p.y < house.base - radius) return;
        const wall = wallNear(house, p.x, p.z);
        if (!wall.within && wall.far > radius) return;
        const roof = this.roofAt(house, p.x, p.z);
        if (house.base > 0.5 && p.y < house.base && wall.within) {
          p.y = house.base - radius;
          if (v.y > 0) v.y *= -0.1;
          return;
        }
        let side = wall.within ? wall.far + radius : radius - wall.far;
        let sign = wall.within ? -1 : 1;
        if (wall.within) {
          const up = roof + radius - p.y;
          if (up > 0 && up < side * 1.2 + 0.2) return lift(roof + radius);
          if (up <= 0) {
            // On an open floor of a ruin: only the broken walls are in the way.
            if (!house.ruin || p.y > house.rim || wall.far > radius) return;
            side = radius - wall.far;
            sign = 1;
          }
        } else {
          const edge = house.roof === "flat" ? house.rim : house.eaves;
          const up = edge + radius - p.y;
          if (up < side * 1.2 + 0.2) return lift(edge + Math.sqrt(Math.max(0, radius ** 2 - wall.far ** 2)));
        }
        let nx = p.x - wall.x;
        let nz = p.z - wall.z;
        const l = Math.hypot(nx, nz) || 1;
        nx *= sign / l;
        nz *= sign / l;
        p.x += nx * side;
        p.z += nz * side;
        const into = v.x * nx + v.z * nz;
        if (into < 0) {
          bump = Math.max(bump, -into);
          v.x -= nx * into * 1.25;
          v.z -= nz * into * 1.25;
        }
      });
    return bump;
  }
}
