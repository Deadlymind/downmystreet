// How every animal is drawn. The worker draws them, and the page hangs them on the same bones.
import * as books from "./books.js";
import * as cinema from "./cinema.js";
import * as cows from "./cows.js";
import * as crab from "./crab.js";
import * as letterbox from "./letterbox.js";
import * as octopus from "./octopus.js";
import * as ray from "./ray.js";
import * as school from "./school.js";
import * as signals from "./signals.js";
import * as skeleton from "./skeleton.js";
import { Body, rig } from "./skin.js";
import * as train from "./train.js";

/** How to draw each animal, how many bones it needs, and who it is. */
export const KINDS = {
  train: [train.shape, train.BONES, train.Train],
  shopper: [crab.shape, crab.BONES, crab.Crab],
  window: [ray.shape, ray.BONES, ray.Ray],
  bones: [skeleton.shape, skeleton.BONES, skeleton.Skeleton],
  lights: [signals.shape, signals.BONES, signals.Signals],
  pump: [octopus.shape, octopus.BONES, octopus.Octopus],
  trip: [school.shape, school.BONES, school.School],
  books: [books.shape, books.BONES, books.Books],
  film: [cinema.shape, cinema.BONES, cinema.Cinema],
  cows: [cows.shape, cows.BONES, cows.Cows],
  post: [letterbox.shape, letterbox.BONES, letterbox.Letterbox],
};
/** The first bone of every kind. */
export const bones = Object.fromEntries(Object.entries(KINDS).map(([kind, [, n]]) => [kind, rig.room(n)]));

/** The same name for animals that look the same. */
export const look = ({ kind, form = "", paint = "" }) => kind + form + paint;

/** The shape of an animal as plain numbers, ready to be sent to the page. */
export function draw({ kind, form = "", paint = "" }) {
  const body = new Body(bones[kind]);
  KINDS[kind][0](body, { form, paint });
  const { index, attributes } = body.geometry();
  return { index: index.array, attributes: Object.entries(attributes).map(([name, { array, itemSize }]) => [name, array, itemSize]) };
}
