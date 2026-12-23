// What is only there on the evening the sea came: spray over the first wave, and boats with lanterns.
import * as THREE from "../../vendor/three.module.min.js";
import { floodGlsl, uniformsWith, waterGlsl } from "../render/water.js";
import { solidMaterial } from "./materials.js";
import { Shape } from "./shapes.js";
import { waveAt } from "./surface.js";

/** Drops and mist that fly up where the first wave breaks. */
export function makeSpray(count = 2600) {
  const g = new THREE.BufferGeometry();
  const seeds = new Float32Array(count * 4);
  for (let i = 0; i < seeds.length; i++) seeds[i] = Math.random();
  g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  g.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
  const material = new THREE.ShaderMaterial({
    uniforms: uniformsWith({ uScale: { value: 600 } }),
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime, uScale, uSea; uniform vec3 uCam; uniform vec4 uFlood; uniform sampler2D uNoise; varying vec3 vPos; varying float vMist, vFade;
      ${floodGlsl}
      float dot1(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); }
      void main(){
        vMist=step(.80,aSeed.w); float up=mix(1.4+4.6*aSeed.y*aSeed.y,.9+1.1*aSeed.y,vMist), life=mix(up/4.9,1.1,vMist);
        float beat=uTime/life+aSeed.x*9., t=fract(beat)*life; vec2 dir=uFlood.xy, along=vec2(-dir.y,dir.x);
        float wide=dot1(vec2(floor(beat),aSeed.z*91.))*2.-1., far=max(abs(uFlood.z-dot(uCam.xz,dir)),6.);
        // Thick near the camera, thinner to the sides.
        float a=dot(uCam.xz,along)+sign(wide)*wide*wide*(16.+far*1.15);
        vec2 p=along*a+dir*uFlood.z; for(int i=0;i<2;i++) p=along*a+dir*(dot(p,dir)+past(p)-1.3);
        float y=flood(p)-.12; p+=dir*(t*(1.8*aSeed.z-.2)-.5+aSeed.x)+along*(aSeed.w-.5)*t;
        vPos=vec3(p.x,y+up*t-mix(4.9,.55,vMist)*t*t,p.y); vFade=mix(1.,sin(t/life*3.1416),vMist);
        vec4 v=viewMatrix*vec4(vPos,1.); gl_Position=projectionMatrix*v; float z=max(-v.z,.2);
        gl_PointSize=clamp(mix(.008+.020*aSeed.z*aSeed.z*aSeed.z,.8+aSeed.z*1.5,vMist)*uScale/z,1.,mix(16.,280.,vMist)); vFade*=smoothstep(.25,1.2,z); if(uFlood.w<.5) gl_Position=vec4(2.);
      }`,
    fragmentShader: /* glsl */ `
      ${waterGlsl}
      varying vec3 vPos; varying float vMist, vFade;
      void main(){
        float r=length(gl_PointCoord-.5); if(r>.5) discard; vec3 v=normalize(vPos-uCam);
        vec3 c=vec3(.050,.066,.095)+vec3(1.25,.50,.20)*pow(max(dot(v,normalize(uSun)),0.),5.)*.85;
        for(int i=0;i<POINTS;i++){ float k=length(uPoint[i].xyz-vPos); c+=uPointColor[i]*smoothstep(uPoint[i].w,0.,k)*.22; }
        float a=mix(smoothstep(.5,.1,r)*.6,pow(1.-r*2.,1.6)*.085*(.4+1.2*noise4(gl_PointCoord*7.+vPos.xz*.6).g),vMist); gl_FragColor=vec4(c*a*vFade,1.);
      }`,
  });
  const points = new THREE.Points(g, material);
  points.frustumCulled = false;
  points.renderOrder = 6;
  return points;
}

/** An open boat with people, their bundles and a lantern on a pole. */
function boat() {
  const s = new Shape();
  const wood = "#6e4a2c";
  s.turned([[0.001, -0.22], [0.42, -0.16], [0.7, 0.12], [0.8, 0.46], [0.74, 0.46], [0.62, 0.14], [0.001, 0.0]], wood, { size: [1.08, 1, 2.9], gloss: 0.25 }, 22);
  for (const z of [-1.2, -0.1, 1.0]) s.box(1.36, 0.05, 0.26, "#8a6a48", { at: [0, 0.32, z] });
  const person = (x, z, turn, size, coat, skin, hat) => {
    const at = (px, py, pz) => [x + (px * Math.cos(turn) + pz * Math.sin(turn)) * size, 0.34 + py * size, z + (-px * Math.sin(turn) + pz * Math.cos(turn)) * size];
    const more = { glow: 0.1 };
    s.tube(0.13, 0.23, 0.6, coat, { ...more, at: at(0, 0.3, 0), size }, 10);
    s.ball(0.17, coat, { ...more, at: at(0, 0.56, 0), size: [size * 1.15, size * 0.7, size * 0.9] }, 10, 7);
    s.bent([at(-0.2, 0.54, 0.02), at(-0.24, 0.34, 0.16), at(-0.08, 0.26, 0.32)], 0.05 * size, coat, more, 6, 6);
    s.bent([at(0.2, 0.54, 0.02), at(0.24, 0.34, 0.16), at(0.08, 0.26, 0.32)], 0.05 * size, coat, more, 6, 6);
    s.ball(0.105, skin, { ...more, at: at(0, 0.8, 0.02), size: [size, size * 1.15, size] }, 10, 8);
    s.ball(0.118, hat, { ...more, at: at(0, 0.86, -0.012), size: [size, size * 0.9, size] }, 10, 6);
  };
  person(-0.26, -1.15, 0.1, 1, "#7c3b2a", "#8a5a3c", "#d9c8a0");
  person(0.32, -1.1, -0.2, 0.7, "#c79632", "#b98462", "#7c2430");
  person(0.05, 0.0, 0.0, 1.05, "#2f4a5c", "#c08e6c", "#2a2320");
  person(-0.22, 1.0, 2.9, 0.92, "#52603c", "#5f3d28", "#8a3a24");
  s.box(0.46, 0.34, 0.3, "#5a3a22", { at: [0.36, 0.5, 0.62], turn: [0, 0.3, 0] }).box(0.4, 0.26, 0.34, "#7d6a4c", { at: [-0.4, 0.46, -0.5], turn: [0, -0.4, 0] });
  s.ball(0.24, "#8d8263", { at: [0.36, 0.5, -0.55], size: [1, 0.8, 1.1] }, 10, 7);
  for (const e of [-1, 1]) s.tube(0.022, 0.022, 2.3, "#9a7a52", { at: [e * 1.35, 0.36, 0.25], turn: [0, 0, e * 1.12] }, 6).box(0.5, 0.02, 0.15, "#9a7a52", { at: [e * 2.42, -0.14, 0.25], turn: [0, 0, -e * 0.45] });
  s.tube(0.022, 0.026, 1.75, "#4a3826", { at: [0, 1.06, 1.85], turn: [0.08, 0, 0] }, 7);
  s.box(0.17, 0.24, 0.17, [1, 0.58, 0.22], { at: [0, 1.86, 1.98], glow: 9 }).box(0.21, 0.04, 0.21, "#241d18", { at: [0, 2.0, 1.98] }).box(0.21, 0.04, 0.21, "#241d18", { at: [0, 1.72, 1.98] });
  return s;
}

const rock = /* glsl */ `
void move(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
  float s=shape.w*40., a=sin(uTime*.9+s)*.045, b=sin(uTime*1.25+s*1.7)*.06; p.y+=p.z*a+p.x*b; n=normalize(n+vec3(-b,0.,-a));
}`;

/** The boats that were ready that evening. Each is {x, z, turn}. */
export class Boats {
  constructor(list) {
    this.list = list;
    const base = boat().geometry();
    const g = new THREE.InstancedBufferGeometry();
    for (const [name, attribute] of Object.entries(base.attributes)) g.setAttribute(name, attribute);
    g.setIndex(base.index);
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(list.length * 4), 4);
    this.place.setUsage(THREE.DynamicDrawUsage);
    const shape = new Float32Array(list.length * 4);
    list.forEach((_, i) => shape.set([1, 1, 1, (i * 0.618 + 0.13) % 1], i * 4));
    g.setAttribute("iPlace", this.place);
    g.setAttribute("iShape", new THREE.InstancedBufferAttribute(shape, 4));
    g.instanceCount = list.length;
    const { picture, shadow } = solidMaterial({ many: true, move: rock, side: THREE.DoubleSide });
    shadow.dispose();
    this.mesh = new THREE.Mesh(g, picture);
    this.mesh.frustumCulled = false;
  }

  /** They row on slowly and lie on the water, however high it is. */
  update(dt, time, level, swell) {
    this.list.forEach((one, i) => {
      one.x += Math.sin(one.turn) * dt * 0.42;
      one.z += Math.cos(one.turn) * dt * 0.42;
      one.y = level + waveAt(one.x, one.z, time) * swell;
      this.place.setXYZW(i, one.x, one.y, one.z, one.turn);
    });
    this.place.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
