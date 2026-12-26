// Inside your house. The boat waits at the window, and its eye swims in through the front door on a long hose.
// Places in here are in the measures of the house: along the front wall, up, and inwards from the door.
import * as THREE from "../../vendor/three.module.min.js";
import { here } from "../render/roomlight.js";
import { shared } from "../render/water.js";
import { LENGTH } from "../world/creature.js";
import { TUNE } from "./sound.js";
import { HOUSE } from "./words.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** How far v is on its way from a to b, from 0 to 1. */
const part = (v, a, b) => clamp((v - a) / (b - a), 0, 1);
const smooth = (k) => k * k * (3 - 2 * k);
const soft = (v, a, b) => smooth(part(v, a, b));
/** From 0 to 1, with a given speed at the beginning and at the end. */
const glide = (k, a, b) => smooth(k) + k * (1 - k) * ((1 - k) * a - k * b);
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const turnTo = (from, to) => ((((to - from) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
const UP = new THREE.Vector3(0, 1, 0);
const ZERO = new THREE.Vector3();

/** The lamp of the boat looks far, the one of the eye is made for rooms. */
const BOAT = { cone: [Math.cos(0.66), Math.cos(0.16)], fall: 0.0016, fov: 78, near: 0.35, far: 90 };
const EYE = { cone: [Math.cos(0.72), Math.cos(0.2)], fall: 0.05, fov: 90, near: 0.06, far: 16 };
const ROUND = 0.22;
const SPEED = 1.35;
/** How long the way to the front door takes, and the way through it. */
const [NEAR, THROUGH] = [2.8, 3.1];
/** How much the light of the lamp shows in open water. */
const HAZE = 0.026;
/** The windows of the Night Bus: how far behind its nose the first one is, how far apart they are, and how many. */
const [FIRST, APART, PANES] = [6.7, 2.15, 12];
/** Its eye is behind its nose too. How fast it swims past, and from how far it comes. */
const [LOOKS, PASSING, COMES] = [1.75, 3.4, 24];

export class Visit {
  constructor(game) {
    const { rooms, camera, sub, pilot, input } = game;
    const { size, side, items } = rooms.plan;
    Object.assign(this, { game, rooms, size, side });
    this.phase = "in";
    this.t = 0;
    /** Turns directions of the house into those of the town. */
    this.north = rooms.group.rotation.y;
    this.eye = rooms.toHouse(camera.position);
    this.v = new THREE.Vector3();
    this.yaw = this.pitch = this.turn = 0;
    this.q = camera.quaternion.clone();
    this.ray = new THREE.Vector3(0, 0, 1);
    this.aim = shared.uLampDir.value.clone();
    this.spot = new THREE.Vector3();
    this.far = 3;
    this.power = 1;
    this.lampK = 0;
    /** How much wider the view is than out in the street, and how loud the Night Bus is behind the wall. */
    this.wider = this.beast = 0;
    this.spare = new THREE.Vector3();
    this.above = false;
    this.name = "";
    this.said = 0;
    this.notes = this.nextNote = 0;
    this.stroke = 1;
    input.release();
    game.calmCar();
    pilot.lampOn = true;
    game.onLamp?.(true);

    const boat = rooms.toHouse(sub.group.position);
    this.from = { p: this.eye.clone(), q: camera.quaternion.clone(), boat, yaw: pilot.yaw - this.north, peek: shared.uPeek.value, aim: this.aim.clone(), color: shared.uLampColor.value.clone() };
    this.berth = this.findBerth() ?? { ...boat, yaw: this.from.yaw, blind: true };
    this.rest = this.berth.blind ? null : this.findRest();
    this.boat = { x: boat.x, y: boat.y, z: boat.z, yaw: this.from.yaw };

    // Around the boat on the side where it does not go, down to the door, and in.
    const away = Math.sign(boat.x - this.berth.x) || -side;
    this.door = new THREE.Vector3(0, 1.42, -2.4);
    this.hall = new THREE.Vector3(0.08 * side, 1.42, 1);
    const long = this.eye.distanceTo(this.door);
    const [dx, dz] = [this.door.x - this.eye.x, this.door.z - this.eye.z].map((v) => v / Math.max(1, long));
    this.bend = [new THREE.Vector3(this.eye.x + dx * long * 0.34 + away * 1.2, this.eye.y + 0.5, this.eye.z + dz * long * 0.34), new THREE.Vector3(away * 0.7, 1.9, -2.4 - long * 0.36)];
    this.first = 1.25 * NEAR / (3 * this.bend[1].distanceTo(this.door));

    camera.near = 0.04;
    shared.uDoor.value = 1;
    this.wall(0.02);
    rooms.door.set(0);
    rooms.group.visible = true;
    rooms.hose.points = [];
    rooms.hose.draw();
    rooms.tin.set(game.drawing ? 1 : 0);
    rooms.tin.paper.visible = false;
    game.pipe.room = game.beams;
    // Real rooms are full of small things, so the water in them has to be clearer.
    if (game.look.on) game.pipe.beam.uniforms.uHaze.value = HAZE * 0.5;
    game.pipe.lampCamera.layers.enable(2);
    here.uWaitColor.value.setRGB(1, 0.72, 0.4);
    here.uEvery.value = 0;
    here.uWait.value[1].w = 0;
    here.uWait.value[0].set(this.berth.x, this.berth.y - 0.8, this.berth.z + 2, 0);

    // What Mara has something to say about, and from how near.
    const thing = (kind, up = 0) => {
      const one = items.find((item) => item.kind === kind);
      return one && new THREE.Vector3(one.x, one.y + up, one.z);
    };
    const { lodgers } = rooms;
    const lamp = items.filter((item) => item.kind === "pendant" && Math.abs(item.x) > size.h && item.x * side > 0)[0];
    this.sights = [
      ["umbrella", lodgers.umbrella.position, 3.2],
      ["coats", thing("coats", -0.4), 2.2],
      ["phone", thing("phone", 0.85), 1.7],
      ["clock", thing("clock", 1.6), 2.5],
      ["table", thing("party", 0.86), 2.5],
      ["cake", thing("party", 0.86), 1.3, "table"],
      ["fish", lamp && new THREE.Vector3(lamp.x, lamp.y - lamp.drop, lamp.z), 2.5],
      ["portrait", thing("portrait"), 2.2],
      ["cup", lodgers.crabAt.p, 1.7],
      ["marks", thing("marks", 1), 1.5],
      ["horse", thing("horse", 0.8), 2.3],
    ].filter(([, at]) => at).map(([key, at, near, first]) => ({ key, at, near, first, stay: 0, seen: -99, far: 0 }));
    const piano = items.find((item) => item.kind === "piano");
    this.keys = piano && { x: piano.x + 0.195 * side, y: 0.72, z: piano.z };
  }

  /** From which wall on the things of the town are left out. */
  wall(z) {
    const { size, side } = this;
    shared.uHouseSize.value.set(-(side > 0 ? size.L : size.R) - 0.3, (side > 0 ? size.R : size.L) + 0.3, z, size.deep.hall + 0.5);
    shared.uHouseTop.value = size.top + 0.3;
    this.inwards = z < 0;
  }

  /** How much of the open sea is around the eye, from 0 in the rooms to 1 in the street. */
  get outside() {
    return 1 - soft(this.eye.z, -1.2, 0.3);
  }

  /** A place for the boat in front of the living room, nose to the window. */
  findBerth() {
    const { rooms, size, side, game } = this;
    const mid = ((size.k + size.R) / 2) * side;
    const [, ...panes] = rooms.plan.windows;
    const lit = panes.filter((one) => one.y < size.U && one.x * side > size.h).sort((a, b) => Math.abs(a.x - mid) - Math.abs(b.x - mid))[0];
    const place = (x, z, more) => {
      const p = rooms.toTown(x, 0, z);
      const y = Math.max(game.view.groundAt(p.x, p.z) + 1.5, 2.5);
      return game.solid.blocked(p.x, p.z, y, 1.25) ? null : { x, y, z, yaw: 0, ...more };
    };
    if (lit)
      for (const z of [-5.4, -4.8, -6, -4.3])
        for (const shift of [0, 0.7, -0.7]) {
          const at = place(lit.x + shift, z);
          if (at) return at;
        }
    // Without a window or without room there: beside the door, so that one can still see the street from inside.
    for (const z of [-5.2, -4.6, -5.8])
      for (const x of [3.2, -3.2, 3.8, -3.8, 2.7, -2.7]) {
        const at = place(x * side, z, { blind: true });
        if (at) return at;
      }
    return null;
  }

  /** Further out is where it waits. So there is room for something else between the boat and the house. */
  findRest() {
    const { rooms, berth, game } = this;
    const high = (x, z) => Math.max(this.floor(x, z) + 1.5, 2.5);
    const free = (x, z) => {
      const p = rooms.toTown(x, 0, z);
      return !game.solid.blocked(p.x, p.z, high(x, z), 1.25);
    };
    for (const z of [-9.6, -10.6, -8.8, -11.8])
      for (const shift of [0, 0.8, -0.8, 1.7, -1.7]) {
        const x = berth.x + shift;
        if ([0.3, 0.6, 0.85, 1].every((k) => free(berth.x + shift * k, berth.z + (z - berth.z) * k)) && free(x, z - 1.5)) return { x, y: high(x, z), z };
      }
    return null;
  }
  /** How high the sea floor is in front of the house. */
  floor(x, z) {
    const p = this.rooms.toTown(x, 0, z, this.low ?? (this.low = new THREE.Vector3()));
    return this.game.view.groundAt(p.x, p.z);
  }

  /** A direction of the house in the town. */
  out(d, into = new THREE.Vector3()) {
    return into.copy(d).applyAxisAngle(UP, this.north);
  }
  /** Looks along a direction of the house. */
  view(d, roll = 0) {
    const q = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().lookAt(ZERO, this.out(d), UP));
    return roll ? q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll)) : q;
  }
  ahead(yaw = this.yaw, pitch = this.pitch, into = new THREE.Vector3()) {
    return into.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  }

  step(dt) {
    const { game, rooms, size, side, eye } = this;
    this.t += dt;
    if (this.phase === "in") this.flyIn(dt);
    else if (this.phase === "swim") this.swim(dt);
    else if (this.phase === "back") this.reel(dt);
    else this.flyOut(dt);
    if (game.visit !== this) return;

    const { camera } = game;
    const calm = game.calm || this.phase !== "swim" ? 0 : 1;
    rooms.toTown(eye.x, eye.y + Math.sin(game.time * 1.05) * 0.011 * calm, eye.z, camera.position);
    camera.quaternion.copy(this.q);
    if (this.phase === "out") {
      this.dock(dt);
      if (game.visit !== this) return;
    }
    camera.updateMatrixWorld();
    this.park(dt);
    this.shine(dt);

    // The door stands between two worlds: outside the town is drawn whole, inside its walls make room.
    const inwards = eye.z > 0.1 && this.phase !== "out";
    if (inwards !== this.inwards) this.wall(inwards ? -0.05 : 0.02);
    const wide = eye.z > 0.1 && this.phase !== "out" ? 9 : 34;
    game.snow.material.uniforms.uBox.value = wide;
    const at = rooms.toTown(eye.x, eye.y, eye.z);
    const lit = this.power > 0.4 && this.lampK > 0.5;
    rooms.update(dt, game.time, at, lit ? rooms.toTown(this.spot.x, this.spot.y, this.spot.z) : null);

    const small = eye.x * side > size.k && eye.y > size.U && eye.z < size.deep.child;
    const above = small && eye.y > size.level;
    if (above !== this.above) {
      this.above = above;
      rooms.air.stir(eye.x, eye.z, 1);
      game.pipe.wet = game.calm ? 0.12 : 0.5;
      game.sound.dip(above);
    }
    const room = rooms.roomAt(eye);
    if (room && this.phase === "swim") this.name = room.name;
    game.hud.street(this.phase === "swim" ? this.name : "");
    game.hud.goals([]);
    this.tags();
  }

  flyIn(dt) {
    const { game, rooms, eye, from, bend } = this;
    if (game.calm) {
      // With less motion the picture goes dark for a moment instead.
      game.fadeTo = this.t < 0.9 ? 0 : 1;
      if (this.t < 0.9) return;
      this.t = 99;
    } else if (game.been) this.t += dt * 0.3;
    const { t } = this;
    if (t < NEAR) {
      const k = glide(t / NEAR, 0, this.first);
      const [a, b, c, d] = [(1 - k) ** 3, 3 * k * (1 - k) ** 2, 3 * k * k * (1 - k), k ** 3];
      eye.set(0, 0, 0).addScaledVector(from.p, a).addScaledVector(bend[0], b).addScaledVector(bend[1], c).addScaledVector(this.door, d);
    } else {
      const long = this.door.distanceTo(this.hall);
      eye.lerpVectors(this.door, this.hall, glide(part(t, NEAR, NEAR + THROUGH), (1.25 * THROUGH) / long, (0.45 * THROUGH) / long));
    }
    // First it looks at the door, then through it.
    const look = this.spare.set(-eye.x, 1.15 - eye.y, 0.1 - eye.z).normalize().clone().lerp(new THREE.Vector3(0, -0.02, 1), soft(t, 1.9, 4)).normalize();
    this.q.slerpQuaternions(from.q, this.view(look), soft(t, 0, 1.9));
    this.ray.copy(look);
    this.wider = 6 * soft(t, 1.4, 4.2);
    // Whatever swims out there swims on until the wall hides it.
    game.stalker.update(dt, game.time, { p: game.pilot.p, lamp: false, thrust: 0, safe: true });
    this.lampK = soft(t, 1.3, 3);
    if (t > 1.3 && !this.creaked) {
      this.creaked = true;
      game.sound.creak();
    }
    rooms.door.set(0.97 * soft(t, 1.4, 3.9));
    // The hose comes after it.
    if (eye.z > -0.2) this.pay(dt);
    if (t < NEAR + THROUGH) return;
    Object.assign(this.boat, { x: this.berth.x, y: this.berth.y, z: this.berth.z, yaw: this.berth.yaw });
    this.phase = "swim";
    this.t = 0;
    this.yaw = 0;
    this.pitch = -0.02;
    this.v.set(0, 0, 0.45);
    game.pipe.lampCamera.layers.set(2);
    game.bus.mesh.visible = false;
    game.hud.way(true);
    game.after(0.4, () => game.once("in", () => this.say(game.been ? "again" : "in")));
    if (!game.been) game.once("tip-in", () => game.hud.tip(game.touch ? "Hold a finger where you want to go. Up and down too." : "Hold the mouse button where you want to go. Up and down too.", 7));
  }

  /** The hose between the boat and the eye. */
  pay(dt) {
    const { rooms, eye, boat } = this;
    const { hose } = rooms;
    const from = [boat.x * 0.98, boat.y - 0.5, boat.z + 1.5];
    if (!hose.points.length) hose.begin([from, [boat.x * 0.6, this.floor(boat.x * 0.6, -2.7) + 0.06, -2.7], [0, Math.max(0.05, this.floor(0, -0.8)) + 0.06, -0.8], [eye.x, eye.y - 0.2, eye.z - 0.3]]);
    hose.points[0].set(...from);
    const back = this.ahead(this.yaw, this.pitch, this.spare);
    const end = new THREE.Vector3(eye.x - back.x * 0.3, eye.y - back.y * 0.3 - 0.13, eye.z - back.z * 0.3);
    hose.follow(end, (p, r) => {
      rooms.push(p, r);
      // Outside it lies on the sea floor, where nobody swims into it.
      if (p.z < -0.4) p.y = Math.max(this.floor(p.x, p.z) + 0.03, p.y - 0.005);
    }, dt);
    hose.draw();
  }

  swim(dt) {
    const { game, rooms, eye, v, size, side } = this;
    const { input, camera, sound } = game;
    const { pointer } = input;
    if (this.box) {
      this.unpack(dt);
      return;
    }
    if (this.found) {
      // Whoever has looked long enough at the drawing hears where it will go.
      this.found = false;
      this.say("after", { urgent: true });
    }
    let turn = -input.axis("right", "left") * 1.35;
    let go = input.axis("go", "back");
    const rise = input.axis("up", "down");
    const want = this.want ?? (this.want = new THREE.Vector3());
    const forward = this.ahead(this.yaw, this.pitch, want);
    let tilt = this.pitch;
    const tall = Math.tan((camera.fov * Math.PI) / 360);
    if (pointer.down) {
      // It swims where you point, and looks there.
      const bend = (k) => Math.sign(k) * Math.max(0, Math.abs(k) - 0.06) ** 1.25;
      turn -= bend(pointer.x) * 1.5 * (pointer.touch ? 1.15 : 1) * (0.75 + Math.min(1.4, camera.aspect) * 0.25);
      tilt = clamp(Math.atan(pointer.y * tall) * 1.7, -1.15, 1.15);
      // Far to the side it nearly turns on the spot, as small rooms need it.
      go = 1 - 0.8 * Math.min(1, Math.abs(bend(pointer.x)));
      forward.copy(this.point(tall));
    } else if (go || rise) tilt = rise * 0.6;
    this.turn += (turn - this.turn) * ease(3.4, dt);
    this.yaw += this.turn * dt;
    this.pitch += (tilt - this.pitch) * ease(pointer.down ? 2.1 : 1.6, dt);
    want.multiplyScalar(go * SPEED * (go < 0 ? 0.6 : 1));
    if (!pointer.down) want.y += rise * 0.85;
    v.lerp(want, ease(go || rise ? 2.6 : 1.9, dt));

    const free = this.spare.copy(eye).addScaledVector(v, dt).clone();
    eye.copy(free);
    rooms.push(eye, ROUND);
    rooms.push(eye, ROUND);
    // The last air is under the ceiling of the small room. The eye looks out of the water there, no higher.
    if (eye.x * side > size.k && eye.y > size.U && eye.z < size.deep.child) {
      const over = eye.y - size.level;
      if (over > 0.34) {
        eye.y = size.level + 0.34;
        v.y = Math.min(0, v.y);
      } else if (Math.abs(over) < 0.08 && !rise && !(pointer.down && Math.abs(want.y) > 0.2)) eye.y += (size.level + (over < 0 ? -0.09 : 0.1) - eye.y) * ease(4, dt);
      this.wake = (this.wake ?? 0) - dt;
      if (over > -0.1 && over < 0.3 && v.lengthSq() > 0.06 && this.wake < 0) {
        this.wake = 0.7;
        rooms.air.stir(eye.x, eye.z, 0.45);
      }
    }
    // A wall takes away the speed that goes into it.
    const back = free.subVectors(eye, free);
    const hard = back.length();
    if (hard > 1e-5) {
      back.divideScalar(hard);
      const into = v.dot(back);
      if (into < 0) v.addScaledVector(back, -into);
      if (into < -0.45 && game.time > (this.knock ?? 0)) {
        this.knock = game.time + 0.6;
        sound.tap();
      }
    }
    this.q.copy(this.view(this.ahead(), game.calm ? 0 : -this.turn * 0.02));
    this.ray.copy(this.point(tall));
    this.pay(dt);

    this.play();
    this.passBy(dt);
    this.talk(dt);
    this.find(dt);
    if (this.bus && eye.z < 0.3) {
      if (v.z < -0.3) this.stay();
      eye.z = Math.min(0.3, eye.z + dt * 1.2);
      v.z = Math.max(0, v.z);
    }
    if (eye.z < -0.35) this.leave();
  }

  /** Where the pointer points, or straight ahead if nobody has used it for a while. */
  point(tall) {
    const { game } = this;
    const { pointer } = game.input;
    const used = pointer.down || performance.now() / 1000 - pointer.moved < 6;
    const d = new THREE.Vector3(used ? pointer.x * tall * game.camera.aspect : 0, used ? pointer.y * tall : 0, -1).normalize();
    return d.applyQuaternion(this.q).applyAxisAngle(UP, -this.north);
  }

  /** The lamp: it goes over from the boat to the eye, and back. */
  shine(dt) {
    const { game, rooms, eye, ray, lampK: k } = this;
    const { sub, pipe, pilot } = game;
    const far = eye.z > 0.05 ? rooms.look(eye, ray, 14) : 6;
    this.far += (far - this.far) * ease(9, dt);
    this.spot.copy(eye).addScaledVector(ray, far);
    this.power += ((pilot.lampOn ? 1 : 0) - this.power) * ease(pilot.lampOn ? 7 : 12, dt);
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(this.q);
    const at = game.camera.position.clone().addScaledVector(right, 0.17);
    at.y += 0.12;
    const to = rooms.toTown(this.spot.x, this.spot.y, this.spot.z).sub(at).normalize();
    this.aim.lerp(to, this.phase === "swim" ? ease(11, dt) : 1).normalize();
    // Gentler on near walls, like an eye.
    const strong = this.power * (game.look.on ? 2.4 : 1.9) * (0.55 + 0.45 * Math.min(1, this.far / 2.4));
    const { uLampPos, uLampDir, uLampColor, uLampCone, uLampFall } = shared;
    uLampPos.value.lerpVectors(sub.lampPoint, at, k);
    uLampDir.value.lerpVectors(this.boatAim, this.aim, k).normalize();
    const { r, g, b } = this.from.color;
    uLampColor.value.setRGB(r * (1 - k) + strong * k, g * (1 - k) + strong * 0.78 * k, b * (1 - k) + strong * 0.5 * k);
    uLampCone.value.set(BOAT.cone[0] + (EYE.cone[0] - BOAT.cone[0]) * k, BOAT.cone[1] + (EYE.cone[1] - BOAT.cone[1]) * k);
    uLampFall.value = BOAT.fall + (EYE.fall - BOAT.fall) * k * k;
    this.lens(pipe.lampCamera, k > 0.5 ? EYE : BOAT);
  }
  lens(camera, { fov, near, far }) {
    here.uLens.value.set(near, far);
    if (camera.fov === fov) return;
    Object.assign(camera, { fov, near, far });
    camera.updateProjectionMatrix();
  }

  /** The boat glides to its place and waits there. */
  park(dt) {
    const { game, rooms, from, berth, boat } = this;
    const { sub, pilot, time, calm } = game;
    const sway = calm ? 0 : 1;
    let moving = 0;
    if (this.phase === "in") {
      const k = glide(part(this.t, 0, 3.1), 1.7, 0);
      moving = 1 - part(this.t, 0, 3.1);
      boat.x = from.boat.x + (berth.x - from.boat.x) * k;
      boat.y = from.boat.y + (berth.y - from.boat.y) * k;
      boat.z = from.boat.z + (berth.z - from.boat.z) * k;
      boat.yaw = from.yaw + turnTo(from.yaw, berth.yaw) * soft(this.t, 0.2, 3.1);
    } else if (this.phase === "swim") {
      const { rest } = this;
      if (rest && boat.z !== rest.z) {
        const k = soft(this.t, 0.5, 8);
        moving = 0.3 * Math.sin(k * Math.PI);
        for (const a of ["x", "y", "z"]) boat[a] = berth[a] + (rest[a] - berth[a]) * k;
      }
    } else {
      // It turns to the street, so nobody has to back out.
      boat.yaw += turnTo(boat.yaw, this.leaveTo) * ease(1.7, dt);
      moving = 0.35;
    }
    const p = rooms.toTown(boat.x, boat.y + Math.sin(time * 1.1) * 0.05 * sway, boat.z);
    sub.group.position.copy(p);
    sub.group.rotation.set(Math.sin(time * 0.8) * 0.018 * sway, boat.yaw + this.north, Math.sin(time * 0.63) * 0.03 * sway);
    sub.update(dt, 2 + moving * 20);
    this.boatAim ??= from.aim.clone();
    // On the way back the pilot points it again.
    if (this.phase !== "out") {
      const look = this.out(new THREE.Vector3(Math.sin(boat.yaw), -0.12, Math.cos(boat.yaw)).normalize());
      this.boatAim.lerp(look, ease(this.phase === "in" ? 1.4 : 3, dt)).normalize();
    }
    sub.aim(this.boatAim);
    sub.group.updateMatrixWorld();
    game.carry(dt);
    sub.setLamp(this.dark ? 0.03 : 1);
    rooms.toTown(boat.x, boat.y, boat.z, pilot.p);
    // What stands between the picture and the boat makes room, and then what stands before the eye.
    const k = this.phase === "in" ? soft(this.t, 0, 1.2) : this.phase === "out" ? 1 - soft(this.t, 0.8, 2.2) : 1;
    const near = this.out(this.ray).multiplyScalar(0.4).add(game.camera.position);
    shared.uSubPos.value.lerpVectors(p, near, k);
    if (this.phase !== "out") shared.uPeek.value = from.peek * (1 - k);
    // Its lamp looks in at the window of the living room.
    const wait = here.uWait.value[0];
    if (!this.bus) {
      // The further away it waits, the brighter it is.
      const full = 1.2 * (1 + (2 - boat.z) ** 2 * 0.018);
      const power = berth.blind || this.phase === "out" ? 0 : this.phase === "in" ? full * soft(this.t, 2.2, 3.6) : full;
      wait.set(boat.x, boat.y - 0.8, boat.z + 2, this.phase === "back" ? wait.w * Math.exp(-dt * 3) : wait.w + (power - wait.w) * ease(3, dt));
    }
  }

  /** What Mara says about the rooms, one thing after the other. */
  say(key, options) {
    this.game.say(HOUSE[key], options);
    this.said = this.game.time;
  }
  get silent() {
    const { hud, time } = this.game;
    return !hud.queue.length && time > hud.until + 0.7 && time > this.said + 1.2;
  }
  talk(dt) {
    const { game, rooms, eye, size, side } = this;
    const { lodgers } = rooms;
    if (lodgers.known > 0.3) game.once("octopus", () => {
      this.say("octopus", { urgent: true });
      game.sound.bloop();
    });
    const small = eye.x * side > size.k && eye.y > size.U && eye.z < size.deep.child;
    this.below = small && !this.above ? (this.below ?? 0) + dt : 0;
    this.over = this.above ? (this.over ?? 0) + dt : 0;
    if (small && here.uCharge.value > 0.3 && this.power < 0.1 && game.said.has("stars")) game.once("glow", () => {
      game.sound.glow();
      this.say("glow", { urgent: true });
    });
    // A thing has to be near, in view and in plain sight for a moment.
    const forward = this.ahead();
    const open = this.sights.filter(({ key, first }) => !game.said.has(key) && (!first || game.said.has(first)));
    for (const one of open) {
      const to = this.spare.subVectors(one.at, eye);
      one.far = to.length();
      const seen = one.far < one.near && to.divideScalar(one.far).dot(forward) > 0.8 && rooms.look(eye, to, one.far) > one.far - 0.45;
      one.stay = seen ? one.stay + dt : 0;
      if (one.stay > 0.3) one.seen = game.time;
    }
    if (!this.silent || this.bus) return;
    if (this.over > 0.9) game.once("air", () => this.say("air"));
    else if (this.below > 2.5 && !game.said.has("air")) game.once("mirror", () => this.say("mirror"));
    if (this.over > 2 && !game.drawing && this.silent) game.once("box", () => this.say("box"));
    if (this.over > 3 && game.drawing && this.silent) game.once("stars", () => this.say("stars"));
    if (!this.silent) return;
    // What somebody saw while Mara was still talking she remembers for some seconds, unless they have left it behind.
    const last = open.filter((one) => game.time - one.seen < 4 && one.far < one.near * 1.6).sort((a, b) => b.seen - a.seen || a.far / a.near - b.far / b.near)[0];
    if (last) game.once(last.key, () => {
      this.say(last.key);
      if (last.key === "cup") game.sound.clicks();
    });
  }

  /** Whoever brushes over the keys of the piano plays the tune of the rafts, note by note. */
  play() {
    const { game, eye, keys } = this;
    if (!keys) return;
    const on = Math.abs(eye.z - keys.z) < 0.72 && Math.hypot(eye.x - keys.x, eye.y - keys.y) < 0.52;
    this.stroke += on && this.keyed ? Math.abs(eye.z - this.keyed.z) + Math.abs(eye.x - this.keyed.x) * 0.5 : 0;
    // Never faster than up there, or nobody would know it again.
    if (on && (!this.keyed || this.stroke > 0.08) && game.time > this.nextNote) {
      this.stroke = 0;
      this.nextNote = game.time + 0.24;
      const notes = TUNE.filter(Boolean);
      game.sound.key(notes[this.notes++ % notes.length]);
      if (this.notes === 1) game.once("piano", () => this.say("piano", { urgent: true }));
      if (this.notes === 9) game.once("tune", () => {
        this.say("tune");
        game.after(Math.max(0, game.hud.until - game.time) + 4.4, () => game.sound.radio());
      });
    }
    this.keyed = on ? { x: eye.x, z: eye.z } : null;
  }

  /** The tin box on the wardrobe, and the sheet of paper in it. */
  find(dt) {
    const { game, rooms, eye } = this;
    if (game.drawing || this.bus) return;
    const near = this.above && eye.distanceTo(rooms.tin.place) < 1.3 && this.v.length() < 0.7;
    this.hold = clamp((this.hold ?? 0) + (near ? dt / 1.35 : -dt * 1.6), 0, 1);
    if (this.hold < 1) return;
    this.hold = 0;
    this.box = { t: 0 };
    game.sound.lid();
    game.input.release();
  }
  unpack(dt) {
    const { game, rooms, eye, v, box } = this;
    const { tin } = rooms;
    box.t += dt;
    v.multiplyScalar(Math.exp(-dt * 4));
    eye.addScaledVector(v, dt);
    rooms.push(eye, ROUND);
    eye.y += (this.size.level + 0.27 - eye.y) * ease(2, dt);
    const to = this.spare.subVectors(tin.place, eye);
    this.yaw += turnTo(this.yaw, Math.atan2(to.x, to.z)) * ease(3, dt);
    this.pitch += (Math.atan2(to.y + 0.12, Math.hypot(to.x, to.z)) - this.pitch) * ease(3, dt);
    this.turn = 0;
    this.q.copy(this.view(this.ahead()));
    this.ray.copy(this.ahead());
    this.pay(dt);
    tin.set(soft(box.t, 0.1, 1.1));
    // The sheet rises, comes over and unrolls.
    const { paper } = tin;
    const k = soft(box.t, 0.9, 2.5);
    paper.visible = box.t > 0.9;
    const near = this.ahead().multiplyScalar(0.44).add(eye);
    near.y -= 0.01;
    paper.position.copy(tin.place).lerp(near, k);
    paper.position.y += Math.sin(k * Math.PI) * 0.16;
    paper.quaternion.setFromAxisAngle(UP, -this.north).multiply(this.q);
    paper.scale.setScalar((0.1 + 0.235 * k) * Math.min(1, game.camera.aspect / 1.45));
    paper.material.uniforms.uRoll.value = 1 - soft(box.t, 1.4, 2.8);
    if (box.t > 1.4 && !box.rustled) {
      box.rustled = true;
      game.sound.paper();
    }
    if (box.t < 3.5) return;
    paper.visible = false;
    this.box = null;
    game.drawing = "basket";
    this.found = true;
    game.onDrawing?.(tin.canvas, HOUSE[game.guest ? "drawingGuest" : "drawing"]);
  }

  /** The Night Bus swims past the windows, once, and its light walks over your walls. */
  passBy(dt) {
    const { game, rooms, eye, size } = this;
    const { bus, sound, time } = game;
    if (!this.bus) {
      if (this.passed || this.t < 24 || eye.z > size.deep.living || this.above || !this.silent || game.done) return;
      this.passed = true;
      const lane = this.findLane();
      if (!lane) return;
      const way = eye.x > 0 ? 1 : -1;
      const x = -way * Math.min(COMES, way > 0 ? -lane.from : lane.to);
      const from = lane.at(x);
      const p = rooms.toTown(x, from.y, from.z);
      const d = this.out(new THREE.Vector3(way, 0, 0));
      bus.place(p.x, p.y, p.z, d.x, d.z);
      bus.lights.value = bus.jaw.value = 0;
      bus.tuck.value = 1;
      bus.pose(time, 3);
      this.bus = { lane, way, speed: PASSING, stare: 0, near: 0, calm: 1, wide: 0, t: 0, first: !game.met };
      // Somebody up there has seen it coming, and puts out the lamp of the boat.
      this.dark = true;
      sound.lamp(false);
      return;
    }
    const one = this.bus;
    one.t += dt;
    const head = rooms.toHouse(bus.head);
    const hole = this.opening();
    const middle = hole ? hole.x : Math.sign(eye.x) * (size.k + 1.6);
    const gap = (head.x - middle) * one.way;
    // A lamp in there makes it curious. It comes to the window and looks in, but the door is too small for it.
    const curious = hole && this.power > 0.4 && gap > -14 && gap < LOOKS + 1.4 && one.stare < 6;
    if (curious && gap > -0.5) one.stare += dt;
    // If somebody wants to go home it does not stay long.
    const pace = this.wish ? 5.6 : PASSING;
    one.speed += ((curious ? clamp((LOOKS + 0.1 - gap) * 0.8, 0.06, pace) : pace) - one.speed) * ease(curious ? 3 : 0.9, dt);
    one.near += ((curious ? soft(gap, -10, -1.5) : 0) - one.near) * ease(1.6, dt);
    const next = one.lane.at(head.x + one.way * 4);
    const low = this.floor(head.x, next.z) + (hole === rooms.plan.windows[0] ? 1.8 : 1.3);
    if (hole) next.y += (Math.max(low, hole.y - 0.5) - next.y) * one.near;
    next.z += (one.lane.close - next.z) * one.near;
    bus.swim(dt, time, rooms.toTown(next.x, next.y, next.z), one.speed, 1.5);
    // While it looks, it holds its breath, and its own lights go down.
    one.calm += ((curious && gap > -2 ? 0.22 : 1) - one.calm) * ease(1.4, dt);
    bus.lights.value = soft(one.t, 0, 2.5) * one.calm;
    bus.jaw.value = 0.16 * (1 - one.calm);
    // Its eye opens wide, finds you, and blinks.
    one.wide += ((curious && gap > -0.7 ? 1 : 0) - one.wide) * ease(3, dt);
    const to = this.spare.set((head.x - one.way * LOOKS - eye.x) * one.way, eye.y - head.y - 0.52, head.z + 1.5 - eye.z);
    to.multiplyScalar(0.24 / to.length());
    const lid = Math.min(1, Math.abs(one.stare - 2.1) * 9, Math.abs(one.stare - 4.3) * 9, Math.abs(one.stare - 4.7) * 9);
    bus.eye.value.set(to.x, to.y, lid, one.wide);
    this.beast = clamp(1 - Math.abs(gap - 12) / 34, 0, 1) * 0.9;
    // As long as it is there, no daylight comes in.
    here.uBright.value = 1 - 0.6 * soft(gap, -1, 4) * (1 - soft(gap, LENGTH - 9, LENGTH - 1));
    if (gap > -16 && !one.hushed) {
      one.hushed = true;
      sound.hunt();
      this.say(one.first ? (game.guest ? "firstGuest" : "first") : "hush", { urgent: true });
    }
    // Two of its windows at a time shine in: one goes, the next one comes.
    const u = (gap - FIRST) / APART;
    const i = clamp(Math.floor(u), 0, PANES - 1);
    const f = clamp(u - i, 0, 1);
    const strong = 3 * bus.lights.value * (1 - soft(gap, FIRST + PANES * APART, FIRST + PANES * APART + 5));
    here.uWaitColor.value.setRGB(1, 0.5, 0.17);
    here.uEvery.value = 1;
    const turn = u < 0 || i === PANES - 1 ? 0 : f;
    for (const [n, k] of [[i, Math.cos(turn * 1.5708)], [Math.min(i + 1, PANES - 1), Math.sin(turn * 1.5708)]]) {
      const x = head.x - one.way * (FIRST + n * APART);
      const { y, z } = one.lane.at(x);
      here.uWait.value[n - i].set(x, y + 0.42, z + 1.4, strong * k * k);
    }
    if (gap < LENGTH + 5 && one.t < 50) return;
    this.calm();
    game.met = true;
    this.say(one.stare > 2 ? "looked" : "gone", { urgent: true });
    // Somebody wanted to go home meanwhile.
    if (this.wish) game.after(2.4, () => game.visit === this && this.leave());
  }
  /** The window, or the door, through which somebody in the street could see the eye. */
  opening() {
    const { rooms, size, eye } = this;
    const part = (x) => (Math.abs(x) < size.h ? 0 : Math.sign(x));
    return rooms.plan.windows.filter((one) => one.y > size.U === eye.y > size.U && part(one.x) === part(eye.x)).sort((a, b) => Math.abs(a.x - eye.x) - Math.abs(b.x - eye.x))[0] ?? null;
  }
  /** Nobody goes out while it is there. */
  stay() {
    if (this.warned) return;
    this.warned = true;
    this.say("wait", { urgent: true });
  }
  /** Where it finds room to swim along the front of the house: how far from the wall, and how high. */
  findLane() {
    const { rooms, game, size, eye, rest } = this;
    const free = (x, up, z, r) => {
      const p = rooms.toTown(x, 0, z);
      return !game.solid.blocked(p.x, p.z, up + game.view.groundAt(p.x, p.z), r);
    };
    // Between the house and the boat. If the boat has to stay at the window, behind it.
    const far = rest ? [-4.7, -5.2, -5.8, -6.6, -7.6, -8.8, -10.2] : [-9.6, -10.4, -11.8, -13.2];
    for (const up of eye.y > size.U ? [size.U + 1.2, size.U + 2.2] : [2.3, 2.9, 3.8]) {
      const list = [];
      for (const way of [1, -1])
        for (let x = way > 0 ? 0 : -2; Math.abs(x) <= COMES; x += way * 2) {
          const z = far.find((one) => free(x, up, one, 1.6));
          if (z === undefined) break;
          list.push({ x, z, y: this.floor(x, z) + up });
        }
      const [from, to] = [Math.min(...list.map((one) => one.x)), Math.max(...list.map((one) => one.x))];
      if (!list.length || from > -10 || to < 10) continue;
      // It bends gently around whatever stands in the way. Where the street ends, it swims up and over the roofs.
      const at = (x) => {
        const inside = clamp(x, from, to);
        let [y, z] = [-Infinity, Infinity];
        for (const one of list) {
          const away = Math.abs(inside - one.x);
          y = Math.max(y, one.y - away * 0.4);
          z = Math.min(z, one.z + away * 0.35);
        }
        return { x, y: y + Math.abs(x - inside), z };
      };
      if (rest && [-3, 0, 3].some((x) => at(rest.x + x).z < rest.z + 3.6)) continue;
      const close = [-3, -3.5].find((z) => [-3, 0, 3].every((x) => free(x, up, z, 1.35)));
      return { at, from, to, close: rest && close ? close : at(0).z };
    }
    return null;
  }
  /** The street outside is empty again, and the boat puts its lamp back on. */
  calm() {
    const { game } = this;
    if (!this.bus) return;
    this.bus = null;
    this.dark = false;
    this.beast = 0;
    game.sound.lamp(true);
    game.bus.mesh.visible = false;
    game.bus.lights.value = here.uBright.value = 1;
    game.bus.jaw.value = game.bus.tuck.value = 0;
    game.bus.eye.value.set(0, 0, 1, 0);
    here.uWaitColor.value.setRGB(1, 0.72, 0.4);
    here.uEvery.value = 0;
    here.uWait.value[0].w = here.uWait.value[1].w = 0;
  }

  /** Back to the boat: along the hose, as fast as it reels in. */
  leave() {
    const { game, rooms, eye, boat } = this;
    if (this.phase !== "swim" || this.box) return;
    if (this.bus?.hushed) {
      this.wish = true;
      this.stay();
      return;
    }
    // Nobody has seen it yet, so it does not come.
    this.calm();
    // What Mara is saying now she may finish. The rest was about the rooms.
    game.hud.queue.length = 0;
    game.hud.tip("");
    game.hud.way(false);
    game.input.release();
    game.pilot.lampOn = true;
    game.onLamp?.(true);
    this.t = 0;
    this.phase = "back";
    this.hold = 0;
    this.start = this.q.clone();
    // The boat will look along the wall, to the side with more room.
    const p = rooms.toTown(boat.x, boat.y, boat.z);
    const free = [1, -1].map((s) => game.solid.look(p, this.out(new THREE.Vector3(s, 0.02, -0.35).normalize()), 40, 1.2));
    this.leaveTo = (free[0] >= free[1] ? 1 : -1) * (Math.PI / 2 + 0.35);
    // The way it takes: the line of the hose without its small bends, kept clear of the walls.
    const line = rooms.hose.points.filter((one) => one.z > 0.15);
    const way = [eye.clone()];
    for (let i = line.length - 3; i >= 0; i -= 2) {
      const mean = new THREE.Vector3();
      let n = 0;
      for (let j = Math.max(0, i - 4); j <= Math.min(line.length - 1, i + 4); j++, n++) mean.add(line[j]);
      mean.divideScalar(n);
      mean.y += 0.16;
      rooms.push(mean, 0.16);
      way.push(mean);
    }
    way.push(new THREE.Vector3(0, 1.36, 0.1));
    this.way = way;
    this.marks = [0];
    for (let i = 1; i < way.length; i++) this.marks.push(this.marks[i - 1] + way[i].distanceTo(way[i - 1]));
    this.long = this.marks.at(-1);
    this.last = clamp(this.long / 4.2, 0.35, 3.4);
    if (eye.z < 0.1) return this.emerge();
    if (this.long > 1.5) game.sound.reel(this.last);
  }
  along(s, into) {
    const { way, marks } = this;
    let i = 1;
    while (i < marks.length - 1 && marks[i] < s) i++;
    return into.lerpVectors(way[i - 1], way[i], clamp((s - marks[i - 1]) / Math.max(1e-4, marks[i] - marks[i - 1]), 0, 1));
  }
  reel(dt) {
    const { game, eye, long, last } = this;
    if (game.calm) {
      game.fadeTo = 0;
      if (this.t > 0.9) this.emerge();
      return;
    }
    const k = part(this.t, 0, last);
    const s = long * glide(k, 0, Math.min(2.2, (2.6 * last) / Math.max(0.5, long)));
    const before = eye.clone();
    eye.copy(this.along(s, this.spare));
    this.v.subVectors(eye, before).divideScalar(Math.max(dt, 1e-3));
    // It looks back into the rooms it is pulled out of.
    const back = this.along(Math.max(0, s - 1.5), new THREE.Vector3()).sub(eye);
    back.y = back.y * 0.6 + 0.02;
    if (back.lengthSq() > 0.05) this.facing = (this.facing ?? back.clone().normalize()).lerp(back.normalize(), ease(7, dt)).normalize();
    if (this.facing) {
      this.ray.copy(this.facing);
      this.q.slerpQuaternions(this.start, this.view(this.facing), soft(this.t, 0, Math.min(0.9, last)));
    }
    this.pay(dt);
    if (k >= 1) this.emerge();
  }
  /** The eye is out of the house again. */
  emerge() {
    const { game, rooms, boat } = this;
    this.phase = "out";
    this.t = 0;
    this.from.p.copy(this.eye);
    this.from.q.copy(this.q);
    this.pull = this.v.clone().setY(0.3).setZ(Math.min(-1.6, this.v.z));
    rooms.hose.points = [];
    rooms.hose.draw();
    game.pipe.lampCamera.layers.enable(1);
    const p = rooms.toTown(boat.x, boat.y, boat.z);
    game.pilot.place(p.x, p.y, p.z, this.leaveTo + this.north);
    if (game.calm) {
      this.t = 9;
      boat.yaw = this.leaveTo;
      game.fadeTo = 1;
    }
  }
  flyOut(dt) {
    const { game, rooms, eye, from, pull } = this;
    const { t } = this;
    // It is still moving, and slows down.
    const run = (1 - Math.exp(-t * 0.9)) / 0.9;
    eye.copy(from.p).addScaledVector(pull, run);
    this.q.copy(from.q).slerp(this.view(this.spare.set(-eye.x, 1.2 - eye.y, 1.3 - eye.z).normalize().clone()), soft(t, 0, 0.8));
    this.ray.set(0, 0, 1);
    this.lampK = 1 - soft(t, 0.4, 1.8);
    this.wider = 6 * (1 - soft(t, 0.3, 2.2));
    rooms.door.set(0.97 * (1 - soft(t, 0.5, 2)));
    if (t > 0.5 && !this.shutting) {
      this.shutting = true;
      game.sound.creak(true);
    }
    void dt;
  }
  /** The picture floats back to its place behind the boat. */
  dock(dt) {
    const { game } = this;
    const { camera, pilot, input, solid } = game;
    const [p, q] = [camera.position.clone(), camera.quaternion.clone()];
    pilot.yaw = this.boat.yaw + this.north;
    pilot.follow(dt, game.time, input, solid);
    this.from.color.copy(shared.uLampColor.value);
    this.boatAim?.copy(pilot.aim);
    const k = soft(this.t, 0.5, 2.9);
    camera.position.lerpVectors(p, camera.position.clone(), k);
    camera.quaternion.slerpQuaternions(q, camera.quaternion.clone(), k);
    if (this.t >= 2.9) game.back();
  }

  /** The tag on the tin box, and the ring that fills beside it. */
  tags() {
    const { game, rooms, eye } = this;
    const glass = game.glass(true);
    const { tin } = rooms;
    if (this.above && !game.drawing && !this.box) {
      const p = rooms.toTown(tin.place.x, tin.place.y + 0.2, tin.place.z);
      glass.put("tin", p.x, p.y, p.z, "Tin box", "tin", 1, "Hold still");
    }
    glass.hang();
    const p = this.hold > 0 ? rooms.toTown(tin.place.x, tin.place.y, tin.place.z) : null;
    glass.ring(p, this.hold ?? 0);
    void eye;
  }

  /** The light of this moment: what the lamp throws back from the wall, and the cabin of the boat outside. */
  lights(set) {
    const { game, rooms, spot, ray, far, lampK: k } = this;
    const g = game.sub.group.position;
    const cabin = this.dark ? 0.15 : 1;
    // The realistic look works this out by itself.
    const back = (game.look.on ? 0 : this.power) * k * 0.3 * (0.4 + 0.6 * Math.min(1, far / 2));
    const p = rooms.toTown(spot.x - ray.x * 0.22, spot.y - ray.y * 0.22, spot.z - ray.z * 0.22, this.spare);
    set(0, p.x, p.y, p.z, 2.8, back, back * 0.7, back * 0.42);
    set(1, g.x, g.y + 1.7, g.z, 11 - 5.6 * k, 0.52 * cabin, 0.37 * cabin, 0.21 * cabin);
    game.sub.body.material.uniforms.uGlow.value = cabin;
    game.busLights(set);
  }
  casters() {
    const { game, rooms } = this;
    return this.phase === "swim" || this.phase === "back" ? rooms.casters : [...game.casters(), ...rooms.casters];
  }

  /** Puts everything back as it is outside. */
  close() {
    const { game, rooms } = this;
    this.calm();
    const { camera, pipe } = game;
    game.hud.way(false);
    camera.near = 0.15;
    shared.uDoor.value = 0;
    shared.uHouseSize.value.set(0, 0, 0, 0);
    shared.uLampCone.value.set(...BOAT.cone);
    shared.uLampFall.value = BOAT.fall;
    this.lens(pipe.lampCamera, BOAT);
    pipe.lampCamera.layers.set(1);
    pipe.room = null;
    pipe.beam.uniforms.uHaze.value = HAZE;
    here.uWait.value[0].w = here.uWait.value[1].w = here.uAir.value = 0;
    game.snow.material.uniforms.uBox.value = 34;
    game.snow.visible = true;
    rooms.tin.paper.visible = false;
    rooms.door.set(0);
    rooms.group.visible = false;
  }
}
