// What opens, floats and follows you in your house: the front door, the last air under the ceiling of the small room,
// the one window that kept it in, and the hose that leads back to the boat. All in the measures of the house.
import * as THREE from "../../vendor/three.module.min.js";
import { here, roomGlsl, roomMaterial, skyGlsl } from "../render/roomlight.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { Thing, tinBox } from "./furniture.js";
import { FRONT } from "./rooms.js";

const fract = (v) => v - Math.floor(v);

/** The front door: the same planks in the same colour as in the picture of the house from outside. */
export class FrontDoor {
  constructor({ door, side, front }) {
    const s = new Thing();
    const [w, h] = [door.w - 0.1, door.h - 0.07];
    const k = fract(front.s * 29);
    // It was blue on the evening the sea came, and it still is.
    const paint = [0.05, 0.14, 0.36];
    const [brass, iron] = ["#c4923a", "#1c2022"];
    // It hangs on the side of the living room and reaches from there across the opening. Its outside looks along −z.
    const planks = Math.max(3, Math.round(w / 0.2));
    for (let i = 0; i < planks; i++) {
      const tone = paint.map((v) => v * (0.86 + 0.24 * fract(i * 0.618 + k)));
      s.block(w / planks - 0.008, h, 0.032, tone, { gloss: 0.3, at: [-((i + 0.5) * w) / planks, h / 2 + 0.03, 0.02] }, 0.007);
    }
    s.block(w - 0.01, h - 0.01, 0.01, paint.map((v) => v * 0.25), { at: [-w / 2, h / 2 + 0.03, 0.02] }, 0.003);
    // On the inside two boards hold them together, and one leans.
    const back = paint.map((v) => v * 1.12);
    for (const y of [0.32, h - 0.3]) s.block(w - 0.08, 0.14, 0.024, back, { gloss: 0.3, at: [-w / 2, y, 0.046] }, 0.008);
    const [lean, long] = [Math.atan2(h - 0.76, w - 0.2), Math.hypot(h - 0.76, w - 0.2)];
    s.block(long, 0.12, 0.022, back, { gloss: 0.3, at: [-w / 2, h / 2 + 0.01, 0.045], turn: [0, 0, -lean] }, 0.008);
    for (const y of [0.32, h - 0.3]) s.block(0.42, 0.045, 0.01, iron, { gloss: 0.4, at: [-0.22, y, 0.001] }, 0.004).tube(0.016, 0.016, 0.1, iron, { gloss: 0.4, at: [0, y, 0.004] }, 10);
    s.ball(0.034, brass, { gloss: 1, at: [-w + 0.09, 1.02, -0.05] }, 16, 12).tube(0.012, 0.012, 0.06, brass, { gloss: 1, at: [-w + 0.09, 1.02, -0.02], turn: [Math.PI / 2, 0, 0] }, 10).tube(0.04, 0.04, 0.008, brass, { gloss: 1, at: [-w + 0.09, 1.02, 0.002], turn: [Math.PI / 2, 0, 0] }, 20);
    s.ball(0.03, brass, { gloss: 1, at: [-w + 0.09, 1.02, 0.09] }, 16, 12).tube(0.011, 0.011, 0.06, brass, { gloss: 1, at: [-w + 0.09, 1.02, 0.06], turn: [Math.PI / 2, 0, 0] }, 10);
    s.block(0.27, 0.06, 0.012, brass, { gloss: 1, at: [-w / 2, 1.0, 0] }, 0.006).block(0.2, 0.022, 0.006, "#0b0a08", { at: [-w / 2, 0.997, -0.007] }, 0.002);
    const { picture, shadow } = roomMaterial({ dust: 0.6 });
    this.mesh = new THREE.Mesh(s.geometry(), picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.layers.enable(2);
    this.mesh.frustumCulled = false;
    this.group = new THREE.Group().add(this.mesh);
    this.group.position.set(side * (door.w / 2 - 0.05), 0, 0.012);
    this.group.scale.x = side;
    this.side = side;
    this.open = 0;
  }
  /** 0 is shut, 1 is as far as it goes. */
  set(k) {
    this.open = k;
    this.group.rotation.y = this.side * k * 1.72;
  }
}

/** The water in the small room, seen from both sides, with the painted stars in it. */
export const stillVertex = "varying vec3 vPos; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }";
/** `light` is what falls on a wall: vec3 onWall(colour, normal, place). */
export const stillFragment = (light) => /* glsl */ `
${waterGlsl}
${light}
${skyGlsl}
uniform vec4 uPool, uRing; uniform vec3 uHeights; uniform vec2 uTurned; varying vec3 vPos;
vec3 inTown(vec3 d){ return vec3(d.x*uHouse.z-d.z*uHouse.w,d.y,d.x*uHouse.w+d.z*uHouse.z); }
void main(){
  vec3 q=placeInHouse(vPos), d=toHouse(normalize(vPos-uCam)); float away=length(vPos-uCam);
  // It is never quite still, and rings run out from where you came up.
  vec2 s=(noise4(q.xz*26.+uTime*vec2(.9,.6)).gr-.5)*.10+(noise4(q.xz*61.-uTime*vec2(1.3,-.9)).gb-.5)*.07;
  vec2 r=q.xz-uRing.xy; float far=length(r), front1=uRing.z*.62;
  s+=r/max(far,.02)*sin((far-front1)*30.)*exp(-uRing.z*.75)*uRing.w*smoothstep(front1+.10,front1-.12,far)*.34/(1.+far*1.4);
  vec3 n=normalize(vec3(s.x,1.,s.y)), ray, color; float f, tint=1.; bool under=d.y>0., up=true;
  float c=dot(d,n);
  if(under){ // From below: a round window to the ceiling, and around it a mirror of the room.
    float k=1.-1.7689*(1.-c*c); f=k>0.?.02+.98*pow(1.-sqrt(k),5.):1.; up=f<.5;
    ray=up?normalize(1.33*d+(sqrt(max(k,0.))-1.33*c)*n):reflect(d,n); if(!up) ray.y=min(ray.y,-.02); tint=up?1.-f:f;
  } else { f=.02+.98*pow(1.-min(abs(c),1.),5.); ray=reflect(d,n); ray.y=abs(ray.y)+.01; }
  // Where that ray ends in the room.
  vec3 to=mix(vec3(uPool.x,up?uHeights.x:uHeights.z,uPool.z),vec3(uPool.y,up?uHeights.y:uHeights.x,uPool.w),step(0.,ray)), t=(to-q)/(sign(ray+1e-9)*max(abs(ray),vec3(1e-4)));
  float end=min(t.x,min(t.y,t.z)); vec3 at=q+ray*end, m=end==t.y?vec3(0.,-sign(ray.y),0.):end==t.x?vec3(-sign(ray.x),0.,0.):vec3(0.,0.,-sign(ray.z));
  float glow=0.; vec2 p;
  if(m.y<-.5){ vec2 k=painted(vec2(at.x*uTurned.x-uTurned.y,at.z),vec2(uPool.y-uPool.x,uPool.w),.006); color=mix(vec3(.028,.072,.25),vec3(.64,.71,.47),k.x); glow=k.y; }
  else if(m.y>.5) color=vec3(.22,.12,.05)*(.6+.6*hash1(floor(at.x/.135)));
  else {
    p=vec2(abs(m.x)>.5?at.z-uPool.z:at.x*uTurned.x-uTurned.y,at.y-uHeights.z); vec2 k=p/.34; float row=floor(k.y); k.x+=.5*mod(row,2.); float h=hash2(vec2(floor(k.x),row)+7.);
    color=mix(vec3(.025,.068,.29),vec3(.90,.71,.32),step(h,.72)*smoothstep(.02,-.02,star(fract(k)-.5,.11+.05*h))); if(p.y<1.02) color=p.y>1.?vec3(.72,.66,.50):color*.8+vec3(.03,.06,.09)*step(.5,fract(p.x*6.));
  }
  vec3 seen=onWall(color,inTown(m),inTown(at)+vec3(uHouse.x,0.,uHouse.y))+vec3(.34,.95,.52)*glow*uCharge*.62;
  // Your lamp glitters on it.
  vec3 l=normalize(toHouse(uLampPos-vPos)); float spark=pow(max(dot(n*(under?-1.:1.),normalize(l-d)),0.),240.)*1.6;
  if(under){ gl_FragColor=vec4(submerge(seen*tint*vec3(.86,.97,.98)+uLampColor*spark*.25,vPos),1.); }
  else gl_FragColor=vec4(seen*f+uLampColor*spark,f+.05);
}`;

/** The pane that never broke. */
const paneFragment = /* glsl */ `
${waterGlsl}
uniform float uLevel, uBright, uOlive; varying vec3 vPos;
void main(){
  vec2 q=vec2(dot(vPos.xz-uHouse.xy,uHouse.zw),vPos.y); vec3 l; float away; vec3 d=normalize(vPos-uCam), n=vec3(-uHouse.w,0.,uHouse.z); vec4 g=noise4(q*23.), w=noise4(q*71.+7.); float level=q.y-uLevel;
  float green=smoothstep(.50,.76,g.g*.62+w.r*.38+smoothstep(.4,-1.4,level)*.13)*smoothstep(.10,-.06,level), line=smoothstep(.030,.0,abs(level-.01+.03*(w.b-.5))), a=min(.86,.05+.07*w.g+green*.66+line*.5);
  // In the realistic look the slime on the glass is brown rather than green.
  vec3 slime=mix(mix(vec3(.10,.15,.10),vec3(.07,.15,.05),green),mix(vec3(.10,.12,.09),vec3(.11,.10,.045),green),uOlive), day=mix(vec3(.12,.55,.60),vec3(.24,.44,.42),uOlive);
  float lamp=lampCone(vPos,l,away); vec3 c=slime*(day*uDay*uBright+uLampColor*lampFade(away)*lamp*(.35+.65*abs(dot(n,l))));
  float f=.03+.97*pow(1.-abs(dot(d,n)),5.); gl_FragColor=vec4(c*a+openWater(vec3(0.,.2,0.),uCam.y)*f*.4+uLampColor*lamp*pow(max(dot(reflect(d,n),l),0.),600.)*.25,min(1.,a+f*.4));
}`;

export class LastAir {
  constructor(plan) {
    const { size, side, whole } = plan;
    const [x0, x1] = side > 0 ? [size.k, size.R] : [-size.R, -size.k];
    const flat = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
    this.ring = new THREE.Vector4(0, 0, 99, 0);
    const water = new THREE.ShaderMaterial({
      ...flat,
      uniforms: uniformsWith({ ...here, uPool: { value: new THREE.Vector4(x0, x1, FRONT, size.deep.child) }, uHeights: { value: new THREE.Vector3(size.level, size.top, size.U) }, uTurned: { value: new THREE.Vector2(side, size.k) }, uRing: { value: this.ring } }),
      vertexShader: stillVertex,
      fragmentShader: stillFragment(`${roomGlsl} vec3 onWall(vec3 c,vec3 n,vec3 p){ return roomShine(c,n,p,0.,0.,1.); }`),
    });
    water.userData.room = "still";
    const plane = new THREE.PlaneGeometry(x1 - x0, size.deep.child - 0.13).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, size.level, (size.deep.child + 0.13) / 2);
    this.water = new THREE.Mesh(plane, water);
    this.water.renderOrder = 3;
    this.group = new THREE.Group().add(this.water);
    const glass = new THREE.ShaderMaterial({ ...flat, uniforms: uniformsWith(here), vertexShader: stillVertex, fragmentShader: paneFragment });
    glass.userData.room = "keep";
    for (const { x, y, w, h } of whole) {
      const pane = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.06, h - 0.06).translate(x, y, 0.105), glass);
      pane.renderOrder = 2;
      this.group.add(pane);
    }
    for (const mesh of this.group.children) mesh.frustumCulled = false;
  }
  /** Something broke the surface. */
  stir(x, z, power) {
    if (this.ring.z < 0.5 && power < this.ring.w) return;
    this.ring.set(x, z, 0, power);
  }
  update(dt) {
    this.ring.z += dt;
  }
}

/** The tin box, and the sheet of paper that comes out of it. */
export class TinBox {
  constructor({ box }) {
    const [body, lid, high, deep] = tinBox();
    const { picture, shadow } = roomMaterial({ dust: 0.5 });
    const make = (geometry) => {
      const mesh = new THREE.Mesh(geometry, picture);
      mesh.userData.shadow = shadow;
      mesh.layers.enable(2);
      mesh.frustumCulled = false;
      return mesh;
    };
    this.lid = make(lid);
    this.lid.position.set(0, high, -deep / 2);
    this.body = make(body);
    this.group = new THREE.Group().add(this.body, this.lid);
    this.group.position.set(box.x, box.y, box.z);
    this.group.rotation.y = box.turn;
    this.place = new THREE.Vector3(box.x, box.y + 0.1, box.z);
    // The paper is painted when somebody goes in for the first time.
    this.image = { value: null };
    this.paper = new THREE.Mesh(
      new THREE.PlaneGeometry(1.414, 1, 12, 8),
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: uniformsWith({ uImage: this.image, uRoll: { value: 1 } }),
        vertexShader: `varying vec2 vUv; varying float vShade; uniform float uRoll, uTime;
          void main(){ vUv=uv; vec3 p=position; float k=max(uRoll,.002)*5.2, a=p.x*k; p.x=sin(a)/k; p.z=(1.-cos(a))/k+sin(uv.x*5.+uTime*1.3)*.012+sin(uv.y*4.+uTime)*.010; vShade=.82+.18*cos(a)+.05*cos(uv.x*5.+uTime*1.3); gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
        fragmentShader: `varying vec2 vUv; varying float vShade; uniform sampler2D uImage; uniform vec3 uLampColor; void main(){ vec3 c=gl_FrontFacing?texture2D(uImage,vUv).rgb:vec3(.72,.66,.52); gl_FragColor=vec4(c*vShade*(.10+.46*uLampColor),1.); }`,
      }),
    );
    this.paper.visible = false;
    this.paper.frustumCulled = false;
    this.set(0);
  }
  /** Opens the lid: 0 is shut, 1 is open. */
  set(k) {
    this.lid.rotation.x = -k * 1.95;
  }
  show(canvas) {
    this.canvas = canvas;
    this.image.value = new THREE.CanvasTexture(canvas);
    this.image.value.colorSpace = THREE.SRGBColorSpace;
    this.image.value.anisotropy = 4;
  }
}

/** The hose between the boat and the eye. It is pulled taut around every corner, and sinks a little in between. */
export class Hose {
  constructor(material = roomMaterial, most = 260, sides = 7) {
    this.most = most;
    this.sides = sides;
    this.points = [];
    const count = most * (sides + 1);
    const g = new THREE.BufferGeometry();
    this.position = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.normal = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.color = new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute("position", this.position);
    g.setAttribute("normal", this.normal);
    g.setAttribute("aColor", this.color);
    g.setAttribute("aMat", new THREE.BufferAttribute(new Float32Array(count * 4), 4));
    g.setAttribute("aSway", new THREE.BufferAttribute(new Float32Array(count), 1));
    // How far around it a corner is. How far along it is comes with the colour.
    g.setAttribute("aOwn", new THREE.BufferAttribute(new Float32Array(count * 4).map((_, i) => (i % 4 === 1 ? ((i >> 2) % (sides + 1)) / sides : 0)), 4));
    const index = [];
    for (let j = 1; j < most; j++) for (let i = 1; i <= sides; i++) {
      const a = j * (sides + 1) + i;
      index.push(a - sides - 2, a - sides - 1, a, a - sides - 2, a, a - 1);
    }
    g.setIndex(index);
    g.setDrawRange(0, 0);
    const { picture, shadow } = material({ dust: 0, skin: "hose" });
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.layers.enable(2);
    this.mesh.frustumCulled = false;
    this.v = new THREE.Vector3();
    this.side = new THREE.Vector3();
    this.up = new THREE.Vector3();
  }

  /** `start` stays on the boat; `line` are the places it passes on its way in. */
  begin(line) {
    this.points = [];
    for (let i = 0; i < line.length; i++) {
      const p = new THREE.Vector3(...line[i]);
      if (i) {
        const last = this.points[this.points.length - 1];
        const steps = Math.ceil(last.distanceTo(p) / 0.16);
        const from = last.clone();
        for (let k = 1; k < steps; k++) this.points.push(from.clone().lerp(p, k / steps));
      }
      this.points.push(p);
    }
  }

  /** How long it is, from the boat to the eye. */
  get long() {
    let sum = 0;
    for (let i = 1; i < this.points.length; i++) sum += this.points[i].distanceTo(this.points[i - 1]);
    return sum;
  }

  /** The end follows the eye; `push` keeps a place out of the walls. */
  follow(end, push, dt) {
    const { points: p, v } = this;
    if (p.length < 2) return;
    p[p.length - 1].copy(end);
    while (p.length < this.most && p[p.length - 1].distanceTo(p[p.length - 2]) > 0.2) p.splice(p.length - 1, 0, p[p.length - 2].clone().lerp(p[p.length - 1], 0.5));
    const pull = Math.min(0.5, dt * 20);
    for (let round = 0; round < 2; round++)
      for (let i = 1; i < p.length - 1; i++) {
        v.addVectors(p[i - 1], p[i + 1]).multiplyScalar(0.5);
        p[i].lerp(v, pull);
        p[i].y -= 0.0011;
        push(p[i], 0.05);
      }
    // It comes back in where there is too much of it.
    for (let i = p.length - 2; i > 1; i--) if (p[i].distanceTo(p[i - 1]) + p[i].distanceTo(p[i + 1]) < 0.2) p.splice(i, 1);
  }

  draw(r = 0.021) {
    const { points: p, sides, position, normal, color, v, side, up } = this;
    const n = Math.min(p.length, this.most);
    if (n < 2) return this.mesh.geometry.setDrawRange(0, 0);
    let far = 0;
    for (let j = 0; j < n; j++) {
      const [a, b] = [p[Math.max(0, j - 1)], p[Math.min(n - 1, j + 1)]];
      v.subVectors(b, a).normalize();
      if (j) far += p[j].distanceTo(p[j - 1]);
      side.set(-v.z, 0, v.x);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      up.crossVectors(side, v);
      for (let i = 0; i <= sides; i++) {
        const t = (i / sides) * Math.PI * 2;
        const [c, s] = [Math.cos(t), Math.sin(t)];
        const at = j * (sides + 1) + i;
        const [x, y, z] = [side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s];
        normal.setXYZ(at, x, y, z);
        position.setXYZ(at, p[j].x + x * r, p[j].y + y * r, p[j].z + z * r);
        color.setZ(at, far);
      }
    }
    position.needsUpdate = normal.needsUpdate = color.needsUpdate = true;
    this.mesh.geometry.setDrawRange(0, (n - 1) * sides * 6);
  }
}
