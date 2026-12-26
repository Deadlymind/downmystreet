// Trees, bushes and grass of the evening the sea came. A few twigs full of leaves are painted once; they hang on the trees many times.
import * as THREE from "../../vendor/three.module.min.js";
import { waterGlsl } from "../render/water.js";
import { aroundGlsl } from "./photo.js";

const SIZE = 1024;
/** Four different twigs in one picture: their colour, and which way every leaf looks. */
export const twigs = { uTwig: { value: null }, uTwigBend: { value: null } };

const dice = (a) => () => (a = (a * 16807) % 2147483647) / 2147483647;

/** Stems and leaves of the four twigs: place, turn and length, then which twig, a number of its own, how deep it lies, and whether it is a stem. */
function twigList() {
  const r = dice(4711);
  const [stems, leaves] = [[], []];
  for (let tile = 0; tile < 4; tile++) {
    const leaf = (x, y, turn, long) => {
      if (Math.max(Math.abs(x + Math.sin(turn) * long), Math.abs(y + Math.cos(turn) * long), Math.abs(x), Math.abs(y)) > 0.95) return;
      leaves.push([r(), x, y, turn, long, tile, r(), r(), 0]);
    };
    const stem = (x, y, turn, long, bend, thick, side) => {
      const steps = Math.max(3, Math.round(long / 0.085));
      const part = long / steps;
      for (let i = 0; i < steps; i++) {
        const k = i / steps;
        stems.push([0, x, y, turn, part * 1.15, tile, thick * (1 - k * 0.7), 0.5, 1]);
        [x, y] = [x + Math.sin(turn) * part, y + Math.cos(turn) * part];
        turn += bend / steps + (r() - 0.5) * 0.1;
        const e = i % 2 ? 1 : -1;
        if (side && i > 0 && i < steps - 1) stem(x, y, turn + e * (0.65 + r() * 0.4), (0.62 - 0.42 * k) * (0.75 + 0.4 * r()), -e * 0.5, thick * 0.55, false);
        if (i > 0) for (const f of side ? [e] : [e, -e]) if (r() < 0.9) leaf(x, y, turn + f * (0.55 + r() * 0.55), 0.15 + r() * 0.07);
      }
      leaf(x, y, turn, 0.2);
    };
    stem((r() - 0.5) * 0.2, -0.95, (r() - 0.5) * 0.3, 1.72, (r() - 0.5) * 0.7, 0.02, true);
  }
  leaves.sort((a, b) => a[0] - b[0]);
  // The first ones lie at the back.
  leaves.forEach((one, i) => (one[7] = i / leaves.length));
  return [...stems, ...leaves].map((one) => one.slice(1));
}

export function paintTwigs(renderer) {
  const list = twigList();
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("iPlace", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((one) => one.slice(0, 4))), 4));
  g.setAttribute("iMore", new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((one) => one.slice(4))), 4));
  g.instanceCount = list.length;
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    blending: THREE.NoBlending,
    side: THREE.DoubleSide,
    uniforms: { uBend: { value: 0 } },
    vertexShader: /* glsl */ `attribute vec4 iPlace, iMore; varying vec2 vQ; varying vec4 vMore; varying float vTurn;
      void main(){
        // x runs across, y along, both in lengths of the leaf.
        float wide=iMore.w>.5?iMore.y:iPlace.w*.5; vec2 p=vec2(position.x*wide,position.y*iPlace.w); float c=cos(iPlace.z), s=sin(iPlace.z);
        vQ=vec2(position.x*.5,position.y); vMore=iMore; vTurn=iPlace.z; p=iPlace.xy+vec2(p.x*c+p.y*s,-p.x*s+p.y*c); vec2 tile=vec2(mod(iMore.x,2.),floor(iMore.x*.5));
        gl_Position=vec4((p*.5+.5+tile)-1.,0.,1.);
      }`,
    fragmentShader: /* glsl */ `varying vec2 vQ; varying vec4 vMore; varying float vTurn; uniform float uBend;
      float hash1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
      void main(){
        float x=vQ.x, t=vQ.y, s=vMore.y; vec3 c, n;
        if(vMore.w>.5){ float u=x*2.; c=vec3(.085,.066,.036)*(.7+.5*hash1(floor(t*9.)+vMore.x)); n=vec3(u*.9,0.,sqrt(max(1.-u*u*.8,.05))); }
        else {
          // A short stalk, then a pointed oval with small teeth.
          float k=max((t-.10)/.90,0.), wide=.31*pow(max(sin(3.14159*pow(k,.70)),0.),.80)*(1.+.055*(fract(k*15.)-.5)*smoothstep(1.,.6,k)); wide=max(wide,.012*step(t,.16)); if(abs(x)>wide) discard;
          float u=x/max(wide,.01), rib=smoothstep(.022,.006,abs(x)), run=fract(k*7.-abs(x)*4.2), vein=smoothstep(.13,.03,abs(run-.5)*2.*.5)*step(.14,t)*(1.-rib); float h=hash1(s*91.), old=step(.93,h);
          c=mix(vec3(.040,.080,.016),vec3(.098,.150,.030),h*.7+.3*k); c=mix(c,mix(vec3(.24,.19,.035),vec3(.17,.075,.022),fract(h*37.)),old*.85); c*=.86+.22*hash1(floor(k*9.)+s*17.); c=mix(c,c*1.5+vec3(.02,.03,.006),rib*.7+vein*.35); c*=mix(.38,1.,vMore.z)*(1.-.25*smoothstep(.75,1.,abs(u)));
          // The two halves fold up along the rib, and the whole leaf hangs a little to one side.
          n=normalize(vec3(-sign(x)*.38*smoothstep(0.,.06,abs(x))+(hash1(s*7.)-.5)*.9+(run-.5)*.22*sign(x),(hash1(s*13.)-.5)*.8+(k-.5)*.7,1.));
          }
        float a=cos(vTurn), b=sin(vTurn); n.xy=vec2(n.x*a+n.y*b,-n.x*b+n.y*a); gl_FragColor=uBend>.5?vec4(n*.5+.5,1.):vec4(sqrt(c),1.);
      }`,
  });
  const scene = new THREE.Scene().add(Object.assign(new THREE.Mesh(g, material), { frustumCulled: false }));
  const before = [renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
  for (const [name, bend] of [["uTwig", 0], ["uTwigBend", 1]]) {
    const target = new THREE.WebGLRenderTarget(SIZE, SIZE, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    target.texture.anisotropy = 4;
    material.uniforms.uBend.value = bend;
    renderer.setClearColor(0, 0);
    renderer.setRenderTarget(target);
    renderer.clear();
    renderer.render(scene, new THREE.Camera());
    twigs[name].value = target.texture;
  }
  renderer.setRenderTarget(null);
  renderer.setClearColor(...before);
  material.dispose();
  g.dispose();
}

/** Leaves, bark and blades of grass. vLeaf: the place on the card and which twig, or -1 for bark, or -2 for a blade. */
export const leafFragment = /* glsl */ `
${waterGlsl}
uniform sampler2D uTwig, uTwigBend;
varying vec3 vPos, vNor, vColor, vLocal, vReal, vRealN; varying vec4 vMat; varying float vSeed; flat varying float vTurn; varying vec3 vLeaf;
${aroundGlsl}
void main(){
  vec3 V=normalize(uCam-vPos), n=normalize(vNor); float over=vPos.y-flood(vPos.xz), wet=smoothstep(.8,.0,over), alpha=1.;
  if(vLeaf.z<-1.5){
    // A blade of grass: dark at the root, and light shines through its tip.
    float t=vLeaf.y, h=fract(vLeaf.x*7.31+vSeed*3.7); vec3 c=mix(vec3(.034,.058,.014),mix(vec3(.085,.145,.030),vec3(.150,.190,.050),h),t); c=mix(c,vec3(.25,.205,.085),smoothstep(.55,1.,t)*step(.78,fract(h*13.))); if(dot(n,V)<0.) n.xz=-n.xz;
    gl_FragColor=vec4(submerge(lit(c*(1.-.35*wet),normalize(n+vec3(0.,.5,0.)),vec3(0.,1.,0.),vPos,mix(.55,.3,wet),0.,mix(.30,1.,t),.75),vPos),1.); return;
  }
  if(vLeaf.z<-.5){
    vec3 bend, R=normalize(vRealN); if(!gl_FrontFacing){ n=-n; R=-R; } Stuff m=around(MOSS,vReal*vec3(1.,.42,1.),R,2.6,vSeed,bend); dye(m,MOSS,vec3(.105,.083,.060),.85); float c=cos(vTurn), s=sin(vTurn); bend=vec3(c*bend.x-s*bend.z,bend.y,s*bend.x+c*bend.z);
    gl_FragColor=vec4(submerge(lit(m.c*(1.-.5*wet),normalize(n+bend*1.3),n,vPos,mix(m.rough,.3,wet),0.,m.hollow*(.55+.45*smoothstep(4.6,2.4,vReal.y)),0.),vPos),1.); return;
  }
  // A twig on a card. Far away the picture gets thin, so more of it counts.
  vec2 q=vLeaf.xy, dx=dFdx(q), dy=dFdy(q), uv=(vec2(mod(vLeaf.z+.5,2.),floor((vLeaf.z+.5)*.5)-.0)*1.); uv=(vec2(floor(uv.x),uv.y)+clamp(q,.003,.997))*.5; float lod=max(log2(max(length(dx),length(dy))*${(SIZE / 2).toFixed(1)}),0.);
  vec4 a=texture2D(uTwig,uv), b=texture2D(uTwigBend,uv); float cover=a.a*(1.+lod*.30); alpha=clamp((cover-.5)/max(fwidth(cover),.02)+.5,0.,1.); if(alpha<.3) discard;
  vec3 px=dFdx(vPos), py=dFdy(vPos); float turn=sign(dx.x*dy.y-dx.y*dy.x); vec3 T=(px*dy.y-py*dx.y)*turn, B=(py*dx.x-px*dy.x)*turn; T/=max(length(T),1e-9); B/=max(length(B),1e-9); vec3 F=cross(T,B); float edge=dot(F,V); if(edge<0.) F=-F;
  // A card seen from its side would only be a bright line.
  if(smoothstep(.06,.34,abs(edge))<hash2(floor(gl_FragCoord.xy)+vLeaf.z)*.96+.02) discard;
  vec3 s=b.xyz/max(a.a,.02)*2.-1., c=a.rgb/max(a.a,.02); c*=c; vec3 leaf=normalize(F*s.z+(T*s.x+B*s.y)*.9); float deep=clamp(vMat.x,0.,1.); c*=(.55+.75*deep)*mix(vec3(1.),vec3(1.18,1.02,.62),fract(vSeed*7.3)*.6)*(.82+.36*fract(vSeed*11.));
  gl_FragColor=vec4(submerge(lit(c*1.35*(1.-.4*wet),normalize(leaf*.85+n*.75),n,vPos,mix(.80,.45,wet),0.,.30+.70*deep,.85),vPos),alpha);
}`;
/** In the light of the sun only the leaves throw a shadow, not the cards. */
export const leafShadow = /* glsl */ `
uniform sampler2D uTwig; varying vec3 vLeaf;
void main(){ if(vLeaf.z>-.5){ vec2 uv=vec2(mod(floor(vLeaf.z+.5),2.),floor((vLeaf.z+.5)*.5)); if(textureLod(uTwig,(uv+clamp(vLeaf.xy,.003,.997))*.5,1.5).a<.4) discard; } gl_FragColor=vec4(1.); }`;

/** Corners with everything the shader asks for. */
class Plant {
  constructor() {
    Object.assign(this, { position: [], normal: [], mat: [], leaf: [], index: [] });
  }
  corner(p, n, leaf, deep = 1) {
    this.position.push(...p);
    this.normal.push(...n);
    this.mat.push(deep, leaf[2] > -0.5 ? -1 : 0, 0, 0.6);
    this.leaf.push(...leaf);
    return this.position.length / 3 - 1;
  }
  /** A branch from place to place; thick says how wide it is at both ends. */
  branch(points, [r0, r1], around = 7) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
    const steps = Math.max(2, points.length * 2 - 1);
    let last = 0;
    const [side, up] = [new THREE.Vector3(1, 0, 0), new THREE.Vector3()];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const at = curve.getPoint(t);
      const way = curve.getTangent(t);
      side.addScaledVector(way, -side.dot(way)).normalize();
      up.crossVectors(way, side);
      const first = this.position.length / 3;
      for (let k = 0; k <= around; k++) {
        const a = (k / around) * 6.28318;
        const n = side.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
        const r = (r0 + (r1 - r0) * t) * (1 + 0.12 * Math.sin(a * 3 + i * 1.7));
        this.corner([at.x + n.x * r, at.y + n.y * r, at.z + n.z * r], n.toArray(), [k / around, t, -1]);
        if (i && k) this.index.push(last + k - 1, last + k, first + k, last + k - 1, first + k, first + k - 1);
      }
      last = first;
    }
  }
  /** A twig: from its root, the way it grows, the way its face looks. */
  twig(root, way, face, long, id, deep, crown) {
    const across = new THREE.Vector3().crossVectors(way, face).normalize();
    const first = this.position.length / 3;
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = root.clone().addScaledVector(across, (u - 0.5) * long).addScaledVector(way, (v - 0.03) * long);
      this.corner(p.toArray(), crown.toArray(), [u, v, id], deep);
    }
    this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  attributes() {
    const count = this.position.length / 3;
    const of = (list, n) => new THREE.Float32BufferAttribute(list, n);
    return { position: of(this.position, 3), normal: of(this.normal, 3), aColor: of(new Float32Array(count * 3).fill(0.1), 3), aMat: of(this.mat, 4), aLeaf: of(this.leaf, 3) };
  }
}

/** Twigs all around some round clumps of leaves. */
function leaves(plant, clumps, r, { long, many, floor = -9 }) {
  const [n, way, face, root] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (const [x, y, z, size] of clumps)
    for (let i = 0, count = Math.round(size * size * many); i < count; i++) {
      const up = r() * 1.9 - 0.9;
      const turn = r() * 6.28318;
      const flat = Math.sqrt(Math.max(0, 1 - up * up));
      n.set(flat * Math.cos(turn), up, flat * Math.sin(turn));
      const out = Math.cbrt(r());
      root.set(x, y, z).addScaledVector(n, size * (0.18 + 0.62 * out));
      // They grow outwards and a little up, then their weight pulls them down.
      way.copy(n).add(new THREE.Vector3((r() - 0.5) * 1.1, 0.25 + (r() - 0.5) * 0.9, (r() - 0.5) * 1.1)).normalize();
      face.copy(n).multiplyScalar(0.35).add(new THREE.Vector3((r() - 0.5) * 1.1, 0.75, (r() - 0.5) * 1.1));
      face.addScaledVector(way, -face.dot(way)).normalize();
      if (root.y < floor) continue;
      plant.twig(root, way, face, long * (0.8 + 0.45 * r()), Math.floor(r() * 4), (0.35 + 0.65 * out) * (0.72 + 0.28 * (up * 0.5 + 0.5)), new THREE.Vector3(n.x, n.y * 0.75 + 0.3, n.z).normalize());
    }
}

const CROWN = [[0, 5.3, 0, 1.75], [1.3, 4.6, 0.35, 1.25], [-1.15, 4.8, 0.7, 1.3], [0.2, 4.5, -1.35, 1.25], [-0.55, 6.5, -0.35, 1.25], [0.7, 6.3, 0.6, 1.15], [0.1, 4.3, 1.4, 1.1]];
const PLANTS = {
  "far tree"() {
    const plant = new Plant();
    plant.branch([[0, -0.25, 0], [0.05, 2.2, 0.04], [0.03, 4.8, 0]], [0.2, 0.06], 4);
    leaves(plant, CROWN, dice(17), { long: 1.7, many: 6.5 });
    return plant;
  },
  tree() {
    const plant = new Plant();
    const r = dice(11);
    const clumps = CROWN;
    plant.branch([[0, -0.25, 0], [0.02, 0.35, 0.02], [0.05, 1.4, 0.04], [-0.05, 2.8, 0.05], [0.03, 4.6, 0], [0.02, 5.9, -0.05]], [0.185, 0.035], 8);
    // The foot spreads a little.
    for (let k = 0; k < 4; k++) {
      const a = k * 1.6 + 0.4;
      plant.branch([[Math.cos(a) * 0.05, 0.42, Math.sin(a) * 0.05], [Math.cos(a) * 0.17, 0.12, Math.sin(a) * 0.17], [Math.cos(a) * 0.34, -0.12, Math.sin(a) * 0.34]], [0.1, 0.04], 5);
    }
    for (const [x, y, z, size] of clumps.slice(1)) {
      const from = Math.min(3.5, y - 1.5);
      plant.branch([[0, from, 0], [x * 0.42, y - 0.85, z * 0.42], [x * 0.85, y - 0.1, z * 0.85], [x * 1.05, y + size * 0.35, z * 1.05]], [0.075, 0.018], 5);
      for (let k = 0; k < 3; k++) {
        const a = r() * 6.28;
        plant.branch([[x * 0.6, y - 0.55, z * 0.6], [x * 0.8 + Math.cos(a) * 0.35, y, z * 0.8 + Math.sin(a) * 0.35], [x + Math.cos(a) * size * 0.75, y + 0.25, z + Math.sin(a) * size * 0.75]], [0.03, 0.008], 3);
      }
    }
    leaves(plant, clumps, r, { long: 0.92, many: 22 });
    return plant;
  },
  bush() {
    const plant = new Plant();
    const r = dice(29);
    const clumps = [[0, 0.42, 0, 0.55], [0.48, 0.32, 0.1, 0.42], [-0.45, 0.32, -0.08, 0.44], [0.1, 0.72, -0.05, 0.38], [0.05, 0.3, 0.4, 0.36]];
    for (let k = 0; k < 7; k++) {
      const a = k * 0.9;
      plant.branch([[0, -0.05, 0], [Math.cos(a) * 0.16, 0.25, Math.sin(a) * 0.16], [Math.cos(a) * 0.4, 0.55 + 0.2 * r(), Math.sin(a) * 0.4]], [0.018, 0.005], 3);
    }
    leaves(plant, clumps, r, { long: 0.36, many: 150, floor: 0.02 });
    return plant;
  },
  /** A handful of blades. */
  tuft() {
    const plant = new Plant();
    const r = dice(5);
    for (let i = 0; i < 116; i++) {
      const [a, far] = [r() * 6.28318, 0.6 * Math.sqrt(r())];
      const [x, z, turn] = [Math.cos(a) * far, Math.sin(a) * far, r() * 6.28318];
      const high = 0.045 + 0.085 * r() + (r() > 0.93 ? 0.09 : 0);
      const lean = high * (0.15 + 0.75 * r() * r());
      const wide = 0.0036 + 0.0034 * r();
      const [c, s] = [Math.cos(turn), Math.sin(turn)];
      const first = plant.position.length / 3;
      const id = r();
      for (const t of [0, 0.4, 0.75]) for (const e of [-1, 1]) {
        const [out, w] = [lean * t * t, wide * (1 - t * 0.45) * e];
        plant.corner([x + c * w - s * out, high * t * (1 - 0.12 * t), z + s * w + c * out], [-s * (0.8 - 0.4 * t), 0.35 + 0.5 * t, c * (0.8 - 0.4 * t)], [id, t, -2]);
      }
      plant.corner([x - s * lean, high * 0.88, z + c * lean], [-s * 0.4, 0.85, c * 0.4], [id, 1, -2]);
      plant.index.push(first, first + 1, first + 2, first + 1, first + 3, first + 2, first + 2, first + 3, first + 4, first + 3, first + 5, first + 4, first + 4, first + 5, first + 6);
    }
    return plant;
  },
};

const shapes = {};
/** The better shape of a plant from that evening. */
export const plantOf = (name) => (name in PLANTS ? (shapes[name] ??= PLANTS[name]()) : null);
