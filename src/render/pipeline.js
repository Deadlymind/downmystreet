// Draws one picture: lamp shadow, scene, light beams in the water, glow, sonar lines, film look.
import * as THREE from "../../vendor/three.module.min.js";
import { shared, uniformsWith, waterGlsl } from "./water.js";

const flatVertex = "varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }";

/** The rooms of a house add light of their own to every line of sight. */
const beamFragment = (head = "", rooms = "") => /* glsl */ `
${waterGlsl}
${head}
varying vec2 vUv; uniform sampler2D uDepth; uniform mat4 uUnproject; uniform float uFrame, uShafts, uHaze;
#ifdef CORNERS
uniform vec2 uView, uPixel;
vec3 placeAt(vec2 p){ vec4 h=uUnproject*vec4(p*2.-1.,textureLod(uDepth,p,0.).r*2.-1.,1.); return h.xyz/h.w; }
/** How much of the soft light from all around reaches a place: less in corners, under cars and behind shutters. */
float corners(vec3 p,float far){
  if(textureLod(uDepth,vUv,0.).r>.99999||far>70.) return 1.;
  vec3 r=placeAt(vUv+vec2(uPixel.x,0.))-p, l=p-placeAt(vUv-vec2(uPixel.x,0.)), u=placeAt(vUv+vec2(0.,uPixel.y))-p, d=p-placeAt(vUv-vec2(0.,uPixel.y));
  vec3 n=normalize(cross(dot(r,r)<dot(l,l)?r:l,dot(u,u)<dot(d,d)?u:d)); if(dot(n,uCam-p)<0.) n=-n;
  float turn=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), sum=0.;
  for(int i=0;i<CORNERS;i++){
    float k=(float(i)+turn)/float(CORNERS), a=float(i)*2.39996+turn*6.2832; vec2 o=vec2(cos(a),sin(a))*mix(.04,1.8,k*k)/(uView*2.*far); o*=min(1.,.22/length(o));
    vec3 v=placeAt(vUv+o)-p; float q=dot(v,v); sum+=max(dot(v,n)/sqrt(q+1e-4)-.09,0.)*max(0.,1.-q*.2);
  }
  return mix(1.,clamp(1.-sum*2.1/float(CORNERS),0.,1.),exp(-far*.028));
}
#endif
void main(){
  vec4 h=uUnproject*vec4(vUv*2.-1.,texture2D(uDepth,vUv).r*2.-1.,1.); vec3 dir=h.xyz/h.w-uCam; float far=length(dir); dir/=far;
  vec3 sum=vec3(0.);
  float jitter=fract(52.9829189*fract(dot(gl_FragCoord.xy+5.588238*mod(uFrame,64.),vec2(.06711056,.00583715))));
  if(uUnder>.5){
    if(uLampColor.r>.001){
      // Where does this line of sight cross the cone of the lamp?
      float cc=uLampCone.x*uLampCone.x; vec3 co=uCam-uLampPos; float dv=dot(dir,uLampDir), cv=dot(co,uLampDir);
      float a=dv*dv-cc, b=2.*(dv*cv-dot(dir,co)*cc), c=cv*cv-dot(co,co)*cc, det=b*b-4.*a*c;
      float t0=1., t1=0.;
      if(det>=0.&&abs(a)>1e-5){
        float q=sqrt(det), r0=(-b-q)/(2.*a), r1=(-b+q)/(2.*a); if(r0>r1){ float s=r0; r0=r1; r1=s; }
        bool f0=cv+dv*r0>0., f1=cv+dv*r1>0.;
        if(a<0.){ if(f0&&f1){ t0=r0; t1=r1; } }
        else { if(dv>0.){ t0=f0?r0:r1; t1=1e4; } else { t0=0.; t1=f1?r1:r0; } }
      } else if(c>0.){ t0=0.; t1=1e4; }
      t0=max(t0,0.); t1=min(t1,min(far,64.));
      // Keep the steps where the light is: within 50 m of the lamp.
      float m=-dot(co,dir), w=2500.-dot(co,co)+m*m; if(w>0.){ w=sqrt(w); t0=max(t0,m-w); t1=min(t1,m+w); } else t1=0.;
      if(t1>t0){
        float len=(t1-t0)/float(STEPS);
        for(int i=0;i<STEPS;i++){
          float t=t0+(float(i)+jitter)*len; vec3 p=uCam+dir*t; vec3 l; float d; float cone=beamCone(p,l,d);
          if(cone<.0004) continue;
          vec4 q=uLampMat*vec4(p,1.); vec3 s=q.xyz/q.w*.5+.5; float lit=step(s.z-.0002,texture2D(uLampMap,s.xy).r);
          vec3 drift=p*.42+vec3(uTime*.05,-uTime*.03,uTime*.04); float murk=noise4(drift.xz*.7+drift.y*vec2(.71,.37)).g; float dust=.12+3.4*murk*murk*(.5+noise4(drift.yx*1.7).r);
          sum+=uLampColor*lampFade(d)*cone*lit*dust*clearness(t)*len*(.50-.42*dot(l,-dir))*smoothstep(.0,2.2,d);
        }
        sum*=uHaze;
      }
    }
    for(int i=0;i<POINTS;i++){
      vec3 q=uCam-uPoint[i].xyz; float c=dot(q,q); if(uPointColor[i].x+uPointColor[i].y+uPointColor[i].z<.001) continue;
      float b=dot(dir,q), s=1./sqrt(max(c-b*b,.05)); float l=s*(atan((far+b)*s)-atan(b*s));
      float dist=sqrt(c); sum+=uPointColor[i]*l*clearness(dist)*.030*smoothstep(uPoint[i].w*9.,0.,dist);
    }
    if(uShafts>.001){
      float len=min(far,60.)/8.; float acc=0.;
      for(int i=0;i<8;i++){ vec3 p=uCam+dir*(float(i)+jitter)*len; float down=uSea-p.y; if(down<0.) break; vec2 k=p.xz+p.y*vec2(.42,.25); float r=texture2D(uCaustic,k*.018+uTime*.004).r*texture2D(uCaustic,k*.011-uTime*.003).r; acc+=r*exp(-down*.055)*exp(-(float(i)+jitter)*len*.02); }
      sum+=vec3(.16,.50,.52)*acc*len*.055*uShafts*uDay;
    }
    ${rooms}
  }
  float shade=1.;
#ifdef CORNERS
  shade=corners(h.xyz/h.w,far);
#endif
  gl_FragColor=vec4(sum,shade);
}`;

const blurFragment = /* glsl */ `
varying vec2 vUv; uniform sampler2D uImage, uDepth; uniform vec2 uStep; uniform float uNearFar;
float z(vec2 p){ return 1./(1.0001-texture2D(uDepth,p).r); }
void main(){
  float c=z(vUv); vec3 sum=texture2D(uImage,vUv).rgb*.22; float w=.22;
  for(int i=1;i<=4;i++){ float g=exp(-float(i*i)*.11)*.2; vec2 o=uStep*(float(i)*1.5-.25);
    float a=g*exp(-abs(z(vUv+o)-c)/c*4.), b=g*exp(-abs(z(vUv-o)-c)/c*4.);
    sum+=texture2D(uImage,vUv+o).rgb*a+texture2D(uImage,vUv-o).rgb*b; w+=a+b; }
#ifdef CORNERS
  float shade=texture2D(uImage,vUv).a*.22, all=.22;
  for(int i=1;i<=4;i++){ float g=exp(-float(i*i)*.11)*.2; vec2 o=uStep*(float(i)*1.5-.25); float a=g*exp(-abs(z(vUv+o)-c)/c*24.), b=g*exp(-abs(z(vUv-o)-c)/c*24.); shade+=texture2D(uImage,vUv+o).a*a+texture2D(uImage,vUv-o).a*b; all+=a+b; }
  gl_FragColor=vec4(sum/w,shade/all);
#else
  gl_FragColor=vec4(sum/w,1.);
#endif
}`;

const downFragment = /* glsl */ `
varying vec2 vUv; uniform sampler2D uImage, uExtra; uniform vec2 uPixel; uniform float uFirst;
vec3 s(vec2 o){ vec3 c=texture2D(uImage,vUv+o*uPixel).rgb; if(uFirst>.5){ c+=texture2D(uExtra,vUv+o*uPixel).rgb; float m=max(c.r,max(c.g,c.b)); c*=1./(1.+m*.12); c=min(c,vec3(12.)); } return c; }
void main(){
  vec3 c=s(vec2(0.))*.125;
  c+=(s(vec2(-1.,-1.))+s(vec2(1.,-1.))+s(vec2(-1.,1.))+s(vec2(1.,1.)))*.125;
  c+=(s(vec2(-2.,0.))+s(vec2(2.,0.))+s(vec2(0.,-2.))+s(vec2(0.,2.)))*.0625;
  c+=(s(vec2(-2.,-2.))+s(vec2(2.,-2.))+s(vec2(-2.,2.))+s(vec2(2.,2.)))*.03125;
  gl_FragColor=vec4(max(c,vec3(0.)),1.);
}`;
const upFragment = /* glsl */ `
varying vec2 vUv; uniform sampler2D uImage; uniform vec2 uPixel; uniform float uAmount;
void main(){
  vec3 c=texture2D(uImage,vUv).rgb*4.; vec2 p=uPixel;
  c+=(texture2D(uImage,vUv+vec2(p.x,0.)).rgb+texture2D(uImage,vUv-vec2(p.x,0.)).rgb+texture2D(uImage,vUv+vec2(0.,p.y)).rgb+texture2D(uImage,vUv-vec2(0.,p.y)).rgb)*2.;
  c+=texture2D(uImage,vUv+p).rgb+texture2D(uImage,vUv-p).rgb+texture2D(uImage,vUv+vec2(p.x,-p.y)).rgb+texture2D(uImage,vUv+vec2(-p.x,p.y)).rgb;
  gl_FragColor=vec4(c/16.*uAmount,1.);
}`;

const finalFragment = /* glsl */ `
varying vec2 vUv; uniform sampler2D uImage, uBeam, uBloom, uDepth, uNoise; uniform mat4 uUnproject; uniform vec2 uSize; uniform vec3 uCam; uniform vec4 uPing;
uniform float uTime, uExposure, uWet, uNearFar, uFade, uHurt, uUnder, uBloomAmount;
vec3 film(vec3 x){
  // Filmic curve after Stephen Hill's fit of ACES.
  x=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777)*x;
  x=(x*(x+.0245786)-.000090537)/(x*(.983729*x+.4329510)+.238081);
  return clamp(mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602)*x,0.,1.);
}
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float raw(vec2 p){ return texture2D(uDepth,p).r; }
void main(){
  vec2 uv=vUv, mid=uv-.5; float r2=dot(mid,mid);
  if(uWet>.001){ vec4 n=texture2D(uNoise,uv*vec2(1.4,.8)+vec2(0.,uTime*.16)); vec4 m=texture2D(uNoise,uv*3.+vec2(uTime*.05,uTime*.3)); uv+=(vec2(n.r,n.g)-.5)*.10*uWet+(m.rg-.5)*.03*uWet; }
  if(uHurt>.001) uv+=vec2(sin(uv.y*37.+uTime*41.),cos(uv.x*29.+uTime*37.))*.006*uHurt;
  vec2 split=mid*r2*(.012+.05*uHurt+.02*uWet);
  vec3 c; c.r=texture2D(uImage,uv+split).r; c.g=texture2D(uImage,uv).g; c.b=texture2D(uImage,uv-split).b;
#ifdef CORNERS
  // The shade in the corners. Where the lamp shines straight in there is less of it.
  c*=mix(texture2D(uBeam,uv).a,1.,.6*smoothstep(.05,.8,dot(c,vec3(.3,.55,.15))));
#endif
  c+=texture2D(uBeam,uv).rgb; c+=texture2D(uBloom,uv).rgb*uBloomAmount;
  // The sonar draws every edge it has passed.
  if(uPing.w<8.&&uUnder>.5){
    float d=raw(uv);
    if(d<.99999){
      vec4 h=uUnproject*vec4(uv*2.-1.,d*2.-1.,1.); vec3 p=h.xyz/h.w; float away=length(p-uPing.xyz), front=uPing.w*78., behind=front-away;
      float reach=smoothstep(300.,60.,away);
      if(behind>-3.){
        vec2 px=1.15/uSize; float far=length(p-uCam);
        float e=abs(raw(uv+vec2(px.x,0.))+raw(uv-vec2(px.x,0.))-2.*d)+abs(raw(uv+vec2(0.,px.y))+raw(uv-vec2(0.,px.y))-2.*d);
        e=smoothstep(.0011,.0075,e*uNearFar*far);
        float glow=smoothstep(-3.,0.,behind)*exp(-max(behind,0.)/70.)*smoothstep(8.,4.5,uPing.w);
        float ring=exp(-behind*behind*.10)*smoothstep(0.,20.,away);
        c+=vec3(.32,1.,.80)*(e*glow*1.15+ring*(.06+.26*e))*reach*1.25;
      }
    }
  }
#ifdef CORNERS
  c*=uExposure*mix(1.,mix(.72,.42,uUnder),smoothstep(.10,.62,r2));
#else
  c*=uExposure*mix(1.,.42,smoothstep(.10,.62,r2));
#endif
  c=film(c);
  // A little colour of the deep in the shadows, warmth in the lights.
  float l=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(l),c,1.10); c+=vec3(-.004,.004,.008)*(1.-l)*uUnder;
  c=pow(max(c,vec3(0.)),vec3(1./2.2));
  c+=(hash2(gl_FragCoord.xy+fract(uTime)*vec2(71.,113.))-.5)*(.018+.012*(1.-l));
  c*=uFade; c+=(hash2(gl_FragCoord.yx+fract(uTime*1.7)*97.)-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

export class Pipeline {
  constructor(renderer, { samples = 4, steps = 22, beamScale = 0.5, shadow = 1024 } = {}) {
    this.renderer = renderer;
    this.samples = samples;
    this.beamScale = beamScale;
    this.frame = 0;
    this.exposure = 1.25;
    this.wet = 0;
    this.fade = 1;
    this.hurt = 0;
    this.shafts = 0.5;
    this.bloom = 0.9;
    const depth = new THREE.DepthTexture(shadow, shadow);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.lampTarget = new THREE.WebGLRenderTarget(shadow, shadow, { depthTexture: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.lampCamera = new THREE.PerspectiveCamera(78, 1, 0.35, 90);
    this.lampCamera.layers.set(1);
    shared.uLampMap.value = depth;
    this.screen = new THREE.Scene();
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
    this.quad = new THREE.Mesh(triangle);
    this.quad.frustumCulled = false;
    this.screen.add(this.quad);
    this.eye = new THREE.Camera();
    const pass = (fragmentShader, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: flatVertex, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra });
    this.unproject = new THREE.Matrix4();
    const own = { uDepth: { value: null }, uUnproject: { value: this.unproject }, uFrame: { value: 0 }, uShafts: { value: 0 }, uHaze: { value: 0.026 }, uView: { value: new THREE.Vector2(1, 1) }, uPixel: { value: new THREE.Vector2() } };
    this.beam = pass(beamFragment(), uniformsWith(own), { defines: { STEPS: steps } });
    this.beamIn = (head, rooms, more) => pass(beamFragment(head, rooms), uniformsWith({ ...own, ...more }), { defines: { STEPS: steps } });
    this.room = null;
    this.blur = pass(blurFragment, { uImage: { value: null }, uDepth: { value: null }, uStep: { value: new THREE.Vector2() }, uNearFar: { value: 1 } });
    this.down = pass(downFragment, { uImage: { value: null }, uExtra: { value: null }, uPixel: { value: new THREE.Vector2() }, uFirst: { value: 0 } });
    this.up = pass(upFragment, { uImage: { value: null }, uPixel: { value: new THREE.Vector2() }, uAmount: { value: 1 } }, { blending: THREE.AdditiveBlending, transparent: true });
    this.final = pass(finalFragment, { uImage: { value: null }, uBeam: { value: null }, uBloom: { value: null }, uDepth: { value: null }, uNoise: shared.uNoise, uUnproject: { value: this.unproject }, uSize: { value: new THREE.Vector2() }, uCam: shared.uCam, uPing: shared.uPing, uTime: shared.uTime, uUnder: shared.uUnder, uExposure: { value: 1 }, uWet: { value: 0 }, uFade: { value: 1 }, uHurt: { value: 0 }, uNearFar: { value: 1 }, uBloomAmount: { value: 0.1 } });
    // What stands above the water, upside down, for the evening the sea came.
    this.mirrorCamera = new THREE.PerspectiveCamera();
    this.mirrorPlane = new THREE.Plane();
    this.mirrorMat = new THREE.Matrix4();
  }

  /** The same steps for the realistic look, which also has soft shade in all its corners. */
  cornered({ fragmentShader, uniforms, defines, userData }) {
    return (userData.fine ??= new THREE.ShaderMaterial({ vertexShader: flatVertex, fragmentShader, uniforms, defines: { ...defines, CORNERS: 12 }, depthTest: false, depthWrite: false }));
  }
  get fine() {
    return (this.fineSet ??= Object.fromEntries(["beam", "blur", "final"].map((name) => [name, this.cornered(this[name])])));
  }

  /** Draws the scene as the water at height y sees it. The mirror itself must be hidden meanwhile. */
  reflect(scene, camera, y) {
    const { renderer, mirrorCamera: eye } = this;
    const w = Math.max(8, Math.round(this.width * this.mirrorScale));
    const h = Math.max(8, Math.round(this.height * this.mirrorScale));
    if (!this.mirror || this.mirror.width !== w || this.mirror.height !== h) {
      this.mirror?.dispose();
      this.mirror = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    }
    const look = new THREE.Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
    eye.position.set(camera.position.x, 2 * y - camera.position.y, camera.position.z);
    eye.up.set(up.x, -up.y, up.z);
    eye.lookAt(eye.position.x + look.x, eye.position.y - look.y, eye.position.z + look.z);
    eye.updateMatrixWorld();
    eye.projectionMatrix.copy(camera.projectionMatrix);
    eye.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    this.unproject.multiplyMatrices(eye.matrixWorld, eye.projectionMatrixInverse);
    this.mirrorMat.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(eye.projectionMatrix).multiply(eye.matrixWorldInverse);
    // The near end of the view lies on the water (after Lengyel), so nothing below it gets into the picture.
    const plane = this.mirrorPlane.setComponents(0, 1, 0, -y - 0.02).applyMatrix4(eye.matrixWorldInverse);
    const e = eye.projectionMatrix.elements;
    const clip = new THREE.Vector4(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
    const far = new THREE.Vector4((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    clip.multiplyScalar(2 / clip.dot(far));
    e[2] = clip.x;
    e[6] = clip.y;
    e[10] = clip.z + 1;
    e[14] = clip.w;
    const before = shared.uCam.value.clone();
    shared.uCam.value.copy(eye.position);
    renderer.setRenderTarget(this.mirror);
    renderer.clear();
    renderer.render(scene, eye);
    shared.uCam.value.copy(before);
    return this.mirror.texture;
  }

  /** Weaker computers get fewer samples at the edges, and smaller beams and mirrors. */
  lighten(on) {
    this.light = on;
    this.width = 0;
  }
  setSize(width, height) {
    if (this.width === width && this.height === height) return;
    this.width = width;
    this.height = height;
    const beamScale = Math.min(this.beamScale, this.light ? 0.4 : 1);
    this.mirrorScale = beamScale;
    this.main?.dispose();
    this.beams?.forEach((one) => one.dispose());
    this.glow?.forEach((one) => one.dispose());
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    this.main = new THREE.WebGLRenderTarget(width, height, { type: THREE.HalfFloatType, samples: Math.min(this.samples, this.light ? 2 : 4), depthTexture: new THREE.DepthTexture(width, height) });
    const bw = Math.max(8, Math.round(width * beamScale));
    const bh = Math.max(8, Math.round(height * beamScale));
    this.beams = [new THREE.WebGLRenderTarget(bw, bh, half), new THREE.WebGLRenderTarget(bw, bh, half)];
    this.glow = [];
    let w = width;
    let h = height;
    for (let i = 0; i < 6; i++) {
      w = Math.max(4, w >> 1);
      h = Math.max(4, h >> 1);
      this.glow.push(new THREE.WebGLRenderTarget(w, h, half));
    }
    this.final.uniforms.uSize.value.set(width, height);
  }

  draw(material, target, clear = false) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target);
    if (clear) this.renderer.clear();
    this.renderer.render(this.screen, this.eye);
  }

  /** Draws what the lamp can see, so everything else lies in shadow. */
  castShadow(scene, casters) {
    const camera = this.lampCamera;
    camera.position.copy(shared.uLampPos.value);
    camera.up.set(0, Math.abs(shared.uLampDir.value.y) > 0.98 ? 0 : 1, Math.abs(shared.uLampDir.value.y) > 0.98 ? 1 : 0);
    camera.lookAt(shared.uLampPos.value.clone().add(shared.uLampDir.value));
    camera.updateMatrixWorld();
    shared.uLampMat.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const mesh of casters) {
      mesh.userData.picture = mesh.material;
      mesh.material = mesh.userData.shadow;
    }
    this.renderer.setRenderTarget(this.lampTarget);
    this.renderer.clear();
    this.renderer.render(scene, camera);
    for (const mesh of casters) mesh.material = mesh.userData.picture;
  }

  render(scene, camera, casters, target = null) {
    const { renderer } = this;
    const under = shared.uUnder.value > 0.5;
    this.frame++;
    if (under && shared.uLampColor.value.r > 0.001) this.castShadow(scene, casters);
    this.unproject.multiplyMatrices(camera.matrixWorld, camera.projectionMatrixInverse);
    renderer.setRenderTarget(this.main);
    renderer.clear();
    renderer.render(scene, camera);
    const depth = this.main.depthTexture;

    const steps = this.real ? this.fine : this;
    const beam = !this.room ? steps.beam : this.real ? this.cornered(this.room) : this.room;
    if (this.real) {
      const { elements } = camera.projectionMatrix;
      beam.uniforms.uView.value.set(1 / elements[0], 1 / elements[5]);
      beam.uniforms.uPixel.value.set(1 / this.width, 1 / this.height);
    }
    beam.uniforms.uDepth.value = depth;
    beam.uniforms.uFrame.value = this.frame;
    beam.uniforms.uShafts.value = this.shafts;
    this.draw(beam, this.beams[0]);
    if (under || this.real) {
      this.blur.uniforms.uDepth.value = depth;
      for (const [from, to, x, y] of [
        [0, 1, 1, 0],
        [1, 0, 0, 1],
      ]) {
        this.blur.uniforms.uImage.value = this.beams[from].texture;
        this.blur.uniforms.uStep.value.set(x / this.beams[0].width, y / this.beams[0].height);
        this.draw(steps.blur, this.beams[to]);
      }
    }

    let image = this.main.texture;
    let w = this.width;
    let h = this.height;
    this.glow.forEach((level, i) => {
      this.down.uniforms.uImage.value = image;
      this.down.uniforms.uExtra.value = this.beams[0].texture;
      this.down.uniforms.uFirst.value = i ? 0 : 1;
      this.down.uniforms.uPixel.value.set(1 / w, 1 / h);
      this.draw(this.down, level);
      image = level.texture;
      w = level.width;
      h = level.height;
    });
    renderer.autoClear = false;
    for (let i = this.glow.length - 1; i > 0; i--) {
      this.up.uniforms.uImage.value = this.glow[i].texture;
      this.up.uniforms.uPixel.value.set(1 / this.glow[i].width, 1 / this.glow[i].height);
      this.up.uniforms.uAmount.value = 0.85;
      this.draw(this.up, this.glow[i - 1]);
    }

    const u = this.final.uniforms;
    u.uImage.value = this.main.texture;
    u.uBeam.value = this.beams[0].texture;
    u.uBloom.value = this.glow[0].texture;
    u.uDepth.value = depth;
    u.uExposure.value = this.exposure;
    u.uWet.value = this.wet;
    u.uFade.value = this.fade;
    u.uHurt.value = this.hurt;
    u.uNearFar.value = 1 / camera.near - 1 / camera.far;
    u.uBloomAmount.value = this.bloom * 0.1;
    this.draw(steps.final, target);
    renderer.setRenderTarget(null);
  }
}
