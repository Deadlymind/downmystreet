// The names of the town: street signs, shop signs and house numbers, all in one picture.
import * as THREE from "../../vendor/three.module.min.js";
import { hash } from "../map/shape.js";
import { shared, uniformsWith, waterGlsl } from "../render/water.js";
import { solidMaterial } from "./materials.js";
import { Scatter } from "./props.js";
import { Shape } from "./shapes.js";

const FACE = "'Alumni Sans','Segoe UI','Hiragino Sans','Noto Sans',sans-serif";
const BOARDS = [
  ["#12382f", "#f0e4c4"],
  ["#5a1712", "#f3e3c0"],
  ["#14213f", "#e2b85a"],
  ["#e8dcbd", "#1c1a17"],
  ["#b9791d", "#1f140a"],
  ["#1f5a63", "#f2ead2"],
  ["#1a1a1a", "#dfb155"],
  ["#d8d2c0", "#8c1d17"],
  ["#33262f", "#e9c9b0"],
];

export class Atlas {
  constructor(width, height) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = width;
    this.canvas.height = height;
    this.pen = this.canvas.getContext("2d");
    this.x = this.y = 2;
    this.row = 0;
  }
  room(w, h) {
    if (this.x + w + 2 > this.canvas.width) {
      this.x = 2;
      this.y += this.row + 4;
      this.row = 0;
    }
    if (this.y + h + 2 > this.canvas.height) return null;
    const at = { x: this.x, y: this.y, w, h };
    this.x += w + 4;
    this.row = Math.max(this.row, h);
    return at;
  }
  uv({ x, y, w, h }) {
    const { width, height } = this.canvas;
    return [(x + 0.5) / width, 1 - (y + h - 0.5) / height, (x + w - 0.5) / width, 1 - (y + 0.5) / height];
  }
}

/** Fits a name on one line, or on two when it is long. */
function lines(pen, text, font, size, width) {
  const measure = (one, s) => {
    pen.font = font(s);
    return pen.measureText(one).width;
  };
  if (measure(text, size) <= width) return { list: [text], size, wide: measure(text, size) };
  const words = text.split(/\s+/);
  let best = null;
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const s = Math.min(size * 0.56, (size * 0.56 * width) / Math.max(...pair.map((one) => measure(one, size * 0.56))));
    if (!best || s > best.size) best = { list: pair, size: s, wide: width };
  }
  const single = (size * width) / measure(text, size);
  if (!best || single > best.size * 1.15) return { list: [text], size: single, wide: width };
  return best;
}

export const enamel = (pen, { x, y, w, h }, text, size, blue = "#123a9a") => {
  pen.fillStyle = "#eef0ea";
  pen.fillRect(x, y, w, h);
  const b = Math.max(2, h * 0.055);
  pen.fillStyle = blue;
  pen.beginPath();
  pen.roundRect(x + b, y + b, w - b * 2, h - b * 2, h * 0.1);
  pen.fill();
  pen.fillStyle = "#f7f6ef";
  pen.textAlign = "center";
  pen.textBaseline = "alphabetic";
  const step = size * 0.94;
  text.forEach((line, i) => pen.fillText(line, x + w / 2, y + h / 2 + size * 0.335 + (i - (text.length - 1) / 2) * step));
};

/** Flat boards with a name on them, as one mesh. */
export class Boards {
  constructor() {
    this.position = [];
    this.normal = [];
    this.uv = [];
    this.box = [];
    this.kind = [];
    this.index = [];
  }
  /** (x, y, z) is the middle of the front; the board looks towards (nx, nz). */
  add(x, y, z, nx, nz, w, h, deep, uv, seed, kind, both = false) {
    const rx = nz;
    const rz = -nx;
    const quad = (corners, n, uvs, side) => {
      const first = this.position.length / 3;
      corners.forEach(([a, b, c], i) => {
        this.position.push(x + rx * a + nx * c, y + b, z + rz * a + nz * c);
        this.normal.push(...n);
        this.uv.push(...uvs[i]);
        this.box.push(a + w / 2, b + h / 2, w, h);
        this.kind.push(seed, side ? -1 : kind);
      });
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    const a = w / 2;
    const b = h / 2;
    const [u0, v0, u1, v1] = uv;
    const face = [[u0, v0], [u1, v0], [u1, v1], [u0, v1]];
    quad([[-a, -b, 0], [a, -b, 0], [a, b, 0], [-a, b, 0]], [nx, 0, nz], face, false);
    if (both) quad([[a, -b, -deep], [-a, -b, -deep], [-a, b, -deep], [a, b, -deep]], [-nx, 0, -nz], face, false);
    const none = [[u0, v0], [u0, v0], [u0, v0], [u0, v0]];
    quad([[-a, b, 0], [a, b, 0], [a, b, -deep], [-a, b, -deep]], [0, 1, 0], none, true);
    quad([[-a, -b, -deep], [a, -b, -deep], [a, -b, 0], [-a, -b, 0]], [0, -1, 0], none, true);
    quad([[-a, -b, -deep], [-a, -b, 0], [-a, b, 0], [-a, b, -deep]], [-rx, 0, -rz], none, true);
    quad([[a, -b, 0], [a, -b, -deep], [a, b, -deep], [a, b, 0]], [rx, 0, rz], none, true);
  }
  geometry() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute("aBox", new THREE.Float32BufferAttribute(this.box, 4));
    g.setAttribute("aKind", new THREE.Float32BufferAttribute(this.kind, 2));
    g.setIndex(this.index);
    return g;
  }
}

export function boardMaterial(texture, own = {}) {
  const uniforms = uniformsWith({ uAtlas: { value: texture }, uWear: { value: 1 }, uBulb: { value: 0 }, ...own });
  const vertexShader = /* glsl */ `
    attribute vec4 aBox; attribute vec2 aKind; varying vec3 vPos, vNor; varying vec2 vUv, vKind; varying vec4 vBox;
    void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=normalize(mat3(modelMatrix)*normal); vUv=uv; vBox=aBox; vKind=aKind; gl_Position=projectionMatrix*viewMatrix*w; }`;
  const picture = new THREE.ShaderMaterial({
    uniforms,
    vertexShader,
    fragmentShader: /* glsl */ `
      ${waterGlsl}
      uniform sampler2D uAtlas; uniform float uWear, uBulb; varying vec3 vPos, vNor; varying vec2 vUv, vKind; varying vec4 vBox;
      void main(){
        // No sign between the player and the submarine.
        if(clearOf(vPos,.9+uPeek*2.,2.4+uPeek*3.)<hash2(floor(gl_FragCoord.xy))) discard;
        vec3 n=normalize(vNor); vec4 g=noise4(vBox.xy*9.+vKind.x*173.), w=noise4(vBox.xy*2.1+vKind.x*71.); float gloss=.72; vec3 c; float bright=0.;
        if(vKind.y<-.5){ c=vec3(.12,.10,.09); gloss=.2; }
        else {
          c=texture2D(uAtlas,vUv).rgb; bright=dot(c,vec3(.3,.6,.1));
          // Chips first at the rim, where the iron has rusted through.
          vec2 e=min(vBox.xy,vBox.zw-vBox.xy); float edge=min(e.x,e.y);
          float chip=g.r*.55+g.g*.25+w.r*.42+smoothstep(.16,.0,edge)*.17; float worn=uWear*smoothstep(.05,.9,uAge); float gone=smoothstep(.835,.86,chip)*worn, ring=smoothstep(.79,.835,chip)*worn;
          vec3 rust=mix(vec3(.17,.06,.02),vec3(.42,.17,.05),g.b); c=mix(c,vec3(.03,.03,.035),ring*.8); c=mix(c,rust,gone); gloss*=1.-gone; bright*=1.-gone;
          float run=smoothstep(.55,.8,noise4(vec2(vBox.x*7.+vKind.x*31.,vBox.y*.5)).g)*worn; c=mix(c,c*vec3(.62,.46,.32),run*.55);
          float weed=smoothstep(.64,.84,w.g*.8+(1.-vBox.y/vBox.w)*.15)*worn; c=mix(c,vec3(.10,.14,.05)*(.6+.8*g.r),weed*.58); bright*=1.-weed*.5; gloss*=1.-weed;
        }
        float silt=smoothstep(.4,.9,n.y)*uAge; c=mix(c,vec3(.45,.39,.27)*(.7+.5*g.r),silt);
        n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*.10);
        vec3 lit=shine(c,n,vPos,gloss,0.);
        // On that evening the shops still had their signs lit.
        if(uAge<.1&&vKind.y>.5&&vKind.y<1.5) lit+=c*vec3(1.,.80,.55)*1.15*step(flood(vPos.xz),vPos.y-2.2);
        // A small lamp of its own, right above it.
        lit+=c*vec3(1.,.74,.44)*uBulb*(.35+.9*pow(clamp(vBox.y/vBox.w,0.,1.),1.5))*exp(-pow((vBox.x/vBox.z-.5)*1.7,2.));
        vec3 color=submerge(lit,vPos);
        // Names light up when the sound has passed over them.
        if(uPing.w<9.){ float behind=uPing.w*78.-length(vPos-uPing.xyz); float a=smoothstep(0.,5.,behind)*exp(-behind/210.)*smoothstep(9.,5.,uPing.w); color+=mix(vec3(.22,1.,.80),c*1.6,.25)*bright*a*.85*exp(-length(vPos-uCam)*.008); }
        gl_FragColor=vec4(color,1.);
      }`,
  });
  const shadow = new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader: "void main(){ gl_FragColor=vec4(1.); }" });
  return { picture, shadow };
}

export class Signs {
  constructor(town, groundAt, renderer) {
    this.group = new THREE.Group();
    this.casters = [];
    const atlas = new Atlas(2048, 3072);
    const { pen } = atlas;
    const boards = new Boards();
    const bold = (s) => `700 ${s}px ${FACE}`;
    const strong = (s) => `800 ${s}px ${FACE}`;

    // Street names: blue enamel on a post, facing down the street.
    this.streets = new Map();
    const streetSign = (name) => {
      let one = this.streets.get(name);
      if (one) return one;
      const h = 68;
      const fit = lines(pen, name, bold, 47, 372);
      const w = Math.round(Math.min(400, Math.max(118, fit.wide + 34)));
      const at = atlas.room(w, h);
      if (!at) return null;
      pen.font = bold(fit.size);
      enamel(pen, at, fit.list, fit.size);
      one = { uv: atlas.uv(at), wide: (w / h) * 0.5, high: 0.5 };
      this.streets.set(name, one);
      return one;
    };
    if (town.street) streetSign(town.street);
    const posts = [];
    town.corners.forEach((corner, i) => {
      const sign = streetSign(corner.name);
      if (!sign) return;
      const y = Math.max(0, groundAt(corner.x, corner.z));
      const tilt = (hash(i * 3.7) - 0.5) * 0.5;
      const a = Math.atan2(corner.ux, corner.uz) + tilt;
      boards.add(corner.x + Math.sin(a) * 0.06, y + 2.72, corner.z + Math.cos(a) * 0.06, Math.sin(a), Math.cos(a), sign.wide, sign.high, 0.12, sign.uv, hash(i * 1.93), 0, true);
      posts.push(corner.x, y, corner.z, a, 1, 1, 1, hash(i * 5.1));
    });

    // Shops and places, each with its own painted board.
    this.places = [];
    town.signs.forEach((sign, i) => {
      const seed = hash(sign.name.length * 7.3 + sign.x * 0.37 + sign.z * 0.11);
      const [back, front] = sign.kind === "pharmacy" ? ["#0f4a37", "#f4f3ea"] : BOARDS[Math.floor(seed * BOARDS.length)];
      const high = 0.98;
      const h = 74;
      const most = Math.min(440, Math.max(150, (sign.wide / high) * h));
      const fit = lines(pen, sign.name, strong, 52, most - 36);
      const w = Math.round(Math.min(most, Math.max(150, fit.wide + 46)));
      const at = atlas.room(w, h);
      if (!at) return;
      pen.fillStyle = back;
      pen.fillRect(at.x, at.y, w, h);
      pen.strokeStyle = front;
      pen.globalAlpha = 0.7;
      pen.lineWidth = 2.5;
      if (seed * 10 - Math.floor(seed * 10) > 0.4) pen.strokeRect(at.x + 6, at.y + 6, w - 12, h - 12);
      pen.globalAlpha = 1;
      pen.fillStyle = front;
      pen.font = strong(fit.size);
      pen.textAlign = "center";
      pen.textBaseline = "alphabetic";
      fit.list.forEach((line, k) => pen.fillText(line, at.x + w / 2, at.y + h / 2 + fit.size * 0.335 + (k - (fit.list.length - 1) / 2) * fit.size * 0.92));
      const wide = (w / h) * high;
      const y = Math.max(0, groundAt(sign.x, sign.z)) * 0.6 + sign.y + 0.1;
      boards.add(sign.x + sign.nx * 0.2, y, sign.z + sign.nz * 0.2, sign.nx, sign.nz, wide, high, 0.2, atlas.uv(at), seed, 1);
      this.places.push({ ...sign, y, high, wide });
      void i;
    });

    // House numbers.
    const numbers = new Map();
    for (const plate of town.plates) {
      const { text } = plate;
      let one = numbers.get(text);
      if (!one) {
        const h = 46;
        pen.font = bold(35);
        const w = Math.round(Math.max(50, pen.measureText(text).width + 20));
        const at = atlas.room(w, h);
        if (!at) continue;
        enamel(pen, at, [text], 35);
        one = { uv: atlas.uv(at), ratio: w / h };
        numbers.set(text, one);
      }
      // Your own number begins a little to the right of the middle of your door. The others hang where the map has them, above the sand.
      const mine = plate.from !== undefined;
      const high = mine ? Math.min(0.42, 0.9 / one.ratio) : 0.36;
      const off = mine ? plate.from + (one.ratio * high) / 2 : 0;
      const [x, z] = [plate.x + plate.nz * off, plate.z - plate.nx * off];
      boards.add(x + plate.nx * 0.05, plate.y + (mine ? 0 : Math.max(0, groundAt(x, z)) * 0.6), z + plate.nz * 0.05, plate.nx, plate.nz, one.ratio * high, high, 0.05, one.uv, hash(x * 0.7 + z), 2);
    }

    const texture = new THREE.CanvasTexture(atlas.canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    this.texture = texture;
    const { picture, shadow } = boardMaterial(texture);
    this.mesh = new THREE.Mesh(boards.geometry(), picture);
    this.mesh.userData.shadow = shadow;
    this.mesh.layers.enable(1);
    this.mesh.frustumCulled = false;
    this.group.add(this.mesh);
    this.casters.push(this.mesh);

    const post = new Shape().tube(0.04, 0.05, 2.9, "#39443f", { gloss: 0.5, grow: 0.8, at: [0, 1.45, 0] }, 8).ball(0.07, "#39443f", { gloss: 0.5, grow: 0.5, at: [0, 2.93, 0] }, 8, 6);
    this.posts = new Scatter(post, new Float32Array(posts), { radius: 150, most: 120 });
    this.group.add(this.posts.mesh);
    this.casters.push(this.posts.mesh);
    this.last = new THREE.Vector3(1e9, 0, 0);
    void solidMaterial;
    void shared;
  }
  update(camera) {
    if (this.last.distanceTo(camera.position) < 6) return;
    this.last.copy(camera.position);
    this.posts.update(camera.position.x, camera.position.z);
  }
  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.texture.dispose();
    this.posts.dispose();
  }
}
