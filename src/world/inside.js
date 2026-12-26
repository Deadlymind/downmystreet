// Puts the rooms of your house on screen: walls, furniture, the front door, and everything that moves in there.
import * as THREE from "../../vendor/three.module.min.js";
import { flatShadow, here, roomGlsl, roomMaterial, skyGlsl } from "../render/roomlight.js";
import { shared, uniformsWith, waterGlsl } from "../render/water.js";
import { FrontDoor, Hose, LastAir, TinBox } from "./doorway.js";
import { Lodgers } from "./lodgers.js";
import { paintSheet } from "./pictures.js";

export const wallVertex = /* glsl */ `
attribute vec4 aFace; attribute vec3 aTone, aInk;
varying vec3 vPos, vNor, vTone, vInk; varying vec2 vUv; varying vec4 vFace;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=normalize(mat3(modelMatrix)*normal); vUv=uv; vFace=aFace; vTone=aTone; vInk=aInk; gl_Position=projectionMatrix*viewMatrix*w; }`;

/** The papers on the walls: a colour, printed with what each room has. */
export const paperGlsl = /* glsl */ `
/** Rows of fans, like waves on an old print. Gives how far a point is from the foot of its fan. */
float fans(vec2 p){
  float low=ceil((p.y-.5)*4.), d=.5;
  for(int k=0;k<3;k++){ float j=low+float(k), o=.5*mod(j,2.); d=length(p-vec2(floor(p.x-o+.5)+o,j*.25)); if(d<.5) break; }
  return d;
}
/** Flowers in the hall. */
float flowers(vec2 p){
  p*=vec2(2.7,1.95); p.x+=.5*mod(floor(p.y),2.); vec2 c=fract(p)-.5; c.x=abs(c.x);
  float a=length(c*vec2(2.2,1.1)-vec2(0.,.07))-.17; a=max(a,-(length(c*vec2(3.4,1.7)-vec2(0.,.12))-.12));
  a=min(a,length(mat2(.8,.6,-.6,.8)*(c-vec2(.19,-.10))*vec2(1.,2.5))-.10); a=min(a,length(mat2(.7,-.7,.7,.7)*(c-vec2(.17,.17))*vec2(1.,2.7))-.09);
  a=min(a,length(c-vec2(0.,-.24))-.035); a=min(a,length(mat2(.5,.86,-.86,.5)*(c-vec2(.10,-.31))*vec2(1.,2.6))-.08);
  a=min(a,length(c-vec2(.5,.5))-.045); return a;
}
void printed(inout vec3 c,inout float gloss,vec2 p,float pattern,vec3 ink,float aa){
  if(pattern<1.5){ float d=flowers(p); c=mix(c,ink,smoothstep(aa*2.7,-aa*2.7,d)*.72); gloss=.10; }
  else if(pattern<2.5){ float d=fans(p*vec2(3.1,3.1)); float r=abs(fract(d*8.2+.34)-.5)/8.2; c=mix(c*(.78+.5*d),ink,smoothstep(.013+aa*2.,.013-aa*2.,r)*.8); gloss=.14; }
  else if(pattern<3.5){
    vec2 q=p/.34; float row=floor(q.y); q.x+=.5*mod(row,2.); vec2 id=vec2(floor(q.x),row); q=fract(q)-.5; float h=hash2(id+7.);
    float s=h<.72?star(q,.11+.05*h):min(length(q-vec2(-.07,0.))-.075,min(length(q-vec2(.05,.03))-.095,length(q-vec2(.16,-.01))-.065));
    c=mix(c,h<.72?ink:vec3(.55,.66,.80),smoothstep(aa*3.,-aa*3.,s));
    c=mix(c,vec3(.72,.66,.50),step(p.y,1.02)*step(1.0,p.y)); c=mix(c,vec3(.12,.23,.42),step(p.y,1.0)*(.3+.7*step(.5,fract(p.x*6.))));
  }
  else { vec2 q=p/.19; q=mat2(.7071,.7071,-.7071,.7071)*q; vec2 f=abs(fract(q)-.5); float d=min(f.x,f.y); c=mix(c,ink,smoothstep(.05+aa*5.,.05-aa*5.,d)*.55); vec2 r=fract(q+.5)-.5; float a=atan(r.x,r.y); c=mix(c,vec3(.58,.16,.09),smoothstep(aa*5.,-aa*5.,length(r)-.15*(.72+.28*cos(a*5.)))); c=mix(c,vec3(.88,.80,.55),smoothstep(aa*5.,-aa*5.,length(r)-.05)); }
}`;

const wallFragment = /* glsl */ `
${waterGlsl}
${roomGlsl}
${skyGlsl}
varying vec3 vPos, vNor, vTone, vInk; varying vec2 vUv; varying vec4 vFace;
${paperGlsl}
void main(){
  vec3 n=normalize(vNor), m=toHouse(n); vec2 p=vUv, size=vFace.zw; float kind=vFace.x, pattern=vFace.y;
  float lod=max(length(dFdx(p)),length(dFdy(p))), aa=lod*.7+.0006;
  vec4 g=noise4(p*7.3+vFace.zw*13.+pattern*5.), w=noise4(p*1.35+vFace.wz*7.);
  vec3 c=vTone; float gloss=.05, glow=0.; vec2 tilt=vec2(0.); float wear=1.;
  bool wall=abs(m.y)<.5; vec2 rim=min(p,size-p); float corner=1.;
  if(min(size.x,size.y)>.6) corner=mix(.52,1.,smoothstep(0.,.34,rim.x))*mix(.52,1.,smoothstep(0.,.34,rim.y));
  if(kind<.5){ // Wallpaper.
    printed(c,gloss,p,pattern,vInk,aa);
    // It came off in places; behind it are the older papers, and the plaster.
    float off=w.r*.72+g.r*.28+smoothstep(1.4,0.,p.y)*.05; float torn=smoothstep(.655,.668,off), last=smoothstep(.70,.715,off+g.g*.03);
    c=mix(c,mix(c.bgr*.7+vec3(.16,.13,.08),vec3(.46,.42,.33)*(.8+.35*g.b),last),torn); gloss*=1.-torn; tilt+=vec2(dFdx(off),dFdy(off))*0.; wear=1.-torn;
    if(pattern<1.5){ // Wooden panels below, in the hall.
      if(p.y<.94){
        float x=p.x/.46; vec2 e=min(vec2(fract(x),1.-fract(x))*.46,vec2(9.)); float inner=min(min(e.x-.055,p.y-.20),.80-p.y);
        c=vec3(.052,.105,.095)*(.85+.3*noise4(vec2(p.x*40.,p.y*3.)).r); gloss=.42; float groove=smoothstep(.014,.0,abs(inner))*step(-.02,inner); c*=1.-.5*groove; corner*=1.-.25*groove;
        if(p.y>.875){ c=vec3(.40,.25,.11)*(.8+.3*g.r); gloss=.6; tilt.y+=(p.y-.907)*9.; } torn=0.;
      }
    }
    if(p.y<.115){ c=mix(vec3(.58,.52,.40),vec3(.50,.45,.34),g.r); if(pattern<1.5) c=vec3(.040,.080,.072); gloss=.36; tilt.y+=smoothstep(.09,.115,p.y)*.9; }
    float top=size.y-p.y; if(top<.055){ c=vec3(.62,.56,.44)*(.85+.3*g.r); tilt.y-=(top-.027)*14.; gloss=.2; }
  } else if(kind<1.5){ // Boards on the floor.
    float x=p.x/.135, id=floor(x), f=fract(x); float shift=hash1(id)*2.3, y=(p.y+shift)/2.3; float board=hash2(vec2(id,floor(y))); float ends=min(fract(y),1.-fract(y))*2.3;
    float gap=smoothstep(.030+aa*4.,.012,min(f,1.-f))+smoothstep(.006+aa,.002,ends); vec4 v=noise4(vec2(p.x*26.+board*90.,p.y*1.6));
    c*=.62+.55*board+.32*(v.r-.5); c*=1.-.8*min(gap,1.); gloss=.34*(1.-gap); tilt.x+=(v.g-.5)*.12;
    float sand=smoothstep(.54,.78,w.g*.66+g.g*.34); c=mix(c,vec3(.34,.33,.25)*(.75+.5*g.r),sand*.74); gloss*=1.-sand;
  } else if(kind<2.5){ // Ceiling.
    c*=.86+.22*g.r; float stain=smoothstep(.52,.75,w.b); c=mix(c,vec3(.36,.33,.22),stain*.4); float e=min(rim.x,rim.y); c*=1.-.35*smoothstep(.012,.0,abs(e-.12))-.25*smoothstep(.010,.0,abs(e-.16)); float crack=smoothstep(.02,.0,abs(noise4(p*1.1+3.).r-.5)); c*=1.-.45*crack*smoothstep(.4,.6,w.r);
  } else if(kind<3.5){ // Tiles.
    float splash=step(1.5,pattern); float high=mix(1.62,1.50,splash);
    if(p.y>high){ c=mix(vec3(.42,.60,.66),vec3(.75,.55,.13),splash)*(.85+.25*g.r); float off=smoothstep(.62,.64,w.r*.7+g.r*.3); c=mix(c,vec3(.47,.43,.34),off); gloss=.08; }
    else {
      float s=mix(.15,.125,splash); vec2 q=p/s; vec2 id=floor(q), f=fract(q); vec2 e=min(f,1.-f)*s; float joint=smoothstep(.0045+aa,.002,min(e.x,e.y)); float h=hash2(id+pattern*17.);
      float band=step(high-s*1.001,p.y)+step(high-s*8.,p.y)*step(p.y,high-s*7.); vec2 k=abs(f-.5);
      if(splash>.5){ float check=mod(id.x+id.y,2.); c=mix(vTone,vInk,check*.9); if(check<.5&&h>.6){ float r=length(f-.5), a=atan(f.x-.5,f.y-.5); c=mix(c,vec3(.68,.24,.10),smoothstep(aa*9.,-aa*9.,r-.30*(.6+.4*cos(a*4.)))); } }
      else { c=mix(vTone,vInk,min(1.,band)); float inset=(k.x+k.y); c=mix(c,mix(vInk,vTone,min(1.,band)),smoothstep(aa*9.,-aa*9.,.86-inset)); if(band>.5) c=mix(c,vec3(.75,.62,.30),smoothstep(aa*9.,-aa*9.,k.x+k.y-.20)); }
      c*=.82+.28*h; tilt=(vec2(hash2(id+3.),hash2(id+9.))-.5)*.10; c=mix(c,vec3(.34,.33,.27),joint*.8); gloss=.85*(1.-joint); tilt+=(f-.5)*smoothstep(.02,.0,min(e.x,e.y))*.5;
      float gone=step(.955,h)*(1.-step(.5,band)); c=mix(c,vec3(.33,.30,.24)*(.7+.5*g.r),gone); gloss*=1.-gone;
    }
  } else if(kind<4.5){ // A floor of squares.
    float s=pattern<1.5?.30:.20; vec2 q=p/s; if(pattern>1.5) q=mat2(.7071,.7071,-.7071,.7071)*q; vec2 id=floor(q), f=fract(q); vec2 e=min(f,1.-f)*s; float joint=smoothstep(.004+aa,.0015,min(e.x,e.y));
    c=mix(vTone,vInk,mod(id.x+id.y,2.))*(.80+.32*hash2(id+3.))*(.86+.24*g.r); c=mix(c,vec3(.22,.20,.16),joint*.8); gloss=.5*(1.-joint); tilt=(vec2(hash2(id+31.),hash2(id+19.))-.5)*.05;
    float sand=smoothstep(.56,.80,w.g*.66+g.g*.34); c=mix(c,vec3(.34,.33,.25)*(.75+.5*g.r),sand*.72); gloss*=1.-sand;
  } else if(kind<5.5){ c*=.84+.26*g.r; gloss=.25; }
  else { // The night over the small room: stars that keep the light for a while.
    vec2 k=painted(p,size,aa); c=mix(c*(.75+.4*w.r),vec3(.64,.71,.47),k.x); glow=k.y;
  }
  // Weed likes what little day there is.
  if(wall&&kind<4.5){ float green=smoothstep(.60,.86,w.g*.55+g.g*.35+smoothstep(.9,0.,p.y)*.14); c=mix(c,vec3(.10,.16,.07)*(.6+.8*g.r),green*.62); gloss*=1.-green*.7; }
  vec3 T=abs(m.x)>.5?vec3(0.,0.,1.):vec3(1.,0.,0.), B=abs(m.y)>.5?vec3(0.,0.,1.):vec3(0.,1.,0.);
  vec3 bump=T*(tilt.x+(g.g-.5)*.10)+B*(tilt.y+(g.b-.5)*.10); m=normalize(m+bump);
  n=normalize(vec3(m.x*uHouse.z-m.z*uHouse.w,m.y,m.x*uHouse.w+m.z*uHouse.z));
  vec3 color=roomShine(c,n,vPos,gloss,0.,corner)+vec3(.34,.95,.52)*glow*uCharge*.62;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

export const artVertex = /* glsl */ `
attribute float aGloss; varying vec3 vPos, vNor; varying vec2 vUv; varying float vGloss;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=normalize(mat3(modelMatrix)*normal); vUv=uv; vGloss=aGloss; gl_Position=projectionMatrix*viewMatrix*w; }`;
const artFragment = /* glsl */ `
${waterGlsl}
${roomGlsl}
uniform sampler2D uSheet; varying vec3 vPos, vNor; varying vec2 vUv; varying float vGloss;
void main(){
  vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n;
  vec3 c=texture2D(uSheet,vUv).rgb; vec4 g=noise4(vPos.xz*7.+vPos.y*3.); float gloss=vGloss;
  float sand=smoothstep(.55,.80,g.g*.7+n.y*.12)*step(.5,n.y); c=mix(c*(.86+.25*g.r),vec3(.35,.34,.26)*(.75+.5*g.r),sand*.6); gloss*=1.-sand;
  n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*.05);
  gl_FragColor=vec4(submerge(roomShine(c,n,vPos,gloss,.12,1.),vPos),1.);
}`;

const geometryOf = ({ position, normal, index }, more) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
  for (const [name, [list, size]] of Object.entries(more)) g.setAttribute(name, new THREE.BufferAttribute(list, size));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  g.computeBoundingSphere();
  return g;
};

/** The first rooms keep their shaders for all the next ones, or the browser would build them again for every town. */
let first = null;

export class Inside {
  /** Builds the rooms in small steps, so the picture on the screen never waits for them. */
  static async build(plan, fit, rest) {
    const sheet = paintSheet(document.createElement("canvas"));
    await rest();
    const lodgers = new Lodgers(plan, roomMaterial);
    await rest();
    return new Inside(plan, fit, { sheet, lodgers });
  }

  constructor(plan, fit, made = {}) {
    first ??= this;
    this.plan = plan;
    this.group = new THREE.Group();
    this.casters = [];
    const { front, light, shell } = plan;
    this.group.position.set(front.x, 0, front.z);
    this.group.rotation.y = Math.atan2(-front.tz, front.tx);

    const net = (data, format) => {
      const t = new THREE.Data3DTexture(data, ...light.size);
      t.format = format;
      t.type = THREE.UnsignedByteType;
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.unpackAlignment = 1;
      t.needsUpdate = true;
      return t;
    };
    this.way = net(light.way, THREE.RGBAFormat);
    this.open = net(light.near, THREE.RedFormat);

    const add = (geometry, { picture, shadow }) => {
      const mesh = new THREE.Mesh(geometry, picture);
      mesh.frustumCulled = false;
      if (shadow) {
        mesh.userData.shadow = shadow;
        // The lamp has a list of its own for the rooms: none of the town may throw a shadow in here.
        mesh.layers.enable(2);
        this.casters.push(mesh);
      }
      this.group.add(mesh);
      return mesh;
    };
    const uniforms = uniformsWith(here);
    const walls = {
      picture: new THREE.ShaderMaterial({ uniforms, vertexShader: wallVertex, fragmentShader: wallFragment }),
      shadow: new THREE.ShaderMaterial({ uniforms, vertexShader: wallVertex, fragmentShader: flatShadow, side: THREE.DoubleSide }),
    };
    walls.picture.userData.room = "wall";
    this.walls = add(geometryOf(shell, { uv: [shell.uv, 2], aFace: [shell.face, 4], aTone: [shell.tone, 3], aInk: [shell.ink, 3] }), walls);
    const things = (one) => geometryOf(one, { aColor: [one.color, 3], aMat: [one.mat, 4], aSway: [one.sway, 1], aOwn: [one.own, 4] });
    this.hard = add(things(fit.hard), roomMaterial({ thin: false }));
    this.soft = add(things(fit.soft), roomMaterial());

    const sheet = new THREE.CanvasTexture(made.sheet ?? paintSheet(document.createElement("canvas")));
    sheet.colorSpace = THREE.SRGBColorSpace;
    sheet.anisotropy = 4;
    const flat = { picture: new THREE.ShaderMaterial({ uniforms: uniformsWith({ ...here, uSheet: { value: sheet } }), vertexShader: artVertex, fragmentShader: artFragment, side: THREE.DoubleSide }) };
    flat.picture.userData.room = "art";
    this.art = add(geometryOf(fit.art, { uv: [fit.art.uv, 2], aGloss: [fit.art.gloss, 1] }), flat);
    this.sheet = sheet;

    this.lodgers = made.lodgers ?? new Lodgers(plan, roomMaterial);
    this.door = new FrontDoor(plan);
    this.air = new LastAir(plan);
    this.hose = new Hose();
    this.tin = new TinBox(plan);
    this.group.add(this.lodgers.group, this.door.group, this.air.group, this.hose.mesh, this.tin.group, this.tin.paper);
    // The rooms come before the town, which lies behind their walls: so nobody paints a street that cannot be seen.
    this.group.traverse((mesh) => mesh.isMesh && !mesh.material.transparent && (mesh.renderOrder = -21));
    this.hard.renderOrder = -22;
    this.walls.renderOrder = -20;
    this.casters.push(...this.lodgers.casters, this.door.mesh, this.hose.mesh, this.tin.body, this.tin.lid);
    // Nobody can swim through a door that stands open, either.
    const { door, side } = plan;
    const leaf = [door.w / 2 - 0.02, door.w / 2 + 0.2].map((x) => x * side).sort((a, b) => a - b);
    this.solids = [...plan.solids.map(({ box }) => box), [leaf[0], 0, 0.06, leaf[1], door.h, door.w]];
    this.eye = new THREE.Vector3();
    this.spot = { on: false, at: new THREE.Vector3() };
  }

  /** How far one can see from a place in the house, along a direction. */
  look(p, d, limit = 20) {
    let far = limit;
    for (const b of this.solids) {
      let [from, to] = [0, far];
      for (let a = 0; a < 3 && from < to; a++) {
        const [at, way] = a === 0 ? [p.x, d.x] : a === 1 ? [p.y, d.y] : [p.z, d.z];
        if (Math.abs(way) < 1e-7) {
          if (at < b[a] || at > b[a + 3]) from = Infinity;
          continue;
        }
        const [one, two] = [(b[a] - at) / way, (b[a + 3] - at) / way];
        from = Math.max(from, Math.min(one, two));
        to = Math.min(to, Math.max(one, two));
      }
      if (from < to && from > 0) far = from;
    }
    return far;
  }

  /** Keeps something round out of walls and furniture. Gives how hard it was pushed. */
  push(p, r) {
    let hard = 0;
    for (const b of this.solids) {
      const [x, y, z] = [Math.max(b[0], Math.min(b[3], p.x)), Math.max(b[1], Math.min(b[4], p.y)), Math.max(b[2], Math.min(b[5], p.z))];
      const [dx, dy, dz] = [p.x - x, p.y - y, p.z - z];
      const far2 = dx * dx + dy * dy + dz * dz;
      if (far2 >= r * r) continue;
      if (far2 > 1e-10) {
        const far = Math.sqrt(far2);
        const k = (r - far) / far;
        p.x += dx * k;
        p.y += dy * k;
        p.z += dz * k;
        hard = Math.max(hard, r - far);
        continue;
      }
      // Its middle is inside: out through the nearest side.
      const outs = [p.x - b[0], b[3] - p.x, p.y - b[1], b[4] - p.y, p.z - b[2], b[5] - p.z];
      const i = outs.indexOf(Math.min(...outs));
      const by = outs[i] + r;
      if (i < 2) p.x += i ? by : -by;
      else if (i < 4) p.y += i === 3 ? by : -by;
      else p.z += i === 5 ? by : -by;
      hard = Math.max(hard, by);
    }
    return hard;
  }

  /** The room a place is in, or null. */
  roomAt(p) {
    return this.plan.rooms.find(({ box: b }) => p.x >= b[0] && p.x <= b[3] && p.y >= b[1] - 0.3 && p.y <= b[4] && p.z >= b[2] && p.z <= b[5]) ?? null;
  }

  /** `eye` and `spot` (where the lamp falls, or null) are places in the town. */
  update(dt, time, eye, spot) {
    this.toHouse(eye, this.eye);
    this.spot.on = !!spot;
    if (spot) this.toHouse(spot, this.spot.at);
    this.group.updateMatrixWorld();
    this.lodgers.update(dt, time, this.eye, this.spot);
    this.air.update(dt);
    // The stars under the ceiling of the small room keep the light of your lamp for a while.
    const { size, side } = this.plan;
    const near = ({ x, y, z }) => x * side > size.k && y > size.U && z < size.deep.child;
    const lit = this.spot.on && near(this.eye) && near(this.spot.at) && this.spot.at.y > size.U + 1;
    here.uCharge.value = Math.max(0, Math.min(1, here.uCharge.value + dt * (lit ? 0.42 : -0.014)));
    const above = near(this.eye) ? (this.eye.y - size.level) / 0.05 : 0;
    here.uAir.value = Math.max(0, Math.min(1, above));
  }

  /** Tells the shaders about these rooms. There is only one house at a time. */
  enter() {
    const { front, light, windows, size, side } = this.plan;
    shared.uHouse.value.set(front.x, front.z, front.tx, front.tz);
    here.uWay.value = this.way;
    here.uAiry.value = this.open;
    here.uNetFrom.value.set(...light.from);
    here.uNetSize.value.set(...light.size);
    here.uNetCell.value = light.cell;
    here.uHole.value.forEach((hole, i) => {
      const one = windows[i];
      if (one) hole.set(one.x, one.y, one.w / 2, one.h / 2);
      else hole.set(0, 0, 0, 0);
    });
    const [a, b] = [size.k * side, size.R * side];
    here.uLit.value.set(Math.min(a, b) - 0.02, Math.max(a, b) + 0.02, size.H + 0.02, size.deep.living + 0.02);
    here.uWall.value = size.h + 0.06;
    here.uLevel.value = size.level;
  }

  /** From the measures of the house into those of the town, and back. */
  toTown(x, y, z, into = new THREE.Vector3()) {
    const { x: ox, z: oz, tx, tz } = this.plan.front;
    return into.set(ox + tx * x - tz * z, y, oz + tz * x + tx * z);
  }
  toHouse(p, into = new THREE.Vector3()) {
    const { x: ox, z: oz, tx, tz } = this.plan.front;
    const [dx, dz] = [p.x - ox, p.z - oz];
    return into.set(dx * tx + dz * tz, p.y, dz * tx - dx * tz);
  }

  dispose() {
    this.group.traverse((mesh) => {
      mesh.geometry?.dispose();
      if (first === this) return;
      mesh.material?.dispose();
      mesh.userData.shadow?.dispose();
    });
    for (const one of [this.way, this.open, this.sheet, this.tin.image.value]) one?.dispose();
    this.art.material.uniforms.uSheet.value = this.tin.image.value = null;
  }
}
