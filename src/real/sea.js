// The sea of the realistic look: many small waves with a length, a way and a speed of their own, foam, and what they mirror.
import * as THREE from "../../vendor/three.module.min.js";
import { SEA, waterGlsl } from "../render/water.js";
import { waveGlsl } from "../world/waves.js";

const COUNT = 64;
const SIZE = 256;
/** How many metres of water the picture of the waves shows. */
const PATCH = 18;

export const seaPictures = { uWaves: { value: null }, uFoam: { value: null } };
/** What stands above the water, upside down: the picture, how to find a place on it, how much it counts, and at which height the mirror lay. */
export const mirror = { uMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 }, uMirrorY: { value: SEA } };

const quad = (fragmentShader, uniforms) => {
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new THREE.ShaderMaterial({ uniforms, depthTest: false, depthWrite: false, vertexShader: "varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }", fragmentShader });
  return Object.assign(new THREE.Mesh(g, material), { frustumCulled: false });
};

export class Waves {
  constructor(renderer) {
    this.renderer = renderer;
    this.eye = new THREE.Camera();
    // A pinch of every length, from 18 metres down to half a metre, most of them with the wind.
    let a = 77;
    const r = () => (a = (a * 16807) % 2147483647) / 2147483647;
    const list = [];
    for (let i = 0; i < COUNT; i++) {
      const long = 36 ** ((i + r() * 0.8) / COUNT);
      const way = 0.7 + (r() + r() + r() - 1.5) * (1.1 + (i / COUNT) * 1.6);
      const [n, m] = [Math.round(Math.cos(way) * long), Math.round(Math.sin(way) * long)];
      const [x, z] = n || m ? [n, m] : [1, 0];
      const k = (Math.hypot(x, z) * 2 * Math.PI) / PATCH;
      // x and z must be whole numbers, so that the picture fits to itself. Then speed, and where it begins.
      list.push(new THREE.Vector4(x, z, Math.sqrt(9.81 * k * (1 + (k * k) / 370 ** 2)), r() * 6.283));
    }
    this.target = new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    this.target.texture.anisotropy = 8;
    this.mesh = quad(/* glsl */ `varying vec2 vUv; uniform float uTime; uniform vec4 uList[${COUNT}];
      void main(){
        vec2 s=vec2(0.); float h=0.; const float T=6.2831853;
        for(int i=0;i<${COUNT};i++){ vec4 w=uList[i]; float k=length(w.xy), a=dot(w.xy,vUv)*T-w.z*uTime+w.w, c=cos(a), u=sin(a); float lean=.55+.45*u; s+=w.xy/k*c*(.6+.8*lean); h+=u/k; }
        s*=.1768/${Math.sqrt(COUNT / 32).toFixed(3)}; gl_FragColor=vec4(s,h,dot(s,s));
      }`, { uTime: { value: 0 }, uList: { value: list } });
    this.scene = new THREE.Scene().add(this.mesh);
    seaPictures.uWaves.value = this.target.texture;
    this.froth();
  }
  /** Foam: bubbles of many sizes. The number says from which amount of foam on a place is white. */
  froth() {
    const size = 512;
    const target = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
    target.texture.anisotropy = 8;
    const mesh = quad(/* glsl */ `varying vec2 vUv;
      vec2 hash(vec2 p){ return fract(sin(vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))))*43758.5453); }
      /** Round holes of many sizes: 1 in the middle of a hole, 0 where the foam between them is thickest. */
      float holes(vec2 p,float n,float seed){ p*=n; vec2 c=floor(p), f=p-c; float sum=0.; for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 o=vec2(float(i),float(j)), h=hash(mod(c+o,n)+seed), v=o+h-f; float big=.55+.85*fract(h.x*7.7+h.y*3.1); sum+=exp(-dot(v,v)*5.2/(big*big))*(.45+.75*big); } return clamp(sum,0.,1.); }
      void main(){
        const float T=6.2831853; vec2 bend=vec2(sin(vUv.y*T*2.+sin(vUv.x*T)*1.3)+.6*sin(vUv.y*T*5.+cos(vUv.x*T*3.)*1.1),cos(vUv.x*T*2.+cos(vUv.y*T)*1.7)+.6*cos(vUv.x*T*4.+sin(vUv.y*T*5.)*1.2))*.021, p=vUv+bend;
        float a=holes(p,6.,3.), b=holes(p+bend*.8,17.,7.), c=holes(vUv+bend*.4,43.,11.), d=holes(vUv,97.,19.);
        // Little foam is a thin lace. The more there is, the more holes fill up, the small ones first.
        float open1=max(max(a,b*.80),max(c*.60,d*.40)), fine=(1.-c)*.5+(1.-d)*.5; gl_FragColor=vec4(open1,fine,b,1.);
      }`, {});
    this.renderer.setRenderTarget(target);
    this.renderer.render(new THREE.Scene().add(mesh), this.eye);
    this.renderer.setRenderTarget(null);
    mesh.material.dispose();
    seaPictures.uFoam.value = target.texture;
  }
  update(time) {
    this.mesh.material.uniforms.uTime.value = time;
    this.renderer.setRenderTarget(this.target);
    this.renderer.render(this.scene, this.eye);
    this.renderer.setRenderTarget(null);
  }
}

const seaGlsl = /* glsl */ `
uniform sampler2D uWaves, uFoam, uMirror; uniform mat4 uMirrorMat; uniform float uMirrorOn, uMirrorY;
/** The slope of the small waves, their height, and how much rougher the water is than one pixel can show. */
vec4 ripples(vec2 p,float strong){
  const mat2 m=mat2(.788,-.616,.616,.788), l=mat2(.342,.940,-.940,.342); vec4 a=texture2D(uWaves,p/${PATCH.toFixed(1)}), b=texture2D(uWaves,m*p/4.37+vec2(.31,.17)), c=texture2D(uWaves,l*p/61.+vec2(.7,.2));
  vec3 k=vec3(1.,.85,.75)*strong; vec2 s=a.xy*k.x+b.xy*m*k.y+c.xy*l*k.z; vec3 rough=max(vec3(a.a-dot(a.xy,a.xy),b.a-dot(b.xy,b.xy),c.a-dot(c.xy,c.xy)),0.)*k*k; return vec4(s,a.z,rough.x+rough.y+rough.z);
}
/** White water: much runs from 0 to 1. */
float foamy(vec2 p,float much,out float fine){ vec4 a=texture2D(uFoam,p*.37), b=texture2D(uFoam,p*1.31+.4); fine=a.g*.4+b.g*.6; float t=max(a.r*.96,b.r*.76)+(b.g-.5)*.12, on=smoothstep(t-.24,t+.09,much*1.22-.10); return (on*(.74+.26*b.g)+(1.-on)*.20*much*a.g)*smoothstep(.0,.30,much); }
`;

const fragment = /* glsl */ `
${waterGlsl}
${waveGlsl}
centroid varying vec3 vPos;
${seaGlsl}
void main(){
  vec3 v=vPos-uCam; float far=length(v); v/=far;
#ifdef FILM
  float calm=smoothstep(.05,.9,uSwell), b=uFlood.w>.5?past(vPos.xz):999., roar=smoothstep(14.,2.,b), wild=mix(.75+1.1*smoothstep(80.,6.,b),.66,smoothstep(20.,70.,uSea));
#else
  const float wild=.66;
#endif
  vec4 w=ripples(vPos.xz,wild); vec2 s=slope(vPos.xz)*uSwell*smoothstep(420.,40.,far)+w.xy; vec3 n=normalize(vec3(-s.x,1.,-s.y));
  if(uUnder<.5){
    float rough=sqrt(w.a+.0004), facing=clamp(dot(-v,n),.01,1.), fresnel=.02+.98*pow(1.-facing,5.*exp(-2.69*rough))/(1.+12.*pow(rough,1.5));
    // Of steep waves one sees only the side that leans towards the eye, so they mirror a higher piece of the sky.
    vec3 r=reflect(v,n); r.y=abs(r.y)+rough*.55*(1.-facing); r=normalize(r); float soft=clamp(log2(1.+rough*26.),.3,4.5); vec3 sky=skyIn(r,soft);
    vec3 sun=normalize(uSun), deep=vec3(.0045,.020,.027);
#ifdef FILM
    // In the streets the water carries mud.
    deep=mix(vec3(.020,.0175,.0125),deep,smoothstep(2.,24.,uSea));
#endif
    if(uMirrorOn>.001){
      vec4 q=uMirrorMat*vec4(vPos.x,2.*uMirrorY-uSea,vPos.z,1.); vec2 uv=q.xy/q.w, flat1=normalize(v.xz); float bend=.30/(1.+far*.085); vec2 to=vec2(dot(s,vec2(-flat1.y,flat1.x)),dot(s,flat1)*1.6)*bend, rise=vec2(0.,rough*.10); float lod=clamp(.6+rough*9.,.6,3.4), t=hash2(gl_FragCoord.xy+fract(uTime)*37.);
      vec4 m=vec4(0.); for(int i=0;i<4;i++){ float k=(float(i)+t)*.5-1.; m+=textureLod(uMirror,uv+to*(1.+.35*k)+rise*k,lod); } sky=mix(sky,m.rgb*.25,uMirrorOn);
    }
    float up1=vPos.y-uSea+w.b*.05, night=0.; vec3 c=mix(deep,sky,fresnel), light=vec3(3.1,1.22,.44);
#ifndef FILM
    night=nightly(); c*=mix(1.,.72,night); light=mix(light,vec3(.62,.72,.86),night); sun=normalize(mix(sun,moonAt(),step(.5,night)));
#endif
    // Light that went through a wave before it reached the eye.
    float behind=pow(max(dot(v,normalize(vec3(sun.x,0.,sun.z))),0.),3.); c+=vec3(.012,.046,.040)*(.12+1.5*behind*(1.-night))*smoothstep(.0,1.,up1)*(1.-fresnel)*smoothstep(-.1,.4,s.x*v.x+s.y*v.z)*smoothstep(120.,30.,far);
    // The path of the sun.
    float a2=clamp(rough*rough*2.4+.0009,.0009,.09); vec3 h=normalize(sun-v); float nh=max(dot(n,h),0.), e=nh*nh*(a2-1.)+1.; c+=light*(a2/(3.1416*e*e))*fresnel*.42*mix(1.,.35,night)*smoothstep(-.02,.05,sun.y);
    for(int i=0;i<POINTS;i++){ vec3 l=uPoint[i].xyz-vPos; float d=length(l); l/=d; vec3 h1=normalize(l-v); float x=max(dot(n,h1),0.), e1=x*x*(a2*1.6-1.)+1.; c+=uPointColor[i]*(a2*1.6/(3.1416*e1*e1))*fresnel*.55/(1.+d*.10+d*d*.012)*step(.01,uPoint[i].w); }
    float fine, crest=smoothstep(.42,1.05,up1+noise4(vPos.xz*.42).r*.5-.12)*smoothstep(90.,14.,far), white=crest>.01?foamy(vPos.xz-vec2(uTime*.12),crest*.55,fine)*.8:0.; if(crest<=.01) fine=.5;
    vec3 m=n;
#ifdef FILM
    if(uSea<60.){
      vec2 dir=uFlood.xy, q=vec2(dot(vPos.xz,vec2(-dir.y,dir.x)),dot(vPos.xz,dir)); float rest=smoothstep(110.,6.,b), streak=noise4(q*vec2(.13,.045)-vec2(0.,uTime*.05)).r*.62+noise4(q*vec2(.41,.17)+vec2(3.,-uTime*.12)).g*.42, much=clamp((streak-.50+.34*rest)*2.4,0.,1.)*mix(.30,1.,smoothstep(34.,12.,uSea))*smoothstep(60.,30.,uSea), f2;
      white=max(white,foamy((q+(noise4(q*.22).rg-.5)*2.2)*vec2(1.,.62)-vec2(0.,uTime*.9),much,fine)*smoothstep(150.,40.,far)*.88);
      if(b<14.){
        // The front stands up, breaks and tumbles over itself.
        float g=.22, y=flood(vPos.xz), face=smoothstep(3.2,.5,b), tall=smoothstep(.0,1.35,vPos.y-uSea); vec2 at=mix(vec2(q.x,b*1.1+uTime*1.5),vec2(q.x*1.15,vPos.y*1.7+b*.5+uTime*2.6),face); vec4 boil=noise4(at*2.1), churn=noise4(at*6.1+3.), spin=noise4(at*15.);
        m=normalize(vec3(y-flood(vPos.xz+vec2(g,0.)),g,y-flood(vPos.xz+vec2(0.,g)))*.9+vec3(boil.g-.5,(churn.b-.5)*.7,churn.g-.5)*.95+vec3(spin.g-.5,spin.b-.5,spin.r-.5)*.5);
        float fall=foamy(at*1.4+boil.rg*.35,clamp(.34+.55*tall+(boil.r-.5)*.9+(churn.g-.5)*.4,0.,1.),f2); white=mix(white,clamp(fall+smoothstep(.62,1.,tall+boil.r*.5-.22),0.,1.),roar); fine=mix(fine,f2*.6+spin.g*.5,roar);
        // Between the white there is brown water, and where it is thin the sun shines through.
        c=mix(c,mix(vec3(.014,.0125,.009),vec3(.050,.043,.030),tall)+vec3(1.15,.46,.15)*tall*behind*(.12+.5*boil.b*boil.b),roar*.85);
      }
    }
#endif
    if(white>.004){
      vec3 foam=lit(vec3(.66,.69,.71)*(.62+.42*fine),normalize(m+vec3(fine-.5,0.,.5-fine)*.5),m,vPos,.85,0.,.55+.45*fine,.55);
#ifdef FILM
      foam*=mix(1.,.5+.7*smoothstep(-.3,1.3,vPos.y-uSea),roar); foam+=vec3(1.5,.60,.20)*roar*smoothstep(.35,1.35,vPos.y-uSea)*behind*(.15+.7*fine);
#endif
      c=mix(c,foam,white);
    }
    c=mix(c,skyIn(normalize(vec3(v.x,.012,v.z)),2.),smoothstep(260.,1700.,far)*.93); gl_FragColor=vec4(c,1.);
  } else {
    // From below: a bright round window straight up, a dark mirror around it.
    vec2 s1=s+vec2(noise4(vPos.xz*1.35+uTime*.55).r-.5,noise4(vPos.xz*1.35+uTime*.31).g-.5)*.12; float up=dot(v,normalize(vec3(-s1.x,1.,-s1.y)+vec3(s1.x,0.,s1.y)*1.8)), open=smoothstep(.56,.80,up);
    vec3 light=vec3(.50,.98,.95)*(.62+1.5*texture2D(uCaustic,vPos.xz*.045+s1*.35).r)*uDay, mirror=openWater(vec3(v.x,-.1,v.z),uCam.y)*1.5+vec3(.02,.11,.12)*max(s1.x+s1.y,0.);
    gl_FragColor=vec4(submerge(mix(mirror,light*.62,open),vPos),1.);
  }
}`;

/** The same sheet of water with this look. */
export function realSea(plain) {
  const film = !!plain.defines.FILM;
  return new THREE.ShaderMaterial({ uniforms: { ...plain.uniforms, ...seaPictures, ...mirror }, defines: { REAL: 1, ...(film && { FILM: 1 }) }, side: THREE.DoubleSide, vertexShader: plain.vertexShader, fragmentShader: fragment });
}
