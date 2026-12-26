// Streets and sand made of photos. Sand creeps over the edges of the asphalt grain by grain, curbs follow every bend.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { houseVertex } from "../world/materials.js";
import { grownGlsl } from "./grown.js";

/** How high the sand lies, with its small hills. They fade out where the coarse ground of the distance begins. */
const sandGlsl = /* glsl */ `
uniform vec4 uGrid;
float hills(vec2 w){ float a=textureLod(uNoise,w*.0052,0.).r-.5, b=textureLod(uNoise,w*.0147+.3,0.).g-.5, c=textureLod(uNoise,w*.0361+.7,0.).g-.5; return (a*.34+b*.17+c*.09)*smoothstep(76.,52.,max(abs(w.x-uGrid.x),abs(w.y-uGrid.y))); }
float sandAt(vec2 w){ return textureLod(uGround,(w-uGroundBox.xy)*uGroundBox.zw,0.).r+hills(w); }
`;
const bedGlsl = /* glsl */ `
/** The bed of the sea: sand with shells and little stones, ripples, crumbs of coral, and a green breath of weed. */
Stuff bed(vec2 w,vec2 dx,vec2 dy,out vec3 bent){
  vec4 a=noise4(w*.41), b=noise4(w*1.9+7.); vec2 q=vec2(w.x,-w.y), gx=vec2(dx.x,-dx.y), gy=vec2(dy.x,-dy.y); float lod=max(length(dx),length(dy));
  Stuff m=loose(SAND,q*.8,gx*.8,gy*.8,.3); dye(m,SAND,mix(vec3(.245,.215,.165),vec3(.33,.295,.225),a.r),.75);
  float gravel=smoothstep(.50,.72,a.g*.55+b.r*.45); if(gravel>.01){ Stuff k=loose(CRUST,q*.62,gx*.62,gy*.62,.8); dye(k,CRUST,vec3(.235,.21,.165),.8); k.c=mix(k.c,vec3(.200,.180,.140),.35); m=cover(m,k,gravel*.95,.20); m.n.xy*=1.+.4*gravel; }
  // Ripples stand across the slow current and bend around everything.
  float run=w.x*15.5+w.y*6.8+a.g*46.+a.b*17.+b.g*5.5, tall=(1.-gravel)*smoothstep(.055,.010,lod)*smoothstep(.34,.60,a.b*.35+a.r*.4+noise4(w*.13+3.).g*.35); float wave=sin(run), crest=pow(.5+.5*wave,1.5);
  bent=vec3(.92,0.,.40)*cos(run)*.34*tall; m.c*=1.+(crest-.45)*.26*tall; m.hollow*=1.-(1.-crest)*.26*tall; m.high=mix(m.high,crest,tall*.4);
  m.c=mix(m.c,m.c*vec3(.50,.54,.32),smoothstep(.52,.80,a.g*.6+b.b*.4)*.75); m.rough=.95; return m;
}
`;

const streetFragment = /* glsl */ `
${waterGlsl}
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
${grownGlsl}
${sandGlsl}
${bedGlsl}
void main(){
  if(indoors(vPos)) discard;
  vec2 w=vPos.xz, dx=dFdx(w), dy=dFdy(w), ux=dFdx(vUv), uy=dFdy(vUv); vec4 grain=noise4(w*2.7), wide=noise4(w*.35); float lod=max(length(dx),length(dy)), metal=0.;
  float over=sandAt(w)-vPos.y; vec3 N=vec3(0.,1.,0.), T=vec3(1.,0.,0.), U=vec3(0.,0.,-1.); Stuff m; float half1=vInfo.z*.5, side=abs(vUv.y), grow=.22;
  // Along the street and across it, for everything that was laid in rows.
  float det=ux.x*uy.y-ux.y*uy.x; vec3 A=(dFdx(vPos)*uy.y-dFdy(vPos)*ux.y)*sign(det); A=dot(A,A)>1e-12?normalize(A):T; vec3 B=normalize(cross(N,A)); if(dot(B,(dFdy(vPos)*ux.x-dFdx(vPos)*uy.x)*sign(det))<0.) B=-B;
  vec4 edges=texture2D(uStreets,(w-uTownBox.xy)*uTownBox.z); float d=edges.r; vec2 out1=vec2(dFdx(d)*dy.y-dFdy(d)*dx.y,dFdy(d)*dx.x-dFdx(d)*dy.x)/(dx.x*dy.y-dx.y*dy.x+1e-9); out1/=max(length(out1),.01);
  // Laid in rows, or poured. The sleepers and rails of a railway lie in coarse stones.
  bool rail=vInfo.y>=1.5, iron=rail&&abs(side-.72)<.045, sleeper=rail&&!iron&&fract(vUv.x/.65)<.38&&side<1.3, laid=iron||sleeper||(vInfo.y>=.5&&vInfo.y<1.5)||(vInfo.y<.5&&fract(vInfo.x*13.7)<.5&&vInfo.w<2.5);
  if(laid) m=photo(iron?RUST:sleeper?WOOD:vInfo.y<.5?COBBLE:SLABS,sleeper?vUv.yx:vUv,sleeper?ux.yx:ux,sleeper?uy.yx:uy); else { float z=rail?.8:.9; m=loose(rail?CRUST:ASPHALT,vec2(w.x,-w.y)*z,vec2(dx.x,-dx.y)*z,vec2(dy.x,-dy.y)*z,.1); }
  if(vInfo.y<.5){
    bool stones=fract(vInfo.x*13.7)<.5&&vInfo.w<2.5;
    if(stones){ T=A; U=B; m.c*=.62; m.n.xy*=1.3; }
    else {
      m.c*=.80+.4*wide.r;
      float blur=max(lod,.01), dash=step(.45,fract(vUv.x/6.6)), line=vInfo.z>5.4?smoothstep(.075+blur,.075-blur*.2,side)*dash:0.; if(vInfo.w>3.5) line=max(line,smoothstep(.08+blur,.08-blur*.2,abs(side-half1*.5))*step(.5,fract(vUv.x/9.)));
      line=max(line,smoothstep(.06+blur,.06-blur*.2,abs(side-half1+.42))*step(1.5,vInfo.w)); m.c=mix(m.c,vec3(.52,.50,.43)*(.6+.8*grain.g),line*smoothstep(.34,.60,m.high*.5+grain.g*.35+wide.r*.35)*.85);
    }
    // The gutter, and the face of the curb stone.
    float face=smoothstep(-.115,-.095,d)*step(d,.4); m.c*=1.-.45*smoothstep(-.7,-.12,d)*step(d,.4); m.hollow*=mix(1.,.45,smoothstep(-.45,-.11,d)*step(d,.4)); grow+=.25*smoothstep(-.9,-.1,d)*step(d,.4);
    if(face>.01&&!stones){ m.c=mix(m.c,vec3(.23,.215,.185)*(.7+.6*grain.r),face); vec3 to=normalize(vec3(-out1.x,.25,-out1.y)); N=normalize(mix(N,to,face)); m.hollow=mix(m.hollow,.8,face); }
  } else if(vInfo.y<1.5){
    T=A; U=B; float slab=hash2(floor(vUv/vec2(.6,.3))+3.); m.c*=.70+.35*slab; m.n.xy*=1.5; m.n=normalize(m.n+vec3(hash2(floor(vUv/vec2(.6,.3)))-.5,slab-.5,0.)*.14);
    if(vInfo.w>.5&&d<.17){ float joint=smoothstep(.02,.0,abs(d-.17)); m.c=vec3(.25,.235,.20)*(.65+.6*grain.r)*(1.-.6*joint); m.n=normalize(vec3((grain.gb-.5)*.4,1.)); }
  } else {
    if(!laid) dye(m,CRUST,vec3(.13,.12,.11),.9); T=A; U=B; if(sleeper) m.c*=.6;
    if(iron){ metal=.4; N=normalize(N+B*sign(vUv.y)*smoothstep(.02,.045,abs(side-.72))*.8); }
  }
  sunken(m,metal,w,dx,dy,grow+.18*(wide.g-.4),vInfo.x);
  vec3 n=turned(m.n,T,U,N,1.3);
  // Mud in every joint, then sand where the hills reach over the street.
  vec3 ripple; float mud=smoothstep(.25,.75,wide.r*.6+grain.r*.3+.12); float cov=smoothstep(-.045,.030,over+(grain.r-.5)*.07+(wide.r-.5)*.05-(m.high-.5)*.05+mud*.035);
  if(cov>.004){ Stuff s1=bed(w,dx,dy,ripple); m=melt(m,s1,cov); n=normalize(mix(n,normalize(vec3(s1.n.x*.9,1.,-s1.n.y*.9)+ripple),cov)); metal*=1.-cov; }
  gl_FragColor=vec4(submerge(lit(m.c,n,vec3(0.,1.,0.),vPos,m.rough,metal,m.hollow,0.),vPos),1.);
}`;

const sandVertex = /* glsl */ `
varying vec3 vPos, vNor; uniform sampler2D uGround, uNoise; uniform vec4 uGroundBox;
${sandGlsl}
#ifdef NEAR
uniform float uCell; uniform vec2 uAt;
void main(){ vec2 w=position.xz*uCell+uAt; vPos=vec3(w.x,sandAt(w),w.y); vNor=vec3(0.,1.,0.); gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.); }
#else
void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=normal; gl_Position=projectionMatrix*viewMatrix*w; }
#endif`;
const sandFragment = /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor;
${sandGlsl}
${bedGlsl}
uniform float uInner;
void main(){
  if(indoors(vPos)) discard; vec2 w=vPos.xz; vec2 off=abs(w-uGrid.xy);
#ifdef NEAR
  if(max(off.x,off.y)<uInner) discard;
  const float e=.32; vec3 N=normalize(vec3(sandAt(w-vec2(e,0.))-sandAt(w+vec2(e,0.)),2.*e,sandAt(w-vec2(0.,e))-sandAt(w+vec2(0.,e))));
#else
  if(max(off.x,off.y)<79.) discard;
  vec3 N=normalize(vNor);
#endif
  vec3 bent; Stuff m=bed(w,dFdx(w),dFdy(w),bent); vec3 n=normalize(N+vec3(m.n.x,0.,-m.n.y)*.9+bent);
  gl_FragColor=vec4(submerge(lit(m.c,n,N,vPos,m.rough,0.,m.hollow,0.),vPos),1.);
}`;

const grid = { value: new THREE.Vector4(0, 0, 0, 0) };
export const realStreets = () => new THREE.ShaderMaterial({ uniforms: uniformsWith({ uGrid: grid }), defines: { REAL: 1 }, vertexShader: houseVertex, fragmentShader: streetFragment, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, side: THREE.DoubleSide });
export const realSand = () => new THREE.ShaderMaterial({ uniforms: uniformsWith({ uGrid: grid, uInner: { value: 0 } }), defines: { REAL: 1 }, vertexShader: sandVertex, fragmentShader: sandFragment });

/** Fine ground around the player: small hills one can see over, in two grids that move along. */
export class NearSand {
  constructor() {
    this.group = new THREE.Group();
    this.levels = [[0.25, 88, 0], [1, 80, 21]].map(([cell, half, inner]) => {
      const n = half * 2 + 1;
      const position = new Float32Array(n * n * 3);
      const index = new Uint32Array((n - 1) * (n - 1) * 6);
      for (let j = 0, k = 0, t = 0; j < n; j++)
        for (let i = 0; i < n; i++, k++) {
          position.set([i - half, 0, j - half], k * 3);
          if (i < n - 1 && j < n - 1) index.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], t), (t += 6);
        }
      const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(position, 3)).setIndex(new THREE.BufferAttribute(index, 1));
      const material = new THREE.ShaderMaterial({ uniforms: uniformsWith({ uGrid: grid, uInner: { value: inner }, uCell: { value: cell }, uAt: { value: new THREE.Vector2() } }), defines: { REAL: 1, NEAR: 1 }, vertexShader: sandVertex, fragmentShader: sandFragment });
      const mesh = Object.assign(new THREE.Mesh(g, material), { frustumCulled: false });
      this.group.add(mesh);
      return { mesh, cell, material };
    });
  }
  /** Without the fine waves the coarser ones go on right up to the player. */
  light(on) {
    const [fine, wide] = this.levels;
    fine.mesh.visible = !on;
    wide.material.uniforms.uInner.value = on ? 0 : 21;
  }
  update({ x, z }) {
    grid.value.set(Math.round(x / 4) * 4, Math.round(z / 4) * 4, 0, 0);
    for (const { material } of this.levels) material.uniforms.uAt.value.set(grid.value.x, grid.value.y);
  }
}
