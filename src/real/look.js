// The realistic look: the whole game made of photos, from the first picture on.
// The simpler look stays for computers that cannot manage this one. Key L, or ?look=old in the address, goes there too.
import * as THREE from "../../vendor/three.module.min.js";
import { here } from "../render/roomlight.js";
import { shared } from "../render/water.js";
import { coat } from "../wild/skin.js";
import { makeSpray } from "../world/evening.js";
import { makeLoose } from "../world/props.js";
import { Edges, edgeMaterials } from "./edges.js";
import { NearSand, realSand, realStreets } from "./ground.js";
import { realHouses } from "./houses.js";
import { lights } from "./light.js";
import { drawMaps } from "./maps.js";
import { loadPhotos, sharpen } from "./photo.js";
import { hangPlates } from "./plates.js";
import { Reef, floorAt, reefMaterials } from "./reef.js";
import { realRoom } from "./rooms.js";
import { Waves } from "./sea.js";
import { shapeOf } from "./shapes.js";
import { Sight } from "./sight.js";
import { Sky, realBackdrop } from "./sky.js";
import { SUNNY, Sunlight, nothing as unseen } from "./sun.js";
import { paintTwigs } from "./twigs.js";
import { readHouses } from "./walls.js";
import { wetGround, wetStreets } from "./wet.js";
import { Windows, windowMaterials } from "./windows.js";

/** On the evening the sea came everything near is built, also what stands behind you: it throws shadows and lies in the mirrors. */
const EVERYTHING = { version: 1, sees: () => true };
/** The parts of the game, in the order in which somebody sees them. */
const PARTS = ["title", "evening", "dive", "animals"];
/** Shapes for materials that wait for their first town. A shader is built for shapes with a normal or for shapes without one. */
const bare = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array(9), 3));
const full = bare.clone().setAttribute("normal", bare.attributes.position);
/** What this computer could manage last time: 0 is the simpler look, 1 the lighter version of this one, 2 all of it. */
const KEY = "down-my-street-look";
/** So long it counts. A computer may only have been busy that day. */
const WEEK = 7 * 864e5;
function known() {
  try {
    const { level, at, sure } = JSON.parse(localStorage.getItem(KEY)) ?? {};
    if ([0, 1, 2].includes(level) && (sure || Date.now() - at < WEEK)) return { level, sure: !!sure };
  } catch {
    // Nothing kept, or nothing allowed to be kept.
  }
  return {};
}
function remember(one) {
  try {
    if (one) localStorage.setItem(KEY, JSON.stringify({ ...one, at: Date.now() }));
    else localStorage.removeItem(KEY);
  } catch {
    // Then it is measured again next time.
  }
}
/** A town with nothing in it. */
const nothing = new Proxy({}, { get: () => new Float32Array(0) });
const wait = (ms = 0) => new Promise((go) => setTimeout(go, ms));

/** The large leaves of the kelp have a shader of their own. */
const leafy = ({ attributes }) => (attributes.aLeaf ? { LEAVES: 1 } : {});
/** The same material in the realistic light. Some have a better one of their own. */
const twins = new WeakMap();
const made = new WeakMap();
function twin(material, geometry) {
  const { real, room, sort } = material.userData;
  if (room === "keep") return null;
  if (!twins.has(material)) twins.set(material, new Map());
  const known = twins.get(material);
  if (real && !made.has(geometry)) made.set(geometry, (sort ?? leafy)(geometry));
  const key = real ? JSON.stringify(made.get(geometry)) : "";
  if (known.has(key)) return known.get(key);
  let other = null;
  if (room) other = realRoom(material);
  else if (real) other = real(made.get(geometry));
  else if (material.isShaderMaterial && !material.defines?.REAL && !material.defines?.FILM && material.fragmentShader.includes("shine(")) {
    // The numbers stay shared, so they must not be copied.
    const { uniforms } = material;
    material.uniforms = {};
    other = material.clone();
    other.uniforms = material.uniforms = uniforms;
    other.defines = { ...material.defines, REAL: 1 };
    other.userData = {};
  }
  if (other) {
    other.userData.plain = material;
    other.userData.sun = material.userData.sun?.();
  }
  known.set(key, other);
  return other;
}

export class Look {
  constructor(game) {
    this.game = game;
    this.on = false;
    this.own = this.view = this.parts = null;
    /** Is there enough for the first picture? */
    this.there = false;
    /** The parts whose shaders are built. */
    this.built = new Set();
    /** Runs while the other look is being built. */
    this.turning = null;
    this.casters = [];
    this.count = 0;
    this.from = new THREE.Vector3(1e9, 0, 0);
    this.spot = new THREE.Vector3();
    const asked = ["old", "light", "full"].indexOf(new URLSearchParams(location.search).get("look"));
    const { level = game.touch ? 1 : 2, sure = false } = asked < 0 ? known() : { level: asked, sure: true };
    /** Somebody has chosen, so nothing changes by itself. */
    this.sure = sure;
    this.wanted = level > 0;
    this.light = level === 1;
    for (const root of [game.surface.above, game.sub.group]) root.traverse((mesh) => mesh.isMesh && mesh.layers.enable(SUNNY));
    if (this.wanted) this.start();
  }

  /** Builds one shader of every kind, for all towns: first what the title needs, and the rest while somebody types an address. */
  start() {
    if (this.parts) return;
    const { renderer, pipe } = this.game;
    this.sky = new Sky(renderer);
    this.waves = new Waves(renderer);
    this.sun = new Sunlight(renderer);
    this.backdrop = realBackdrop(pipe.unproject);
    const near = new NearSand();
    near.group.traverse((mesh) => mesh.isMesh && (mesh.renderOrder = 6));
    this.kit = {
      near,
      ...{ houses: realHouses(), streets: realStreets(), sand: realSand() },
      ...{ windows: windowMaterials(), edges: edgeMaterials(), reef: reefMaterials() },
      then: { houses: realHouses(true), streets: wetStreets(), sand: wetGround() },
    };
    this.go();
    if (this.light) this.ease(true);
    else this.dress();
    // Small photos come first, so the title does not have to wait for the sharp ones.
    this.small = this.fetch(256);
    Promise.all([this.parts.title, Promise.race([this.small, wait(3000)])]).then(() => {
      this.there = true;
      if (this.wanted) this.sharp();
    });
  }
  /** Gets the sharp photos, once. They are large, so only a computer that shows them loads them. */
  sharp() {
    return (this.photos ??= this.small.then(() => this.fetch(this.game.touch ? 512 : 1024)));
  }
  /** Builds one part after the other, and leaves out what is there already. */
  go() {
    this.parts = {};
    let before = this.tryOne();
    for (const name of PARTS) before = this.parts[name] = before.then(async () => {
      if (!this.wanted || this.built.has(name)) return;
      await this.prepare(this[name]());
      this.built.add(name);
      if (name === "title") this.measure();
      await wait(30);
    }).catch((error) => console.warn(error));
  }
  /** Where shaders are built one after the other, everybody has to wait for them. If already a small one takes long, the simpler look is ready much earlier. */
  async tryOne() {
    const { builder, pipe } = this.game;
    if (this.sure || builder.many) return;
    await builder.done();
    const from = performance.now();
    await builder.build(new THREE.Scene().add(new THREE.Mesh(pipe.quad.geometry, this.backdrop)));
    if (performance.now() - from > 120) this.easier(0);
  }
  /** Is everything built? Before that, pictures may take longer than usual. */
  get settled() {
    return this.built.size === PARTS.length;
  }
  get deep() {
    return this.built.has("dive");
  }
  get level() {
    return !this.wanted ? 0 : this.light ? 1 : 2;
  }
  /** Draws the title a few times before anybody sees it. A computer that is much too slow gets the simpler look, and need not build the rest of this one. */
  measure() {
    if (this.sure || !this.wanted) return;
    const { game, light } = this;
    const gl = game.renderer.getContext();
    game.scale ||= game.most;
    let best = Infinity;
    // Graphics cards take a moment to wake up. To read a point of the picture one has to wait until it is finished.
    for (let i = 0; i < 4 && best > 12; i++) {
      const from = performance.now();
      game.draw(0);
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      best = Math.min(best, performance.now() - from);
    }
    this.took = best;
    if (best > (light ? 60 : 100)) this.easier(0);
    else if (best > 30 && !light) this.easier(1);
  }
  /** Goes down to a level, or one step, because this computer is too slow. Says whether there was one. */
  easier(level = this.level - 1) {
    if (this.sure || this.turning || level < 0) return false;
    // The title is measured at every visit anyway, and by then a busy computer may have time again.
    if (this.settled || !level) remember({ level });
    if (level) this.ease(true);
    else this.flip(false);
    return true;
  }
  /** Somebody chooses a level, or leaves it to the game again. */
  async choose(level) {
    this.sure = level !== undefined;
    remember(this.sure && { level, sure: true });
    const next = level ?? (this.game.touch ? 1 : 2);
    if (this.parts) this.ease(next < 2);
    else this.light = next < 2;
    if (next > 0 !== this.wanted) await this.flip(next > 0);
    this.game.retune();
  }
  /** Gets the photos in one size. Without them everything still has its colour. */
  async fetch(wide) {
    for (const rest of [0, 1500, 6000]) {
      if (rest) await wait(rest);
      try {
        return await loadPhotos(this.game.renderer, wide);
      } catch (error) {
        console.warn(error);
      }
    }
  }
  /** Everything, or a lighter version for weaker computers: the same materials, but less of it around the player. */
  ease(light) {
    this.light = light;
    lights.uReach.value = light ? 0.6 : 1;
    lights.uLooks.value.set(...(light ? [3, 5] : [6, 12]));
    this.game.pipe.lighten(light);
    this.kit.near.light(light);
    sharpen(this.game.renderer, light ? 2 : 8);
    this.dress();
  }
  /** Waits until one of the parts can be shown. */
  async ready(part) {
    await this.turning;
    if (this.wanted) await this.parts?.[part];
  }
  title() {
    const { pipe, surface, sub } = this.game;
    const flat = [this.backdrop, this.sky.quad.material, this.waves.mesh.material, ...Object.values(pipe.fine), pipe.down, pipe.up, unseen];
    return [...this.of(surface.group, sub.group), ...flat.map((material) => [pipe.quad.geometry, material])];
  }
  evening() {
    const { kit, game } = this;
    const { then, windows, edges } = kit;
    paintTwigs(game.renderer);
    game.surface.ready();
    // One of everything that stands about in towns. As long as they are kept, their shaders are kept too.
    this.models = makeLoose(nothing);
    this.spray = makeSpray(1);
    const walls = [then.houses.picture, then.houses.shadow, then.streets].map((material) => [bare, material]);
    const more = [then.sand, windows.then.picture, windows.then.shadow, edges.then, edges.shadow].map((material) => [full, material]);
    return [...walls, ...more, ...this.of(game.surface.tide, this.spray, ...this.models.filter((one) => one.when !== "later").map((one) => one.mesh))];
  }
  dive() {
    const { kit, game } = this;
    const { houses, streets, sand, near, windows, edges, reef } = kit;
    const walls = [houses.picture, houses.shadow, streets].map((material) => [bare, material]);
    const more = [sand, windows.picture, windows.shadow, edges.picture, reef.picture, reef.shadow].map((material) => [full, material]);
    const { chain, whale, bus, jellies, shoals, snow, sparks } = game;
    return [...walls, ...more, ...this.of(near.group, chain.group, whale.mesh, bus.mesh, jellies.mesh, shoals.mesh, snow, sparks.mesh, ...this.models.filter((one) => one.when === "later").map((one) => one.mesh)), [full, game.pipe.blur]];
  }
  animals() {
    const { picture, shadow } = coat();
    this.skin = picture.userData.real([0, 0, 0, 0]);
    return [[full, this.skin], [full, shadow]];
  }
  /** What the graphics card needs for some things in this look: how they look, and how they throw a shadow. */
  of(...roots) {
    const list = [];
    for (const root of roots) root.traverse((mesh) => {
      const { shadow, sunShadow } = mesh.userData;
      const { geometry, material, sun = sunShadow } = this.better(mesh) ?? mesh;
      for (const one of [material, shadow, sun]) if (one) list.push([geometry, one]);
    });
    return list;
  }
  /** Has the graphics card build shaders in the background, a few at a time, so that the picture on the screen goes on. */
  async prepare(list) {
    const { renderer, camera, builder } = this.game;
    const some = new Map();
    for (const [{ attributes }, material] of list) some.set(`${material.id} ${!!attributes.normal}`, Object.assign(new THREE.Mesh(attributes.normal ? full : bare, material), { frustumCulled: false }));
    const all = [...some.values()];
    const jobs = [];
    for (let i = 0; i < all.length; i += 4) {
      jobs.push(builder.build(new THREE.Scene().add(...all.slice(i, i + 4))));
      await wait();
    }
    await Promise.all(jobs);
    // The first time a shader draws something always takes longer. So each of them draws a triangle without any size.
    this.tiny ??= new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    let since = performance.now();
    for (const mesh of all) {
      const clear = renderer.autoClear;
      renderer.autoClear = true;
      renderer.setRenderTarget(this.tiny);
      renderer.render(new THREE.Scene().add(mesh), camera);
      renderer.setRenderTarget(null);
      renderer.autoClear = clear;
      if (performance.now() - since < 8) continue;
      await wait();
      since = performance.now();
    }
  }

  /** Goes to the other look. What it needs is built first, while the picture stands as it is. */
  async flip(on = !this.wanted) {
    this.wanted = on;
    const turning = (this.turning = (async () => {
      if (on) {
        if (!this.parts) this.start();
        else if (this.built.size < PARTS.length) this.go();
        await Promise.all([this.sharp(), ...Object.values(this.parts)]);
        if (this.view && !this.own) this.build();
      } else await this.game.simpler();
    })().catch((error) => console.warn(error)));
    await turning;
    if (this.turning !== turning) return this.turning;
    this.turning = null;
    this.dress();
  }

  /** Takes over a new town. */
  settle(view, world, town) {
    this.clear();
    Object.assign(this, { view, world, town });
    view.look = this;
    if (!this.wanted) return;
    this.build();
    this.dress();
  }
  /** Builds what only this look has. */
  build() {
    const { game, view, world, town, kit } = this;
    const maps = drawMaps(game.renderer, view, world);
    const walls = [];
    const roofs = [];
    for (const mesh of view.chunks) {
      const read = readHouses(Object.fromEntries([["position", "position"], ["normal", "aNormal"], ["uv", "uv"], ["info", "aInfo"], ["more", "aMore"]].map(([name, at]) => [name, mesh.geometry.attributes[at].array])));
      mesh.geometry.setAttribute("aLay", read.lay);
      walls.push(...read.walls);
      roofs.push(...read.roofs);
    }
    const signs = hangPlates(game.signs.mesh, walls, town);
    const windows = new Windows(walls, kit.windows);
    const floor = floorAt(view);
    const edges = new Edges(walls, roofs, floor, kit.edges);
    const reef = new Reef({ walls, loose: world.loose, floor }, kit.reef);
    // The low sun of that evening sees the houses, and whatever stands about in the town.
    for (const mesh of [...view.chunks, ...windows.group.children, ...edges.group.children, ...view.loose.filter((one) => one.when !== "later" && one.mesh.userData.green !== "tuft").map((one) => one.mesh)]) mesh.layers.enable(SUNNY);
    this.own = { maps, windows, edges, reef, signs, sight: new Sight(game.pipe.lampCamera) };
    for (const { group } of [kit.near, windows, edges, reef]) {
      group.visible = false;
      view.group.add(group);
    }
  }
  /** Puts the right materials on everything. */
  dress() {
    const { game } = this;
    // A town that was entered in the simpler look needs its windows and edges first.
    const on = (this.on = game.pipe.real = this.wanted && !!this.parts && (!this.view || !!this.own));
    if (this.view) this.dressTown(on);
    here.uOlive.value = on ? 1 : 0;
    // The boat hides a lot, so it comes first.
    game.sub.group.traverse((mesh) => mesh.isMesh && (mesh.renderOrder = on ? -10 : 0));
    const { backdrop } = game;
    backdrop.userData.old ??= backdrop.material;
    backdrop.material = on ? this.backdrop : backdrop.userData.old;
    this.dressAll();
  }
  dressTown(on) {
    const { view, own, kit } = this;
    // On the evening the sea came the town is three hundred years younger.
    const { film } = view;
    const one = on ? (film ? kit.then : kit) : film ? view.then : { houses: view.houses, streets: view.now, sand: view.sand };
    for (const mesh of view.chunks) {
      mesh.material = one.houses.picture ?? one.houses;
      mesh.userData.shadow = one.houses.shadow ?? view.houses.shadow;
    }
    view.streets.material = one.streets;
    for (const mesh of view.floor) mesh.material = one.sand;
    if (own) {
      if (on && own.film !== film) for (const part of [own.windows, own.edges]) part.young(film);
      if (on) own.film = film;
      own.windows.group.visible = own.edges.group.visible = on;
      kit.near.group.visible = own.reef.group.visible = on && !film;
      if (!on) lights.uNearby.value.z = 0;
    }
    // Everything is looked for again, and on the light level there are fewer plants.
    if (own) for (const part of [own.windows, own.edges, own.reef]) part.at.setX(1e9);
    this.plants = view.loose.filter((one) => one.plant);
    for (const one of view.loose) if (one.plant || one.mesh.userData.green === "tuft") one.part = on && this.light ? 0.45 : 1;
    for (const one of this.plants) one.sight = on ? own.sight : null;
    if (!on) this.game.wild.cull();
    view.last.x = 1e9;
    // The ground lies under everything, so it comes last.
    view.streets.renderOrder = on ? 5 : 0;
    for (const mesh of view.floor) mesh.renderOrder = on ? 7 : 0;
    this.from.setX(1e9);
    // What the real look adds throws shadows too.
    this.casters = on ? [...own.windows.casters, ...own.edges.casters, ...own.reef.casters] : [];
    if (this.light) this.casters = this.casters.filter((mesh) => void mesh.layers.disable(1));
    else for (const mesh of this.casters) mesh.layers.enable(1);
  }
  /** Everything else that floats, stands or swims, also what came later. */
  dressAll() {
    this.count = 0;
    if (!this.on) return this.undress();
    const { game, view } = this;
    this.wear([game.surface.group, game.film?.boats?.mesh, view?.group, game.signs?.group, game.sub.group, game.chain.group, game.whale.mesh, game.bus.mesh, game.wild.group, game.jellies.mesh, game.shoals.mesh, game.rooms?.group, ...game.things.map((one) => one.find.mesh)]);
  }
  /** Gives some things their material of this look. */
  wear(roots) {
    for (const root of roots) root?.traverse((mesh) => {
      const next = this.better(mesh);
      if (!next) return;
      mesh.material = next.material;
      mesh.userData.sunShadow = next.sun;
      this.reshape(mesh, next.geometry);
    });
  }
  /** What a thing is made of in this look, if it does not wear it already. */
  better(mesh) {
    const { material: plain } = mesh;
    if (!plain?.isShaderMaterial || plain.userData.plain || plain.defines?.REAL) return null;
    const geometry = (this.own && mesh === this.game.signs?.mesh ? this.own.signs : shapeOf(mesh)) ?? mesh.geometry;
    const material = twin(plain, geometry);
    return material && { geometry, material, sun: material.userData.sun };
  }
  /** Whoever moves in later gets the material of the look that is on. */
  fit(...roots) {
    if (this.on) this.wear(roots);
  }
  /** Plants and cars also change their shape, and house numbers their place. */
  reshape(mesh, geometry) {
    if (mesh.geometry === geometry) return;
    mesh.userData.simple ??= mesh.geometry;
    geometry.instanceCount = mesh.geometry.instanceCount;
    mesh.geometry = geometry;
  }
  /** Everything gets its old material and its old shape back. */
  undress() {
    this.game.scene.traverse((mesh) => {
      if (!mesh.material?.userData?.plain) return;
      mesh.material = mesh.material.userData.plain;
      if (mesh.userData.simple) this.reshape(mesh, mesh.userData.simple);
    });
  }
  /** Follows the player. */
  update(camera) {
    if (!this.on) return;
    const above = shared.uUnder.value < 0.5;
    if (above) this.sky.update();
    if (above || camera.position.y > shared.uSea.value - 45) this.waves.update(this.game.time);
    if (++this.count > 40) this.dressAll();
    const { own, view, kit } = this;
    if (!view) return;
    if (view.film) {
      // Later the sea covers everything that is near, and the years take down what still stands out of it.
      const { film } = this.game;
      const town = !film || film.t < film.open + 0.5;
      own.windows.group.visible = own.edges.group.visible = town;
      if (town) for (const part of [own.windows, own.edges]) part.update(camera.position, EVERYTHING);
      else lights.uNearby.value.z = 0;
      return;
    }
    const { sight } = own;
    sight.follow(camera);
    if (this.seen !== sight.version) {
      this.seen = sight.version;
      for (const one of this.plants) one.update(camera.position.x, camera.position.z);
    }
    this.game.wild.cull(sight, camera.position);
    kit.near.update(camera.position);
    // One of them at a time, so that no picture has to wait for all three. Only after a jump everything has to be there at once.
    const jumped = this.from.distanceTo(camera.position) > 5;
    this.from.copy(camera.position);
    for (const part of [own.windows, own.edges, own.reef]) if (part.update(camera.position, own.sight) && !jumped) break;
    own.reef.ride(this.game.wild.list, camera.position);
    this.bounce();
  }
  /** For a picture in a mirror the walls paint their own windows, and small things may be missing. */
  simple(on) {
    if (!this.on) return false;
    const { own, view } = this;
    if (on) this.hidden = [own.windows.group, own.edges.group, ...view.loose.filter((one) => one.mesh.userData.green === "tuft").map((one) => one.mesh)].filter((one) => one.visible);
    for (const one of this.hidden) one.visible = !on;
    if (on) this.reach = lights.uNearby.value.z;
    lights.uNearby.value.z = on ? 0 : this.reach;
    return true;
  }
  /** Above the water the low sun throws long shadows. */
  shade(camera) {
    if (!this.on || shared.uUnder.value > 0.5) return this.sun?.off();
    const { film, scene } = this.game;
    this.sun.cast(scene, camera, !!film && film.t < film.open);
  }
  /** The wall in the light of the lamp lights up the street around it. */
  bounce() {
    const { game } = this;
    const [spot, color] = [lights.uBounce.value, lights.uBounceColor.value];
    const [from, d, lamp] = [shared.uLampPos.value, shared.uLampDir.value, shared.uLampColor.value];
    if (lamp.r < 0.001) return void color.set(0, 0, 0);
    if (game.visit) return this.indoors();
    const p = (t) => [from.x + d.x * t, from.z + d.z * t, from.y + d.y * t];
    let far = game.solid.look(from, d, 34, 0);
    // The steps are long, so the last one is halved a few times.
    if (far < 34) for (let near = Math.max(0, far - 1.4), i = 0; i < 6; i++) {
      const mid = (near + far) / 2;
      if (game.solid.blocked(...p(mid), 0)) far = mid;
      else near = mid;
    }
    this.far = this.far === undefined || Math.abs(this.far - far) > 9 ? far : this.far + (far - this.far) * 0.2;
    const at = Math.max(0.3, this.far - 0.5);
    spot.set(from.x + d.x * at, from.y + d.y * at, from.z + d.z * at, Math.min(14, 0.13 * this.far ** 2 + 0.2));
    const fall = 0.55 / (1 + this.far ** 2 * shared.uLampFall.value);
    const { x, y, z } = shared.uLampClear.value;
    color.set(lamp.r * 0.3 * Math.exp(-this.far * x), lamp.g * 0.27 * Math.exp(-this.far * y), lamp.b * 0.22 * Math.exp(-this.far * z)).multiplyScalar(far < 34 ? fall : 0);
  }
  /** In a room that light comes back from every side. */
  indoors() {
    const { visit, rooms } = this.game;
    const { spot, ray, far, lampK } = visit;
    const { r, g, b } = shared.uLampColor.value;
    rooms.toTown(spot.x - ray.x * 0.25, spot.y - ray.y * 0.25, spot.z - ray.z * 0.25, this.spot);
    lights.uBounce.value.set(this.spot.x, this.spot.y, this.spot.z, 0.22 * far * far + 0.1);
    lights.uBounceColor.value.set(r * 0.3, g * 0.26, b * 0.2).multiplyScalar((lampK * 1.5) / (1 + far * far * shared.uLampFall.value));
  }
  clear() {
    const { own } = this;
    if (own) for (const one of [own.maps, own.windows, own.edges, own.reef, own.signs]) one.dispose();
    this.own = this.view = null;
    this.casters = [];
    lights.uNearby.value.set(0, 0, 0, 0);
  }
}
