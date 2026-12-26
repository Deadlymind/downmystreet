// One skin for all the animals that moved into the towns. Their shapes hang on bones, and the bones of everybody lie in
// one small picture that the graphics card looks things up in. So all of them together need a single shader.
import * as THREE from "../../vendor/three.module.min.js";
import { skinHead, skinMain, skinOf, skinVertex } from "../real/skin.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { Shape } from "../world/shapes.js";

const WIDE = 64;
const ROWS = 12;
/** What a part is made of, beside skin, metal and wood. */
export const [PLAIN, GLASS, WAGON, SCREEN] = [0, 1, 2, 3];

/** The bones of everybody. A bone is a place in the town, with a light and a tint of its own. */
class Rig {
  constructor() {
    this.data = new Float32Array(WIDE * 4 * ROWS * 4);
    for (let i = 0; i < WIDE * ROWS; i++) this.light(i);
    this.picture = new THREE.DataTexture(this.data, WIDE * 4, ROWS, THREE.RGBAFormat, THREE.FloatType);
    this.next = 0;
  }
  /** Keeps a number of bones for one kind of animal and gives the first one. */
  room(n) {
    const first = this.next;
    this.next += n;
    if (this.next > WIDE * ROWS) throw new Error("too many bones");
    return first;
  }
  /** Puts a bone where a matrix says. The joint was drawn at (x, y, z). */
  put(i, { elements: e }, x = 0, y = 0, z = 0) {
    const { data } = this;
    for (let row = 0; row < 3; row++) {
      const at = i * 16 + row * 4;
      const [a, b, c] = [e[row], e[row + 4], e[row + 8]];
      data[at] = a;
      data[at + 1] = b;
      data[at + 2] = c;
      data[at + 3] = e[row + 12] - a * x - b * y - c * z;
    }
  }
  light(i, glow = 1, r = 1, g = 1, b = 1) {
    this.data.set([glow, r, g, b], i * 16 + 12);
  }
  /** Out of sight. */
  hide(i, n = 1) {
    for (let k = i; k < i + n; k++) this.data.fill(0, k * 16, k * 16 + 12), (this.data[k * 16 + 7] = -500);
  }
}
export const rig = new Rig();

const pool = Array.from({ length: 900 }, () => new THREE.Matrix4());
let at = 0;
const [place, size, side, up, front] = Array.from({ length: 5 }, () => new THREE.Vector3());
const quaternion = new THREE.Quaternion();
const euler = new THREE.Euler();
const fresh = () => pool[(at = (at + 1) % pool.length)];

/** A place that hangs on another one: moved, turned and sized. It is good for this picture only. */
export function hang(parent, x, y, z, rx = 0, ry = 0, rz = 0, s = 1) {
  const m = fresh().compose(place.set(x, y, z), quaternion.setFromEuler(euler.set(rx, ry, rz, "YXZ")), size.setScalar(s));
  return parent ? m.premultiply(parent) : m;
}
/** A place at `a` that looks to `b`, with its back towards `back`. What was drawn `long` metres long reaches from one to the other. */
export function between(a, b, back, long = 0, s = 1) {
  front.subVectors(b, a);
  const far = front.length() || 1e-4;
  front.divideScalar(far);
  side.crossVectors(back, front);
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  up.crossVectors(front, side);
  return fresh().makeBasis(side.multiplyScalar(s), up.multiplyScalar(s), front.multiplyScalar(long ? far / long : s)).setPosition(a);
}

/** Shapes that hang on bones. `bone` is a number, or a function of the place that gives [one, another, how much of the other]. */
export class Body extends Shape {
  constructor(first) {
    super();
    this.first = first;
    this.bones = [];
    this.wave = [];
  }
  add(geometry, color, options = {}) {
    super.add(geometry, color, options);
    const { bone = 0, kind = PLAIN, wave = 0 } = options;
    const { position, first } = this;
    for (let i = this.wave.length * 3; i < position.length; i += 3) {
      const on = typeof bone === "function" ? bone(position[i], position[i + 1], position[i + 2]) : bone;
      const [a, b, w] = typeof on === "number" ? [on, on, 0] : on;
      this.bones.push(first + a, first + b, w, kind);
      this.wave.push(typeof wave === "function" ? wave(position[i], position[i + 1], position[i + 2]) : wave);
    }
    return this;
  }
  geometry() {
    return super.geometry().setAttribute("aBone", new THREE.BufferAttribute(new Float32Array(this.bones), 4)).setAttribute("aWave", new THREE.BufferAttribute(new Float32Array(this.wave), 1));
  }
}

/** For a row of bones along a body, `step` metres apart from `from` on: whatever lies between two of them bends with both. */
export const chain = (from, step, n, first = 0, axis = 2, sign = -1) => (x, y, z) => {
  const s = Math.max(0, Math.min(n - 1.0001, ((axis === 0 ? x : axis === 1 ? y : z) - from) * sign / step));
  const i = Math.floor(s);
  return [first + i, first + i + 1, s - i];
};

const vertexShader = /* glsl */ `
attribute vec3 aColor; attribute vec4 aMat, aBone; attribute float aWave;
uniform highp sampler2D uBones; uniform float uTime;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat, vOwn; varying float vKind;
#ifdef REAL
varying vec3 vBare, vR0, vR1, vR2; flat varying float vApart; uniform vec4 uTin;
#endif
vec4 row(int i,int k){ return texelFetch(uBones,ivec2((i%${WIDE})*4+k,i/${WIDE}),0); }
void main(){
  int a=int(aBone.x+.5), b=int(aBone.y+.5); float w=aBone.z; vec4 p=vec4(position,1.);
  // Soft edges are never still: fins that stand up wave to the side, those that lie flat wave up and down.
  if(aWave>0.) p.x+=sin(uTime*2.7+position.z*1.3-position.y*1.1)*aWave; else p.y+=sin(uTime*3.1+position.z*1.1+abs(position.x)*.9)*aWave;
  vec4 r0=mix(row(a,0),row(b,0),w), r1=mix(row(a,1),row(b,1),w), r2=mix(row(a,2),row(b,2),w);
  vPos=vec3(dot(r0,p),dot(r1,p),dot(r2,p)); vNor=vec3(dot(r0.xyz,normal),dot(r1.xyz,normal),dot(r2.xyz,normal));
  vOwn=mix(row(a,3),row(b,3),w); vColor=aColor; vMat=aMat; vLocal=position; vKind=aBone.w;
#ifdef REAL
  ${skinVertex}
#endif
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;

const fragmentShader = /* glsl */ `
${waterGlsl}
uniform vec4 uShade; uniform float uReel;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat, vOwn; varying float vKind;
#ifdef REAL
${skinHead}
#endif

/** Church windows, tiles of a mosque, petals of a lotus: a colour, and how much of it is lead. */
vec4 pane(vec2 p,float style){
  float aa=length(fwidth(p))*.8+.012; vec3 c; float line;
  if(style<.5){
    float r=length(p*vec2(.86,1.)), ring=floor(r/.58), n=ring<1.?6.:ring<3.?12.:24.; float a=atan(p.x,p.y)/6.28318+.5, s=a*n+.5*mod(ring,2.), id=floor(s); vec2 q=vec2(fract(s)-.5,fract(r/.58)-.5); float arc=6.28318*r/n;
    float edge=min((.5-abs(q.x))*arc,(.5-abs(q.y))*.58); float h=hash2(vec2(ring*7.+3.,mod(id,n))); float dot1=length(q*vec2(arc,.58))-min(arc,.58)*.27;
    vec3 blue=mix(vec3(.02,.07,.62),vec3(.03,.24,.74),h), red=mix(vec3(.72,.02,.04),vec3(.86,.12,.03),h); c=mod(id+ring,2.)<.5?blue:red; if(h>.82) c=vec3(.03,.42,.16);
    c=mix(c,h>.4?vec3(.98,.62,.10):vec3(.80,.84,.92),smoothstep(aa,-aa,dot1)); line=max(smoothstep(.030+aa,.012,edge),smoothstep(.022+aa,.008,abs(dot1)));
  } else if(style<1.5){
    vec2 g=p/.74+.5, q=abs(fract(g)-.5); float star=min(max(q.x,q.y),(q.x+q.y)*.7071), h=hash2(floor(g)); float cross1=min(max(.5-q.x,.5-q.y),((.5-q.x)+(.5-q.y))*.7071);
    c=star<.17?vec3(.95,.66,.14):star<.32?mix(vec3(.02,.46,.50),vec3(.03,.62,.52),h):cross1<.16?vec3(.90,.88,.78):vec3(.03,.10,.56);
    line=max(max(smoothstep(.030+aa,.010,abs(star-.17)*.74),smoothstep(.030+aa,.010,abs(star-.32)*.74)),smoothstep(.030+aa,.010,abs(cross1-.16)*.74));
  } else {
    // Rows of petals from the middle out to the tips.
    vec2 q=vec2(p.y*1.55,abs(p.x)*1.75); float low=ceil((q.y-.5)*2.), d=.5, k0=0.; for(int k=0;k<4;k++){ float j=low+float(k), o=.5*mod(j,2.); vec2 e=q-vec2(floor(q.x-o+.5)+o,j*.5); d=length(e*vec2(1.,.92)); k0=j; if(d<.5) break; }
    float out1=clamp(abs(p.x)/3.2,0.,1.); c=mix(mix(vec3(1.,.70,.12),vec3(.94,.20,.30),smoothstep(.05,.5,out1)),vec3(.50,.05,.42),smoothstep(.5,1.,out1)); c=mix(c,vec3(1.,.90,.72),smoothstep(.34,.06,d)*.8); c*=.8+.4*hash1(k0);
    line=max(smoothstep(.07+aa*1.6,.02,.5-d),smoothstep(.04+aa,.012,abs(d-.20))*.7);
  }
  return vec4(c,clamp(line,0.,1.));
}

/** A small dark passenger behind a window: a fish with its hat on. */
float rider(vec2 q,float h){
  q.x=h>.5?-q.x:q.x; q-=vec2(.05+(h-.5)*.16,-.20); float body=length(q*vec2(1.,1.25))-.21; vec2 t=q-vec2(-.27,.0); float tail=max(abs(t.y)-.05-max(0.,-t.x)*.9,abs(t.x)-.10);
  float hat=min(max(abs(q.x-.03)-.17,abs(q.y-.19)-.018),max(abs(q.x-.03)-.10,abs(q.y-.26)-.075)); return min(min(body,tail),fract(h*7.)>.45?hat:1.);
}

/** The film they show down there: a street with people in it, when it still was dry. */
float reel(vec2 p,float t){
  float scene=mod(floor(t/11.),3.), in1=mod(t,11.); vec2 q=p; float light=.80-.18*p.y;
  // Houses at the back, slower than the people in front.
  float x=q.x+in1*.030+scene*3.7, cell=floor(x/.34), high=.40+.34*hash1(cell+scene*11.), f=fract(x/.34); float roof=high+(.5-abs(f-.5))*.16*step(.5,hash1(cell*3.+scene)); if(q.y<roof){ light=.36+.12*hash1(cell+7.); vec2 w=vec2(fract(f*3.)-.5,fract(q.y*7.)-.5); if(abs(w.x)<.24&&abs(w.y)<.28&&q.y>.26) light=.70; }
  if(q.y<.20) light=.52-.5*(.20-q.y);
  // People: they walk by, one of them with a dog and one with a balloon.
  for(int i=0;i<4;i++){
    float k=float(i), way=mod(k+scene,2.)<.5?1.:-1., go=mod(k*.41+scene*.23+way*in1*(.045+.012*k),1.5)-.25; vec2 o=vec2((q.x-go)*way,q.y-.10-.012*k); float step1=sin(in1*(4.6+k*.5)+k*2.);
    float small=k==2.?.72:1.; o/=small; float man=length(o-vec2(.004,.268))-.030; man=min(man,max(abs(o.x)-.030-.012*(.24-o.y)*4.,abs(o.y-.165)-.072)); vec2 l=o-vec2(step1*.030*(1.-o.y/.09),.045); man=min(man,max(abs(l.x)-.012,abs(l.y)-.050)); l=o-vec2(-step1*.030*(1.-o.y/.09),.045); man=min(man,max(abs(l.x)-.012,abs(l.y)-.050));
    if(i==1){ vec2 d=o-vec2(.13,.045); man=min(man,max(abs(d.x)-.045,abs(d.y)-.018)); man=min(man,length(d-vec2(.055,.028))-.020); man=min(man,max(abs(abs(d.x)-.034)-.007,abs(d.y+.028)-.022)); }
    if(i==2){ vec2 b=o-vec2(.05+sin(in1)*.012,.46); man=min(man,length(b*vec2(1.12,1.))-.050); man=min(man,max(abs(o.x-.045)-.003,abs(o.y-.31)-.10)); }
    light=mix(light,.07,smoothstep(.004,-.004,man*small));
  }
  return light;
}

void main(){
  if(indoors(vPos)) discard;
  vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n;
  if(clearOf(vPos,.5,1.7)<hash2(floor(gl_FragCoord.xy))) discard;
  vec4 g=noise4(vLocal.xz*7.+vLocal.y*vec2(5.,3.)), w=noise4(vLocal.xz*1.7+vLocal.y*1.3+3.);
  float gloss=vMat.x, through=vMat.w; vec3 c=vColor*(.72+.5*g.r), glow=vec3(0.); float rough=.10;
#ifdef REAL
  vec3 geo=vec3(0.); float metal=0., hollow=1.;
#endif
  if(vKind<.5){
#ifdef REAL
${skinMain}
#else
    // Skin and scales, and rust, weed and sand on everything they carry around.
    c*=vOwn.yzw; glow=vColor*vOwn.yzw*vMat.y*vOwn.x; float grow=vMat.z; float moss=smoothstep(.62-.42*grow,.80-.30*grow,w.g*.62+g.r*.3+n.y*.12)*step(.01,grow), silt=smoothstep(.25,.85,n.y*.75+g.g*.5-.18)*grow;
    c=mix(c,vec3(.33,.13,.05)*(.5+.9*g.g),smoothstep(.45,.7,g.r*.6+w.r*.5)*grow*gloss*1.3); c=mix(c,vec3(.11,.15,.055)*(.55+.9*g.r),moss*.85); c=mix(c,vec3(.45,.39,.27)*(.7+.5*g.r),silt*.8); gloss*=1.-max(moss,silt); rough+=.3*grow;
#endif
  } else if(vKind<1.5){
    vec4 q=pane(vLocal.xz,vOwn.y); c=mix(q.rgb*(.75+.5*g.g),vec3(.035,.035,.04),q.a); glow=q.rgb*(1.-q.a)*vMat.y*vOwn.x*(.7+.6*w.r); through=1.-q.a*.9; gloss=mix(.9,.4,q.a); rough=.05;
  } else if(vKind<2.5){
    // The carriages: bottle green and cream, with a warm light behind every window.
    float s=-vLocal.z-3.2, k=floor(s/13.2), u=s-k*13.2, y=vLocal.y; float flank=smoothstep(.95,1.15,abs(vLocal.x)); vec3 green=vec3(.012,.090,.070), cream=vec3(.60,.52,.34);
    float scale=noise4(vec2(vLocal.z*4.6+floor(y*5.)*.5,y*9.)).b; c=mix(green,green*2.2,smoothstep(.45,.8,w.g))*(.75+.5*scale); c=mix(c,cream*(.75+.4*g.r),smoothstep(.02,.05,y)*smoothstep(1.24,1.21,y)*flank);
    c=mix(c,vec3(.66,.40,.09),(smoothstep(.028,.018,abs(y+.05))+smoothstep(.022,.014,abs(y-1.27))+smoothstep(.018,.010,abs(y+.86)))*flank); c=mix(c,vec3(.42,.36,.27)*(.6+.6*w.r),smoothstep(-.95,-1.3,y+.15*(w.g-.5))); gloss=.62;
    if(k>=0.&&flank>.5){
      float cell=floor((u-1.95)/1.4); vec2 q=vec2(mod(u-1.95,1.4)-.7,y-.60); bool door=u<1.7||u>10.5; if(door){ float x=u<1.7?u-.95:u-11.25; q=vec2(x,y-.42); }
      float on=door?1.:step(0.,cell)*step(cell,5.); vec2 half1=door?vec2(.24,.62):vec2(.50,.44); vec2 e=abs(q)-half1+.10; float pane1=length(max(e,0.))+min(max(e.x,e.y),0.)-.10; float h=hash2(vec2(cell+(door?20.:0.),k*3.+step(0.,vLocal.x)*7.));
      if(door){ float leaf=max(abs(q.x)-.52,abs(y-.02)-1.12); c*=1.-.8*smoothstep(.025,.008,abs(leaf)); c*=1.-.6*smoothstep(.014,.005,abs(q.x))*step(leaf,0.); }
      c=mix(c,vec3(.55,.33,.08),smoothstep(.075,.055,pane1)*on); float lit=smoothstep(.012,-.012,pane1)*on, who=door?1.:rider(q,h);
      vec3 warm=mix(vec3(1.,.56,.20),vec3(1.,.72,.38),h)*(1.05-.45*abs(q.y)/half1.y)*(.75+.35*g.g); warm*=mix(.05,1.,smoothstep(-.012,.02,who)); warm*=1.-.75*smoothstep(.018,.008,abs(q.y-.20))*(door?0.:1.);
      glow=warm*lit*vOwn.x*1.7; c=mix(c,vec3(.03),lit);
    }
  } else {
    vec2 p=vLocal.xy; float lit=1.;
    p.x+=sin(uTime*1.7)*.0016; float f=reel(p,uReel); f*=.86+.22*noise4(vec2(p.x*90.,uTime*9.)).a; f=mix(f,.95,smoothstep(.0022,.0008,abs(p.x-fract(floor(uTime*2.)*.37)))*.5);
    vec2 m=(p-vec2(.5,.45))*vec2(1.,1.12); lit=1.-smoothstep(.36,.78,length(m))*.55; vec2 e=min(p,vec2(1.,.72)-p); lit*=smoothstep(.0,.012,min(e.x,e.y));
    // Whoever swims through the light stands in the picture.
    vec2 b=(p-uShade.xy)/max(uShade.z,.001); float boat=min(length(b*vec2(1.,1.35))-.62,length(b-vec2(0.,.58))-.24); lit*=1.-.94*uShade.w*smoothstep(.12,-.05,boat);
    glow=vec3(.90,.96,1.)*f*lit*vOwn.x*.95; c=vec3(.20)*lit; gloss=0.; if(lit<.01) discard;
  }
#ifdef REAL
  if(vKind>=.5){ n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*rough); geo=n; rough=mix(.92,.24,gloss); }
  gl_FragColor=vec4(submerge(lit(c,n,geo,vPos,rough,metal,hollow,through)+glow,vPos),1.);
#else
  n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*rough);
  gl_FragColor=vec4(submerge(shine(c,n,vPos,gloss,through)+glow,vPos),1.);
#endif
}`;

let made = null;
/** The one material of all animals, and the one that throws their shadow. */
export function coat() {
  if (made) return made;
  const own = { uBones: { value: rig.picture }, uShade: { value: new THREE.Vector4() }, uReel: { value: 0 } };
  const picture = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), vertexShader, fragmentShader, side: THREE.DoubleSide });
  // The realistic look has a better skin for them.
  picture.userData.sort = skinOf;
  picture.userData.real = (tin) => new THREE.ShaderMaterial({ uniforms: { ...picture.uniforms, uTin: { value: tin } }, vertexShader, fragmentShader, defines: { REAL: 1 }, side: THREE.DoubleSide });
  const shadow = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), vertexShader, fragmentShader: "void main(){ gl_FragColor=vec4(1.); }", side: THREE.DoubleSide });
  return (made = { picture, shadow, shade: own.uShade.value, reel: own.uReel });
}
