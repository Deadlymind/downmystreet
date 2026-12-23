// What the Night Bus wants: light. It keeps to the streets until it is sure where you are.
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

  wander(p, from, to) {
    for (let k = 0; k < 24; k++) {
      const i = Math.floor(Math.random() * this.nodes.length);
      const node = this.nodes[i];
      if (!node?.to.length) continue;
      const d = Math.hypot(node.x - p.x, node.z - p.z);
      if (d > from && d < to) return this.go(i);
    }
    this.path = [];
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

  wake(p) {
    this.state = "roam";
    this.calm = 14;
    if (!this.bus.mesh.visible) {
      let i = 0;
      for (let k = 0; k < 40; k++) {
        i = Math.floor(Math.random() * this.nodes.length);
        const node = this.nodes[i];
        if (node?.to.length && Math.hypot(node.x - p.x, node.z - p.z) > 110) break;
      }
      const node = this.nodes[i] ?? { x: p.x + 130, z: p.z };
      this.bus.place(node.x, this.height(node.x, node.z), node.z, 1, 0);
    }
    this.wander(p, 70, 160);
  }

  sleep() {
    this.state = "sleep";
    this.bus.mesh.visible = false;
  }

  hear(p, loud) {
    if (this.state === "sleep" || this.state === "show" || this.calm > 0) return;
    if (this.bus.head.distanceTo(p) < 190) {
      this.interest = Math.min(1, this.interest + loud);
      this.last.copy(p);
      if (this.state !== "hunt") this.think = 0;
    }
  }

  /** Returns "bite" in the moment it gets you. */
  update(dt, time, { p, lamp, thrust, safe }) {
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
    // Can it see you?
    const sight = direct < 75 && this.solid.look(p, head.clone().sub(p).normalize(), direct) > direct - 2.5;
    if (safe || this.calm > 0) this.interest = Math.max(0, this.interest - dt * 0.4);
    else if (lamp) {
      const pull = direct < 28 ? 0.9 : sight ? 0.34 : direct < 95 ? 0.1 : -0.06;
      this.interest = Math.max(0, Math.min(1, this.interest + pull * dt));
      if (pull > 0) this.last.copy(p);
    } else {
      this.interest = Math.max(0, this.interest - dt * (direct < 9 ? 0.05 : 0.27) + (thrust > 0.5 && direct < 15 ? dt * 0.24 : 0));
      if (thrust > 0.5 && direct < 15) this.last.copy(p);
    }

    this.think -= dt;
    let speed = 5.2;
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
        bus.swim(dt, time, this.target, 9.6, 2.1);
        bus.jaw.value += ((direct < 17 ? 1 : 0) - bus.jaw.value) * Math.min(1, dt * 4);
        if (direct < 3.9) {
          this.state = "leave";
          this.interest = 0;
          this.calm = 32;
          this.timer = 0;
          this.wander(p, 130, 330);
          return "bite";
        }
        return "";
      } else if (this.think <= 0) {
        this.think = 1.6;
        this.go(this.nodeNear(this.last.x, this.last.z));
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
    } else if (!this.path.length) {
      this.state = "roam";
      this.wander(p, this.interest > 0.2 ? 24 : 55, 150);
    }
    bus.jaw.value += (0 - bus.jaw.value) * Math.min(1, dt * 2);

    // Along the streets.
    while (this.path.length && Math.hypot(this.nodes[this.path[0]].x - head.x, this.nodes[this.path[0]].z - head.z) < 7) this.path.shift();
    if (this.path.length) {
      const node = this.nodes[this.path[0]];
      this.target.set(node.x, 0, node.z);
    } else if (this.state === "hunt") this.target.copy(this.last);
    else this.target.set(head.x + bus.heading.x * 20 + Math.sin(time * 0.4) * 14, 0, head.z + bus.heading.z * 20 + Math.cos(time * 0.4) * 14);
    this.target.y = this.height(this.target.x, this.target.z) + Math.sin(time * 0.3) * 1.1;
    const nose = this.solid.topAt(head.x + bus.heading.x * 5, head.z + bus.heading.z * 5);
    if (nose > head.y - 2.5) this.target.y = Math.max(this.target.y, nose + 4.5);
    bus.swim(dt, time, this.target, speed, 1.5);
    return "";
  }
}
