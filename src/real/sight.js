// What the camera and the lamp can see, with some room around it. Only that part of the windows, ledges and corals goes to the graphics card.
import * as THREE from "../../vendor/three.module.min.js";
import { shared } from "../render/water.js";

/** So far the view may turn, and so many metres it may move, until the lists no longer fit. They are made again a little earlier. */
const TURN = 0.3;
const STEP = 2.6;

const way = new THREE.Vector3();

/** Half the width of a picture, from its middle to its corner, as an angle. */
const wideOf = ({ projectionMatrix: { elements } }) => Math.atan(Math.hypot(1 / elements[0], 1 / elements[5]));

export class Sight {
  /** @param lamp the camera that draws the shadows of the lamp. What it sees may throw one into the picture. */
  constructor(lamp) {
    this.cones = [];
    this.lamp = lamp;
    this.version = 0;
  }
  /** Looks again as soon as the last look no longer covers what is seen now. */
  follow(camera) {
    const now = [[camera.position, camera.getWorldDirection(way).clone(), wideOf(camera)]];
    if (shared.uLampColor.value.r > 0.001) now.push([shared.uLampPos.value, shared.uLampDir.value, wideOf(this.lamp)]);
    const { cones } = this;
    const covered = cones.length === now.length && cones.every(({ at, d, wide }, i) => {
      const [p, look, half] = now[i];
      return at.distanceToSquared(p) < (STEP - 0.4) ** 2 && Math.acos(Math.min(1, d.dot(look))) + half < wide - 0.06;
    });
    if (covered) return;
    this.version++;
    this.cones = now.map(([p, look, half]) => {
      const wide = half + TURN;
      return { at: p.clone(), d: look.clone(), wide, cos: Math.cos(wide), sin: Math.sin(wide) };
    });
  }
  /** Can a thing of this size be seen here, or its shadow? */
  sees(x, y, z, size) {
    for (const { at, d, cos, sin } of this.cones) {
      const [a, b, c] = [x - at.x, y - at.y, z - at.z];
      const along = a * d.x + b * d.y + c * d.z;
      const off = Math.sqrt(Math.max(0, a * a + b * b + c * c - along * along));
      if (off * cos - along * sin < size + STEP) return true;
    }
    return false;
  }
}
