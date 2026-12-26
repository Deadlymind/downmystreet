// Fish and whales: scales that flash, thin fins, wet skin with scars and barnacles.
import * as THREE from "../../vendor/three.module.min.js";
import { waterGlsl } from "../render/water.js";
import { wayOf } from "../world/moves.js";
import { through } from "../world/shapes.js";

/** A fish from the nose to the root of its tail: how far along, half as high, half as wide. */
const BODY = [[0, 0.008, 0.006], [0.05, 0.036, 0.024], [0.13, 0.076, 0.044], [0.25, 0.115, 0.061], [0.38, 0.133, 0.067], [0.52, 0.126, 0.06], [0.66, 0.1, 0.045], [0.8, 0.064, 0.027], [0.92, 0.038, 0.014], [1, 0.031, 0.008]];
const [NOSE, ROOT] = [0.36, -0.35];

/** One fish. aSkin says where on it a point is: around the body, or how far out on a fin and how far along it. */
export function fishShape() {
  const position = [];
  const normal = [];
  const skin = [];
  const index = [];
  const point = (p, n, s) => {
    position.push(...p);
    normal.push(...n);
    skin.push(...s);
  };
  const net = (rows, wide, closed) => {
    const first = position.length / 3 - (rows + 1) * wide;
    for (let i = 0; i < rows; i++) for (let k = 0; k < (closed ? wide : wide - 1); k++) {
      const [a, b] = [first + i * wide + k, first + i * wide + ((k + 1) % wide)];
      index.push(a, a + wide, b, b, a + wide, b + wide);
    }
  };
  const sides = 12;
  const body = Array.from({ length: 15 }, (_, i) => through(BODY, i / 14));
  body.forEach(([t, high, wide], i) => {
    const [before, after] = [body[Math.max(0, i - 1)], body[Math.min(body.length - 1, i + 1)]];
    const long = (after[0] - before[0]) * (NOSE - ROOT);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const n = new THREE.Vector3(c / wide, s / high, (c * c * (after[2] - before[2])) / wide / long + (s * s * (after[1] - before[1])) / high / long).normalize();
      point([c * wide, s * high - 0.008 * Math.sin(t * Math.PI), NOSE + (ROOT - NOSE) * t], [n.x, n.y, n.z], [c, s, 0]);
    }
  });
  net(body.length - 1, sides, true);
  // Fins are thin sheets: lines from the root to the edge, and which way they look.
  const sheet = (lines, n) => {
    lines.forEach((line, i) => line.forEach((p, k) => point(p, n, [i / (lines.length - 1), k / (line.length - 1), 1])));
    net(lines.length - 1, lines[0].length, false);
  };
  const fin = (root, tip, n) => sheet([root, tip], n);
  const mid = [1, 0, 0];
  // The tail is one sheet with a notch in the middle.
  const tail = Array.from({ length: 9 }, (_, k) => k / 4 - 1);
  sheet([[0.029, -0.338, 0], [0.074, -0.418, 0.03], [0.172, -0.478, 0.15]].map(([up, back, far], i) => tail.map((e) => [0, up * e * (i ? 0.6 + 0.4 * Math.abs(e) : 1), back - far * Math.abs(e) ** 1.35])), mid);
  fin([[0, 0.118, 0.12], [0, 0.124, 0.05], [0, 0.112, -0.05], [0, 0.088, -0.14], [0, 0.058, -0.22]], [[0, 0.15, 0.075], [0, 0.2, -0.02], [0, 0.17, -0.12], [0, 0.125, -0.2], [0, 0.085, -0.27]], mid);
  fin([[0, -0.108, -0.09], [0, -0.084, -0.16], [0, -0.052, -0.24]], [[0, -0.165, -0.15], [0, -0.122, -0.22], [0, -0.072, -0.28]], mid);
  for (const e of [1, -1]) {
    fin([[0.056 * e, -0.02, 0.15], [0.058 * e, -0.035, 0.143], [0.058 * e, -0.05, 0.135]], [[0.112 * e, -0.02, 0.045], [0.118 * e, -0.058, 0.022], [0.1 * e, -0.086, 0.05]], [0.8 * e, 0.3, 0.5]);
    fin([[0.02 * e, -0.125, 0.09], [0.016 * e, -0.13, 0.04]], [[0.05 * e, -0.178, 0.02], [0.034 * e, -0.155, -0.02]], [0.8 * e, -0.3, 0.3]);
  }
  const attribute = (list, n) => new THREE.Float32BufferAttribute(list, n);
  const same = (v) => position.map(() => v);
  return {
    attributes: () => ({ position: attribute(position, 3), normal: attribute(normal, 3), aSkin: attribute(skin, 3), aColor: attribute(same(1), 3), aMat: attribute(position.flatMap((_, i) => (i % 3 ? [] : [0, 0, 0, 0])), 4) }),
    index: new THREE.Uint16BufferAttribute(index, 1),
  };
}

export const fleshFragment = /* glsl */ `
${waterGlsl}
uniform vec4 uCoat[6]; uniform ivec4 uSort;
varying vec3 vPos, vNor, vColor, vLocal, vReal, vRealN, vSkin; varying vec4 vMat; varying float vSeed; flat varying float vTurn, vShoal;
void main(){
  if(indoors(vPos)) discard;
  vec3 N=normalize(vNor), p=vLocal, c; if(!gl_FrontFacing) N=-N; vec3 n=N; float rough=.4, metal=0., hollow=1., through=0.;
  // From the animal itself into the world.
  float ct=cos(vTurn), st=sin(vTurn); mat3 out1=mat3(ct,0.,-st,0.,1.,0.,st,0.,ct); vec3 along=out1[2];
  if(uSort.y==${wayOf("whale")}){
    bool body=vSkin.z>.5&&length(vSkin.xy)>.5; float a=body?atan(vSkin.y,vSkin.x):0., low=-vSkin.y; vec2 q=body?vec2(p.z,a*1.35):p.xz+p.y*.7;
    vec4 u=noise4(q*1.1+vSeed*30.), v=noise4(q*4.7+vSeed*7.), w=noise4(q*19.+2.); vec3 around1=body?normalize(out1*vec3(-vSkin.y,vSkin.x,0.)):normalize(cross(N,along)+1e-4);
    // Black above and white below, and the edge between them is torn and spotted.
    float patch1=.5+.5*sin(p.z*1.7+sin(p.z*3.1)*.8), pale=body?smoothstep(.0,.30,low-.42-patch1*.14+(u.r-.5)*.75+(v.r-.5)*.40)*(p.z>-1.6?1.:.6*patch1):smoothstep(.10,.24,vColor.g+(u.g-.5)*.30+(v.g-.5)*.18);
    vec3 dark=vec3(.021,.026,.030)*(.55+.9*u.g)*(.7+.6*v.b), light=vec3(.40,.42,.40)*(.62+.45*v.r)*mix(vec3(1.),vec3(.80,.74,.52),smoothstep(.45,.75,u.b)*.7); c=mix(dark,light,pale); rough=.40+.18*v.g;
    if(body&&p.z>-.9&&low>.18){
      // The long folds of the throat, from the chin to the navel.
      float here=smoothstep(.18,.34,low)*smoothstep(-.9,.2,p.z)*smoothstep(7.2,6.6,p.z), g=fract(a*6.4+.06*sin(p.z*.9))-.5, deep=smoothstep(.20,.04,abs(g))*here; c*=1.-.80*deep; hollow=1.-.55*deep; n=normalize(n+around1*g*smoothstep(.5,.1,abs(g))*2.6*here);
    }
    // Long scratches, and round scars.
    float line=smoothstep(.014,.002,abs(noise4(vec2(q.x*.42+q.y*.5,q.y*5.3+q.x*1.9)).g-.5))*smoothstep(.55,.72,u.a)+smoothstep(.010,.002,abs(noise4(vec2(q.x*.9-q.y*.4,q.y*4.1-q.x*1.3)+7.).r-.5))*smoothstep(.56,.70,v.a)*.7; c=mix(c,vec3(.24,.25,.24),min(line,1.)*.62*(1.-pale));
    vec2 k=q*1.7, id=floor(k), f=fract(k)-.5; float r=hash2(id+vSeed*40.), e=length(f-(vec2(fract(r*37.),fract(r*91.))-.5)*.5); c=mix(c,vec3(.26,.265,.25),smoothstep(.030,.012,abs(e-.13))*step(.80,r)*.7*(1.-pale));
    // Barnacles live where the water runs fastest: on the chin, on the snout and on the edges of the fins.
    float crowd=body?smoothstep(5.2,6.9,p.z)*.66+smoothstep(-6.2,-7.6,p.z)*.30:.30; k=q*8.5; id=floor(k); f=fract(k)-.5; r=hash2(id+3.); vec2 o=f-(vec2(fract(r*57.),fract(r*131.))-.5)*.5; e=length(o); float size=.17+.20*fract(r*17.), shell=smoothstep(size,size-.07,e)*step(1.-crowd*smoothstep(.44,.64,u.r*.6+v.g*.4)*1.3,fract(r*7.7));
    if(shell>0.){ float hole=smoothstep(.09,.05,e); c=mix(c,mix(vec3(.46,.43,.36)*(.6+.6*w.r),vec3(.03),hole),shell); rough=mix(rough,.9,shell); n=normalize(n+(along*o.x+around1*o.y)/max(size,.1)*(1.-hole)*shell*1.5); }
    n=normalize(n+(along*(w.r-.5)+around1*(w.g-.5))*.16+(along*(u.r-.5)+around1*(u.b-.5))*.10);
    if(vMat.x>.9){ c=vec3(.004); rough=.06; n=N; }
  } else {
    int kind=int(vShoal+.5); vec4 coat=uCoat[kind]; coat.rgb=mix(vec3(dot(coat.rgb,vec3(.3,.55,.15))),coat.rgb,.80); float s=vSeed, own=fract(s*13.), z=p.z; vec4 v=noise4(p.zy*vec2(16.,16.)+s*60.);
    vec3 side=mix(vec3(.60,.65,.65),coat.rgb*.68+.03,coat.a)*(.82+.3*own), back=mix(vec3(.035,.085,.095),coat.rgb*coat.rgb*.20+.008,coat.a), belly=mix(vec3(.80,.82,.78),coat.rgb*.45+.45,coat.a*.7), mark=mix(vec3(.018,.040,.050),coat.rgb*coat.rgb*.06+.004,coat.a);
    if(vSkin.z<.5){
      float high=normalize(vSkin.xy+1e-5).y; c=mix(side,back,smoothstep(.18,.72,high+(v.r-.5)*.25)); c=mix(c,belly,smoothstep(-.20,-.78,high)); metal=mix(.34,.08,max(smoothstep(.1,.7,high),coat.a*.75)); rough=.25+.12*v.g;
      // Each kind has its own drawing.
      if(kind==1) c=mix(c,mark,smoothstep(.10,.45,sin(z*88.+sin(high*5.+z*9.)*1.5+s*9.))*smoothstep(.12,.32,high)*.9);
      if(kind==2) c=mix(c,mark,smoothstep(.30,.75,sin(z*27.+1.+.3*sin(high*3.)))*smoothstep(-.75,-.1,high)*.80);
      if(kind==3){ float band=smoothstep(.17,.09,abs(high-.10)); c=mix(c,mark,band*.85); c=mix(c,vec3(.75,.55,.08),smoothstep(.10,.04,abs(high-.34))*.6*(1.-coat.a*.5)); }
      if(kind==4) c=mix(c,mark,smoothstep(.64,.70,noise4(p.zy*52.+s*20.).g)*smoothstep(-.3,.2,high)*.85);
      if(kind==5){ c=mix(c,mark,smoothstep(.030,.020,abs(z-.262+.02*high))*.95); c=mix(c,belly,smoothstep(.022,.012,abs(z+.02))*.75*coat.a); }
      // Scales in rows. Every one of them mirrors a little differently.
      vec2 q=vec2(z*84.,p.y*74.); float row=floor(q.y), px=fwidth(q.x)+fwidth(q.y); q.x+=.5*mod(row,2.); vec2 id=floor(q), f=fract(q)-.5; float seen=smoothstep(1.1,.25,px)*smoothstep(.20,.12,z), edge=smoothstep(.40,.60,length(vec2(f.x-.22,f.y*1.1))), r=hash2(id+s*70.);
      c*=1.-.30*edge*seen; vec3 up1=normalize(cross(along,N)+1e-4); n=normalize(n+(along*((r-.5)*.46+f.x*.30)+up1*((fract(r*31.)-.5)*.40+f.y*.24))*seen);
      // The line along the side, the lid over the gills, the mouth and the eye.
      c*=1.-.45*smoothstep(.0055,.0015,abs(p.y-.028-.05*z*z))*smoothstep(.17,.12,z)*seen;
      float lid=length(vec2(z-.245,p.y*.80)); c*=1.-.62*smoothstep(.010,.002,abs(lid-.088))*smoothstep(.20,.17,z); c*=1.-.8*smoothstep(.006,.002,abs(p.y+.012))*smoothstep(.325,.34,z);
      float e=length(vec2(z-.272,p.y-.022)); if(e<.026){ float ball=smoothstep(.0245,.0225,e); c=mix(c*.4,mix(vec3(.62,.56,.36)*(1.-.4*coat.a),vec3(.003),smoothstep(.0145,.0125,e)),ball); metal=mix(metal,.3*step(.0135,e),ball); rough=mix(rough,.07,ball); n=mix(n,N,ball); }
    } else {
      // A fin: rays with thin skin between them, clear at the edge.
      if(dot(N,uCam-vPos)<0.) n=N=-N;
      float ray=abs(fract(vSkin.y*13.)-.5)*2., far=smoothstep(1.2,.3,fwidth(vSkin.y*13.)); c=mix(side,back,.62)*(.34+.34*mix(.5,smoothstep(.35,.9,ray),far))*(1.-.35*vSkin.x); if(coat.a>.5) c=mix(c,coat.rgb*.28,.45); through=.45; rough=.5; if(vSkin.x>.98-.05*ray*far) discard;
    }
  }
  gl_FragColor=vec4(submerge(lit(c,n,N,vPos,rough,metal,hollow,through),vPos),1.);
}`;
