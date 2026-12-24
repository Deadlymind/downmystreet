// A message for a friend. It travels inside the link, after the #, which browsers never send to a server.
const MOST = { sign: 70, town: 60, text: 240, name: 40 };

/** Plain text only: no control signs, and nothing that turns the direction of writing around. */
function clean(value, most) {
  if (typeof value !== "string") return "";
  const plain = value.replace(/\r\n?/g, "\n").replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\n{3,}/g, "\n\n");
  // Cut between whole signs, never through the middle of one.
  return [...plain].slice(0, most).join("").trim();
}

export function pack({ lat, lon, sign, town, text, name }) {
  const list = [1, +Number(lat).toFixed(5), +Number(lon).toFixed(5), clean(sign, MOST.sign), clean(town, MOST.town), clean(text, MOST.text), clean(name, MOST.name)];
  const bytes = new TextEncoder().encode(JSON.stringify(list));
  // The last letter is there because some chat programs cut a dash off the end of a link, or hang a full stop on it.
  return `#m=${btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}x`;
}

/** Reads a link. Returns null if it holds no message, or one that is damaged. */
export function unpack(hash) {
  const found = /^#m=([\w-]{8,4000})x(?![\w-])/.exec(hash);
  if (!found) return null;
  try {
    const bytes = Uint8Array.from(atob(found[1].replaceAll("-", "+").replaceAll("_", "/")), (one) => one.charCodeAt(0));
    const [version, lat, lon, sign, town, text, name] = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (version !== 1 || typeof lat !== "number" || typeof lon !== "number" || !(Math.abs(lat) <= 85) || !(Math.abs(lon) <= 180)) return null;
    const letter = { text: clean(text, MOST.text), name: clean(name, MOST.name).replaceAll("\n", " ") || "Somebody" };
    if (!letter.text) return null;
    const street = clean(sign, MOST.sign).replaceAll("\n", " ");
    const where = clean(town, MOST.town).replaceAll("\n", " ");
    return { lat, lon, title: street || where || "a street by the sea", sign: street, detail: where, town: where, letter };
  } catch {
    return null;
  }
}
