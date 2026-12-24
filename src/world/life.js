// What drifts and swims: snow of the sea, shoals of fish, jellyfish.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { solidMaterial } from "./materials.js";
import { Shape } from "./shapes.js";

/** Fine dust that is always around the camera and lights up in the lamp. */
export function makeSnow(count = 5200) {
  const g = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: uniformsWith({ uScale: { value: 600 }, uBox: { value: 34 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uScale, uBox, uSea; uniform vec3 uCam; varying vec3 vPos; varying float vSoft, vSeed;
      void main(){
        vec3 drift=vec3(sin(uTime*.11+aSeed.w*40.)*.8+uTime*.10,-uTime*(.05+.12*aSeed.w),cos(uTime*.13+aSeed.x*30.)*.8);
        vec3 p=aSeed.xyz*uBox+drift; p=uCam+mod(p-uCam+uBox*.5,uBox)-uBox*.5; vPos=p; vSeed=aSeed.w;
        vec4 v=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v; float z=max(-v.z,.05);
        float size=mix(.010,.034,aSeed.w*aSeed.w*aSeed.w); float blur=clamp(2.4/z-.35,0.,5.); // close flakes are out of focus
        gl_PointSize=clamp(size*uScale/z*(1.+blur*.8)+1.,1.,46.); vSoft=1./(1.+blur*blur*2.2); if(p.y>uSea-.2) gl_Position=vec4(2.);
      }`,
    fragmentShader: /* glsl */ `
      ${waterGlsl}
      varying vec3 vPos; varying float vSoft, vSeed;
      void main(){
        vec2 q=gl_PointCoord-.5; float r=length(q); if(r>.5) discard; float a=smoothstep(.5,mix(.38,.05,vSoft),r);
        vec3 l; float d; float cone=lampCone(vPos,l,d); vec3 c=vec3(0.);
        if(cone>.001) c+=uLampColor*lampFade(d)*cone*lampShadow(vPos)*.62;
        for(int i=0;i<POINTS;i++){ float k=length(uPoint[i].xyz-vPos); c+=uPointColor[i]*smoothstep(uPoint[i].w,0.,k)*.10; }
        c+=openWater(vec3(0.,.3,0.),vPos.y)*.55;
        float e=length(vPos-uCam); gl_FragColor=vec4(c*a*vSoft*clearness(e)*smoothstep(17.,11.,e)*(.5+vSeed),1.);
      }`,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 5;
  return points;
}

/** On a dark night the water lights up blue wherever something stirs it. */
export class Sparks {
  constructor(count = 1500) {
    const g = new THREE.BufferGeometry();
    this.count = count;
    this.next = 0;
    this.place = new THREE.BufferAttribute(new Float32Array(count * 3).fill(-999), 3).setUsage(THREE.DynamicDrawUsage);
    this.born = new THREE.BufferAttribute(new Float32Array(count * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.place);
    g.setAttribute("aBorn", this.born);
    const material = new THREE.ShaderMaterial({
      uniforms: uniformsWith({ uScale: { value: 600 }, uNight: { value: 0 } }),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aBorn; uniform float uTime, uScale; varying float vGlow; varying vec3 vPos;
        void main(){
          float age=uTime-aBorn.x, k=age/max(aBorn.y,.01), s=aBorn.w; vPos=position+vec3(sin(s*40.+uTime*.7),cos(s*70.+uTime*.9)*.6,cos(s*55.+uTime*.6))*.2*age;
          vec4 v=viewMatrix*vec4(vPos,1.); float z=max(-v.z,.3); vGlow=k>=0.&&k<1.?exp(-age*1.35)*(1.-k)*(.45+.55*abs(sin(uTime*(3.+s*5.)+s*50.)))*smoothstep(0.,.08,age):0.;
          gl_Position=vGlow>.002?projectionMatrix*v:vec4(2.); gl_PointSize=clamp(aBorn.z*uScale/z,1.,26.);
        }`,
      fragmentShader: /* glsl */ `
        ${waterGlsl}
        uniform float uNight; varying float vGlow; varying vec3 vPos;
        void main(){ float r=length(gl_PointCoord-.5); if(r>.5) discard; gl_FragColor=vec4(vec3(.09,.60,.98)*exp(-r*r*20.)*vGlow*uNight*clearness(length(vPos-uCam))*2.6,1.); }`,
    });
    this.mesh = new THREE.Points(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }
  /** Lights up some water around a place, or only the water around something `hollow` in the middle. */
  stir(time, x, y, z, room, amount, hollow = 0) {
    let n = Math.floor(amount) + (Math.random() < amount % 1 ? 1 : 0);
    for (; n > 0; n--) {
      const i = this.next;
      this.next = (i + 1) % this.count;
      const a = Math.random() * 6.283;
      const b = Math.random() * 2 - 1;
      const r = hollow ? hollow + (room - hollow) * Math.random() : room * Math.sqrt(Math.random());
      const flat = Math.sqrt(1 - b * b) * r;
      this.place.setXYZ(i, x + Math.cos(a) * flat, y + b * r, z + Math.sin(a) * flat);
      this.born.setXYZW(i, time, 1.1 + Math.random() * 2.4, 0.03 + Math.random() ** 3 * 0.12, Math.random());
    }
    this.place.needsUpdate = this.born.needsUpdate = true;
  }
}

const swim = /* glsl */ `
uniform vec4 uShoal[6]; uniform vec4 uHeading[6];
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
  int k=int(place.w+.5); vec4 home=uShoal[k]; float s=shape.w; vec3 r=place.xyz; float t=uTime*(.5+.35*fract(s*7.))+s*40.;
  vec3 o=vec3(r.x+sin(t*.7+r.z)*.7,r.y*.55+sin(t*.9+r.x*2.)*.35,r.z+cos(t*.6+r.y)*.7)*home.w;
  float a=uHeading[k].x+sin(t*.8+r.x*1.4)*.42; vec3 at=home.xyz+o;
  vec3 d=at-uSubPos; float near=length(d); at+=d/max(near,.1)*smoothstep(6.,1.,near)*4.2;
  // The tail beats, faster when something is near.
  p.x+=sin(uTime*(9.+smoothstep(7.,2.,near)*14.)+s*30.+position.z*7.)*.09*(.35-position.z);
  float c=cos(a), q=sin(a); mat2 m=mat2(c,-q,q,c); p.xz=m*p.xz; n.xz=m*n.xz; p+=at;
  vColor=mix(aColor,aColor*vec3(.75,.95,1.25),fract(s*13.));
}`;

export class Shoals {
  constructor(count = 620) {
    const s = new Shape();
    const side = (v, c) => (v.y > 0.03 ? c.setRGB(0.1, 0.2, 0.24) : c.setRGB(0.62, 0.68, 0.66)).toArray();
    s.ball(0.5, "#ffffff", { gloss: 0.9, size: [0.13, 0.27, 0.62], tint: side }, 8, 6);
    s.pushed([[-0.62, 0.17], [-0.3, 0], [-0.62, -0.17], [-0.52, 0]], 0.012, "#3a4a4c", { gloss: 0.5, through: 0.6 }, 0);
    const base = s.geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    const place = new Float32Array(count * 4);
    const shape = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const a = Math.random() * 6.283;
      const b = Math.acos(Math.random() * 2 - 1);
      const r = Math.cbrt(Math.random());
      place.set([Math.sin(b) * Math.cos(a) * r, Math.cos(b) * r, Math.sin(b) * Math.sin(a) * r * 1.5, i % 6], i * 4);
      const size = 0.3 + (i % 6) * 0.05 + Math.random() * 0.16;
      shape.set([size, size, size, Math.random()], i * 4);
    }
    g.setAttribute("iPlace", new THREE.InstancedBufferAttribute(place, 4));
    g.setAttribute("iShape", new THREE.InstancedBufferAttribute(shape, 4));
    g.instanceCount = count;
    const { picture } = solidMaterial({ many: true, move: swim, side: THREE.DoubleSide });
    // The shader places and turns each fish itself.
    picture.vertexShader = picture.vertexShader.replace("float c=cos(iPlace.w), s=sin(iPlace.w); mat2 r=mat2(c,-s,s,c);", "").replace("p.xz=r*p.xz; n.xz=r*n.xz; p+=iPlace.xyz;", "");
    picture.uniforms.uShoal = { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -99, 0, 2)) };
    picture.uniforms.uHeading = { value: Array.from({ length: 6 }, () => new THREE.Vector4()) };
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.frustumCulled = false;
    this.shoals = Array.from({ length: 6 }, (_, i) => ({ x: 0, y: -99, z: 0, a: i, size: 2.2 + i * 0.35, speed: 1.3 + (i % 3) * 0.5, turn: 0 }));
  }
  /** Keeps every shoal within sight, away from walls and above the ground. */
  update(dt, time, camera, ground, blocked) {
    const { uShoal, uHeading } = this.mesh.material.uniforms;
    this.shoals.forEach((one, i) => {
      const far = Math.hypot(one.x - camera.x, one.z - camera.z);
      if (far > 62 || one.y < -50) {
        for (let k = 0; k < 8; k++) {
          const a = Math.random() * 6.283;
          one.x = camera.x + Math.sin(a) * (30 + Math.random() * 22);
          one.z = camera.z + Math.cos(a) * (30 + Math.random() * 22);
          one.y = Math.max(ground(one.x, one.z) + 3 + Math.random() * 9, Math.min(camera.y + 6, 78) - 8 + Math.random() * 12);
          if (!blocked(one.x, one.z, one.y - 2)) break;
        }
        one.a = Math.random() * 6.283;
      }
      const ahead = blocked(one.x + Math.sin(one.a) * 6, one.z + Math.cos(one.a) * 6, one.y - 1.5);
      one.turn += ((ahead ? 1.5 : Math.sin(time * 0.31 + i * 2.1) * 0.35) - one.turn) * Math.min(1, dt * 2.5);
      one.a += one.turn * dt;
      one.x += Math.sin(one.a) * one.speed * dt;
      one.z += Math.cos(one.a) * one.speed * dt;
      one.y += Math.sin(time * 0.23 + i) * 0.25 * dt + (ahead ? dt * 0.9 : 0);
      uShoal.value[i].set(one.x, one.y, one.z, one.size);
      uHeading.value[i].set(one.a, 0, 0, 0);
    });
  }
}

/** A smooth line through rows of numbers. */
function through(rows, t) {
  const n = rows.length - 1;
  const at = Math.min(n - 1e-6, Math.max(0, t * n));
  const i = Math.floor(at);
  const f = at - i;
  const [a, b, c, d] = [rows[Math.max(0, i - 1)], rows[i], rows[i + 1], rows[Math.min(n, i + 2)]];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
const skin = (position, index) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
};
/** Joins rings of points into a closed skin; the rings run from the nose back, or from the root out. */
function rings(count, sides, point, turned = false) {
  const position = [];
  const index = [];
  for (let i = 0; i <= count; i++)
    for (let k = 0; k < sides; k++) {
      position.push(...point(i / count, (k / sides) * Math.PI * 2));
      if (!i) continue;
      const [a, b, c, d] = [(i - 1) * sides + k, (i - 1) * sides + ((k + 1) % sides), i * sides + k, i * sides + ((k + 1) % sides)];
      if (turned) index.push(a, b, c, b, d, c);
      else index.push(a, c, b, b, c, d);
    }
  return skin(position, index);
}

/** The back, the belly and the head of a humpback: [along, half width, up, down, middle]. */
const WHALE = [
  [7.45, 0.02, 0.02, 0.03, -0.02], [7.2, 0.4, 0.17, 0.4, -0.02], [6.4, 0.86, 0.36, 0.92, 0], [5.2, 1.24, 0.6, 1.38, 0], [3.8, 1.54, 0.92, 1.62, 0], [2.1, 1.7, 1.18, 1.56, 0], [0.4, 1.66, 1.24, 1.3, 0.04],
  [-1.4, 1.4, 1.1, 1.0, 0.12], [-3.2, 1.02, 0.86, 0.74, 0.22], [-5.0, 0.62, 0.6, 0.52, 0.3], [-6.4, 0.34, 0.42, 0.38, 0.34], [-7.4, 0.2, 0.26, 0.24, 0.34], [-7.9, 0.03, 0.04, 0.04, 0.34],
];
const flank = (t, a) => {
  const [z, w, up, down, mid] = through(WHALE, t);
  const s = Math.sin(a);
  return [Math.cos(a) * Math.max(0.002, w), mid + s * Math.max(0.002, s > 0 ? up : down), z];
};
/** A fin: cuts of [front, back, half thickness] from the root to the tip. */
const fin = (cuts, thick, turned) =>
  rings(18, 10, (t, a) => {
    const [x0, y0, z0, x1, y1, z1, deep] = through(cuts, t);
    const [c, s] = [Math.cos(a), Math.sin(a) * deep * (0.75 + 0.25 * Math.cos(a))];
    return [(x0 + x1) / 2 + ((x0 - x1) / 2) * c + thick[0] * s, (y0 + y1) / 2 + ((y0 - y1) / 2) * c + thick[1] * s, (z0 + z1) / 2 + ((z0 - z1) / 2) * c];
  }, turned);

/** A whale, slow as weather. */
export class Whale {
  constructor() {
    const s = new Shape();
    const sides = 72;
    let i = 0;
    s.add(rings(64, sides, flank), "#ffffff", {
      gloss: 0.5,
      tint: (v, c) => {
        const k = i++ % sides;
        const low = Math.sin((k / sides) * Math.PI * 2);
        const patch = 0.5 + 0.5 * Math.sin(v.z * 1.7 + Math.sin(v.z * 3.1 + k) * 0.8);
        // Pale below, with the long folds of the throat; dark above.
        const pale = Math.min(1, Math.max(0, (-low - 0.34 - patch * 0.16) * 5)) * (v.z > -1.6 ? 1 : 0.55 * patch);
        const fold = v.z > -0.6 && v.z < 6.9 && k % 2 ? 0.34 : 1;
        return c.setRGB(0.03 + pale * 0.36 * fold, 0.05 + pale * 0.38 * fold, 0.066 + pale * 0.37 * fold).toArray();
      },
    });
    const dark = "#0b1216";
    const bright = (count) => {
      let n = 0;
      return (v, c) => {
        const under = (n++ % count) / count > 0.5;
        return under ? c.setRGB(0.34, 0.37, 0.37).toArray() : c.setRGB(0.035, 0.055, 0.07).toArray();
      };
    };
    for (const x of [-1, 1]) {
      const mirror = (cuts) => cuts.map(([a, b, c, d, e, f, g]) => [a * x, b, c, d * x, e, f, g]);
      s.add(fin(mirror([[1.1, -0.5, 3.75, 1.1, -0.55, 2.3, 0.2], [2.2, -0.82, 3.3, 2.15, -0.86, 2.02, 0.15], [3.3, -1.12, 2.6, 3.15, -1.15, 1.45, 0.1], [4.2, -1.4, 1.65, 4.05, -1.42, 0.8, 0.06], [4.75, -1.6, 0.72, 4.7, -1.6, 0.52, 0.012]]), [0, 1], x < 0), dark, { gloss: 0.4, tint: bright(10) });
      s.add(fin(mirror([[0, 0.34, -6.9, 0, 0.34, -8.2, 0.15], [0.8, 0.34, -7.2, 0.72, 0.34, -8.62, 0.1], [1.7, 0.34, -7.72, 1.55, 0.34, -8.8, 0.06], [2.5, 0.34, -8.4, 2.35, 0.34, -9.02, 0.03], [2.95, 0.34, -9.02, 2.92, 0.34, -9.12, 0.008]]), [0, 1], x < 0), dark, { gloss: 0.4, tint: bright(10) });
      // The mouth, from the tip of the nose to below the eye.
      s.bent(Array.from({ length: 9 }, (_, n) => flank(0.012 + (n / 8) * 0.31, x > 0 ? -0.05 - (n / 8) ** 2 * 0.34 : Math.PI + 0.05 + (n / 8) ** 2 * 0.34)), 0.032, "#05080a", { gloss: 0.2 }, 26, 5);
      const eye = flank(0.335, x > 0 ? -0.1 : Math.PI + 0.1);
      s.ball(0.13, "#2a3338", { gloss: 0.3, at: [eye[0] * 0.97, eye[1], eye[2]] }, 10, 8).ball(0.075, "#030506", { gloss: 1, at: [eye[0] * 1.02, eye[1], eye[2]] }, 10, 8);
    }
    s.add(fin([[0, 0.9, -1.7, 0, 0.8, -3.6, 0.16], [0, 1.42, -2.35, 0, 1.34, -3.25, 0.09], [0, 1.74, -3.0, 0, 1.72, -3.2, 0.012]], [1, 0], true), dark, { gloss: 0.4 });
    // Knobs on the snout.
    for (let n = 0; n < 15; n++) {
      const [px, py, pz] = flank(0.075 + Math.floor(n / 3) * 0.042, Math.PI / 2 + ((n % 3) - 1) * 0.62);
      s.ball(0.055, "#1b262b", { gloss: 0.3, at: [px, py, pz] }, 7, 5);
    }
    const { picture, shadow } = solidMaterial({
      many: true,
      side: THREE.DoubleSide,
      move: /* glsl */ `void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){ float k=max(0.,2.5-position.z)*.1; float t=uTime*.85+shape.w*6.; p.y+=sin(t-position.z*.22)*k*k*1.7*shape.y; if(abs(position.x)>1.75&&position.z>-1.) p.y+=sin(t*.7)*(abs(position.x)-1.75)*.34*shape.y; }`,
    });
    const base = s.geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    this.where = new THREE.InstancedBufferAttribute(new Float32Array(8), 4).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("iPlace", this.where);
    g.setAttribute("iShape", new THREE.InstancedBufferAttribute(new Float32Array([1.35, 1.35, 1.35, 0.2, 0.62, 0.62, 0.62, 0.75]), 4));
    g.instanceCount = 2;
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(1);
    this.p = new THREE.Vector3(0, 60, 0);
    this.phase = 0;
    this.wide = 34;
    this.line = null;
  }
  /** Lets them cross the view of somebody at the middle of their circle who looks along (x, z) at this time. */
  meet(time, x, z, from) {
    this.phase = Math.atan2(z, x) - time * 0.036;
    const { line } = this;
    if (!line) return;
    // Down an avenue they come towards you.
    if (line.dx * x + line.dz * z > 0) Object.assign(line, { x: line.x + line.dx * line.long, z: line.z + line.dz * line.long, dx: -line.dx, dz: -line.dz });
    line.shift = (from.x + x * 26 - line.x) * line.dx + (from.z + z * 26 - line.z) * line.dz - time * 2;
  }
  /** A mother and her calf circle slowly around a point. */
  update(time, cx, cy, cz) {
    const { wide, line } = this;
    if (line) {
      const go = (i, back, side, low) => {
        const s = ((((time * 2 + line.shift - back) % line.long) + line.long) % line.long);
        const x = line.x + line.dx * s + line.dz * side;
        const z = line.z + line.dz * s - line.dx * side;
        const y = line.y - low + Math.sin(time * 0.13 + i) * 1.6;
        this.where.setXYZW(i, x, y, z, Math.atan2(line.dx, line.dz));
        if (!i) this.p.set(x, y, z);
      };
      go(0, 0, -1.5, 0);
      go(1, 5, 5, 2.4);
      this.where.needsUpdate = true;
      return;
    }
    const place = (i, t, r, y, off) => {
      const a = t * 0.036 + off + this.phase;
      const x = cx + Math.cos(a) * r;
      const z = cz + Math.sin(a) * r;
      this.where.setXYZW(i, x, y, z, Math.atan2(-Math.sin(a), Math.cos(a)));
      if (!i) this.p.set(x, y, z);
    };
    place(0, time, wide, cy + Math.sin(time * 0.11) * 2.5, 0);
    place(1, time, wide + 5.5, cy - 2.4 + Math.sin(time * 0.17 + 1) * 1.4, -0.11);
    this.where.needsUpdate = true;
  }
}

/** Jellyfish that hang along the way down, each with a little light of its own. */
export class Jellies {
  constructor(count = 46) {
    const s = new Shape();
    s.turned([[0.001, 0.36], [0.2, 0.34], [0.38, 0.25], [0.49, 0.08], [0.5, -0.03], [0.44, -0.07], [0.36, 0.03], [0.2, 0.14], [0.001, 0.16]], [0.6, 0.6, 0.62], { through: 1, glow: 0.42, gloss: 0.5 }, 22);
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.283;
      s.bent([[Math.cos(a) * 0.42, -0.04, Math.sin(a) * 0.42], [Math.cos(a) * 0.4, -0.7, Math.sin(a) * 0.4], [Math.cos(a) * 0.3, -1.5, Math.sin(a) * 0.3], [Math.cos(a + 0.3) * 0.36, -2.4, Math.sin(a + 0.3) * 0.36]], 0.008, [0.55, 0.5, 0.52], { through: 1, glow: 0.12 }, 14, 3);
    }
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * 6.283 + 0.4;
      s.bent([[Math.cos(a) * 0.08, 0.1, Math.sin(a) * 0.08], [Math.cos(a) * 0.17, -0.4, Math.sin(a) * 0.17], [Math.cos(a) * 0.1, -0.95, Math.sin(a) * 0.1]], 0.045, [0.7, 0.62, 0.6], { through: 1, glow: 0.24 }, 10, 5);
    }
    const { picture } = solidMaterial({
      many: true,
      side: THREE.DoubleSide,
      move: /* glsl */ `void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
        float t=uTime*(.9+fract(shape.w*7.)*.5)+shape.w*40.; float beat=sin(t); float y=position.y;
        if(y>-.08){ p.xz*=1.+beat*.13*(1.-y*1.6); p.y*=1.-beat*.10; } else { p.x+=sin(t*.5+y*2.2)*.16*-y*shape.x; p.z+=cos(t*.43+y*1.9)*.16*-y*shape.x; p.xz*=1.+beat*.10*exp(y*1.5); }
        p.y+=beat*.10+sin(uTime*.13+shape.w*30.)*1.1; p.x+=sin(uTime*.09+shape.w*50.)*1.5; float k=floor(shape.w*4.); vColor*=k<1.?vec3(1.5,.62,.50):k<2.?vec3(.55,1.05,1.35):k<3.?vec3(1.35,1.1,.8):vec3(1.2,.55,1.1);
        // One that drifts into the lens shrinks away instead of filling the picture.
        vec3 d=cameraPosition-place.xyz; d.y=max(0.,max(d.y-.5*shape.x,-d.y-2.5*shape.x)); p*=smoothstep(1.2+.5*shape.x,3.2+.9*shape.x,length(d));
      }`,
    });
    const base = s.geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    this.where = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    const shape = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const size = 0.75 + Math.random() ** 2 * 2.3;
      shape.set([size, size, size, Math.random()], i * 4);
    }
    g.setAttribute("iPlace", this.where);
    g.setAttribute("iShape", new THREE.InstancedBufferAttribute(shape, 4));
    g.instanceCount = count;
    this.count = count;
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.frustumCulled = false;
  }
  /** Spreads them around the way down. */
  spread(x, z) {
    for (let i = 0; i < this.count; i++) {
      const a = i * 2.4;
      const r = 4.5 + Math.sqrt(i / this.count) * 40;
      this.where.setXYZW(i, x + Math.cos(a) * r, 30 + ((i * 37) % 53), z + Math.sin(a) * r, a);
    }
    this.where.needsUpdate = true;
  }
}
