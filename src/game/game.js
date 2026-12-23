// The game: from the evening above, down to your street, and home again with a full basket.
import * as THREE from "../../vendor/three.module.min.js";
import { inside } from "../map/shape.js";
import { Pipeline } from "../render/pipeline.js";
import { makeBackdrop, makeCaustic, makeNoise, SEA, shared } from "../render/water.js";
import { NightBus } from "../world/creature.js";
import { Boats, makeSpray } from "../world/evening.js";
import { Chain, Find } from "../world/finds.js";
import { Jellies, makeSnow, Shoals, Whale } from "../world/life.js";
import { filmHouses, houseMaterials, sandMaterial, streetMaterial } from "../world/materials.js";
import { makeLoose } from "../world/props.js";
import { Signs } from "../world/signs.js";
import { Submarine } from "../world/sub.js";
import { makeOcean, ROOMS, Surface, waveAt } from "../world/surface.js";
import { TownView } from "../world/town-view.js";
import { Solid } from "./collide.js";
import { Film } from "./film.js";
import { Hud } from "./hud.js";
import { Input } from "./input.js";
import { Pilot } from "./pilot.js";
import { postcard } from "./postcard.js";
import { Sound } from "./sound.js";
import { Stalker } from "./stalker.js";
import { FITTED, FOUND, TALK } from "./words.js";

const smooth = (k) => k * k * (3 - 2 * k);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const turnTo = (from, to) => ((((to - from) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
const NAME = "Down My Street";
const SONAR = 78;
const AIR = 300;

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
    this.scene = new THREE.Scene();
    this.snow = makeSnow(coarse ? 2600 : 5200);
    this.shoals = new Shoals(coarse ? 360 : 620);
    this.sub = new Submarine();
    this.whale = new Whale();
    this.jellies = new Jellies();
    this.bus = new NightBus();
    this.chain = new Chain();
    this.surface = new Surface();
    this.scene.add(makeBackdrop(this.pipe.unproject), this.surface.group, this.snow, this.shoals.mesh, this.sub.group, this.whale.mesh, this.jellies.mesh, this.bus.mesh, this.chain.group);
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
    this.anchor(0, 0, 0);
    this.surface.write(NAME);
    this.spare = new THREE.Vector3();
  }

  /** Browsers need some seconds to build the big shaders. That starts as soon as the title stands, while somebody is still typing an address. */
  warm() {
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
    this.renderer.compile(scene, this.camera);
  }

  /** Waits until every shader of this town is built, so neither the evening nor the first dive begins with a frozen picture. */
  async prepare() {
    const { renderer, scene, camera, pipe, view } = this;
    const shadows = new THREE.Scene().add(new THREE.Mesh(pipe.quad.geometry, pipe.blur));
    for (const mesh of this.casters()) shadows.add(new THREE.Mesh(mesh.geometry, mesh.userData.shadow));
    view.young(true);
    const evening = renderer.compileAsync(scene, camera);
    view.young(false);
    await Promise.all([evening, renderer.compileAsync(scene, camera), renderer.compileAsync(shadows, camera)]);
  }

  /** Everything that throws a shadow in the light of the lamp. */
  casters() {
    const { view, signs, chain, whale, bus, targets } = this;
    return [...view.casters, ...signs.casters, ...chain.casters, whale.mesh, bus.mesh, ...targets.filter((one) => one.state === "waiting").map((one) => one.find.mesh)];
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
    return new Promise((done, fail) => {
      worker.onmessage = async ({ data }) => {
        if (id !== this.job) return;
        if (data.step === "map" || data.step === "build") onStep?.(data);
        else if (data.step === "failed") fail(new Error(data.message));
        else {
          worker.terminate();
          this.settle(place, data.town, data.world);
          await this.prepare().catch(() => {});
          if (id === this.job) done(data.town);
        }
      };
      worker.onerror = (event) => {
        event.preventDefault?.();
        if (id === this.job) fail(new Error(event.message || "worker"));
      };
      worker.postMessage({ id, place: { lat: place.lat, lon: place.lon } });
    });
  }

  clear() {
    if (this.view) {
      const { view, signs, targets } = this;
      for (const mesh of [view.group, signs.group, ...targets.map((one) => one.find.mesh)]) this.scene.remove(mesh);
      // The old town is thrown away only when the next one is ready: its shaders can be used again.
      const before = this.drop;
      this.drop = () => {
        before?.();
        view.dispose();
        signs.dispose();
        for (const target of targets) target.find.dispose();
      };
    }
    this.view = this.signs = this.solid = this.stalker = this.town = null;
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
    const { gate } = town;
    this.gateFloor = gate.roof ? this.solid.topAt(gate.x, gate.z) : ground(gate.x, gate.z);
    this.chain.put(gate.x, gate.z, this.gateFloor, gate.nx, gate.nz);
    this.jellies.spread(gate.x, gate.z);
    const make = (thing, x, z, nx, nz, more) => {
      const find = new Find(thing);
      find.put(x, Math.max(ground(x, z), gate.roof && more.kind === "photo" ? this.gateFloor : -9) + 0.02, z, Math.atan2(nx, nz));
      this.scene.add(find.mesh);
      return { find, state: "waiting", hold: 0, ...more };
    };
    this.targets = [
      make("photo", gate.wx + gate.nx * 1.5, gate.wz + gate.nz * 1.5, gate.nx, gate.nz, { kind: "photo", name: "Your house", what: "at the end of the chain", room: "", known: true }),
      ...town.finds.map((one) => make(one.thing, one.x, one.z, one.nx, one.nz, { kind: one.kind, name: one.name, what: one.what, room: one.room, known: false })),
    ];
    this.stalker = new Stalker(this.bus, town, this.solid, ground);
    this.airMax = this.airLeft = AIR;
    this.pilot.speed = 1;
    this.pilot.power = 6.4;
    this.pilot.lampOn = true;
    this.delivered = 0;
    this.showAt = 0;
    this.said.clear();
    this.steps = [];
    this.surface.want.fill(0);
    this.surface.lit.fill(0);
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

  /** Shows how the sea came to this street. */
  watch() {
    if (!this.town || this.mode !== "title") return;
    this.film = new Film(this);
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
    this.input.release();
    this.moved = 0;
    this.diveTime = 0;
    this.deepest = 0;
    this.hud.air(1, this.airMax);
    this.hud.quiet();
    this.once("sink", () => {
      this.after(2.6, () => this.say(TALK.sink));
      if (!this.whaleHome && !this.whale.line) return;
      this.whale.meet(this.time + 9.6, Math.sin(this.sinkTo + 0.12), Math.cos(this.sinkTo + 0.12), position);
      this.after(8.6, () => this.sound.whale());
      this.after(6.5, () => this.say(TALK.whale));
    });
    if (this.stalker.state !== "sleep") this.stalker.wake(this.pilot.p);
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
    for (const target of this.targets) if (target.state === "waiting" && target.known) this.sound.answer(p.distanceTo(target.find.home) / SONAR + 0.12, i++);
    this.stalker.hear(p, 0.3);
    this.said.add("ping");
  }
  toggleLamp() {
    if (this.mode !== "dive" || this.dead > 0) return;
    this.pilot.lampOn = !this.pilot.lampOn;
    this.sound.lamp(this.pilot.lampOn);
    this.onLamp?.(this.pilot.lampOn);
  }

  async picture() {
    if (!this.town || !["dive", "end", "surface"].includes(this.mode)) return;
    this.draw(0);
    const line = this.mode === "dive" ? `${Math.max(1, Math.round(SEA - this.pilot.p.y))} m under the sea` : "";
    await postcard(this.canvas, { street: this.name, town: this.place.town || this.town.town, line });
  }

  arrive(kind) {
    this.mode = "surface";
    this.modeTime = 0;
    this.input.release();
    this.input.on = false;
    this.hud.show(false);
    this.hud.quiet();
    this.fade = kind === "up" ? 0.12 : 0;
    this.pipe.wet = kind === "up" ? 1 : 0;
    this.under = false;
    if (kind === "up") this.sound.splash();
    shared.uPing.value.w = 99;
    const all = this.targets.length;
    const bring = this.targets.filter((one) => one.state === "basket");
    let at = 1.5;
    if (kind === "winch") {
      this.say(TALK.out);
      at = 3.2;
    }
    const fitted = [];
    for (const target of bring) {
      this.after(at, () => {
        target.state = "home";
        target.find.state = "gone";
        target.find.mesh.visible = false;
        this.surface.light(this.targets.indexOf(target));
        this.sound.deliver(this.delivered);
        this.delivered++;
        this.say(target.kind === "photo" ? "We've put them in the window, where everybody can see them." : `${target.room[0].toUpperCase()}${target.room.slice(1)} has its light back.`);
      });
      at += 3.1;
      const next = FITTED[this.delivered + fitted.length];
      if (next && this.delivered + bring.length < all) fitted.push(next);
    }
    this.after(at + 0.4, () => {
      if (this.delivered >= all) return this.feast();
      this.fit();
      const [title, text] = fitted.length ? [fitted.map(([name]) => name).join(" and ").replace(/^./, (one) => one.toUpperCase()), fitted.map(([, line]) => line).join(" ")] : kind === "winch" ? ["Full tanks", "Everything you dropped is back in its place. Come up a little earlier this time."] : ["Full tanks", "Your basket is still empty. Send out a sonar down there, and the names will light up."];
      this.onCard?.({ title, text, actions: [["Dive again", () => this.dive(), "enamel"]] });
    });
    this.onMode?.("surface");
  }

  fit() {
    this.airMax = AIR + (this.delivered > 0 ? 80 : 0);
    this.pilot.speed = this.delivered > 1 ? 1.22 : 1;
    this.pilot.power = this.delivered > 2 ? 8.8 : 6.4;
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
        text: `Four things came home from ${this.name}, and there is music on the rafts tonight.`,
        actions: [
          ["Save a postcard", () => this.picture(), "enamel", true],
          ["Keep diving", () => this.dive(), "plain"],
          ["Somewhere else", () => this.leave(), "plain"],
        ],
      }),
    );
    this.onMode?.("end");
  }

  leave() {
    this.job++;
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
    for (const target of this.targets) {
      const { find } = target;
      if (target.state !== "waiting" || !target.known) continue;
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
    let slot = 0;
    for (const target of this.targets) if (target.state !== "home") target.find.update(dt, this.time, this.sub, target.state === "basket" ? slot++ : 0);

    // What Mara sees on her dials.
    if (this.diveTime > 1.5 && this.moved < 5) this.once("move", () => hud.tip(this.touch ? "Hold a finger on the water: you swim where you point." : "Hold the mouse button: you swim where you point.", 60));
    if (this.moved > 9 && this.said.has("move")) this.once("moved", () => hud.tip(""));
    if (depth > 24) this.once("dark", () => this.say(TALK.dark));
    if (depth > 44 && chainFar < 40 && p.y < town.home.top + 24) this.once("roof", () => this.say(TALK.roof));
    const jar = this.targets[0];
    if (jar.state === "waiting" && jar.find.home.distanceTo(p) < 17) this.once("jar", () => this.say(TALK.jar));

    // The Night Bus.
    if (this.showAt && this.time > this.showAt && p.y < town.home.top + 26) {
      // Not in a corner where nobody would see it: try again until the view is good.
      const eye = this.camera.position;
      if (stalker.show(eye, { x: Math.sin(pilot.eyeYaw), z: Math.cos(pilot.eyeYaw) }, this.time > this.showLast)) {
        this.showAt = 0;
        this.after(2.6, () => this.say(TALK.windows, { urgent: true }));
        this.after(12.5, () => this.once("dark2", () => this.say(TALK.dark2)));
      } else this.showAt = this.time + 0.6;
    }
    const lampLit = pilot.lampOn && !(this.dead > 0);
    const what = stalker.update(dt, this.time, { p, lamp: lampLit, thrust: pilot.thrust, safe: chainFar < 10 });
    if (what === "hunt") {
      sound.hunt();
      this.once("hunt", () => this.say(TALK.hunt, { urgent: true }));
      this.hunted = true;
    }
    if (what === "bite") {
      sound.bite();
      pilot.shake = 1.25;
      this.pipe.hurt = 1;
      this.dead = 2.4;
      this.airLeft = Math.max(6, this.airLeft - 55);
      const away = this.spare.copy(p).sub(this.bus.head).setY(0.4).normalize();
      pilot.v.addScaledVector(away, 9);
      this.after(2.2, () => this.once("bite", () => this.say(TALK.bite, { urgent: true })));
      this.hunted = false;
    }
    if (this.hunted && (stalker.state === "search" || stalker.state === "leave")) {
      this.hunted = false;
      this.once("lost", () => this.say(TALK.lost));
    }

    // Signs and gauges.
    hud.street(this.streetAt(p.x, p.z));
    hud.air(this.airLeft / this.airMax, this.airLeft);
    hud.depth(depth);
    hud.goals(this.targets.filter((one) => one.known).map(({ name, what: thing, state }) => ({ name, what: thing, state })));
    this.marks(chainFar);

    if (this.airLeft <= 0) {
      for (const target of this.targets) if (target.state === "basket") {
        target.state = "waiting";
        target.hold = 0;
        target.find.away = 0;
        target.find.put(target.find.home.x, target.find.home.y, target.find.home.z, target.find.turn);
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

  take(target) {
    target.state = "basket";
    target.find.state = "taken";
    target.hold = 0;
    this.sound.pick();
    if (target.kind === "photo") {
      this.say(TALK.photo, { urgent: true });
      this.say(TALK.more);
      if (!this.said.has("ping")) this.say(TALK.ping);
      this.after(6.5, () => {
        for (const one of this.targets) one.known = true;
        this.sound.tink();
      });
      this.showAt = this.time + 20;
      this.showLast = this.time + 48;
    } else {
      this.say(FOUND[target.kind] ?? TALK.basket, { urgent: true });
      if (this.stalker.state === "sleep") this.stalker.wake(this.pilot.p);
      if (this.targets.every((one) => one.state !== "waiting")) this.after(4, () => this.say(TALK.full));
    }
  }

  /** Where the tags on the glass go. */
  marks(chainFar) {
    const { camera, pilot } = this;
    const w = innerWidth;
    const h = innerHeight;
    const edge = Math.max(20, w * 0.04);
    const age = this.time - (this.pinged ?? -99);
    const loud = clamp(1 - (age - 7) / 3, 0, 1);
    const list = [];
    const seen = this.spare.copy(pilot.p).project(camera);
    const boat = { x: ((seen.x + 1) / 2) * w, y: ((1 - seen.y) / 2) * h, r: Math.min(w * 0.3, h * 0.19) };
    const goals = this.hud.goalBox.offsetHeight + 60;
    const room = { left: edge, right: w - edge - 84, top: 92, low: w < 700 ? h - goals + 12 : this.touch ? h - 200 : h - 168 };
    const put = (id, x, y, z, name, up, far) => {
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
      list.push({ id, x: px, y: py, away, side: !away ? "" : px < room.left + 2 ? "left" : right ? "right" : "", angle, text: `${Math.round(far)} m`, name, up, strength: up ? 1 : clamp((far - 5) / 6, 0, 1) * (0.78 + 0.22 * loud) });
    };
    const open = this.targets.filter((one) => one.state === "waiting" && one.known).map((one) => ({ one, far: one.find.home.distanceTo(pilot.p) }));
    open.sort((a, b) => a.far - b.far);
    open.forEach(({ one, far }, i) => put(this.targets.indexOf(one), one.find.home.x, one.find.home.y + 2.1, one.find.home.z, i === 0 || loud > 0.05 ? one.name : "", false, far));
    if (this.airLeft < 75 || this.targets.every((one) => one.state !== "waiting")) put(9, this.town.gate.x, Math.min(SEA - 1, pilot.p.y + 9), this.town.gate.z, "Up the chain", true, Math.hypot(chainFar, SEA - pilot.p.y));
    // Mara's words and the list stand below this line.
    this.hud.marksAt(list, this.touch ? h - 24 : room.low + 40, this.time);
    const { holding } = this;
    if (holding && holding.hold > 0) {
      const v = this.spare.copy(holding.find.home).setY(holding.find.home.y + 0.6).project(camera);
      this.hud.holdAt(((v.x + 1) / 2) * w, ((1 - v.y) / 2) * h, holding.hold);
    } else this.hud.holdAt(0, 0, 0);
  }

  lights() {
    const points = shared.uPoint.value;
    const colors = shared.uPointColor.value;
    const { sub, surface, bus } = this;
    const g = sub.group.position;
    const set = (i, x, y, z, reach, r, gr, b) => {
      points[i].set(x, y, z, reach);
      colors[i].set(r, gr, b);
    };
    if (this.film) return this.film.lights(set);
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
    for (const target of this.targets) if (target.state === "waiting" && target.known) {
      const far = target.find.home.distanceTo(g);
      if (far < 46 && (!near || far < near.far)) near = { target, far };
    }
    if (near) {
      const k = 0.55 + 0.35 * Math.sin(this.time * 2.1);
      const at = near.target.find.home;
      set(1, at.x, at.y + 1.1, at.z, 7, 1.5 * k, 1.0 * k, 0.5 * k);
    } else colors[1].set(0, 0, 0);
    for (let i = 0; i < 4; i++) {
      if (!bus.mesh.visible) {
        colors[2 + i].set(0, 0, 0);
        continue;
      }
      const bone = bus.spine[5 + i * 5];
      const k = 1.05 * bus.lights.value;
      set(2 + i, bone.x, bone.y + 0.4, bone.z, 15, k, k * 0.55, k * 0.2);
    }
  }

  draw(dt) {
    const { camera, pipe, renderer, view, signs } = this;
    const w = Math.max(2, Math.round(innerWidth * this.scale));
    const h = Math.max(2, Math.round(innerHeight * this.scale));
    if (this.canvas.width !== w || this.canvas.height !== h) renderer.setSize(w, h, false);
    pipe.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.85 ? 74 : camera.aspect < 1.25 ? 64 : 58;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    this.snow.material.uniforms.uScale.value = h;
    shared.uTime.value = this.time;
    shared.uSkyTime.value = this.time + (this.skyAhead ?? 0);
    shared.uCam.value.copy(camera.position);
    shared.uUnder.value = this.under ? 1 : 0;
    const { under } = this;
    this.lights();
    if (view) {
      view.group.visible = signs.group.visible = true;
      view.update(camera, !under);
      signs.update(camera);
    }
    const deep = SEA - camera.position.y;
    this.snow.visible = this.shoals.mesh.visible = under;
    this.whale.mesh.visible = under && !!(this.whaleHome || this.whaleChurch || this.whale.line);
    this.jellies.mesh.visible = under && deep < 74;
    this.chain.group.visible = under && !!view;
    if (under && view) this.shoals.update(dt, this.time, camera.position, (x, z) => view.groundAt(x, z), (x, z, y) => this.solid.blocked(x, z, y, 1));
    pipe.exposure = under ? 1.25 : 1.0;
    pipe.shafts = 0.42 + 1.5 * Math.exp(-Math.max(0, deep) / 20);
    pipe.fade = this.fade;
    const { film, surface } = this;
    if (film) {
      const { uniforms } = surface.tide.material;
      uniforms.uMirrorOn.value = film.mirror;
      film.spray.material.uniforms.uScale.value = h;
      if (film.mirror > 0.01) {
        surface.tide.visible = false;
        uniforms.uMirror.value = pipe.reflect(this.scene, camera, Math.max(0.12, film.level));
        uniforms.uMirrorMat.value.copy(pipe.mirrorMat);
        surface.tide.visible = true;
      }
    }
    pipe.render(this.scene, camera, under && view ? this.casters() : []);
  }

  /** Looks for the sharpest picture that still moves smoothly on this computer. */
  tune(ms) {
    const most = Math.min(devicePixelRatio || 1, this.touch ? 1.6 : 1.5, Math.sqrt((this.touch ? 1.3e6 : 3.2e6) / Math.max(1, innerWidth * innerHeight)));
    const least = most * 0.5;
    this.scale = this.scale ? Math.min(this.scale, most) : most;
    const { pace, tried } = this;
    // While nobody plays, browsers slow a page down on purpose.
    if (document.hidden || !document.hasFocus()) {
      pace.length = 0;
      return;
    }
    if (pace.push(ms) < 48) return;
    // The middle one of many, so a single hitch does not count.
    const typical = pace.sort((a, b) => a - b)[24];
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
      tried.from ??= { scale: this.scale, typical };
      if (this.scale > least * 1.01) this.scale = Math.max(least, this.scale * 0.8);
      else if (typical > tried.from.typical * 0.85) {
        // Fewer pixels do not help, so something else holds it up: back to the sharp picture.
        this.scale = tried.from.scale;
        tried.stuck = true;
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
    } else if (this.mode === "dive") this.play(dt);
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
    this.sound.update({ under: this.under, thrust: pilot.thrust, beast: this.mode === "dive" && this.bus.mesh.visible ? clamp(1 - (far - 4) / 58, 0, 1) * this.bus.lights.value : 0, playing: this.mode === "dive" || this.mode === "sink", layers: this.film ? 0 : Math.max(this.delivered ?? 0, 0), film: this.film?.sound });
    this.hud.update(this.time, (text) => this.sound.voice(text));
  }

  run() {
    let before = performance.now();
    this.renderer.setAnimationLoop((now) => {
      const ms = now - before;
      before = now;
      if (this.frozen) return;
      this.tune(ms);
      const dt = Math.min(0.05, ms / 1000);
      if (!this.paused) this.step(dt);
      this.draw(this.paused ? 0 : dt);
      if (!this.warmScene) this.warm();
    });
  }
}
