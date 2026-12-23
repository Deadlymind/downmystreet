// Builds the geometry of a few places and checks it. Run: node test/build.mjs
import { loadTown } from "../src/map/town.js";
import { buildWorld } from "../src/world/build.js";
const places = { "Times Square": [40.758, -73.9855], Hallstatt: [47.5622, 13.6493], Levittown: [40.7259, -73.5143], Istanbul: [41.0082, 28.9784] };
for (const [label, [lat, lon]] of Object.entries(places)) {
  const town = await loadTown({ lat, lon });
  const t0 = performance.now();
  const world = buildWorld(town);
  const ms = performance.now() - t0;
  let corners = 0;
  let triangles = 0;
  let bad = 0;
  for (const { houses } of world.chunks) {
    corners += houses.position.length / 3;
    triangles += houses.index.length / 3;
    for (const v of houses.position) if (!Number.isFinite(v)) bad++;
    for (const i of houses.index) if (i >= houses.position.length / 3) bad++;
  }
  console.log(`${label}: ${Math.round(ms)} ms, ${world.chunks.length} chunks, ${corners} corners, ${triangles} triangles, streets ${world.streets.index.length / 3}, sand ${world.grounds.length} tiles, bad ${bad}`);
  if (bad || !corners) process.exitCode = 1;
  console.log("  loose:", Object.entries(world.loose).map(([k, v]) => `${k} ${v.length / 8}`).join(", "));
}
