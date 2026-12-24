// The Night Bus: something long that swims the old streets, with a row of false windows on its flank.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";

const BONES = 28;
export const LENGTH = 38;

const spineGlsl = /* glsl */ `
uniform vec3 uSpine[${BONES}];
vec3 along(float u,out vec3 t){
  float s=clamp(u,0.,.9999)*float(${BONES - 1}); int i=int(s); float f=s-float(i);
  vec3 a=uSpine[max(i-1,0)], b=uSpine[i], c=uSpine[min(i+1,${BONES - 1})], d=uSpine[min(i+2,${BONES - 1})];
  t=normalize(.5*((c-a)+2.*f*(2.*a-5.*b+4.*c-d)+3.*f*f*(-a+3.*b-3.*c+d))+vec3(1e-5));
  return .5*(2.*b+(c-a)*f+(2.*a-5.*b+4.*c-d)*f*f+(-a+3.*b-3.*c+d)*f*f*f);
}`;

/** Half width and half height of the body, from nose to tail. */
const girth = (u) => {
  const head = Math.min(1, u / 0.085);
  const nose = Math.sqrt(Math.max(0, 1 - (1 - head) ** 2.2));
  const tail = Math.max(0, 1 - Math.max(0, u - 0.52) / 0.48) ** 0.85;
  return [1.62 * nose * (0.2 + 0.8 * tail) * (1 + 0.16 * Math.exp(-(((u - 0.09) / 0.045) ** 2))), 2.2 * nose * (0.14 + 0.86 * tail)];
};

/** How quickly the body gets wider at a place: there its skin looks a little forwards, at the nose completely. */
const slope = (u, c, s) => {
  const [a, b] = [Math.max(0, u - 0.004), Math.min(1, u + 0.004)];
  const [thin, thick] = [girth(a), girth(b)];
  return ((thick[0] - thin[0]) * Math.abs(c) + (thick[1] - thin[1]) * Math.abs(s)) / ((b - a) * LENGTH);
};

function body() {
  const position = [];
  const normal = [];
  const part = [];
  const index = [];
  const rings = 110;
  const sides = 22;
  for (let i = 0; i <= rings; i++) {
    const u = (i / rings) ** 1.15;
    const [w, h] = girth(u);
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      // Flat flanks, round back: a boxy animal.
      const c = Math.cos(a);
      const s = Math.sin(a);
      const x = Math.sign(c) * Math.abs(c) ** 0.62 * w;
      const y = Math.sign(s) * Math.abs(s) ** 0.8 * h;
      position.push(x, y, u);
      const n = new THREE.Vector2(c * h, s * w).normalize();
      normal.push(n.x, n.y, u ? slope(u, n.x, n.y) : 1);
      part.push(0);
      if (i) {
        const p = (i - 1) * sides;
        const q = i * sides;
        const next = (k + 1) % sides;
        // The spine runs backwards, so the corners go round the other way: the skin has to face outwards, or no lamp ever lights it.
        index.push(p + k, q + k, p + next, p + next, q + k, q + next);
      }
    }
  }
  const sheet = (points, kind) => {
    const first = position.length / 3;
    for (const [x, y, u] of points) {
      position.push(x, y, u);
      normal.push(kind === 2 ? 0 : 1, kind === 2 ? 1 : 0, 0);
      part.push(kind);
    }
    return first;
  };
  // A fin along the back, one below, and a tail like torn cloth.
  for (const [side, from, to, tall] of [[1, 0.12, 0.985, 1.5], [-1, 0.42, 0.985, 0.95]]) {
    const n = 90;
    const points = [];
    for (let i = 0; i <= n; i++) {
      const u = from + (to - from) * (i / n);
      const [, h] = girth(u);
      const up = tall * Math.sin(Math.min(1, (i / n) * 5) * 1.57) * (0.75 + 0.25 * Math.sin(i * 1.3)) * (1 - (i / n) ** 6 * 0.5);
      points.push([0, side * h * 0.94, u], [0, side * (h + up), u + 0.012]);
    }
    const f = sheet(points, 1);
    for (let i = 0; i < n; i++) index.push(f + i * 2, f + i * 2 + 1, f + i * 2 + 2, f + i * 2 + 1, f + i * 2 + 3, f + i * 2 + 2);
  }
  // Side fins behind the head.
  for (const side of [1, -1]) {
    const f = sheet([[side * 1.4, -0.7, 0.125], [side * 3.4, -1.2, 0.16], [side * 4.3, -1.7, 0.205], [side * 3.0, -1.5, 0.205], [side * 1.4, -0.9, 0.185]], 2);
    index.push(f, f + 1, f + 4, f + 1, f + 3, f + 4, f + 1, f + 2, f + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute("aPart", new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(index);
  return g;
}

export class NightBus {
  constructor() {
    this.spine = Array.from({ length: BONES }, () => new THREE.Vector3(0, -400, 0));
    this.lights = { value: 1 };
    this.jaw = { value: 0 };
    /** Where it looks (backwards and up), how far its lids are open, and how wide its eyes are. */
    this.eye = { value: new THREE.Vector4(0, 0, 1, 0) };
    /** How close it holds its side fins, where there is not much room. */
    this.tuck = { value: 0 };
    const uniforms = uniformsWith({ uSpine: { value: this.spine }, uLights: this.lights, uJaw: this.jaw, uEye: this.eye, uTuck: this.tuck });
    const vertexShader = /* glsl */ `
      ${spineGlsl}
      attribute float aPart; uniform float uTime, uJaw, uTuck; varying vec3 vPos, vNor, vBody; varying float vPart;
      void main(){
        vec3 t; float u=position.z; vec3 c=along(u,t); t=-t; vec3 right=normalize(cross(vec3(0.,1.,0.),t)), up=cross(t,right); vec2 p=position.xy;
        if(aPart>.5&&aPart<1.5) p.x+=sin(u*46.+uTime*3.4)*.38*max(0.,abs(p.y)-1.2);
        if(aPart>1.5){ float k=max(0.,abs(p.x)-1.4); p.y+=sin(uTime*1.5+u*9.)*.42*k-uTuck*k*.3; p.x-=sign(p.x)*k*.72*uTuck; }
        // The mouth: the lower half of the head drops open.
        float head=smoothstep(.075,.0,u); if(p.y<0.) p.y*=1.+uJaw*head*1.6;
        vBody=vec3(p.x,p.y,u); vPos=c+right*p.x+up*p.y; vNor=normalize(right*normal.x+up*normal.y+t*normal.z); vPart=aPart; gl_Position=projectionMatrix*viewMatrix*vec4(vPos,1.);
      }`;
    this.material = new THREE.ShaderMaterial({
      uniforms,
      side: THREE.DoubleSide,
      vertexShader,
      fragmentShader: /* glsl */ `
        ${waterGlsl}
        uniform float uLights, uJaw; uniform vec4 uEye; varying vec3 vPos, vNor, vBody; varying float vPart;
        void main(){
          vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n; float along=vBody.z*${LENGTH.toFixed(1)}; vec4 g=noise4(vec2(along*1.9,vBody.y*2.3)), w=noise4(vec2(along*.42,vBody.y*.7+3.));
          vec3 c=mix(vec3(.024,.029,.034),vec3(.078,.086,.080),smoothstep(.45,.8,w.r*.7+g.r*.3)); c=mix(c,vec3(.115,.105,.085),smoothstep(.1,-1.6,vBody.y)*.7*step(vPart,.5));
          vec4 f=noise4(vec2(along*5.3,vBody.y*6.1)); float gloss=.03+.12*smoothstep(.40,.74,f.r*.7+w.g*.3); vec3 glow=vec3(0.); float through=0.;
          // Long scars and folds.
          float fold=abs(noise4(vec2(along*.7,vBody.y*5.)).g-.5); c*=.6+.4*smoothstep(.0,.05,fold); n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*.42+vec3(f.g-.5,f.b-.5,f.r-.5)*.34);
          if(vPart<.5){
            // Windows. Wrong ones: they breathe.
            float step1=2.15; float x=along-5.6; float cell=floor(x/step1); vec2 q=vec2(fract(x/step1)-.5,0.)*step1; q.y=vBody.y-.42;
            float on=step(0.,cell)*step(cell,11.); float r=hash1(cell+3.7); vec2 half1=vec2(.60,.52)*(1.+.05*sin(uTime*1.3+cell));
            vec2 e=abs(q)-half1; float m=max(e.x,e.y); float soft1=smoothstep(.10,-.06,m)*on*step(abs(n.y),.78);
            float bars=smoothstep(.02,.065,abs(q.x))*smoothstep(.02,.065,abs(q.y-.1)); float vein=.6+.8*noise4(q*2.2+cell*7.).r;
            float breath=.62+.38*sin(uTime*(.8+r*.5)+r*20.); float out1=step(.16,fract(r*9.1+floor(uTime*.13)*.37));
            glow=vec3(1.,.55,.20)*soft1*(.12+.88*bars)*vein*breath*(.18+.82*out1)*2.4*uLights; c=mix(c,vec3(.16,.10,.05),soft1);
            // Eyes, far too small for it. When it finds a light behind a window, they open wide.
            float wide=uEye.w, big=mix(.15,.50,wide); vec2 eye=vec2(along-1.75,vBody.y-.52); float ed=length(eye*vec2(1.,1.2/max(.04,uEye.z))); vec3 iris=vec3(.75,.95,.80);
            if(wide>.01&&ed<.7){
              vec2 q=eye-uEye.xy; float from=length(q), rays=noise4(q/max(from,.001)*1.9).g; vec3 deep=mix(vec3(1.,.42,.05),vec3(.42,.72,.40),smoothstep(.10,.42,from))*(.10+1.5*smoothstep(.25,.8,rays));
              iris=mix(iris,deep*smoothstep(.85,1.1,length(q*vec2(9.5,3.1)))*(1.-.8*smoothstep(big-.14,big,ed)),wide);
            }
            glow+=iris*smoothstep(big,mix(.08,big-.03,wide),ed)*mix(.8,.44,wide)+vec3(.50,.62,.28)*wide*uEye.z*(.02+.16*smoothstep(.45,.7,g.r))*exp(-max(0.,ed-big)*4.);
            c=mix(c,vec3(0.),smoothstep(big+.15,big+.05,ed)); c=mix(c,vec3(.8,.9,.8)*(1.-wide),smoothstep(big,big*.67,ed));
            float lip=abs(vBody.y+.18+along*.05-.02*sin(along*11.)); if(along<3.4){ c*=smoothstep(.01,.09,lip); float tooth=step(.55,abs(fract(along*5.2)-.5)*2.)*smoothstep(.20,.05,lip)*step(vBody.y,-.12)*smoothstep(3.4,2.6,along); c=mix(c,vec3(.55,.52,.42),tooth*(.35+.65*uJaw)); }
          } else { through=.7; c=mix(vec3(.05,.05,.05),vec3(.16,.08,.06),g.r)*(.7+.6*abs(sin(along*3.1))); }
          gl_FragColor=vec4(submerge(shine(c,n,vPos,gloss,through)+glow,vPos)+glow*exp(-length(vPos-uCam)*.021)*.22,1.);
        }`,
    });
    this.mesh = new THREE.Mesh(body(), this.material);
    this.mesh.userData.shadow = new THREE.ShaderMaterial({ uniforms, vertexShader, side: THREE.DoubleSide, fragmentShader: "void main(){ gl_FragColor=vec4(1.); }" });
    this.mesh.frustumCulled = false;
    this.mesh.layers.enable(1);
    this.mesh.visible = false;
    this.trail = [];
    this.head = new THREE.Vector3(0, -400, 0);
    this.heading = new THREE.Vector3(0, 0, 1);
  }

  place(x, y, z, dx, dz) {
    const l = Math.hypot(dx, dz) || 1;
    this.head.set(x, y, z);
    this.heading.set(dx / l, 0, dz / l);
    this.trail = [];
    for (let d = 0; d <= LENGTH + 4; d += 0.5) this.trail.push(new THREE.Vector3(x - (dx / l) * d, y, z - (dz / l) * d));
    this.mesh.visible = true;
  }

  /** Swims towards a point; the body follows where the head has been. */
  swim(dt, time, target, speed, agility = 1.4) {
    const want = target.clone().sub(this.head);
    const far = want.length();
    if (far > 0.01) {
      want.divideScalar(far);
      const turn = 1 - Math.exp(-dt * agility);
      this.heading.lerp(want, turn).normalize();
    }
    this.head.addScaledVector(this.heading, speed * dt);
    if (!this.trail.length || this.trail[0].distanceTo(this.head) > 0.5) {
      this.trail.unshift(this.head.clone());
      if (this.trail.length > 110) this.trail.length = 110;
    }
    this.pose(time, speed);
    return far;
  }

  pose(time, speed) {
    const step = LENGTH / (BONES - 1);
    let i = 0;
    let from = this.head;
    let left = 0;
    let done = 0;
    const side = new THREE.Vector3();
    for (let b = 0; b < BONES; b++) {
      const want = b * step;
      while (i < this.trail.length && done + from.distanceTo(this.trail[i]) < want) {
        done += from.distanceTo(this.trail[i]);
        from = this.trail[i++];
      }
      const to = this.trail[Math.min(i, this.trail.length - 1)];
      const long = from.distanceTo(to) || 1;
      left = Math.min(1, (want - done) / long);
      const p = this.spine[b].copy(from).lerp(to, left);
      side.set(to.z - from.z, 0, from.x - to.x).normalize();
      const wave = Math.sin(want * 0.33 - time * (1.2 + speed * 0.18)) * (0.12 + (b / BONES) ** 1.6 * 1.9);
      p.addScaledVector(side, wave);
      p.y += Math.sin(want * 0.21 - time * 0.9) * 0.35 * (b / BONES);
    }
  }

  /** The nearest part of the body to a point. */
  reach(p) {
    let best = Infinity;
    for (const bone of this.spine) best = Math.min(best, bone.distanceTo(p));
    return best;
  }
}
