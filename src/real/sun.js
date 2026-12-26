// Shadows of the low evening sun: the scene as the sun sees it, once per picture.
import * as THREE from "../../vendor/three.module.min.js";
import { SEA, shared } from "../render/water.js";

/** Everything the sun can see is on this layer. */
export const SUNNY = 2;
/** So many metres of the view lie before the place one looks at, and so many behind it. */
const [FRONT, BACK] = [330, 170];

export const nothing = new THREE.MeshBasicMaterial();

export class Sunlight {
  constructor(renderer, wide = 2048) {
    this.renderer = renderer;
    const depth = new THREE.DepthTexture(wide, wide);
    depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.target = new THREE.WebGLRenderTarget(wide, wide, { depthTexture: depth, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, FRONT + BACK);
    this.eye.layers.set(SUNNY);
    shared.uSunMap.value = depth;
  }
  /** Without a view there are no shadows. */
  off() {
    shared.uSunBox.value.w = 0;
    this.town = null;
  }
  /** `town` is for the evening the sea came, otherwise it is about the rafts. */
  cast(scene, camera, town) {
    const { eye, renderer } = this;
    const { x, y, z } = camera.position;
    // Houses stand still, so their shadows can stay for a while. What floats throws a new one every time.
    if (town && this.town && this.town.distanceTo(camera.position) < 1.5 && ++this.age < 30) return;
    this.town = town ? camera.position.clone() : null;
    this.age = 0;
    const ground = town ? 0 : SEA;
    // From higher up one sees more of the town.
    const wide = town ? 55 + 4.5 * Math.max(0, y - ground - 4) : 46;
    const high = town ? 25 + 0.11 * wide : 13;
    // The same sums stand in light.js. At night it is the moon.
    const way = shared.uSun.value.clone();
    const [sx, sz] = [way.x, way.z].map((v) => v / Math.hypot(way.x, way.z));
    way.y += 0.035;
    way.normalize();
    const dark = Math.max(0, Math.min(1, (0.96 - shared.uDay.value) / 0.6));
    if (dark > 0) way.lerp(new THREE.Vector3(sx * 0.965 - sz * 0.262, 0.335, sz * 0.965 + sx * 0.262).normalize(), dark * dark * (3 - 2 * dark)).normalize();
    // The ground towards the sun lies low in this view, so its middle is a little higher than the place one stands on.
    const middle = new THREE.Vector3(Math.round(x * 2) / 2, ground + (town ? 5 : 4), Math.round(z * 2) / 2);
    eye.position.copy(middle).addScaledVector(way, FRONT);
    eye.lookAt(middle);
    Object.assign(eye, { left: -wide, right: wide, top: high, bottom: -high });
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld();
    shared.uSunMat.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse);
    shared.uSunBox.value.set(0.5 / wide, 0.5 / high, 1, FRONT + BACK);
    const changed = [];
    // What the sun sees is drawn without colours.
    scene.traverseVisible((mesh) => {
      if (!mesh.isMesh || !mesh.layers.isEnabled(SUNNY)) return;
      changed.push([mesh, mesh.material]);
      mesh.material = mesh.userData.sunShadow ?? mesh.userData.shadow ?? nothing;
    });
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, eye);
    renderer.setRenderTarget(null);
    for (const [mesh, material] of changed) mesh.material = material;
  }
}
