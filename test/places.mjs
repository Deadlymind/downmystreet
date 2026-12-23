// Prints what the town builder makes of a few real places. Run: node test/places.mjs
import { loadTown } from "../src/map/town.js";
export const places = {
  "Times Square, New York": [40.758, -73.9855],
  "Alexanderplatz, Berlin": [52.5219, 13.4132],
  "Sultanahmet, Istanbul": [41.0082, 28.9784],
  "Levittown (suburb)": [40.7259, -73.5143],
  "Hallstatt (village)": [47.5622, 13.6493],
  "Giethoorn (village)": [52.7397, 6.0779],
  "Montmartre, Paris": [48.8867, 2.3431],
  "Shibuya, Tokyo": [35.6595, 139.7005],
};
const rows = await Promise.all(
  Object.entries(places).map(async ([label, [lat, lon]]) => {
    const t0 = performance.now();
    const town = await loadTown({ lat, lon });
    const roofs = town.buildings.reduce((sum, house) => ((sum[house.roof] = (sum[house.roof] ?? 0) + 1), sum), {});
    const t = town.things;
    return `${label} [${Math.round(performance.now() - t0)} ms incl. loading]
  houses ${town.buildings.length} (height known ${town.known}, ruins ${town.buildings.filter((h) => h.ruin).length}) roofs ${JSON.stringify(roofs)} tallest ${Math.round(town.tallest?.top ?? 0)} m
  roads ${town.roads.length}, net ${town.nodes.length}, signs ${town.signs.length}, numbers ${town.plates.length} (on home: ${town.plates.filter((p) => p.home).map((p) => p.text)}), street signs ${town.corners.length}
  cars ${t.cars.length}, lamps ${t.lamps.length}, buses ${t.buses.length}, stops ${t.stops.length}, bins ${t.bins.length}, bikes ${t.bikes.length}
  home: ${Math.round(town.home.area)} m2, ${town.home.roof} roof, top ${town.home.top.toFixed(1)} m, on "${town.street}", town "${town.town}", ${Math.hypot(town.home.x, town.home.z).toFixed(0)} m from the point
  finds: ${town.finds.map((f) => `${f.name} (${f.kind}, ${Math.round(Math.hypot(f.x - town.home.x, f.z - town.home.z))} m): ${f.what}`).join(" | ")}`;
  }),
);
console.log(rows.join("\n"));
