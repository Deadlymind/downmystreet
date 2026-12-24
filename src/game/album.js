// The photos of all animals somebody has met. They stay in this browser and are sent nowhere.
import { ANIMALS } from "./words.js";

const KEY = "down-my-street-animals";
export const KINDS = Object.keys(ANIMALS);

let list = null;
/** Every kind that has been met: { photo, street, town }. */
export function album() {
  if (list) return list;
  list = {};
  try {
    const all = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    for (const kind of KINDS) {
      const one = all?.[kind];
      if (typeof one?.photo !== "string" || !one.photo.startsWith("data:image/")) continue;
      list[kind] = { photo: one.photo, street: String(one.street ?? "").slice(0, 160), town: String(one.town ?? "").slice(0, 160) };
    }
  } catch {
    // Damaged or not allowed: then it starts with empty pages.
  }
  return list;
}
export const known = (kind) => kind in album();
export const met = () => Object.keys(album()).length;
const write = () => {
  try {
    if (met()) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // No room left, or a browser that keeps nothing: the photos last until the page is closed.
  }
};
/** Puts a photo in and says how many there are now. */
export function stick(kind, page) {
  album()[kind] = page;
  write();
  return met();
}
export function clearAlbum() {
  list = {};
  write();
}

/** The middle of the picture on the screen, as a small print. */
export function print(canvas) {
  const [w, h] = [Math.min(canvas.width, canvas.height * 1.5), Math.min(canvas.height, canvas.width / 1.5)];
  const paper = document.createElement("canvas");
  [paper.width, paper.height] = [540, 360];
  const pen = paper.getContext("2d");
  pen.imageSmoothingQuality = "high";
  pen.drawImage(canvas, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h, 0, 0, 540, 360);
  return paper.toDataURL("image/jpeg", 0.84);
}
