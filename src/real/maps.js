// Three small maps of the town, seen from straight above: how open the water is over a place, where the streets are, and how high the sand lies.
import * as THREE from "../../vendor/three.module.min.js";
import { REACH } from "../map/town.js";
import { CHUNK } from "../world/build.js";
import { lights } from "./light.js";

const HALF = REACH + 40;
const half4 = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
const place = `vec4 onMap(vec3 p){ return vec4((p.xz-vec2(-${HALF}.))/${HALF}.-1.,1.-p.y/150.,1.); }`;

function drawn(renderer, target, meshes, clear) {
  const scene = new THREE.Scene().add(...meshes);
  const before = [renderer.getClearColor(new THREE.Color()), renderer.getClearAlpha()];
  renderer.setClearColor(new THREE.Color(...clear.slice(0, 3)), clear[3]);
  renderer.setRenderTarget(target);
  renderer.clear();
  renderer.render(scene, new THREE.Camera());
  renderer.setRenderTarget(null);
  renderer.setClearColor(...before);
  for (const mesh of meshes) mesh.material.dispose();
}
const still = (geometry, material) => Object.assign(new THREE.Mesh(geometry, material), { frustumCulled: false });

/** How much of the light from above reaches the ground between the houses, and the walls at three heights. */
function openWaters(renderer, houses) {
  const tops = new THREE.WebGLRenderTarget(1024, 1024, half4);
  const look = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: `varying float vHigh; ${place} void main(){ vHigh=position.y; gl_Position=onMap(position); }`, fragmentShader: "varying float vHigh; void main(){ gl_FragColor=vec4(vHigh); }" });
  drawn(renderer, tops, houses.map((g) => still(g, look)), [0, 0, 0, 0]);
  const open = new THREE.WebGLRenderTarget(512, 512, { ...half4, depthBuffer: false });
  const quad = new THREE.BufferGeometry().setAttribute("position", new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const sky = new THREE.ShaderMaterial({
    depthTest: false,
    uniforms: { uTops: { value: tops.texture } },
    vertexShader: "varying vec2 vUv; void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }",
    fragmentShader: /* glsl */ `varying vec2 vUv; uniform sampler2D uTops;
      void main(){
        const vec4 at=vec4(.6,5.,12.,25.); vec4 sum=vec4(0.);
        for(int i=0;i<16;i++){
          float a=(float(i)+.5)*.392699; vec2 way=vec2(cos(a),sin(a)); vec4 most=vec4(0.); float far=1.9;
          for(int k=0;k<9;k++){ float top=textureLod(uTops,vUv+way*far/${2 * HALF}.,0.).r; most=max(most,(top-at)/far); far*=1.5; }
          // Light under water comes from straight above more than from the sides.
          vec4 rise=most/sqrt(1.+most*most); sum+=1.-pow(rise,vec4(1.35));
        }
        gl_FragColor=sum/16.;
      }`,
  });
  drawn(renderer, open, [still(quad, sky)], [1, 1, 1, 1]);
  tops.dispose();
  quad.dispose();
  return open;
}

/** The streets as distances to their edges, so curbs and gutters follow every bend and crossing. */
function streetEdges(renderer, { position, uv, info, index }) {
  const [p, s] = [[], []];
  const WIDER = 6;
  for (let k = 0; k < index.length; k += 6) {
    const corners = [];
    for (const l of [index[k], index[k + 1]]) {
      const [lx, lz, rx, rz] = [position[l * 3], position[l * 3 + 2], position[l * 3 + 3], position[l * 3 + 5]];
      const long = Math.hypot(lx - rx, lz - rz) || 1;
      const half = uv[l * 2 + 1];
      const more = (WIDER * long) / 2 / half / long;
      for (const e of [1, -1]) corners.push([(lx + rx) / 2 + (lx - rx) * e * (0.5 + more), (lz + rz) / 2 + (lz - rz) * e * (0.5 + more), e * (half + WIDER)]);
    }
    const [half, kind, main] = [uv[index[k] * 2 + 1], info[index[k] * 4 + 1], info[index[k] * 4 + 3]];
    if (kind > 1.5) continue;
    for (const c of [0, 1, 2, 2, 1, 3]) {
      p.push(corners[c][0], 0, corners[c][1]);
      s.push(corners[c][2], half, kind < 0.5 ? 0 : main > 0.5 ? 1 : 2);
    }
  }
  const g = new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(p, 3)).setAttribute("aSide", new THREE.Float32BufferAttribute(s, 3));
  const target = new THREE.WebGLRenderTarget(2048, 2048, { ...half4, depthBuffer: false });
  const ribbon = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    depthTest: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.MinEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    vertexShader: `attribute vec3 aSide; varying vec3 vSide; ${place} void main(){ vSide=aSide; gl_Position=onMap(position); }`,
    fragmentShader: "varying vec3 vSide; void main(){ float d=abs(vSide.x)-vSide.y; gl_FragColor=vec4(vSide.z<.5?d:9.,abs(vSide.z-1.)<.5?d:9.,vSide.z>1.5?d:9.,9.); }",
  });
  drawn(renderer, target, [still(g, ribbon)], [9, 9, 9, 9]);
  g.dispose();
  return target;
}

/** The sand of the whole town in one picture. */
function sandMap({ grounds, cells, step }) {
  const reach = 1 + Math.max(...grounds.map((one) => Math.max(one.i, one.j, -1 - one.i, -1 - one.j)));
  const wide = reach * 2 * cells + 1;
  const data = new Uint16Array(wide * wide).fill(THREE.DataUtils.toHalfFloat(-0.4));
  for (const { i, j, heights } of grounds)
    for (let b = 0; b <= cells; b++) for (let a = 0; a <= cells; a++) data[((j + reach) * cells + b) * wide + (i + reach) * cells + a] = THREE.DataUtils.toHalfFloat(heights[b * (cells + 1) + a]);
  const map = new THREE.DataTexture(data, wide, wide, THREE.RedFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  lights.uGroundBox.value.set(-reach * CHUNK - step / 2, -reach * CHUNK - step / 2, 1 / (wide * step), 1 / (wide * step));
  return map;
}

export function drawMaps(renderer, view, world) {
  const open = openWaters(renderer, view.chunks.map((mesh) => mesh.geometry));
  const streets = streetEdges(renderer, world.streets);
  const ground = sandMap(world);
  lights.uOpen.value = open.texture;
  lights.uStreets.value = streets.texture;
  lights.uGround.value = ground;
  lights.uTownBox.value.set(-HALF, -HALF, 1 / (2 * HALF), 1);
  return { dispose: () => [open, streets, ground].forEach((one) => one.dispose()) };
}
