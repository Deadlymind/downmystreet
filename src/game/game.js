// The game: from the evening above, down to your street, and home again with a full basket.
import * as THREE from "../../vendor/three.module.min.js";
import { inside } from "../map/shape.js";
import { Builder } from "../render/builder.js";
import { Pipeline } from "../render/pipeline.js";
import { roomBeams } from "../render/roomlight.js";
import { makeBackdrop, makeCaustic, makeNoise, SEA, shared } from "../render/water.js";
import { NightBus } from "../world/creature.js";
import { paintDrawing } from "../world/drawing.js";
import { Boats, makeSpray } from "../world/evening.js";
import { Chain, Find } from "../world/finds.js";
import { Inside } from "../world/inside.js";
import { Jellies, makeSnow, Shoals, Sparks, Whale } from "../world/life.js";
import { filmHouses, houseMaterials, sandMaterial, streetMaterial } from "../world/materials.js";
import { makeLoose } from "../world/props.js";
import { Signs } from "../world/signs.js";
import { Submarine } from "../world/sub.js";
import { makeOcean, ROOMS, Surface } from "../world/surface.js";
import { waveAt } from "../world/waves.js";
import { TownView } from "../world/town-view.js";
import { Look } from "../real/look.js";
import { Wild } from "../wild/wild.js";
import { known, print, stick } from "./album.js";
import { Solid } from "./collide.js";
import { Film } from "./film.js";
import { Hud } from "./hud.js";
import { Input } from "./input.js";
import { Pilot } from "./pilot.js";
import { postcard } from "./postcard.js";
import { forget, idOf, keep, kept } from "./save.js";
import { Sound } from "./sound.js";
import { Stalker } from "./stalker.js";
import { Visit } from "./visit.js";
import { ANIMALS, count, FITTED, FOUND, FOUND_IN, HOUSE, listed, TALK, upper, WILD } from "./words.js";

const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const turnTo = (from, to) => ((((to - from) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
export const NAME = "Down My Street";
const SONAR = 78;
/** Seconds of air with one, two and three tanks. */
const AIR = [240, 300, 380];
/** The first trip goes down by daylight, the last one at night. */
const DAY = [1, 0.6, 0.3];
const keyOf = (target) => `${target.kind}|${target.name}`;

export class Game {
  constructor(canvas) {
    this.canvas = canvas;
    const coarse = matchMedia("(pointer: coarse)").matches;
    this.touch = coarse;
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: "high-performance" });
    renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer = renderer;
    shared.uNoise.value = makeNoise();
    shared.uCaustic.value = makeCaustic(renderer);
    this.pipe = new Pipeline(renderer, coarse ? { samples: 2, steps: 14, beamScale: 0.4 } : {});
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.15, 2600);
    this.builder = new Builder(renderer, this.camera);
    this.scene = new THREE.Scene();
    this.snow = makeSnow(coarse ? 2600 : 5200);
    this.shoals = new Shoals(coarse ? 360 : 620);
    this.sparks = new Sparks(coarse ? 700 : 1500);
    this.sub = new Submarine();
    this.whale = new Whale();
    this.jellies = new Jellies();
    this.bus = new NightBus();
    this.chain = new Chain();
    this.surface = new Surface();
    this.wild = new Wild(this);
    this.backdrop = makeBackdrop(this.pipe.unproject);
    this.scene.add(this.backdrop, this.surface.group, this.snow, this.sparks.mesh, this.shoals.mesh, this.sub.group, this.whale.mesh, this.jellies.mesh, this.bus.mesh, this.chain.group, this.wild.group);
    this.input = new Input(canvas);
    this.pilot = new Pilot(this.sub, this.camera);
    this.hud = new Hud();
    this.sound = new Sound();
    this.calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.pilot.calm = this.calm;
    this.amount = coarse ? 0.55 : 1;
    this.time = 4;
    this.mode = "title";
    this.targets = [];
    this.said = new Set();
    this.steps = [];
    this.spent = new Map();
    this.dayTo = 1;
    this.scale = 0;
    this.pace = [];
    this.retune();
    this.fade = 0;
    this.fadeTo = 1;
    this.pose = { p: new THREE.Vector3(), q: new THREE.Quaternion() };
    this.under = false;
    this.sun = shared.uSun.value.clone();
    this.whalePlace = new THREE.Vector3(0, 65, 0);
    this.job = 0;
    this.input.key("Space", () => this.ping());
    this.input.key("KeyF", () => this.toggleLamp());
    this.input.key("KeyP", () => this.picture());
    this.input.key("Escape", () => this.onMenu?.());
    this.input.key("KeyM", () => this.onHush?.());
    this.input.key("KeyB", () => this.visit?.leave());
    this.look = new Look(this);
    this.input.key("KeyL", () => this.look.choose(this.look.wanted ? 0 : undefined));
    this.anchor(0, 0, 0);
    this.surface.write(NAME);
    this.spare = new THREE.Vector3();
    this.doorstep = new THREE.Vector3();
    // The rooms of the house, and whoever swims through them.
    this.rooms = this.visit = null;
  }

  /** For the simpler look: browsers need some seconds to build the big shaders. That starts as soon as the title stands, while somebody is still typing an address. */
  warm() {
    const { builder, pipe, surface, sub, backdrop } = this;
    // First what the title itself needs.
    const passes = [pipe.beam, pipe.blur, pipe.down, pipe.up, pipe.final].map((material) => new THREE.Mesh(pipe.quad.geometry, material));
    this.opened = Promise.all([new THREE.Scene().add(...passes), backdrop, surface.group, sub.group].map((one) => builder.build(one, this.scene)));
    const scene = new THREE.Scene();
    // Walls and streets bring their own normals under another name, the ground has the usual ones. A shader is made for one or the other.
    const walls = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
    const ground = walls.clone().setAttribute("normal", walls.attributes.position);
    for (const material of [houseMaterials().picture, filmHouses(), streetMaterial(), streetMaterial(true)]) scene.add(new THREE.Mesh(walls, material));
    for (const material of [sandMaterial(), sandMaterial(true)]) scene.add(new THREE.Mesh(ground, material));
    const nothing = new Proxy({}, { get: () => new Float32Array(0) });
    scene.add(...makeLoose(nothing).map((one) => one.mesh), makeOcean(true), makeSpray(1), new Boats([{ x: 0, z: 0, turn: 0 }]).mesh);
    // It is kept: as long as one thing uses a shader, the browser does not throw it away.
    this.warmScene = scene;
    builder.build(scene).catch((error) => console.warn(error));
  }

  /** Builds what the simpler look needs. If the other one can be shown already, it stays on the screen meanwhile. */
  async simpler() {
    const { look, builder, scene } = this;
    look.dress();
    if (!this.warmScene) this.warm();
    const ready = Promise.all([this.opened, builder.build(scene), builder.build(this.warmScene)]);
    if (look.built.has("title")) {
      look.wanted = true;
      look.dress();
      look.wanted = false;
    }
    await ready;
  }

  /** Waits until every shader of this town is built, so neither the evening nor the first dive begins with a frozen picture. */
  async prepare() {
    const { builder, scene, pipe, view, look } = this;
    // Whoever knows the evening goes down at once. For everybody else the dive is built while they watch it, if this browser can do that.
    const film = !this.calm && !this.delivered && builder.many;
    await look.ready(film ? "evening" : "dive");
    look.dressAll();
    const shadows = new THREE.Scene().add(new THREE.Mesh(pipe.quad.geometry, pipe.blur));
    for (const mesh of this.casters()) shadows.add(new THREE.Mesh(mesh.geometry, mesh.userData.shadow));
    view.young(true);
    const evening = builder.build(scene);
    view.young(false);
    if (film && look.on) return evening;
    await Promise.all([evening, builder.build(scene), builder.build(shadows)]);
  }

  /** Everything that throws a shadow in the light of the lamp. */
  casters() {
    const { view, signs, chain, whale, bus, things, wild } = this;
    return [...view.casters, ...this.look.casters, ...signs.casters, ...chain.casters, whale.mesh, bus.mesh, ...wild.casters(), ...things.filter((one) => one.state === "waiting").map((one) => one.find.mesh)];
  }

  /** Puts the buoy, the village and the evening around a place. */
  anchor(x, z, turn) {
    this.surface.above.position.set(x, SEA, z);
    this.surface.above.rotation.y = turn;
    this.surface.above.updateMatrixWorld();
    shared.uSun.value.copy(this.sun).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    this.turn = turn;
  }

  load(place, onStep) {
    const id = ++this.job;
    this.worker?.terminate();
    const worker = (this.worker = new Worker(new URL("../map/worker.js", import.meta.url), { type: "module" }));
    let ready = null;
    return new Promise((done, fail) => {
      worker.onmessage = async ({ data }) => {
        if (id !== this.job) return;
        if (data.step === "map" || data.step === "build") onStep?.(data);
        else if (data.step === "failed") fail(new Error(data.message));
        else if (data.step === "done") {
          this.settle(place, data.town, data.world);
          ready = this.prepare().catch(() => {});
          await ready;
          if (id !== this.job) return;
          done(data.town);
        } else if (data.step === "animals") {
          worker.terminate();
          await ready;
          if (id === this.job) this.wild.settle(this.town.dens, data.drawings, () => id !== this.job, () => this.rest(id)).catch((error) => console.warn(error));
        } else {
          await ready;
          if (data.plan && id === this.job) this.furnish(data, id).catch((error) => console.warn(error));
        }
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        if (id === this.job) fail(new Error(event.message || "worker"));
      };
      worker.postMessage({ id, place: { lat: place.lat, lon: place.lon, number: place.number ?? "" }, ready: this.wild.ready });
    });
  }

  /** A pause between two steps of work in the background. The film of the evening comes first: nothing may make it stumble. */
  async rest(id) {
    do await new Promise((go) => setTimeout(go, this.mode === "film" ? 200 : 40));
    while (this.mode === "film" && id === this.job);
  }
  /** Builds the rooms of the house in the background, in small steps, so the picture on the screen never waits for them. */
  async furnish({ plan, fit, paper }, id) {
    const { renderer, builder, pipe, town } = this;
    const gone = () => id !== this.job;
    const rest = () => this.rest(id);
    await rest();
    if (gone()) return;
    const rooms = await Inside.build(plan, fit, rest);
    const drawing = document.createElement("canvas");
    if (paper) {
      [drawing.width, drawing.height] = [paper.width, paper.height];
      drawing.getContext("2d").drawImage(paper, 0, 0);
      paper.close();
    } else paintDrawing(drawing, { home: town.home, front: town.gate.front });
    rooms.tin.show(drawing);
    await rest();
    if (gone()) return rooms.dispose();
    this.beams ??= roomBeams(pipe);
    await this.look.ready("animals");
    const beams = this.look.on ? pipe.cornered(this.beams) : this.beams;
    const stage = new THREE.Scene().add(rooms.group);
    const all = [];
    rooms.group.traverse((mesh) => mesh.isMesh && all.push(mesh));
    this.look.fit(rooms.group);
    const shown = all.map((mesh) => mesh.visible);
    const dress = (what) => rooms.casters.forEach((mesh) => (mesh.material = mesh.userData[what]));
    for (const mesh of rooms.casters) mesh.userData.picture = mesh.material;
    // One shader after the other: all of them together would hold up the picture.
    const ready = async (list) => {
      for (const mesh of list) {
        if (gone()) return;
        const before = renderer.info.programs.length;
        await builder.build(mesh, stage);
        if (renderer.info.programs.length > before) await rest();
      }
    };
    await ready([...all, new THREE.Mesh(pipe.quad.geometry, beams)]);
    dress("shadow");
    await ready(rooms.casters);
    dress("picture");
    // Every part is drawn once where nobody sees it. So the door opens without a hitch later.
    const small = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
    const eye = new THREE.PerspectiveCamera(100, 1, 0.05, 60);
    rooms.toTown(0, 1.5, -2, eye.position);
    eye.lookAt(rooms.toTown(0, 1.8, 4));
    rooms.group.updateMatrixWorld();
    const once = (scene) => {
      const before = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setRenderTarget(small);
      renderer.render(scene, eye);
      renderer.setRenderTarget(null);
      renderer.autoClear = before;
    };
    for (const mesh of all) {
      if (gone()) break;
      rooms.enter();
      for (const other of all) other.visible = other === mesh;
      once(stage);
      if (mesh.userData.shadow) {
        mesh.material = mesh.userData.shadow;
        once(stage);
        mesh.material = mesh.userData.picture;
      }
      await rest();
    }
    all.forEach((mesh, i) => (mesh.visible = shown[i]));
    if (!gone()) pipe.draw(beams, small);
    renderer.setRenderTarget(null);
    small.dispose();
    if (gone()) return rooms.dispose();
    rooms.group.visible = false;
    this.scene.add(rooms.group);
    this.rooms = rooms;
    this.hang();
  }
  /** Once somebody has brought it home, the child's drawing hangs on the wall of a hut. */
  hang() {
    this.surface.hang(this.drawing === "home" ? this.rooms?.tin.canvas : null);
  }

  clear() {
    this.visit?.close();
    this.visit = null;
    this.wild.clear();
    const { rooms } = this;
    if (rooms) {
      this.scene.remove(rooms.group);
      rooms.dispose();
      this.rooms = null;
    }
    if (this.view) {
      const { view, signs, things } = this;
      for (const mesh of [view.group, signs.group, ...things.map((one) => one.find.mesh)]) this.scene.remove(mesh);
      // The old town is thrown away only when the next one is ready: its shaders can be used again.
      const before = this.drop;
      this.drop = () => {
        before?.();
        view.dispose();
        signs.dispose();
        for (const one of things) one.find.dispose();
      };
    }
    this.look.clear();
    this.view = this.signs = this.solid = this.stalker = this.town = this.bottle = null;
    this.targets = [];
    this.bus.mesh.visible = false;
  }

  /** Takes over a freshly built town. */
  settle(place, town, world) {
    this.clear();
    this.town = town;
    this.place = place;
    this.name = place.sign || town.street || place.title;
    this.view = new TownView(town, world, { amount: this.amount });
    const ground = (x, z) => this.view.groundAt(x, z);
    this.solid = new Solid(town, ground);
    this.signs = new Signs(town, ground, this.renderer);
    this.scene.add(this.view.group, this.signs.group);
    this.look.settle(this.view, world, town);
    const { gate } = town;
    this.gateFloor = gate.roof ? this.solid.topAt(gate.x, gate.z) : ground(gate.x, gate.z);
    this.chain.put(gate.x, gate.z, this.gateFloor, gate.nx, gate.nz);
    this.jellies.spread(gate.x, gate.z);
    this.shoals.climate(place.lat);
    const make = (thing, x, z, nx, nz, more) => {
      const find = new Find(thing);
      this.look.fit(find.mesh);
      find.put(x, Math.max(ground(x, z), gate.roof && more.door ? this.solid.topAt(x, z) : -9) + 0.02, z, Math.atan2(nx, nz));
      this.scene.add(find.mesh);
      return { find, first: find.home.clone(), turn: find.turn, thing, ...more };
    };
    // Whoever comes by a friend's link is a guest, unless they have been at home in this street before.
    const { letter } = place;
    const before = kept().find((one) => one.id === idOf(place));
    this.guest = before ? before.guest : !!letter;
    const door = { x: gate.wx + gate.nx * 1.5, z: gate.wz + gate.nz * 1.5 };
    if (letter) {
      // The bottle stands beside the jar, where there is room for it.
      const at = [[1.9, 0], [-1.9, 0], [1.4, 1.6], [-1.4, 1.6], [0, 2.2]].map(([side, out]) => ({ x: door.x - gate.nz * side + gate.nx * out, z: door.z + gate.nx * side + gate.nz * out })).find(({ x, z }) => (gate.roof ? Math.abs(this.solid.topAt(x, z) - this.gateFloor) < 0.5 : !this.solid.blocked(x, z, ground(x, z) + 1, 0.7))) ?? { x: door.x - gate.nz * 1.2, z: door.z + gate.nx * 1.2 };
      this.bottle = make("bottle", at.x, at.z, gate.nx, gate.nz, { kind: "bottle", name: letter.name === "Somebody" ? "The bottle" : `${letter.name}’s bottle`, what: "a message for you", door: true, letter });
    }
    this.targets = [
      make("photo", door.x, door.z, gate.nx, gate.nz, { kind: "photo", name: this.guest ? "The front door" : "Your house", what: "at the end of the chain", room: "", round: 0, door: true }),
      ...town.finds.map((one) => make(one.thing, one.x, one.z, one.nx, one.nz, { kind: one.kind, name: one.name, what: one.what, room: one.room, round: one.round })),
    ];
    this.cars = world.loose.cars;
    this.spent.clear();
    this.begin(before);
    // The whales circle around the chain first and over the church later, but never through a tower.
    const circle = (x, z, low) => {
      let top = 0;
      for (let i = 0; i < 24; i++) for (const r of [14, 22, 30, 38]) top = Math.max(top, this.solid.topAt(x + Math.cos(i * 0.2618) * r, z + Math.sin(i * 0.2618) * r));
      return top + 6 < 76 ? new THREE.Vector3(x, Math.max(low, top + 6), z) : null;
    };
    const { church } = town;
    this.whaleHome = circle(gate.x, gate.z, 65);
    this.whaleChurch = church && Math.hypot(church.x, church.z) < 420 ? circle(church.x, church.z, 30) : null;
    this.whalePlace.copy(this.whaleHome ?? this.whaleChurch ?? this.whalePlace);
    this.whale.line = this.whaleHome ? null : this.avenue(gate.x, gate.z, 64);
    this.whale.wide = this.whaleHome ? 21 : 26;
    // Turn the evening until no tower stands in the picture.
    let best = { score: Infinity, turn: 0 };
    const tall = town.buildings.filter((house) => house.top > SEA - 1 && Math.hypot(house.x - gate.x, house.z - gate.z) < 160);
    for (let i = 0; i < 24; i++) {
      const turn = (i / 24) * Math.PI * 2;
      const at = (x, z) => [gate.x + x * Math.cos(turn) + z * Math.sin(turn), gate.z - x * Math.sin(turn) + z * Math.cos(turn)];
      let score = i ? 0.5 : 0;
      for (const [x, z, weight] of [[-13, -14, 9], [-25, -16, 5], [-3, -18, 5], [-15, -26, 5], [-16, -5, 5], [-6, -8, 7], [2.8, 8.2, 9], [0, 4, 9], [-2, 1, 9], [3, 3, 9], [1, 10, 4]]) {
        const [px, pz] = at(x, z);
        for (const house of tall) {
          const [x0, z0, x1, z1] = house.bounds;
          if (px < x0 - 3 || pz < z0 - 3 || px > x1 + 3 || pz > z1 + 3) continue;
          score += inside(house.ring, px, pz) ? weight * 2 : weight * 0.6;
        }
      }
      if (score < best.score) best = { score, turn };
    }
    this.anchor(gate.x, gate.z, best.turn);
    this.drop?.();
    this.drop = null;
    // Boat and camera move to the new buoy at once, not with the next picture.
    this.step(0);
  }

  /** Sets the town to its very start, or to where this browser left off. */
  begin(before) {
    const { surface, targets, said } = this;
    this.stalker = new Stalker(this.bus, this.town, this.solid, (x, z) => this.view.groundAt(x, z));
    this.delivered = this.dives = this.showAt = 0;
    this.met = this.taught = this.been = false;
    // The child's drawing: "" in its tin box, then "basket", then "home".
    this.drawing = "";
    this.askAt = this.doorAt = this.doorHold = 0;
    this.doorFree = true;
    this.doorFar = 999;
    this.calmCar();
    said.clear();
    this.steps = [];
    surface.want.fill(0);
    surface.lit.fill(0);
    for (const one of this.things) {
      Object.assign(one, { state: "waiting", hold: 0, had: false, known: one === this.bottle });
      one.find.put(one.first.x, one.first.y, one.first.z, one.turn);
      one.find.mesh.visible = true;
    }
    if (before) {
      const home = (one) => {
        one.state = "home";
        one.find.state = "gone";
        one.find.mesh.visible = false;
        surface.light(targets.indexOf(one));
        this.delivered++;
      };
      let missing = 0;
      for (const key of before.home) {
        const one = targets.find((target) => target.state === "waiting" && keyOf(target) === key);
        if (one) home(one);
        else missing++;
      }
      // The map may have changed since then: something else counts for what is no longer there.
      for (const one of targets) if (missing > 0 && one.state === "waiting") {
        home(one);
        missing--;
      }
      for (const key of ["met", "taught", "dives", "been"]) this[key] = before[key];
      this.drawing = before.drawing ? "home" : "";
      for (const key of ["dark", "roof", "jar", "ping", "move", "moved", "photo"]) said.add(key);
      if (this.met) said.add("dark2");
      if (this.taught) said.add("car");
      if (this.done) surface.light(ROOMS);
    }
    this.hang();
    this.reveal();
    this.fit();
    this.airLeft = this.airMax;
    this.pilot.lampOn = true;
    this.dayTo = shared.uDay.value = this.day;
  }
  /** Forgets everything that came home from this town. */
  startOver() {
    forget(idOf(this.place));
    for (const [at, before] of this.spent) {
      this.cars.set(before, at);
      this.look.own?.reef.again(before[0], before[2]);
    }
    this.spent.clear();
    this.view.last.x = 1e9;
    this.begin();
  }
  save(bring = []) {
    const { place, town, guest, met, taught, dives, been } = this;
    const home = this.targets.filter((one) => one.state === "home" || bring.includes(one)).map(keyOf);
    if (home.length) keep({ id: idOf(place), lat: place.lat, lon: place.lon, number: place.number ?? "", title: place.title, sign: place.sign ?? "", detail: place.detail ?? "", town: place.town || town.town, name: this.name, home, of: this.targets.length, guest, met, taught, dives, been, drawing: this.drawing === "home" });
  }

  /** The bottle with a letter, if there is one, and everything people on the rafts ask for. */
  get things() {
    return this.bottle ? [this.bottle, ...this.targets] : this.targets;
  }
  get done() {
    return this.targets.length > 0 && this.targets.every((one) => one.state === "home");
  }
  /** Which trip this is: 0 next door, 1 further out, 2 at the edge of the town. */
  get round() {
    return Math.min(2, ...this.targets.filter((one) => one.state !== "home").map((one) => one.round));
  }
  /** How much light there is on this trip. When everything is home the sea belongs to you, by day. */
  get day() {
    return this.done ? 1 : DAY[this.round];
  }
  /** What people on the rafts are asking for on this trip. */
  get wanted() {
    const { round } = this;
    return this.targets.filter((one) => one.state !== "home" && one.round === round);
  }
  /** Marks what comes next: first the letter, then the photo, then what people ask for. */
  reveal() {
    if (this.bottle?.state === "waiting") return;
    const [photo] = this.targets;
    if (photo.state === "waiting") photo.known = true;
    else for (const one of this.wanted) one.known = true;
  }

  /** The longest free lane between towers at this height, for whales that have no room to circle. */
  avenue(x, z, y) {
    const near = this.town.nodes.filter((one) => Math.hypot(one.x - x, one.z - z) < 45).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z)).slice(0, 6);
    const free = (from, dx, dz) => {
      let t = 0;
      while (t < 260 && !this.solid.blocked(from.x + dx * t, from.z + dz * t, y, 8.5)) t += 4;
      return t;
    };
    let best = null;
    for (const node of near)
      for (let i = 0; i < 36; i++) {
        const [dx, dz] = [Math.sin(i * 0.08727), Math.cos(i * 0.08727)];
        const ahead = free(node, dx, dz);
        const back = free(node, -dx, -dz);
        if (ahead < 24 || back < 24 || (best && ahead + back <= best.long)) continue;
        best = { x: node.x - dx * back, z: node.z - dz * back, y, dx, dz, long: ahead + back, shift: 0 };
      }
    return best && best.long > 120 ? best : null;
  }

  /** Hands the evening the sea came to somebody who films it. The answer puts everything back as it was. */
  shoot(size, onFilm) {
    const before = { sound: this.sound, onFilm: this.onFilm, onMode: this.onMode, frozen: this.frozen, frame: null };
    Object.assign(this, { onFilm, onMode: null, frozen: true, frame: size });
    this.camera.aspect = size[0] / size[1];
    this.watch();
    // It begins with a picture and not with the dark: the first one is what a messenger shows.
    this.fade = 1;
    return () => {
      if (this.film) this.cut();
      Object.assign(this, before);
    };
  }

  /** Shows how the sea came to this street. */
  watch() {
    if (!this.town || this.mode !== "title") return;
    shared.uDay.value = this.dayTo = 1;
    this.film = new Film(this);
    this.look.dressAll();
    this.mode = "film";
    this.modeTime = 0;
    this.retune();
    this.onMode?.("film");
  }
  /** The film is over, or somebody has seen enough. */
  cut() {
    if (this.mode !== "film") return;
    const early = this.film.t < this.film.end - 0.1;
    this.film.close();
    this.film = null;
    this.mode = "title";
    this.modeTime = 0;
    if (early) this.fade = 0;
    shared.uDay.value = this.dayTo = this.day;
    this.pipe.wet = 0;
    this.retune();
    this.onMode?.("ready");
  }

  /** The name on the buoy turns over like a page. */
  sign(name) {
    this.flip = { t: 0, name };
  }

  streetAt(x, z) {
    const { gate } = this.town;
    if (this.town.street && Math.hypot(x - gate.x, z - gate.z) < 16) return this.town.street;
    const { size, n, names, cells, reach } = this.town.streets;
    const i = Math.floor((x + reach) / size);
    const j = Math.floor((z + reach) / size);
    return i < 0 || j < 0 || i >= n || j >= n ? "" : names[cells[j * n + i]];
  }

  once(key, action) {
    if (this.said.has(key)) return;
    this.said.add(key);
    action();
  }
  say(text, options) {
    this.hud.say(typeof text === "string" ? text : this.touch ? text.touch : text.mouse, options);
  }
  after(seconds, action) {
    this.steps.push([this.time + seconds, action]);
  }

  /** Camera places above the water, seen from the buoy. */
  shot(name) {
    const tall = this.camera.aspect < 0.85;
    const s = this.calm ? 0 : 1;
    const t = this.time;
    const drift = [Math.sin(t * 0.11) * 0.35 * s, Math.sin(t * 0.37) * 0.09 * s, Math.cos(t * 0.09) * 0.25 * s];
    const shots = {
      title: tall ? [[2.6, 3.2, 14], [-2.2, -1.5, 0]] : [[2.4, 2.5, 8.6], [-3.6, 2.0, -5.2]],
      village: tall ? [[-3.4, 4.6, 9.5], [-12, 1.2, -13]] : [[-4.4, 3.2, 3.6], [-13, 2.7, -14]],
      // Wide enough for the whole name on the buoy.
      feast: tall ? [[-2, 6.4, 13], [-12.5, 1.6, -13]] : [[-0.4, 5.2, 9.6], [Math.min(-3, -10.8 + (1.78 - this.camera.aspect) * 9), 2.6, -14]],
    };
    const [from, to] = shots[name];
    const { above } = this.surface;
    const p = above.localToWorld(new THREE.Vector3(from[0] + drift[0], from[1] + drift[1], from[2] + drift[2]));
    const look = above.localToWorld(new THREE.Vector3(to[0], to[1], to[2]));
    p.y = Math.max(p.y, SEA + waveAt(p.x, p.z, t) + 0.8);
    const eye = new THREE.Matrix4().lookAt(p, look, new THREE.Vector3(0, 1, 0));
    return { p, q: new THREE.Quaternion().setFromRotationMatrix(eye) };
  }

  berth(x, z, face) {
    const { above } = this.surface;
    const p = above.localToWorld(new THREE.Vector3(x, 0, z));
    const yaw = this.turn + face;
    this.sub.group.position.set(p.x, SEA + waveAt(p.x, p.z, this.time) * 0.8 - 0.32, p.z);
    this.sub.group.rotation.set(Math.sin(this.time * 0.8) * 0.03, yaw, Math.sin(this.time * 0.62) * 0.04);
    this.sub.update(1 / 60, 1.5);
    this.sub.setLamp(0.8);
    return p;
  }

  dive() {
    this.sound.start();
    this.retune();
    this.mode = "sink";
    this.modeTime = 0;
    this.from = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() };
    const { position, rotation } = this.sub.group;
    const ahead = new THREE.Vector3(0, 0, -1).applyQuaternion(this.camera.quaternion);
    // The boat turns away from us and sinks, and the camera glides in behind it.
    this.sinkFrom = { yaw: rotation.y, y: position.y };
    this.sinkTo = rotation.y + turnTo(rotation.y, Math.atan2(ahead.x, ahead.z));
    this.pilot.place(position.x, position.y, position.z, this.sinkTo);
    this.pilot.lampPower = 0;
    this.pilot.lampOn = true;
    this.airLeft = this.airMax;
    this.doorFree = true;
    if (!this.done) this.dives++;
    this.input.release();
    this.moved = 0;
    this.diveTime = 0;
    this.deepest = 0;
    this.hud.tanks(this.airMax);
    this.hud.air(1, this.airMax);
    this.hud.quiet();
    const { round, stalker, done } = this;
    this.once("sink", () => {
      const back = this.delivered > 0;
      this.after(2.6, () => this.say(this.bottle?.state === "waiting" ? TALK.sinkGuest : back ? TALK.back : TALK.sink));
      if (!this.whaleHome && !this.whale.line) return;
      this.whale.meet(this.time + 9.6, Math.sin(this.sinkTo + 0.12), Math.cos(this.sinkTo + 0.12), position);
      this.after(8.6, () => this.sound.whale());
      if (!back) this.after(6.5, () => this.say(TALK.whale));
    });
    this.dayTo = this.day;
    stalker.keen = done ? 0.2 : [0, 0.6, 1][round];
    stalker.guard = null;
    if (this.met) {
      if (round > 0 && !done) {
        stalker.guard = this.wanted[0].find.home;
        this.once(`round${round}`, () => this.after(6, () => this.say(round > 1 ? TALK.round3 : TALK.round2)));
        this.after(14, () => this.teach());
      }
      stalker.wake(this.pilot.p);
    }
    // It was about to come by when the air ran out: let the boat get down there first.
    if (this.showAt) {
      this.showAt = this.time + 22;
      this.showLast = this.time + 60;
    }
    this.onMode?.("sink");
  }

  ping() {
    if (this.mode !== "dive" || shared.uPing.value.w < 2.2) return;
    const { p } = this.pilot;
    shared.uPing.value.set(p.x, p.y, p.z, 0);
    this.sound.ping();
    this.pinged = this.time;
    let i = 0;
    for (const target of this.things) if (target.state === "waiting" && target.known) this.sound.answer(p.distanceTo(target.find.home) / SONAR + 0.12, i++);
    this.said.add("ping");
    const car = this.carNear(this.reach);
    if (car && !this.lure) this.wakeCar(car);
    else this.stalker.hear(p, 0.3);
  }

  /** Mara explains what old cars are good for, once. */
  teach() {
    if (this.taught) return;
    this.once("car", () => this.say(TALK.car));
    this.taught = true;
    this.taughtAt = this.time;
  }
  /** The nearest old car that still has a spark in it. */
  carNear(most) {
    const { p } = this.pilot;
    const { cars } = this;
    let best = null;
    for (let at = 0; at < cars.length; at += 8) {
      if (Math.abs(cars[at] - p.x) > most || Math.abs(cars[at + 2] - p.z) > most) continue;
      const far = Math.hypot(cars[at] - p.x, cars[at + 1] + 1 - p.y, cars[at + 2] - p.z);
      if (far < most && (!best || far < best.far) && !this.spent.has(at)) best = { at, x: cars[at], y: cars[at + 1], z: cars[at + 2], yaw: cars[at + 3], far };
    }
    return best;
  }
  /** Lights, horn, and with some luck the Night Bus. */
  wakeCar(car) {
    this.spent.set(car.at, this.cars.slice(car.at, car.at + 8));
    this.lure = { ...car, t: 0, beat: -1, on: false };
    this.car = null;
    const comes = this.stalker.lure(car.x, car.y, car.z);
    if (comes) this.once(`woke${this.diveCount}`, () => this.say(TALK.woke, { urgent: true }));
    else this.once("spark", () => this.say(this.met ? TALK.spark : TALK.spark0));
    if (this.met) this.taught = true;
  }
  calmCar() {
    this.lure = this.car = null;
    shared.uLure.value.set(0, 9999, 0, 0);
  }
  /** What the car that is awake does, and which one could be next. */
  tendCars(dt) {
    const { lure, stalker, bus } = this;
    const { p } = this.pilot;
    if (this.time > (this.nextCar ?? 0)) {
      this.nextCar = this.time + 0.2;
      const needed = this.taught && !lure && stalker.far < 130 && stalker.calm <= 0 && ["roam", "hunt", "search"].includes(stalker.state) && bus.mesh.visible;
      this.car = needed ? this.carNear(Math.max(44, this.reach)) : null;
    }
    if (!lure) return;
    lure.t += dt;
    const beat = lure.t * 1.05;
    lure.on = beat % 1 < 0.56;
    if (Math.floor(beat) > lure.beat) {
      lure.beat = Math.floor(beat);
      this.sound.horn(clamp(1.15 - Math.hypot(lure.x - p.x, lure.y - p.y, lure.z - p.z) / 95, 0.1, 1));
    }
    shared.uLure.value.set(lure.x, lure.z, lure.on ? 1 : 0, 0);
    // It blinks until the Night Bus has bitten or given up.
    if (lure.t > 31 && stalker.state !== "lured") this.calmCar();
  }
  toggleLamp() {
    if (this.visit ? this.visit.phase !== "swim" : this.mode !== "dive" || this.dead > 0) return;
    this.pilot.lampOn = !this.pilot.lampOn;
    this.sound.lamp(this.pilot.lampOn);
    this.onLamp?.(this.pilot.lampOn);
  }

  async picture() {
    if (!this.town || !["dive", "inside", "end", "surface"].includes(this.mode)) return;
    this.draw(0);
    const deep = `${Math.max(1, Math.round(SEA - this.camera.position.y))} m under the sea`;
    const line = this.visit?.name ? `in ${this.visit.name.replace(/^The/, "the")}, ${deep}` : this.mode === "dive" ? deep : "";
    await postcard(this.canvas, { street: this.name, town: this.place.town || this.town.town, line });
  }

  /** An animal is close by, and in the picture for a moment already. */
  meets(one) {
    if (known(one.kind)) return;
    this.flash = one;
  }
  /** Takes the photo for the album. */
  develop() {
    const one = this.flash;
    this.flash = null;
    if (this.mode !== "dive" || !this.town || this.dead > 0) return void (one.met = false);
    const view = this.wild.view(one);
    one.tries = (one.tries ?? 0) + 1;
    if (view.score < 2.75 && one.tries < 5) {
      // Something stands in the way. A moment later it may be better.
      one.met = false;
      one.seen = -1.4;
      return;
    }
    const { place, town, name, sound } = this;
    const photo = this.snapshot(view, print);
    const n = stick(one.kind, { photo, street: one.den?.street || name, town: place.town || town.town || "" });
    sound.shutter();
    this.onPhoto?.({ kind: one.kind, photo, n });
    this.wildSays(one.kind);
  }
  /** What Mara has to say about the animals. It waits for a quiet moment, and when none comes she keeps it to herself. */
  wildSays(key, { urgent = false } = {}) {
    if (!(key in WILD) || this.said.has(`wild-${key}`)) return;
    if (urgent) this.once(`wild-${key}`, () => this.say(WILD[key], { urgent }));
    else if (!this.word || this.word.key !== key) this.word = { key, until: this.time + 14 };
  }
  mutter() {
    const { word, hud, stalker } = this;
    if (!word) return;
    if (this.time > word.until) this.word = null;
    else if (hud.free(this.time) && !["show", "hunt"].includes(stalker.state)) {
      this.word = null;
      this.once(`wild-${word.key}`, () => this.say(WILD[word.key]));
    }
  }

  /** One picture from another place, with a light beside the lens. `take` gets the canvas while the picture is still on it. */
  snapshot({ eye, look, wide = 44, light = 5.5 }, take) {
    const { camera, pipe, sub, canvas } = this;
    const { uCam, uLampPos, uLampDir, uLampColor, uSubPos, uPing } = shared;
    const before = [uLampPos, uLampDir, uLampColor, uSubPos].map(({ value }) => value.clone());
    const { uHaze } = pipe.beam.uniforms;
    const pose = { p: camera.position.clone(), q: camera.quaternion.clone(), ping: uPing.value.w, haze: uHaze.value, look: [pipe.fade, pipe.hurt, pipe.wet] };
    camera.position.copy(eye);
    camera.up.set(0, 1, 0);
    camera.lookAt(look);
    // A print is wider than it is high. On a tall screen the picture has to be taken from further out to fit in.
    const part = Math.min(1, camera.aspect / 1.5);
    camera.fov = (Math.atan(Math.tan((wide * Math.PI) / 360) / part) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    uCam.value.copy(eye);
    // Nothing has to make way for the boat in this one.
    uSubPos.value.copy(eye);
    // The lamp stands aside, where no wall is in its way.
    const { solid } = this;
    for (const place of [[3.4, 2.4, -1], [-3.4, 2.4, -1], [1.4, 1.8, 0], [-1.4, 1.8, 0], [0.3, 0.8, 0]]) {
      uLampPos.value.set(...place).applyQuaternion(camera.quaternion).add(eye);
      uLampDir.value.copy(uLampPos.value).sub(look);
      const long = uLampDir.value.length();
      if (solid.look(look, uLampDir.value.divideScalar(long), long, 0.1) > long - 0.6) break;
    }
    uLampDir.value.negate();
    uHaze.value *= 0.3;
    uLampColor.value.setRGB(1, 0.84, 0.62).multiplyScalar(light);
    uPing.value.w = 99;
    [pipe.fade, pipe.hurt, pipe.wet] = [1, 0, 0];
    sub.group.visible = false;
    this.view.update(camera);
    pipe.render(this.scene, camera, this.casters());
    const out = take(canvas);
    sub.group.visible = true;
    [uLampPos, uLampDir, uLampColor, uSubPos].forEach(({ value }, i) => value.copy(before[i]));
    uPing.value.w = pose.ping;
    uHaze.value = pose.haze;
    [pipe.fade, pipe.hurt, pipe.wet] = pose.look;
    camera.position.copy(pose.p);
    camera.quaternion.copy(pose.q);
    // What is on the screen is the view of the boat again.
    this.draw(0);
    return out;
  }

  arrive(kind) {
    this.mode = "surface";
    this.modeTime = 0;
    this.input.release();
    this.input.on = false;
    this.hud.show(false);
    this.hud.quiet();
    this.calmCar();
    this.fade = kind === "up" ? 0.12 : 0;
    this.pipe.wet = kind === "up" ? 1 : 0;
    this.under = false;
    if (kind === "up") this.sound.splash();
    shared.uPing.value.w = 99;
    const { round } = this;
    const before = this.delivered;
    const bring = this.targets.filter((one) => one.state === "basket");
    this.askAt = 0;
    const paper = this.drawing === "basket";
    if (paper) this.drawing = kind === "up" ? "home" : "";
    this.hang();
    // It counts from now on, even if somebody closes the page while it is still being carried in.
    this.save(bring);
    let at = 1.5;
    if (kind === "winch") {
      this.say(TALK.out);
      at = 3.2;
    }
    for (const target of bring) {
      this.after(at, () => {
        target.state = "home";
        target.find.state = "gone";
        target.find.mesh.visible = false;
        this.surface.light(this.targets.indexOf(target));
        this.sound.deliver(this.delivered);
        this.delivered++;
        this.say(target.kind === "photo" ? "We've put them in the window, where everybody can see them." : `${upper(target.room)} has its light back.`);
      });
      at += 2.9;
    }
    this.after(at + 0.4, () => {
      if (this.done) return this.feast();
      this.fit();
      this.reveal();
      this.dayTo = this.day;
      const fitted = FITTED.slice(before, this.delivered);
      const lines = fitted.map(([, line]) => line);
      if (paper && kind === "up") lines.push(HOUSE.hung);
      if (kind === "winch") lines.push("Everything you dropped is back in its place. Come up a little earlier this time.");
      else if (!bring.length && !paper) lines.push("Your basket is still empty. Send out a sonar down there, and the names will light up.");
      this.onCard?.({
        title: fitted.length ? upper(listed(fitted.map(([name]) => name))) : paper && kind === "up" ? "A drawing for the wall" : "Full tanks",
        text: `${lines.join(" ")} ${this.asked(this.round > round)}`,
        actions: [
          ["Dive again", () => this.dive(), "enamel"],
          this.friend("plain"),
          ["Somewhere else", () => this.leave(), "plain"],
        ],
      });
    });
    this.onMode?.("surface");
  }

  /** The button that brings somebody else into the game. */
  friend(look) {
    return this.guest ? ["Answer from your own street", () => this.onAnswer?.(), look] : ["Invite a friend", () => this.onInvite?.(), look, true];
  }

  /** What people ask for, in a sentence. */
  asked(further) {
    const { gate } = this.town;
    const door = this.guest ? "the" : "your";
    const list = this.wanted.filter((one) => one.state === "waiting");
    const things = listed(list.map((one) => (one.kind === "photo" ? `something in a jar at ${door} front door` : one.what)));
    if (!further) return `Still down there: ${things}.`;
    const far = Math.max(...list.map((one) => Math.hypot(one.first.x - gate.x, one.first.z - gate.z)));
    return `Next they need ${things}. That is further out, up to ${Math.round(far / 10) * 10} metres from ${door} door.`;
  }

  /** Builds in what has been earned so far. */
  fit() {
    const n = this.delivered;
    this.airMax = AIR[n > 3 ? 2 : n > 0 ? 1 : 0];
    this.pilot.speed = n > 1 ? 1.22 : 1;
    this.pilot.power = n > 2 ? 8.8 : 6.4;
    // What a bite costs, in seconds of air, and how far the sonar wakes a car.
    this.loss = n > 4 ? 28 : 55;
    this.reach = n > 5 ? 34 : 17;
    this.sub.fit(n);
  }

  feast() {
    this.mode = "end";
    this.modeTime = 0;
    this.from = { p: this.camera.position.clone(), q: this.camera.quaternion.clone() };
    this.surface.light(ROOMS);
    this.sound.deliver(3);
    this.fit();
    this.after(1.6, () => this.say(TALK.end));
    this.after(4.4, () =>
      this.onCard?.({
        title: "Every window is lit",
        text: `${count(this.targets.length)} things came home from ${this.name} in ${this.dives === 1 ? "a single dive" : `${count(this.dives, true)} dives`}, and there is music on the rafts tonight.`,
        actions: [
          this.friend("enamel"),
          ["Save a postcard", () => this.picture(), "plain", true],
          ["Keep diving", () => this.dive(), "plain"],
          ["Somewhere else", () => this.leave(), "plain"],
        ],
      }),
    );
    this.onMode?.("end");
  }

  leave() {
    this.job++;
    this.worker?.terminate();
    if (this.film) this.cut();
    this.steps = [];
    this.input.release();
    this.input.on = false;
    this.hud.show(false);
    this.hud.quiet();
    this.mode = "title";
    this.modeTime = 0;
    this.clear();
    this.fade = 0;
    this.pipe.wet = 0;
    this.pipe.hurt = 0;
    shared.uPing.value.w = 99;
    this.surface.want.fill(0);
    this.surface.lit.fill(0);
    this.calmCar();
    this.sub.fit(0);
    shared.uDay.value = this.dayTo = 1;
    this.anchor(0, 0, 0);
    this.sign(NAME);
    this.onMode?.("title");
  }

  play(dt) {
    const { pilot, input, solid, hud, sound, stalker, town } = this;
    const { p } = pilot;
    const before = this.spare.copy(p);
    pilot.steer(dt, this.time, input, solid);
    this.moved += before.distanceTo(p);
    this.diveTime += dt;
    if (pilot.bump > 1.3) sound.bump(pilot.bump);
    this.dead = Math.max(0, (this.dead ?? 0) - dt);
    const lit = pilot.lampOn;
    if (this.dead > 0) pilot.lampOn = Math.sin(this.time * 53) > 0.72;
    pilot.follow(dt, this.time, input, solid);
    pilot.lampOn = lit;

    // Air.
    const depth = SEA - p.y;
    if (depth > 1.4) this.airLeft = Math.max(0, this.airLeft - dt);
    if (this.airLeft < 60) this.once(`low${this.diveCount}`, () => this.say(TALK.low, { urgent: true }));
    if (this.airLeft < 24) {
      this.once(`last${this.diveCount}`, () => this.say(TALK.last, { urgent: true }));
      if (this.time > (this.nextAlarm ?? 0)) {
        this.nextAlarm = this.time + (this.airLeft < 10 ? 0.8 : 1.7);
        sound.alarm();
      }
    }

    // Things to find.
    const gate = town.gate;
    const chainFar = Math.hypot(p.x - gate.x, p.z - gate.z);
    let holding = null;
    for (const target of this.things) {
      const { find } = target;
      if (target.state !== "waiting" || !target.known || find.state !== "waiting" || target.carried) continue;
      const far = find.home.distanceTo(p);
      const calmEnough = pilot.v.length() < 4.4;
      if (far < 5.6 && calmEnough) {
        target.hold = Math.min(1, target.hold + dt / 1.35);
        holding = target;
        if (target.hold >= 1) this.take(target);
      } else target.hold = Math.max(0, target.hold - dt * 1.6);
      if (target.hold > 0 && !holding) holding = target;
    }
    this.holding = holding;
    if (this.askAt && this.time > this.askAt) this.ask();
    this.knock(dt, !!holding);
    if (this.visit) return;
    this.carry(dt);

    // What Mara sees on her dials.
    if (this.diveTime > 1.5 && this.moved < 5) this.once("move", () => hud.tip(this.touch ? "Hold a finger on the water: you swim where you point." : "Hold the mouse button: you swim where you point.", 60));
    if (this.moved > 9 && this.said.has("move")) this.once("moved", () => hud.tip(""));
    if (depth > 24) this.once("dark", () => this.say(TALK.dark));
    if (depth > 44 && chainFar < 40 && p.y < town.home.top + 24) this.once("roof", () => this.say(this.guest ? TALK.roofGuest : TALK.roof));
    const { bottle } = this;
    const [jar] = this.targets;
    if (bottle?.state === "waiting") {
      if (bottle.find.home.distanceTo(p) < 17) this.once("bottle", () => this.say(TALK.bottle));
    } else if (!bottle && jar.state === "waiting" && jar.find.home.distanceTo(p) < 17) this.once("jar", () => this.say(TALK.jar));

    // The Night Bus.
    if (this.showAt && this.time > this.showAt && p.y < town.home.top + 26) {
      // Not in a corner where nobody would see it: try again until the view is good.
      const eye = this.camera.position;
      if (stalker.show(eye, { x: Math.sin(pilot.eyeYaw), z: Math.cos(pilot.eyeYaw) }, this.time > this.showLast)) {
        this.showAt = 0;
        this.met = true;
        this.after(2.6, () => this.say(TALK.windows, { urgent: true }));
        this.after(12.5, () => this.once("dark2", () => this.say(TALK.dark2)));
        if (this.round > 0) this.after(24, () => this.teach());
      } else this.showAt = this.time + 0.6;
    }
    if (stalker.keen > 0.3 && this.time > (this.nextGuard ?? 0)) {
      this.nextGuard = this.time + 1;
      let near = null;
      for (const one of this.wanted) if (one.state === "waiting" && (!near || one.find.home.distanceTo(p) < near.distanceTo(p))) near = one.find.home;
      stalker.guard = near;
      if (near && this.taught && this.time > (this.taughtAt ?? 0) + 18 && stalker.state === "roam" && stalker.far < 105 && this.bus.head.distanceTo(near) < 50 && near.distanceTo(p) < 120 && near.distanceTo(p) > 24) this.once("guard", () => this.say(TALK.guard));
    }
    this.tendCars(dt);
    const lampLit = pilot.lampOn && !(this.dead > 0);
    const what = stalker.update(dt, this.time, { p, lamp: lampLit, thrust: pilot.thrust, safe: chainFar < 10 || !!this.wild.cover, cover: !!this.wild.cover });
    if (what === "hunt") {
      sound.hunt();
      this.once("hunt", () => this.say(TALK.hunt, { urgent: true }));
      this.hunted = true;
    }
    if (what === "crunch" && this.lure) {
      const { lure } = this;
      const close = clamp(1.2 - Math.hypot(lure.x - p.x, lure.y - p.y, lure.z - p.z) / 80, 0.12, 1);
      sound.crunch(close);
      pilot.shake = Math.max(pilot.shake, close * 0.6);
      // Half as high, and shoved to the side.
      this.cars[lure.at + 1] += 0.22;
      this.cars[lure.at + 3] += 0.6;
      this.cars[lure.at + 5] *= 0.5;
      this.look.own?.reef.again(lure.x, lure.z);
      this.view.last.x = 1e9;
      this.calmCar();
      this.after(1, () => this.once(`eaten${this.diveCount}`, () => this.say(TALK.eaten, { urgent: true })));
    }
    if (what === "bite") {
      sound.bite();
      pilot.shake = 1.25;
      this.pipe.hurt = 1;
      this.dead = 2.4;
      this.airLeft = Math.max(6, this.airLeft - this.loss);
      const lost = this.targets.findLast((one) => one.state === "basket");
      if (lost) {
        const { x, z } = lost.find.mesh.position;
        lost.state = "waiting";
        lost.hold = 0;
        lost.find.drop(this.solid.topAt(x, z) + 0.02);
        sound.slip();
        this.after(1.6, () => this.say(TALK.shaken, { urgent: true }));
      }
      const away = this.spare.copy(p).sub(this.bus.head).setY(0.4).normalize();
      pilot.v.addScaledVector(away, 9);
      this.after(lost ? 6 : 2.2, () => this.once("bite", () => this.say(TALK.bite, { urgent: !lost })));
      this.hunted = false;
    }
    if (this.hunted && (stalker.state === "search" || stalker.state === "leave")) {
      this.hunted = false;
      this.once("lost", () => this.say(TALK.lost));
    }

    this.wild.update(dt, this.time);
    this.mutter();
    this.stirWater(dt);

    // Signs and gauges.
    hud.street(this.streetAt(p.x, p.z));
    hud.air(this.airLeft / this.airMax, this.airLeft);
    hud.depth(depth);
    hud.goals((bottle?.state === "waiting" ? [bottle] : this.wanted.filter((one) => one.known)).map(({ name, what: thing, state }) => ({ name, what: thing, state })));
    this.marks(chainFar);

    if (this.airLeft <= 0) {
      for (const target of this.targets) if (target.state === "basket") {
        target.state = "waiting";
        target.hold = 0;
        target.find.put(target.first.x, target.first.y, target.first.z, target.turn);
      }
      this.mode = "winch";
      this.modeTime = 0;
      this.fadeTo = 0;
      input.on = false;
      input.release();
      this.onMode?.("winch");
      return;
    }
    const brings = this.targets.some((one) => one.state === "basket");
    // Coming up counts once you have really been down there.
    this.deepest = Math.max(this.deepest, depth);
    if (depth < 1.1 && this.diveTime > 7 && (brings || this.deepest > 9)) this.arrive("up");
  }

  /** Something large ran into the boat, and that costs air. */
  struck(one, part, way) {
    if (this.time < (this.sore ?? 0)) return;
    this.sore = this.time + 4;
    const { pilot, sound } = this;
    sound.bite();
    pilot.shake = 1.25;
    this.pipe.hurt = 1;
    this.dead = 1.6;
    this.airLeft = Math.max(6, this.airLeft - this.loss * part);
    const away = this.spare.copy(pilot.p).sub(one.at).setY(0);
    // Out of its way, to the side somebody is already on.
    const side = Math.sign(away.x * way.z - away.z * way.x) || 1;
    pilot.v.set(way.x * 6 + way.z * side * 9, 3.5, way.z * 6 - way.x * side * 9);
    this.wild.say(`hit-${one.kind}`, { urgent: true });
  }

  /** The front door. It was never locked: whoever waits right in front of it sends the eye on the hose inside. */
  knock(dt, busy) {
    const { rooms, pilot, stalker, doorstep: at } = this;
    this.doorFar = 999;
    if (!rooms || this.targets[0].state === "waiting" || this.time < this.doorAt) return;
    rooms.toTown(0, 1.3, -0.4, at);
    const { p, yaw } = pilot;
    const far = (this.doorFar = at.distanceTo(p));
    // Whoever has just come out does not want to go straight back in.
    if (far > 8) this.doorFree = true;
    if (far < 20) this.once("ajar", () => this.say(this.guest ? TALK.ajarGuest : TALK.ajar));
    const ahead = (at.x - p.x) * Math.sin(yaw) + (at.z - p.z) * Math.cos(yaw);
    const still = !busy && this.doorFree && far < 5.2 && ahead > far * 0.3 && pilot.v.length() < 2.6 && !(this.dead > 0) && stalker.state !== "hunt";
    this.doorHold = clamp(this.doorHold + (still ? dt / 1.9 : -dt * 1.6), 0, 1);
    if (this.doorHold >= 1) this.enter();
  }
  /** What is in the basket hangs under the boat, wherever that goes. */
  carry(dt) {
    let slot = 0;
    for (const target of this.things) if (target.state !== "home") target.find.update(dt, this.time, this.sub, target.state === "basket" ? slot++ : 2);
  }
  /** Into the house. Out here everything waits until the eye is back. */
  enter() {
    this.aside = { steps: this.steps, since: this.time, met: this.met };
    this.steps = [];
    this.doorHold = 0;
    this.hud.tip("");
    this.rooms.enter();
    this.visit = new Visit(this);
    this.mode = "inside";
    this.modeTime = 0;
    this.onMode?.("inside");
  }
  /** The eye is back in the boat, and everything goes on where it stopped. */
  back() {
    const { aside, visit, stalker, pilot } = this;
    const long = this.time - aside.since;
    visit.close();
    this.visit = null;
    this.mode = "dive";
    this.modeTime = 0;
    this.steps = [...this.steps, ...aside.steps.map(([at, action]) => [at + long, action])];
    this.been = true;
    this.doorFree = false;
    if (this.askAt) this.askAt = this.time + 1.5;
    if (this.met) {
      stalker.wake(pilot.p);
      if (!aside.met) {
        // It has already been at the window. Now Mara tells what it was.
        this.showAt = 0;
        this.after(this.askAt ? 24 : 5, () => this.once("dark2", () => this.say(TALK.dark2)));
        if (this.round > 0) this.after(40, () => this.teach());
      }
    } else if (this.showAt) {
      this.showAt += long;
      this.showLast += long;
    }
    this.save();
    this.onMode?.("dive");
    this.hud.measure();
  }

  /** What the people on the rafts need next, once the photo is in the basket. */
  ask() {
    this.askAt = 0;
    this.say(TALK.more);
    if (!this.said.has("ping")) this.say(TALK.ping);
    this.after(1.4, () => {
      this.reveal();
      this.sound.tink();
    });
  }

  /** The bottle comes to the boat, and its letter opens by itself. */
  unroll() {
    const { bottle } = this;
    bottle.state = "read";
    bottle.hold = 0;
    bottle.find.state = "taken";
    this.sound.pick();
    this.after(1.4, () => {
      bottle.find.state = "gone";
      bottle.find.mesh.visible = false;
      this.say(TALK.read);
      this.after(3, () => {
        this.reveal();
        this.sound.tink();
      });
      this.onLetter?.(bottle.letter);
    });
  }

  take(target) {
    if (target === this.bottle) return this.unroll();
    target.state = "basket";
    target.find.state = "taken";
    target.hold = 0;
    this.sound.pick();
    const { rooms, been } = this;
    // There is time for a look at the front door before anybody asks for the next thing.
    const pause = rooms && !been ? 15 : 0;
    if (target.had) this.say(TALK.again, { urgent: true });
    else if (target.kind === "photo") {
      this.say(TALK.photo, { urgent: true });
      if (pause) this.once("ajar", () => this.say(this.guest ? TALK.ajarGuest : TALK.ajar));
      if (!this.met) {
        this.showAt = this.time + 17 + pause;
        this.showLast = this.time + 42 + pause;
      }
    } else this.say(FOUND[target.kind] ?? FOUND_IN[target.thing] ?? TALK.basket, { urgent: true });
    target.had = true;
    if (target.kind === "photo") {
      this.doorAt = this.time + 5.5;
      if (this.wanted.some((one) => !one.known)) this.askAt = this.time + 6.2 + pause;
    }
    if (this.wanted.every((one) => one.state !== "waiting")) this.after(4, () => this.say(this.targets.some((one) => one.state === "waiting") ? TALK.enough : TALK.full));
  }

  /** At night the water glows where the boat and the Night Bus stir it. */
  stirWater(dt) {
    const night = clamp((0.72 - shared.uDay.value) / 0.38, 0, 1);
    this.sparks.mesh.material.uniforms.uNight.value = night;
    if (night < 0.03 || dt <= 0) return;
    const { pilot, sparks, bus, time } = this;
    const { p, v, yaw } = pilot;
    const fast = Math.min(1, v.length() / 8);
    const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
    sparks.stir(time, p.x - s * 2.3, p.y, p.z - c * 2.3, 0.75, (pilot.thrust * 0.8 + fast * 0.4) * 210 * dt);
    sparks.stir(time, p.x - s * 0.4, p.y, p.z - c * 0.4, 1.35, fast * 60 * dt);
    if (!bus.mesh.visible || this.stalker.far > 90) return;
    for (let i = 0; i < 5; i++) {
      const bone = bus.spine[Math.floor(Math.random() * bus.spine.length)];
      sparks.stir(time, bone.x, bone.y, bone.z, 3.9, 62 * dt, 2.3);
    }
  }

  /** How loud the answer to the last sonar still is. */
  get loud() {
    return clamp(1 - (this.time - (this.pinged ?? -99) - 7) / 3, 0, 1);
  }
  /** The glass in front of the view: tags that show the way, and a ring that fills while you hold still. */
  glass() {
    const { camera, pilot, loud, visit } = this;
    const w = innerWidth;
    const h = innerHeight;
    const edge = Math.max(20, w * 0.04);
    const list = [];
    const seen = this.spare.copy(pilot.p).project(camera);
    // No tag may cover the boat. In the house there is none.
    const boat = { x: ((seen.x + 1) / 2) * w, y: ((1 - seen.y) / 2) * h, r: visit ? 0 : Math.min(w * 0.3, h * 0.19) };
    const goals = this.hud.goalBox.offsetHeight + 60;
    const room = { left: edge, right: w - edge - 84, top: 92, low: w < 700 ? h - goals + 12 : this.touch ? h - 200 : h - 168 };
    const put = (id, x, y, z, name, look, far, text = `${Math.round(far)} m`) => {
      const v = this.spare.set(x, y, z).project(camera);
      const behind = v.z > 1;
      let dx = ((behind ? -v.x : v.x) * w) / 2;
      let dy = ((behind ? Math.abs(v.y) + 0.35 : -v.y) * h) / 2;
      const over = Math.max(dx < 0 ? -dx / (w / 2 - room.left) : dx / (room.right - w / 2), dy < 0 ? -dy / (h / 2 - room.top) : dy / (room.low - h / 2));
      const away = behind || over > 1;
      const angle = away ? (Math.atan2(-dx, dy) * 180) / Math.PI : 0;
      if (away) {
        dx /= over;
        dy /= over;
      }
      let px = w / 2 + dx;
      const py = h / 2 + dy;
      if (away && py > boat.y - 60 && Math.abs(px - boat.x) < boat.r) px = boat.x + (px < boat.x ? -1 : 1) * boat.r;
      const right = away && px > room.right - 2;
      if (right && py > this.hud.airEnd + 26) px = w - edge;
      list.push({ id, x: px, y: py, away, side: !away ? "" : px < room.left + 2 ? "left" : right ? "right" : "", angle, text, name, look, strength: look ? 1 : clamp((far - 5) / 6, 0, 1) * (0.78 + 0.22 * loud) });
    };
    // Mara's words and the list stand below this line.
    const hang = () => this.hud.marksAt(list, this.touch ? h - 24 : room.low + 40, this.time);
    const ring = (at, amount) => {
      const v = at ? this.spare.copy(at).project(camera) : null;
      this.hud.holdAt(v ? ((v.x + 1) / 2) * w : 0, v ? ((1 - v.y) / 2) * h : 0, v && v.z < 1 ? amount : 0);
    };
    return { put, hang, ring };
  }
  /** Where the tags go out in the street. */
  marks(chainFar) {
    const { pilot, loud, doorFar, doorstep, rooms } = this;
    const { put, hang, ring } = this.glass();
    const open = this.things.filter((one) => one.state === "waiting" && one.known).map((one) => ({ one, far: one.find.home.distanceTo(pilot.p) }));
    open.sort((a, b) => a.far - b.far);
    open.forEach(({ one, far }, i) => put(this.things.indexOf(one), one.find.home.x, one.find.home.y + 2.1, one.find.home.z, i === 0 || loud > 0.05 ? one.name : "", "", far));
    if (this.airLeft < 75 || (!this.done && this.wanted.every((one) => one.state !== "waiting"))) put(9, this.town.gate.x, Math.min(SEA - 1, pilot.p.y + 9), this.town.gate.z, "Up the chain", "up", Math.hypot(chainFar, SEA - pilot.p.y));
    if (rooms && this.doorFree && doorFar < (loud > 0.05 ? 90 : this.been ? 14 : 45)) put("door", doorstep.x, doorstep.y + 1.5, doorstep.z, this.guest ? "The front door" : "Your front door", "door", doorFar, doorFar < 13 ? "Go inside" : undefined);
    const { car } = this;
    if (car) {
      const far = Math.hypot(car.x - pilot.p.x, car.y + 1 - pilot.p.y, car.z - pilot.p.z);
      put("car", car.x, car.y + 2, car.z, "Old car", "car", far, far > this.reach ? undefined : this.touch ? "Press the sonar" : "Press Space");
    }
    // What answered the sonar and is not in the album yet.
    if (loud > 0.05) for (const one of this.wild.strangers(pilot.p)) put(one.kind, one.x, one.y, one.z, ANIMALS[one.kind].tag, "wild", one.far);
    hang();
    const { holding } = this;
    if (holding && holding.hold > 0) ring(new THREE.Vector3(0, 0.6, 0).add(holding.find.home), holding.hold);
    else ring(this.doorHold > 0 ? doorstep : null, this.doorHold);
  }

  lights() {
    const points = shared.uPoint.value;
    const colors = shared.uPointColor.value;
    const { sub, surface } = this;
    const g = sub.group.position;
    const set = (i, x, y, z, reach, r, gr, b) => {
      points[i].set(x, y, z, reach);
      colors[i].set(r, gr, b);
    };
    if (this.film) return this.film.lights(set);
    if (this.visit) return this.visit.lights(set);
    if (!this.under) {
      set(0, g.x, g.y + 1.1, g.z, 7, 0.5, 0.33, 0.16);
      const lamp = surface.buoy.localToWorld(this.spare.set(0, 4.05, 0.95));
      set(1, lamp.x, lamp.y, lamp.z, 7.5, 2.6, 1.75, 0.95);
      // Four of the lit rooms throw their light on the water, the near ones first.
      const rooms = [0, 2, 1, 3, 4, 5, 6].filter((room) => surface.lit[room] > 0.01);
      for (let i = 0; i < 4; i++) {
        const at = surface.roomAt(rooms[i] ?? 0, this.spare);
        const k = i < rooms.length ? surface.lit[rooms[i]] * 2.1 : 0;
        set(2 + i, at.x, at.y, at.z, 13, k, k * 0.55, k * 0.22);
      }
      return;
    }
    const cabin = 0.25 + 0.75 * this.pilot.lampPower;
    set(0, g.x, g.y + 1.7, g.z, 11, 0.52 * cabin, 0.37 * cabin, 0.21 * cabin);
    sub.body.material.uniforms.uGlow.value = 0.1 + 0.9 * this.pilot.lampPower;
    let near = null;
    for (const target of this.things) if (target.state === "waiting" && target.known) {
      const far = target.find.home.distanceTo(g);
      if (far < 46 && (!near || far < near.far)) near = { target, far };
    }
    // The front door has a light of its own until somebody has been inside.
    if (!near && !this.been && this.doorFar < 46) near = { door: this.doorstep, far: this.doorFar };
    const { lure } = this;
    if (lure) {
      // The car that is awake lights up the street in front of it.
      const k = lure.on ? 1 : 0;
      set(1, lure.x + Math.sin(lure.yaw) * 2.9, lure.y + 1, lure.z + Math.cos(lure.yaw) * 2.9, 20, 2.7 * k, 2.1 * k, 1.2 * k);
    } else if (near) {
      const k = 0.55 + 0.35 * Math.sin(this.time * 2.1);
      const at = near.door ?? near.target.find.home;
      set(1, at.x, at.y + 1.1, at.z, 7, 1.5 * k, 1.0 * k, 0.5 * k);
    } else colors[1].set(0, 0, 0);
    this.wild.lights(set, this.bus);
  }
  /** What the windows of the Night Bus throw on the walls it passes. */
  busLights(set) {
    const { bus } = this;
    for (let i = 0; i < 4; i++) {
      if (!bus.mesh.visible) {
        set(2 + i, 0, -400, 0, 1, 0, 0, 0);
        continue;
      }
      const bone = bus.spine[5 + i * 5];
      const k = 1.05 * bus.lights.value;
      set(2 + i, bone.x, bone.y + 0.4, bone.z, 15, k, k * 0.55, k * 0.2);
    }
  }

  draw(dt) {
    const { camera, pipe, renderer, view, signs } = this;
    const [w, h] = this.frame ?? [innerWidth, innerHeight].map((v) => Math.max(2, Math.round(v * this.scale)));
    if (this.canvas.width !== w || this.canvas.height !== h) renderer.setSize(w, h, false);
    pipe.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = (camera.aspect < 0.85 ? 74 : camera.aspect < 1.25 ? 64 : 58) + (this.visit?.wider ?? 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.snow.material.uniforms.uScale.value = this.sparks.mesh.material.uniforms.uScale.value = h;
    shared.uTime.value = this.time;
    shared.uSkyTime.value = this.time + (this.skyAhead ?? 0);
    shared.uCam.value.copy(camera.position);
    shared.uUnder.value = this.under ? 1 : 0;
    const { under, visit } = this;
    this.lights();
    if (view) {
      view.group.visible = signs.group.visible = !this.look.on || !!this.film || this.look.deep;
      view.update(camera, !under);
      signs.update(camera);
    }
    this.look.update(camera);
    this.look.shade(camera);
    const deep = SEA - camera.position.y;
    this.snow.visible = under;
    this.shoals.mesh.visible = under && !visit?.inwards;
    this.sparks.mesh.visible = under && shared.uDay.value < 0.7;
    this.whale.mesh.visible = under && !!(this.whaleHome || this.whaleChurch || this.whale.line);
    this.jellies.mesh.visible = under && deep < 74;
    this.chain.group.visible = under && !!view;
    this.wild.group.visible = under && !this.film && !visit?.inwards;
    if (this.shoals.mesh.visible && view) this.shoals.update(dt, this.time, camera.position, (x, z) => view.groundAt(x, z), (x, z, y) => this.solid.blocked(x, z, y, 1));
    pipe.exposure = under ? 1.25 : this.look.on ? 1.2 : 1;
    pipe.shafts = (0.42 + 1.5 * Math.exp(-Math.max(0, deep) / 20)) * (visit?.outside ?? 1);
    pipe.fade = this.fade;
    const { film, surface } = this;
    if (film) film.spray.material.uniforms.uScale.value = h;
    // The water mirrors what stands on it: the drowning street, and in the realistic look the rafts too.
    const sea = film ? surface.tide : !under && this.look.on ? surface.ocean : null;
    if (sea) {
      const { uniforms } = sea.material;
      const much = (uniforms.uMirrorOn.value = film && !(this.look.on && film.t > film.open) ? film.mirror : 1);
      if (much > 0.01) {
        const height = !film ? SEA : this.look.on ? film.plane : Math.max(0.12, film.level);
        // The ground lies below the mirror, and wet streets look into it themselves.
        const under1 = [sea, ...(film && view ? [view.streets, ...view.floor] : [])];
        for (const mesh of under1) mesh.visible = false;
        const whole = film && view && this.look.simple(true);
        uniforms.uMirror.value = pipe.reflect(this.scene, camera, height);
        if (whole) this.look.simple(false);
        uniforms.uMirrorMat.value.copy(pipe.mirrorMat);
        if (uniforms.uMirrorY) uniforms.uMirrorY.value = height;
        for (const mesh of under1) mesh.visible = true;
      }
    }
    pipe.render(this.scene, camera, under && view ? (visit ?? this).casters() : []);
  }

  /** The sharpest picture that makes sense on this screen. */
  get most() {
    return Math.min(devicePixelRatio || 1, this.touch ? 1.6 : 1.5, Math.sqrt((this.touch ? 1.3e6 : 3.2e6) / Math.max(1, innerWidth * innerHeight)));
  }
  /** Looks for the best picture that still moves smoothly on this computer. */
  tune(ms) {
    const { look, builder } = this;
    // While shaders are being built every picture takes longer. That says little about this computer, so it is looked at again afterwards.
    const quiet = look.settled && !builder.open;
    if (quiet !== this.quiet) this.retune();
    this.quiet = quiet;
    const { most, pace, tried } = this;
    // Before the picture gets really blurred, the realistic look has a lighter version.
    const least = most * (look.level > 1 ? 0.8 : 0.5);
    this.scale = this.scale ? Math.min(this.scale, most) : most;
    // While nobody plays, browsers slow a page down on purpose. And while another look is being built, it says nothing.
    if (document.hidden || !document.hasFocus() || look.turning) {
      pace.length = 0;
      return;
    }
    // Where every picture takes long, fewer of them have to do.
    if (pace.push(ms) < 48 && (pace.length < 12 || pace.reduce((sum, one) => sum + one) < 1400)) return;
    // The middle half of them, so a few hitches do not count.
    const half = pace.sort((a, b) => a - b).slice(pace.length >> 2, -(pace.length >> 2));
    const typical = half.reduce((sum, one) => sum + one) / half.length;
    pace.length = 0;
    if (typical > 23) {
      if (tried.stuck) return;
      if (tried.up) {
        // Too sharp. Try again later, and each time after a longer rest.
        tried.limit = tried.up;
        tried.rest = tried.pause;
        tried.pause *= 2;
      }
      tried.up = 0;
      const { from } = tried;
      if (from && !from.helped) {
        from.helped = typical < from.typical * 0.93;
        if (!from.helped) {
          // Fewer pixels do not help, so something else holds it up: back to the sharp picture. If it is really slow, fewer things in it may help.
          this.scale = from.scale;
          tried.from = null;
          tried.stuck = !(quiet && typical > (look.level > 1 ? 36 : 50) && look.easier());
          return;
        }
      }
      tried.from ??= { scale: this.scale, typical };
      if (this.scale > least * 1.01) this.scale = Math.max(least, this.scale * (typical > 45 ? 0.64 : 0.8));
      // The simpler look is for computers that cannot even draw 28 pictures a second otherwise.
      else if (look.level > 1 ? quiet || (typical > 45 && look.took > 16) : quiet && typical > 36) {
        if (look.easier() && !look.wanted) this.scale = most * 0.8;
      }
      return;
    }
    tried.from = null;
    if (tried.limit < Infinity && --tried.rest < 0) tried.limit = Infinity;
    const room = Math.min(most, tried.limit);
    tried.up = typical < 18.5 && this.scale < room * 0.99 ? this.scale : 0;
    if (tried.up) this.scale = Math.min(room, this.scale * 1.12);
  }
  /** A new scene may be lighter or heavier than the last one. */
  retune() {
    this.pace.length = 0;
    this.tried = { limit: Infinity, rest: 0, pause: 24, up: 0, from: null, stuck: false };
  }

  step(dt) {
    this.time += dt;
    this.modeTime = (this.modeTime ?? 0) + dt;
    const { camera, pilot, pipe } = this;
    if (shared.uPing.value.w < 60) shared.uPing.value.w += dt;
    const due = this.steps.filter(([at]) => at <= this.time);
    if (due.length) {
      this.steps = this.steps.filter(([at]) => at > this.time);
      for (const [, action] of due) action();
    }
    if (this.flip) {
      const before = this.flip.t;
      this.flip.t = Math.min(1, before + dt * 1.25);
      if (before < 0.5 && this.flip.t >= 0.5) this.surface.write(this.flip.name);
      const k = smooth(this.flip.t);
      this.surface.sign.rotation.x = k < 0.5 ? k * Math.PI : (k - 1) * Math.PI;
      if (this.flip.t >= 1) this.flip = null;
    }
    pipe.hurt = Math.max(0, pipe.hurt - dt * 0.7);
    pipe.wet = Math.max(0, pipe.wet - dt * 0.75);
    this.fade += (this.fadeTo - this.fade) * ease(2.6, dt);
    shared.uDay.value += (this.dayTo - shared.uDay.value) * ease(0.4, dt);
    let above = null;

    if (this.mode === "film") {
      above = this.film.step(dt);
      if (above.over) {
        this.cut();
        above = this.shot("title");
      }
    }
    if (this.mode === "title" || this.mode === "film") {
      above ??= this.shot("title");
      if (this.camera.aspect < 0.85) this.berth(-1.6, 4.6, Math.PI - 0.8);
      else this.berth(2.7, 2.3, Math.PI - 0.7);
      if (this.film) this.sub.group.position.y += this.surface.lift * 0.6;
    } else if (this.mode === "sink") {
      const k = clamp(this.modeTime / 5.2, 0, 1);
      pilot.v.y = -3 * smooth(clamp((this.modeTime - 1.3) / 1.7, 0, 1)) - 0.12;
      pilot.p.y += pilot.v.y * dt;
      pilot.yaw = this.sinkFrom.yaw + (this.sinkTo - this.sinkFrom.yaw) * smooth(clamp(this.modeTime / 2.6, 0, 1));
      pilot.eyeYaw = this.sinkTo;
      pilot.thrust = 0.5;
      pilot.follow(dt, this.time, this.input, this.solid);
      const s = smooth(clamp(this.modeTime / 3.1, 0, 1));
      camera.position.lerpVectors(this.from.p, camera.position.clone(), s);
      camera.quaternion.slerpQuaternions(this.from.q, camera.quaternion.clone(), s);
      if (k >= 1) {
        pilot.yaw = this.sinkTo;
        this.mode = "dive";
        this.diveCount = (this.diveCount ?? 0) + 1;
        this.modeTime = 0;
        this.input.on = true;
        this.hud.show(true);
        this.onMode?.("dive");
      }
      this.wild.update(dt, this.time);
    } else if (this.mode === "dive") this.play(dt);
    else if (this.mode === "inside") this.visit.step(dt);
    else if (this.mode === "winch") {
      pilot.v.multiplyScalar(Math.exp(-dt));
      pilot.p.y += dt * 1.5;
      pilot.follow(dt, this.time, this.input, this.solid);
      if (this.modeTime > 2.6) {
        this.fadeTo = 1;
        this.arrive("winch");
      }
    }
    if (this.mode === "surface" || this.mode === "end") {
      above = this.shot(this.mode === "end" ? "feast" : "village");
      if (this.mode === "end" && this.from) {
        const k = smooth(clamp(this.modeTime / 6, 0, 1));
        above.p.lerpVectors(this.from.p, above.p.clone(), k);
        above.q.slerpQuaternions(this.from.q, above.q.clone(), k);
      }
      this.berth(-5.6, -3.6, Math.PI + 0.62);
      for (const target of this.targets) if (target.state === "basket") target.find.update(dt, this.time, this.sub, 0);
    }
    if (above) {
      camera.position.copy(above.p);
      camera.quaternion.copy(above.q);
    }
    camera.updateMatrixWorld();
    const under = !this.film && camera.position.y < SEA + waveAt(camera.position.x, camera.position.z, this.time);
    if (under !== this.under) {
      this.under = under;
      pipe.wet = this.calm ? 0.25 : 1;
      if (this.mode === "sink") this.sound.splash();
    }
    this.surface.update(dt, this.time, under, camera, this.calm);
    if (this.town) {
      const over = (this.targets[0].state === "waiting" ? this.whaleHome : this.whaleChurch) ?? this.whaleHome ?? this.whaleChurch;
      const { whalePlace: at, whale } = this;
      if (over) {
        // They keep their height until they are there, so no roof is in the way.
        const high = Math.hypot(over.x - at.x, over.z - at.z) > 24 ? Math.max(over.y, this.whaleHome?.y ?? 0) : over.y;
        const k = ease(0.02, dt);
        at.x += (over.x - at.x) * k;
        at.y += (high - at.y) * k;
        at.z += (over.z - at.z) * k;
        whale.wide += ((over === this.whaleChurch ? 26 : 34) - whale.wide) * ease(0.03, dt);
      }
      whale.update(this.time, at.x, at.y, at.z);
    }
    const far = this.stalker?.far ?? 999;
    const { visit } = this;
    this.sound.update({ under: this.under, thrust: visit ? 0 : pilot.thrust, beast: visit ? visit.beast : this.mode === "dive" && this.bus.mesh.visible ? clamp(1 - (far - 4) / 58, 0, 1) * this.bus.lights.value : 0, playing: this.mode === "dive" || this.mode === "sink", air: !!visit?.above, layers: this.film || !this.town ? 0 : Math.ceil((this.delivered / this.targets.length) * 4), film: this.film?.sound });
    this.hud.update(this.time, (text) => this.sound.voice(text));
  }

  run() {
    const { look, builder } = this;
    let before = performance.now();
    let drawn = 0;
    // Where every picture has to wait for each new shader, the first one of the simpler look comes when all it needs is built.
    let still = !builder.many;
    const opening = async () => {
      await look.ready("title");
      if (look.wanted) return;
      if (!this.warmScene) this.warm();
      await this.opened;
    };
    if (still) opening().catch((error) => console.warn(error)).finally(() => (still = false));
    this.renderer.setAnimationLoop((now) => {
      const ms = now - before;
      before = now;
      if (this.frozen || still || builder.busy || (look.wanted && !look.there)) return;
      this.canvas.classList.add("there");
      if (this.paused) {
        // Nothing moves, so a new picture now and then is enough, in case the window or the look has changed.
        if (now - drawn < 400) return;
        drawn = now;
        return void this.draw(0);
      }
      this.tune(ms);
      const dt = Math.min(0.05, ms / 1000);
      this.step(dt);
      this.draw(dt);
      if (this.flash) this.develop();
      if (!this.warmScene && !look.wanted) this.warm();
    });
  }
}
