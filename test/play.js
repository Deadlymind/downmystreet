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

/** Swims over the roofs to a place and sinks down to it. */
export function swim(x, y, z, { near = 3, most = 120, dodge = true } = {}) {
  let high = 0;
  for (let k = 0; k <= 1; k += 0.02) {
    const { p } = g.pilot;
    high = Math.max(high, g.solid.topAt(p.x + (x - p.x) * k, p.z + (z - p.z) * k));
  }
  const roof = Math.min(86, Math.max(high + 5, y + 2));
  let over = Math.hypot(g.pilot.p.x - x, g.pilot.p.z - z) < 7;
  const start = g.time;
  go(most, 1 / 30, () => {
    const { p } = g.pilot;
    const flat = Math.hypot(p.x - x, p.z - z);
    if (flat < 3.4) over = true;
    if (flat > 12) over = false;
    const far = towards(x, over ? y : roof, z, !over && p.y < roof - 3 && flat < 30);
    if (dodge && g.stalker.state === "hunt" === g.pilot.lampOn) g.toggleLamp();
    return (over && far < near) || !["dive"].includes(g.mode);
  });
  g.input.release();
  return { took: +(g.time - start).toFixed(1), ...state() };
}

/** Holds still beside a find until it is in the basket. */
export function take(i) {
  const target = g.targets[i];
  const { x, y, z } = target.find.home;
  const { nx, nz } = { nx: Math.sin(target.find.turn ?? 0), nz: Math.cos(target.find.turn ?? 0) };
  let trip;
  // Comes back when it drifted past, like a person would.
  for (let i = 0; i < 4 && target.state === "waiting" && g.mode === "dive"; i++) {
    trip = swim(x + nx * 2, y + 1.9, z + nz * 2, { near: i ? 1.6 : 3 });
    go(6, 1 / 30, () => target.state !== "waiting" || g.mode !== "dive");
  }
  return { find: target.name, state: target.state, ...trip };
}

/** The whole game, from the dive to the feast. */
export async function whole({ each = 9 } = {}) {
  const out = [];
  if (g.mode === "title") g.dive();
  go(6);
  const up = () => {
    const { gate } = g.town;
    const trip = swim(gate.x + gate.nx * 2, 89.8, gate.z + gate.nz * 2, { near: 0.1, most: 90 });
    out.push({ up: trip.mode, took: trip.took, air: trip.air });
    go(22, 1 / 30, () => !document.getElementById("card").hidden);
  };
  for (let i = 0; i < g.targets.length; i++) {
    out.push(take(i));
    if (i === 0) go(18);
    if (i === 1) {
      up();
      if (g.mode === "surface") {
        g.dive();
        document.getElementById("card").hidden = true;
        go(6);
      }
    }
    if (out.length > each) break;
  }
  up();
  return out;
}

/** Loads any place, dives and stands in front of the house. */
export async function visit(lat, lon, title = "Test") {
  const { search } = await import("/src/map/search.js");
  const [place] = await search(`${lat}, ${lon}`);
  if (g.mode !== "title") g.leave();
  await g.load({ ...place, title });
  g.sign(g.name);
  document.getElementById("start").hidden = true;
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
