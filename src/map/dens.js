// Which animals have moved in, and where. The map decides: a train needs rails, and books need a library.
import { areaOf, distanceTo, hash, inside } from "./shape.js";

/** How many different animals one town has. More would all look the same after a while. */
const MOST = 7;
const FAITHS = { christian: "rose", muslim: "star", jewish: "star", hindu: "lotus", buddhist: "lotus", shinto: "lotus", taoist: "lotus", sikh: "lotus", jain: "lotus" };
/** Where they live; the first pattern is the better home. */
const AT = {
  shopper: [/^(supermarket|mall|department_store)$/, /^(grocery|convenience|greengrocer|marketplace)$/],
  pump: [/^fuel$/],
  trip: [/^(school|kindergarten)$/, /^(college|university)$/],
  books: [/^library$/],
  film: [/^cinema$/, /^(theatre|arts_centre)$/],
  bones: [/^museum$/],
};

/** What people put their letters in, there: [south, west, north, east, form, colour]. The first that fits counts. */
const LETTERBOXES = [
  [49.8, -5.5, 50.6, 0.3, "pillar", "red"], [51.3, -10.8, 54.05, -5.9, "pillar", "green"], [54.05, -10.8, 55.4, -8.1, "pillar", "green"], [50.6, -8.2, 61, 1.45, "pillar", "red"], [36.9, -9.6, 42.2, -6.6, "pillar", "red"],
  [50.75, 3.3, 53.6, 7.1, "box", "orange"], [49.5, 2.5, 51.5, 6.2, "box", "red"], [54.55, 8, 57.8, 12.72, "box", "red"], [58, 4.5, 71.2, 11.6, "box", "red"], [49, 14.2, 54.9, 24, "box", "red"], [36.6, 7.5, 45.9, 18.6, "box", "red"], [59.8, 20.5, 70.1, 28, "box", "orange"], [48.6, 12.2, 50.9, 18.8, "box", "orange"], [50, 28, 75, 180, "box", "blue"],
  [35, -11, 71, 45, "box", "yellow"], [27, -18, 37.4, 12, "box", "yellow"],
  [43.35, -83.2, 60, -76.5, "chest", "red"], [45, -76.5, 60, -52, "chest", "red"], [49, -141, 75, -52, "chest", "red"], [24, -125.5, 49, -66, "chest", "blue"], [18, -161, 23, -154, "chest", "blue"], [51, -172, 72, -129, "chest", "blue"],
  [-56, -76, -21.8, -53.5, "pillar", "red"], [-34, -74, 13, -34, "box", "yellow"],
  [24, 129.4, 46, 146, "box", "red"], [33, 124.5, 39, 129.4, "box", "red"], [22.2, 74, 54, 134, "pillar", "green"], [8, 102.2, 23.4, 109.5, "box", "yellow"],
];
const PAINT = { red: "#b81a17", green: "#1f6b3a", blue: "#034a70", yellow: "#eab011", orange: "#e2661a" };
export function letterboxAt(lat, lon) {
  const [, , , , form, color] = LETTERBOXES.find(([s, w, n, e]) => lat >= s && lat < n && lon >= w && lon < e) ?? [0, 0, 0, 0, "pillar", "red"];
  return { form, color, paint: PAINT[color] };
}

/** A long line through many short ones, always the straightest way on. Lines are [x0, z0, x1, z1, ...]. */
export function trace(lines, x, z, most, reach) {
  const ends = [];
  lines.forEach((line, i) => {
    const n = line.length;
    ends.push({ i, x: line[0], z: line[1], back: false }, { i, x: line[n - 2], z: line[n - 1], back: true });
  });
  let first = null;
  lines.forEach((line, i) => {
    for (let k = 0; k + 3 < line.length; k += 2) {
      const far = Math.hypot((line[k] + line[k + 2]) / 2 - x, (line[k + 1] + line[k + 3]) / 2 - z);
      if (!first || far < first.far) first = { i, far };
    }
  });
  if (!first) return null;
  const used = new Set([first.i]);
  const points = [];
  for (let k = 0; k < lines[first.i].length; k += 2) points.push([lines[first.i][k], lines[first.i][k + 1]]);
  for (const forward of [true, false]) {
    let long = 0;
    for (let step = 0; step < 60 && long < most; step++) {
      const [ex, ez] = forward ? points.at(-1) : points[0];
      // Look at the last few metres, not only at the last corner.
      let from = null;
      for (let k = 1; k < points.length && !from; k++) {
        const p = forward ? points[points.length - 1 - k] : points[k];
        if (Math.hypot(p[0] - ex, p[1] - ez) > 4 || k === points.length - 1) from = p;
      }
      if (!from || Math.hypot(ex, ez) > reach) break;
      const l = Math.hypot(ex - from[0], ez - from[1]) || 1;
      const [dx, dz] = [(ex - from[0]) / l, (ez - from[1]) / l];
      let best = null;
      for (const end of ends) {
        if (used.has(end.i) || Math.hypot(end.x - ex, end.z - ez) > 2.6) continue;
        const line = lines[end.i];
        const list = [];
        for (let k = 0; k < line.length; k += 2) list.push([line[k], line[k + 1]]);
        if (end.back) list.reverse();
        const to = list.find((p) => Math.hypot(p[0] - ex, p[1] - ez) > 4) ?? list.at(-1);
        const m = Math.hypot(to[0] - ex, to[1] - ez) || 1;
        const turn = ((to[0] - ex) * dx + (to[1] - ez) * dz) / m;
        if (turn > 0.8 && (!best || turn > best.turn)) best = { turn, list, i: end.i };
      }
      if (!best) break;
      used.add(best.i);
      for (const p of best.list) {
        const [ax, az] = forward ? points.at(-1) : points[0];
        const far = Math.hypot(p[0] - ax, p[1] - az);
        if (far < 0.4) continue;
        long += far;
        if (forward) points.push(p);
        else points.unshift(p);
      }
    }
  }
  return points;
}
/** The same line with a point every so many metres. */
export function evenly(points, step) {
  const out = [points[0]];
  let left = step;
  for (let i = 1; i < points.length; i++) {
    let [ax, az] = points[i - 1];
    const [bx, bz] = points[i];
    let long = Math.hypot(bx - ax, bz - az);
    while (long >= left) {
      const k = left / long;
      ax += (bx - ax) * k;
      az += (bz - az) * k;
      out.push([ax, az]);
      long -= left;
      left = step;
    }
    left -= long;
  }
  return out;
}
const lengthOf = (points) => points.reduce((sum, p, i) => sum + (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0), 0);

export function findDens({ lat, lon, reach, far, pois, roads, greens, nodes, churches, finds, home, gate, tools }) {
  const { houseAt, wallNear, roadNear, streetOf, waterAt, free } = tools;
  const seed = hash(lat * 17.3 + lon * 41.9);
  const away = (x, z) => Math.hypot(x - home.x, z - home.z);
  const within = (x, z) => Math.hypot(x, z) < far && away(x, z) > 16 && Math.hypot(x - gate.x, z - gate.z) > 11;
  const list = [];
  const offer = (den, bonus = 0) => list.push({ ...den, near: den.near ?? away(den.x, den.z), bonus });
  /** Something somebody has to fetch from there anyway: the best reason to live in just that house. */
  const errand = (poi) => finds.findIndex((find) => find.house >= 0 && poi.sign && find.house === poi.sign.house && find.name && poi.name.startsWith(find.name.replace(/…$/, "")));
  const candidates = (kind) =>
    AT[kind]
      .flatMap((sort, rank) => pois.filter((poi) => sort.test(poi.sort) && within(poi.x, poi.z)).map((poi) => ({ poi, find: errand(poi), rank })))
      .map((one) => ({ ...one, score: away(one.poi.x, one.poi.z) + one.rank * 130 + (one.poi.name ? 0 : 60) - (one.find >= 0 ? 700 : 0) }))
      .sort((a, b) => a.score - b.score)
      .slice(0, 9);
  const wallOf = (poi, long = 3) => {
    if (poi.sign) {
      const wall = wallNear(poi.sign.x + poi.sign.nx * 0.4, poi.sign.z + poi.sign.nz * 0.4, 6, long);
      if (wall) return wall;
    }
    return wallNear(poi.x, poi.z, 26, long);
  };
  const open = (ax, az, bx, bz, r) => {
    const long = Math.hypot(bx - ax, bz - az);
    for (let d = 0; d <= long; d += 1.4) if (!free(ax + ((bx - ax) * d) / (long || 1), az + ((bz - az) * d) / (long || 1), r)) return false;
    return true;
  };

  // The supermarket: a round between places where something with long legs has room.
  for (const { poi, find } of candidates("shopper")) {
    const wall = wallOf(poi);
    if (!wall) continue;
    const [cx, cz] = [wall.x + wall.nx * 7, wall.z + wall.nz * 7];
    const spots = [];
    for (let i = 0; i < 90; i++) {
      const [a, r] = [hash(seed * 31 + i * 1.7) * 6.283, 3 + hash(seed * 57 + i * 2.3) * 21];
      const [x, z] = [cx + Math.sin(a) * r, cz + Math.cos(a) * r];
      if (Math.hypot(x, z) < reach * 0.9 && free(x, z, 2.7) && !waterAt(x, z) && spots.every((p) => Math.hypot(p[0] - x, p[1] - z) > 5)) spots.push([x, z]);
    }
    const walk = [];
    let at = spots.sort((a, b) => Math.hypot(a[0] - cx, a[1] - cz) - Math.hypot(b[0] - cx, b[1] - cz)).shift();
    while (at && walk.length < 9) {
      walk.push(at);
      const [ax, az] = at;
      const next = spots.filter((p) => open(ax, az, p[0], p[1], 1.9)).sort((a, b) => Math.hypot(a[0] - ax, a[1] - az) - Math.hypot(b[0] - ax, b[1] - az))[0];
      if (next) spots.splice(spots.indexOf(next), 1);
      at = next;
    }
    if (walk.length < 3) continue;
    offer({ kind: "shopper", name: poi.name, x: walk[0][0], z: walk[0][1], walk, find: find >= 0 && finds[find].thing === "jars" ? find : -1 }, find >= 0 ? 2 : 0);
    break;
  }

  // The petrol station: three pumps in a row beside the road.
  for (const { poi } of candidates("pump")) {
    let best = null;
    for (let i = 0; i < 140; i++) {
      const [a, r] = [i * 2.4, Math.sqrt(i / 140) * 21];
      const [x, z] = [poi.x + Math.sin(a) * r, poi.z + Math.cos(a) * r];
      if (houseAt(x, z) || !free(x, z, 2.4)) continue;
      const road = roadNear(x, z, 60);
      const [ux, uz] = road ? [road.ux, road.uz] : [1, 0];
      if (road && road.far < road.road.width / 2 + 2.6) continue;
      if (!free(x + ux * 2.6, z + uz * 2.6, 1.6) || !free(x - ux * 2.6, z - uz * 2.6, 1.6)) continue;
      best = { x, z, ux, uz };
      break;
    }
    if (!best) continue;
    offer({ kind: "pump", name: poi.name, ...best }, 1.4);
    break;
  }

  // The school: out along the street and back on the other side.
  const drives = roads.filter((road) => ["minor", "tertiary", "secondary", "primary", "service", "path"].includes(road.kind) && road.line.length > 3);
  for (const { poi, find } of candidates("trip")) {
    const wall = wallOf(poi);
    const from = wall ?? poi;
    const street = roadNear(from.x, from.z, 75, (road) => drives.includes(road));
    if (!street) continue;
    const line = trace(drives.filter((road) => road.kind !== "path" || road === street.road).map((road) => road.line), street.x, street.z, 70, reach * 0.9);
    if (!line) continue;
    const even = evenly(line, 2);
    let mid = 0;
    even.forEach((p, i) => {
      if (Math.hypot(p[0] - street.x, p[1] - street.z) < Math.hypot(even[mid][0] - street.x, even[mid][1] - street.z)) mid = i;
    });
    const some = even.slice(Math.max(0, mid - 26), mid + 27);
    if (some.length < 14) continue;
    offer({ kind: "trip", name: poi.name, x: street.x, z: street.z, path: some.flat() }, find >= 0 ? 2 : 0);
    break;
  }

  // The library: they sit on the edge of the roof like pigeons, or in front of it where the roof is too high.
  for (const { poi, find } of candidates("books")) {
    const wall = wallOf(poi, 4);
    if (!wall) continue;
    const { house } = wall;
    const high = house.ruin || house.eaves;
    offer({ kind: "books", name: poi.name, x: wall.x, z: wall.z, nx: wall.nx, nz: wall.nz, from: -Math.min(wall.u, 9), to: Math.min(wall.wide - wall.u, 9), y: high < 13.5 ? high : 0 }, find >= 0 ? 2 : 0);
    break;
  }

  // The cinema: a wall for the screen, and room in front of it for everybody who wants to see.
  for (const { poi, find, rank } of candidates("film")) {
    const near = wallOf(poi, 6.4);
    if (!near) continue;
    let best = null;
    for (const shift of [0, 3, -3, 6, -6]) {
      const u = Math.max(3.1, Math.min(near.wide - 3.1, near.u + shift));
      const [x, z] = [near.x - near.nz * (u - near.u), near.z + near.nx * (u - near.u)];
      const high = near.house.ruin || near.house.eaves;
      let room = 0;
      while (room < 13 && free(x + near.nx * (2.2 + room), z + near.nz * (2.2 + room), 2)) room += 1;
      if (room < 6 || high < 3.4) continue;
      const score = room - Math.abs(shift) * 0.4 + Math.min(8, high) * 0.4;
      if (!best || score > best.score) best = { score, x, z, room: room + 2, high };
    }
    if (!best) continue;
    offer({ kind: "film", name: poi.name, x: best.x, z: best.z, nx: near.nx, nz: near.nz, room: best.room, high: best.high, stage: rank > 0 }, find >= 0 ? 2 : 0);
    break;
  }

  // The museum, and whoever used to hang from its ceiling.
  for (const { poi, find } of candidates("bones")) {
    const house = houseAt(poi.x, poi.z);
    offer({ kind: "bones", name: poi.name, x: house?.x ?? poi.x, z: house?.z ?? poi.z }, find >= 0 ? 2 : 0.3);
    break;
  }

  // Any house of prayer. What the window looks like depends on whose it was.
  const holy = pois
    .filter((poi) => poi.kind === "worship" && within(poi.x, poi.z))
    .map((poi) => {
      const raised = churches.find((one) => one.name === poi.name);
      const house = houseAt(poi.x, poi.z);
      const [x, z] = raised ? [raised.x, raised.z] : [house?.x ?? poi.x, house?.z ?? poi.z];
      return { x, z, name: poi.name, glass: FAITHS[poi.sort] ?? "rose", faith: poi.sort, score: away(x, z) + (raised ? 0 : 80) - (errand(poi) >= 0 ? 700 : 0), errand: errand(poi) >= 0 };
    })
    .sort((a, b) => a.score - b.score)[0];
  if (holy) offer({ kind: "window", name: holy.name, x: holy.x, z: holy.z, glass: holy.glass, faith: holy.faith }, holy.errand ? 2 : 0.2);

  // Rails that run on for a while. Where there is no railway, a tram will do.
  for (const sort of ["rail", "transit"]) {
    const rails = roads.filter((road) => road.kind === sort && road.line.length > 3).map((road) => road.line);
    if (!rails.length) continue;
    const halts = pois.filter((poi) => /^(station|halt|train_station|railway)$/.test(poi.sort) && Math.hypot(poi.x, poi.z) < far);
    let best = null;
    for (const [x, z] of [[home.x, home.z], ...halts.map((poi) => [poi.x, poi.z])]) {
      const line = trace(rails, x, z, 900, reach * 0.97);
      if (!line) continue;
      const path = evenly(line, 4);
      const long = lengthOf(path);
      const near = Math.min(...path.map((p) => away(p[0], p[1])));
      if (long < 110 || near > 330) continue;
      // Where it stops: at the platform next to the name of the station.
      let halt = null;
      for (const poi of halts)
        path.forEach((p, i) => {
          const d = Math.hypot(p[0] - poi.x, p[1] - poi.z);
          if (d < 60 && (!halt || d < halt.d)) halt = { d, at: i * 4, name: poi.name };
        });
      const score = long / 300 - near / 120 + (halt ? 1.5 : 0);
      if (!best || score > best.score) best = { score, path, long, near, halt };
    }
    if (best) {
      const mid = best.path.reduce((a, b) => (away(b[0], b[1]) < away(a[0], a[1]) ? b : a));
      offer({ kind: "train", name: best.halt?.name ?? "", x: mid[0], z: mid[1], near: best.near, path: best.path.flat(), halt: best.halt ? best.halt.at : -1 }, 1.8);
      break;
    }
  }

  // Crossings: one on every corner between two streets.
  const crossings = [];
  for (const node of nodes
    .filter((one) => one.to.length > 2 && Math.hypot(one.x, one.z) < far && Math.hypot(one.x - gate.x, one.z - gate.z) > 16)
    .sort((a, b) => away(a.x, a.z) + (a.to.length > 3 ? -60 : 0) - away(b.x, b.z) - (b.to.length > 3 ? -60 : 0))) {
    if (crossings.length >= 5) break;
    if (crossings.some((one) => Math.hypot(one.x - node.x, one.z - node.z) < 60)) continue;
    const arms = node.to
      .map(([id]) => Math.atan2(nodes[id].x - node.x, nodes[id].z - node.z))
      .sort((a, b) => a - b)
      .filter((a, i, all) => !i || a - all[i - 1] > 0.35);
    if (arms.length < 3) continue;
    const wide = roadNear(node.x, node.z, 4)?.road.width ?? 6;
    const posts = [];
    arms.forEach((a, i) => {
      const b = arms[(i + 1) % arms.length] + (i === arms.length - 1 ? 6.28318 : 0);
      const half = (b - a) / 2;
      if (half < 0.35 || half > 2.4) return;
      const r = Math.min(9.5, (wide / 2 + 1.5) / Math.sin(Math.min(1.5708, half)));
      const [x, z] = [node.x + Math.sin(a + half) * r, node.z + Math.cos(a + half) * r];
      if (free(x, z, 0.55)) posts.push([x, z, a + half]);
    });
    if (posts.length > 1) crossings.push({ x: node.x, z: node.z, posts: posts.slice(0, 4) });
  }
  if (crossings.length) {
    const [first] = crossings;
    offer({ kind: "lights", name: streetOf(first.x, first.z, 30), x: first.x, z: first.z, crossings }, 0.35);
  }

  // Meadows and parks with enough room to lie down in.
  let field = null;
  for (const green of greens) {
    if (["wood", "sand", "ice", "rock", "cemetery", "wetland"].includes(green.kind) || Math.abs(areaOf(green.ring)) < 420) continue;
    const [x0, z0, x1, z1] = green.bounds;
    for (let i = 0; i < 26; i++) {
      const [x, z] = [x0 + (x1 - x0) * hash(i * 3.7 + seed), z0 + (z1 - z0) * hash(i * 9.1 + seed * 3)];
      if (!within(x, z) || !inside(green.ring, x, z) || waterAt(x, z)) continue;
      const edge = Math.min(24, distanceTo(green.ring, x, z));
      if (edge < 7 || !free(x, z, 7)) continue;
      const score = away(x, z) - edge * 5;
      if (!field || score < field.score) field = { score, x, z, r: Math.min(17, edge), kind: green.kind };
    }
  }
  // Out in the country everything is a meadow, even where the map says nothing about it.
  for (let i = 0; i < 160 && !field; i++) {
    const [a, r] = [i * 2.4 + seed * 6, 36 + i * 0.7];
    const [x, z] = [home.x + Math.sin(a) * r, home.z + Math.cos(a) * r];
    const road = roadNear(x, z, 14);
    if (within(x, z) && !waterAt(x, z) && free(x, z, 10) && !wallNear(x, z, 17) && !(road && road.far < road.road.width / 2 + 8)) field = { x, z, r: 12, kind: "meadow" };
  }
  if (field) offer({ kind: "cows", name: field.kind === "park" ? "the park" : "the meadow", x: field.x, z: field.z, r: field.r }, 0);

  // What somebody has to go to anyway comes first, then what is rare, then what lives close by. The rest is luck.
  // The letterbox does not count: there is one near every front door.
  let post = null;
  for (let i = 0; i < 150; i++) {
    const [a, r] = [i * 2.4, 6.5 + Math.sqrt(i / 150) * 17];
    const [x, z] = [gate.x + Math.sin(a) * r, gate.z + Math.cos(a) * r];
    if (!free(x, z, 0.75) || waterAt(x, z) || finds.some((find) => Math.hypot(find.x - x, find.z - z) < 3)) continue;
    const road = roadNear(x, z, 30);
    if (road && road.far < road.road.width / 2 + 0.5) continue;
    // Beside the street, where it belongs, and in front of the house rather than behind it.
    const score = Math.abs(r - 9) * 0.5 + (road ? Math.min(6, road.far - road.road.width / 2) * 0.35 : 3) - ((x - gate.x) * gate.nx + (z - gate.z) * gate.nz > 1 ? 3 : 0);
    if (!post || score < post.score) post = { score, x, z, yaw: road ? Math.atan2(road.x - x, road.z - z) : Math.atan2(gate.x - x, gate.z - z) };
  }
  const HIGH = new Set(["window", "bones"]);
  const ranked = list.map((den) => ({ den, score: den.bonus - den.near / 260 + hash(seed * 77 + den.kind.length * 3.1 + den.kind.charCodeAt(0)) * 0.5 })).sort((a, b) => b.score - a.score);
  const dens = [];
  for (const { den } of ranked) {
    if (dens.length >= MOST) break;
    if (dens.some((one) => HIGH.has(one.kind) === HIGH.has(den.kind) && one.kind !== "train" && den.kind !== "train" && Math.hypot(one.x - den.x, one.z - den.z) < 24)) continue;
    const { bonus, ...rest } = den;
    dens.push({ ...rest, place: den.name, street: streetOf(den.x, den.z, 120) });
  }
  if (post) {
    const { score, ...rest } = post;
    dens.push({ kind: "post", ...rest, ...letterboxAt(lat, lon), name: "", place: "", street: streetOf(post.x, post.z, 120), near: away(post.x, post.z) });
  }
  return dens.sort((a, b) => a.near - b.near);
}
