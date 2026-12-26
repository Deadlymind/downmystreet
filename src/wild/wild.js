// The keeper of all the animals that moved into this town: it builds them, lets them live, and notices who meets whom.
import * as THREE from "../../vendor/three.module.min.js";
import { SEA, shared } from "../render/water.js";
import { known } from "../game/album.js";
import { ANIMALS } from "../game/words.js";
import { KINDS, bones, look } from "./draw.js";
import { coat, rig } from "./skin.js";

/** Shapes are drawn once and kept for the next town. */
const shapes = new Map();

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function drawn(den, drawings) {
  const key = look(den);
  if (!shapes.has(key)) {
    const { index, attributes } = drawings[key];
    const geometry = new THREE.BufferGeometry();
    geometry.setIndex(new THREE.BufferAttribute(index, 1));
    for (const [name, numbers, size] of attributes) geometry.setAttribute(name, new THREE.BufferAttribute(numbers, size));
    geometry.userData.kind = den.kind;
    shapes.set(key, geometry);
  }
  return shapes.get(key);
}

/** How many metres each kind reaches around its own place. The traffic lights stand at every crossing of a town. */
const WIDE = { post: 4, shopper: 6, window: 8, bones: 11, pump: 11, trip: 14, film: 16, books: 25, cows: 25, train: 85, lights: 999 };

export class Wild {
  constructor(game) {
    this.game = game;
    this.group = new THREE.Group();
    this.list = [];
    this.bones = bones;
    this.slots = Array.from({ length: 4 }, () => ({ id: "", k: 0, x: 0, y: -400, z: 0, reach: 1, r: 0, g: 0, b: 0 }));
    this.spare = new THREE.Vector3();
    this.ground = (x, z) => game.view.groundAt(x, z);
    // The Night Bus has a page in the album as well.
    const { bus } = game;
    const front = new THREE.Vector3();
    this.old = {
      kind: "bus",
      at: bus.head,
      mesh: bus.mesh,
      size: 4,
      meet: 46,
      seen: 0,
      get shy() {
        return bus.lights.value < 0.8;
      },
      portrait: () => ({ at: bus.head.clone().lerp(bus.spine[8], 0.55), front: front.subVectors(bus.head, bus.spine[8]).setY(0).normalize(), far: 16.5, turn: 0.95, high: 1.2, light: 11 }),
    };
  }
  get solid() {
    return this.game.solid;
  }
  get sound() {
    return this.game.sound;
  }

  /** The shapes that need no drawing any more. */
  get ready() {
    return [...shapes.keys()];
  }
  /** Lets the animals of a town move in, in small steps, so the picture on the screen never waits for them. */
  async settle(dens, drawings, gone, rest) {
    const { game, group } = this;
    const { picture, shadow } = coat();
    const come = [];
    for (const den of dens) {
      if (!KINDS[den.kind]) continue;
      await rest();
      if (gone()) return;
      const geometry = drawn(den, drawings);
      const one = new KINDS[den.kind][2](den, this);
      one.kind = den.kind;
      one.mesh = new THREE.Mesh(geometry, picture);
      one.mesh.userData.shadow = shadow;
      one.mesh.frustumCulled = false;
      one.mesh.layers.enable(1);
      one.seen = 0;
      rig.hide(bones[den.kind], KINDS[den.kind][1]);
      come.push(one);
    }
    if (!come.length) return;
    rig.picture.needsUpdate = true;
    const [first] = come;
    const stage = new THREE.Scene().add(first.mesh);
    game.look.fit(...come.map((one) => one.mesh));
    const skin = first.mesh.material;
    for (const material of [skin, shadow]) {
      await rest();
      if (gone()) return;
      first.mesh.material = material;
      await game.builder.build(first.mesh, stage);
    }
    first.mesh.material = skin;
    for (const { extra } of come) {
      if (!extra) continue;
      await rest();
      if (gone()) return;
      await game.builder.build(extra, stage);
    }
    await rest();
    if (gone()) return;
    for (const one of come) group.add(one.mesh, ...(one.extra ? [one.extra] : []));
    this.list = come;
    this.old.met = false;
    this.old.seen = this.old.tries = 0;
  }
  clear() {
    for (const one of this.list) this.group.remove(one.mesh, ...(one.extra ? [one.extra] : []));
    this.list = [];
    for (const slot of this.slots) slot.k = 0;
  }
  casters() {
    return this.list.map((one) => one.mesh);
  }
  /** Animals that nobody can see are not drawn, but they live on. */
  cull(sight, eye) {
    for (const { at, kind, mesh, extra } of this.list) {
      const wide = WIDE[kind];
      const seen = !sight || (at.distanceTo(eye) < 140 + wide && sight.sees(at.x, at.y, at.z, wide));
      for (const part of extra ? [mesh, extra] : [mesh]) {
        part.userData.mask ??= part.layers.mask;
        part.layers.mask = seen ? part.userData.mask : 0;
      }
    }
  }

  /** How loud something is for the player, from 1 beside it to 0 at a distance. */
  loud(at, reach) {
    return clamp(1 - at.distanceTo(this.game.pilot.p) / reach, 0, 1);
  }
  say(key, options) {
    this.game.wildSays(key, options);
  }
  /** Whoever is close enough to this animal cannot be told apart from it. */
  hidden(one, speed, to) {
    this.cover = one;
    // It takes along whoever is only drifting.
    const { pilot, solid } = this.game;
    const { p } = pilot;
    if (pilot.thrust < 0.2 && pilot.v.length() < 2) {
      const pull = 0.4 * this.dt;
      const [x, y, z] = [p.x + one.front.x * speed * this.dt + (to.x - p.x) * pull, p.y + (to.y - p.y) * pull, p.z + one.front.z * speed * this.dt + (to.z - p.z) * pull];
      if (!solid.blocked(x, z, y, 1.2)) p.set(x, y, z);
    }
    if (this.game.stalker.far < 130 && this.game.bus.mesh.visible) this.say(`in-${one.kind}`);
  }
  /** The nearest ones nobody has a photo of yet, for the tags after a sonar. */
  strangers(p) {
    return this.list
      .filter((one) => ANIMALS[one.kind].tag && !known(one.kind))
      .map((one) => {
        // Whoever is far away has not moved in yet, or is under the ground.
        const { x, y, z } = one.at.y > -50 && one.mesh.visible ? one.at : { x: one.den.x, y: this.ground(one.den.x, one.den.z) + 2, z: one.den.z };
        return { kind: one.kind, x, y: y + 1.6, z, far: Math.hypot(x - p.x, y - p.y, z - p.z) };
      })
      .filter((one) => one.far > 12 && one.far < 165)
      .sort((a, b) => a.far - b.far)
      .slice(0, 2);
  }
  /** Is there room for air in the tanks? */
  thirsty() {
    return this.game.airLeft < this.game.airMax - 4;
  }
  /** Fills the tanks, some seconds of air at a time. */
  pour(seconds, at) {
    const { game } = this;
    game.airLeft = Math.min(game.airMax, game.airLeft + seconds);
    if (game.time < (this.glug ?? 0)) return;
    this.glug = game.time + 0.32;
    game.sound.bubble(this.loud(at, 40));
  }
  /** Something large runs into the boat. */
  hit(one, part, way) {
    this.game.struck(one, part, way);
  }

  update(dt, time) {
    if (!this.list.length) return;
    const { game } = this;
    const { pilot, stalker, camera } = game;
    const see = { p: pilot.p, v: pilot.v, eye: camera.position, lamp: pilot.lampOn && !(game.dead > 0), from: shared.uLampPos.value, aim: shared.uLampDir.value, ping: shared.uPing.value.w, bus: stalker, showAt: game.showAt, time: game.time, playing: game.mode === "dive" };
    this.cover = null;
    this.dt = dt;
    for (const one of this.list) {
      one.mesh.visible = one.update(dt, time, see) !== false;
      if (one.extra) one.extra.visible = one.mesh.visible;
    }
    rig.picture.needsUpdate = true;
    if (see.playing) this.watch(dt);
  }
  /** Who is in front of the lens, close enough and long enough to be recognised? */
  watch(dt) {
    const { game, spare, solid } = this;
    const { camera } = game;
    for (const one of [...this.list, this.old]) {
      if (one.met || one.shy || !one.mesh.visible) continue;
      const far = one.at.distanceTo(game.pilot.p);
      let sees = far < one.meet;
      if (sees) {
        const v = spare.copy(one.at).project(camera);
        sees = v.z < 1 && Math.abs(v.x) < 0.8 && Math.abs(v.y) < 0.85;
      }
      // The camera may hang under the edge of a roof. What the boat can see counts as well.
      const free = (from) => {
        const way = spare.copy(one.at).sub(from);
        const long = way.length();
        return solid.look(from, way.divideScalar(long), long, 0.05) > long - (one.size ?? 1) - 1.5;
      };
      if (sees) sees = free(camera.position) || free(game.pilot.p);
      one.seen = sees ? one.seen + dt : Math.max(0, one.seen - dt);
      if (one.seen < 0.7) continue;
      one.met = true;
      game.meets(one);
    }
  }

  /** The lights of the animals and of the Night Bus share four places. Whoever is nearest gets one, and none of them jumps. */
  lights(set, bus) {
    const { p } = this.game.pilot;
    const want = [];
    let who = "";
    let n = 0;
    const add = (x, y, z, reach, r, g, b) => {
      const far = Math.hypot(x - p.x, y - p.y, z - p.z);
      const k = clamp((105 - far) / 30, 0, 1);
      if (k > 0) want.push({ id: `${who}${n++}`, far: far - reach * 0.6, x, y, z, reach, r: r * k, g: g * k, b: b * k });
    };
    if (bus.mesh.visible) {
      who = "bus";
      const k = 1.05 * bus.lights.value;
      for (let i = 0; i < 4; i++) {
        const bone = bus.spine[5 + i * 5];
        add(bone.x, bone.y + 0.4, bone.z, 15, k, k * 0.55, k * 0.2);
      }
      // It comes first: whoever sees these windows has to know where it is.
      for (const one of want) one.far -= 25;
    }
    for (const one of this.list) {
      if (!one.mesh.visible || !one.lights) continue;
      who = one.kind;
      n = 0;
      one.lights(add);
    }
    const best = want.sort((a, b) => a.far - b.far).slice(0, 4);
    const { slots } = this;
    for (const slot of slots) {
      const now = best.find((one) => one.id === slot.id);
      if (now) Object.assign(slot, now, { k: Math.min(1, slot.k + 0.09) });
      else slot.k = Math.max(0, slot.k - 0.12);
    }
    for (const one of best) {
      if (slots.some((slot) => slot.id === one.id)) continue;
      const free = slots.find((slot) => slot.k <= 0);
      if (free) Object.assign(free, one, { k: 0.09 });
    }
    slots.forEach((slot, i) => {
      if (slot.k <= 0) return set(2 + i, 0, -400, 0, 1, 0, 0, 0);
      set(2 + i, slot.x, slot.y, slot.z, slot.reach, slot.r * slot.k, slot.g * slot.k, slot.b * slot.k);
    });
  }

  /** The best place around an animal to take its picture from: free, in front of it, and not under the ground. */
  view(one) {
    const { solid, spare } = this;
    const { at, front, far, turn = 0.6, high = 1, light, others = [] } = one.portrait();
    const things = [...this.game.view.plants(at.x, at.z, far + 2).map((plant) => ({ ...plant, wide: 0.3 })), ...others];
    /** How much a leaf, or somebody else of the herd, gets in the way. */
    const hides = (eye) => {
      const [dx, dz] = [at.x - eye.x, at.z - eye.z];
      const long = dx * dx + dz * dz || 1;
      let most = 0;
      for (const { x, z, foot, top, wide } of things) {
        const t = clamp(((x - eye.x) * dx + (z - eye.z) * dz) / long, 0, 0.8);
        const y = eye.y + (at.y - eye.y) * t;
        if (y > foot - 0.3 && y < top + 0.4 && Math.hypot(eye.x + dx * t - x, eye.z + dz * t - z) < wide + (1 - t) * 0.9) most = Math.max(most, t < 0.4 ? 1.1 : 0.5);
      }
      return most;
    };
    let best = null;
    // The best angle comes first.
    const angles = [turn, -turn, turn * 0.6, -turn * 0.6, turn * 1.5, -turn * 1.5, 0.15, Math.PI - turn, turn - Math.PI];
    for (const k of [1, 0.82, 0.66])
      for (const [i, a] of angles.entries()) {
        const [s, c] = [Math.sin(a), Math.cos(a)];
        const eye = new THREE.Vector3(at.x + (front.x * c + front.z * s) * far * k, at.y + high * k, at.z + (front.z * c - front.x * s) * far * k);
        eye.y = clamp(eye.y, this.ground(eye.x, eye.z) + 0.7, SEA - 2);
        const way = spare.copy(eye).sub(at);
        const long = way.length();
        const free = solid.look(at, way.divideScalar(long), long, 0.45);
        const score = Math.min(1, free / long) * 2 + k * 0.8 + (free > long - 0.6 ? 0.8 : 0) - i * 0.045 - hides(eye) - (solid.blocked(eye.x, eye.z, eye.y, 1.3) || solid.blocked(eye.x, eye.z, eye.y - 1.1, 1.3) ? 0.9 : 0);
        if (!best || score > best.score) best = { score, eye, look: at.clone(), light };
      }
    return best;
  }
}
