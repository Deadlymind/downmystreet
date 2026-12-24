// Loads and builds a town away from the page, so the sea on screen never stutters.
import { buildWorld } from "../world/build.js";
import { paintDrawing } from "../world/drawing.js";
import { furnish } from "../world/furniture.js";
import { planRooms } from "../world/rooms.js";
import { loadTown, REACH } from "./town.js";

/** Every block of numbers in there, to hand it over instead of copying it. */
function blocks(value, found = new Set()) {
  if (ArrayBuffer.isView(value)) found.add(value.buffer);
  else if (value && typeof value === "object") for (const one of Object.values(value)) blocks(one, found);
  return found;
}

self.onmessage = async ({ data: { id, place, ready } }) => {
  try {
    const town = await loadTown(place, (done, of) => self.postMessage({ id, step: "map", done, of }));
    self.postMessage({ id, step: "build" });
    const world = buildWorld(town);
    const move = [world.streets, ...world.chunks.map((chunk) => chunk.houses)].flatMap((mesh) => Object.values(mesh).map((list) => list.buffer));
    for (const one of world.grounds) move.push(one.heights.buffer, one.land.buffer);
    for (const list of Object.values(world.loose)) move.push(list.buffer);
    // Functions and search grids stay here; the game builds its own from the houses.
    const { grid, walls, houseAt, greenAt, waterAt, densityAt, pavedAt, roadNear, streetOf, greens, waters, roads, named, things, ...plain } = town;
    plain.home = { ...town.home };
    plain.tallest = town.tallest && { x: town.tallest.x, z: town.tallest.z, top: town.tallest.top };
    plain.buildings = town.buildings.map(({ ring, holes, height, eaves, top, roof, base, ruin, floor, slope, box, bounds, x, z, seed, area, home, holy, halls, domes, cap }) => ({ ring, holes, height, eaves, top, roof, base, ruin, floor, slope, box, bounds, x, z, seed, area, home, holy, halls, domes, cap }));
    const size = 14;
    const n = Math.ceil((REACH * 2) / size);
    const names = [""];
    const cells = new Uint16Array(n * n);
    for (let j = 0; j < n; j++)
      for (let i = 0; i < n; i++) {
        const x = (i + 0.5) * size - REACH;
        const z = (j + 0.5) * size - REACH;
        if (Math.hypot(x, z) > REACH) continue;
        const name = streetOf(x, z, 55);
        let at = names.indexOf(name);
        if (at < 0) at = names.push(name) - 1;
        cells[j * n + i] = at;
      }
    plain.streets = { size, n, names, cells, reach: REACH };
    self.postMessage({ id, step: "done", town: plain, world }, move);
    // Nobody needs the rooms of the house before the first dive, so they come later. Not every house has a way in.
    let plan = null;
    let fit = null;
    let paper = null;
    try {
      plan = planRooms(town);
      fit = plan && furnish(plan);
      // The drawing in the tin box takes a while too. Old browsers can only paint on the page itself.
      if (plan && typeof OffscreenCanvas === "function") paper = paintDrawing(new OffscreenCanvas(8, 8), { home: town.home, front: town.gate.front }, () => new OffscreenCanvas(8, 8)).transferToImageBitmap();
    } catch (error) {
      console.warn(error);
      plan = null;
    }
    self.postMessage({ id, step: "rooms", plan, fit, paper }, plan ? [...blocks({ plan, fit }), ...(paper ? [paper] : [])] : []);
    // The animals come last: hardly any of them is in sight at the beginning of a dive.
    const { draw, look } = await import("../wild/draw.js");
    const drawings = {};
    for (const den of town.dens) if (!ready.includes(look(den))) drawings[look(den)] ??= draw(den);
    self.postMessage({ id, step: "animals", drawings }, [...blocks(drawings)]);
  } catch (error) {
    self.postMessage({ id, step: "failed", message: error instanceof Error ? error.message : String(error) });
  }
};
