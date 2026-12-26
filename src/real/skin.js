// The skin of the animals in the realistic look: shells with pits and warts, wet eyes, painted steel that rusts, soaked paper.
import { grownGlsl } from "./grown.js";
import { aroundGlsl } from "./photo.js";

/** From how much gloss and growth on a part is a thing of steel, and not a part of the animal. Then: is every bone a part of its own, and how many of the first ones are nothing but steel? */
const SORTS = { post: [0.6, 0.18, 1, 2], shopper: [0.75, 0.28, 1], bones: [0.9, 0.2, 1], lights: [0.58, 0.07, 0], pump: [0.58, 0.19, 0], film: [0.58, 0.18, 0] };
export function skinOf({ userData: { kind }, attributes: { aBone } }) {
  const [gloss, grow, apart, hard = 0] = SORTS[kind] ?? [0.58, 0.18, 0];
  let first = 1e9;
  for (let i = 0; i < aBone.count; i++) first = Math.min(first, aBone.getX(i));
  return [gloss, grow, apart, hard ? first + hard - 0.5 : -1];
}

export const skinVertex = /* glsl */ `
  vBare=normal; vR0=r0.xyz; vR1=r1.xyz; vR2=r2.xyz; vApart=aBone.x*uTin.z;
`;
export const skinHead = /* glsl */ `
varying vec3 vBare, vR0, vR1, vR2; flat varying float vApart; uniform vec4 uTin;
${grownGlsl}
${aroundGlsl}
`;
/** Works out what a part looks like. Before it stand: n, c, glow, gloss and through, and what light makes of it: geo, metal, rough and hollow. */
export const skinMain = /* glsl */ `
    vec3 tone=vColor*vOwn.yzw, L=normalize(vBare)*(gl_FrontFacing?1.:-1.), N=n, bend=vec3(0.), p=vLocal+vec3(.37,.73,.19)*vApart; float grow=vMat.z; glow=tone*vMat.y*vOwn.x;
    float light=dot(tone,vec3(.3,.55,.15)), most=max(tone.r,max(tone.g,max(tone.b,.001))), strong=1.-min(tone.r,min(tone.g,tone.b))/most; vec2 q=abs(L.y)>.6?p.xz:abs(L.x)>abs(L.z)?p.zy:p.xy;
    bool tin=gloss>=uTin.x&&(grow>=uTin.y||vApart<uTin.w); if(tin) grow=max(grow,.2); bool wet=!tin&&gloss>.86&&grow<.01&&strong<.35, brass=!tin&&gloss>.86&&strong>.35, paper=gloss<.25;
    int k=tin?RUST:brass||paper?PLASTER:CRUST; vec4 a=noise4(q*2.3+5.), b=noise4(q*9.7+1.), d=noise4(q*31.+3.);
    Stuff m=around(k,p,L,tin?.9:paper?1.6:2.7,0.,bend);
    if(wet){
      // An eye: ivory, cloudy, with fine veins, and darker where it turns away.
      float veins=smoothstep(.035,.0,abs(b.g-.5))*smoothstep(.45,.65,a.r); m=Stuff(tone*(.42+.22*b.r),vec3(0.,0.,1.),1.,light<.02?.05:.13,.5); m.c=mix(m.c,vec3(.30,.075,.045),veins*.5*step(.05,light)); m.c*=.45+.65*max(dot(N,normalize(uCam-vPos)),0.); bend=vec3(0.);
    }
    else if(tin){
      // Many coats of paint, eaten from the edges and from every scratch.
      float left=smoothstep(.40,.55,m.hollow*.42+a.r*.52+b.g*.28-grow*.42-smoothstep(.9,.1,p.y)*.08); vec3 bare=m.c*vec3(1.6,1.15,.92), coat=tone*(.36+.34*b.r)*mix(vec3(1.),vec3(.80,.72,.54),a.g); coat=mix(coat,vec3(light)*vec3(.62,.59,.47),smoothstep(.38,.70,a.a*.55+b.a*.45)*.45);
      vec4 run=noise4(q*vec2(17.,1.9)+2.); coat=mix(coat,vec3(.115,.045,.016),smoothstep(.50,.70,run.r*.7+run.g*.3)*.75*step(abs(L.y),.6)); coat=mix(coat,vec3(.050,.058,.024)*(.6+.8*d.r),smoothstep(.40,.66,a.b*.55+b.b*.35+(.5-L.y)*.06)*.72);
      m.c=mix(bare,coat,left); m.c=mix(m.c,vec3(.030,.017,.010),smoothstep(.36,.5,left)*smoothstep(.66,.5,left)*.75); m.rough=mix(.93,.34+.3*b.r,left); m.hollow=1.; bend*=mix(1.1,.16,left); metal=(1.-left)*.25;
    } else if(brass){ float worn=smoothstep(.35,.7,b.r*.6+m.high*.4); m.c=mix(tone*1.25,tone*vec3(.38,.44,.34),worn*.62); metal=.6; m.rough=mix(.22,.6,worn); m.hollow=1.; bend*=.08; }
    else if(paper){ dye(m,PLASTER,tone*mix(vec3(.60),vec3(.30,.27,.16),smoothstep(.30,.65,a.r*.5+b.g*.5)),.9); m.rough=.8; }
    else {
      // A shell is dark above and pale below, with pits, spots and light warts, and always wet.
      float above=smoothstep(-.6,.4,N.y+(a.g-.5)*.5); vec3 pale=mix(tone,vec3(light*1.5+.04,light*1.35+.035,light*1.1+.025),.55), dark=tone*mix(vec3(.42,.30,.30),vec3(1.05),smoothstep(.25,.7,a.r*.55+b.r*.45));
      vec3 skin=mix(pale,dark,above); skin=mix(skin,tone*vec3(.22,.14,.16),smoothstep(.55,.64,b.g*.55+d.r*.45)*.75*above); skin=mix(skin,pale*1.35+.02,smoothstep(.63,.70,b.b*.45+d.g*.55)*.7);
      dye(m,CRUST,skin,.94); m.rough=clamp(mix(.70,.24,gloss)+.30*(d.b-.5)+.12*(1.-m.hollow),.16,.95); m.hollow=mix(m.hollow,1.,.25); bend=(bend*.62+(vec3(d.r,d.g,d.b)-.5)*.35)*mix(.35,1.,smoothstep(.36,.45,gloss));
    }
    n=normalize(N+vec3(dot(vR0,bend),dot(vR1,bend),dot(vR2,bend))/max(length(vR1),.01)*.95);
    if(grow>.02&&!wet){
      vec2 dx=dFdx(q), dy=dFdy(q); Stuff before=m; sunken(m,metal,q*2.1+7.,dx*2.1,dy*2.1,grow*(tin?1.35:.45),.3); vec3 T=normalize(cross(vec3(.02,1.,0.),N)), U=cross(N,T); n=normalize(n+(T*(m.n.x-before.n.x)+U*(m.n.y-before.n.y))*1.1);
      silted(m,n,N,grow*(tin?1.1:.25)-.10);
    }
    c=m.c; geo=N; rough=clamp(m.rough,.04,1.); hollow=mix(1.,m.hollow,.8);
`;
