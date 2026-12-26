// The water itself: colours, the lamp and its shadow, and what light does on the way.
// Every material in the game includes this, so everything sits in the same sea.
import * as THREE from "../../vendor/three.module.min.js";
import { lightGlsl, lights, skyMapGlsl } from "../real/light.js";
import { photoGlsl, photos } from "../real/photo.js";

export const SEA = 90;
export const POINTS = 6;

export const shared = {
  uTime: { value: 0 },
  uCam: { value: new THREE.Vector3() },
  uSea: { value: SEA },
  uUnder: { value: 1 },
  uLampPos: { value: new THREE.Vector3(0, 10, 0) },
  uLampDir: { value: new THREE.Vector3(0, 0, -1) },
  uLampColor: { value: new THREE.Color(0, 0, 0) },
  uLampCone: { value: new THREE.Vector2(Math.cos(0.66), Math.cos(0.16)) },
  uLampMat: { value: new THREE.Matrix4() },
  uLampMap: { value: null },
  uPoint: { value: Array.from({ length: POINTS }, () => new THREE.Vector4(0, -999, 0, 1)) },
  uPointColor: { value: Array.from({ length: POINTS }, () => new THREE.Vector3()) },
  uNoise: { value: null },
  uCaustic: { value: null },
  uPing: { value: new THREE.Vector4(0, 0, 0, 99) },
  // 1 while there is daylight; the last dives go down at night. The sky above follows.
  uDay: { value: 1 },
  // The old car that is awake: where it stands (x, z), and whether its lights are on.
  uLure: { value: new THREE.Vector4(0, 9999, 0, 0) },
  uSubPos: { value: new THREE.Vector3() },
  // The palette of the sea: far down, far down looking up, near the surface, near the surface looking up.
  uLow: { value: new THREE.Vector3(0.0038, 0.0275, 0.04) },
  uHigh: { value: new THREE.Vector3(0.045, 0.33, 0.39) },
  uNearLow: { value: new THREE.Vector3(0.012, 0.095, 0.115) },
  uNearHigh: { value: new THREE.Vector3(0.12, 0.5, 0.52) },
  uClear: { value: new THREE.Vector3(0.028, 0.0145, 0.0135) },
  uFog: { value: 0.0165 },
  uLampClear: { value: new THREE.Vector3(0.026, 0.0145, 0.0145) },
  uLampFall: { value: 0.0016 },
  uAmbient: { value: 1.5 },
  // How much of a wall opens up when the camera has to look through it.
  uPeek: { value: 0 },
  // The evening above: where the sun went down.
  uSun: { value: new THREE.Vector3(-0.42, 0.075, -0.9).normalize() },
  // How long the town has been under: 0 on the evening the sea came, 1 after three hundred years.
  uAge: { value: 1 },
  // The first wave: where it runs (x, z), how far it has come that way, and whether there still is a front.
  uFlood: { value: new THREE.Vector4(0, 0, 0, 0) },
  uSwell: { value: 1 },
  // The rooms of your house: where the front door is (x, z) and which way its wall runs; how far they reach along
  // the wall and inwards, all zero while nobody is in there; how high they are; and whether the door stands open.
  uHouse: { value: new THREE.Vector4(0, 0, 1, 0) },
  uHouseSize: { value: new THREE.Vector4(0, 0, 0, 0) },
  uHouseTop: { value: 0 },
  uDoor: { value: 0 },
  // The clouds and stars have their own clock, so the years can race by.
  uSkyTime: { value: 0 },
  uHazy: { value: 0.0034 },
  // Only the realistic look uses these.
  ...photos,
  ...lights,
};

/** The sea coming in. Needs uFlood, uSea and uNoise. */
export const floodGlsl = /* glsl */ `
/** How many metres the first wave is past a place. Its edge runs ahead in tongues. */
float past(vec2 p){ return uFlood.z-dot(p,uFlood.xy)+(texture2D(uNoise,p*.0066).r-.5)*13.+(texture2D(uNoise,p*.0266+.14).g-.5)*2.2; }
/** The height of the water at a place. */
float flood(vec2 p){
  if(uFlood.w<.5) return uSea;
  float b=past(p), churn=texture2D(uNoise,p*.017-uFlood.xy*uTime*.02).g;
  return mix(-2.5,uSea,smoothstep(-1.2,2.2,b))+smoothstep(-1.2,1.6,b)*exp(-max(b-1.6,0.)*.17)*(.25+1.25*churn);
}`;

/** The same numbers outside the shaders, so that nobody ends up under the wave. */
export function floodAt(x, z) {
  const { x: dx, y: dz, z: come, w: on } = shared.uFlood.value;
  if (on < 0.5) return shared.uSea.value;
  const { data, width } = shared.uNoise.value.image;
  const look = (u, v, layer) => {
    const [a, b] = [(u - Math.floor(u)) * width - 0.5, (v - Math.floor(v)) * width - 0.5];
    const [i, j] = [Math.floor(a), Math.floor(b)];
    const at = (p, q) => data[((((q + width) % width) * width + ((p + width) % width)) << 2) + layer] / 255;
    const [f, g] = [a - i, b - j];
    return (at(i, j) * (1 - f) + at(i + 1, j) * f) * (1 - g) + (at(i, j + 1) * (1 - f) + at(i + 1, j + 1) * f) * g;
  };
  const step = (from, to, v) => {
    const k = Math.max(0, Math.min(1, (v - from) / (to - from)));
    return k * k * (3 - 2 * k);
  };
  const b = come - x * dx - z * dz + (look(x * 0.0066, z * 0.0066, 0) - 0.5) * 13 + (look(x * 0.0266 + 0.14, z * 0.0266 + 0.14, 1) - 0.5) * 2.2;
  const time = shared.uTime.value;
  const churn = look(x * 0.017 - dx * time * 0.02, z * 0.017 - dz * time * 0.02, 1);
  return -2.5 + (shared.uSea.value + 2.5) * step(-1.2, 2.2, b) + step(-1.2, 1.6, b) * Math.exp(-Math.max(b - 1.6, 0) * 0.17) * (0.25 + 1.25 * churn);
}

export const waterGlsl = /* glsl */ `
#define POINTS ${POINTS}
#ifdef FILM
const float uUnder=0.;
#else
uniform float uUnder;
#endif
uniform float uTime, uSea, uDay, uFog, uLampFall, uAmbient, uPeek, uAge, uSwell, uSkyTime, uHazy;
uniform vec3 uCam, uLampPos, uLampDir, uLampColor, uSubPos, uLow, uHigh, uNearLow, uNearHigh, uClear, uLampClear;
uniform vec2 uLampCone;
uniform mat4 uLampMat;
uniform sampler2D uLampMap, uNoise, uCaustic;
uniform vec4 uPoint[POINTS];
uniform vec3 uPointColor[POINTS];
uniform vec4 uPing, uFlood, uHouse, uHouseSize;
uniform float uHouseTop, uDoor;
uniform vec3 uSun;

float hash1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 noise4(vec2 p){ return texture2D(uNoise,p/64.); }
float soft(vec2 p){ return noise4(p).r; }

${floodGlsl}

/** 0 where something would stand between the player and the submarine: a tube from the eye to the boat, and the outline of the boat itself. */
float clearOf(vec3 p,float inner,float outer){
  vec3 path=uSubPos-uCam; float pl=length(path); if(uUnder<.5||pl<1.) return 1.;
  vec3 d=path/pl; float along=dot(p-uCam,d), ahead=pl-along; if(ahead<-.6) return 1.;
  float off=length(p-uCam-d*along);
  float tube=mix(1.,smoothstep(inner,outer,off+max(0.,-along)),smoothstep(.4,2.4,ahead));
  float seen=mix(1.,smoothstep(1.7,2.7,off*pl/max(along,.2)),smoothstep(-.6,.6,ahead));
  return min(tube,seen);
}

/** While somebody is in the house, nothing of the town may stand where its rooms are. */
bool indoors(vec3 p){
  if(uHouseSize.w<=uHouseSize.z||p.y>uHouseTop) return false;
  vec2 d=p.xz-uHouse.xy; float a=dot(d,uHouse.zw), b=dot(d,vec2(-uHouse.w,uHouse.z));
  return a>uHouseSize.x&&a<uHouseSize.y&&b>uHouseSize.z&&b<uHouseSize.w;
}

#ifndef FILM
/** How far the night has come. */
float nightly(){ return smoothstep(.96,.36,uDay); }
/** The moon stands beside the place where the sun went down. */
vec3 moonAt(){ vec2 s=normalize(uSun.xz); return normalize(vec3(s.x*.965-s.y*.262,.335,s.y*.965+s.x*.262)); }
#endif

/** The evening sky, and the night after it. */
vec3 duskSky(vec3 d){
  float h=max(d.y,0.); float to=clamp(dot(normalize(d.xz+vec2(1e-4)),normalize(uSun.xz)),-1.,1.); float s=pow(max(to*.5+.5,0.),2.6);
  vec3 c=mix(vec3(.040,.088,.165),vec3(.006,.016,.046),smoothstep(.0,.52,h));
  c=mix(c,mix(vec3(.060,.100,.160),vec3(.46,.20,.115),s),exp(-h*8.5));
  #ifndef FILM
  float night=nightly(), dark=1.-.97*night; vec3 moon=moonAt(); float mu=clamp(dot(d,moon),-1.,1.); c=mix(c,c*vec3(.13,.22,.44)+vec3(.0010,.0030,.0085),night);
  #else
  const float dark=1.;
  #endif
  c+=(vec3(1.7,.50,.12)*exp(-h*22.)*pow(max(to,0.),10.)*.95+vec3(1.,.30,.10)*exp(-h*10.)*pow(max(to,0.),5.)*.22)*dark;
  vec2 q=d.xz/(h+.10); float n=noise4(q*vec2(1.6,4.6)+vec2(uSkyTime*.012,3.)).r*.62+noise4(q*vec2(5.,11.)+vec2(uSkyTime*.02,0.)).g*.38;
  float cloud=smoothstep(.50,.80,n)*smoothstep(.015,.10,h)*smoothstep(.85,.22,h);
  vec3 lined=mix(vec3(.040,.060,.105),vec3(1.05,.34,.16),s*exp(-h*4.));
  #ifndef FILM
  lined=mix(lined,vec3(.010,.017,.032)+vec3(.20,.25,.32)*exp((mu-1.)*22.),night);
  #endif
  c=mix(c,lined,cloud*.80);
  // The first stars.
  vec2 a=vec2(atan(d.x,d.z)*46.+(uSkyTime-uTime)*.7,d.y*52.); vec2 cell=floor(a); vec2 f=fract(a)-.5; float r=hash2(cell); vec2 o=vec2(fract(r*71.3),fract(r*913.1))-.5;
  float stars=.80, low1=.16;
  #ifndef FILM
  stars-=.30*night; low1-=.12*night;
  #endif
  c+=vec3(.75,.85,1.)*smoothstep(.055,.0,length(f-o*.7))*step(stars,r)*smoothstep(low1,.6,h)*(1.-cloud)*(.35+.4*sin(uTime*(1.+r*2.)+r*90.)+.35);
  #ifndef FILM
  if(night>.01){
    vec3 side=normalize(cross(moon,vec3(0.,1.,0.))); vec2 face=vec2(dot(d,side),dot(d,cross(side,moon)))/.034; float seas=noise4(face*3.1+9.).r*.6+noise4(face*7.+4.).g*.4;
    c+=night*(vec3(.92,.96,1.)*smoothstep(1.,.93,length(face))*step(0.,mu)*(.55+1.1*smoothstep(.70,.36,seas))*(1.-cloud*.75)+vec3(.30,.38,.50)*(exp((mu-1.)*420.)*.55+exp((mu-1.)*34.)*.10));
  }
  #endif
  return c;
}

#ifdef REAL
${skyMapGlsl}
#define skyOf(d,soft) skyIn(d,soft)
#else
#define skyOf(d,soft) duskSky(d)
#endif

/** The colour of the open water from a point at height y, looking along dir. */
vec3 openWater(vec3 dir,float y){
  float down=clamp((uSea-y)/uSea,0.,1.15);
  float light=exp(-down*3.1);
  float up=smoothstep(-.5,1.,dir.y);
  vec3 c=mix(uLow,uHigh,up*up*(.35+.65*up));
  vec3 near=mix(uNearLow,uNearHigh,up*up);
  return mix(c*(.62+.9*light),near,smoothstep(.25,.95,light))*uDay;
}
vec3 clearness(float d){ return exp(-d*uClear); }

/** Puts a lit surface into the water: far things fade into the colour of the sea. */
vec3 submerge(vec3 color,vec3 pos){
  vec3 v=pos-uCam; float d=length(v);
  color=clamp(color,0.,40.);
  if(uUnder<.5){
    // Far things fade into the sky right behind them and stay a shade darker, so towers stand there as silhouettes.
    float up=max(v.y/max(d,.001),.02);
    vec3 behind=skyOf(normalize(vec3(v.x,up*d,v.z)),2.5)*mix(1.,.7,smoothstep(.02,.09,up));
    return mix(color,behind,1.-exp(-d*uHazy));
  }
#ifndef FILM
  vec3 t=clearness(d);
  return color*t+openWater(v/max(d,.001),mix(uCam.y,pos.y,.35*exp(-d*.011)))*(1.-exp(-d*uFog));
#endif
}

float beamCone(vec3 pos,out vec3 toLamp,out float d){
  vec3 v=pos-uLampPos; d=length(v); vec3 n=v/max(d,.001); toLamp=-n;
  float edge=clamp((dot(n,uLampDir)-uLampCone.x)/(uLampCone.y-uLampCone.x),0.,1.);
  return edge*edge*edge*(.55+.45*smoothstep(uLampCone.y,1.,dot(n,uLampDir)));
}
float lampCone(vec3 pos,out vec3 toLamp,out float d){
  vec3 v=pos-uLampPos; d=length(v); vec3 n=v/max(d,.001); toLamp=-n;
  float c=dot(n,uLampDir), edge=smoothstep(uLampCone.x,uLampCone.y,c);
  return edge*edge*(.56+.44*smoothstep(uLampCone.y,1.,c))+smoothstep(uLampCone.x-.03,uLampCone.x+.08,c)*.035;
}
vec3 lampFade(float d){ return exp(-d*uLampClear)/(1.+d*d*uLampFall); }

float lampShadow(vec3 pos){
  vec4 q=uLampMat*vec4(pos,1.); vec3 s=q.xyz/q.w*.5+.5;
  if(q.w<=0.||s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
  float a=hash2(gl_FragCoord.xy)*6.283; vec2 r=vec2(cos(a),sin(a))*(1.6/1024.); float lit=0.;
  float z=s.z-.00012;
  lit+=step(z,texture2D(uLampMap,s.xy).r);
  lit+=step(z,texture2D(uLampMap,s.xy+r).r);
  lit+=step(z,texture2D(uLampMap,s.xy-r).r);
  lit+=step(z,texture2D(uLampMap,s.xy+vec2(-r.y,r.x)).r);
  lit+=step(z,texture2D(uLampMap,s.xy-vec2(-r.y,r.x)).r);
  return lit*.2;
}

float caustics(vec3 pos){
  vec2 p=pos.xz*.052+pos.y*.013;
  float a=texture2D(uCaustic,p+uTime*vec2(.006,.004)).r;
  float b=texture2D(uCaustic,p*1.31-uTime*vec2(.005,.0065)).r;
  return min(a,b)*2.2;
}

/** Light above the water: the last of the sunset and whatever windows are lit. */
vec3 dusk(vec3 albedo,vec3 n,vec3 pos,float gloss){
  vec3 view=normalize(uCam-pos); vec3 r=reflect(-view,n); float rim=pow(clamp(1.-dot(n,view),0.,1.),4.);
  vec3 around1=mix(vec3(.040,.050,.075),vec3(.085,.130,.225),n.y*.5+.5)*1.25, warm=vec3(1.05,.37,.15)*1.05, from1=normalize(uSun+vec3(0.,.12,0.));
  #ifndef FILM
  float night=nightly(); around1*=mix(vec3(1.),vec3(.34,.42,.58),night); warm=mix(warm,vec3(.17,.235,.33),night); from1=normalize(mix(from1,moonAt(),night));
  #endif
  vec3 c=albedo*(around1+warm*max(dot(n,from1),0.));
  c+=skyOf(vec3(r.x,abs(r.y)+.02,r.z),2.)*(rim*.7+.05)*(.2+gloss*.9);
  for(int i=0;i<POINTS;i++){ vec3 v=uPoint[i].xyz-pos; float d=length(v), reach=uPoint[i].w; if(d<reach){ float f=1.-d/reach; vec3 l=v/d; c+=uPointColor[i]*(albedo*(max(dot(n,l),0.)*.9+.1)+pow(max(dot(n,normalize(l+view)),0.),60.)*gloss)*f*f/(1.+d*d*.06); } }
  return c;
}

#ifdef REAL
${photoGlsl}
${lightGlsl}
#endif
/** All the light that reaches a surface, times its colour. */
vec3 shine(vec3 albedo,vec3 n,vec3 pos,float gloss,float through){
#ifdef REAL
  return lit(albedo,n,n,pos,mix(.92,.24,gloss),0.,1.,through);
#else
  if(uUnder<.5) return dusk(albedo,n,pos,gloss);
#ifndef FILM
  vec3 view=normalize(uCam-pos);
  float down=clamp((uSea-pos.y)/uSea,0.,1.15);
  float light=exp(-down*3.1);
  // What still arrives from above.
  vec3 sky=mix(vec3(.020,.098,.112),vec3(.12,.46,.50),smoothstep(.12,.95,light));
  float upward=n.y*.5+.5;
  vec3 sum=albedo*sky*(.22+1.25*upward*upward)*uDay*uAmbient;
  sum+=albedo*vec3(.10,.42,.42)*caustics(pos)*max(n.y,0.)*(.05+light*1.3)*uDay;
  // The lamp.
  vec3 l; float d; float cone=lampCone(pos,l,d);
  if(cone>.0005){
    float nl=dot(n,l); float face=max(nl,0.)+max(-nl,0.)*through;
    float shade=lampShadow(pos+n*.05*sign(nl));
    vec3 lit=uLampColor*lampFade(d)*cone*shade;
    vec3 h=normalize(l+view);
    float s=pow(max(dot(n,h),0.),mix(10.,130.,gloss))*gloss*2.4;
    sum+=lit*(albedo*face+s);
  }
  // Small lights.
  for(int i=0;i<POINTS;i++){
    vec3 v=uPoint[i].xyz-pos; float r=length(v); float reach=uPoint[i].w;
    if(r<reach){ float f=1.-r/reach; float nl=dot(n,v/r); sum+=uPointColor[i]*(albedo*(max(nl,0.)*.85+.15+max(-nl,0.)*through))*f*f/(1.+r*r*.09); }
  }
  return sum;
#endif
#endif
}
`;

/** A tiling noise picture: four layers of different grain. */
export function makeNoise(size = 256) {
  const data = new Uint8Array(size * size * 4);
  const layer = (seed, first, octaves) => {
    const out = new Float32Array(size * size);
    let weight = 0.5;
    for (let o = 0; o < octaves; o++) {
      const cells = first << o;
      const grid = new Float32Array(cells * cells);
      let a = (seed * 7919 + o * 104729) >>> 0;
      for (let i = 0; i < grid.length; i++) {
        a = (Math.imul(a ^ (a >>> 15), 2246822519) + 3266489917) >>> 0;
        grid[i] = (a ^ (a >>> 13)) >>> 0;
        grid[i] /= 4294967296;
      }
      for (let y = 0; y < size; y++) {
        const fy = (y / size) * cells;
        const j = Math.floor(fy);
        const v = (fy - j) ** 2 * (3 - 2 * (fy - j));
        for (let x = 0; x < size; x++) {
          const fx = (x / size) * cells;
          const i = Math.floor(fx);
          const u = (fx - i) ** 2 * (3 - 2 * (fx - i));
          const i1 = (i + 1) % cells;
          const j1 = (j + 1) % cells;
          const top = grid[j * cells + i] * (1 - u) + grid[j * cells + i1] * u;
          const low = grid[j1 * cells + i] * (1 - u) + grid[j1 * cells + i1] * u;
          out[y * size + x] += (top * (1 - v) + low * v) * weight;
        }
      }
      weight *= 0.5;
    }
    let least = Infinity;
    let most = -Infinity;
    for (const v of out) {
      least = Math.min(least, v);
      most = Math.max(most, v);
    }
    return out.map((v) => (v - least) / (most - least));
  };
  [layer(3, 4, 5), layer(17, 8, 4), layer(41, 32, 3), layer(71, 64, 2)].forEach((list, c) => {
    for (let i = 0; i < list.length; i++) data[i * 4 + c] = Math.round(list[i] * 255);
  });
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** Draws the net of light that waves throw on the ground, once, as a tiling picture. */
export function makeCaustic(renderer, size = 512) {
  const target = new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
  const material = new THREE.ShaderMaterial({
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: /* glsl */ `varying vec2 vUv;
      void main(){
        const float TAU=6.28318530718; float t=11.7; vec2 p=mod(vUv*TAU,TAU)-250.; vec2 i=p; float c=1.;
        for(int n=0;n<5;n++){ float k=t*(1.-3.5/float(n+1)); i=p+vec2(cos(k-i.x)+sin(k+i.y),sin(k-i.y)+cos(k+i.x)); c+=1./length(vec2(p.x/(sin(i.x+k)/.005),p.y/(cos(i.y+k)/.005))); }
        c/=5.; c=1.17-pow(c,1.4); c=pow(abs(c),8.); gl_FragColor=vec4(vec3(min(c,3.)),1.);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
  quad.frustumCulled = false;
  const scene = new THREE.Scene().add(quad);
  renderer.setRenderTarget(target);
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  material.dispose();
  return target.texture;
}

export const uniformsWith = (own = {}) => ({ ...shared, ...own });

/** Open water behind everything. The sky above the sea is painted by the surface scene. */
export function makeBackdrop(unproject) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const material = new THREE.ShaderMaterial({
    // The mirror in the water is drawn with a slanted camera, so the straight one is handed over.
    uniforms: uniformsWith({ uUnproject: { value: unproject } }),
    depthTest: false,
    depthWrite: false,
    vertexShader: "varying vec3 vDir; uniform vec3 uCam; uniform mat4 uUnproject; void main(){ vec4 h=uUnproject*vec4(position.xy,1.,1.); vDir=h.xyz/h.w-uCam; gl_Position=vec4(position.xy,1.,1.); }",
    fragmentShader: waterGlsl + "varying vec3 vDir; void main(){ vec3 d=normalize(vDir); gl_FragColor=vec4(uUnder>.5?openWater(d,uCam.y):duskSky(d),1.); }",
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = -100;
  return mesh;
}
