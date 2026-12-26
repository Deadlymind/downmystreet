// Finds an address. One question per press of the button, as the search service asks for.
const cache = new Map();
let last = 0;
/** Countries that write the house number before the street. */
const NUMBER_FIRST = new Set(["gb", "ie", "us", "ca", "au", "nz", "fr", "lu", "in", "pk", "bd", "lk", "za", "ke", "ng", "gh", "eg", "ma", "tn", "dz", "il", "sg", "my", "ph", "hk", "th", "vn", "mt", "jm"]);

export async function search(text) {
  const words = text.trim().replace(/\s+/g, " ");
  const point = words.match(/^(-?\d{1,2}(?:\.\d+)?)[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
  if (point) return [{ lat: +point[1], lon: +point[2], title: `${point[1]}, ${point[2]}`, sign: "", detail: "", town: "" }];
  const key = words.toLowerCase();
  if (cache.has(key)) return cache.get(key);
  const wait = last + 1100 - Date.now();
  if (wait > 0) await new Promise((done) => setTimeout(done, wait));
  last = Date.now();
  const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&q=${encodeURIComponent(words)}`;
  const answer = await fetch(url, { headers: { accept: "application/json" }, referrerPolicy: "strict-origin-when-cross-origin" });
  if (!answer.ok) throw new Error(`search ${answer.status}`);
  const seen = new Set();
  const list = (await answer.json())
    .map((one) => {
      const a = one.address ?? {};
      const pair = [a.road ?? a.pedestrian ?? a.square ?? a.footway ?? "", a.house_number ?? ""];
      if (NUMBER_FIRST.has(a.country_code)) pair.reverse();
      const road = a.road || a.pedestrian || a.square || a.footway ? pair.filter(Boolean).join(" ") : "";
      const town = a.city ?? a.town ?? a.village ?? a.municipality ?? a.hamlet ?? a.county ?? "";
      const title = road && !["city", "town", "village", "administrative"].includes(one.type) ? (one.name && one.name !== a.road && !/^\d/.test(one.name) ? one.name : road) : one.name || road || town;
      return { lat: +one.lat, lon: +one.lon, number: String(a.house_number ?? ""), title, sign: a.road ?? a.pedestrian ?? a.square ?? title, detail: [road !== title ? road : "", town !== title ? town : "", a.state !== town ? a.state : "", a.country].filter(Boolean).join(", "), town };
    })
    .filter((one) => {
      const same = `${one.title}|${one.detail}`;
      if (seen.has(same)) return false;
      seen.add(same);
      return true;
    });
  cache.set(key, list);
  return list;
}

/** Places to try when you would rather not type your own address. */
export const EXAMPLES = [
  { title: "Times Square", sign: "Times Square", detail: "New York", town: "New York", lat: 40.758, lon: -73.9855 },
  { title: "Hallstatt", sign: "Hallstatt", detail: "Austria", town: "Hallstatt", lat: 47.5622, lon: 13.6493 },
  { title: "Montmartre", sign: "Montmartre", detail: "Paris", town: "Paris", lat: 48.88672, lon: 2.34094 },
  { title: "Shibuya", sign: "Shibuya", detail: "Tokyo", town: "Tokyo", lat: 35.6595, lon: 139.7005 },
  { title: "Alexanderplatz", sign: "Alexanderplatz", detail: "Berlin", town: "Berlin", lat: 52.5219, lon: 13.4132 },
];
