// The evening above the water: waves, the floating village, and the buoy that marks your street.
import * as THREE from "../../vendor/three.module.min.js";
import { floodGlsl, SEA, uniformsWith, waterGlsl } from "../render/water.js";
import { solidMaterial } from "./materials.js";
import { rings, Shape } from "./shapes.js";
import { boardMaterial } from "./signs.js";
import { waveAt, waveGlsl } from "./waves.js";
import { realSea } from "../real/sea.js";

/** With `film` it is the sea on its way in: a finer sheet with a front, foam and a mirror. */
export function makeOcean(film = false) {
  const position = [];
  const index = [];
  const around = film ? 220 : 160;
  const rings = film ? 210 : 88;
  const grow = 1.0955 ** (88 / rings);
  for (let r = 0; r <= rings; r++) {
    const far = r === 0 ? 0 : film ? 0.35 * r + 1.12 * grow ** r - 1.1 : 0.9 * grow ** r - 0.6;
    for (let a = 0; a < around; a++) {
      const k = (a / around) * Math.PI * 2 + (r % 2) * (Math.PI / around);
      position.push(Math.cos(k) * far, 0, Math.sin(k) * far);
      if (r < rings) {
        const next = (a + 1) % around;
        const i = r * around;
        index.push(i + a, i + around + a, i + next, i + next, i + around + a, i + around + next);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    uniforms: uniformsWith(film ? { uMirror: { value: null }, uMirrorMat: { value: new THREE.Matrix4() }, uMirrorOn: { value: 0 } } : {}),
    defines: film ? { FILM: 1 } : {},
    side: THREE.DoubleSide,
    vertexShader: `uniform float uTime, uSea, uSwell; uniform vec3 uCam; uniform vec4 uFlood; uniform sampler2D uNoise; centroid varying vec3 vPos;
      ${waveGlsl}
      ${floodGlsl}
      void main(){ vec3 p=position; p.xz+=uCam.xz; float far=length(position.xz); p.y=flood(p.xz)+swell(p.xz)*uSwell*smoothstep(420.,40.,far); vPos=p; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`,
    fragmentShader: /* glsl */ `
      ${waterGlsl}
      ${waveGlsl}
      // "centroid": on the horizon the middle of a pixel may lie beyond the end of the sea, and the place found there would be behind the camera.
      centroid varying vec3 vPos;
      #ifdef FILM
      uniform sampler2D uMirror; uniform mat4 uMirrorMat; uniform float uMirrorOn;
      /** White water: fine veins, and froth where there is much of it. */
      float froth(vec2 p,float much){
        vec2 w=vec2(noise4(p*.9).g,noise4(p*.9+17.).g)*1.3; float a=1.-smoothstep(.0,.075,abs(noise4(p*2.6+w).g-.5)), b=1.-smoothstep(.0,.10,abs(noise4(p*7.3-w*2.).g-.5));
        float lump=noise4(p*1.1+31.).r*.5+noise4(p*3.7+5.).g*.32+noise4(p*8.1).b*.18;
        return clamp(max(a*.75,b*.5)*smoothstep(.62,.95,much*.8+lump)+smoothstep(1.04-much*.72,1.30-much*.72,lump+.18),0.,1.);
      }
      #endif
      vec2 ripple(vec2 p,float far){
        float e=.35; vec2 a=p*1.35+vec2(uTime*.55,uTime*.31), b=p*.52-vec2(uTime*.21,uTime*.33), c=p*4.3+vec2(-uTime*.8,uTime*.6);
        vec2 s=vec2(noise4(a+vec2(e,0.)).r-noise4(a-vec2(e,0.)).r,noise4(a+vec2(0.,e)).r-noise4(a-vec2(0.,e)).r)*1.5;
        s+=vec2(noise4(b+vec2(e,0.)).r-noise4(b-vec2(e,0.)).r,noise4(b+vec2(0.,e)).r-noise4(b-vec2(0.,e)).r)*2.2;
        s+=vec2(noise4(c+vec2(e,0.)).g-noise4(c-vec2(e,0.)).g,noise4(c+vec2(0.,e)).g-noise4(c-vec2(0.,e)).g)*.55*smoothstep(26.,4.,far);
        return s;
      }
      void main(){
        vec3 v=vPos-uCam; float far=length(v); v/=far; vec2 s=slope(vPos.xz)*uSwell*smoothstep(420.,40.,far)+ripple(vPos.xz,far)*mix(.34,.10,smoothstep(8.,160.,far));
        vec3 n=normalize(vec3(-s.x,1.,-s.y));
        if(uUnder<.5){
          float facing=max(dot(-v,n),0.02); float fresnel=.02+.98*pow(1.-facing,5.); fresnel*=mix(1.,.82,smoothstep(20.,300.,far));
          vec3 r=reflect(v,n); r.y=abs(r.y)+.004; r=normalize(r); vec3 sky=skyOf(r,.5+3.*smoothstep(20.,400.,far));
          float crest=smoothstep(.1,.75,vPos.y-uSea); vec3 deep=mix(vec3(.0035,.017,.024),vec3(.010,.070,.072),crest*.8);
          #ifdef FILM
          // In the streets the water carries mud and mirrors the houses.
          deep=mix(vec3(.013,.0135,.0115),deep,smoothstep(2.,24.,uSea));
          if(uMirrorOn>.001){
            vec4 q=uMirrorMat*vec4(vPos.x,uSea,vPos.z,1.); vec2 uv=q.xy/q.w; float bend=.16/(1.+far*.09); vec2 to=vec2(dot(s,normalize(vec2(-v.z,v.x))),dot(s,normalize(v.xz)))*vec2(bend,bend*1.7);
            float blur=clamp(1.5+far*.012,1.5,3.2); vec3 m=textureLod(uMirror,uv+to,blur).rgb*.4+textureLod(uMirror,uv+to*.45+vec2(0.,.006),blur).rgb*.3+textureLod(uMirror,uv+to*1.7-vec2(0.,.008),blur+.5).rgb*.3;
            sky=mix(sky,m,uMirrorOn); fresnel=mix(fresnel,max(fresnel,.10+.9*pow(1.-facing,3.)),uMirrorOn);
          }
          #endif
          vec3 c=mix(deep,sky,fresnel);
          #ifdef FILM
          c+=vec3(1.9,.62,.20)*pow(max(dot(r,normalize(uSun)),0.),190.)*1.5;
          #else
          float night=nightly(); c*=mix(1.,.72,night); c+=vec3(1.9,.62,.20)*pow(max(dot(r,normalize(uSun)),0.),190.)*1.5*(1.-night)+vec3(.62,.72,.86)*pow(max(dot(r,moonAt()),0.),150.)*.85*night;
          #endif
          for(int i=0;i<POINTS;i++){ vec3 l=uPoint[i].xyz-vPos; float d=length(l); l/=d; float k=max(dot(r,l),0.); c+=uPointColor[i]*(pow(k,90.)*1.15+pow(k,900.)*5.)/(1.+d*.05)*step(.01,uPoint[i].w)*(.05+1.5*fresnel); }
          float foam=smoothstep(.62,.86,noise4(vPos.xz*2.1+s*2.).g*.6+noise4(vPos.xz*.42).r*.5)*smoothstep(.35,.7,vPos.y-uSea)*smoothstep(60.,10.,far); c=mix(c,vec3(.24,.30,.36)*(.25+.75*uDay),foam*.5);
          #ifdef FILM
          if(uSea<60.){
            vec2 q=vec2(dot(vPos.xz,vec2(-uFlood.y,uFlood.x)),dot(vPos.xz,uFlood.xy)); float b=uFlood.w>.5?past(vPos.xz):999., roar=smoothstep(15.,2.5,b), rest=smoothstep(95.,8.,b);
            float white=froth(q-vec2(0.,uTime*1.4),.16+.44*rest)*smoothstep(60.,25.,uSea)*smoothstep(150.,40.,far); vec3 m=n;
            if(b<15.){
              // The front stands up, breaks and tumbles over itself.
              float e=.22, h=flood(vPos.xz), face=smoothstep(3.4,.6,b); vec2 w=mix(vec2(q.x,b*1.2+uTime*1.5),vec2(q.x*1.25,vPos.y*1.5+b*.55+uTime*2.3),face);
              vec4 boil=noise4(w*2.3), churn=noise4(w*6.5+3.); m=normalize(vec3(h-flood(vPos.xz+vec2(e,0.)),e,h-flood(vPos.xz+vec2(0.,e)))*.9+vec3(boil.g-.5,(churn.b-.5)*.6,churn.g-.5)*.75);
              float fall=froth(w,.36+.30*boil.g), top=smoothstep(.1,1.25,vPos.y-uSea); white=mix(white,clamp(fall*(.35+.8*top)+smoothstep(.55,1.,top+boil.r*.5-.25)*.6,0.,1.),roar); c=mix(c,mix(vec3(.012,.013,.012),vec3(.030,.045,.046),top),roar*.85);
            }
            vec3 lit=shine(vec3(.60,.65,.70),m,vPos,.25,0.)*mix(1.,.45+.75*smoothstep(-.4,1.3,vPos.y-uSea),roar); float glow=pow(max(dot(v,normalize(uSun)),0.),4.);
            // The last sun shines through the thin top of it.
            float thin=roar*smoothstep(.35,1.35,vPos.y-uSea)*glow; lit+=vec3(1.05,.40,.15)*thin*(.15+1.1*noise4(vec2(q.x*3.,b*2.+uTime*3.)).b); c+=vec3(.30,.13,.045)*thin*.5;
            c=mix(c,lit,white*.92);
          }
          #endif
          c=mix(c,skyOf(normalize(vec3(v.x,.012,v.z)),2.),smoothstep(160.,1500.,far)*.93);
          gl_FragColor=vec4(c,1.);
        } else {
          // From below: a bright round window straight up, a dark mirror around it.
          float up=dot(v,normalize(n+vec3(s.x,0.,s.y)*1.8)); float open=smoothstep(.56,.80,up);
          vec3 light=vec3(.50,.98,.95)*(.62+1.5*texture2D(uCaustic,vPos.xz*.045+s*.35).r)*uDay; vec3 mirror=openWater(vec3(v.x,-.1,v.z),uCam.y)*1.5+vec3(.02,.11,.12)*max(s.x+s.y,0.);
          gl_FragColor=vec4(submerge(mix(mirror,light*.62,open),vPos),1.);
        }
      }`,
  });
  material.userData.real = () => realSea(material);
  material.userData.sort = () => ({});
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  return mesh;
}

const WOOD = "#6b5138";
const PLANK = "#8a6a48";
const DARK = "#2c2621";
const RUST = "#7a3b1f";
const TIN = "#6d7672";

export const ROOMS = 7;

/** Puts up the floating village. Windows go into their own shapes, so they can be lit one after another. */
function village() {
  const s = new Shape();
  const panes = Array.from({ length: ROOMS }, () => new Shape());
  const lights = Array.from({ length: ROOMS }, () => []);
  // After how many corners each raft, bridge and boat is complete: the village grew piece by piece.
  const stages = [0];
  const built = () => stages.push(s.index.length);
  let a = 77;
  const r = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const turned = (x, z, t) => [x * Math.cos(t) + z * Math.sin(t), -x * Math.sin(t) + z * Math.cos(t)];

  // What one sees from below: rows of steel drums that carry the raft, the beams that hold them, weed, and ropes full of mussels.
  let b = 4711;
  const q = () => ((b = (b * 16807) % 2147483647) / 2147483647);
  const floats = (w, d, t, put) => {
    const [n, m] = [Math.round(w / 1.02), Math.max(2, Math.round(d / 1.3))];
    const lie = (at, swing = 0) => ({ ...at, turn: [Math.PI / 2, 0, -t - swing] });
    for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) {
      if (i && i < n - 1 && q() < 0.14) continue;
      const [px, py, pz, swing] = [-w / 2 + 0.52 + (i * (w - 1.04)) / (n - 1), 0.02 + (q() - 0.5) * 0.1, -d / 2 + 0.58 + (k * (d - 1.16)) / (m - 1), (q() - 0.5) * 0.14];
      const paint = [RUST, "#1f4a55", "#8a5a1c", "#3c4a3c", "#6d2a1c"][Math.floor(q() * 5)];
      s.tube(0.38, 0.38, 1.0, paint, lie(put(px, py, pz, { gloss: 0.42, grow: 0.5 }), swing), 11);
      for (const e of [-0.18, 0.18]) s.tube(0.4, 0.4, 0.05, paint, lie(put(px + Math.sin(-swing) * e, py, pz + e, { gloss: 0.42, grow: 0.5 }), swing), 11, true);
    }
    for (const e of [-0.4, 0, 0.4]) s.box(w * 1.01, 0.13, 0.17, "#4a3423", put(0, -0.42, d * e, { gloss: 0.1, grow: 0.5 }));
    // Weed at the edges.
    for (let i = 0; i < 12; i++) {
      const side = i % 2 ? 1 : -1;
      const { at } = i % 3 ? put((q() - 0.5) * w, -0.28, side * (d / 2 - 0.1)) : put(side * (w / 2 - 0.1), -0.28, (q() - 0.5) * d);
      for (let k = 0; k < 4; k++) {
        const [a, long] = [q() * 6.28, 0.35 + q() * 0.9];
        const [dx, dz] = [Math.cos(a), Math.sin(a)];
        s.bent([[0, 0, 0], [dx * 0.1, -long * 0.4, dz * 0.1], [dx * 0.06, -long * 0.75, dz * 0.12], [dx * 0.16, -long, dz * 0.1]].map((p) => p.map((v, j) => v + at[j])), 0.017, k % 2 ? "#4c5320" : "#5d4a1c", { through: 0.8, gloss: 0.2 }, 5, 3);
      }
    }
    // The people up there live on mussels.
    for (let i = 0; i < 5; i++) {
      const { at } = put(-w / 2 + ((i + 0.5 + (q() - 0.5) * 0.5) * w) / 5, -0.3, (i % 2 ? 0.27 : -0.2) * d + (q() - 0.5) * 0.5);
      const [long, id, dx, dz] = [1.5 + q() * 2.4, q() * 90, (q() - 0.5) * 0.3, (q() - 0.5) * 0.3];
      const down = (k) => [at[0] + dx * k * k, at[1] - long * k, at[2] + dz * k * k];
      s.bent([0, 0.25, 0.5, 0.75, 1].map(down), 0.022, "#8d7a55", { gloss: 0.1 }, 10, 5);
      s.add(rings(19, 7, (k, a) => {
        const [px, py, pz] = down(0.2 + 0.8 * k);
        const thick = Math.sin(Math.PI * Math.min(1, k * 1.02 + 0.03)) ** 0.35 * (0.1 + 0.035 * Math.sin(k * 23 + id) + 0.022 * Math.sin(a * 3 + k * 41 + id) + 0.016 * Math.sin(a * 5 - k * 67));
        return [px + Math.cos(a) * thick, py, pz + Math.sin(a) * thick];
      }), "#2b303a", { through: 0.2, gloss: 0.3 });
    }
  };
  const raft = (x, z, t, w, d) => {
    const put = (px, py, pz, more = {}) => {
      const [qx, qz] = turned(px, pz, t);
      return { ...more, at: [x + qx, py, z + qz], turn: [more.turn?.[0] ?? 0, t + (more.turn?.[1] ?? 0), more.turn?.[2] ?? 0] };
    };
    const planks = Math.round(w / 0.46);
    for (let i = 0; i < planks; i++) s.box(0.42, 0.1, d + (r() - 0.5) * 0.35, [0.21 + r() * 0.07, 0.145 + r() * 0.05, 0.09 + r() * 0.03], put(-w / 2 + (i + 0.5) * (w / planks), 0.55 + r() * 0.02, 0, { gloss: 0.12 }));
    for (const e of [-0.42, 0, 0.42]) s.box(w, 0.16, 0.2, DARK, put(0, 0.42, d * e));
    floats(w, d, t, put);
    for (let i = 0; i < 6; i++) s.tube(0.05, 0.06, 1.1, WOOD, put((i % 2 ? 1 : -1) * (w / 2 - 0.1), 1.0, -d / 2 + 0.2 + Math.floor(i / 2) * (d / 2 - 0.2)), 6);
    return put;
  };
  const glass = (room, put, x, y, z, w, h, turn = 0) => {
    const at = put(x, y, z, { turn: [0, turn, 0] });
    panes[room].box(w, h, 0.05, [1, 0.6, 0.25], { ...at, glow: 1, gloss: 0.9 });
    s.box(w + 0.14, h + 0.14, 0.035, "#d6c9a6", { ...at, gloss: 0.2 });
    s.box(0.045, h, 0.075, "#d6c9a6", at).box(w, 0.045, 0.075, "#d6c9a6", at);
    lights[room].push(at.at);
  };
  const house = (x, z, t, w, d, h, color, room, roof = "gable", tall = false) => {
    const put = raft(x, z, t, w + 2.6, d + 2.4);
    s.box(w, h, d, color, put(0, 0.6 + h / 2, 0, { gloss: 0.08 }));
    for (let i = 0; i < Math.round(w / 0.5); i++) for (const e of [1, -1]) s.box(0.05, h, 0.03, DARK, put(-w / 2 + (i + 0.5) * 0.5, 0.6 + h / 2, e * (d / 2 + 0.012)));
    for (const [cx, cz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) s.box(0.14, h + 0.06, 0.14, "#d6c9a6", put((cx * w) / 2, 0.6 + h / 2, (cz * d) / 2));
    if (roof === "gable") {
      const up = w * 0.34;
      const long = Math.hypot(w / 2 + 0.3, up);
      const lean = Math.atan2(up, w / 2 + 0.3);
      for (const e of [1, -1]) for (let k = 0; k < Math.round((d + 0.7) / 0.28); k++) s.box(long, 0.07, 0.24, k % 2 ? TIN : "#59615e", put((e * (w / 2 + 0.3)) / 2, 0.6 + h + up / 2, -(d + 0.7) / 2 + 0.14 + k * 0.28, { gloss: 0.5, grow: 0.55, turn: [0, 0, -e * lean] }));
      const g = new THREE.BufferGeometry();
      const p = [];
      for (const e of [1, -1]) p.push(-w / 2, 0, (e * d) / 2, w / 2, 0, (e * d) / 2, 0, up * 0.94, (e * d) / 2);
      g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
      g.setAttribute("normal", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, -1, 0, 0, -1], 3));
      g.setIndex([0, 1, 2, 4, 3, 5]);
      s.add(g, color, put(0, 0.6 + h, 0));
    } else if (roof === "round") {
      const g = new THREE.CylinderGeometry(w / 2 + 0.15, w / 2 + 0.15, d + 0.5, 18, 1, false, 0, Math.PI);
      g.rotateX(-Math.PI / 2);
      g.rotateZ(Math.PI / 2);
      s.add(g, "#7c4a2c", { ...put(0, 0.55 + h, 0), gloss: 0.45, grow: 0.5, size: [1, 0.72, 1] });
    } else s.box(w + 0.5, 0.14, d + 0.5, TIN, put(0, 0.66 + h, 0, { gloss: 0.4, grow: 0.7, turn: [0.06, 0, 0] }));
    s.box(0.86, 1.75, 0.07, "#27343a", put(w * 0.24, 1.48, d / 2 + 0.03, { gloss: 0.3 }));
    s.box(1.02, 1.9, 0.04, "#d6c9a6", put(w * 0.24, 1.52, d / 2 + 0.01));
    glass(room, put, -w * 0.22, 0.6 + h * (tall ? 0.3 : 0.56), d / 2 + 0.03, 0.95, 0.95);
    glass(room, put, w / 2 + 0.03, 0.6 + h * (tall ? 0.3 : 0.56), 0, 1.0, 0.9, Math.PI / 2);
    if (tall) {
      glass(room, put, -w * 0.18, 0.6 + h * 0.76, d / 2 + 0.03, 0.9, 0.85);
      glass(room, put, w * 0.22, 0.6 + h * 0.76, d / 2 + 0.03, 0.9, 0.85);
      glass(room, put, w / 2 + 0.03, 0.6 + h * 0.76, 0, 0.9, 0.85, Math.PI / 2);
    }
    const [cx, cz] = turned(-w * 0.28, -d * 0.18, t);
    s.tube(0.13, 0.13, 1.5, DARK, { at: [x + cx, 0.6 + h + w * 0.34 + 0.2, z + cz], gloss: 0.3 }, 8).tube(0.21, 0.03, 0.2, DARK, { at: [x + cx, 0.6 + h + w * 0.34 + 1.02, z + cz] }, 8);
    built();
    return put;
  };

  house(-3, 1, 0.24, 4.6, 3.8, 2.7, "#7d2f22", 0);
  house(-11.4, -2.2, 0.5, 5, 4.2, 4.9, "#1f4c55", 1, "gable", true);
  const yellow = house(6.2, -3.8, -0.22, 5.4, 4.0, 2.9, "#a8792d", 2, "round");
  // Between its window and its door hangs a board with nothing on it yet, and a lamp above it.
  s.box(1.3, 0.96, 0.05, WOOD, yellow(0.07, 1.95, 2.05, { gloss: 0.1 }));
  s.box(0.05, 0.05, 0.34, DARK, yellow(0.07, 2.62, 2.17)).tube(0.05, 0.17, 0.16, "#1f4c55", yellow(0.07, 2.56, 2.32, { gloss: 0.6 }), 12);
  house(-4.6, -9.8, 0.12, 5.2, 4.4, 5.2, "#c4b48e", 3, "gable", true);
  house(3.6, -12.6, -0.4, 4.2, 3.6, 2.8, "#3f5a3a", 4);
  house(-18.6, -9.4, 0.7, 4.6, 3.8, 3, "#8a4a30", 5, "flat");
  house(13.4, -10.4, -0.5, 4.8, 4, 3, "#33435e", 6, "gable");

  // A lookout with a bell frame, made from a mast.
  const put = raft(-9.6, 6.6, 0.3, 4, 4);
  s.tube(0.13, 0.2, 9.4, WOOD, put(0, 5.2, 0), 10);
  for (const [y, k] of [[3.4, 1], [6.2, 0.8]]) s.box(2.6 * k, 0.09, 0.1, WOOD, put(0, y, 0)).box(0.1, 0.09, 2.6 * k, WOOD, put(0, y + 0.1, 0));
  s.tube(0.9, 0.9, 0.12, PLANK, put(0, 8.2, 0), 14);
  s.ring(0.92, 0.035, WOOD, put(0, 8.95, 0, { turn: [Math.PI / 2, 0, 0] }), 6, 20);
  for (let i = 0; i < 6; i++) s.tube(0.025, 0.025, 0.8, WOOD, put(Math.cos(i * 1.047) * 0.9, 8.6, Math.sin(i * 1.047) * 0.9), 5);
  built();
  // A greenhouse for the seeds, a windmill for the pumps.
  const green = raft(12.6, 3.4, -0.5, 6, 4.6);
  for (let i = 0; i <= 5; i++) s.add(new THREE.TorusGeometry(1.7, 0.045, 5, 18, Math.PI), "#cfc6aa", { ...green(0, 0.62, -1.9 + i * 0.76), gloss: 0.4 });
  {
    // Old foil over the bows. In front it is open.
    const g = new THREE.CylinderGeometry(1.67, 1.67, 2.6, 20, 1, true, -Math.PI / 2, Math.PI);
    g.rotateX(-Math.PI / 2);
    s.add(g, "#a9b5a2", { ...green(0, 0.62, -0.6), gloss: 0.3, glow: 0.02 });
  }
  for (let i = 0; i < 9; i++) s.ball(0.3 + r() * 0.2, "#4f6b2c", green(-1 + (i % 3), 0.86, -1.4 + Math.floor(i / 3) * 1.3), 8, 6);
  built();
  // Bridges of rope and board between the rafts.
  const bridge = (ax, az, bx, bz) => {
    const long = Math.hypot(bx - ax, bz - az);
    const turn = Math.atan2(bx - ax, bz - az);
    const n = Math.round(long / 0.42);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      s.box(1.0, 0.06, 0.32, [0.27 + r() * 0.06, 0.18 + r() * 0.04, 0.11], { at: [ax + (bx - ax) * t, 0.62 - Math.sin(t * Math.PI) * 0.22, az + (bz - az) * t], turn: [0, turn, 0] });
    }
    for (const e of [-0.52, 0.52]) s.bent(Array.from({ length: 5 }, (_, i) => [ax + ((bx - ax) * i) / 4 + Math.cos(turn) * e, 1.45 - Math.sin((i / 4) * Math.PI) * 0.4, az + ((bz - az) * i) / 4 - Math.sin(turn) * e]), 0.022, "#a89468", {}, 14, 5);
    built();
  };
  bridge(-6.2, 0.2, -8.2, -1);
  bridge(0.4, 0, 2.6, -2.4);
  bridge(-3.4, -2, -4.2, -6.6);
  bridge(-0.8, -10.2, 1, -11.4);
  bridge(-14.6, -4.6, -16.2, -7);
  bridge(8.4, -6.8, 10.8, -8.6);
  bridge(9.4, -2.2, 10.6, 0.8);
  bridge(-6.4, 2.8, -8.2, 4.8);
  // Washing on the line, barrels, a rowing boat.
  const line = (from, to, sag, cloth) => {
    const at = (t) => from.map((v, i) => v + (to[i] - v) * t - (i === 1 ? Math.sin(t * Math.PI) * sag : 0));
    s.bent([0, 0.25, 0.5, 0.75, 1].map(at), 0.012, DARK, {}, 18, 4);
    if (cloth) for (let i = 0; i < cloth; i++) {
      const [x, y, z] = at((i + 1) / (cloth + 1));
      s.box(0.5 + r() * 0.3, 0.7 + r() * 0.4, 0.02, [["#d9cfb6", "#9c3b2a", "#2d5b78", "#c7932f"][i % 4]][0], { at: [x, y - 0.45, z], turn: [0.12, Math.atan2(to[0] - from[0], to[2] - from[2]) + Math.PI / 2, 0], through: 0.5 });
    }
    return at;
  };
  line([-5, 3.2, 2.2], [-9.4, 3.9, 6.4], 0.5, 6);
  // Strings of bulbs from the mast to the roofs: they wait for the last find.
  const strings = new Shape();
  const bulbs = [];
  for (const [to, sag, n] of [[[-3, 5.2, 1], 1.1, 10], [[-11.4, 7.6, -2.2], 0.9, 9], [[-4.6, 8, -9.8], 1.9, 16], [[6.2, 5.2, -3.8], 2.4, 18]]) {
    const at = line([-9.6, 9.1, 6.6], to, sag, 0);
    for (let i = 1; i < n; i++) {
      const [x, y, z] = at(i / n);
      strings.ball(0.085, [1, 0.62, 0.25], { at: [x, y - 0.12, z], glow: 1 }, 8, 6);
      bulbs.push([x, y, z]);
    }
  }
  s.turned([[0.001, -0.1], [0.5, -0.02], [0.72, 0.2], [0.78, 0.42], [0.72, 0.42], [0.62, 0.2], [0.001, 0.06]], "#7a5a34", { at: [2.4, 0.12, 5.4], size: [1, 1, 2.3], turn: [0, 0.8, 0], gloss: 0.2 }, 18);
  for (let i = 0; i < 9; i++) s.tube(0.3, 0.3, 0.8, [RUST, "#1f4a55", "#8a5a1c"][i % 3], { at: [-14 + r() * 28, 0.1, 6 + r() * 4], turn: [Math.PI / 2, r() * 3, 0], gloss: 0.4, grow: 0.5 }, 12);
  built();
  return { s, panes, lights, strings, bulbs, stages, wall: yellow(0.07, 1.95, 2.083) };
}

function buoyShape() {
  const s = new Shape();
  s.turned([[0.001, -1.5], [0.24, -1.4], [0.5, -0.6], [1.15, -0.16], [1.3, 0.02], [1.3, 0.3], [1.12, 0.5], [0.5, 0.62], [0.42, 0.7]], "#b8391f", { gloss: 0.7, grow: 0.35 }, 32);
  s.ring(1.31, 0.07, "#e9dcc0", { gloss: 0.6, grow: 0.3, at: [0, 0.16, 0], turn: [Math.PI / 2, 0, 0] }, 8, 40);
  for (const x of [-1.1, 1.1]) s.tube(0.055, 0.07, 3.1, "#e9dcc0", { gloss: 0.6, at: [x * 0.62, 2.05, 0], turn: [0, 0, -x * 0.13] }, 10);
  for (const y of [1.3, 2.0]) s.box(1.25 + (y - 1.3) * 0.25, 0.06, 0.06, "#e9dcc0", { gloss: 0.5, at: [0, y, 0] });
  // A small lamp leans over the sign.
  s.bent([[0, 3.5, -0.05], [0, 4.45, -0.1], [0, 4.62, 0.35], [0, 4.4, 0.72]], 0.035, "#1c2b2a", { gloss: 0.6 }, 14, 8);
  s.turned([[0.03, 0.2], [0.09, 0.16], [0.26, 0.0], [0.28, -0.03]], "#12382f", { gloss: 0.8, at: [0, 4.26, 0.76], turn: [0.5, 0, 0] }, 20);
  s.ball(0.085, [1, 0.8, 0.5], { glow: 5, at: [0, 4.2, 0.74] }, 10, 8);
  return s;
}

export class Surface {
  constructor() {
    this.group = new THREE.Group();
    this.ocean = makeOcean();
    this.above = new THREE.Group();
    const make = (shape, glow = 1) => {
      const { picture, shadow } = solidMaterial({ side: THREE.DoubleSide });
      picture.uniforms.uGlow.value = glow;
      const mesh = new THREE.Mesh(shape.geometry(), picture);
      mesh.userData.shadow = shadow;
      return mesh;
    };
    const { s, panes, lights, strings, stages, wall } = village();
    this.stages = stages;
    this.village = new THREE.Group();
    this.village.position.set(-13.4, 0, -14.2);
    this.village.rotation.y = 0.18;
    this.rafts = make(s);
    // Old boards, whatever colour they are painted.
    this.rafts.material.uniforms.uTimber.value = 1;
    this.village.add(this.rafts);
    this.panes = panes.map((one) => make(one, 0.012));
    this.strings = make(strings, 0.02);
    this.village.add(...this.panes, this.strings);
    // Room for one sheet of paper.
    const paper = new THREE.PlaneGeometry(1.2, 0.85);
    const at = paper.attributes.position;
    paper.setAttribute("aBox", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, (_, i) => [at.getX(i) + 0.6, at.getY(i) + 0.425, 1.2, 0.85]).flat(), 4));
    paper.setAttribute("aKind", new THREE.Float32BufferAttribute(Array.from({ length: at.count }, () => [0.417, 0]).flat(), 2));
    this.sheet = new THREE.Mesh(paper, boardMaterial(null, { uWear: { value: 0 }, uBulb: { value: 0.6 } }).picture);
    this.sheet.position.set(...wall.at);
    this.sheet.rotation.set(wall.turn[0], wall.turn[1], 0.015);
    this.sheet.visible = false;
    this.village.add(this.sheet);
    this.roomLights = lights;
    // One for every room, and the last one for the strings of bulbs.
    this.lit = new Array(ROOMS + 1).fill(0);
    this.want = new Array(ROOMS + 1).fill(0);
    this.lift = 0;

    this.buoy = new THREE.Group();
    this.buoyBody = make(buoyShape());
    this.buoy.add(this.buoyBody);
    this.canvas = document.createElement("canvas");
    this.canvas.width = 1024;
    this.canvas.height = 288;
    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    const { picture } = boardMaterial(this.texture, { uWear: { value: 0.93 } });
    const wide = 3.55;
    const high = 1.0;
    const g = new THREE.BoxGeometry(wide, high, 0.07);
    const p = g.attributes.position;
    const n = g.attributes.normal;
    const box = [];
    const kind = [];
    for (let i = 0; i < p.count; i++) {
      box.push(p.getX(i) + wide / 2, p.getY(i) + high / 2, wide, high);
      kind.push(0.417, Math.abs(n.getZ(i)) > 0.5 ? 0 : -1);
    }
    g.setAttribute("aBox", new THREE.Float32BufferAttribute(box, 4));
    g.setAttribute("aKind", new THREE.Float32BufferAttribute(kind, 2));
    this.sign = new THREE.Mesh(g, picture);
    this.sign.position.set(0, 3.0, 0.09);
    this.buoy.add(this.sign);
    this.above.add(this.village, this.buoy);
    this.above.position.y = SEA;
    this.group.add(this.ocean, this.above);
    this.name = "";
  }

  /** Writes a name on the enamel sign of the buoy. */
  write(name) {
    if (name === this.name) return;
    this.name = name;
    const pen = this.canvas.getContext("2d");
    const { width: w, height: h } = this.canvas;
    pen.fillStyle = "#eef0ea";
    pen.fillRect(0, 0, w, h);
    pen.fillStyle = "#123a9a";
    pen.beginPath();
    pen.roundRect(15, 15, w - 30, h - 30, 30);
    pen.fill();
    pen.fillStyle = "#f7f6ef";
    let size = 212;
    const font = () => `700 ${size}px 'Alumni Sans','Segoe UI','Hiragino Sans','Noto Sans',sans-serif`;
    pen.font = font();
    const wide = pen.measureText(name).width;
    if (wide > w - 110) size *= (w - 110) / wide;
    pen.font = font();
    pen.textAlign = "center";
    pen.textBaseline = "alphabetic";
    pen.fillText(name, w / 2, h / 2 + size * 0.335);
    this.texture.needsUpdate = true;
  }

  /** Puts a drawing on the wall of the yellow hut, or takes it down. */
  hang(drawing) {
    const { uAtlas } = this.sheet.material.uniforms;
    if (!drawing || this.drawing !== drawing) uAtlas.value?.dispose();
    if (drawing && this.drawing !== drawing) {
      const small = document.createElement("canvas");
      small.width = 724;
      small.height = 512;
      small.getContext("2d").drawImage(drawing, 0, 0, small.width, small.height);
      uAtlas.value = new THREE.CanvasTexture(small);
      uAtlas.value.colorSpace = THREE.SRGBColorSpace;
      uAtlas.value.anisotropy = 8;
    }
    if (!drawing) uAtlas.value = null;
    this.drawing = drawing ?? null;
    this.sheet.visible = !!drawing;
  }

  /** Lights a room, or the strings of bulbs with the number after the last room. */
  light(room, on = true) {
    this.want[room] = on ? 1 : 0;
  }

  /** Swaps the open sea for the sea on its way in. */
  come(on) {
    this.ready();
    this.tide.visible = on;
    this.coming = on;
  }
  /** Builds the sea on its way in. */
  ready() {
    if (this.tide) return;
    this.tide = makeOcean(true);
    this.tide.visible = false;
    this.group.add(this.tide);
  }

  /** How much of the village stands, from 0 to 1. */
  grow(k) {
    const { stages } = this;
    const at = Math.round(k * (stages.length - 1));
    this.rafts.geometry.setDrawRange(0, stages[at]);
    this.rafts.visible = at > 0;
    this.panes.forEach((pane, i) => (pane.visible = at > i));
    this.strings.visible = at === stages.length - 1;
  }

  update(dt, time, under, camera, calm) {
    this.above.visible = !under || camera.position.y > SEA - 42;
    this.ocean.visible = !this.coming && (!under || camera.position.y > SEA - 60);
    if (!this.above.visible) return;
    const still = calm ? 0.35 : 1;
    const sway = (thing, x, z, hard) => {
      const y = waveAt(x, z, time);
      thing.position.y = y * 0.85 * still;
      thing.rotation.z = (waveAt(x + 1.5, z, time) - waveAt(x - 1.5, z, time)) * hard * still;
      thing.rotation.x = -(waveAt(x, z + 1.5, time) - waveAt(x, z - 1.5, time)) * hard * still;
    };
    const at = this.above.position;
    sway(this.buoy, at.x, at.z, 0.3);
    this.buoy.position.y += this.lift;
    this.village.position.y = waveAt(at.x - 13, at.z - 14, time) * 0.3 * still;
    this.village.rotation.z = Math.sin(time * 0.5) * 0.006 * still;
    this.lit.forEach((value, i) => {
      this.lit[i] += (this.want[i] - value) * (1 - Math.exp(-dt * 2.2));
      const flicker = this.lit[i] > 0.02 && this.lit[i] < 0.94 ? 0.55 + 0.45 * Math.sin(time * 41 + i) : 0.96 + 0.04 * Math.sin(time * 7.3 + i * 2);
      if (i < ROOMS) this.panes[i].material.uniforms.uGlow.value = 0.012 + this.lit[i] * 2.6 * flicker;
    });
    this.strings.material.uniforms.uGlow.value = 0.02 + this.lit[ROOMS] * 5.5;
  }

  /** Where the light of a room comes from, in the world. */
  roomAt(room, out = new THREE.Vector3()) {
    const [x, y, z] = this.roomLights[room][0];
    return this.village.localToWorld(out.set(x, y, z));
  }
}
