// The photos of real walls, roofs, streets, rust and coral that the realistic look is made of (Poly Haven, CC0).
import * as THREE from "../../vendor/three.module.min.js";
import { unpack } from "./strips.js";

/** Must stand in the order of tools/photos.mjs: how many metres one picture shows, and its colour on the whole. */
const LIST = [
  ["BRICK", 2.5, 0.1245, 0.049, 0.019], ["PLASTER", 1.5, 0.298, 0.2768, 0.2199], ["STONE", 2.0, 0.1877, 0.1465, 0.0995], ["TILES", 4.0, 0.2549, 0.1867, 0.1302],
  ["WOOD", 2.0, 0.1229, 0.0916, 0.0638], ["ASPHALT", 3.0, 0.1119, 0.1104, 0.0982], ["COBBLE", 2.0, 0.3019, 0.2752, 0.2309], ["SLABS", 1.8, 0.2146, 0.1757, 0.1348],
  ["SAND", 3.0, 0.2949, 0.2412, 0.183], ["RUST", 2.0, 0.1052, 0.0726, 0.0559], ["MOSS", 3.0, 0.1643, 0.1557, 0.1022], ["CRUST", 1.0, 0.3534, 0.3013, 0.2153],
];
/** Until the photos are there every material has its colour on the whole, and no relief. */
const plain = (one) => Object.assign(new THREE.DataArrayTexture(new Uint8Array(LIST.flatMap(one)), 1, 1, LIST.length), { needsUpdate: true });
export const photos = {
  uPhoto: { value: plain(([, , ...colour]) => [...colour.map((v) => v * 255), 255]) },
  uRelief: { value: plain(() => [128, 128, 200, 128]) },
  uStuff: { value: LIST.map(([, metres, r, g, b]) => new THREE.Vector4(r, g, b, metres)) },
};

/** Fetches the photos and hands them to the graphics card. */
export async function loadPhotos(renderer, wide = 1024) {
  const job = { base: new URL("../../photos/", import.meta.url).href, wide, layers: LIST.length };
  // Old versions of Safari can only draw on the page itself.
  const data = typeof OffscreenCanvas === "function" ? await aside(job) : await unpack(job, document.createElement("canvas"));
  for (const [name, block, space] of [["uPhoto", data.look, THREE.SRGBColorSpace], ["uRelief", data.relief, THREE.NoColorSpace]]) {
    const texture = new THREE.DataArrayTexture(block, wide, wide, LIST.length);
    texture.colorSpace = space;
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = photos[name].value.anisotropy;
    texture.needsUpdate = true;
    renderer.initTexture(texture);
    // It lies on the graphics card now; the copy here is 50 MB of nothing.
    texture.image.data = null;
    photos[name].value.dispose();
    photos[name].value = texture;
  }
}
const aside = (job) => new Promise((done, fail) => {
  const worker = new Worker(new URL("./photo-worker.js", import.meta.url), { type: "module" });
  worker.onerror = (event) => fail(new Error(event.message || "photos"));
  worker.onmessage = ({ data }) => {
    worker.terminate();
    if (data.failed) fail(new Error(data.failed));
    else done(data);
  };
  worker.postMessage(job);
});

/** How sharp the photos stay on ground that one sees at a low angle, 1 to 8. */
export function sharpen(renderer, how) {
  const gl = renderer.getContext();
  const { TEXTURE_MAX_ANISOTROPY_EXT: name } = gl.getExtension("EXT_texture_filter_anisotropic") ?? {};
  for (const { value } of [photos.uPhoto, photos.uRelief]) {
    value.anisotropy = how;
    const texture = renderer.properties.get(value).__webglTexture;
    if (!name || !texture) continue;
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    gl.texParameterf(gl.TEXTURE_2D_ARRAY, name, Math.min(how, renderer.capabilities.getMaxAnisotropy()));
  }
}

/** For the shaders. A place is always given in metres, x to the right and y up, together with how fast it changes from pixel to pixel. */
export const photoGlsl = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray uPhoto, uRelief; uniform vec4 uStuff[${LIST.length}];
${LIST.map(([name], k) => `const int ${name}=${k};`).join(" ")}
/** What a photo knows about a point: colour, slope (sideways, up, outwards), hollows, roughness, height. For RUST the hollow says where paint is left. */
struct Stuff { vec3 c; vec3 n; float hollow, rough, high; };
Stuff melt(Stuff a,Stuff b,float w){ return Stuff(mix(a.c,b.c,w),mix(a.n,b.n,w),mix(a.hollow,b.hollow,w),mix(a.rough,b.rough,w),mix(a.high,b.high,w)); }
/** b grows over a, first where a is deep and b is high. */
Stuff cover(Stuff a,Stuff b,float amount,float sharp){ float w=smoothstep(.5-sharp,.5+sharp,amount+(b.high-.5)*.38-(a.high-.5)*.38); return melt(a,b,clamp(w*step(.004,amount),0.,1.)); }
Stuff photoAt(int k,vec2 q,vec2 dx,vec2 dy){
  vec3 at=vec3(q.x,-q.y,float(k)); vec2 gx=vec2(dx.x,-dx.y), gy=vec2(dy.x,-dy.y); vec4 a=textureGrad(uPhoto,at,gx,gy), b=textureGrad(uRelief,at,gx,gy);
  vec2 s=b.rg*2.-1.; return Stuff(a.rgb,vec3(s,sqrt(max(1.-dot(s,s),.04))),a.a,b.b,b.a);
}
Stuff photo(int k,vec2 p,vec2 dx,vec2 dy){ float m=1./uStuff[k].w; return photoAt(k,p*m,dx*m,dy*m); }
/** The same without a pattern that repeats: pieces from different places of the photo, melted together. */
Stuff loose(int k,vec2 p,vec2 dx,vec2 dy,float seed){
  float m=1./uStuff[k].w; vec2 q=p*m; float v=noise4(q*1.9+seed*61.).r*9., i=floor(v), w=smoothstep(.36,.64,v-i);
  vec2 o0=fract(sin(vec2(i,i+17.)*vec2(12.9898,78.233)+seed*7.)*437.585), o1=fract(sin(vec2(i+1.,i+18.)*vec2(12.9898,78.233)+seed*7.)*437.585);
  // The piece that counts more first; mostly it is enough.
  bool other=w>.5; Stuff a=photoAt(k,q+(other?o1:o0),dx*m,dy*m); if(other) w=1.-w;
  if(w>.004){ Stuff b=photoAt(k,q+(other?o0:o1),dx*m,dy*m); a=melt(a,b,smoothstep(.25,.75,w+(b.high-a.high)*.55)); }
  return a;
}
/** The photo in another colour. */
void dye(inout Stuff m,int k,vec3 colour,float how){ m.c=mix(m.c,min(m.c/uStuff[k].rgb,vec3(3.2))*colour,how); }
/** Turns a slope on a surface with its own right, up and outwards into the world. */
vec3 turned(vec3 s,vec3 T,vec3 U,vec3 N,float strong){ return normalize(T*s.x*strong+U*s.y*strong+N*s.z); }
`;

export const aroundGlsl = /* glsl */ `
/** A photo laid on from the two sides that face it best. bend is where its slopes point, in the measures of the thing. */
Stuff around(int k,vec3 p,vec3 n,float size,float seed,out vec3 bend){
  vec3 w=pow(abs(n),vec3(6.)); p=p*size+vec3(floor(seed*41.)*.37,floor(seed*83.)*.41,floor(seed*17.)*.53); vec3 px=dFdx(p), py=dFdy(p); float least=min(w.x,min(w.y,w.z));
  bool notX=w.x==least, notZ=!notX&&w.z==least; Stuff m, a; vec2 v;
  // First the side x or, where that one counts least, the side y; then the side z or y.
  float w0=notX?w.y:w.x, w1=notZ?w.y:w.z; float all=w0+w1; w1/=all;
  if(notX) m=photo(k,p.xz,px.xz,py.xz); else m=photo(k,p.zy,px.zy,py.zy); bend=notX?vec3(m.n.x,0.,m.n.y):vec3(0.,m.n.y,m.n.x);
  if(w1>.04){ v=notZ?p.xz:p.xy; a=photo(k,v,notZ?px.xz:px.xy,notZ?py.xz:py.xy); m=melt(m,a,w1); bend=mix(bend,notZ?vec3(a.n.x,0.,a.n.y):vec3(a.n.xy,0.),w1); }
  return m;
}
`;
