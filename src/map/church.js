// Finds the churches and mosques among the houses and gives them a shape of their own:
// steep roofs over the halls, a tower with a tip, domes and minarets.
import { areaOf, boundsOf, distanceTo, hash, inside } from "./shape.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1] ?? 0;

/** Walks along the long side of a house and measures how wide it is at every step. */
function measure({ ring, box }) {
  const { x, z, ux, uz, hl, hw } = box;
  const count = clamp(Math.round(hl * 2), 8, 90);
  const step = (hl * 2) / count;
  const rows = [];
  for (let i = 0; i < count; i++) {
    const a = -hl + (i + 0.5) * step;
    let best = null;
    let from = null;
    for (let b = -hw - 0.2; b < hw + 0.5; b += 0.2) {
      if (inside(ring, x + ux * a - uz * b, z + uz * a + ux * b)) from ??= b;
      else if (from !== null) {
        if (!best || b - from > best.wide) best = { a, from: from - 0.1, to: b - 0.1, wide: b - from };
        from = null;
      }
    }
    rows.push(best ?? { a, from: 0, to: 0, wide: 0 });
  }
  return { rows, step };
}

/** The long hall of a church and the arms of its cross. */
function hallsOf(house) {
  const { box } = house;
  const { x, z, ux, uz } = box;
  if (house.area / box.area > 0.9) return [{ x, z, ux, uz, hl: box.hl, hw: box.hw, whole: true }];
  const at = (a, b) => ({ x: x + ux * a - uz * b, z: z + uz * a + ux * b });
  const { rows, step } = measure(house);
  const wide = middle(rows.filter((row) => row.wide > 0).map((row) => row.wide));
  if (wide < 3) return [];
  const mid = middle(rows.filter((row) => Math.abs(row.wide - wide) < wide * 0.15).map((row) => (row.from + row.to) / 2));
  const longest = (test) => {
    let best = null;
    let from = -1;
    rows.forEach((row, i) => {
      if (!test(row)) from = -1;
      else {
        if (from < 0) from = i;
        if (!best || i - from > best[1] - best[0]) best = [from, i];
      }
    });
    return best && { a: (rows[best[0]].a + rows[best[1]].a) / 2, long: (best[1] - best[0] + 1) * step, rows: rows.slice(best[0], best[1] + 1) };
  };
  const nave = longest((row) => row.from <= mid - wide * 0.4 && row.to >= mid + wide * 0.4);
  if (!nave || nave.long < wide * 0.7) return [];
  const halls = [{ ...at(nave.a, mid), ux, uz, hl: nave.long / 2, hw: wide / 2 }];
  const arm = longest((row) => row.wide > wide * 1.28);
  if (arm && arm.long > 3 && arm.long < nave.long * 0.62) {
    const from = middle(arm.rows.map((row) => row.from));
    const to = middle(arm.rows.map((row) => row.to));
    halls.push({ ...at(arm.a, (from + to) / 2), ux: -uz, uz: ux, hl: (to - from) / 2, hw: arm.long / 2 });
  }
  return halls;
}

const slim = (house) => house.area < 300 && house.height > 13 && house.height > Math.sqrt(house.area) * 1.7;
const within = (house) => {
  let best = 0;
  for (const [a, b] of [[0, 0], [0.12, 0], [-0.12, 0], [0, 0.12], [0, -0.12]]) {
    const { x, z, ux, uz, hl, hw } = house.box;
    const px = x + ux * hl * a - uz * hw * b;
    const pz = z + uz * hl * a + ux * hw * b;
    if (inside(house.ring, px, pz)) best = Math.max(best, distanceTo(house.ring, px, pz));
  }
  return Math.max(0.6, best);
};

export function raiseChurches({ pois, buildings, grid, outlines, houseAt }) {
  const found = [];
  const taken = new Set();
  const crowded = new Map();
  for (const poi of pois) if (poi.name) {
    const house = houseAt(poi.x, poi.z);
    if (house) crowded.set(house, (crowded.get(house) ?? 0) + 1);
  }
  const settle = (house, more) => {
    taken.add(house);
    house.ruin = 0;
    house.decay = Math.min(house.decay, 0.52);
    Object.assign(house, more);
  };
  /** Puts up a tower where the map does not know one. */
  const build = (x, z, ux, uz, half, sides, more) => {
    let ring = [];
    for (let i = 0; i < sides; i++) {
      const a = (sides === 4 ? Math.PI / 4 : 0) + (i / sides) * Math.PI * 2;
      const r = sides === 4 ? half * Math.SQRT2 : half;
      const p = Math.cos(a) * r;
      const q = Math.sin(a) * r;
      ring.push(x + ux * p - uz * q, z + uz * p + ux * q);
    }
    if (areaOf(ring) < 0) ring = ring.flatMap((_, i) => (i % 2 ? [] : [ring[ring.length - 2 - i], ring[ring.length - 1 - i]]));
    const house = { ring, holes: [], area: areaOf(ring), known: false, base: 0, edge: [-1e4, -1e4, 1e4, 1e4], id: buildings.length, x, z, density: 0, bounds: boundsOf(ring), box: { x, z, ux, uz, hl: half, hw: half, area: half * half * 4 }, floor: 3, ...more };
    taken.add(house);
    buildings.push(house);
    grid.add(house, ...house.bounds);
    return house;
  };

  for (const poi of pois.filter((one) => one.kind === "worship").sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) {
    const muslim = poi.sort === "muslim";
    if (!muslim && poi.sort !== "christian") continue;
    let main = houseAt(poi.x, poi.z);
    if (!main) {
      let far = 14;
      for (const house of grid.near(poi.x, poi.z, 14)) {
        const d = distanceTo(house.ring, poi.x, poi.z);
        if (d < far && house.area > 18) [far, main] = [d, house];
      }
    }
    if (!main || taken.has(main) || !main.box) continue;
    // Everything the map draws as parts of this one building.
    const outline = outlines.filter((one) => inside(one, poi.x, poi.z) || inside(one, main.x, main.z)).sort((a, b) => areaOf(a) - areaOf(b))[0];
    const flock = [main];
    if (outline) {
      const [x0, z0, x1, z1] = boundsOf(outline);
      for (const house of grid.near((x0 + x1) / 2, (z0 + z1) / 2, Math.max(x1 - x0, z1 - z0) / 2 + 2)) if (house !== main && house.box && !taken.has(house) && inside(outline, house.x, house.z)) flock.push(house);
    } else
      for (const house of grid.near(main.x, main.z, 45)) if (house !== main && house.known && house.box && slim(house) && house.area < Math.min(120, main.area * 0.3) && house.height < Math.max(30, main.height * 2.6) && !taken.has(house) && distanceTo(main.ring, house.x, house.z) < Math.sqrt(house.area) * 0.5 + 2.5) flock.push(house);
    const size = flock.reduce((sum, house) => sum + house.area, 0);
    // A chapel in an office block stays an office block.
    if (size > 9000 || (!outline && (crowded.get(main) ?? 0) > 3) || (main.known && !slim(main) && main.height > 46) || (flock.length === 1 && slim(main) && main.area > 60)) continue;
    const seed = hash(main.seed * 63.1);
    const slope = 1.02 + seed * 0.42;
    const body = flock.reduce((best, house) => Math.max(best, !slim(house) && house.known ? house.height : 0), 0);
    const tower = (house) => slim(house) && house.height > body * 1.12;
    const low = flock.filter((house) => !tower(house));
    if (!low.length) low.push(main);
    const lead = low.reduce((best, house) => (house.area > best.area ? house : best), low[0]);
    const roofed = low.reduce((best, house) => Math.max(best, house.known ? house.height : 0), 0);
    const cut = (house) => {
      const [a, b, c, d] = house.edge;
      const [x0, z0, x1, z1] = house.bounds;
      return x0 <= a + 0.05 || z0 <= b + 0.05 || x1 >= c - 0.05 || z1 >= d - 0.05;
    };
    const kind = muslim ? "muslim" : "christian";

    for (const house of low) {
      const whole = { holy: kind, seed: main.seed, slope, floor: 3 };
      if (house === lead && muslim && house.area > 45 && !cut(house)) {
        const { box } = house;
        const r = clamp(Math.min(box.hw, box.hl) * 0.76, 2, 17);
        const eaves = house.known ? Math.max(3.6, house.height - r * 0.95) : clamp(r * 1.1 + 2.4, 4.4, 15);
        const domes = [{ x: box.x, z: box.z, r, y: eaves }];
        for (const a of [-1, 1]) for (const b of [-1, 1]) {
          const small = r * 0.24;
          const x = box.x + box.ux * (box.hl - small * 1.5) * a - box.uz * (box.hw - small * 1.5) * b;
          const z = box.z + box.uz * (box.hl - small * 1.5) * a + box.ux * (box.hw - small * 1.5) * b;
          if (r > 3.4 && inside(house.ring, x, z) && Math.hypot(x - box.x, z - box.z) > r + small * 0.8) domes.push({ x, z, r: small, y: eaves });
        }
        settle(house, { ...whole, roof: "dome", domes, eaves, height: eaves, top: eaves + r * 1.1 });
        continue;
      }
      const high = house === lead || !house.known || house.height > roofed * 0.74;
      const halls = !muslim && high && house.area > 12 && !cut(house) && !(house.base > 1) ? hallsOf(house) : [];
      if (!halls.length) {
        const eaves = house.known ? house.height : clamp(3 + Math.sqrt(house.area) * 0.3, 3.4, 9);
        settle(house, { ...whole, roof: "flat", halls: null, eaves, height: eaves, top: eaves });
        continue;
      }
      const nave = halls[0];
      // A wide hall gets the look of a basilica: a high nave between lower aisles.
      let lift = 0;
      if (nave.hw > 8.6) {
        nave.hw *= 0.56;
        nave.whole = false;
        lift = clamp(nave.hw * 0.5, 2.6, 5);
      }
      let rise = nave.hw * slope;
      let eaves = clamp(3.1 + nave.hw * 0.95, 3.4, 13);
      if (house.known) {
        rise = Math.min(rise, house.height * 0.5);
        lift = Math.min(lift, house.height * 0.2);
        eaves = Math.max(2.6, house.height - rise - lift);
      }
      for (const hall of halls) {
        // A little behind the outer walls, so nothing shows through a tower at the end.
        if (!hall.whole) hall.hl = Math.max(1, hall.hl - 0.45);
        hall.low = eaves + lift;
        hall.lift = lift;
        hall.top = eaves + lift + Math.min(rise * (hall === nave ? 1 : 0.97), hall.hw * slope * 1.15);
      }
      settle(house, { ...whole, roof: "hall", halls, eaves, height: eaves, top: Math.max(...halls.map((hall) => hall.top)) });
    }

    // Towers can be drawn in steps; only the highest step carries the tip.
    const tall = flock.filter((house) => tower(house) && !taken.has(house));
    for (const house of tall) {
      const above = tall.find((other) => other !== house && other.height > house.height && inside(house.ring, other.x, other.z));
      const below = tall.filter((other) => other !== house && other.height < house.height && inside(other.ring, house.x, house.z)).reduce((best, other) => Math.max(best, other.height), 0);
      const look = { holy: kind, seed: main.seed, floor: 3, part: muslim ? "minaret" : "tower" };
      // Its walls stand a hand's breadth in front of the hall it grows out of.
      const more = 1 + 0.14 / Math.max(1, house.box.hw);
      house.ring = house.ring.map((v, i) => (i % 2 ? house.z + (v - house.z) * more : house.x + (v - house.x) * more));
      if (above) {
        settle(house, { ...look, roof: "flat", eaves: house.height, top: house.height });
        continue;
      }
      const tip = Math.min((house.height - below) * (below ? 0.88 : 0.45), within(house) * (muslim ? 5 : 5.6));
      settle(house, { ...look, roof: "spire", cap: "tip", eaves: house.height - tip, top: house.height, height: house.height - tip });
    }

    let top = Math.max(...flock.map((house) => house.top));
    if (!tall.length && lead.area > 24 && !(outline && low.length > 3) && !cut(lead)) {
      if (muslim && lead.area > 90) {
        const { box } = lead;
        const s = hash(seed * 9.1) < 0.5 ? 1 : -1;
        const half = clamp(Math.sqrt(lead.area) * 0.055, 0.95, 1.9);
        const x = box.x + box.ux * (box.hl - half * 0.4) * s - box.uz * (box.hw - half * 0.4);
        const z = box.z + box.uz * (box.hl - half * 0.4) * s + box.ux * (box.hw - half * 0.4);
        const eaves = Math.max(lead.top * 1.55, 15);
        const one = build(x, z, box.ux, box.uz, half, 10, { holy: kind, part: "minaret", seed: main.seed, decay: 0.2, ruin: 0, roof: "spire", cap: "tip", eaves, height: eaves, top: eaves + half * 5, slope: 1 });
        top = Math.max(top, one.top);
      } else if (!muslim && lead.halls) {
        const nave = lead.halls[0];
        // The flat end is the front; the round or narrow one is the choir.
        const reach = (s) => {
          let wide = 0;
          for (let b = -nave.hw * 1.4; b <= nave.hw * 1.4; b += 0.4) if (inside(lead.ring, nave.x + nave.ux * (nave.hl - 0.8) * s - nave.uz * b, nave.z + nave.uz * (nave.hl - 0.8) * s + nave.ux * b)) wide++;
          return wide;
        };
        const s = reach(1) === reach(-1) ? (hash(seed * 9.1) < 0.5 ? 1 : -1) : reach(1) > reach(-1) ? 1 : -1;
        const small = lead.area < 120;
        const half = small ? clamp(nave.hw * 0.27, 0.55, 1.1) : clamp(nave.hw * 0.42, 1.5, 3.3);
        const off = nave.hl - half + (small ? -0.5 : 0.35);
        const round = !small && hash(seed * 71.3) > 0.72;
        const eaves = small ? nave.top + half * 1.5 : nave.top + half * 1.9 + 0.8;
        const one = build(nave.x + nave.ux * off * s, nave.z + nave.uz * off * s, nave.ux, nave.uz, half, 4, { holy: kind, part: "tower", seed: main.seed, decay: 0.24, ruin: 0, roof: "spire", cap: round ? "onion" : "tip", eaves, height: eaves, top: eaves + half * (round ? 3.7 : 3.4 + hash(seed * 5.7) * 2.6), slope: 1 });
        top = Math.max(top, one.top);
      }
    }
    found.push({ name: poi.name, x: lead.x, z: lead.z, top });
  }
  return found;
}

/** The height of the roof above a point inside such a house. */
export function holyRoof(house, x, z) {
  let top = house.eaves;
  if (house.halls)
    for (const hall of house.halls) {
      const dx = x - hall.x;
      const dz = z - hall.z;
      const across = Math.abs(dz * hall.ux - dx * hall.uz);
      if (across < hall.hw && Math.abs(dx * hall.ux + dz * hall.uz) < hall.hl) top = Math.max(top, hall.low + (hall.top - hall.low) * (1 - across / hall.hw));
    }
  if (house.domes)
    for (const dome of house.domes) {
      const d = Math.hypot(x - dome.x, z - dome.z) / dome.r;
      if (d < 1) top = Math.max(top, dome.y + dome.r * (0.16 + 0.9 * Math.sqrt(1 - d * d)));
    }
  if (house.cap) {
    house.half ??= within(house);
    top += (house.top - house.eaves) * Math.min(1, distanceTo(house.ring, x, z) / house.half) ** (house.cap === "onion" ? 0.6 : 1);
  }
  return top;
}
