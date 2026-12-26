// Better shapes for things that the simple look builds from a few boxes and cards: water plants, trees, cars, jellyfish and fish.
import * as THREE from "../../vendor/three.module.min.js";
import { carShape } from "./cars.js";
import { fishShape } from "./flesh.js";
import { jellyShape } from "./jelly.js";
import { plantOf } from "./twigs.js";
import { WEEDS } from "./weed.js";

const weeds = {};
const fine = new WeakMap();
/** The better shape for a mesh, or nothing if its own is good enough. Where the copies stand stays the same. */
export function shapeOf(mesh) {
  const { plant, green, car, jelly, fish, simple = mesh.geometry } = mesh.userData;
  if (!plant && !green && !car && !jelly && !fish) return null;
  if (!fine.has(simple)) {
    const shape = fish ? fishShape() : jelly ? jellyShape() : car ? carShape(car) : green ? plantOf(green) : (weeds[plant] ??= WEEDS[plant]());
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(shape.attributes())) g.setAttribute(name, attribute);
    for (const name of ["iPlace", "iShape"]) g.setAttribute(name, simple.attributes[name]);
    g.setIndex(shape.index);
    fine.set(simple, g);
  }
  return fine.get(simple);
}
