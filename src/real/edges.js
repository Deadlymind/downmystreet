// What sticks out of a house: cornices, plinths, corner stones, gutters, pipes, ridge tiles, and the beams under a roof that fell in.
// All of it is made of short pieces, so some can be missing.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { houseHelpers } from "../world/materials.js";
import { crafted } from "./houses.js";
import { grownGlsl, wetGlsl } from "./grown.js";
import { lights } from "./light.js";
import { bandOf, chance } from "./walls.js";

const REACH = 48;
const BEAMS = 30;
const fract = (v) => v - Math.floor(v);
const STUFF = { stone: 0, wood: 1, iron: 2, clay: 3 };

/** A cut in [height, outwards] metres, drawn out to the length of a piece. The pieces have ends. */
function drawnOut(cut, { round = false, closed = true, thin = false } = {}) {
  const [position, normal, index] = [[], [], []];
  const n = cut.length;
  const push = (x, [y, z], nx, ny, nz) => (position.push(x, y, z), normal.push(nx, ny, nz), position.length / 3 - 1);
  const slope = (i) => {
    const [a, b] = [cut[i], cut[(i + 1) % n]];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
  };
  // The cut runs so that the outside is on its left.
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [ny, nz] = slope(i).map((v) => -v);
    const j = (i + 1) % n;
    const one = round ? slope((i + n - 1) % n).map((v, k) => -(v + slope(i)[k]) / 2) : [ny, nz];
    const two = round ? slope(j).map((v, k) => -(v + slope(i)[k]) / 2) : [ny, nz];
    const a = push(0, cut[i], 0, ...one);
    push(1, cut[i], 0, ...one);
    push(1, cut[j], 0, ...two);
    push(0, cut[j], 0, ...two);
    index.push(a, a + 1, a + 2, a, a + 2, a + 3);
  }
  if (closed && !thin) for (const x of [0, 1]) {
    const first = position.length / 3;
    for (const p of cut) push(x, p, x ? 1 : -1, 0, 0);
    for (const t of THREE.ShapeUtils.triangulateShape(cut.map(([y, z]) => new THREE.Vector2(z, y)), [])) index.push(...t.map((k) => first + k));
  }
  return { position, normal, index };
}
const box = (y0, y1, z0, z1, e = 0) => (e ? [[y0, z0], [y0, z1 - e], [y0 + e, z1], [y1 - e, z1], [y1, z1 - e], [y1, z0]] : [[y0, z0], [y0, z1], [y1, z1], [y1, z0]]);
const arc = (r, from, to, steps) => Array.from({ length: steps + 1 }, (_, i) => ((a) => [Math.sin(a) * r, Math.cos(a) * r])(from + ((to - from) * i) / steps));

const CUTS = {
  // Rows of [height, outwards], from below.
  cornice: [[[0, -0.02], [0, 0.035], [0.05, 0.035], [0.065, 0.075], [0.12, 0.09], [0.15, 0.13], [0.165, 0.2], [0.23, 0.215], [0.245, 0.24], [0.3, 0.245], [0.315, 0.225], [0.33, -0.02]]],
  coping: [box(-0.03, 0.07, -0.3, 0.1, 0.015)],
  band: [[[-0.075, -0.02], [-0.075, 0.03], [-0.04, 0.05], [0.04, 0.055], [0.075, 0.03], [0.08, -0.02]]],
  plinth: [[[-0.6, -0.02], [-0.6, 0.05], [0.42, 0.05], [0.46, 0.02], [0.46, -0.02]]],
  block: [box(0, 1, -0.02, 0.035, 0.012)],
  gutter: [[...arc(0.078, Math.PI, Math.PI * 2, 7), ...arc(0.064, Math.PI * 2, Math.PI, 7)], { thin: true }],
  pipe: [arc(0.045, 0, Math.PI * 2, 8).slice(0, 8), { round: true }],
  ridge: [[...arc(0.13, -0.1, Math.PI + 0.1, 7), ...arc(0.108, Math.PI + 0.1, -0.1, 7)]],
  beam: [box(-0.5, 0.5, -0.5, 0.5)],
};

const vertex = /* glsl */ `
attribute vec4 iFrom, iAxis, iOut, iSize;
varying vec3 vPos, vNor, vT, vU, vLocal; flat varying vec4 vSeed; flat varying vec3 vSide;
void main(){
  // A piece begins at iFrom, runs along iAxis, and iOut is the way out of the wall. iSize: height, depth, stuff, seed of the house.
  vec3 p=vec3(position.x*iAxis.w,position.yz*iSize.xy), X=iAxis.xyz, Z=normalize(iOut.xyz-X*dot(iOut.xyz,X)), Y=cross(Z,X); if(abs(X.y)<.5&&Y.y<0.) Y=-Y;
  vec3 n=normalize(vec3(normal.x,normal.yz/iSize.xy)); vLocal=p; vSide=normal; float r=iFrom.w;
  // Every piece has sunk or turned a little.
  float a=(fract(r*17.3)-.5)*iOut.w, b=(fract(r*91.7)-.5)*iOut.w; p.y+=p.x*a; p.z+=p.x*b*.5; n=normalize(n-vec3(a*n.y+b*.5*n.z,0.,0.));
  vec3 t1=vec3(1.,0.,0.), u1; if(abs(normal.x)>.8) t1=vec3(0.,0.,-sign(normal.x)); u1=normalize(cross(n,t1));
  vPos=iFrom.xyz+X*p.x+Y*p.y+Z*p.z; vNor=X*n.x+Y*n.y+Z*n.z; vT=X*t1.x+Y*t1.y+Z*t1.z; vU=X*u1.x+Y*u1.y+Z*u1.z; vSeed=vec4(iSize.w,r,iSize.z,iAxis.w);
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;
const fragment = /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor, vT, vU, vLocal; flat varying vec4 vSeed; flat varying vec3 vSide;
${houseHelpers}
${grownGlsl}
#ifdef FILM
${wetGlsl}
#endif
void main(){
#ifndef FILM
  if(indoors(vPos)) discard; if(clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4)<hash2(floor(gl_FragCoord.xy))) discard;
#endif
  float s=vSeed.x, r=vSeed.y, metal=0., grow=.30, sandy=.35; int stuff=int(vSeed.z+.5); vec3 N=normalize(vNor), T=normalize(vT), U=normalize(vU); if(dot(N,uCam-vPos)<0.){ N=-N; T=-T; }
  vec2 p=abs(vSide.x)>.8?vec2(vLocal.z,vLocal.y):vec2(vLocal.x,vLocal.y*abs(vSide.z)-vLocal.z*vSide.y); p+=vec2(floor(r*83.)*.41,floor(r*29.)*.37); Stuff m;
  if(stuff==1){ vec2 q=p.yx, dx=dFdx(q), dy=dFdy(q); m=photo(WOOD,q,dx,dy); m.c*=.55+.5*fract(r*7.); vec3 k=T; T=U; U=k; grow=.26; sandy=.18; }
  else {
    vec2 dx=dFdx(p), dy=dFdy(p); vec4 wide=noise4(p*.9+r*50.);
    if(stuff==0){ float kind; vec3 tone=wallColor(s,kind); tone=mix(vec3(dot(tone,vec3(.34,.50,.16))),tone,.82); vec3 stone=mix(vec3(.31,.285,.235),tone*1.05,fract(s*9.1)*.7); m=loose(PLASTER,p*1.3,dx*1.3,dy*1.3,r); dye(m,PLASTER,stone*(.72+.5*wide.r),1.); m.n.xy*=1.25; }
    
#ifdef FILM
    // Zinc and paint, dull from many winters.
    else if(stuff==2){ m=loose(PLASTER,p*2.,dx*2.,dy*2.,r); dye(m,PLASTER,mix(vec3(.10,.115,.12),vec3(.045,.06,.05),step(.6,fract(s*13.)))*(.75+.5*wide.r),1.); m.rough=.42; metal=.35; m.n.xy*=.25; m.hollow=1.; }
#endif
    else if(stuff==2){ m=photo(RUST,p*1.6,dx*1.6,dy*1.6); m.c*=mix(1.,.72,step(.5,fract(s*13.))); metal=.55*m.hollow; m.hollow=1.; grow=.22; sandy=.30; }
    else { float k=fract(s*19.7); vec3 clay=k<.5?vec3(.30,.135,.075):k<.75?vec3(.125,.13,.14):vec3(.19,.125,.085); m=loose(PLASTER,p*1.6,dx*1.6,dy*1.6,r); dye(m,PLASTER,clay*(.6+.7*fract(r*37.))*(.7+.6*wide.r),1.); grow=.36; sandy=.10; }
  }
#ifdef FILM
  vec3 n=turned(m.n,T,U,N,1.), none=vec3(0.), none2=vec3(0.); wetted(m,n,vPos,length(vPos-uCam),none,none2,false); m.hollow=mix(1.,m.hollow,.85);
#else
  vec2 dx=dFdx(p), dy=dFdy(p); sunken(m,metal,p*1.3+r*50.,dx*1.3,dy*1.3,grow,s); vec3 n=turned(m.n,T,U,N,1.1); silted(m,n,N,sandy); m.hollow=mix(1.,m.hollow,.85);
#endif
  gl_FragColor=vec4(submerge(lit(m.c,n,N,vPos,m.rough,metal,m.hollow,0.),vPos),1.);
}`;

/** What can be known about the edges of a roof face. */
function edgesOf(roof) {
  const { points, long } = roof;
  const top = Math.max(...points.map((p) => p[4]));
  return points.map((a, i) => {
    const b = points[(i + 1) % points.length];
    const [du, dv] = [b[3] - a[3], b[4] - a[4]];
    const kind = Math.abs(du) < 0.03 && Math.abs(dv) < 0.03 ? "" : a[4] < 0.02 && b[4] < 0.02 ? "eaves" : a[4] > top - 0.03 && b[4] > top - 0.03 && top > long * 0.6 ? "ridge" : Math.abs(du) < 0.03 ? "verge" : "hip";
    return { a, b, kind };
  });
}

/** The materials of all ledges, gutters and beams in all towns. */
export function edgeMaterials() {
  const material = (fragmentShader, more) => new THREE.ShaderMaterial({ uniforms: uniformsWith(), defines: { REAL: 1, ...more }, vertexShader: vertex, fragmentShader, side: THREE.DoubleSide });
  return { picture: material(fragment), then: material(fragment, { FILM: 1 }), shadow: material("void main(){ gl_FragColor=vec4(1.); }") };
}

export class Edges {
  constructor(walls, roofs, floor, materials) {
    this.walls = walls;
    this.roofs = roofs.map((roof) => {
      const [x, z] = [0, 2].map((k) => roof.points.reduce((sum, p) => sum + p[k], 0) / roof.points.length);
      return { roof, x, z, wide: Math.max(...roof.points.map((p) => Math.hypot(p[0] - x, p[2] - z))) };
    });
    this.floor = floor;
    this.known = new Map();
    this.done = new Set();
    this.doneThen = new Set();
    Object.assign(this, materials);
    this.group = new THREE.Group();
    this.casters = [];
    this.kits = {};
    for (const [name, [cut, more]] of Object.entries(CUTS)) {
      const { position, normal, index } = drawnOut(cut, more);
      const g = new THREE.InstancedBufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
      g.setIndex(index);
      const mesh = Object.assign(new THREE.Mesh(g, this.picture), { frustumCulled: false });
      mesh.userData.shadow = this.shadow;
      mesh.layers.enable(1);
      this.group.add(mesh);
      this.casters.push(mesh);
      this.kits[name] = { mesh, near: [], room: 0 };
    }
    this.at = new THREE.Vector3(1e9, 0, 0);
  }
  /** Goes to the evening the sea came, or back. */
  young(on) {
    this.film = on;
    for (const { mesh } of Object.values(this.kits)) mesh.material = on ? this.then : this.picture;
    this.at.setX(1e9);
  }
  put(name, x, y, z, seed, ax, ay, az, long, ox, oy, oz, loose, high, deep, stuff, s) {
    (this.bed[name] ??= []).push(x, y, z, seed, ax, ay, az, long, ox, oy, oz, this.film ? loose * 0.12 : loose, high, deep, stuff, s);
  }
  /** Takes the pieces of one wall or roof. They are worked out once, when the player first comes near. */
  take(one, what, make) {
    if (this.film) what += " then";
    if (!this.known.has(one)) this.known.set(one, {});
    const known = this.known.get(one);
    if (!known[what]) {
      this.bed = {};
      make();
      known[what] = Object.entries(this.bed).map(([name, list]) => [this.kits[name], new Float32Array(list)]);
    }
    for (const [kit, list] of known[what]) kit.near.push(list);
  }
  /** Pieces along a wall. `free` says where there is something else already. */
  along(wall, name, y, { long = 1.2, lost = 0.12, loose = 0.012, free, stuff = STUFF.stone } = {}) {
    const { x, z, tx, tz, nx, nz, L, part, s, up } = wall;
    const n = Math.max(1, Math.round(L / long));
    for (let k = 0; k < n; k++) {
      const seed = chance(part, k, y, name.length);
      const [a, b] = [(k / n) * L, ((k + 1) / n) * L];
      if ((seed < lost && !this.film) || free?.(a, b)) continue;
      this.put(name, x + tx * (a + 0.004), y + up, z + tz * (a + 0.004), fract(seed * 7.7), tx, 0, tz, b - a - 0.008, nx, 0, nz, loose, 1, 1, stuff, s);
    }
  }
  dressWall(wall) {
    // Before the sea came every house was as high as it had been built.
    if (this.film) wall = { ...wall, cut: 9999, decay: 0 };
    const { L, fh, high, s, part, decay, cut, tall, holy, gable, shop, count, door, top, x, z, tx, tz, nx, nz, up } = wall;
    if (gable || holy || tall > 0.5) return;
    const whole = cut > 9000;
    const lost = 0.05 + decay * 0.22;
    // A flat roof has a wall around it that reaches a little higher.
    const flat = top > high + 0.3;
    const cw = count ? L / count : L;
    const free = door < 0 ? null : (a, b) => b > (door + 0.5) * cw - 0.66 && a < (door + 0.5) * cw + 0.66;
    if (whole && L > 1.2) {
      this.along(wall, "cornice", (flat ? top - up - 0.36 : high - 0.33) , { lost });
      if (flat) this.along(wall, "coping", top - up, { long: 0.9, lost: lost * 0.8, loose: 0.02 });
    }
    if (bandOf(wall)) this.along(wall, "band", fh - 0.06, { lost });
    if (fract(s * 43) > 0.3 && !shop) this.along(wall, "plinth", 0, { long: 1.5, lost: lost * 0.7, free });
    if (fract(s * 47) < 0.35 && L > 3)
      for (let k = 0, y = 0.5; y < Math.min(high - 0.5, cut - 1.2); y += 0.34, k++)
        for (const end of [0, 1]) {
          const seed = chance(part, k, end, 3);
          if (seed < lost * 0.7 && !this.film) continue;
          const wide = k % 2 ? 0.3 : 0.46;
          const a = end ? L - wide : 0;
          this.put("block", x + tx * a, y + up + 0.006, z + tz * a, seed, tx, 0, tz, wide, nx, 0, nz, 0, 0.328, 1, STUFF.stone, s);
        }
    // Rain ran down here.
    if (chance(part, 5) < 0.4 && L > 3 && whole) {
      const a = chance(part, 6) < 0.5 ? 0.22 : L - 0.22;
      const [px, pz] = [x + tx * a + nx * 0.12, z + tz * a + nz * 0.12];
      for (let y = 0.1, k = 0; y < high - 0.4; y += 1.25, k++) {
        const seed = chance(part, k, 11);
        if (seed < 0.14 + decay * 0.2 && !this.film) continue;
        this.put("pipe", px, y + up, pz, seed, 0, 1, 0, Math.min(1.25, high - 0.35 - y), nx, 0, nz, 0.05, 1, 1, STUFF.iron, s);
        this.put("beam", px - tx * 0.07 - nx * 0.05, y + up + 0.7, pz - tz * 0.07 - nz * 0.05, seed, tx, 0, tz, 0.14, nx, 0, nz, 0, 0.035, 0.12, STUFF.iron, s);
      }
    }
  }
  /** What fell down lies at the foot of the wall: bricks, tiles, stones, and planks. */
  fallen({ L, high, cut, decay, part, s, x, z, tx, tz, nx, nz, gable }) {
    if (gable) return;
    const broken = cut < 9000;
    const n = Math.min(60, Math.round(L * (0.35 + decay * 1.5) * (broken ? 2.6 : 1)));
    // Most of it lies in a few heaps.
    for (let k = 0; k < n; k++) {
      const [r1, r2, r3, r4] = [chance(part, k, 201), chance(part, k, 202), chance(part, k, 203), chance(part, k, 204)];
      const heap = Math.floor(r1 * Math.max(1, L / 4));
      const a = Math.max(0.1, Math.min(L - 0.1, r4 < 0.65 ? (chance(part, heap, 205) + (r2 - 0.5) * 0.32) * L : r2 * L));
      const out = 0.12 + (r4 < 0.65 ? 0.9 : 2.4) * r3 * r3 + 0.25 * r4;
      const [px, pz] = [x + tx * a + nx * out, z + tz * a + nz * out];
      const [w, tilt] = [r1 * 97, (r2 - 0.5) * 0.7];
      const sort = chance(part, k, 206);
      const [long, wide, thick, stuff] = sort < 0.4 ? [0.24, 0.115, 0.07, STUFF.clay] : sort < 0.72 ? [0.2 + r1 * 0.17, 0.21, 0.018, STUFF.clay] : sort < 0.88 ? [0.14 + r3 * 0.34, 0.12 + r2 * 0.24, 0.022, STUFF.stone] : [0.6 + r2 * 1.5, 0.14, 0.03, STUFF.wood];
      const lean = stuff === STUFF.wood ? tilt * 0.35 : tilt;
      this.put("beam", px, this.floor(px, pz) + thick * (0.15 + 0.4 * r4) + Math.max(0, 0.13 - out * 0.12) * r3, pz, r1, Math.cos(w) * Math.cos(lean), Math.sin(lean), Math.sin(w) * Math.cos(lean), long, (r3 - 0.5) * 0.8, 1, (r4 - 0.5) * 0.8, 0, wide, thick, stuff, s);
    }
  }
  /** The way right and the way up on a roof, and any place on it. */
  faceOf({ points, nx, ny, nz }) {
    const [p0, p1, p2] = points;
    const [u1, v1, u2, v2] = [p1[3] - p0[3], p1[4] - p0[4], p2[3] - p0[3], p2[4] - p0[4]];
    const det = u1 * v2 - u2 * v1;
    if (Math.abs(det) < 1e-4) return null;
    const right = [0, 1, 2].map((k) => ((p1[k] - p0[k]) * v2 - (p2[k] - p0[k]) * v1) / det);
    const rise = [0, 1, 2].map((k) => ((p2[k] - p0[k]) * u1 - (p1[k] - p0[k]) * u2) / det);
    const place = (u, v, out = 0) => [0, 1, 2].map((k) => p0[k] + right[k] * (u - p0[3]) + rise[k] * (v - p0[4]) + [nx, ny, nz][k] * out);
    return { right, rise, place };
  }
  dressRoof(roof) {
    const { film } = this;
    const { points, nx, ny, nz, s, decay } = roof;
    const done = film ? this.doneThen : this.done;
    const face = this.faceOf(roof);
    if (!face) return;
    const { right, rise } = face;
    for (const { a, b, kind } of edgesOf(roof)) {
      if (!kind) continue;
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const L = Math.hypot(...d);
      if (L < 0.3) continue;
      const [dx, dy, dz] = d.map((v) => v / L);
      const key = [a[0] + b[0], a[1] + b[1], a[2] + b[2]].map((v) => Math.round(v * 5)).join();
      if (kind === "ridge" || kind === "hip") {
        if (done.has(key)) continue;
        done.add(key);
        const n = Math.max(1, Math.round(L / 0.42));
        for (let k = 0; k < n; k++) {
          const seed = chance(s, k, a[0], a[2]);
          if (seed < 0.06 + decay * 0.35 && !film) continue;
          const t = (k / n) * L;
          this.put("ridge", a[0] + dx * t, a[1] + dy * t - 0.035, a[2] + dz * t, fract(seed * 7.7), dx, dy, dz, (L / n) * 1.12, 0, 1, 0, 0.05, 1, 1, STUFF.clay, s);
        }
      } else if (kind === "verge") {
        const n = Math.max(1, Math.round(L / 1.9));
        const side = Math.sign((a[3] + b[3]) / 2 - points.reduce((sum, p) => sum + p[3], 0) / points.length) || 1;
        for (let k = 0; k < n; k++) {
          const seed = chance(s, k, a[0] + 3, a[2]);
          if (seed < 0.08 + decay * 0.2 && !film) continue;
          const t = (k / n) * L;
          this.put("beam", a[0] + dx * t - nx * 0.09, a[1] + dy * t - ny * 0.09, a[2] + dz * t - nz * 0.09, seed, dx, dy, dz, L / n - 0.01, right[0] * side, right[1] * side, right[2] * side, 0.01, 0.2, 0.035, STUFF.wood, s);
        }
      } else {
        // The way out from the house, level.
        const h = Math.hypot(rise[0], rise[2]) || 1;
        const [ox, oz] = [-rise[0] / h, -rise[2] / h];
        const n = Math.max(1, Math.round(L / 2.2));
        for (let k = 0; k < n; k++) {
          const seed = chance(s, k, a[0] + 9, a[2]);
          const t = (k / n) * L;
          const at = [a[0] + dx * t, a[1] - 0.02, a[2] + dz * t];
          if (seed > 0.16 + decay * 0.35 || film) this.put("gutter", at[0] + ox * 0.075, at[1] - 0.03, at[2] + oz * 0.075, seed, dx, 0, dz, L / n - 0.01, ox, 0, oz, 0.03, 1, 1, STUFF.iron, s);
          if (seed > 0.05 + decay * 0.12 || film) this.put("beam", at[0] - ox * 0.02, at[1] - 0.09, at[2] - oz * 0.02, fract(seed * 3.3), dx, 0, dz, L / n - 0.006, ox, 0, oz, 0.008, 0.17, 0.03, STUFF.wood, s);
        }
      }
    }
  }
  /** Rafters, and laths across them. */
  layBeams(roof) {
    const { points, nx, ny, nz, s, decay } = roof;
    const face = this.faceOf(roof);
    if (!face) return;
    const { right, rise, place } = face;
    const [us, vs] = [points.map((p) => p[3]), points.map((p) => p[4])];
    const [u0, u9, v9] = [Math.min(...us), Math.max(...us), Math.max(...vs)];
    const cross = (at, axis) => {
      const hits = [];
      for (let i = 0; i < points.length; i++) {
        const [a, b] = [points[i], points[(i + 1) % points.length]];
        const [pa, pb] = [a[3 + axis], b[3 + axis]];
        if (pa > at === pb > at) continue;
        hits.push(a[4 - axis] + ((b[4 - axis] - a[4 - axis]) * (at - pa)) / (pb - pa));
      }
      return hits.sort((x, y) => x - y);
    };
    for (let u = (Math.floor(u0 / 0.74) + 0.5) * 0.74; u < u9; u += 0.74) {
      const hits = cross(u, 0);
      if (hits.length < 2 || hits[1] - hits[0] < 0.2) continue;
      const from = place(u, hits[0] + 0.02, -0.1);
      this.put("beam", ...from, chance(s, u), ...rise, hits[1] - hits[0] - 0.04, -nx, -ny, -nz, 0.006, 0.09, 0.15, STUFF.wood, s);
    }
    if (decay < 0.3) return;
    for (let row = Math.floor(0.02 / 0.34); (row + 0.07) * 0.34 < v9; row++) {
      const v = (row + 0.066) * 0.34;
      const hits = cross(v, 1);
      if (hits.length < 2) continue;
      for (let u = hits[0]; u < hits[1] - 0.1; u += 1.9) {
        const seed = chance(s, row, u);
        if (seed < 0.3) continue;
        const long = Math.min(1.9, hits[1] - u);
        this.put("beam", ...place(u, v, -0.022), seed, ...right, long, nx, ny, nz, 0.02, 0.045, 0.028, STUFF.wood, s);
      }
    }
  }
  /** Finds the edges around a place. */
  find(p) {
    this.at.copy(p);
    const reach = REACH * lights.uReach.value;
    crafted.value.set(p.x, p.z, this.film ? 0 : BEAMS - 6, 0);
    for (const kit of Object.values(this.kits)) kit.near = [];
    for (const wall of this.walls) {
      const along = Math.max(0, Math.min(wall.L, (p.x - wall.x) * wall.tx + (p.z - wall.z) * wall.tz));
      if ((wall.x + wall.tx * along - p.x) ** 2 + (wall.z + wall.tz * along - p.z) ** 2 > reach * reach) continue;
      this.take(wall, "edges", () => this.dressWall(wall));
      if ((wall.x + wall.tx * along - p.x) ** 2 + (wall.z + wall.tz * along - p.z) ** 2 < BEAMS * BEAMS && !this.film) this.take(wall, "fallen", () => this.fallen(wall));
    }
    for (const { roof, x, z, wide } of this.roofs) {
      let far = Math.hypot(x - p.x, z - p.z);
      if (far - wide > reach) continue;
      for (const [a, , b] of roof.points) far = Math.min(far, Math.hypot(a - p.x, b - p.z));
      if (far < reach) this.take(roof, "edges", () => this.dressRoof(roof));
      if (far < BEAMS + 4 && !this.film) this.take(roof, "beams", () => this.layBeams(roof));
    }
  }
  /** Builds those that can be seen. */
  update(p, sight) {
    const moved = Math.hypot(p.x - this.at.x, p.z - this.at.z) > 5;
    if (moved) this.find(p);
    else if (sight.version === this.version) return false;
    this.version = sight.version;
    for (const kit of Object.values(this.kits)) {
      const { mesh, near } = kit;
      const g = mesh.geometry;
      const all = near.reduce((sum, list) => sum + list.length / 16, 0);
      if (all > kit.room) {
        kit.room = Math.ceil(all * 1.4) + 64;
        kit.data = new THREE.InstancedInterleavedBuffer(new Float32Array(kit.room * 16), 16).setUsage(THREE.DynamicDrawUsage);
        g.dispose();
        ["iFrom", "iAxis", "iOut", "iSize"].forEach((name, k) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(kit.data, 4, k * 4)));
      }
      let count = 0;
      for (const list of near) for (let i = 0; i < list.length; i += 16) {
        const half = list[i + 7] / 2;
        if (!sight.sees(list[i] + list[i + 4] * half, list[i + 1] + list[i + 5] * half, list[i + 2] + list[i + 6] * half, half + 0.5)) continue;
        kit.data.array.set(list.subarray(i, i + 16), count++ * 16);
      }
      mesh.visible = count > 0;
      if (count) {
        kit.data.clearUpdateRanges();
        kit.data.addUpdateRange(0, count * 16);
        kit.data.needsUpdate = true;
      }
      g.instanceCount = count;
    }
    return true;
  }
  dispose() {
    for (const { mesh } of Object.values(this.kits)) mesh.geometry.dispose();
    crafted.value.set(0, 0, 0, 0);
  }
}
