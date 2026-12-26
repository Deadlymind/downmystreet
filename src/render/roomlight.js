// The light inside your house: what is left of the day behind the windows, the lamp of the boat that waits outside, and
// your own lamp. Everything in the rooms is painted with it.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "./water.js";

/** How many openings in the front wall let light in. */
export const HOLES = 8;

/** What only the rooms need to know. */
export const here = {
  // 1 in the realistic look.
  uOlive: { value: 0 },
  // The net of daylight: from where and how much, and how open each place is.
  uWay: { value: null },
  uAiry: { value: null },
  uNetFrom: { value: new THREE.Vector3() },
  uNetSize: { value: new THREE.Vector3(1, 1, 1) },
  uNetCell: { value: 0.25 },
  // The windows and the door: middle (x, y) and half their size, in the measures of the house.
  uHole: { value: Array.from({ length: HOLES }, () => new THREE.Vector4()) },
  // Two lights that look in from the street, where they are and how bright: the lamp of the boat that waits there shines
  // into one room, and the lit windows of the Night Bus shine into all of them.
  uWait: { value: [new THREE.Vector4(0, 0, -3, 0), new THREE.Vector4(0, 0, -3, 0)] },
  uWaitColor: { value: new THREE.Color(1, 0.72, 0.4) },
  uLit: { value: new THREE.Vector4() },
  uEvery: { value: 0 },
  // Where the walls beside the hall stand: light from a window stays in its own room.
  uWall: { value: 1 },
  uBright: { value: 1 },
  // How long the lamp has shone on the stars under the ceiling of the small room.
  uCharge: { value: 0 },
  // The last air, in the small room: how high the water stands there, and whether you are in it.
  uLevel: { value: 0 },
  uAir: { value: 0 },
  // Only the realistic look uses this: the near and the far end of what the lamp can see.
  uLens: { value: new THREE.Vector2(0.06, 16) },
};

/** The night over the small room: how much of a place is painted with light paint, and how much that glows. */
export const skyGlsl = /* glsl */ `
float star(vec2 p,float r){ float a=atan(p.x,p.y); a=abs(mod(a+.6283,1.2566)-.6283); return length(p)-r*mix(1.,.42,smoothstep(0.,.6283,a)); }
vec2 painted(vec2 p,vec2 size,float aa){
  vec2 q=p/.42; vec2 id=floor(q); float h=hash2(id+11.); q=fract(q)-.5-(vec2(fract(h*37.),fract(h*91.))-.5)*.55; float a=h*6.28; q=mat2(cos(a),sin(a),-sin(a),cos(a))*q;
  float s=star(q,.10+.12*fract(h*7.3)), on=smoothstep(aa*3.,-aa*3.,s); float glow=(on+exp(-max(s,0.)*16.)*.16)*(.75+.5*fract(h*53.));
  vec2 m=p-size*vec2(.76,.30); float moon=max(length(m)-.24,.215-length(m-vec2(.10,.05))), full=smoothstep(aa*1.5,-aa*1.5,moon);
  return vec2(max(on,full),max(glow,full+exp(-max(moon,0.)*7.)*.12));
}`;

/** Where a place is in the house, and what comes in there from outside. */
export const roomHead = /* glsl */ `
precision highp sampler3D;
#define HOLES ${HOLES}
uniform sampler3D uWay, uAiry; uniform vec3 uNetFrom, uNetSize; uniform float uNetCell, uBright, uCharge;
uniform vec4 uHole[HOLES], uWait[2], uLit; uniform vec3 uWaitColor; uniform float uWall, uLevel, uAir, uEvery;
const vec3 DAYLIGHT=vec3(.055,.27,.32);
/** From the measures of the town into those of the house: along the front wall, up, and inwards. */
vec3 toHouse(vec3 d){ return vec3(dot(d.xz,uHouse.zw),d.y,dot(d.xz,vec2(-uHouse.w,uHouse.z))); }
vec3 placeInHouse(vec3 pos){ return toHouse(pos-vec3(uHouse.x,0.,uHouse.y)); }
float roomOf(float x){ return step(uWall,x)-step(uWall,-x); }
/** Whether light from a place outside comes through a window to a place in the rooms: past both sides of the wall and the bars. */
float comesIn(vec3 q,vec3 from){
  float k=1./(q.z-from.z), blur=.010+.022*max(q.z,0.), got=0., room=roomOf(q.x); bool high=q.y>uLit.z;
  vec2 a=mix(from.xy,q.xy,min(1.,(.06-from.z)*k)), b=mix(from.xy,q.xy,min(1.,(.30-from.z)*k));
  for(int i=0;i<HOLES;i++){
    vec4 o=uHole[i]; if(o.w<.01) break; if(high!=(o.y>uLit.z)||roomOf(o.x)!=room) continue;
    vec2 e=o.zw-max(abs(a-o.xy),abs(b-o.xy)), bar=abs(a-o.xy-vec2(0.,o.w*.32));
    got+=smoothstep(-blur,blur,e.x)*smoothstep(-blur,blur,e.y)*(i==0?1.:smoothstep(.016-blur,.016+blur,bar.x)*smoothstep(.016-blur,.016+blur,bar.y));
  }
  return min(got,1.);
}
bool inLitRoom(vec3 q){ return uWait[0].w+uWait[1].w>.001&&(uEvery>.5||(q.x>uLit.x&&q.x<uLit.y&&q.y<uLit.z&&q.z<uLit.w)); }
const vec3 FALL=vec3(.20,-.66,.72);
`;

/** Light in the rooms. The rest of the sea knows nothing about it. */
export const roomGlsl = /* glsl */ `
${roomHead}
/** All the light that reaches a surface in the house, times its colour. */
vec3 roomShine(vec3 albedo,vec3 n,vec3 pos,float gloss,float through,float corner){
  vec3 q=placeInHouse(pos), m=toHouse(n), view=normalize(uCam-pos);
  // Daylight from the windows, and what the walls hand on.
  vec3 at=((q+m*.13-uNetFrom)/uNetCell+.5)/uNetSize; vec4 w=texture(uWay,at); float open=texture(uAiry,at).r;
  vec3 way=w.xyz*2.-1.; float amount=w.w*w.w*1.6; open=(.30+.70*smoothstep(.10,.95,open))*corner;
  float face=max(dot(m,way),0.)*1.7+max(-dot(m,way),0.)*through+(1.-length(way))*(.40+.18*m.y)+.10;
  vec3 sum=albedo*(DAYLIGHT*amount*face*uDay*uBright*3.4+vec3(.0030,.0095,.0125)*(1.+.5*m.y)*uDay)*open;
  // Where it falls straight through a window, the waves above draw on the floor.
  if(q.z>.02){ float direct=comesIn(q,q-FALL*(1.+(q.z+4.)/FALL.z)); if(direct>.001) sum+=albedo*DAYLIGHT*direct*max(dot(m,-FALL),0.)*(.8+3.2*caustics(vec3(q.x*2.6,0.,q.z*2.6)))*uDay*uBright*open; }
  // Your lamp.
  vec3 l; float d; float cone=lampCone(pos,l,d);
  if(cone>.0005){
    float nl=dot(n,l); float lit1=max(nl,0.)+max(-nl,0.)*through;
    vec3 lit=uLampColor*lampFade(d)*cone*lampShadow(pos+n*(.012+.006*d)*sign(nl));
    float s=pow(max(dot(n,normalize(l+view)),0.),mix(12.,170.,gloss))*gloss*2.2;
    sum+=lit*(albedo*lit1*mix(.7,1.,open)+s);
  }
  // What looks in from the street.
  if(inLitRoom(q)&&q.z>.02) for(int i=0;i<2;i++) if(uWait[i].w>.002){
    float lit=comesIn(q,uWait[i].xyz); vec3 to=uWait[i].xyz-q; float far=length(to); to/=far;
    float nl=dot(m,to); sum+=uWaitColor*uWait[i].w*lit*(albedo*(max(nl,0.)+max(-nl,0.)*through+.03)+pow(max(dot(m,normalize(to+toHouse(view))),0.),mix(10.,90.,gloss))*gloss*1.3)/(1.+far*far*.018)*(.86+.4*caustics(vec3(q.x*3.,q.y,q.z*3.)));
  }
  // The first two of the shared lights are in the house. The others are out in the street and do not come through walls.
  for(int i=0;i<2;i++){
    vec3 v=uPoint[i].xyz-pos; float r=length(v), reach=uPoint[i].w;
    if(r<reach){ float f=1.-r/reach; float nl=dot(n,v/r); sum+=uPointColor[i]*(albedo*(max(nl,0.)*.8+.2+max(-nl,0.)*through))*f*f/(1.+r*r*.25)*mix(.6,1.,open); }
  }
  if(uAir>.01&&q.y>uLevel) sum+=albedo*(uLampColor*.20+vec3(.015,.06,.07)*uDay)*uAir*caustics(vec3(q.x*8.+q.y*5.,0.,q.z*8.+q.y*3.))*(m.y<-.5?1.:.45)*smoothstep(3.2,.6,length(pos-uCam));
  return sum;
}
`;

/** The light that hangs in the water behind the windows: what is left of the day, and the lamp of the boat. */
const shaftGlsl = /* glsl */ `
{
  vec3 a=placeInHouse(uCam), v=toHouse(dir); float t0=0., t1=min(far,15.);
  if(abs(v.z)>1e-4){ float p=(.30-a.z)/v.z, q=(6.4-a.z)/v.z; t0=max(t0,min(p,q)); t1=min(t1,max(p,q)); } else if(a.z<.3||a.z>6.4) t1=0.;
  if(t1>t0){
    float len=(t1-t0)/float(SHAFTS), day=0., lamp=0.;
    for(int i=0;i<SHAFTS;i++){
      vec3 q=a+v*(t0+(float(i)+jitter)*len); vec3 drift=q*.9+vec3(uTime*.03,-uTime*.02,uTime*.025); float dust=.35+1.5*noise4(drift.xz*1.7+drift.y*vec2(.9,1.3)).g;
      day+=comesIn(q,q-FALL*(1.+(q.z+4.)/FALL.z))*exp(-q.z*.42)*dust;
      if(inLitRoom(q)) for(int k=0;k<2;k++) if(uWait[k].w>.002){ vec3 to=uWait[k].xyz-q; lamp+=uWait[k].w*comesIn(q,uWait[k].xyz)*dust/(1.+dot(to,to)*.03); }
    }
#ifdef CORNERS
    sum+=(DAYLIGHT*day*uDay*uBright*.50+uWaitColor*lamp*.015)*len;
#else
    sum+=(DAYLIGHT*day*uDay*uBright*.62+uWaitColor*lamp*.030)*len;
#endif
  }
}`;

/** How some things move by themselves, and which have a skin of their own. All of them share one shader, or a browser would need many seconds to build it. */
const MOVES = ["", "fish", "balloon", "umbrella", "crab", "octopus"];
const SKINS = ["", "octopus", "brush", "hose"];

export const thingVertex = /* glsl */ `
attribute vec3 aColor; attribute vec4 aMat; attribute float aSway;
uniform float uTime, uMood, uDip; uniform vec3 uCam, uTint; uniform int uMove;
varying vec3 vPos, vNor, vColor, vIn; varying vec4 vMat;
#ifdef REAL
attribute vec4 aOwn; varying vec4 vOwn; uniform int uSkin;
#endif
void move(inout vec3 p,inout vec3 n,float seed){
  if(uMove==1){ // A tail that beats.
    float k=.35-p.z, t=uTime*(9.+seed*5.)+seed*40.; p.x+=sin(t+p.z*6.)*.136*k*k; n.x+=cos(t+p.z*6.)*.25*k;
  } else if(uMove==2){ // A string that hangs from a balloon.
    float k=max(0.,-.17-p.y); p.x+=sin(uTime*1.1+p.y*7.+seed*30.)*.05*k; p.z+=cos(uTime*.9+p.y*6.+seed*20.)*.05*k;
  } else if(uMove==3){ // An umbrella that swims like a jellyfish.
    float beat=sin(uTime*1.15), open=smoothstep(-.02,.3,p.y), r=length(p.xz); p.xz*=1.-open*(.10+.10*beat)*smoothstep(.05,.5,r); p.y-=open*r*r*(.10+.16*beat);
  } else if(uMove==4){ // Legs that walk.
    float leg=step(.5,abs(aSway))*uMood; p.y+=max(0.,sin(uTime*11.+aSway*2.1))*.010*leg; p.z+=cos(uTime*11.+aSway*2.1)*.008*leg;
  } else if(uMove==5) p.y+=uDip*(1.-smoothstep(.20,.34,max(abs(p.x),p.z))); // A head that sinks while the arms hold on.
}
void main(){
  vec3 p=position, n=normal; vIn=position; vColor=aColor; vMat=aMat; float seed=0.; mat4 place=modelMatrix;
#ifdef USE_INSTANCING
  place=modelMatrix*instanceMatrix; seed=fract(float(gl_InstanceID)*.6180339+.137);
#endif
#ifdef REAL
  vOwn=aOwn; vOwn.w=fract(aOwn.w+seed); if(uSkin==3) vOwn.x=aColor.b;
#endif
#ifdef USE_INSTANCING_COLOR
  vColor*=instanceColor;
#endif
  if(uMove>0) move(p,n,seed);
  vec4 w=place*vec4(p,1.);
  // The sea never stands quite still, and you push some of it ahead of you.
  float sway=uMove==4?0.:aSway; w.xyz+=vec3(sin(uTime*.71+p.z*1.7+p.y*2.1),sin(uTime*.9+p.x*3.)*.25,cos(uTime*.57+p.x*1.9+p.y*1.6))*sway;
  vec3 d=w.xyz-uCam; float r=dot(d,d); w.xyz+=normalize(d+vec3(1e-4))*exp(-r*2.6)*sway*2.4;
  vPos=w.xyz; vNor=normalize(mat3(place)*n); gl_Position=projectionMatrix*viewMatrix*w;
}`;

/** The hose, and somebody in the bath. */
export const skinGlsl = /* glsl */ `
void skin(inout vec3 c,inout float gloss,vec4 g){
  if(uSkin==3){ // Rubber with a brass wire around it. The colour of a corner says how far along it is.
    float k=abs(fract(vColor.b*26.)-.5), wire=smoothstep(.30,.36,k); c=mix(vec3(.30,.055,.030),vec3(.62,.37,.10),wire)*(.75+.4*g.r)*mix(.6,1.,smoothstep(.0,.16,abs(k-.33))); gloss=mix(.35,.95,wire); return;
  }
  // Nobody sees the octopus as long as it looks like the tiles behind it. Then it blushes.
  vec2 q=vec2(vIn.x+vIn.z*.35,vIn.y+.06)/.15; vec2 e=min(fract(q),1.-fract(q)); float joint=smoothstep(.07,.03,min(e.x,e.y)); vec2 k=abs(fract(q)-.5); vec3 tile=mix(vec3(.74,.70,.60),vec3(.30,.28,.24),joint*.8); tile=mix(tile,vec3(.03,.10,.36),smoothstep(.80,.84,k.x+k.y));
  vec4 k1=noise4(vIn.xy*30.+vIn.zz*vec2(19.,23.)), k2=noise4(vIn.zy*70.+vIn.x*41.); float spot=smoothstep(.60,.74,k1.b*.8+k2.a*.2);
  vec3 warm=mix(vec3(.46,.046,.020),vec3(.80,.19,.055),smoothstep(.2,.8,noise4(vIn.xy*60.+vIn.z*50.).r*.6+k1.b*.4)); warm=mix(warm,vec3(.95,.60,.30),spot*.8)*(.70+.6*k2.a); warm=mix(warm,vec3(.88,.62,.46),step(.00005,vMat.y));
  float turn=smoothstep(.0,.35,uMood*1.4-noise4(vIn.xy*3.+vIn.z*2.).r*.4), own=uSkin==1?1.:step(.9,vColor.b);
  c=mix(c,mix(tile,warm,turn)*(.75+.4*g.r),own); gloss=mix(gloss,mix(.55,.65,turn),own);
}`;

const thingFragment = /* glsl */ `
${waterGlsl}
${roomGlsl}
uniform vec3 uTint; uniform float uGlow, uDust, uMood; uniform int uSkin;
varying vec3 vPos, vNor, vColor, vIn; varying vec4 vMat;
${skinGlsl}
void main(){
  vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n;
  vec4 g=noise4(vIn.xz*9.+vIn.y*vec2(7.,4.)), w=noise4(vIn.xz*2.3+vIn.y*1.7);
  vec3 c=vColor*uTint*(.80+.38*g.r); float gloss=vMat.x;
  if(uSkin>0) skin(c,gloss,g);
  float dust=smoothstep(.55,1.05,n.y*.82+g.g*.45-.05)*uDust, moss=smoothstep(.64,.80,w.g*.62+g.r*.30+n.y*.05)*uDust;
  c=mix(c,vec3(.12,.18,.08)*(.6+.8*g.r),moss*.55); c=mix(c,vec3(.35,.34,.27)*(.7+.5*g.r),dust*.55); gloss*=1.-max(moss*.7,dust);
  n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*.10);
  vec3 color=roomShine(c,n,vPos,gloss,vMat.w,1.)+vColor*uTint*vMat.y*uGlow;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

export const flatShadow = "void main(){ gl_FragColor=vec4(1.); }";

/** A material for things in the house, and the one that throws their shadow. `thin` things show from both sides. */
export function roomMaterial({ thin = true, dust = 1, move = "", skin = "" } = {}) {
  const uniforms = uniformsWith({ ...here, uTint: { value: new THREE.Color(1, 1, 1) }, uGlow: { value: 1 }, uDust: { value: dust }, uMood: { value: 0 }, uDip: { value: 0 }, uMove: { value: MOVES.indexOf(move) }, uSkin: { value: SKINS.indexOf(skin) } });
  const picture = new THREE.ShaderMaterial({ uniforms, vertexShader: thingVertex, fragmentShader: thingFragment, side: thin ? THREE.DoubleSide : THREE.FrontSide });
  picture.userData.room = "thing";
  const shadow = new THREE.ShaderMaterial({ uniforms, vertexShader: thingVertex, fragmentShader: flatShadow, side: THREE.DoubleSide });
  return { picture, shadow };
}

/** The beams for a house with rooms, for the pipeline. */
export const roomBeams = (pipe, steps = 14) => pipe.beamIn(`#define SHAFTS ${steps}\n${roomGlsl}`, shaftGlsl, here);
