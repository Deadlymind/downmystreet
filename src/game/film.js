// The evening the sea came: one shot, from your street up to the open sea and three hundred years on.
import * as THREE from "../../vendor/three.module.min.js";
import { floodAt, SEA, shared } from "../render/water.js";
import { Boats, makeSpray } from "../world/evening.js";
import { waveAt } from "../world/waves.js";

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** From 0 to 1 between two moments, soft at both ends. */
const between = (t, from, to) => {
  const k = clamp((t - from) / (to - from), 0, 1);
  return k * k * (3 - 2 * k);
};
const turnTo = (from, to) => ((((to - from) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
const mix = (a, b, k) => a + (b - a) * k;
const EYE = 1.95;
/** When the wave sets out at the end of the street, and when it reaches you. */
const COME = 4;
const HIT = 10;

/** Finds a place to stand: on the street, with the front of the house before you and a long view to one side. */
export function findSpot(town, solid, loose) {
  const { gate, home } = town;
  const y = 2.7;
  const taken = [[loose.cars, 3.3], [loose.buses, 7], [loose.lamps, 1.5], [loose.trees, 2.6], [loose.stops, 1.4]];
  const clear = (x, z) => {
    for (const [list, r] of taken) for (let i = 0; i < list.length; i += 8) if (Math.abs(list[i] - x) < r && Math.abs(list[i + 2] - z) < r && Math.hypot(list[i] - x, list[i + 2] - z) < r) return false;
    return true;
  };
  const open = (x, z, turn, most) => {
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
    let t = 1;
    while (t < most && !solid.blocked(x + dx * t, z + dz * t, y, 0.5)) t += t < 20 ? 1 : 2.2;
    return Math.min(t, most);
  };
  /** How much of the street parked cars and lamps hide: the more, the closer they stand before you. */
  const hidden = (x, z, turn) => {
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
    let sum = 0;
    for (const [list, half] of [[loose.cars, 2.3], [loose.buses, 5], [loose.trees, 1.2], [loose.lamps, 0.3]])
      for (let i = 0; i < list.length; i += 8) {
        const [ax, az] = [list[i] - x, list[i + 2] - z];
        const far = ax * dx + az * dz;
        if (far < 2 || far > 45) continue;
        const aside = Math.abs(ax * dz - az * dx) / far;
        sum += clamp((half / far - aside + 0.22) / 0.44, 0, 1) * Math.min(1, half * 3.2 / far);
      }
    return sum;
  };
  const longest = (x, z, steps) => {
    let best = { far: 0, turn: 0 };
    for (let i = 0; i < steps; i++) {
      const turn = (i / steps) * Math.PI * 2;
      const far = open(x, z, turn, 240);
      if (far > best.far) best = { far, turn };
    }
    return best;
  };
  const face = Math.atan2(gate.nx, gate.nz);
  const ideal = clamp(7 + Math.min(home.top, 14) * 0.85, 11, 19);
  const list = [];
  if (!gate.roof)
    for (let r = 7; r <= 27; r += 1.6)
      for (let a = -9; a <= 9; a++) {
        const turn = face + a * 0.125;
        const [x, z] = [gate.wx + Math.sin(turn) * r, gate.wz + Math.cos(turn) * r];
        if (solid.blocked(x, z, y, 1.5) || !clear(x, z) || open(x, z, turn + Math.PI, r - 1.4) < r - 1.5) continue;
        list.push({ x, z, score: Math.cos(a * 0.125) * 5 - Math.abs(r - ideal) * 0.32 });
      }
  // Not every one gets the long look: the best few of each corner are enough.
  list.sort((a, b) => b.score - a.score);
  const few = [];
  for (const one of list) if (few.length < 16 && few.every((other) => Math.hypot(other.x - one.x, other.z - one.z) > 2.6)) few.push(one);
  if (!few.length)
    for (const node of town.nodes.filter((one) => one.to.length).sort((a, b) => Math.hypot(a.x - gate.x, a.z - gate.z) - Math.hypot(b.x - gate.x, b.z - gate.z)).slice(0, 12)) if (!solid.blocked(node.x, node.z, y, 1.2)) few.push({ x: node.x, z: node.z, score: 0 });
  if (!few.length) few.push({ x: gate.x, z: gate.z, score: 0 });
  let best = null;
  for (const one of few) {
    const view = longest(one.x, one.z, 40);
    const score = one.score + Math.min(view.far, 170) * 0.055 - Math.min(hidden(one.x, one.z, view.turn), 2) * 3.2;
    if (!best || score > best.score) best = { ...one, ...view, score };
  }
  for (let i = -4; i <= 4; i++) {
    const far = open(best.x, best.z, best.turn + i * 0.03, 240);
    if (far > best.far + 4) best = { ...best, far, turn: best.turn + i * 0.03 };
  }
  return best;
}

/** The best way to look over the drowning roofs: many of them, some still standing high, not far from the sunset. */
function widest(town, solid, spot, level, sunset) {
  let best = { score: -Infinity, turn: sunset };
  for (let i = -12; i <= 12; i++) {
    const turn = sunset + i * 0.1;
    const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
    let free = 1;
    while (free < 150 && !solid.blocked(spot.x + dx * free, spot.z + dz * free, level, 1)) free += 2;
    let roofs = 0;
    for (const house of town.buildings) {
      const [ax, az] = [house.x - spot.x, house.z - spot.z];
      const far = Math.hypot(ax, az);
      if (far < 26 || far > 260 || house.area < 30 || (ax * dx + az * dz) / far < 0.88) continue;
      roofs += clamp((house.top - level + 11) / 12, 0, 2.2) / (0.6 + far / 90);
    }
    const score = Math.min(free, 90) * 0.05 + Math.min(roofs, 26) * 0.22 + Math.cos(turn - sunset) * 3.2;
    if (score > best.score) best = { score, turn };
  }
  return best.turn;
}

export class Film {
  constructor(game) {
    this.game = game;
    this.t = 0;
    const { town, solid, view, surface, name } = game;
    const { gate, home } = town;
    this.spot = findSpot(town, solid, view.world.loose);
    const { x, z, turn, far } = this.spot;
    this.street = turn;
    this.start = Math.min(far + 25, 150);
    this.wave = { x: -Math.sin(turn), z: -Math.cos(turn) };
    this.home = Math.atan2(gate.wx - x, gate.wz - z);
    this.homeFar = Math.max(6, Math.hypot(gate.wx - x, gate.wz - z));
    // How high the houses are: first your own, then the town around it.
    this.roof = clamp(home.top + 0.4, 4.6, 17);
    let high = this.roof;
    for (const house of town.buildings) if (house.area > 40 && Math.hypot(house.x - x, house.z - z) < 260) high = Math.max(high, house.top);
    this.high = clamp(high + 2, this.roof + 6, SEA);
    this.sunk = HIT + 6;
    this.open = this.sunk + 1.4 + clamp((this.high - this.roof) / 14, 2.6, 5.4);
    this.end = this.open + 7.6;
    // The sun goes down at the end of your street.
    this.sun = turn + 0.16;
    const late = game.sun.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), game.turn);
    this.sunLate = Math.atan2(late.x, late.z);
    this.sunTurn = turnTo(this.sun, this.sunLate) + 6.28318;
    this.lamps = [];
    const { lamps } = view.world.loose;
    for (let i = 0; i < lamps.length; i += 8) {
      const away = Math.hypot(lamps[i] - x, lamps[i + 2] - z);
      if (away < 70) this.lamps.push({ x: lamps[i] + Math.cos(lamps[i + 3]) * 1.12, z: lamps[i + 2] - Math.sin(lamps[i + 3]) * 1.12, away });
    }
    this.lamps.sort((a, b) => a.away - b.away);
    this.door = { x: gate.wx + gate.nx * 0.7, z: gate.wz + gate.nz * 0.7 };
    this.done = new Set();
    this.wide = widest(town, solid, this.spot, this.roof + 8, this.sun);
    // The boats that were ready: they gather over the roofs, in the open part of the picture.
    const { trees } = view.world.loose;
    // Not through a treetop, and not over a roof that lies just below the water.
    const crown = (bx, bz) => {
      for (let i = 0; i < trees.length; i += 8) if (Math.abs(trees[i] - bx) < 5.5 && Math.abs(trees[i + 2] - bz) < 5.5) return true;
      return false;
    };
    const boats = [];
    for (let i = 0; i < 640 && boats.length < 17; i++) {
      // In the middle of the picture first, then further to the sides.
      const a = this.wide + (((i * 0.618) % 1) - 0.5) * (i < 200 ? 1.5 : 2.6);
      const r = 17 + ((i * 0.381966 + 0.1) % 1) ** 1.4 * 95;
      const [bx, bz] = [x + Math.sin(a) * r, z + Math.cos(a) * r];
      if (solid.blocked(bx, bz, this.roof - 1.6, 3.2) || crown(bx, bz) || boats.some((one) => Math.hypot(one.x - bx, one.z - bz) < 9)) continue;
      boats.push({ x: bx, z: bz, y: 0, turn: a + (((i * 0.7548) % 1) - 0.5) * 2.2 });
    }
    this.boats = boats.length ? new Boats(boats) : null;
    // The way to the rafts leads around the towers that still stand there. Without such a way the picture goes dark for a moment.
    const goal = game.shot("title").p;
    this.side = new THREE.Vector3(z - goal.z, 0, goal.x - x).normalize();
    const free = (bend) => {
      for (let i = 0; i <= 40; i++) {
        const [px, pz] = this.way(i / 40, goal, bend);
        if (solid.blocked(px, pz, SEA + 1, 1.8)) return false;
      }
      return true;
    };
    this.bend = [0, 7, -7, 14, -14, 24, -24, 38, -38, 55, -55].find(free) ?? null;
    this.spray = makeSpray(game.touch ? 1200 : 2600);
    game.scene.add(this.spray);
    if (this.boats) game.scene.add(this.boats.mesh);
    this.p = new THREE.Vector3();
    this.level = -2.5;
    this.shake = 0;
    view.young(true);
    surface.come(true);
    surface.grow(0);
    surface.write(name);
    game.flip = null;
    surface.sign.rotation.x = 0;
    for (const { find } of game.targets) find.mesh.visible = false;
    game.sub.group.visible = false;
    game.fade = 0;
    game.fadeTo = 1;
  }

  /** From your street to the rafts: k runs from 0 to 1. */
  way(k, goal, bend = this.bend) {
    const aside = (bend ?? 0) * 4 * k * (1 - k);
    return [mix(this.spot.x, goal.x, k) + this.side.x * aside, mix(this.spot.z, goal.z, k) + this.side.z * aside];
  }

  once(at, action) {
    if (this.t < at || this.done.has(at)) return;
    this.done.add(at);
    action();
  }

  /** Where the camera is after dt more seconds. Everything else follows from the same clock. */
  step(dt) {
    const { game, spot, p } = this;
    const { sound } = game;
    const t = (this.t += dt);
    const { sunk, open, end } = this;

    // The water.
    const ahead = mix(this.start, 0, clamp((t - COME) / (HIT - COME), 0, 1)) - Math.max(0, t - HIT) * 34;
    let level = 0.62 + 0.25 * between(t, COME + 2, HIT);
    level = mix(level, this.roof, between(t, HIT - 0.2, sunk) ** 1.25);
    level = mix(level, this.high, between(t, sunk + 0.7, open));
    level = mix(level, SEA, between(t, open - 0.2, open + 0.8));
    const front = t < HIT + 7;
    this.level = t < COME ? -2.5 : level;
    // The height at which wet streets mirror the houses; the water itself takes over when it is here.
    this.plane = mix(0.1, Math.max(0.12, this.level), between(t, HIT - 1.4, HIT));
    shared.uSea.value = this.level;
    shared.uFlood.value.set(this.wave.x, this.wave.z, spot.x * this.wave.x + spot.z * this.wave.z - ahead, front && t >= COME ? 1 : 0);
    this.spray.visible = front && t >= COME && ahead > -60;
    if (this.boats) {
      this.boats.mesh.visible = t > sunk - 3.2 && t < open + 2.4;
      this.boats.update(dt, game.time, level, shared.uSwell.value);
    }
    const swell = mix(0.05, 0.3, between(t, HIT, sunk));
    shared.uSwell.value = mix(swell, 1, between(t, open - 1, open + 2));
    shared.uHazy.value = mix(0.0016, 0.0034, between(t, sunk, open));
    this.mirror = 1 - between(t, open + 0.4, open + 2);

    // The years.
    const years = between(t, open + 0.5, end - 1.6);
    shared.uAge.value = between(t, open + 0.4, end - 2.2);
    game.skyAhead = (game.skyAhead ?? 0) + dt * 170 * between(t, open, open + 1.4) * (1 - between(t, end - 2.6, end - 1));
    const sun = this.sun + this.sunTurn * years;
    shared.uSun.value.set(Math.sin(sun), 0.075, Math.cos(sun)).normalize();
    const { surface } = game;
    surface.grow(between(t, open + 1.6, end - 1.9));
    const rise = between(t, end - 2.3, end - 1.1);
    surface.buoy.visible = rise > 0;
    surface.lift = -5.4 * (1 - rise);
    game.sub.group.visible = rise > 0;

    // The eyes: on your house, down the street, back to the house, over the roofs, and to the rafts.
    const title = game.shot("title");
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(title.q);
    const a = between(t, 3, 5.6);
    const b = between(t, HIT + 0.35, HIT + 2.5);
    const c = between(t, sunk - 2.6, sunk + 0.5);
    const d = between(t, open - 0.2, open + 4);
    const yaw = this.home + turnTo(this.home, this.street) * (a - b) + turnTo(this.home, this.wide) * c + turnTo(this.wide, Math.atan2(look.x, look.z)) * d;
    const over = clamp((Math.min(this.game.town.home.eaves * 0.5, 4.4) - EYE) / this.homeFar, 0.02, 0.24);
    let pitch = over * (1 - a) + 0.02 * a;
    pitch = mix(pitch, 0.09, b);
    // Up to where the whole town can be seen, and down again when nothing is left of it.
    const lift = between(t, sunk - 2.8, sunk + 0.4) * (1 - between(t, open - 1.9, open + 0.6));
    pitch = mix(pitch, -0.02 - 0.13 * lift, c);
    pitch = mix(pitch, Math.asin(clamp(look.y, -1, 1)), d);
    // A step closer at first, then the water carries you.
    const walk = (1 - between(t, 0, 6)) * 0.9;
    const carry = between(t, open - 0.6, open + 3.6);
    p.set(spot.x - Math.sin(this.home) * walk, 0, spot.z - Math.cos(this.home) * walk);
    if (carry > 0) [p.x, p.z] = this.way(carry, title.p);
    if (this.bend === null) game.fade = Math.min(game.fade, 1 - between(t, open + 0.1, open + 0.9) * (1 - between(t, open + 2.2, open + 3.2)));
    const here = floodAt(p.x, p.z) + waveAt(p.x, p.z, game.time) * shared.uSwell.value;
    // The water lifts you when it is up to your chest.
    const floatAt = here + 1.12;
    const soft = 0.35;
    const h = clamp(0.5 + (0.5 * (floatAt - EYE)) / soft, 0, 1);
    p.y = mix(EYE, floatAt, h) + soft * h * (1 - h);
    p.y += lift * clamp(3 + this.roof * 0.6, 5.5, 10);
    p.y = mix(p.y, title.p.y, between(t, open + 1, open + 4));
    this.shake *= Math.exp(-dt * 1.7);
    const s = game.calm ? 0 : 1;
    const wild = s * (this.shake * 0.05 + 0.02 * between(t, HIT, HIT + 1) * (1 - between(t, open, open + 2)));
    const roll = Math.sin(game.time * 1.35) * wild * 0.9;
    const dir = new THREE.Vector3(Math.sin(yaw + Math.sin(game.time * 1.9) * wild * 0.5) * Math.cos(pitch), Math.sin(pitch + Math.sin(game.time * 2.3) * wild * 0.4), Math.cos(yaw + Math.sin(game.time * 1.9) * wild * 0.5) * Math.cos(pitch));
    const eye = new THREE.Matrix4().lookAt(new THREE.Vector3(), dir, new THREE.Vector3(0, 1, 0));
    const q = new THREE.Quaternion().setFromRotationMatrix(eye).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));

    // What is heard and read.
    const near = clamp(1 - ahead / this.start, 0, 1);
    this.sound = { rumble: t < COME ? 0 : (0.25 + 0.75 * near) * (1 - between(t, sunk + 1, open)), rush: t < COME ? 0 : near ** 2.2 * (1 - 0.55 * between(t, HIT + 1, sunk)) * (1 - between(t, sunk, open)), sea: mix(0.05, 0.15, between(t, sunk, open)) };
    this.once(0.6, () => game.onFilm?.({ sign: game.name, line: "The evening the sea came." }));
    this.once(4.4, () => game.onFilm?.({ line: "Everyone was on the boats by then. They had left the lights on." }));
    this.once(HIT, () => {
      this.shake = 1;
      if (!game.calm) game.pipe.wet = 0.75;
      sound.splash();
    });
    this.once(HIT + 0.6, () => game.onFilm?.({ line: "" }));
    for (const [k, n] of [[0.9, 50], [2, 100], [3.1, 200], [4.2, 300]])
      this.once(open + k, () => {
        game.onFilm?.({ sign: `${n} years later` });
        sound.tink();
      });
    this.once(end - 2.2, () => sound.splash());
    return { p, q, over: t >= end };
  }

  /** The lamps of the street, nearest first, and the lamp over the door. */
  lights(set) {
    const { t, level } = this;
    const { x: wx, z: wz } = this.wave;
    const f = shared.uFlood.value;
    const past = (x, z) => (f.w > 0.5 ? f.z - (x * wx + z * wz) : level * 20);
    let i = 0;
    const burn = 1 - between(shared.uAge.value, 0, 0.1);
    const { gate } = this.game.town;
    if (level > this.roof * 0.62 && this.boats) {
      // Later there are only the lanterns on the boats.
      const { position } = this.game.camera;
      const near = [...this.boats.list].sort((a, b) => Math.hypot(a.x - position.x, a.z - position.z) - Math.hypot(b.x - position.x, b.z - position.z));
      const on = between(t, this.sunk - 2.6, this.sunk - 1.4) * burn;
      for (const one of near.slice(0, 6)) set(i++, one.x + Math.sin(one.turn) * 2, one.y + 1.86, one.z + Math.cos(one.turn) * 2, 11, 2 * on, 1 * on, 0.36 * on);
      while (i < 6) set(i++, 0, -999, 0, 1, 0, 0, 0);
      return;
    }
    // The lamp over your door, and the light that falls out of your windows.
    const door = level > 1.7 ? 0 : burn;
    set(i++, this.door.x, 2.5, this.door.z, 6.5, 1.5 * door, 0.76 * door, 0.27 * door);
    const glow = burn * (1 - between(level, this.roof * 0.3, this.roof * 0.62));
    set(i++, gate.wx + gate.nx * 2.6, Math.max(1.9, level + 1.2), gate.wz + gate.nz * 2.6, 13, 0.62 * glow, 0.32 * glow, 0.12 * glow);
    for (const lamp of this.lamps.slice(0, 4)) {
      const b = past(lamp.x, lamp.z);
      const on = b < 1 ? 1 : b < 15 && Math.sin(Math.floor(t * 14) * 12.9 + lamp.x) > 0 ? 0.8 : 0;
      set(i++, lamp.x, 5.75, lamp.z, 17, 3.1 * on, 1.75 * on, 0.72 * on);
    }
    while (i < 6) set(i++, 0, -999, 0, 1, 0, 0, 0);
  }

  /** Leaves everything as the game knows it. */
  close() {
    const { game } = this;
    game.scene.remove(this.spray);
    this.spray.geometry.dispose();
    this.spray.material.dispose();
    if (this.boats) {
      game.scene.remove(this.boats.mesh);
      this.boats.dispose();
    }
    shared.uSea.value = SEA;
    shared.uAge.value = 1;
    shared.uSwell.value = 1;
    shared.uHazy.value = 0.0034;
    shared.uFlood.value.w = 0;
    game.view?.young(false);
    game.surface.come(false);
    game.surface.grow(1);
    game.surface.buoy.visible = true;
    game.surface.lift = 0;
    game.sub.group.visible = true;
    for (const target of game.targets) target.find.mesh.visible = target.state !== "home";
    game.anchor(game.town.gate.x, game.town.gate.z, game.turn);
  }
}
