// What the Night Bus wants: light. It keeps to the streets until it is sure where you are,
// and nothing pulls it away from there like an old car that wakes up.
import * as THREE from "../../vendor/three.module.min.js";

export class Stalker {
  constructor(bus, town, solid, groundAt) {
    this.bus = bus;
    this.nodes = town.nodes;
    this.solid = solid;
    this.groundAt = groundAt;
    this.state = "sleep";
    this.interest = 0;
    this.path = [];
    this.target = new THREE.Vector3();
    this.last = new THREE.Vector3();
    this.timer = 0;
    this.calm = 0;
    this.think = 0;
    this.far = 999;
    // The place it keeps coming back to, and how sharp its eyes are tonight, from 0 to 1.
    this.guard = null;
    this.keen = 0;
    this.spot = null;
    this.bait = new THREE.Vector3();
    this.bus.lights.value = 0;
    this.bus.mesh.visible = false;
  }

  height(x, z) {
    return this.groundAt(x, z) + 5.4;
  }

  nodeNear(x, z) {
    let best = -1;
    let far = Infinity;
    for (let i = 0; i < this.nodes.length; i++) {
      const node = this.nodes[i];
      if (!node.to.length) continue;
      const d = (node.x - x) ** 2 + (node.z - z) ** 2;
      if (d < far) {
        far = d;
        best = i;
      }
    }
    return best;
  }

  /** The shortest way along the streets. */
  route(from, to) {
    if (from < 0 || to < 0) return [];
    const { nodes } = this;
    const cost = new Map([[from, 0]]);
    const back = new Map();
    const heap = [[0, from]];
    const push = (item) => {
      heap.push(item);
      let i = heap.length - 1;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (heap[up][0] <= heap[i][0]) break;
        [heap[up], heap[i]] = [heap[i], heap[up]];
        i = up;
      }
    };
    const pop = () => {
      const top = heap[0];
      const end = heap.pop();
      if (heap.length) {
        heap[0] = end;
        let i = 0;
        for (;;) {
          const l = i * 2 + 1;
          let m = i;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (l + 1 < heap.length && heap[l + 1][0] < heap[m][0]) m = l + 1;
          if (m === i) break;
          [heap[m], heap[i]] = [heap[i], heap[m]];
          i = m;
        }
      }
      return top;
    };
    const goal = nodes[to];
    let near = from;
    let nearFar = Infinity;
    const done = new Set();
    while (heap.length) {
      const [, id] = pop();
      if (done.has(id)) continue;
      done.add(id);
      const h = Math.hypot(nodes[id].x - goal.x, nodes[id].z - goal.z);
      if (h < nearFar) {
        nearFar = h;
        near = id;
      }
      if (id === to) break;
      const so = cost.get(id);
      for (const [next, long] of nodes[id].to) {
        const c = so + long;
        if (c < (cost.get(next) ?? Infinity)) {
          cost.set(next, c);
          back.set(next, id);
          push([c + Math.hypot(nodes[next].x - goal.x, nodes[next].z - goal.z), next]);
        }
      }
    }
    const list = [];
    for (let id = near; id !== undefined; id = back.get(id)) list.unshift(id);
    return list;
  }

  go(to) {
    this.path = this.route(this.nodeNear(this.bus.head.x, this.bus.head.z), to).slice(1);
  }

  /** To a place as fast as it can: by street, or over the roofs where the streets lead the long way round. */
  seek(x, z) {
    const { head } = this.bus;
    this.spot = null;
    this.go(this.nodeNear(x, z));
    let [long, at] = [0, head];
    for (const id of this.path) {
      const node = this.nodes[id];
      long += Math.hypot(node.x - at.x, node.z - at.z);
      at = node;
    }
    long += Math.hypot(x - at.x, z - at.z) * 2;
    const direct = Math.hypot(x - head.x, z - head.z);
    if (this.path.length && long < direct * 1.5 + 25) return;
    // Not over a tower: that would lead out of the sea.
    let high = 0;
    for (let t = 0; t < direct; t += 6) high = Math.max(high, this.solid.topAt(head.x + ((x - head.x) * t) / direct, head.z + ((z - head.z) * t) / direct));
    if (this.path.length && high > 58) return;
    this.path = [];
    this.spot = { x, z };
  }

  /** A street corner between two distances from a place, or -1. */
  cornerAt(p, from, to, also = () => true) {
    const list = [];
    this.nodes.forEach((node, i) => {
      if (!node.to.length) return;
      const d = Math.hypot(node.x - p.x, node.z - p.z);
      if (d > from && d < to && also(node)) list.push(i);
    });
    return list.length ? list[Math.floor(Math.random() * list.length)] : -1;
  }

  wander(p, from, to) {
    this.path = [];
    this.spot = null;
    const i = this.cornerAt(p, from, to);
    if (i >= 0) this.seek(this.nodes[i].x, this.nodes[i].z);
    if (this.path.length || this.spot) return;
    // No street leads there: over the roofs then.
    const a = Math.random() * Math.PI * 2;
    const far = from + Math.random() * (Math.min(to, from + 60) - from);
    this.spot = { x: p.x + Math.sin(a) * far, z: p.z + Math.cos(a) * far };
  }

  /** Its rounds: mostly past the things somebody will come for. */
  patrol(p) {
    if (this.guard && Math.random() < 0.35 + this.keen * 0.5) this.wander(this.guard, 0, 55);
    else this.wander(p, this.interest > 0.2 ? 24 : 55, 150);
  }

  /** The first time: windows light up across the view, where the player is sure to see them. */
  show(eye, look, sure = false) {
    let best = null;
    const spot = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (let a = -4; a <= 4; a++) {
      const turn = Math.atan2(look.x, look.z) + a * 0.09;
      const dx = Math.sin(turn);
      const dz = Math.cos(turn);
      for (const d of [26, 32, 39, 47, 56]) {
        const x = eye.x + dx * d;
        const z = eye.z + dz * d;
        // It crosses from one side to the other, above everything on its way.
        let y = 0;
        for (let s = -26; s <= 30; s += 4) y = Math.max(y, this.solid.topAt(x - dz * s, z + dx * s) + 3.6);
        const steep = (y - eye.y) / d;
        if (steep > 0.42) continue;
        let seen = 0;
        for (let s = -18; s <= 18; s += 6) {
          spot.set(x - dz * s, y, z + dx * s);
          const far = dir.copy(spot).sub(eye).length();
          if (this.solid.look(eye, dir.normalize(), far, 0.2) > far - 1.4) seen++;
        }
        const score = seen / 7 - Math.abs(a) * 0.03 - Math.max(0, steep - 0.2) * 1.4 - d * 0.004;
        if (!best || score > best.score) best = { score, x, y, z, dx, dz, d };
      }
    }
    if ((!best || best.score < 0.42) && !sure) return false;
    best ??= { x: eye.x + look.x * 40, y: eye.y + 9, z: eye.z + look.z * 40, dx: look.x, dz: look.z };
    const side = Math.random() < 0.5 ? 1 : -1;
    const ux = -best.dz * side;
    const uz = best.dx * side;
    this.bus.place(best.x + ux * 9, best.y, best.z + uz * 9, ux, uz);
    this.track = { x: best.x, y: best.y, z: best.z, ux, uz };
    this.state = "show";
    this.timer = 0;
    this.interest = 0;
    this.bus.lights.value = 0;
    this.bus.pose(0, 1);
    return true;
  }

  /** Starts its rounds, out of sight of somebody who is still on the way down. */
  wake(p) {
    this.state = "roam";
    // Long enough to get down there and look around first.
    this.calm = 25 - this.keen * 5;
    this.interest = 0;
    const away = (node) => Math.hypot(node.x - p.x, node.z - p.z) > 95;
    let i = this.guard ? this.cornerAt(this.guard, 0, 90, away) : -1;
    if (i < 0) i = this.cornerAt(p, 110, 260);
    const node = this.nodes[i] ?? { x: p.x + 130, z: p.z };
    this.bus.place(node.x, this.height(node.x, node.z), node.z, 1, 0);
    this.patrol(p);
  }

  /** Something shines and howls: it cannot leave that alone. Returns whether it comes. */
  lure(x, y, z) {
    if (this.state === "sleep" || this.state === "show") return false;
    this.bait.set(x, y + 1.1, z);
    if (this.bus.head.distanceTo(this.bait) > 240) return false;
    this.state = "lured";
    this.interest = this.timer = this.think = this.calm = this.beside = 0;
    this.path = [];
    this.spot = null;
    return true;
  }

  sleep() {
    this.state = "sleep";
    this.bus.mesh.visible = false;
  }

  hear(p, loud) {
    if (this.state === "sleep" || this.state === "show" || this.state === "lured" || this.calm > 0) return;
    if (this.bus.head.distanceTo(p) < 190 + this.keen * 50) {
      this.interest = Math.min(1, this.interest + loud);
      this.last.copy(p);
      if (this.state !== "hunt") this.think = 0;
    }
  }

  /** Returns "bite" in the moment it gets you, and "crunch" when it gets a car instead. */
  update(dt, time, { p, lamp, thrust, safe, cover = false }) {
    const { bus } = this;
    if (this.state === "sleep") {
      this.far = 999;
      return "";
    }
    const head = bus.head;
    this.far = bus.reach(p);
    const direct = head.distanceTo(p);
    this.timer += dt;
    this.calm = Math.max(0, this.calm - dt);

    if (this.state === "show") {
      bus.lights.value = Math.min(1, Math.max(0, (this.timer - 0.6) / 2.6));
      const slow = Math.max(0, this.timer - 3.4);
      const { track } = this;
      this.target.set(track.x + track.ux * 90, track.y + 1, track.z + track.uz * 90);
      const roof = this.solid.topAt(head.x + track.ux * 6, head.z + track.uz * 6);
      if (roof + 3.4 > head.y) this.target.y = roof + 40;
      bus.swim(dt, time, this.target, Math.min(5.5, slow * 0.9), 0.7);
      if (this.timer > 13) {
        this.state = "roam";
        this.calm = 26;
        this.wander(p, 90, 200);
      }
      return "";
    }

    bus.lights.value += (1 - bus.lights.value) * Math.min(1, dt * 0.8);
    let speed = 5.2 + this.keen * 0.8;
    this.think -= dt;
    if (this.state === "lured") {
      const { bait } = this;
      const far = head.distanceTo(bait);
      bus.jaw.value += ((far < 15 ? 1 : 0) - bus.jaw.value) * Math.min(1, dt * 4);
      // Somebody with a lamp right beside it is even better than a car.
      this.interest = Math.max(0, Math.min(1, this.interest + (lamp && !safe && direct < 17 ? 0.6 : -0.3) * dt));
      if (this.interest > 0.75) {
        this.state = "hunt";
        this.last.copy(p);
        this.think = 0;
        return "hunt";
      }
      // The car breaks when the teeth are at it. Some stand where its jaws hardly fit, and it gets them all the same.
      if (far < 11) this.beside += dt;
      if (far < 2.3 || this.beside > 2.6) {
        this.state = "leave";
        this.interest = this.timer = 0;
        this.calm = 26 - this.keen * 6;
        this.wander(bait, 110, 280);
        return "crunch";
      }
      if (this.timer > (this.beside ? 36 : 31)) this.state = "roam";
      const open = far < 85 && this.solid.look(bait, this.target.copy(head).sub(bait).normalize(), far, 0.2) > far - 3;
      if (open) {
        this.target.copy(bait);
        bus.swim(dt, time, this.target, Math.min(9.6, 3 + far * 0.5), far < 8 ? 3.4 : 2);
        return "";
      }
      speed = 8.6;
      if (!this.path.length && !this.spot && this.think <= 0) {
        this.think = 3;
        this.seek(bait.x, bait.z);
      }
      return this.cruise(dt, time, speed);
    }
    // Can it see you?
    const sight = direct < 75 + this.keen * 25 && this.solid.look(p, head.clone().sub(p).normalize(), direct) > direct - 2.5;
    // Among other animals it loses sight of you much faster than beside the chain.
    if (safe || this.calm > 0) this.interest = Math.max(0, this.interest - dt * (cover ? 1.4 : 0.4));
    else if (lamp) {
      const pull = direct < 28 ? 0.9 : sight ? 0.34 : direct < 95 ? 0.1 : -0.06;
      this.interest = Math.max(0, Math.min(1, this.interest + pull * (1 + this.keen * 0.35) * dt));
      if (pull > 0) this.last.copy(p);
    } else {
      this.interest = Math.max(0, this.interest - dt * (direct < 9 ? 0.05 : 0.27) + (thrust > 0.5 && direct < 15 ? dt * 0.24 : 0));
      if (thrust > 0.5 && direct < 15) this.last.copy(p);
    }

    if (this.state === "hunt") {
      speed = 8;
      if (this.interest < 0.24) {
        this.state = "search";
        this.timer = 0;
        this.path = [];
      } else if (sight && direct < 58) {
        // Straight at you.
        this.target.copy(lamp ? p : this.last);
        this.target.y = Math.max(this.target.y, this.groundAt(this.target.x, this.target.z) + 2.4);
        bus.swim(dt, time, this.target, 9.6 + this.keen, 2.1);
        bus.jaw.value += ((direct < 17 ? 1 : 0) - bus.jaw.value) * Math.min(1, dt * 4);
        if (direct < 3.9 && !cover) {
          this.state = "leave";
          this.interest = 0;
          this.calm = 32 - this.keen * 8;
          this.timer = 0;
          this.wander(p, 130, 330);
          return "bite";
        }
        return "";
      } else if (this.think <= 0) {
        this.think = 1.6;
        this.seek(this.last.x, this.last.z);
      }
    } else if (this.interest > 0.55 && this.calm <= 0) {
      this.state = "hunt";
      this.think = 0;
      return "hunt";
    } else if (this.state === "search") {
      speed = 4.2;
      if (this.timer > 9) {
        this.state = "leave";
        this.calm = 12;
        this.wander(p, 110, 260);
      }
    } else if (!this.path.length && !this.spot) {
      this.state = "roam";
      this.patrol(p);
    }
    bus.jaw.value += (0 - bus.jaw.value) * Math.min(1, dt * 2);
    return this.cruise(dt, time, speed);
  }

  /** Along the streets, or over the roofs where there are none. */
  cruise(dt, time, speed) {
    const { bus } = this;
    const { head } = bus;
    while (this.path.length && Math.hypot(this.nodes[this.path[0]].x - head.x, this.nodes[this.path[0]].z - head.z) < 7) this.path.shift();
    if (this.path.length) {
      const node = this.nodes[this.path[0]];
      this.target.set(node.x, 0, node.z);
    } else if (this.state === "hunt") this.target.copy(this.last);
    else if (this.spot) {
      this.target.set(this.spot.x, 0, this.spot.z);
      if (Math.hypot(this.spot.x - head.x, this.spot.z - head.z) < 9) this.spot = null;
    }
    else this.target.set(head.x + bus.heading.x * 20 + Math.sin(time * 0.4) * 14, 0, head.z + bus.heading.z * 20 + Math.cos(time * 0.4) * 14);
    this.target.y = this.height(this.target.x, this.target.z) + Math.sin(time * 0.3) * 1.1;
    const nose = this.solid.topAt(head.x + bus.heading.x * 5, head.z + bus.heading.z * 5);
    if (nose > head.y - 2.5) this.target.y = Math.max(this.target.y, nose + 4.5);
    bus.swim(dt, time, this.target, speed, 1.5);
    return "";
  }
}
