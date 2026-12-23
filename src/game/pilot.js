// How the submarine moves, where the lamp points and where the camera floats.
import * as THREE from "../../vendor/three.module.min.js";
import { SEA, shared } from "../render/water.js";

const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
const turnTo = (from, to) => ((((to - from) % 6.28318) + 9.42478) % 6.28318) - 3.14159;

export class Pilot {
  constructor(sub, camera) {
    this.sub = sub;
    this.camera = camera;
    this.p = new THREE.Vector3(0, SEA - 1.2, 0);
    this.v = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = 0;
    this.turn = 0;
    this.aim = new THREE.Vector3(0, 0, 1);
    this.look = new THREE.Vector3(0, -0.1, 1);
    this.lampOn = true;
    this.lampPower = 0;
    this.power = 6.4;
    this.speed = 1;
    this.radius = 1.35;
    this.eye = new THREE.Vector3(0, SEA + 4, -12);
    this.eyeYaw = 0;
    this.eyePitch = 0.1;
    this.far = 8.2;
    this.shake = 0;
    this.sight = 30;
    this.thrust = 0;
    this.bump = 0;
    this.wide = 58;
    this.calm = false;
    this.ray = new THREE.Vector3();
    this.spare = new THREE.Vector3();
  }

  /** Puts the boat somewhere, with the camera behind it. */
  place(x, y, z, yaw) {
    this.p.set(x, y, z);
    this.v.set(0, 0, 0);
    this.yaw = this.eyeYaw = yaw;
    this.pitch = this.turn = 0;
    this.eyePitch = 0.2;
    this.aim.set(Math.sin(yaw), 0, Math.cos(yaw));
    this.snap = true;
  }

  steer(dt, time, input, solid) {
    const { p, v } = this;
    const { pointer } = input;
    let turn = -input.axis("right", "left") * 0.95;
    let go = input.axis("go", "back");
    let rise = input.axis("up", "down");
    let wantPitch = rise * 0.2;
    if (pointer.down) {
      // Hold: the boat goes where you point.
      const bend = (k) => Math.sign(k) * Math.max(0, Math.abs(k) - 0.06) ** 1.25;
      const wide = Math.min(1.4, this.camera.aspect);
      turn -= bend(pointer.x) * 1.5 * (pointer.touch ? 1.15 : 1) * (0.75 + wide * 0.25);
      wantPitch += Math.max(-0.95, Math.min(0.95, bend(pointer.y + 0.06) * 1.15));
      // Slower in a tight turn, so it never circles around what you want to reach.
      go = Math.max(go, 1 - 0.62 * Math.min(1, Math.abs(bend(pointer.x))));
    }
    this.turn += (turn - this.turn) * ease(3.4, dt);
    this.yaw += this.turn * dt;
    const steep = pointer.down ? wantPitch : Math.max(-0.4, Math.min(0.4, v.y * 0.05));
    this.pitch += (steep - this.pitch) * ease(2.6, dt);

    const strength = 9.4 * this.speed * (go < 0 ? 0.55 : 1);
    const flat = Math.cos(this.pitch);
    const push = this.spare.set(Math.sin(this.yaw) * flat, pointer.down ? Math.sin(this.pitch) : 0, Math.cos(this.yaw) * flat).multiplyScalar(go * strength);
    push.y += rise * 6.4 * this.speed;
    this.thrust += (Math.min(1, push.length() / 9) - this.thrust) * ease(4, dt);
    v.addScaledVector(push, dt);
    v.multiplyScalar(Math.exp(-dt * (go || rise ? 1.05 : 1.5)));
    p.addScaledVector(v, dt);
    // The current never stands still.
    p.y += Math.sin(time * 0.9) * 0.035 * dt;
    this.bump = solid ? solid.push(p, v, this.radius) : 0;
    if (this.bump > 1.6) this.shake = Math.min(1, this.shake + this.bump * 0.07);
    if (p.y > SEA - 0.55) {
      p.y += (SEA - 0.55 - p.y) * ease(6, dt);
      if (v.y > 0) v.y *= Math.exp(-dt * 6);
    }
    return go;
  }

  /** Follows the boat with the camera and points the lamp. */
  follow(dt, time, input, solid) {
    const { p, v, sub, camera, eye } = this;
    const bob = this.calm ? 0 : 1;
    sub.group.position.set(p.x, p.y + Math.sin(time * 1.1) * 0.05 * bob, p.z);
    sub.group.rotation.set(-this.pitch * 0.85 + Math.sin(time * 0.8) * 0.018 * bob, this.yaw, -this.turn * 0.2 + Math.sin(time * 0.63) * 0.025 * bob);
    sub.update(dt, 2 + this.thrust * 26);

    const snap = this.snap ? 1 : 0;
    this.eyeYaw += turnTo(this.eyeYaw, this.yaw) * Math.max(snap, ease(3.1, dt));
    const wantPitch = 0.29 - this.pitch * 0.55;
    this.eyePitch += (wantPitch - this.eyePitch) * Math.max(snap, ease(2.2, dt));
    const back = this.ray.set(-Math.sin(this.eyeYaw) * Math.cos(this.eyePitch), Math.sin(this.eyePitch), -Math.cos(this.eyeYaw) * Math.cos(this.eyePitch));
    const centre = this.spare.set(p.x, p.y + 1.15, p.z);
    const tall = camera.aspect < 1 ? 1.25 : 1;
    let far = 9.6 * tall;
    let peek = 0;
    if (solid) {
      const free = solid.look(centre, back, far + 0.6, 0.35) - 0.5;
      peek = Math.max(0, Math.min(1, (6 - free) / 1.6));
      far = Math.max(5.6, Math.min(far, free));
    }
    shared.uPeek.value += (peek - shared.uPeek.value) * Math.max(snap, ease(5, dt));
    this.far += (far - this.far) * Math.max(snap, ease(far < this.far ? 7 : 1.6, dt));
    eye.copy(centre).addScaledVector(back, this.far);
    if (solid) eye.y = Math.max(eye.y, solid.groundAt(eye.x, eye.z) + 0.5);
    this.shake *= Math.exp(-dt * 2.6);
    const s = this.calm ? 0 : this.shake * this.shake;
    camera.position.copy(eye);
    camera.position.x += Math.sin(time * 41) * s * 0.35;
    camera.position.y += Math.sin(time * 47 + 1) * s * 0.35;
    const ahead = this.ray.set(Math.sin(this.eyeYaw), 0, Math.cos(this.eyeYaw));
    camera.up.set(0, 1, 0);
    camera.lookAt(p.x + ahead.x * 9, p.y + 1.5 - Math.tan(this.eyePitch - 0.24) * 9, p.z + ahead.z * 9);
    camera.rotateZ(this.calm ? 0 : -this.turn * 0.025 + Math.sin(time * 37) * s * 0.03);
    camera.updateMatrixWorld();
    this.snap = false;

    // The lamp points at what the pointer points at.
    const { pointer } = input;
    const used = pointer.down || time - pointer.at < 6 || performance.now() / 1000 - pointer.moved < 6;
    const want = this.look;
    if (used) {
      want.set(pointer.x, pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
      const reach = Math.max(10, this.sight + 5);
      want.multiplyScalar(reach + this.far).add(camera.position).sub(sub.lampPoint).normalize();
    } else want.set(Math.sin(this.yaw), Math.sin(this.pitch) - 0.1, Math.cos(this.yaw)).normalize();
    // It cannot look back past its own shoulder.
    const front = this.ray.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const along = want.dot(front);
    if (along < 0.25) want.addScaledVector(front, 0.25 - along).normalize();
    this.aim.lerp(want, Math.max(snap, ease(9, dt))).normalize();
    sub.aim(this.aim);
    sub.group.updateMatrixWorld();
    this.lampPower += ((this.lampOn ? 1 : 0) - this.lampPower) * ease(this.lampOn ? 7 : 12, dt);
    const sight = solid ? solid.look(sub.lampPoint, this.aim, 38) : 38;
    this.sight += (sight - this.sight) * ease(5, dt);
    // Like an eye: gentler on near walls, stronger into the distance.
    const power = this.lampPower * (this.power * 0.55 + (this.power * 0.95 * Math.min(1, this.sight / 26)));
    sub.setLamp(this.lampPower);
    shared.uLampPos.value.copy(sub.lampPoint);
    shared.uLampDir.value.copy(this.aim);
    shared.uLampColor.value.setRGB(1, 0.76, 0.47).multiplyScalar(power);
    shared.uSubPos.value.set(p.x, p.y, p.z);
    shared.uCam.value.copy(camera.position);
    void v;
  }
}
