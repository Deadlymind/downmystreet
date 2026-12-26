// Everything built from simple shapes, in real materials: painted steel that rusts, enamel, brass, brick, stone, weed and coral.
// The colours in the corners stay as they are; they only tell what a thing is made of and how it was painted.
import { waterGlsl } from "../render/water.js";
import { grownGlsl } from "./grown.js";
import { paintworkGlsl } from "./paintwork.js";
import { aroundGlsl } from "./photo.js";
import { STRIP, leafGlsl } from "./weed.js";

const [LIGHT, WEED, PANE, STEEL, BRASS, ENAMEL, CORAL, RUBBER, BRICKS, WOODEN, STONY, CLOTH, TRIM] = Array.from({ length: 13 }, (_, i) => i);
export const solidFragment = /* glsl */ `
${waterGlsl}
uniform float uGlow; uniform vec3 uTint;
uniform float uTimber, uCar; uniform ivec4 uSort; uniform mat4 modelMatrix;
varying vec3 vPos, vNor, vColor, vLocal, vReal, vRealN; varying vec4 vMat; varying float vSeed; flat varying float vTurn;
/** Turns what points away from the thing itself into the world. */
mat3 outwards(){ if(uSort.x<1) return mat3(modelMatrix); float c=cos(vTurn), s=sin(vTurn); return mat3(c,0.,-s,0.,1.,0.,s,0.,c); }
${grownGlsl}
${aroundGlsl}
#ifdef LEAVES
varying vec3 vLeaf;
${leafGlsl}
#else
${paintworkGlsl({ PANE, STEEL, RUBBER, TRIM })}
#endif
void main(){
  if(uSort.x>0&&indoors(vPos)) discard; if(uSort.z>0&&clearOf(vPos,.5,1.7)<hash2(floor(gl_FragCoord.xy))) discard;
  vec3 N=normalize(vNor), R=normalize(vRealN); if(!gl_FrontFacing){ N=-N; R=-R; }
  float gloss=vMat.x, glow=vMat.y, old=uUnder*uAge, grow=vMat.z*old, through=vMat.w, metal=0., s=vSeed, silt=0.; vec3 tone=vColor*uTint, bend=vec3(0.), wave=vec3(0.), p=vReal; mat3 out1=outwards();
  float light=dot(tone,vec3(.3,.55,.15)), most=max(tone.r,max(tone.g,max(tone.b,.001))), strong=1.-min(tone.r,min(tone.g,tone.b))/most, red=tone.r/(tone.g+tone.b+.002); vec2 q=abs(R.y)>.6?p.xz:abs(R.x)>abs(R.z)?p.zy:p.xy;
  // What it is made of, and which photo shows that.
  int kind=${STONY}, k=MOSS; float size=1.5;
  if(glow>.01){ kind=${LIGHT}; if(glow<.3&&gloss<.34&&through<.01){ kind=${CLOTH}; k=SAND; size=1.9; } } else if(through>.5) kind=${WEED};
  else if(gloss>.34){ if(light<.012&&gloss>.8) kind=${PANE}; else if(vMat.z>.01&&(gloss<.86||strong<.25||vMat.z>.15)){ kind=${STEEL}; k=RUST; size=.8; } else if(gloss>.86&&strong>.25){ kind=${BRASS}; k=PLASTER; size=1.7; } else { kind=${ENAMEL}; k=RUST; size=.62; } }
  else if(through>.1){ kind=${CORAL}; k=CRUST; size=2.6; }
  else if(light<.02&&gloss>.05&&red<1.2){ kind=${RUBBER}; k=CRUST; size=1.4; } else if(red>.95){ kind=${BRICKS}; k=BRICK; size=1.; } else if(red>.62){ kind=${WOODEN}; k=WOOD; size=1.; }
  // Things that are all of wood, whatever colour they are painted.
  bool timber=uTimber>.5&&kind>${CORAL}&&kind!=${CLOTH}; if(timber){ kind=${WOODEN}; k=WOOD; size=1.; }
  float gap=0., shine=0.; bool car=uCar>.5;
#ifndef LEAVES
  float dot1=length(fwidth(vLocal)); if(car) paintwork(vLocal,R,dot1,kind,k,size,tone,gap,shine);
#endif
  Stuff m=Stuff(tone*.6,vec3(0.,0.,1.),1.,.25,.5); vec4 a=noise4(q*2.3+s*40.+5.), b=noise4(q*9.7+s*9.+1.);
#ifdef LEAVES
  if(kind==${WEED}){
    // Across the leaf in metres, and along it. Every leaf has a number of its own.
    bool ruffled=vLeaf.y>1.5, rope=vLeaf.y<-.5; float x=vLeaf.x*${STRIP}, t=ruffled?vLeaf.y-2.:vLeaf.y, id=vLeaf.z*.618+s*9.; vec4 v=noise4(vec2(x*13.,t*3.3)+id*vec2(3.7,7.1)), w=noise4(vec2(x*52.,t*15.)+id*5.3);
    if(!rope){
      float wide=(ruffled?strap(t):blade(t))*(.94+.22*(v.r-.5)+.09*sin(t*47.+id*20.)); if(abs(x)>wide) discard;
      // Old leaves have holes, and a white lace of tiny animals on them.
      float aged=fract(id*1.7); if(aged>.45&&t>.2&&v.b*.55+w.g*.45>.90-.22*aged) discard;
      vec3 px=dFdx(vPos), py=dFdy(vPos); vec2 ux=dFdx(vLeaf.xy), uy=dFdy(vLeaf.xy); float turn=sign(ux.x*uy.y-ux.y*uy.x); vec3 along=(py*ux.x-px*uy.x)*turn, side=(px*uy.y-py*ux.y)*turn; along/=max(length(along),1e-9); side/=max(length(side),1e-9);
      float fold=t*(ruffled?58.:71.)+abs(x)*70.+v.g*15.+w.r*3.+id*30., soft=.35+.65*v.a, deep=sin(fold)*soft; wave=along*cos(fold)*soft*.17+side*(x/max(wide,.004))*(t<.14&&!ruffled?1.1:.20)+(along*(w.r-.5)+side*(w.g-.5))*.42;
      vec3 leaf=mix(vec3(.215,.128,.024),vec3(.098,.100,.022),fract(s*5.3+v.r*.3)); leaf=mix(leaf,vec3(.085,.048,.018),smoothstep(.5,1.,aged)*(.35+.5*v.g)); leaf*=(.58+.62*v.r)*(.90+.10*deep)*(.86+.28*w.b); leaf=mix(leaf,leaf*1.35,smoothstep(.006,.001,abs(x))*.5);
      float lace=smoothstep(.62,.70,v.b*.62+w.b*.30+aged*.10)*step(.14,t); m=Stuff(mix(leaf,vec3(.33,.315,.26)*(.55+.7*w.r),lace*.85),vec3(0.,0.,1.),.90+.10*deep,mix(.40,.9,lace),.5); through=mix(.50,.12,lace);
    } else { m=Stuff(vec3(.13,.085,.022)*(.6+.8*b.r),vec3(0.,0.,1.),1.,.5,.5); through=.15; }
  }
#else
  if(kind>${PANE}){ bool grain=kind==${WOODEN}; m=around(k,grain?p.zyx:p,grain?R.zyx:R,size,s,bend); if(grain) bend=bend.zyx; }
  if(kind==${WEED}){ // Thin leaves with veins, brown spots, and little animals living on them.
    vec4 v=noise4(vLocal.xz*31.+vLocal.y*vec2(19.,57.)+s*70.), w=noise4(vPos.xy*3.+vPos.z*2.); m=Stuff(tone*(.45+.8*v.r)*mix(vec3(1.),vec3(1.25,.85,.6),smoothstep(.45,.75,w.g)),vec3(0.,0.,1.),.8+.2*v.g,.45,.5); m.c=mix(m.c,vec3(.30,.28,.22),smoothstep(.74,.80,v.b)*.8); bend=vec3(v.r-.5,0.,v.g-.5)*.5;
  }
  // A lamp that is off is only glass.
  else if(kind==${LIGHT}){ float on=clamp(glow*uGlow*1.5,0.,1.); m.c=mix(vec3(.008,.010,.012),tone*.6,on); m.rough=.10; bend=vec3(a.g-.5,b.r-.5,a.b-.5)*.05; }
  else if(kind==${PANE}){ float film=grow>0.?smoothstep(.15,.75,a.r*.6+b.g*.4):.12*b.r; m=Stuff(mix(vec3(.004,.006,.006),vec3(.085,.085,.052),film),vec3(0.,0.,1.),1.,.08+.7*film,.5); silt=.25*grow; grow*=.4; if(car){ metal=.92*(1.-old); m.c=mix(vec3(.10,.11,.11),m.c,old); m.rough=mix(.06,m.rough,old); silt*=1.-gap; grow*=1.-gap; } }
  else if(kind==${STEEL}){
    // Painted steel: rust eats its way in from the edges and from every scratch.
    float left=smoothstep(.42,.58,m.hollow*.42+a.r*.55+b.g*.25-grow*.30-smoothstep(.9,.1,p.y)*.12+.30*(1.-old)-gap*.2); if(car) left=mix(1.,left,old); vec3 bare=m.c*vec3(1.5,1.12,.92);
    vec3 coat=tone*(.62+.5*b.r)*mix(vec3(1.),vec3(.9,.86,.72),a.g); if(car) coat=mix(tone*(.94+.06*b.r),coat,old); m.c=mix(bare,coat,left); m.c=mix(m.c,vec3(.030,.017,.010),smoothstep(.40,.5,left)*smoothstep(.62,.5,left)*.7); m.rough=mix(.93,mix(car?.07+.10*smoothstep(.75,.3,p.y)*b.g:.16+.10*b.r,.42+.25*b.r,old),left); m.hollow=1.; bend*=mix(1.1,.18,left); metal=(1.-left)*.25; silt=.55*grow;
  }
  else if(kind==${BRASS}){ // Brass and copper, polished by hands.
    float worn=smoothstep(.35,.7,b.r*.6+m.high*.4+.12*step(.01,grow)); m.c=mix(tone*(grow>.01?.72:1.25),tone*vec3(.38,.44,.34),worn*.62); metal=.62; m.rough=mix(.24,.6,worn); m.hollow=1.; bend*=.08;
  }
  else if(kind==${ENAMEL}){
    // An old boat: many coats of paint, stains that ran down, bare steel where it was bumped.
    vec4 c=noise4(q*vec2(9.,1.3)+2.), d=noise4(q*vec2(31.,2.6)+8.); if(abs(R.y)>.6){ c=a; d=b; }
    float grey=dot(m.c,vec3(3.,5.5,1.5)), left=smoothstep(.36,.48,m.hollow*.40+a.r*.45+b.g*.35+d.r*.12), dirt=smoothstep(.34,.66,a.g*.40+b.r*.22+c.g*.26+(.5-N.y*.5)*.26), streak=smoothstep(.50,.70,c.r*.60+d.g*.40);
    vec3 bare=m.c*vec3(1.25,.95,.75), coat=mix(tone,vec3(light),.16+.22*a.b)*(.46+.16*b.g)*mix(1.,clamp(grey,.55,1.5),.45);
    coat=mix(coat,coat*vec3(.36,.36,.24)+vec3(.006,.007,.004),dirt*.80); coat=mix(coat,vec3(.105,.045,.017)*(.6+.8*b.r),streak*.65); m.c=mix(bare,coat,left); m.c*=1.-.55*smoothstep(.0,.35,left)*smoothstep(.95,.45,left);
    m.rough=mix(.92,.30+.34*dirt+.22*streak+.12*(b.r-.5),left); m.hollow=1.; metal=(1.-left)*.2; bend=bend*mix(.9,.16,left)+(vec3(a.g,a.b,a.r)-.5)*.22*left;
  }
  else if(kind==${TRIM}){
    // Lamps, wheels and number plates: clean on that evening, blind and rusty later.
    float left=mix(1.,smoothstep(.38,.56,m.hollow*.42+a.r*.50+b.g*.28-grow*.20),old); bool glass=shine>1.5; vec3 bare=m.c*vec3(1.2,.95,.80), coat=tone*(glass?1.:.85+.2*b.r)*mix(1.,.55+.3*b.g,old);
    m.c=mix(bare,coat,left); m.rough=mix(.92,(glass?.06:shine>.5?.28:.42)+.30*old*b.r,left); m.hollow=1.; metal=shine>.5&&!glass?.7*left:0.; bend*=.9*(1.-left); silt=.30*grow;
  }
  else if(kind==${CORAL}){ tone=mix(vec3(light),tone,.72)*.62; dye(m,CRUST,tone,.92); bend*=1.5; m.hollow=mix(m.hollow,1.,.3); m.rough=.9; m.c*=.55+.75*smoothstep(-.05,.5,p.y); }
  else {
    if(kind==${CLOTH}){ dye(m,SAND,tone*(.55+.35*b.g),.97); bend=bend*.30+vec3(a.g-.5,b.r*.4-.2,a.b-.5)*.8; m.rough=.95; m.hollow=.8+.2*m.hollow; } else if(kind==${RUBBER}){ dye(m,CRUST,vec3(.035,.034,.032),.95); bend*=.6; if(car){ m.c=mix(tone*(1.1+.5*b.g),m.c,old); m.rough=mix(.52,m.rough,old); m.hollow=mix(1.,m.hollow,old); bend*=old; } } else if(kind==${BRICKS}) m.c*=1.1; else if(timber){
      // Paint on old boards: it stays in the shelter of the grain and comes off where the weather hits it.
      float coat=smoothstep(.16,.42,strong)*step(.02,light), left=coat*smoothstep(.40,.52,a.r*.55+b.g*.35+(m.high-.5)*.20+.17); vec3 bare=m.c*vec3(.92,.90,.86); dye(m,WOOD,tone,.92); m.c=mix(bare*mix(vec3(.8),tone*3.4,.35),m.c*(.72+.5*b.r),max(left,.25)); m.rough=mix(.90,.55,left);
    } else if(kind==${WOODEN}){ dye(m,WOOD,tone,.35); m.c*=.9; } else { dye(m,MOSS,mix(tone,vec3(.22,.20,.16),.4),.6); m.c*=1.1; }
    silt=.4*grow;
  }
  if(gap>0.){ m.c*=max(0.,1.-.94*gap); m.rough=mix(m.rough,1.,min(gap,1.)); m.hollow*=1.-.5*gap; metal*=max(0.,1.-gap); }
#endif
  vec3 n=normalize(N+out1*bend*.95+wave);
#ifndef LEAVES
  if(grow>.02&&through<.1){
    // Crusts sit where the water brings food: on edges and on what looks sideways.
    vec2 dx=dFdx(q), dy=dFdy(q); Stuff before=m; sunken(m,metal,q*1.6+s*50.,dx*1.6,dy*1.6,grow*.32,s); vec3 T=normalize(cross(vec3(0.,1.,0.),N)+vec3(1e-3)), U=cross(N,T); n=normalize(n+(T*(m.n.x-before.n.x)+U*(m.n.y-before.n.y))*1.2);
  }
  if(silt>.0) silted(m,n,N,silt*.62);
#endif
  m.hollow=mix(1.,m.hollow,.8);
  vec3 color=lit(m.c,n,N,vPos,clamp(m.rough,.08,1.),metal,m.hollow,through)+vColor*uTint*glow*uGlow;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;
