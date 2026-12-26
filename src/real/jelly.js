// Jellyfish as they are: a clear bell that beats, with canals and organs inside it, frilled arms, and long threads.
// One sees through all of it, so it is laid over the picture from the far side to the near side.
import * as THREE from "../../vendor/three.module.min.js";
import { waterGlsl } from "../render/water.js";

const AROUND = 64;
const [OUTSIDE, INSIDE, ARM, THREAD] = [0, 1, 2, 3];

/** All of one jellyfish. Its bell is there twice: the far side comes before the arms and the near side after them. */
export function jellyShape() {
  const position = [];
  const part = [];
  const out = [];
  const index = [];
  const point = (p, kind, along, across, id, o) => {
    position.push(...p);
    part.push(kind, along, across, id);
    out.push(...o);
  };
  const net = (rows, columns, put, closed) => {
    const first = position.length / 3;
    const wide = closed ? columns : columns + 1;
    for (let i = 0; i <= rows; i++) for (let k = 0; k < wide; k++) put(i / rows, k / columns);
    for (let i = 0; i < rows; i++) for (let k = 0; k < columns; k++) {
      const [a, b] = [first + i * wide + k, first + i * wide + ((k + 1) % wide)];
      index.push(a, a + wide, b, b, a + wide, b + wide);
    }
  };
  const bell = (near) => {
    for (const [kind, wide, high, low, rows] of [[OUTSIDE, 0.5, 0.36, 0, 9], [INSIDE, 0.465, 0.21, -0.02, 6]]) net(rows, AROUND, (s, k) => {
      const [a, turn] = [s * 1.74, k * Math.PI * 2];
      const [r, up] = [Math.sin(a), Math.cos(a)];
      const [x, z] = [Math.cos(turn), Math.sin(turn)];
      // The edge hangs down in sixteen lobes.
      const lobe = Math.max(0, (s - 0.8) / 0.2) ** 2 * Math.abs(Math.cos(turn * 8)) ** 0.7 * 0.055;
      const n = new THREE.Vector3((x * r) / wide, up / high, (z * r) / wide).normalize();
      point([x * r * wide, up * high + low - lobe, z * r * wide], kind, s, near ? 1 : -1, k, [n.x, n.y, n.z]);
    }, true);
  };
  bell(false);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    net(34, 4, (s, k) => point([Math.cos(a) * 0.075, 0.07, Math.sin(a) * 0.075], ARM, s, k * 2 - 1, i, [1.75 + 0.5 * ((i * 0.618) % 1), a, 0]));
  }
  for (let i = 0; i < 18; i++) {
    const a = ((i + 0.3 * Math.sin(i * 5.1)) / 18) * Math.PI * 2;
    net(24, 1, (s, k) => point([Math.cos(a) * 0.485, -0.05, Math.sin(a) * 0.485], THREAD, s, k * 2 - 1, i, [2 + 2.6 * ((i * 0.618) % 1), a, 1]));
  }
  bell(true);
  const attribute = (list, n) => new THREE.Float32BufferAttribute(list, n);
  return { attributes: () => ({ position: attribute(position, 3), aPart: attribute(part, 4), aOut: attribute(out, 3) }), index: new THREE.Uint16BufferAttribute(index, 1) };
}

const vertexShader = /* glsl */ `
uniform float uTime; uniform vec3 uCam;
attribute vec4 aPart, iPlace, iShape; attribute vec3 aOut;
varying vec3 vPos, vNor; varying vec4 vPart; varying vec2 vRound; varying float vThin, vBeat; flat varying float vKind, vSeed;
float t, slow, lean; mat3 turn;
/** How far the bell is drawn together: quickly, and then it opens again slowly. */
float beat(float x){ x=fract(x); return smoothstep(0.,.27,x)*(1.-smoothstep(.27,1.,x)); }
vec3 world(vec3 p){ float x=fract(t); return iPlace.xyz+turn*p*iShape.x+vec3(sin(uTime*.09+iShape.w*50.)*1.5,sin(uTime*.13+iShape.w*30.)*1.1+smoothstep(.05,.45,x)*(1.-smoothstep(.45,1.,x))*.22*iShape.x,0.); }
/** The middle of an arm or a thread, so far down from the bell. It trails behind every beat. */
vec3 strand(float down){
  float n=aPart.w, held=exp(-down*.8), free=aOut.z; vec3 q=vec3(position.xz*(1.-.27*beat(t-.10-down*.07)*held*free)*(1.-.25*free*smoothstep(0.,1.8,down)),position.y-down).xzy;
  float a=slow+down*1.55+n*.45*free, b=slow*1.83+down*4.1+n*2.1; q.x+=sin(a)*.10*down+sin(b)*.020*min(down,1.6); q.z+=cos(a*.87+1.)*.10*down+cos(b*.91)*.020*min(down,1.6);
  q.z+=tan(lean)*down*.72*smoothstep(0.,1.5,down); return q;
}
void main(){
  float s=iShape.w, size=iShape.x, kind=aPart.x, along=aPart.y, across=aPart.z; vKind=floor(s*4.); vSeed=s; vPart=aPart; vThin=1.; vRound=vec2(0.);
  // Large ones beat more slowly.
  t=uTime*(.30+.10*fract(s*7.))/sqrt(max(size,.6))+s*40.; slow=uTime*.42+s*70.; lean=.08+.42*fract(s*17.); vBeat=beat(t);
  float c=cos(iPlace.w), d=sin(iPlace.w), e=cos(lean), f=sin(lean); turn=mat3(c,0.,-d,0.,1.,0.,d,0.,c)*mat3(1.,0.,0.,0.,e,f,0.,-f,e);
  if(kind<1.5){
    float k=beat(t-along*.10), w=along*along; vec3 p=position; vRound=vec2(cos(aPart.w*6.2831853),sin(aPart.w*6.2831853))*along;
    p.xz*=1.-.27*k*w+.05*w*(1.-k); p.y=p.y*(1.+.17*k)-.075*k*w+.035*(1.-k)*w*w; vPos=world(p); vNor=turn*aOut;
  } else {
    float down=along*aOut.x; vec3 here=strand(down);
    if(kind<2.5){
      // A ribbon that is much longer at its sides than in the middle, so it lies in frills.
      float a=aOut.y+1.5708+sin(slow*.5+down*1.4+aPart.w)*.9, wide=.155*smoothstep(0.,.18,along)*pow(max(1.-along,0.),.55)+.012, side=abs(across);
      vec3 x=vec3(cos(a),0.,sin(a)), z=vec3(-x.z,0.,x.x); float frill=(sin(down*27.+across*1.6+aPart.w*2.+slow*1.3)*.055+sin(down*49.+across*2.7+aPart.w*5.)*.025)*side*sqrt(side);
      vPos=world(here+x*across*wide*(1.-.35*side*abs(sin(down*13.+aPart.w)))+z*frill*(1.-.6*along)); vNor=turn*z;
    } else {
      // A thread turns its flat side to the eye. It never gets thinner than a point of the picture, only fainter.
      vec3 a=world(here), b=world(strand(down+.03)), look=a-uCam; float far=length(look), real=size*(.0044*(1.-.7*along)+.0009), wide=max(real,far*.00075); vThin=real/wide;
      vPos=a+normalize(cross(b-a,look))*across*wide; vNor=vec3(0.,1.,0.);
    }
  }
  gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
}`;

const fragmentShader = /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor; varying vec4 vPart; varying vec2 vRound; varying float vThin, vBeat; flat varying float vKind, vSeed;
void main(){
  float part=vPart.x, along=vPart.y; vec3 look=uCam-vPos; float far=length(look); vec3 view=look/far;
  vec3 n=part<1.5?normalize(vNor):normalize(cross(dFdx(vPos),dFdy(vPos))+1e-9); float facing=dot(n,view);
  // The near side is the outside that looks at us, and the inside that looks away. The other half was drawn before the arms.
  if(part<1.5&&(part<.5?facing>0.:facing<0.)!=(vPart.z>0.)) discard;
  if(facing<0.) n=-n; float nv=max(abs(facing),.06);
  int k=int(vKind+.5);
  vec3 flesh=k==0?vec3(.80,.33,.30):k==1?vec3(.42,.62,.84):k==2?vec3(.80,.56,.30):vec3(.56,.34,.84);
  vec3 heart=k==0?vec3(1.,.36,.14):k==1?vec3(.70,.30,.88):k==2?vec3(1.,.74,.42):vec3(.96,.48,.80);
  vec3 mark=k==0?vec3(.62,.07,.11):k==1?vec3(.75,.92,1.):k==2?vec3(.36,.10,.02):vec3(.22,.03,.36);
  vec3 tint=flesh; float thick=.05, own=.05, cover;
  if(part<1.5){
    // Sixteen parts around the middle. sect is 0 in the middle of such a part and 1 where two of them meet.
    float r=length(vRound), a=atan(vRound.y,vRound.x), sect=abs(fract(a*2.5464791+.5)-.5)*2., px=fwidth(r); vec4 v=noise4(vRound*9.+vSeed*50.);
    if(part<.5){
      thick=.045+.05*v.r;
      if(k==0){ float wart=smoothstep(.60,.74,noise4(vRound*34.+vSeed*9.).b)*smoothstep(1.,.5,r); thick+=.30*wart; tint=mix(tint,mark*1.5,wart*.8); }
      if(k==2){ float vee=smoothstep(.15,.05,abs(sect-.95*(r-.28)))*smoothstep(.28,.36,r)*smoothstep(.97,.88,r), spot=smoothstep(.17,.11,r); vee=max(vee,spot); thick+=.55*vee; tint=mix(tint,mark,vee*.92); }
      if(k==3){ float band=smoothstep(.40,.26,sect)*smoothstep(.20,.36,r)*(1.-.4*smoothstep(.75,1.,r)); thick+=.42*band; tint=mix(tint,mark,band*.92); }
    } else {
      // Canals that fork on their way out, rings of muscle, and four horseshoes around the stomach.
      float line=.030/max(r,.12), canal=smoothstep(line+px*3.,line*.3,1.-sect)+smoothstep(line+px*3.,line*.3,abs(sect-.48+.10*v.g))*smoothstep(.42,.60,r); canal*=smoothstep(.16,.24,r);
      float ring=(.5+.5*sin(r*170.+v.g*3.))*smoothstep(.48,.62,r)*smoothstep(.97,.90,r)*smoothstep(.02,.008,px);
      float b=(abs(fract(a*.63661977)-.5))*1.5707963; vec2 q=vec2(r*cos(b)-.31,r*sin(b)); float e=length(q*vec2(1.,.86)), round1=atan(q.y,q.x), fold=.5+.5*sin(round1*17.+v.g*9.+sin(round1*5.+vSeed*30.)*2.), shoe=smoothstep(.026+.040*fold,.010,abs(e-.128-.020*fold+.05*(v.r-.5)))*smoothstep(-.085,-.010,q.x+.05*(v.b-.5));
      thick=.030+.20*canal+.055*ring+(.35+.75*fold)*shoe+.10*smoothstep(.17,.10,r); tint=mix(mix(tint,mix(flesh,heart,.4),canal),heart*(.62+.55*fold),shoe); own+=.10*shoe+.12*canal;
    }
    float seam=smoothstep(.955,.985,r); thick+=.30*seam; tint=mix(tint,mix(flesh,heart,.5),seam*.6); own+=.10*seam;
    cover=1.-exp(-thick/nv);
  } else if(part<2.5){
    vec4 v=noise4(vec2(along*30.+vPart.w*7.,vPart.z*3.+vSeed*20.)); float side=abs(vPart.z); tint=mix(flesh,heart,.35+.3*v.r)*1.05; thick=(.09+.30*v.g*v.g+.34*smoothstep(.40,.0,side)+.16*smoothstep(.72,.90,side))*(1.-.55*along); own=.07;
    cover=(1.-exp(-thick/max(nv,.16)))*smoothstep(1.,.80,side+.25*(v.b-.5))*smoothstep(1.,.86,along);
  } else { float x=vPart.z; cover=sqrt(max(1.-x*x,0.))*.66*vThin*(1.-.75*along)*(.75+.25*sin(along*230.)); tint=mix(flesh,heart,.35); }
  // Close to the glass, and between the glass and the boat, it fades instead of filling the picture.
  cover*=smoothstep(.4,2.2,far)*clearOf(vPos,.4,1.8);
  if(cover<.004) discard;
  // Light goes through it: from above, from the lamp whichever side that is on, and a little of its own that one only sees in the dark.
  float down=clamp((uSea-vPos.y)/uSea,0.,1.15), day=exp(-down*3.1); vec3 top=mix(uTop,vec3(.12,.46,.50),smoothstep(.12,.95,day))*uDay*uAmbient, sum=top*(.80+.62*n.y+.35*caustics(vPos)*day);
  sum+=openWater(-view,vPos.y)*.35; vec3 l; float d; float cone=lampCone(vPos,l,d), gleam=0.; vec3 beam=vec3(0.);
  if(cone>.0005){ beam=uLampColor*lampFade(d)*cone*lampShadow(vPos); sum+=beam*(.10+.30*abs(dot(n,l))); gleam=pow(max(dot(n,normalize(l+view)),0.),140.); }
  for(int i=0;i<POINTS;i++){ vec3 w=uPoint[i].xyz-vPos; float r=length(w), reach=uPoint[i].w; if(r<reach){ float q=1.-r/reach; sum+=uPointColor[i]*q*q*.55/(1.+r*r*.09); } }
  vec3 color=tint*sum+tint*own*(1.+.8*vBeat)*(1.4-day);
  color=submerge(color,vPos)*cover;
  // Its skin is wet and smooth: a glint of the sky, and one of the lamp.
  if(part<.5&&vPart.z>0.){ vec3 r=reflect(-view,n); color+=clearness(far)*(openWater(r,vPos.y)*(.02+.55*pow(1.-nv,4.))*uAmbient+top*pow(max(r.y,0.),26.)*.55+beam*gleam*.5)*smoothstep(.4,2.2,far); }
  gl_FragColor=vec4(color,cover);
}`;

export const jellyMaterial = (uniforms) => new THREE.ShaderMaterial({ uniforms, defines: { REAL: 1 }, vertexShader, fragmentShader, side: THREE.DoubleSide, transparent: true, premultipliedAlpha: true, depthWrite: false });
