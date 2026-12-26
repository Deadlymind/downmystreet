// Remembers how far somebody got in each town. It stays in this browser and is sent nowhere.
const KEY = "down-my-street";
const MOST = 8;

/** One name for a place, about ten metres wide. */
export const idOf = ({ lat, lon }) => `${Number(lat).toFixed(4)},${Number(lon).toFixed(4)}`;

const words = (value, most = 160) => (typeof value === "string" ? value.slice(0, most) : "");
const whole = (value, most) => Math.max(0, Math.min(most, Math.round(Number(value)) || 0));

function clean(one) {
  const lat = Number(one?.lat);
  const lon = Number(one?.lon);
  if (!(Math.abs(lat) <= 85) || !(Math.abs(lon) <= 180) || !Array.isArray(one.home)) return null;
  const home = one.home.filter((key) => typeof key === "string").slice(0, 7);
  return { id: idOf({ lat, lon }), lat, lon, number: words(one.number, 40), title: words(one.title), sign: words(one.sign), detail: words(one.detail), town: words(one.town), name: words(one.name) || words(one.title), home, of: whole(one.of, 7), guest: !!one.guest, met: !!one.met, taught: !!one.taught, dives: whole(one.dives, 9999), been: !!one.been, drawing: !!one.drawing };
}

/** Every town with something brought home, the last one first. */
export function kept() {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? list.map(clean).filter(Boolean) : [];
  } catch {
    return [];
  }
}
const write = (list) => {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MOST)));
    else localStorage.removeItem(KEY);
  } catch {
    // A browser that keeps nothing: the game goes on, only without a memory.
  }
};
export const keep = (entry) => write([entry, ...kept().filter((one) => one.id !== entry.id)]);
export const forget = (id) => write(kept().filter((one) => one.id !== id));
