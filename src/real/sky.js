// The evening sky with real clouds, and light that comes out of it. It is painted once per picture into a small map,
// so glass, wet streets and waves can all mirror it, sharp or soft.
import * as THREE from "../../vendor/three.module.min.js";
import { shared, uniformsWith, waterGlsl } from "../render/water.js";

const WIDE = 1024;
const HIGH = 256;

/** The clouds themselves. Only the backdrop and the map paint them. */
export const heavenGlsl = /* glsl */ `
float puffs(vec2 q,float fine){
  vec2 t=vec2(uSkyTime*.012,uSkyTime*.004), w=vec2(noise4(q*.61+t).g,noise4(q*.61+t+19.).g)-.5, p=q+w*1.9+t; float a=noise4(p*vec2(.95,1.55)+3.).r, b=noise4(p*vec2(2.9,4.3)+9.).g, c=noise4(p*vec2(8.3,11.)+w*3.).g;
  float sum=a*.60+b*.26+c*.14; if(fine>.01) sum+=(noise4(p*vec2(23.,29.)+w*7.).b-.5)*.10*fine+(noise4(p*61.).b-.5)*.04*fine; return sum;
}
/** The whole sky: air, sun, two layers of clouds, moon and stars. */
vec3 heaven(vec3 d,float fine){
  float h=max(d.y,0.); vec2 flat1=normalize(d.xz+vec2(1e-4)), sunny=normalize(uSun.xz); float to=clamp(dot(flat1,sunny),-1.,1.), mu=clamp(dot(d,normalize(uSun)),-1.,1.);
  float dark=1.;
#ifndef FILM
  float night=nightly(); dark=1.-.97*night; vec3 moon=moonAt(); float mm=clamp(dot(d,moon),-1.,1.);
#endif
  // The air: blue above, then a green breath, then yellow and orange over the place where the sun is.
  float side=pow(max(to*.5+.5,0.),2.2), low1=exp(-h*7.5); vec3 c=mix(vec3(.052,.105,.200),vec3(.010,.030,.082),smoothstep(.0,.62,h));
  c+=vec3(.020,.040,.042)*exp(-h*3.2)*(.4+.6*side); c=mix(c,mix(vec3(.088,.110,.170),vec3(.50,.235,.120),side),low1*.92);
  // The shadow of the earth climbs up on the other side, with a rosy band over it.
  c=mix(c,vec3(.055,.075,.130),exp(-h*16.)*(1.-side)*.75); c+=vec3(.105,.042,.046)*exp(-pow((h-.13)*11.,2.))*(1.-side)*.8;
  c+=(vec3(1.75,.62,.17)*exp(-h*17.)*pow(max(to,0.),9.)*.80+vec3(1.,.36,.13)*exp(-h*7.)*pow(max(to,0.),4.)*.26+vec3(1.3,.56,.20)*exp((mu-1.)*26.)*.50)*dark;
#ifndef FILM
  c=mix(c,c*vec3(.13,.22,.44)+vec3(.0010,.0030,.0085),night);
#endif
  // Stars, where no cloud is.
  float stars=0.;
  if(fine>.5){ vec2 a=vec2(atan(d.x,d.z)*46.+(uSkyTime-uTime)*.7,d.y*52.), cell=floor(a), f=fract(a)-.5; float r=hash2(cell); vec2 o=vec2(fract(r*71.3),fract(r*913.1))-.5; stars=smoothstep(.050,.0,length(f-o*.7))*step(1.-.13*mix(1.,2.2,1.-dark),r)*smoothstep(mix(.30,.04,1.-dark),.75,h)*(.35+.4*sin(uTime*(1.+r*2.)+r*90.)+.35); }
  // Two layers of clouds. Light comes from the low sun: it colours the edges that face it and the bellies close to it.
  float glow=exp((mu-1.)*3.4), cover=0.; vec3 cloud=vec3(0.); vec2 lit2=sunny*.22;
  for(int i=0;i<2;i++){
    bool high=i==0; float up=high?.13:.055; vec2 q=d.xz/(h+up)*(high?1.45:.62)+(high?vec2(31.,7.):vec2(0.)); if(high) q=vec2(q.x*.8+q.y*.6,q.y*.8-q.x*.6)*vec2(.55,1.);
    float n=puffs(q,fine), n2=puffs(q+lit2*(high?.8:1.),0.), edge0=high?.52:.535, thick=smoothstep(edge0,edge0+(high?.24:.16),n)*smoothstep(high?.03:.012,high?.16:.075,h); if(!high) thick*=smoothstep(.62,.16,h)*.96; else thick*=.62;
    float relief=clamp((n-n2)*(high?4.2:6.5)+.42,0.,1.), core=smoothstep(edge0+.05,edge0+.34,n);
    vec3 shadow1=mix(vec3(.030,.043,.078),vec3(.120,.070,.085),side*exp(-h*3.)), warm1=mix(vec3(.24,.115,.125),vec3(1.30,.47,.19),side*exp(-h*2.6))*(.30+.9*glow);
    vec3 k=mix(shadow1,warm1,relief*relief*(1.-.55*core)+.10); k+=vec3(1.5,.56,.20)*exp((mu-1.)*16.)*(1.-core)*.55;
#ifndef FILM
    k=mix(k,vec3(.010,.017,.032)+vec3(.20,.25,.32)*exp((mm-1.)*22.)*(1.-core*.7),night);
#endif
    c=mix(c,k,thick); stars*=1.-thick; cover=max(cover,thick);
  }
  c+=vec3(.75,.85,1.)*stars;
  // The sun itself, already red and half in the haze.
  float disc=smoothstep(.0118,.0092,acos(min(mu,.9999999))); c+=vec3(9.,3.3,.95)*disc*dark*(1.-cover*.85);
#ifndef FILM
  if(night>.01){ vec3 side1=normalize(cross(moon,vec3(0.,1.,0.))); vec2 face=vec2(dot(d,side1),dot(d,cross(side1,moon)))/.034; float seas=noise4(face*3.1+9.).r*.6+noise4(face*7.+4.).g*.4;
    c+=night*(vec3(.92,.96,1.)*smoothstep(1.,.93,length(face))*step(0.,mm)*(.55+1.1*smoothstep(.70,.36,seas))*(1.-cover*.75)+vec3(.30,.38,.50)*(exp((mm-1.)*420.)*.55+exp((mm-1.)*34.)*.10)); }
#endif
  return c;
}
`;

const triangle = () => new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));

export class Sky {
  constructor(renderer) {
    this.renderer = renderer;
    this.map = new THREE.WebGLRenderTarget(WIDE, HIGH, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
    const paint = new THREE.ShaderMaterial({
      uniforms: uniformsWith(),
      depthTest: false,
      depthWrite: false,
      vertexShader: "varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }",
      fragmentShader: `${waterGlsl}\n${heavenGlsl}\nvarying vec2 vUv; void main(){ float h=vUv.y*vUv.y, a=vUv.x*6.2831853, w=sqrt(max(1.-h*h,0.)); vec3 c=heaven(vec3(sin(a)*w,h,cos(a)*w),0.); gl_FragColor=vec4(min(c,vec3(6.)),1.); }`,
    });
    this.quad = Object.assign(new THREE.Mesh(triangle(), paint), { frustumCulled: false });
    this.scene = new THREE.Scene().add(this.quad);
    this.eye = new THREE.Camera();
    shared.uSkyMap.value = this.map.texture;
  }
  /** Paints it anew. The clouds drift, and in the film whole years go by. */
  update() {
    this.renderer.setRenderTarget(this.map);
    this.renderer.render(this.scene, this.eye);
    this.renderer.setRenderTarget(null);
  }
}

/** The sky behind everything, in full size. Under water it is only the open sea. */
export function realBackdrop(unproject) {
  return new THREE.ShaderMaterial({
    uniforms: uniformsWith({ uUnproject: { value: unproject } }),
    defines: { REAL: 1 },
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec3 vDir; uniform vec3 uCam; uniform mat4 uUnproject; void main(){ vec4 h=uUnproject*vec4(position.xy,1.,1.); vDir=h.xyz/h.w-uCam; gl_Position=vec4(position.xy,1.,1.); }",
    fragmentShader: `${waterGlsl}\n${heavenGlsl}\nvarying vec3 vDir; void main(){ vec3 d=normalize(vDir); gl_FragColor=vec4(uUnder>.5?openWater(d,uCam.y):heaven(d,1.),1.); }`,
  });
}
