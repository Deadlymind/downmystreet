// Plays the game by itself, without waiting for real time. In the browser console:
//   const t = await import("/test/play.js"); await t.whole()
const g = window.__game;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const log = [];

g.frozen = true;
const say = g.hud.say.bind(g.hud);
g.hud.say = (text, more) => {
  log.push(`${g.time.toFixed(1)} Mara: ${text}`);
  say(text, more);
};

/** Runs the game for some seconds and draws the last picture. */
export function go(seconds, dt = 1 / 30, each) {
  const n = Math.max(1, Math.round(seconds / dt));
  for (let i = 0; i < n; i++) {
    g.step(dt);
    if (g.flash) g.develop();
    if (each?.()) break;
  }
  show();
  return state();
}
export function show() {
  if (!g.scale) g.scale = 1;
  g.draw(1 / 30);
}
export function state() {
  const { p } = g.pilot;
  return { mode: g.mode, time: +g.time.toFixed(1), at: [p.x, p.y, p.z].map((v) => +v.toFixed(1)), depth: +(90 - p.y).toFixed(1), air: Math.round(g.airLeft), bus: g.stalker ? `${g.stalker.state} ${Math.round(g.stalker.far)} m, wants ${g.stalker.interest.toFixed(2)}` : "", finds: g.targets.map((one) => `${one.kind}:${one.state}`).join(" ") };
}

function towards(x, y, z, level) {
  const { pilot, input } = g;
  const { p } = pilot;
  const dx = x - p.x;
  const dz = z - p.z;
  const flat = Math.hypot(dx, dz);
  const want = Math.atan2(dx, dz);
  const off = ((((want - pilot.yaw) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
  input.pointer.moved = performance.now() / 1000;
  input.pointer.x = clamp(-off * 0.9, -0.95, 0.95);
  input.pointer.y = level ? 0 : clamp(Math.atan2(y - p.y, Math.max(flat, 2)) * 0.8, -0.9, 0.9);
  const fast = Math.hypot(pilot.v.x, pilot.v.z);
  input.pointer.down = flat > 2 && flat > fast * 0.7 && Math.abs(off) < 1.5;
  input.held.clear();
  if (flat > 1 && Math.abs(off) >= 1.5) input.held.add(off > 0 ? "left" : "right");
  if (y - p.y > 0.8) input.held.add("up");
  if (y - p.y < -0.8) input.held.add("down");
  return Math.hypot(dx, y - p.y, dz);
}

/** A way between towers that are too high to swim over: corners of a grid at one height. */
function around(from, to, high) {
  const size = 6;
  const cell = (v) => Math.round(v / size);
  const [ax, az, bx, bz] = [cell(from.x), cell(from.z), cell(to.x), cell(to.z)];
  const [x0, x1, z0, z1] = [Math.min(ax, bx) - 25, Math.max(ax, bx) + 25, Math.min(az, bz) - 25, Math.max(az, bz) + 25];
  const key = (i, j) => (i - x0) * 4096 + (j - z0);
  const back = new Map([[key(ax, az), null]]);
  let edge = [[ax, az]];
  while (edge.length) {
    const next = [];
    for (const [i, j] of edge) {
      if (i === bx && j === bz) {
        const way = [];
        for (let at = [i, j]; at; at = back.get(key(...at))) way.unshift({ x: at[0] * size, z: at[1] * size });
        return way.filter((_, n) => n % 3 === 2);
      }
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const [u, v] = [i + di, j + dj];
        if (u < x0 || u > x1 || v < z0 || v > z1 || back.has(key(u, v))) continue;
        if (!(u === bx && v === bz) && g.solid.blocked(u * size, v * size, high, 3.2)) continue;
        back.set(key(u, v), [i, j]);
        next.push([u, v]);
      }
    }
    edge = next;
  }
  return [];
}

/** Swims over the roofs to a place and sinks down to it. */
export function swim(x, y, z, { near = 3, most = 120, dodge = true } = {}) {
  let high = 0;
  for (let k = 0; k <= 1; k += 0.02) {
    const { p } = g.pilot;
    high = Math.max(high, g.solid.topAt(p.x + (x - p.x) * k, p.z + (z - p.z) * k));
  }
  let roof = Math.max(high + 5, y + 2);
  let way = [];
  if (high > 78) for (roof of [62, 44, 76, 28]) if ((way = around(g.pilot.p, { x, z }, roof)).length) break;
  let over = Math.hypot(g.pilot.p.x - x, g.pilot.p.z - z) < 7;
  const start = g.time;
  let [best, since, tight] = [Infinity, g.time, 3.4];
  go(most, 1 / 30, () => {
    const { p } = g.pilot;
    const flat = Math.hypot(p.x - x, p.z - z);
    // Caught behind a broken wall: up again, and down right above the place.
    const left = Math.hypot(flat, p.y - y);
    if (left < best - 0.5) [best, since] = [left, g.time];
    else if (over && g.time - since > 5) [over, best, since, tight] = [false, Infinity, g.time, 1.7];
    if (flat < tight && (tight > 3 || p.y > roof - 4)) over = true;
    if (flat > 12) over = false;
    while (way.length && Math.hypot(p.x - way[0].x, p.z - way[0].z) < 7) way.shift();
    const to = over || !way.length ? { x, z } : way[0];
    const rise = way.length && Math.abs(p.y - roof) > 6;
    const far = towards(rise ? p.x : to.x, over ? y : roof, rise ? p.z : to.z, !over && p.y < roof - 3 && flat < 30);
    // The last metres need a steady hand.
    if (tight < 3 && flat < 6) [g.pilot.v.x, g.pilot.v.z] = [(x - p.x) * 0.8, (z - p.z) * 0.8];
    // Dark until it has given up, like anybody would after the first bite.
    const { stalker } = g;
    const danger = ["hunt", "search"].includes(stalker.state) || (stalker.state === "roam" && stalker.calm <= 0 && stalker.far < 45);
    if (dodge && danger === g.pilot.lampOn) g.toggleLamp();
    return (over && far < near) || !["dive"].includes(g.mode);
  });
  g.input.release();
  return { took: +(g.time - start).toFixed(1), ...state() };
}

/** Holds still beside a find until it is in the basket. */
export function take(i) {
  const target = g.targets[i];
  const { nx, nz } = { nx: Math.sin(target.find.turn ?? 0), nz: Math.cos(target.find.turn ?? 0) };
  let trip;
  // Comes back when it drifted past, like a person would.
  for (let i = 0; i < 4 && target.state === "waiting" && g.mode === "dive"; i++) {
    // A crab has it in its trolley: a sonar from close by, and it lets go.
    if (target.carried) {
      swim(target.find.home.x, target.find.home.y + 6, target.find.home.z, { near: 14 });
      g.ping();
      go(2.5);
    }
    const { x, y, z } = target.find.home;
    trip = swim(x + nx * 2, y + 1.9, z + nz * 2, { near: i ? 1.6 : 3 });
    go(6, 1 / 30, () => target.state !== "waiting" || g.mode !== "dive");
  }
  return { find: target.name, state: target.state, ...trip };
}

/** What happened to the boat, counted from the sounds of the game. */
const events = { hunt: 0, bite: 0, crunch: 0, slip: 0, horn: 0 };
for (const kind of Object.keys(events)) {
  const play = g.sound[kind].bind(g.sound);
  g.sound[kind] = (...a) => {
    events[kind]++;
    play(...a);
  };
}

/** Straight up where the sea is open, until the card with the next question is there. */
export function up() {
  const { p } = g.pilot;
  let at = null;
  for (let r = 0; r < 60 && !at; r += 5) for (let a = 0; a < 12 && !at; a++) {
    const [x, z] = [p.x + Math.sin(a * 0.5236) * r, p.z + Math.cos(a * 0.5236) * r];
    if (g.solid.topAt(x, z) < p.y - 1 || g.solid.topAt(x, z) < 12) at = { x, z };
  }
  const trip = swim(at?.x ?? p.x, 89.8, at?.z ?? p.z, { near: 0.1, most: 120 });
  go(26, 1 / 30, () => !document.getElementById("card").hidden);
  return trip;
}
/** One dive like a careful person would do it: the nearest thing first, and home in time. */
export function trip({ lure = false } = {}) {
  document.getElementById("card").hidden = true;
  const before = { ...events };
  const start = { round: g.round, tank: g.airMax, home: g.delivered };
  g.dive();
  go(6);
  const got = [];
  while (g.mode === "dive" || g.mode === "inside") {
    // Whoever waits at the front door is sent inside: a look around, and out again.
    if (g.mode === "inside") {
      go(8, 1 / 30, () => g.visit?.phase === "swim");
      const { size } = g.rooms.plan;
      indoors([[0.2, 1.4, 1.6], [(size.h + size.k) / 2, 1.4, 1.9, 0.5], [size.k + 0.9, 1.4, 2]]);
      g.visit?.leave();
      go(40, 1 / 30, () => g.mode !== "inside");
      got.push(`a look inside the house, back with ${Math.round(g.airLeft)} air`);
      continue;
    }
    const { p, speed } = g.pilot;
    const open = g.targets.map((one, i) => ({ one, i, far: one.find.home.distanceTo(p) })).filter(({ one }) => one.state === "waiting" && one.known);
    open.sort((a, b) => a.far - b.far);
    if (!open.length) {
      // The next one is marked some seconds after the photo.
      if (g.wanted.every((one) => one.state !== "waiting")) break;
      go(2);
      continue;
    }
    const { one, i, far } = open[0];
    const back = Math.hypot(one.find.home.x - g.town.gate.x, one.find.home.z - g.town.gate.z);
    const needs = far / (6 * speed) + 90 / 3.4 + 22;
    if (got.length && g.airLeft < needs) break;
    // The old divers' trick, if a car stands nearby and the Night Bus is around.
    if (lure && g.met && !g.lure && g.stalker.far < 120 && g.stalker.calm <= 0) {
      const car = g.carNear(90);
      if (car) {
        swim(car.x, Math.max(car.y + 5, 6), car.z, { near: g.reach - 2, most: 25 });
        if (g.mode === "dive") g.ping();
      }
    }
    const { took, state } = take(i);
    got.push(`${one.name} ${Math.round(back)} m out: ${state} after ${took} s`);
    if (got.length > 9) break;
  }
  const air = Math.round(g.airLeft);
  if (g.mode === "dive") up();
  else go(26, 1 / 30, () => !document.getElementById("card").hidden);
  const met = Object.fromEntries(Object.entries(events).map(([kind, n]) => [kind, n - before[kind]]).filter(([, n]) => n));
  return { trip: start.round + 1, tank: start.tank, turnedAt: air, left: Math.round(g.airLeft), brought: g.delivered - start.home, got, met, card: document.getElementById("card-title").textContent };
}
/** The whole game, trip by trip, from the first dive to the feast. */
export async function whole({ most = 9, lure = false } = {}) {
  const out = [];
  while (g.mode !== "end" && out.length < most) out.push(trip({ lure }));
  return out;
}

/** Loads any place, dives and stands in front of the house. */
export async function visit(lat, lon, title = "Test", dive = true) {
  const { search } = await import("/src/map/search.js");
  const [place] = await search(`${lat}, ${lon}`);
  if (g.mode !== "title") g.leave();
  await g.load({ ...place, title });
  g.sign(g.name);
  document.getElementById("start").hidden = true;
  if (!dive) return { name: g.name, houses: g.town.buildings.length, finds: g.town.finds.map((one) => `${one.round + 1} ${one.name}`) };
  g.dive();
  go(6);
  const { gate } = g.town;
  const roof = g.gateFloor;
  g.pilot.place(gate.x + gate.nx * 5, roof + 5, gate.z + gate.nz * 5, Math.atan2(-gate.nx, -gate.nz) + 0.5);
  g.input.pointer.x = -0.1;
  g.input.pointer.y = 0;
  g.input.pointer.moved = performance.now() / 1000;
  go(1);
  return { name: g.name, houses: g.town.buildings.length, finds: g.town.finds.map((one) => one.name), ...state() };
}
/** Puts the boat somewhere, looking along the street. */
export function stand(x, y, z, yaw, px = 0, py = 0) {
  g.pilot.place(x, y, z, yaw);
  g.pilot.v.set(0, 0, 0);
  g.input.pointer.x = px;
  g.input.pointer.y = py;
  g.input.pointer.moved = performance.now() / 1000;
  go(1.2);
}
/** The open direction along the street at a node. */
export function streetView(i = 0, high = 5) {
  const near = g.town.nodes.filter((one) => one.to.length).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
  const node = near[i];
  let best = null;
  for (let a = 0; a < 32; a++) {
    const k = (a / 32) * Math.PI * 2;
    const y = g.view.groundAt(node.x, node.z) + high;
    const d = g.solid.look({ x: node.x, y, z: node.z }, { x: Math.sin(k), y: 0, z: Math.cos(k) }, 120, 1);
    if (!best || d > best.d) best = { d, k, y };
  }
  stand(node.x, best.y, node.z, best.k, 0, 0.02);
  return { street: g.streetAt(node.x, node.z), free: Math.round(best.d) };
}

/** From the photo to the front door and through it. The rooms come some seconds after the town. */
export async function goIn(each, { most = 20 } = {}) {
  const t0 = performance.now();
  while (!g.rooms && performance.now() - t0 < most * 1000) await new Promise((next) => setTimeout(next, 50));
  if (!g.rooms) return { mode: g.mode, rooms: false };
  if (g.targets[0].state === "waiting") take(0);
  const { p } = g.pilot;
  const { pointer } = g.input;
  go(40, 1 / 30, () => {
    const door = g.rooms.toTown(0, 1.4, 0);
    const far = Math.hypot(door.x - p.x, door.z - p.z);
    const off = ((((Math.atan2(door.x - p.x, door.z - p.z) - g.pilot.yaw) % 6.28318) + 9.42478) % 6.28318) - 3.14159;
    pointer.moved = performance.now() / 1000;
    pointer.x = clamp(-off * 0.9, -0.9, 0.9);
    pointer.y = clamp((door.y + 0.9 - p.y) * 0.2, -0.8, 0.8);
    pointer.down = far > 3.6 || Math.abs(off) > 0.8;
    return g.mode === "inside";
  });
  g.input.release();
  go(8, 1 / 30, () => {
    each?.();
    return g.visit?.phase === "swim";
  });
  return { mode: g.mode, phase: g.visit?.phase };
}

/** Swims through the house with the pointer: [x, y, z, near, most] in its own measures, x towards the living room. */
export function indoors(places, each) {
  const { pointer } = g.input;
  const out = [];
  for (const [x, y, z, near = 0.45, most = 16] of places) {
    const start = g.time;
    let far = Infinity;
    go(most, 1 / 30, () => {
      const { visit, rooms, camera } = g;
      if (!visit || visit.phase !== "swim") return true;
      const side = rooms.plan.side;
      far = Math.hypot(visit.eye.x - x * side, visit.eye.y - y, visit.eye.z - z);
      if (far < near) return true;
      const v = rooms.toTown(x * side, y, z).project(camera);
      const away = v.z > 1;
      pointer.moved = performance.now() / 1000;
      pointer.x = away ? (v.x > 0 ? -0.96 : 0.96) : clamp(v.x, -0.96, 0.96);
      pointer.y = away ? 0 : clamp(v.y, -0.92, 0.92);
      pointer.down = true;
      each?.();
      return false;
    });
    out.push({ to: [x, y, z].map((n) => +n.toFixed(1)).join(" "), took: +(g.time - start).toFixed(1), left: +far.toFixed(2) });
  }
  g.input.release();
  return out;
}

/** A way through all rooms, up to the tin box on the wardrobe. */
export function rounds() {
  const { size } = g.rooms.plan;
  const { h, k, R, L, U, table, deep, level } = size;
  const wall = (h + k) / 2;
  const mid = (k + R) / 2;
  return {
    living: [[0.2, 1.4, 1.6], [wall, 1.3, 1.9, 0.5], [k + 0.8, 1.35, 1.9], [table.x, 1.45, table.z - 1.3], [R - 0.7, 1.5, table.z - 0.6], [R - 0.6, 1.4, 5.7], [table.x, 1.5, 5.8], [k + 0.75, 1.1, 4.95], [k + 0.62, 1.02, 3.6], [k + 0.8, 1.35, 1.9], [wall, 1.35, 1.9, 0.5], [0.1, 1.4, 1.7]],
    kitchen: [[-wall, 1.4, 1.2, 0.5], [-k - 1.2, 1.4, 1.5], [-L + 1.1, 1.4, 3], [-k - 1.2, 1.4, 2], [-wall, 1.4, 1.2, 0.5], [0.3, 1.4, 1.2]],
    stairs: [[h * 0.3, 1.45, 3.4], [h * 0.45, 1.5, 5.6], [h * 0.5, 1.45, 3.6], [0.1, 1.5, 1.7], [-h * 0.5, 1.9, 2.6], [-h * 0.5, U + 0.6, 4.6], [0, U + 1.3, 6.2]],
    bath: [[h * 0.5, U + 1.3, 4], [h * 0.3, U + 1.3, 1.7], [-wall, U + 1.2, 1.12, 0.5], [-k - 1, U + 1.3, 1.2], [-L + 1.5, U + 1.2, 1.9], [-k - 1, U + 1.3, 1.2], [-wall, U + 1.2, 1.12, 0.5], [0, U + 1.2, 1.25]],
    child: [[wall, U + 1.05, 1.25, 0.5], [k + 0.9, U + 1.1, 1.5], [mid, U + 1.2, 1.1], [mid, U + 1.3, 3], [k + 0.8, U + 1.2, 2]],
    tin: [[mid, level + 0.25, 2.3], [k + 1.05, level + 0.22, deep.child - 1.15, 0.4]],
  };
}
