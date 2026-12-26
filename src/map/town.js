// Turns map tiles into a town: houses, streets, names, and the places worth diving for.
// Everything is in metres around the address: x is east, z is south.
import { areaOf, boundsOf, boxOf, centreOf, cutLine, cutRing, dice, distanceTo, Grid, hash, inside, nearestOn, tidy } from "./shape.js";
import { raiseChurches } from "./church.js";
import { findDens } from "./dens.js";
import { loadTile, metresAt, tilesAround, toWorld, ZOOM } from "./tiles.js";
import { frontOf } from "../world/rooms.js";

export const REACH = 600;
const LAYERS = ["building", "transportation", "transportation_name", "poi", "landcover", "landuse", "park", "water", "place", "housenumber"];

/** How far from the middle something worth diving for may lie. */
const FAR = REACH * 0.72;
/** What people of the floating village can use, and where it would be. */
export const WANTED = {
  school: { of: ["school", "college", "university"], thing: "bell", what: "the school bell", room: "the schoolroom", charm: 10 },
  pharmacy: { of: ["pharmacy", "chemist"], thing: "medicine", what: "a sealed medicine case", room: "the sick bay", charm: 10 },
  library: { of: ["library", "books"], thing: "books", what: "a watertight chest of books", room: "the reading room", charm: 9 },
  bakery: { of: ["bakery", "pastry", "confectionery"], thing: "tin", what: "a tin of flour, still dry", room: "the bakery", charm: 9 },
  music: { of: ["music", "musical_instrument", "theatre", "arts_centre"], thing: "case", what: "a violin in its case", room: "the dance floor", charm: 9 },
  cinema: { of: ["cinema"], thing: "projector", what: "a film projector", room: "the picture house", charm: 9 },
  station: { of: ["station", "train_station", "halt"], thing: "clock", what: "the station clock", room: "the harbour office", charm: 8 },
  worship: { of: ["place_of_worship"], thing: "candles", what: "a box of candles", room: "the night watch", charm: 7 },
  grocery: { of: ["supermarket", "grocery", "convenience", "greengrocer", "marketplace"], thing: "jars", what: "jars of dry seed", room: "the garden", charm: 7 },
  hospital: { of: ["hospital", "clinic", "doctors"], thing: "lamp", what: "a surgeon's lamp", room: "the sick bay", charm: 6 },
  post: { of: ["post_office"], thing: "letters", what: "a sack of letters, sealed in wax", room: "the post room", charm: 8 },
  toys: { of: ["toys"], thing: "toys", what: "a tin of toys", room: "the nursery", charm: 9 },
  cafe: { of: ["cafe", "restaurant", "fast_food", "bar", "pub", "ice_cream"], thing: "kettle", what: "a copper kettle", room: "the kitchen", charm: 5 },
  tools: { of: ["doityourself", "hardware", "car_repair", "bicycle", "car"], thing: "tools", what: "a box of tools", room: "the workshop", charm: 6 },
  lodging: { of: ["hotel", "hostel", "guest_house", "motel"], thing: "blankets", what: "a roll of dry blankets", room: "the sleeping raft", charm: 4 },
  museum: { of: ["museum", "gallery"], thing: "painting", what: "a small painting under glass", room: "the long gallery", charm: 7 },
};
/** What any house may still have in it. */
const anywhere = [
  { thing: "tools", what: "a box of tools", room: "the workshop" },
  { thing: "kettle", what: "a copper kettle", room: "the kitchen" },
  { thing: "books", what: "a watertight chest of books", room: "the reading room" },
  { thing: "blankets", what: "a roll of dry blankets", room: "the sleeping raft" },
  { thing: "case", what: "a violin in its case", room: "the dance floor" },
  { thing: "toys", what: "a tin of toys", room: "the nursery" },
  { thing: "jars", what: "jars of dry seed", room: "the garden" },
  { thing: "candles", what: "a box of candles", room: "the night watch" },
];
/** Six things in three rounds, each round further from home: [from, to] in metres. */
const bands = [
  [45, 135],
  [110, 230],
  [130, 260],
  [220, 390],
  [230, 420],
  [230, 420],
];

const widths = { motorway: 13, trunk: 12, primary: 10.5, secondary: 9, tertiary: 7.5, minor: 6, service: 3.6, track: 3, busway: 6, raceway: 9, path: 2.2, rail: 3, transit: 3 };
const drives = new Set(["motorway", "trunk", "primary", "secondary", "tertiary", "minor", "busway"]);
const kindOf = (props) => {
  const words = [props.subclass, props.class];
  for (const word of words) for (const [kind, want] of Object.entries(WANTED)) if (want.of.includes(word)) return kind;
  return "";
};
/** "St. Mary's Church / Community Hall" fits no sign and no gauge. */
const shorter = (name) => {
  if (name.length <= 26) return name;
  const cut = name.split(/\s*(?:[,/|(;]|\s[-–—]\s)\s*/)[0];
  if (cut.length >= 4 && cut.length <= 34) return cut;
  return name.length <= 34 ? name : `${name.slice(0, 32).replace(/\s+\S*$/, "")}…`;
};
const nameOf = (props) => String(props.name ?? props["name:latin"] ?? props.name_en ?? "").trim();

/** What goes on a number plate. Of a list, or of more than fits, only the first number: "1055-1057" hangs there as "1055". */
const plateText = (text) => {
  const whole = String(text ?? "").split(/[;,]/)[0].trim();
  const short = whole.length > 7 ? whole.split(/[-–/ ]/)[0] : whole;
  return short.length < 8 && /\p{N}/u.test(short) ? short : "";
};

/** Rough guess of the storeys where the map does not know the height. */
function guessHeight(area, density, roll) {
  if (area < 28) return 2.5 + roll * 0.5;
  if (area > 1800) return 6 + roll * 7;
  if (density < 0.24) return area < 380 ? 3.1 + (roll > 0.42 ? 2.9 : 0) + roll * 0.4 : 5 + roll * 5;
  return (2 + Math.floor(roll * 3.6) + (density > 0.4 ? 1 : 0)) * 3.15 + 0.6;
}

/** For a house with no free spot anywhere around it: the chain ends on its roof, well away from the edge. */
export function onRoof({ ring, holes, bounds: [x0, z0, x1, z1], x, z }) {
  const roomAt = (x, z) => (inside(ring, x, z) && !holes.some((hole) => inside(hole, x, z)) ? Math.min(...[ring, ...holes].map((one) => distanceTo(one, x, z))) : -1);
  let best = { x, z, room: roomAt(x, z) };
  for (let i = 1; i < 12; i++) for (let j = 1; j < 12; j++) {
    const at = { x: x0 + ((x1 - x0) * i) / 12, z: z0 + ((z1 - z0) * j) / 12 };
    const room = roomAt(at.x, at.z);
    if (room > best.room + 0.3) best = { ...at, room };
  }
  return { score: 0, x: best.x, z: best.z, nx: 0, nz: 1, wx: best.x, wz: best.z - Math.max(1.5, Math.min(3, best.room + 0.5)), roof: true };
}

/** The ground some animals keep free of cars and lamps: [x, z, radius]. */
function roomFor(dens) {
  const list = [];
  for (const den of dens) {
    if (den.kind === "pump") for (const k of [-2.6, 0, 2.6]) list.push([den.x + den.ux * k, den.z + den.uz * k, 3.4]);
    else if (den.kind === "film") for (let d = 2; d < den.room; d += 3) list.push([den.x + den.nx * d, den.z + den.nz * d, 4]);
    else if (den.kind === "lights") for (const { posts } of den.crossings) for (const [x, z] of posts) list.push([x, z, 1.6]);
    else if (den.kind === "cows") list.push([den.x, den.z, den.r]);
    else if (den.kind === "shopper") for (const [x, z] of den.walk) list.push([x, z, 3]);
    else if (den.kind === "post") list.push([den.x, den.z, 2.4]);
    else if (den.kind === "train") for (let i = 0; i < den.path.length; i += 2) list.push([den.path[i], den.path[i + 1], 2.5]);
  }
  return list;
}

export function buildTown(tiles, { lat, lon, number }) {
  const [ox, oy] = toWorld(lat, lon);
  const scale = metresAt(lat);
  const n = 2 ** ZOOM;
  const buildings = [];
  const roads = [];
  const named = [];
  const pois = [];
  const greens = [];
  const waters = [];
  const numbers = [];
  const places = [];
  const outlines = [];
  const seen = new Set();

  for (const { tile, layers } of tiles) {
    const local = (extent) => {
      const k = scale / (n * extent);
      const bx = (tile.left / n - ox) * scale;
      const bz = (tile.y / n - oy) * scale;
      return (points) => {
        const out = new Array(points.length);
        for (let i = 0; i < points.length; i += 2) {
          out[i] = bx + points[i] * k;
          out[i + 1] = bz + points[i + 1] * k;
        }
        return out;
      };
    };
    const edge = (extent) => {
      const make = local(extent);
      const [x0, z0, x1, z1] = make([0, 0, extent, extent]);
      return { make, x0, z0, x1, z1 };
    };
    const near = ([x0, z0, x1, z1], more = 0) => x0 < REACH + more && x1 > -REACH - more && z0 < REACH + more && z1 > -REACH - more;

    const houses = layers.building;
    if (houses) {
      const { make, x0, z0, x1, z1 } = edge(houses.extent);
      for (const { type, props, parts } of houses.features) {
        if (type !== 3) continue;
        if (props.hide_3d) {
          // Drawn as separate parts; the outline still tells which parts belong together.
          for (const part of parts) if (part.length >= 6 && areaOf(part) > 0) outlines.push(make(part));
          continue;
        }
        let last = null;
        for (const part of parts) {
          if (part.length < 6) continue;
          const size = areaOf(part);
          const whole = make(part);
          if (size < 0) {
            // A courtyard belongs to the house before it.
            if (last) {
              const hole = tidy(cutRing(whole, x0, z0, x1, z1));
              if (hole.length >= 6 && Math.abs(areaOf(hole)) > 6) last.holes.push(hole);
            }
            continue;
          }
          last = null;
          if (!near(boundsOf(whole))) continue;
          const ring = tidy(cutRing(whole, x0, z0, x1, z1));
          if (ring.length < 6) continue;
          const area = areaOf(ring);
          if (area < 5) continue;
          const known = props.render_height !== undefined && props.render_height !== 5 && props.render_height > 0;
          last = {
            ring,
            holes: [],
            area,
            known,
            height: known ? props.render_height : 0,
            base: props.render_min_height > 0 && known ? Math.min(props.render_min_height, props.render_height - 1) : 0,
            edge: [x0, z0, x1, z1],
          };
          buildings.push(last);
        }
      }
    }

    for (const name of ["transportation", "transportation_name"]) {
      const layer = layers[name];
      if (!layer) continue;
      const { make, x0, z0, x1, z1 } = edge(layer.extent);
      for (const { type, props, parts } of layer.features) {
        if (type !== 2) continue;
        const kind = String(props.class ?? "").replace("_construction", "");
        if (!(kind in widths) || props.brunnel === "tunnel" || props.subclass === "subway" || props.subclass === "corridor" || props.subclass === "platform") continue;
        for (const part of parts)
          for (const line of cutLine(make(part), x0, z0, x1, z1)) {
            if (line.length < 4 || !near(boundsOf(line))) continue;
            if (name === "transportation") roads.push({ kind, line, width: widths[kind], steps: props.subclass === "steps" });
            else if (nameOf(props)) named.push({ kind, line, name: nameOf(props) });
          }
      }
    }

    for (const [name, list] of [
      ["landcover", greens],
      ["park", greens],
      ["landuse", greens],
      ["water", waters],
    ]) {
      const layer = layers[name];
      if (!layer) continue;
      const { make, x0, z0, x1, z1 } = edge(layer.extent);
      for (const { type, props, parts } of layer.features) {
        if (type !== 3) continue;
        const kind = String(props.class ?? name);
        if (name === "landuse" && !["cemetery", "pitch", "playground"].includes(kind)) continue;
        if (name === "water" && (props.brunnel === "tunnel" || kind === "swimming_pool")) continue;
        let last = null;
        for (const part of parts) {
          const ring = cutRing(make(part), x0, z0, x1, z1);
          // An island in the water before it.
          if (areaOf(part) < 0) {
            if (last && ring.length >= 6) last.holes.push(ring);
            continue;
          }
          last = null;
          if (ring.length >= 6 && near(boundsOf(ring))) list.push((last = { kind, ring, holes: [], bounds: boundsOf(ring) }));
        }
      }
    }

    const spots = layers.poi;
    if (spots) {
      const { make } = edge(spots.extent);
      for (const { type, props, parts } of spots.features) {
        if (type !== 1 || !parts[0]) continue;
        const [x, z] = make(parts[0]);
        if (Math.hypot(x, z) > REACH) continue;
        const name = nameOf(props);
        const key = `${name || props.subclass}|${Math.round(x / 3)}|${Math.round(z / 3)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        pois.push({ x, z, name, sort: String(props.subclass ?? props.class ?? ""), kind: kindOf(props), rank: props.rank ?? 99 });
      }
    }
    const plates = layers.housenumber;
    if (plates) {
      const { make } = edge(plates.extent);
      for (const { props, parts } of plates.features) {
        const text = plateText(props.housenumber);
        if (!text) continue;
        for (const part of parts) {
          const [x, z] = make(part);
          if (Math.hypot(x, z) < 260) numbers.push({ x, z, text });
        }
      }
    }
    const settled = layers.place;
    if (settled) {
      const { make } = edge(settled.extent);
      for (const { props, parts } of settled.features) {
        if (!parts[0] || !nameOf(props)) continue;
        const [x, z] = make(parts[0]);
        places.push({ x, z, name: nameOf(props), kind: String(props.class) });
      }
    }
  }

  // How closely built is it here? Decides how tall the unknown houses are.
  const cell = 90;
  const built = new Map();
  for (const house of buildings) {
    [house.x, house.z] = centreOf(house.ring);
    const key = `${Math.round(house.x / cell)},${Math.round(house.z / cell)}`;
    built.set(key, (built.get(key) ?? 0) + house.area);
  }
  const densityAt = (x, z) => {
    let sum = 0;
    const i = Math.round(x / cell);
    const j = Math.round(z / cell);
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) sum += built.get(`${i + a},${j + b}`) ?? 0;
    return sum / (9 * cell * cell);
  };
  // Pitched roofs are rare from Morocco to India.
  const flatCountry = lat > 8 && lat < 37.5 && lon > -18 && lon < 90;
  const grid = new Grid(24);
  buildings.forEach((house, id) => {
    house.id = id;
    house.seed = hash(Math.round(house.x * 1.7) + Math.round(house.z * 2.3) * 0.731 + house.area * 0.013);
    house.density = densityAt(house.x, house.z);
    const roll = hash(house.seed * 91.7 + 3.1);
    if (!house.known) house.height = guessHeight(house.area, house.density, roll);
    house.bounds = boundsOf(house.ring);
    const box = boxOf(house.ring);
    house.box = box;
    const [a, b, c, d] = house.edge;
    const cut = house.bounds[0] <= a + 0.05 || house.bounds[1] <= b + 0.05 || house.bounds[2] >= c - 0.05 || house.bounds[3] >= d - 0.05;
    const square = box ? house.area / box.area : 0;
    const pitched = !cut && box && !house.holes.length && !house.base && square > 0.7 && box.hw > 1.9 && box.hw < 8.5 && house.area > 26 && house.height < 14.5 && hash(house.seed * 13.7) > (flatCountry ? 0.86 : house.density > 0.42 ? 0.42 : 0.07);
    house.roof = pitched ? (hash(house.seed * 5.3) > 0.68 && box.hl > box.hw * 1.15 ? "hip" : "gable") : "flat";
    if (pitched) {
      house.slope = Math.tan(((30 + hash(house.seed * 7.7) * 14) * Math.PI) / 180);
      // A known height is the ridge; the eaves are lower.
      house.eaves = house.known ? Math.max(2.3, house.height - box.hw * house.slope) : house.height;
      house.top = house.eaves + box.hw * house.slope;
    } else {
      house.eaves = house.height;
      house.top = house.height;
    }
    // A very low house has low rooms: without that it would have neither a door nor a window.
    house.floor = Math.min(2.85 + hash(house.seed * 23.3) * 0.55, Math.max(2.2, house.eaves + 0.2));
    // Three centuries of salt water: some have lost their upper floors.
    const worn = hash(house.seed * 41.9);
    house.ruin = !pitched && !house.base && house.height > 6.5 && worn < 0.24 ? house.height * (0.5 + hash(house.seed * 3.9) * 0.32) : 0;
    house.decay = 0.15 + hash(house.seed * 17.1) * 0.75;
    grid.add(house, ...house.bounds);
  });
  const houseAt = (x, z) => {
    for (const house of grid.near(x, z)) if (inside(house.ring, x, z) && !house.holes.some((hole) => inside(hole, x, z))) return house;
    return null;
  };

  const churches = raiseChurches({ pois, buildings, grid, outlines, houseAt });

  // Your house: the one under the address, or the closest real house to it.
  let home = houseAt(0, 0);
  if (!home || home.area > 6000) {
    let best = Infinity;
    for (const house of grid.near(0, 0, 160)) {
      if (house.area < 30) continue;
      const far = distanceTo(house.ring, 0, 0) + (house.area > 2500 ? 40 : 0) + (house.area < 45 ? 15 : 0);
      if (far < best) {
        best = far;
        home = house;
      }
    }
  }
  if (!home) {
    const ring = [-4, -5.5, 4, -5.5, 4, 5.5, -4, 5.5];
    home = { ring, holes: [], area: 88, known: false, height: 5.6, base: 0, x: 0, z: 0, seed: 0.37, density: 0, bounds: boundsOf(ring), box: boxOf(ring), roof: "gable", slope: 0.8, eaves: 5.6, top: 8.8, floor: 2.8, ruin: 0, decay: 0.3, edge: [-1e4, -1e4, 1e4, 1e4], id: buildings.length, invented: true };
    buildings.push(home);
    grid.add(home, ...home.bounds);
  }
  home.home = true;
  home.ruin = 0;
  home.decay = 0.34;

  // Streets, their names, and a net of lines that something large can swim along.
  const walls = new Grid(24);
  const lanes = new Grid(40);
  for (const road of roads) for (let i = 0; i + 3 < road.line.length; i += 2) lanes.add({ road, i }, Math.min(road.line[i], road.line[i + 2]), Math.min(road.line[i + 1], road.line[i + 3]), Math.max(road.line[i], road.line[i + 2]), Math.max(road.line[i + 1], road.line[i + 3]));
  const roadNear = (x, z, r, want = (road) => drives.has(road.kind)) => {
    let best = null;
    for (const { road, i } of lanes.near(x, z, r)) {
      if (!want(road)) continue;
      const hit = nearestOn(road.line[i], road.line[i + 1], road.line[i + 2], road.line[i + 3], x, z);
      if (hit.far <= r && (!best || hit.far < best.far)) {
        const dx = road.line[i + 2] - road.line[i];
        const dz = road.line[i + 3] - road.line[i + 1];
        const long = Math.hypot(dx, dz) || 1;
        best = { ...hit, road, ux: dx / long, uz: dz / long };
      }
    }
    return best;
  };
  /** Whether a road, with its pavement, covers this place. The nearest road is not always the one that does. */
  const pavedAt = (x, z, extra = 0) => {
    for (const { road, i } of lanes.near(x, z, 14)) {
      const bare = ["path", "track", "service", "rail", "transit", "motorway"].includes(road.kind);
      if (nearestOn(road.line[i], road.line[i + 1], road.line[i + 2], road.line[i + 3], x, z).far < road.width / 2 + (bare ? 0 : 2.1) + extra) return true;
    }
    return false;
  };
  // The names of tunnels do not belong to the streets above them.
  const open = named.filter(({ line }) => {
    let hits = 0;
    let all = 0;
    for (let i = 0; i + 3 < line.length; i += 2) {
      all++;
      if (roadNear((line[i] + line[i + 2]) / 2, (line[i + 1] + line[i + 3]) / 2, 5, () => true)) hits++;
    }
    return hits * 2 >= all;
  });
  named.length = 0;
  named.push(...open);
  const streetOf = (x, z, r = 90) => {
    let best = null;
    for (const street of named)
      for (let i = 0; i + 3 < street.line.length; i += 2) {
        const hit = nearestOn(street.line[i], street.line[i + 1], street.line[i + 2], street.line[i + 3], x, z);
        const far = hit.far + (street.kind === "path" || street.kind === "service" ? 12 : 0);
        if (far < r && (!best || far < best.far)) best = { name: street.name, far };
      }
    return best?.name ?? "";
  };

  /** A free piece of wall close to a point: where a sign hangs or a door is. */
  const wallNear = (x, z, r = 22, long = 2.6) => {
    let best = null;
    for (const house of grid.near(x, z, r)) {
      if (house.base > 2) continue;
      const ring = house.ring;
      for (let i = 0; i < ring.length; i += 2) {
        const j = (i + 2) % ring.length;
        const dx = ring[j] - ring[i];
        const dz = ring[j + 1] - ring[i + 1];
        const wide = Math.hypot(dx, dz);
        if (wide < long) continue;
        const hit = nearestOn(ring[i], ring[i + 1], ring[j], ring[j + 1], x, z);
        if (hit.far > r) continue;
        const nx = dz / wide;
        const nz = -dx / wide;
        const slack = Math.min(0.5, 1.6 / wide);
        const t = Math.max(slack, Math.min(1 - slack, hit.t));
        const px = ring[i] + dx * t;
        const pz = ring[i + 1] + dz * t;
        if (houseAt(px + nx * 1.6, pz + nz * 1.6)) continue;
        const street = roadNear(px + nx * 5, pz + nz * 5, 26);
        const score = hit.far + (street ? street.far * 0.35 : 11) + (houseAt(x, z) && houseAt(x, z) !== house ? 14 : 0);
        if (!best || score < best.score) best = { score, x: px, z: pz, nx, nz, wide, house, u: t * wide };
      }
    }
    return best;
  };

  const signs = [];
  const used = new Set();
  const taken = new Grid(12);
  const worth = (poi) => (poi.kind ? 0 : 30) + Math.hypot(poi.x, poi.z) * 0.12 + (poi.rank ?? 99) * 0.05;
  const skip = /parking|bollard|gate|waste|bench|information|artwork|charging|recycling|entrance|atm|toilets|shelter|post_box|picnic|fountain|pitch|table_tennis|bus_stop|tram_stop|subway|garden|park$|playground|viewpoint|office$|company|association|telephone|drinking/;
  // Every distance keeps a few signs for the places worth diving for, or the streets next door would use them all up.
  const early = new Set();
  for (const [from, to] of [[0, 140], [140, 250], [250, FAR]]) {
    const kinds = {};
    const here = pois.filter((one) => one.name && one.kind && Math.hypot(one.x, one.z) >= from && Math.hypot(one.x, one.z) < to).sort((a, b) => WANTED[b.kind].charm - WANTED[a.kind].charm || worth(a) - worth(b));
    let n = 0;
    for (const poi of here) {
      if ((kinds[poi.kind] = (kinds[poi.kind] ?? 0) + 1) > 2) continue;
      early.add(poi);
      if (++n >= 12) break;
    }
  }
  for (const poi of pois.filter((one) => one.name).sort((a, b) => early.has(b) - early.has(a) || worth(a) - worth(b))) {
    if (signs.length >= 110) break;
    if (skip.test(poi.sort) && !poi.kind) continue;
    if (used.has(poi.name.toLowerCase())) continue;
    const wall = wallNear(poi.x, poi.z, 26, 3);
    if (!wall) continue;
    if ([...taken.near(wall.x, wall.z, 4)].some((one) => Math.hypot(one.x - wall.x, one.z - wall.z) < 5.5)) continue;
    used.add(poi.name.toLowerCase());
    const sign = { name: poi.name, sort: poi.sort, kind: poi.kind, x: wall.x, z: wall.z, nx: wall.nx, nz: wall.nz, wide: Math.min(wall.wide - 0.6, 5.2), y: Math.min(3.5, wall.house.eaves - 0.55), house: wall.house.id };
    if (sign.y < 1.9) continue;
    poi.sign = sign;
    signs.push(sign);
    taken.add(sign, wall.x, wall.z, wall.x, wall.z);
  }

  const corners = [];
  const cornerSeen = new Map();
  for (const street of named) {
    if (street.kind === "path" || street.kind === "rail" || street.kind === "transit") continue;
    for (let i = 0; i + 3 < street.line.length; i += 2) {
      const dx = street.line[i + 2] - street.line[i];
      const dz = street.line[i + 3] - street.line[i + 1];
      const long = Math.hypot(dx, dz);
      if (long < 6) continue;
      for (let d = 4; d < long; d += 70) {
        const x = street.line[i] + (dx / long) * d;
        const z = street.line[i + 1] + (dz / long) * d;
        if (Math.hypot(x, z) > REACH * 0.92) continue;
        const before = cornerSeen.get(street.name) ?? [];
        if (before.some(([a, b]) => Math.hypot(a - x, b - z) < 62)) continue;
        const side = (widths[street.kind] ?? 6) / 2 + 1.1;
        for (const s of [1, -1]) {
          const px = x + (-dz / long) * side * s;
          const pz = z + (dx / long) * side * s;
          if (houseAt(px, pz) || houseAt(px + (dx / long) * 0.8, pz + (dz / long) * 0.8)) continue;
          corners.push({ name: street.name, x: px, z: pz, ux: dx / long, uz: dz / long, far: Math.hypot(x, z) });
          before.push([x, z]);
          cornerSeen.set(street.name, before);
          break;
        }
      }
    }
  }
  corners.sort((a, b) => a.far - b.far);
  corners.length = Math.min(corners.length, 120);

  // Things on the street, where the map says they are or where they would have been.
  const roll = dice(hash(lat * 53.1 + lon * 17.9));
  const things = { lamps: [], cars: [], buses: [], bins: [], posts: [], bikes: [], trees: [], stops: [] };
  const free = (x, z, r) => {
    for (const house of grid.near(x, z, r)) if (inside(house.ring, x, z) || distanceTo(house.ring, x, z) < r) return false;
    return true;
  };
  const parked = new Grid(16);
  const clear = (x, z, r) => {
    for (const one of parked.near(x, z, r + 6)) if (Math.hypot(one.x - x, one.z - z) < r + one.r) return false;
    return true;
  };
  const put = (list, item, r) => {
    list.push(item);
    parked.add({ x: item.x, z: item.z, r }, item.x, item.z, item.x, item.z);
  };
  for (const poi of pois) {
    if (poi.sort === "bus_stop" || poi.sort === "tram_stop") {
      const lane = roadNear(poi.x, poi.z, 24);
      if (!lane) continue;
      const side = Math.sign((poi.x - lane.x) * -lane.uz + (poi.z - lane.z) * lane.ux) || 1;
      const off = lane.road.width / 2 + 1.3;
      const sx = lane.x - lane.uz * off * side;
      const sz = lane.z + lane.ux * off * side;
      if (things.stops.length < 40 && free(sx, sz, 0.6)) put(things.stops, { x: sx, z: sz, yaw: Math.atan2(lane.ux, lane.uz), seed: roll(), name: poi.name }, 1);
      const bx = lane.x - lane.uz * (lane.road.width / 2 - 1.6) * side;
      const bz = lane.z + lane.ux * (lane.road.width / 2 - 1.6) * side;
      if (things.buses.length < 7 && Math.hypot(bx, bz) > 45 && roll() < 0.45 && free(bx, bz, 1.9) && free(bx + lane.ux * 5, bz + lane.uz * 5, 1.6) && free(bx - lane.ux * 5, bz - lane.uz * 5, 1.6) && clear(bx, bz, 9)) put(things.buses, { x: bx, z: bz, yaw: Math.atan2(lane.ux, lane.uz) + (roll() - 0.5) * 0.24, seed: roll() }, 7);
    } else if (/waste_basket/.test(poi.sort) && things.bins.length < 260) put(things.bins, { x: poi.x, z: poi.z, yaw: roll() * 6.3, seed: roll() }, 0.4);
    else if (/post_box/.test(poi.sort)) put(things.posts, { x: poi.x, z: poi.z, yaw: roll() * 6.3, seed: roll() }, 0.4);
    else if (/bicycle_parking/.test(poi.sort) && things.bikes.length < 260 && free(poi.x, poi.z, 0.4)) for (let k = 0; k < 2; k++) put(things.bikes, { x: poi.x + (roll() - 0.5) * 2, z: poi.z + (roll() - 0.5) * 2, yaw: roll() * 6.3, seed: roll() }, 0.5);
  }
  // The streets around your house first, because there is a limit to how many cars are worth keeping.
  const nearness = ({ line }) => {
    let best = Infinity;
    for (let i = 0; i < line.length; i += 2) best = Math.min(best, line[i] ** 2 + line[i + 1] ** 2);
    return best;
  };
  const outward = roads.map((road) => [nearness(road), road]).sort((a, b) => a[0] - b[0]);
  for (const [, road] of outward) {
    if (!drives.has(road.kind) && road.kind !== "service") continue;
    let lampAt = 6 + roll() * 20;
    let carAt = 4 + roll() * 14;
    let run = 0;
    let side = roll() < 0.5 ? 1 : -1;
    for (let i = 0; i + 3 < road.line.length; i += 2) {
      const ax = road.line[i];
      const az = road.line[i + 1];
      const dx = road.line[i + 2] - ax;
      const dz = road.line[i + 3] - az;
      const long = Math.hypot(dx, dz);
      if (!long) continue;
      const ux = dx / long;
      const uz = dz / long;
      while (road.kind !== "service" && lampAt < run + long) {
        const d = lampAt - run;
        const off = (road.width / 2 + 0.75) * side;
        const x = ax + ux * d - uz * off;
        const z = az + uz * d + ux * off;
        if (free(x, z, 0.35) && clear(x, z, 0.4)) put(things.lamps, { x, z, yaw: Math.atan2(uz * side, -ux * side), seed: roll() }, 0.3);
        side = -side;
        lampAt += 26 + roll() * 9;
      }
      while (carAt < run + long) {
        const d = carAt - run;
        const s = roll() < 0.5 ? 1 : -1;
        const stray = roll() < 0.13;
        const off = stray ? (roll() - 0.5) * road.width * 0.5 : (road.width / 2 - 1.05) * s;
        const x = ax + ux * d - uz * off;
        const z = az + uz * d + ux * off;
        const yaw = Math.atan2(ux, uz) + (s > 0 ? 0 : Math.PI) + (stray ? (roll() - 0.5) * 2.4 : (roll() - 0.5) * 0.16);
        if (things.cars.length < 900 && free(x, z, 1.15) && free(x + ux * 1.7, z + uz * 1.7, 0.9) && free(x - ux * 1.7, z - uz * 1.7, 0.9) && clear(x, z, 2.2)) put(things.cars, { x, z, yaw, seed: roll() }, 2.2);
        carAt += 7 + roll() * roll() * 60 + (road.kind === "motorway" || road.kind === "trunk" ? 25 : 0);
      }
      run += long;
    }
  }
  // The spot in front of your house where the chain of the buoy comes down.
  let gate = null;
  for (const [out, clear, long] of [[4.6, 2.3, 2.6], [3.4, 1.7, 1.8], [6.5, 2.2, 1.2], [9, 2, 1]]) {
    for (let i = 0; i < home.ring.length; i += 2) {
      const j = (i + 2) % home.ring.length;
      const dx = home.ring[j] - home.ring[i];
      const dz = home.ring[j + 1] - home.ring[i + 1];
      const wide = Math.hypot(dx, dz);
      if (wide < long) continue;
      const nx = dz / wide;
      const nz = -dx / wide;
      for (const t of wide > 14 ? [0.5, 0.25, 0.75] : [0.5]) {
        const wx = home.ring[i] + dx * t;
        const wz = home.ring[i + 1] + dz * t;
        const x = wx + nx * out;
        const z = wz + nz * out;
        if (!free(x, z, clear)) continue;
        const street = roadNear(x, z, 60);
        const score = (street ? street.far : 70) + Math.hypot(wx, wz) * 0.35 - Math.min(wide, 9) * 0.6;
        if (!gate || score < gate.score) gate = { score, x, z, nx, nz, wx, wz };
      }
    }
    if (gate) break;
  }
  if (!gate) gate = onRoof(home);
  // Where the front door is, if there is one.
  gate.front = gate.roof || home.holy ? null : frontOf(home, gate);
  const doorstep = gate.front ?? { x: gate.wx, z: gate.wz };

  let plates = [];
  for (const one of numbers.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))) {
    if (plates.length >= 240) break;
    const wall = wallNear(one.x, one.z, 14, 1.6);
    if (!wall) continue;
    // Two numbers on one another can't be read. The one closer to your door stays.
    if (plates.some((old) => Math.hypot(old.x - wall.x, old.z - wall.z) < (old.text === one.text ? 5 : 1.1))) continue;
    plates.push({ text: one.text, x: wall.x, z: wall.z, nx: wall.nx, nz: wall.nz, y: 2.15, home: wall.house === home });
  }
  // Your own number hangs at your own front door: the one from the address, or else the one the map has for this house.
  const own = plateText(number) || plates.find((one) => one.home)?.text;
  if (gate.front && own) {
    const { x, z } = gate.front;
    const lamp = Math.min(2.12, home.floor * 0.8) + 0.34;
    // Beside the lamp, or beside the door itself where the roof is low or the sign of a shop hangs.
    const free = home.eaves > lamp + 0.4 && !signs.some((one) => Math.hypot(one.x - x, one.z - z) < one.wide / 2 + 1.1 && one.y - lamp < 0.8);
    plates = plates.filter((one) => !(one.home && one.text === own) && Math.hypot(one.x - x, one.z - z) > 2.2);
    plates.unshift({ text: own, x, z, nx: gate.nx, nz: gate.nz, y: free ? lamp : 1.7, from: free ? 0.17 : 0.66 });
  }
  for (const name of ["cars", "bikes", "bins"]) things[name] = things[name].filter((one) => Math.hypot(one.x - gate.x, one.z - gate.z) > 5);

  for (const list of [things.lamps, things.cars]) list.sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));

  const greenGrid = new Grid(48);
  for (const green of greens) greenGrid.add(green, ...green.bounds);
  const greenAt = (x, z) => {
    let found = null;
    for (const green of greenGrid.near(x, z)) if (green.kind !== "sand" && green.kind !== "ice" && inside(green.ring, x, z)) found = green.kind === "wood" ? green : (found ?? green);
    return found;
  };

  const waterGrid = new Grid(48);
  for (const water of waters) waterGrid.add(water, ...water.bounds);
  const waterAt = (x, z) => {
    for (const water of waterGrid.near(x, z)) if (inside(water.ring, x, z) && !water.holes.some((hole) => inside(hole, x, z))) return water;
    return null;
  };

  // The net of streets.
  const nodes = [];
  const byPlace = new Map();
  const nodeAt = (x, z) => {
    const i = Math.round(x / 2.5);
    const j = Math.round(z / 2.5);
    for (let a = -1; a <= 1; a++)
      for (let b = -1; b <= 1; b++) {
        const id = byPlace.get(`${i + a},${j + b}`);
        if (id !== undefined && Math.hypot(nodes[id].x - x, nodes[id].z - z) < 2.6) return id;
      }
    nodes.push({ x, z, to: [] });
    byPlace.set(`${i},${j}`, nodes.length - 1);
    return nodes.length - 1;
  };
  for (const road of roads) {
    if (!drives.has(road.kind)) continue;
    let from = -1;
    for (let i = 0; i < road.line.length; i += 2) {
      const id = nodeAt(road.line[i], road.line[i + 1]);
      if (from >= 0 && from !== id) {
        const far = Math.hypot(nodes[from].x - nodes[id].x, nodes[from].z - nodes[id].z);
        nodes[from].to.push([id, far]);
        nodes[id].to.push([from, far]);
      }
      from = id;
    }
  }

  // Six places to look for, further and further from home.
  const [hx, hz] = [home.x, home.z];
  const finds = [];
  const rooms = new Set();
  const names = new Set();
  const candidates = pois
    .filter((poi) => poi.name && poi.kind && poi.sign && poi.sign.house !== home.id && Math.hypot(poi.sign.x, poi.sign.z) < FAR)
    .map((poi) => ({ poi, name: shorter(poi.name), x: poi.sign.x, z: poi.sign.z, far: Math.hypot(poi.sign.x - hx, poi.sign.z - hz) }));
  const roundOf = (i) => (i < 1 ? 0 : i < 3 ? 1 : 2);
  /** Not on top of each other, and those of one round not at opposite ends of the town. */
  const crowded = (x, z) => finds.some((find) => Math.hypot(find.x - x, find.z - z) < 48);
  const stray = (x, z, i) => {
    const far = finds.filter((find) => find.round === roundOf(i)).map((find) => Math.hypot(find.x - x, find.z - z));
    return far.length ? Math.max(0, Math.min(...far) - 150) / 26 + Math.max(0, Math.max(...far) - 260) / 40 : 0;
  };
  /** Houses with a wall to stand by, the big ones first. */
  const plain = buildings
    .filter((house) => house !== home && house.area > 45 && house.base < 2 && Math.hypot(house.x, house.z) < FAR)
    .map((house) => ({ house, far: Math.hypot(house.x - hx, house.z - hz) }))
    .sort((a, b) => b.house.area / 400 - a.house.area / 400 || a.far - b.far);
  const called = (list, street) => list.map((one) => (street ? `${one} on ${street}` : one)).find((one) => !names.has(one)) ?? `${list[0]}, number ${finds.length + 1}`;
  bands.forEach(([from, to], i) => {
    let best = null;
    for (const widen of [0, 45]) {
      for (const one of candidates) {
        const want = WANTED[one.poi.kind];
        if (rooms.has(want.room) || names.has(one.name) || one.far < Math.max(38, from - widen) || one.far > to + widen || crowded(one.x, one.z)) continue;
        const score = want.charm - Math.abs(one.far - (from + to) / 2) / (to - from) - stray(one.x, one.z, i);
        if (!best || score > best.score) best = { score, one, want };
      }
      if (best) break;
    }
    let find = null;
    if (best) {
      const { one, want } = best;
      const { sign } = one.poi;
      find = { kind: one.poi.kind, name: one.name, thing: want.thing, what: want.what, room: want.room, x: sign.x + sign.nx * 1.5, z: sign.z + sign.nz * 1.5, nx: sign.nx, nz: sign.nz, street: streetOf(sign.x, sign.z), house: sign.house };
    } else {
      // Nothing with a name out there: a house on some street, or the open field.
      const spare = anywhere.find((one) => !rooms.has(one.room)) ?? anywhere[0];
      for (const widen of [1, 1.35]) {
        for (const { house, far } of plain) {
          if (find || far < from / widen || far > to * widen || crowded(house.x, house.z) || stray(house.x, house.z, i) > 3) continue;
          const wall = wallNear(house.x, house.z, 40, 2.6);
          if (!wall) continue;
          const street = streetOf(house.x, house.z, 140);
          find = { kind: "house", name: called(["The big house", "The old house", "The quiet house", "The last house"], shorter(street)), ...spare, x: wall.x + wall.nx * 1.5, z: wall.z + wall.nz * 1.5, nx: wall.nx, nz: wall.nz, street, house: wall.house.id };
        }
        if (find) break;
      }
      for (let k = 0; k < 24 && !find; k++) {
        const a = ((i * 5 + k * 7) % 24) * (Math.PI / 12);
        const far = (from + to) / 2;
        const [x, z] = [hx + Math.sin(a) * far, hz + Math.cos(a) * far];
        if (Math.hypot(x, z) > FAR || crowded(x, z) || !free(x, z, 3) || stray(x, z, i) > 3) continue;
        const side = ["south", "south-east", "east", "north-east", "north", "north-west", "west", "south-west"][Math.round(a / (Math.PI / 4)) % 8];
        find = { kind: "house", name: called([`The field to the ${side}`, `The fence to the ${side}`, `The far field to the ${side}`], ""), ...spare, x, z, nx: -Math.sin(a), nz: -Math.cos(a), street: streetOf(x, z, 60), house: -1 };
      }
    }
    if (!find) return;
    find.round = roundOf(i);
    rooms.add(find.room);
    names.add(find.name);
    finds.push(find);
  });
  // One for the first dive, two for the next round, and the rest lies furthest out.
  finds.sort((a, b) => a.round - b.round || Math.hypot(a.x - hx, a.z - hz) - Math.hypot(b.x - hx, b.z - hz));
  // Where nobody ever parked, the storms have carried some cars in: there must be something to wake when the Night Bus comes.
  for (const find of finds) {
    let near = things.cars.filter((car) => Math.hypot(car.x - find.x, car.z - find.z) < 62).length;
    for (let k = 0; k < 60 && near < 2; k++) {
      const [a, far] = [roll() * 6.283, 16 + roll() * 42];
      const [x, z] = [find.x + Math.sin(a) * far, find.z + Math.cos(a) * far];
      if (Math.hypot(x, z) > REACH * 0.95 || Math.hypot(x - gate.x, z - gate.z) < 12 || !free(x, z, 2.4) || !clear(x, z, 2.2)) continue;
      put(things.cars, { x, z, yaw: roll() * 6.283, seed: roll() }, 2.2);
      near++;
    }
  }
  const dens = findDens({ lat, lon, reach: REACH, far: FAR, pois, roads, greens, nodes, churches, finds, home, gate, tools: { houseAt, wallNear, roadNear, streetOf, waterAt, free } });
  // Nothing stands on top of what you came for, or where an animal needs its room.
  const spots = [[gate.x, gate.z, 3.6], [doorstep.x + gate.nx * 1.5, doorstep.z + gate.nz * 1.5, 3], ...finds.map((find) => [find.x, find.z, 3]), ...roomFor(dens)];
  const apart = (one) => spots.every(([x, z, r]) => Math.hypot(one.x - x, one.z - z) > r);
  for (const [name, list] of Object.entries(things)) things[name] = list.filter(apart);
  const freeCorners = corners.filter(apart);

  const nearestPlace = (list) => places.filter((one) => list.includes(one.kind)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0]?.name ?? "";

  return {
    lat,
    lon,
    buildings,
    home,
    gate,
    roads,
    named,
    signs,
    plates,
    corners: freeCorners,
    things,
    greens,
    waters,
    nodes,
    finds,
    dens,
    grid,
    walls,
    houseAt,
    greenAt,
    waterAt,
    densityAt,
    pavedAt,
    roadNear,
    streetOf,
    street: streetOf(home.x, home.z, 120),
    town: nearestPlace(["city", "town", "village", "hamlet"]) || nearestPlace(["suburb", "neighbourhood", "quarter"]),
    church: churches[0] ?? null,
    churches,
    tallest: buildings.reduce((best, house) => (house.top > (best?.top ?? 0) ? house : best), null),
    known: buildings.filter((house) => house.known).length,
  };
}

export async function loadTown(place, onStep) {
  const list = tilesAround(place.lat, place.lon, REACH);
  let done = 0;
  onStep?.(0, list.length);
  const tiles = await Promise.all(
    list.map(async (tile) => {
      const layers = await loadTile(tile, LAYERS);
      onStep?.(++done, list.length);
      return { tile, layers };
    }),
  );
  return buildTown(tiles, place);
}
