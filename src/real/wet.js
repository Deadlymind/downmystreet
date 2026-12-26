// Streets and gardens on the evening the sea came: the rain has just stopped, and everything mirrors the last light.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { houseVertex } from "../world/materials.js";
import { mirror, seaPictures } from "./sea.js";

const rainGlsl = /* glsl */ `
uniform sampler2D uWaves;
/** Where the rain still stands. It gathers in the hollows of the ground, and more says how much of it there is at a place. */
float pool(vec2 w,float high,float more){ vec4 a=noise4(w*.27), b=noise4(w*1.07+9.); return smoothstep(.560,.592,a.r*.60+b.g*.28+noise4(w*4.1).b*.07+more-(high-.5)*.15); }
/** Wet stone is dark and smooth, and a pool lies flat with hardly a ripple on it. */
void rained(inout Stuff m,inout vec3 n,vec2 w,float water,float smooth1){
  m.c*=mix(.58,.22,water); m.rough=mix(clamp(m.rough*(1.-smooth1),.22,1.),.035,water); m.hollow=mix(m.hollow,1.,water); vec2 s=texture2D(uWaves,w*.31).xy*.022; n=normalize(mix(n,vec3(-s.x,1.,-s.y),water));
}
`;

const streetFragment = /* glsl */ `
${waterGlsl}
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
${rainGlsl}
void main(){
  vec2 w=vPos.xz, dx=dFdx(w), dy=dFdy(w), ux=dFdx(vUv), uy=dFdy(vUv); vec4 grain=noise4(w*2.7), wide=noise4(w*.35); float lod=max(length(dx),length(dy)), metal=0.;
  vec3 N=vec3(0.,1.,0.), T=vec3(1.,0.,0.), U=vec3(0.,0.,-1.); Stuff m; float half1=vInfo.z*.5, side=abs(vUv.y), more=0., smooth1=.52;
  float det=ux.x*uy.y-ux.y*uy.x; vec3 A=(dFdx(vPos)*uy.y-dFdy(vPos)*ux.y)*sign(det); A=dot(A,A)>1e-12?normalize(A):T; vec3 B=normalize(cross(N,A)); if(dot(B,(dFdy(vPos)*ux.x-dFdx(vPos)*uy.x)*sign(det))<0.) B=-B;
  vec4 edges=texture2D(uStreets,(w-uTownBox.xy)*uTownBox.z); float d=edges.r; vec2 out1=vec2(dFdx(d)*dy.y-dFdy(d)*dx.y,dFdy(d)*dx.x-dFdx(d)*dy.x)/(dx.x*dy.y-dx.y*dy.x+1e-9); out1/=max(length(out1),.01);
  bool rail=vInfo.y>=1.5, iron=rail&&abs(side-.72)<.045, sleeper=rail&&!iron&&fract(vUv.x/.65)<.38&&side<1.3, stones=vInfo.y<.5&&fract(vInfo.x*13.7)<.5&&vInfo.w<2.5, laid=iron||sleeper||stones||(vInfo.y>=.5&&vInfo.y<1.5);
  if(laid) m=photo(iron?RUST:sleeper?WOOD:vInfo.y<.5?COBBLE:SLABS,sleeper?vUv.yx:vUv,sleeper?ux.yx:ux,sleeper?uy.yx:uy); else { float z=rail?.8:.9; m=loose(rail?CRUST:ASPHALT,vec2(w.x,-w.y)*z,vec2(dx.x,-dx.y)*z,vec2(dy.x,-dy.y)*z,.1); }
  if(vInfo.y<.5){
    if(stones){ T=A; U=B; m.c*=.62; m.n.xy*=1.2; smooth1=.45; }
    else {
      // Mended here and there, with paint that is still white.
      m.c*=.80+.35*wide.r; float patch1=smoothstep(.60,.615,noise4(w*.12+40.).g); m.c*=mix(1.,.72,patch1);
      float blur=max(lod,.01), dash=step(.45,fract(vUv.x/6.6)), line=vInfo.z>5.4?smoothstep(.075+blur,.075-blur*.2,side)*dash:0.; if(vInfo.w>3.5) line=max(line,smoothstep(.08+blur,.08-blur*.2,abs(side-half1*.5))*step(.5,fract(vUv.x/9.)));
      line=max(line,smoothstep(.06+blur,.06-blur*.2,abs(side-half1+.42))*step(1.5,vInfo.w)); m.c=mix(m.c,vec3(.62,.60,.53)*(.75+.5*grain.g),line*smoothstep(.12,.34,m.high*.4+grain.g*.3+wide.r*.3)*.92);
    }
    // Water runs to the gutter and stands there.
    float in1=step(d,.4), face=smoothstep(-.115,-.095,d)*in1; m.c*=1.-.30*smoothstep(-.7,-.12,d)*in1; m.hollow*=mix(1.,.55,smoothstep(-.40,-.11,d)*in1); more=(.105*smoothstep(-1.5,-.25,d)-.5*smoothstep(-.14,-.10,d))*in1-.012;
    if(face>.01&&!stones){ m.c=mix(m.c,vec3(.27,.255,.225)*(.7+.6*grain.r),face); vec3 to=normalize(vec3(-out1.x,.25,-out1.y)); N=normalize(mix(N,to,face)); m.hollow=mix(m.hollow,.8,face); }
  } else if(vInfo.y<1.5){
    T=A; U=B; float slab=hash2(floor(vUv/vec2(.6,.3))+3.); m.c*=.78+.30*slab; m.n.xy*=1.3; m.n=normalize(m.n+vec3(hash2(floor(vUv/vec2(.6,.3)))-.5,slab-.5,0.)*.10); more=-.045;
    if(vInfo.w>.5&&d<.17){ float joint=smoothstep(.02,.0,abs(d-.17)); m.c=vec3(.31,.295,.26)*(.7+.5*grain.r)*(1.-.6*joint); m.n=normalize(vec3((grain.gb-.5)*.3,1.)); more=-.5; }
  } else {
    if(!laid) dye(m,CRUST,vec3(.15,.14,.13),.9); T=A; U=B; more=-.5; if(sleeper) m.c*=.6; if(iron){ metal=.7; m.c=vec3(.36,.34,.32); m.rough=.45; smooth1=.2; N=normalize(N+B*sign(vUv.y)*smoothstep(.02,.045,abs(side-.72))*.8); }
  }
  float water=pool(w,m.high,more)*smoothstep(150.,60.,length(vPos-uCam)); vec3 n=turned(m.n,T,U,N,.9); rained(m,n,w,water,smooth1);
  gl_FragColor=vec4(submerge(lit(m.c,n,vec3(0.,1.,0.),vPos,m.rough,metal,mix(1.,m.hollow,.85),0.),vPos),1.);
}`;

const groundVertex = /* glsl */ `
varying vec3 vPos; varying vec2 vLand; attribute vec2 aLand;
void main(){ vec4 w=modelMatrix*vec4(position,1.); vLand=aLand; w.y=aLand.y>.5?-.35:-.01; vPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w; }`;
const groundFragment = /* glsl */ `
${waterGlsl}
varying vec3 vPos; varying vec2 vLand;
${rainGlsl}
void main(){
  vec2 w=vPos.xz, q=vec2(w.x,-w.y), dx=dFdx(q), dy=dFdy(q); vec4 wide=noise4(w*.5), g=noise4(w*3.1), fine=noise4(w*15.); float far=length(vPos-uCam), lod=max(length(dx),length(dy));
  float lake=smoothstep(.44,.56,vLand.y+(wide.r-.5)*.22), lawn=smoothstep(.40,.60,vLand.x+(wide.r-.5)*.62+(g.r-.5)*.22+(fine.g-.5)*.10); vec3 T=vec3(1.,0.,0.), U=vec3(0.,0.,-1.), N=vec3(0.,1.,0.), n; float through=0.;
  Stuff m=photo(SLABS,q,dx,dy); m.c*=.8+.3*wide.g;
  if(lawn>.004){
    // Grass from further away. Near by, blades stand on it, so there it is their shade.
    Stuff k=loose(MOSS,q*1.1,dx*1.1,dy*1.1,.4); vec3 green=mix(vec3(.070,.118,.026),vec3(.150,.170,.046),wide.g*.6+g.b*.5); dye(k,MOSS,green*(.62+.55*fine.g),.93); k.c=mix(k.c,vec3(.115,.082,.045)*(.6+.8*g.r),smoothstep(.70,.82,wide.b*.6+g.g*.4)*.7); k.n=normalize(vec3(k.n.xy*1.5+(fine.rb-.5)*.7*smoothstep(.05,.01,lod),k.n.z)); k.rough=.9; k.hollow*=mix(.55,1.,smoothstep(6.,26.,far)); m=cover(m,k,lawn,.22);
  }
  float water=pool(w,m.high,mix(-.02,-.10,lawn))*smoothstep(150.,60.,far); n=turned(m.n,T,U,N,1.); rained(m,n,w,water,mix(.42,.05,lawn));
  if(lake>.0){ vec2 s=texture2D(uWaves,w/11.).xy*.11; n=normalize(mix(n,vec3(-s.x,1.,-s.y),lake)); m.c=mix(m.c,vec3(.006,.013,.014),lake); m.rough=mix(m.rough,.05,lake); m.hollow=mix(m.hollow,1.,lake); }
  gl_FragColor=vec4(submerge(lit(m.c,n,N,vPos,m.rough,0.,mix(1.,m.hollow,.85),0.),vPos),1.);
}`;

const make = (vertexShader, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms: uniformsWith({ ...mirror, uWaves: seaPictures.uWaves }), defines: { REAL: 1, FILM: 1, POOLS: 1 }, vertexShader, fragmentShader, ...more });
export const wetStreets = () => make(houseVertex, streetFragment, { polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide });
export const wetGround = () => make(groundVertex, groundFragment);
