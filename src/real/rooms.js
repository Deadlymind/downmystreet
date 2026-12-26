// Your house in real materials: paper that comes off old plaster, boards and tiles, varnish, china and cloth, in the
// light of your lamp and of what is left of the day.
import * as THREE from "../../vendor/three.module.min.js";
import { roomHead, skinGlsl, skyGlsl, thingVertex } from "../render/roomlight.js";
import { waterGlsl } from "../render/water.js";
import { stillFragment, stillVertex } from "../world/doorway.js";
import { artVertex, paperGlsl, wallVertex } from "../world/inside.js";
import { PIECES, SHEET } from "../world/pictures.js";
import { STUFF } from "../world/stuff.js";
import { grownGlsl } from "./grown.js";

/** What everything in here has in common. */
const indoorGlsl = /* glsl */ `
${roomHead}
uniform vec2 uLens;
vec3 PX, PY;
/** Leans a surface the way a slope on it says. ox and oy tell how the place on it changes from pixel to pixel. */
vec3 leaning(vec3 N,vec3 ox,vec3 oy,vec3 s){ vec3 ax=cross(PY,N), ay=cross(N,PX); float all=dot(PX,ax); vec3 v=(ax*dot(ox,s)+ay*dot(oy,s))/(abs(all)<1e-14?1e-14:all); return v/max(1.,length(v)*.5); }
/** Your lamp is as wide as a saucer, so shadows get softer the further they fall. */
float lampNear(vec3 pos){
  vec4 q=uLampMat*vec4(pos,1.); vec3 s=q.xyz/q.w*.5+.5; if(q.w<=0.||s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
  float d=q.w, a=hash2(gl_FragCoord.xy)*6.283, z=s.z-uLens.x*(.003+.004*d)/(d*d), near=0., n=0.; vec2 turn=vec2(cos(a),sin(a));
  for(int i=0;i<6;i++){ float r=sqrt((float(i)+.5)/6.), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*.022/max(d*.4,.3); float m=textureLod(uLampMap,s.xy+o,0.).r; if(m<z){ near+=uLens.x*uLens.y/(uLens.y-m*(uLens.y-uLens.x)); n++; } }
  if(n<.5) return 1.; near/=n; float wide=clamp(.045*(d-near)/max(near,.12)/d,.0008,.03), got=0.;
  for(int i=0;i<12;i++){ float r=sqrt((float(i)+.5)/12.), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*wide; got+=step(z,textureLod(uLampMap,s.xy+o,0.).r); }
  return got/12.;
}
/** The windows in whatever is smooth: how much of one is seen from a place in a direction. */
float windowIn(vec3 q,vec3 r,float rough){
  if(r.z>-.02) return 0.; float t=(.2-q.z)/r.z, blur=.012+t*rough*rough*1.3, got=0., room=roomOf(q.x); vec2 p=q.xy+r.xy*t; bool high=q.y>uLit.z;
  for(int i=0;i<HOLES;i++){ vec4 o=uHole[i]; if(o.w<.01) break; if(high!=(o.y>uLit.z)||roomOf(o.x)!=room) continue; vec2 e=o.zw-abs(p-o.xy), bar=abs(p-o.xy-vec2(0.,o.w*.32)); got+=smoothstep(-blur,blur,e.x)*smoothstep(-blur,blur,e.y)*(i==0?1.:smoothstep(.02-blur,.02+blur,min(bar.x,bar.y))); }
  return min(got,1.);
}
/** All the light on a surface in the house. geo is the surface without its small relief, hollow says how deep a point lies in it. */
vec3 roomLit(vec3 albedo,vec3 n,vec3 geo,vec3 pos,float rough,float metal,float hollow,float through,float corner){
  vec3 q=placeInHouse(pos), m=toHouse(n), g=toHouse(geo), view=normalize(uCam-pos), body=albedo*(1.-metal), f0=mix(vec3(.024),albedo,metal);
  vec3 at=((q+g*.14-uNetFrom)/uNetCell+.5)/uNetSize; vec4 w=texture(uWay,at); float open=(.16+.84*smoothstep(.10,.95,texture(uAiry,at).r))*corner*hollow, rim=pow(1.-clamp(dot(n,view),0.,1.),5.); vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*rim;
  // Daylight from the windows, and what the walls hand on.
  vec3 way=w.xyz*2.-1., r=toHouse(reflect(-view,n)); float amount=w.w*w.w*1.6, day=uDay*uBright, face=max(dot(m,way),0.)*2.0+max(-dot(m,way),0.)*through+(1.-length(way))*(.36+.16*m.y)+.07;
  vec3 sum=body*(DAYLIGHT*amount*face*day*3.4+vec3(.0032,.0100,.0132)*(1.+.5*m.y)*uDay)*open;
  if(rough<.75) sum+=F*(DAYLIGHT*day*(windowIn(q,r,rough)*3.4+amount*.5)+vec3(.004,.012,.014)*uDay)*(1.-rough)*open*2.;
  // Where it falls straight through a window, the waves above draw on the floor.
  if(q.z>.02){ float direct=comesIn(q,q-FALL*(1.+(q.z+4.)/FALL.z)); if(direct>.001) sum+=body*DAYLIGHT*direct*max(dot(m,-FALL),0.)*(.8+3.2*caustics(vec3(q.x*2.6,0.,q.z*2.6)))*day*open; }
  // Your lamp, and the bright spot it makes, which lights up the room.
  vec3 l; float d, cone=lampCone(pos,l,d);
  if(cone>.0005){ float nl=dot(n,l), gl=dot(geo,l); vec3 beam=uLampColor*lampFade(d)*cone*lampNear(pos+geo*(.006+.004*d)*sign(gl)); sum+=beam*(body*(max(nl,0.)*smoothstep(-.05,.15,abs(gl))+max(-nl,0.)*through)*mix(1.,hollow,.7)*mix(.62,1.,open)+f0*gleam(n,view,l,rough)*3.4); }
  vec3 v=uBounce.xyz-pos, b=placeInHouse(uBounce.xyz); float r2=dot(v,v), same=(roomOf(b.x)==roomOf(q.x)?1.:.22)*((b.y>uLit.z)==(q.y>uLit.z)?1.:.12), facing=dot(n,v)/sqrt(r2+.01);
  sum+=uBounceColor*same*open*(body*((max(facing,0.)*.85+.15+max(-facing,0.)*through)*uBounce.w/(uBounce.w+r2)+.055)+F*(1.-rough)*.10);
  // What looks in from the street.
  if(inLitRoom(q)&&q.z>.02) for(int i=0;i<2;i++) if(uWait[i].w>.002){
    float got=comesIn(q,uWait[i].xyz); vec3 to=uWait[i].xyz-q; float far=length(to); to/=far; float nl=dot(m,to);
    sum+=uWaitColor*uWait[i].w*got*(body*(max(nl,0.)+max(-nl,0.)*through+.03*open)+f0*gleam(m,toHouse(view),to,max(rough,.12))*3.)/(1.+far*far*.018)*(.86+.4*caustics(vec3(q.x*3.,q.y,q.z*3.)));
  }
  // The first two of the shared lights are in the house. The others are out in the street and do not come through walls.
  for(int i=0;i<2;i++){ vec3 to=uPoint[i].xyz-pos; float far=length(to), reach=uPoint[i].w; if(far<reach){ float k=1.-far/reach, nl=dot(n,to/far); sum+=uPointColor[i]*(body*(max(nl,0.)*.85+.15*open+max(-nl,0.)*through)+f0*gleam(n,view,to/far,max(rough,.12))*2.)*k*k/(1.+far*far*.25)*mix(.5,1.,open); } }
  if(uAir>.01&&q.y>uLevel) sum+=body*(uLampColor*.20+vec3(.015,.06,.07)*uDay)*uAir*caustics(vec3(q.x*8.+q.y*5.,0.,q.z*8.+q.y*3.))*(m.y<-.5?1.:.45)*smoothstep(3.2,.6,length(pos-uCam));
  return sum;
}
/** A place on the photo of the old planks: one of them after the other, each from another part of it, and never the grooves in between. */
vec2 plankAt(vec2 q,float wide,float seed){ float id=floor(q.x/wide), h=hash2(vec2(id+seed*31.,seed*97.+3.)); return vec2(.0784+floor(h*7.)*.2857+fract(h*13.)*max(0.,.205-wide)+q.x-id*wide,q.y+fract(h*57.)*2.); }
/** Paint on old wood. It is thick, so it hides most of the grain, and dark where it is about to come off. */
void coated(inout Stuff m,vec3 tone,float left,float rough){ vec3 rel=min(m.c/uStuff[WOOD].rgb,vec3(2.)), bare=m.c*vec3(1.30,1.24,1.12); m.c=mix(bare,tone*mix(vec3(1.),rel,.34),left)*(1.-.55*smoothstep(.0,.45,left)*smoothstep(1.,.55,left)); m.n.xy*=mix(1.,.38,left); m.rough=mix(.86,rough,left); m.hollow=mix(m.hollow,1.,left*.6); }
/** Sand that the sea carried in. On the furniture it is finer than on the floor. */
void laid(inout Stuff m,inout vec3 n,vec3 pos,float much,float fine){ vec2 w=pos.xz*fine; Stuff d=loose(SAND,w,PX.xz*fine,PY.xz*fine,.7); d.c*=vec3(.66,.60,.50); float k=smoothstep(.22,.78,much+(d.high-m.high)*.45), flat1=min(1.,1.8/fine); m=melt(m,d,k); n=normalize(mix(n,normalize(vec3(d.n.x*flat1,1.,-d.n.y*flat1)),k*.85)); }
/** Colours after three hundred years: a little greyer, a little browner. */
vec3 aged(vec3 c,float much){ return mix(c,vec3(dot(c,vec3(.32,.55,.13)))*vec3(1.10,1.,.80),much)*(1.-.18*much); }
`;

const wallFragment = /* glsl */ `
${waterGlsl}
${indoorGlsl}
${skyGlsl}
varying vec3 vPos, vNor, vTone, vInk; varying vec2 vUv; varying vec4 vFace;
${paperGlsl}
/** Old paper for a hall: stems that part and meet again, and between them a palm leaf over a flower. */
void damask(inout vec3 c,vec2 p,vec3 ink,float aa){
  vec2 q=p/vec2(.265,.53); float col=floor(q.x); q.y+=.5*mod(col,2.); vec2 f=vec2(abs(fract(q.x)-.5),fract(q.y)-.5); float w=aa*3.4;
  float bow=.25+.25*cos(6.2832*f.y), stem=abs(f.x-bow)*(.55+.45*abs(sin(6.2832*f.y)))-.014, leaf=1., i0=floor(f.y*9.);
  for(int i=0;i<2;i++){ float y=(i0+float(i))/9., x=.25+.25*cos(6.2832*y), s=sin(6.2832*y); vec2 d=vec2(f.x-x+.055,(f.y-y)*2.-.05); d=mat2(.80,.60,-.60,.80)*d; leaf=min(leaf,length(d*vec2(1.,2.7))-.058); }
  // The palm leaf: seven fingers from one foot.
  vec2 o=vec2(f.x,(f.y+.13)*2.); float a=atan(o.x,o.y), r=length(o), n=abs(cos(a*4.2)), palm=max(r-(.17+.17*n*(1.-.30*abs(a))),abs(a)-2.05), eye=length(o*vec2(1.5,1.))-.055, in1=abs(r-.13-.10*n)-.010;
  vec2 u=vec2(f.x,(f.y-.235)*2.); float b=atan(u.x,u.y), bud=max(length(u)-.078*(.80+.20*cos(b*8.)),.022-length(u)); vec2 v=vec2(f.x-.12,(f.y+.24)*2.); v=mat2(.70,.71,-.71,.70)*v; float twig=length(v*vec2(1.,3.))-.10;
  float d=min(min(min(stem,leaf),max(palm,-eye)),min(bud,twig)); d=max(d,-max(in1,palm+.03)); float print=smoothstep(w,-w,d);
  c=mix(c*(.93+.07*step(.5,fract(p.y*150.))),ink,print*.62); c*=1.-.10*smoothstep(.02+w,.0,abs(d));
}
${grownGlsl}
void main(){
  vec3 N=normalize(vNor), M=toHouse(N); PX=dFdx(vPos); PY=dFdy(vPos); vec2 p=vUv, size=vFace.zw, dx=dFdx(p), dy=dFdy(p); float kind=vFace.x, pattern=vFace.y, aa=max(length(dx),length(dy))*.7+.0004;
  bool wall=abs(M.y)<.5, paper=kind<.5; float seed=fract(size.x*3.71+size.y*5.33+pattern*.37+dot(M,vec3(.21,.47,.13))+2.), corner=1.; vec2 rim=min(p,size-p);
  if(min(size.x,size.y)>.6) corner=mix(.42,1.,smoothstep(0.,.45,rim.x))*mix(.42,1.,smoothstep(0.,.45,rim.y));
  vec4 a=noise4(p*1.35+seed*30.), g=noise4(p*7.3+seed*50.), f=noise4(p*31.+seed*9.);
  // First: which photo lies here, and where on it.
  int k=PLASTER; vec2 at=p, gx=dx, gy=dy; bool grain=false; float top=size.y-p.y, off=0., out1=0., older=0., lath=0., grow=.0, glow=0., metal=0., sand=0., id=0.; vec2 tilt=vec2(0.);
  bool panel=paper&&pattern<1.5&&p.y<.94, foot=paper&&p.y<.115, crown=paper&&top<.055, sheet=paper&&!panel&&!foot&&!crown;
  float strip=p.x/.53, seam=min(fract(strip),1.-fract(strip))*.53;
  if(sheet){ // It came off where two strips meet, and low down, where it was wet the longest.
    off=a.r*.62+g.r*.26+f.r*.12+smoothstep(1.7,.2,p.y)*.035+exp(-seam*18.)*.035-.024; float w=fwidth(off)*.8+.0004; out1=smoothstep(.640-w,.640+w,off); older=smoothstep(.662,.666,off+(f.g-.5)*.02); lath=smoothstep(.735,.739,off+(f.b-.5)*.03);
  } else if(kind>1.5&&kind<2.5){ off=a.g*.62+g.g*.26+f.g*.12; lath=smoothstep(.742,.746,off+(f.b-.5)*.03); }
  if(lath>.5){ // Thin strips of wood carry the plaster.
    vec2 q=wall?p.yx:p; id=floor(q.x/.047); float x=q.x-id*.047; grain=true; k=WOOD; at=plankAt(vec2(x,q.y),.2,hash1(id+seed*9.)); gx=wall?dx.yx:dx; gy=wall?dy.yx:dy; tilt.y+=(x/.047-.4)*.5;
  } else if(panel||foot||kind>4.5&&kind<5.5){ bool lying=foot&&!panel||panel&&(p.y>.875||p.y<.115); vec2 q=lying||(kind>4.5&&size.x>size.y)?p.yx:p; grain=true; k=WOOD; at=plankAt(q,.2,seed); gx=q.x==p.x?dx:dx.yx; gy=q.x==p.x?dy:dy.yx; }
  else if(kind>.5&&kind<1.5){ // Boards on the floor, each from another tree.
    id=floor(p.x/.135); float shift=hash1(id)*2.3, y=(p.y+shift)/2.3; id=id*7.+floor(y)*3.; grain=true; k=WOOD; at=plankAt(vec2(p.x-floor(p.x/.135)*.135,p.y),.14,hash1(id*.37+seed)); }
  else if(kind>3.5&&kind<4.5) k=SLABS;
  Stuff m; if(grain) m=photo(k,at,gx,gy); else m=loose(k,p,dx,dy,seed); if(grain&&gx.x!=dx.x) m.n.xy=m.n.yx;
  float left=smoothstep(.36,.47,a.g*.34+g.g*.30+f.g*.24+(m.high-.5)*.16+.12);

  if(lath>.5){ m.c*=1.5; float x=fract((wall?p.y:p.x)/.047); if(x>.80){ m.c=vec3(.004); m.hollow=.2; } else m.hollow*=smoothstep(0.,.10,x)*smoothstep(.80,.68,x); m.hollow*=.65; }
  else if(sheet){
    vec3 plaster=m.c*vec3(1.05,.96,.82)*(.62+.5*a.b), c=vTone; float shine1=0.; if(pattern<1.5) damask(c,p,vInk,aa); else printed(c,shine1,p,pattern,vInk,aa);
    // Every strip faded in its own way. Water left brown lines wherever it stood, and mould came after it.
    c=aged(c,.22+.26*a.g)*(.84+.16*hash1(floor(strip)+seed*7.)); float wet=a.b*.62+g.b*.28+f.b*.10, line=0.; for(int i=0;i<3;i++){ float e=wet-.43-.075*float(i); line+=exp(-e*e*26000.)*.8+smoothstep(.030,.0,e)*step(0.,e)*.30; }
    c*=mix(vec3(1.),vec3(.62,.47,.30),min(line,1.)*.8); c*=mix(vec3(1.),vec3(.24,.27,.20),smoothstep(.60,.72,f.r*.55+g.a*.45+smoothstep(1.3,.0,p.y)*.10)*smoothstep(.40,.60,a.a+.1));
    c*=mix(vec3(1.),min(m.c/uStuff[PLASTER].rgb,vec3(1.8)),.42); c*=1.-.55*smoothstep(.0016,.0004,seam);
    vec3 under=aged(mix(vec3(.30,.25,.15),vec3(.17,.20,.14),step(.5,fract(p.x*17.))),.4)*(.7+.5*g.g), core=vec3(.46,.41,.32); under=mix(under,plaster,older);
    float lip=smoothstep(.612,.640,off)*(1.-out1); vec2 go=vec2(dFdx(off),dFdy(off)); vec3 to=cross(PY,N)*go.x+cross(N,PX)*go.y; to*=sign(dot(PX,cross(PY,N))); to/=max(length(to),1e-9);
    c=mix(c*(1.-.25*lip),core,smoothstep(.6375,.640,off)*(1.-out1)); under*=mix(1.,.32,smoothstep(.664,.640,off)); m.c=mix(c,under,out1); m.n.xy*=mix(.45,1.,older); m.hollow=mix(1.-.25*lip,m.hollow,out1*older); m.rough=mix(.74,.95,out1);
    // The paper is wavy, and curls up where it is torn.
    tilt+=(noise4(p*vec2(3.1,1.7)+seed*11.).gb-.5)*.34+(g.gb-.5)*.10+vec2((fract(strip)-.5)*2.*smoothstep(.02,.0,seam)*smoothstep(.45,.6,g.r),0.)*.35; N=normalize(N-to*lip*.75); grow=.10*smoothstep(1.2,0.,p.y)+.05;
  } else if(panel||foot){ // Painted boards below.
    vec3 c=pattern<1.5?vec3(.036,.078,.070):aged(vec3(.50,.45,.34),.3)*.8; float dark=1.;
    if(panel){ float x=p.x/.46; vec2 e=min(vec2(fract(x),1.-fract(x))*.46,vec2(9.)); float inner=min(min(e.x-.055,p.y-.20),.80-p.y), edge=smoothstep(.016,.0,abs(inner)); dark=1.-.6*edge*step(inner,.004); vec2 side=e.x-.055<min(p.y-.20,.80-p.y)?vec2(fract(x)<.5?1.:-1.,0.):vec2(0.,p.y-.20<.80-p.y?1.:-1.); tilt-=side*edge*.8*sign(inner+.001); if(p.y>.875){ c=vec3(.17,.090,.036); tilt.y+=(p.y-.907)*16.; left=max(left,.6); } }
    coated(m,c,left,.36+.2*g.r); m.c*=dark; m.hollow*=dark; if(p.y<.115) tilt.y+=smoothstep(.09,.115,p.y)*1.2; grow=.10+.12*smoothstep(.4,0.,p.y);
  } else if(crown){ dye(m,PLASTER,aged(vec3(.50,.45,.35),.3)*.7,.8); tilt.y-=(top-.027)*22.; m.rough=.85; }
  else if(kind<1.5){ // The varnish is left where nobody walked. Every board bent a little in the wet.
    float x=fract(p.x/.135), e=min(x,1.-x)*.135, h=hash1(id+seed), y=(p.y+hash1(floor(p.x/.135))*2.3)/2.3, ends=min(fract(y),1.-fract(y))*2.3, gap=max(smoothstep(.0042+aa,.0012,e),smoothstep(.004+aa,.001,ends)); vec3 rel=min(m.c/uStuff[WOOD].rgb,vec3(2.4));
    float keep=smoothstep(.34,.56,a.r*.40+g.r*.28+f.r*.14+rim.x*-.05+.16); m.c=mix(m.c*(.85+.35*h),aged(vTone,.25)*rel*mix(vec3(.62),vec3(.95),h),.35+.5*keep); m.rough=mix(.80,.24+.24*g.b,keep); m.hollow*=1.-.92*gap; m.c*=1.-.9*gap; tilt.x+=(x-.5)*.16*(h-.2)+(x<.5?-1.:1.)*smoothstep(.008,.001,e)*.7; tilt+=(vec2(h,fract(h*7.))-.5)*.045;
    vec2 nail=vec2(abs(e-.024),abs(ends-.03)); float head=length(nail); m.c=mix(m.c,vec3(.035,.018,.010),smoothstep(.0055,.0035,head)); m.c*=1.-.45*smoothstep(.03,.0,head)*g.g; sand=smoothstep(.55,.80,a.g*.58+g.g*.30+f.g*.10+(1.-corner)*.16); grow=.07;
  } else if(kind<2.5||kind>5.5){ // Ceilings: old white paint on plaster, with cracks, and rings where water stood above them.
    vec3 c=vTone; if(kind>5.5){ vec2 s=painted(p,size,aa); c=mix(c*(.75+.4*a.r),vec3(.64,.71,.47),s.x); glow=s.y; } c=aged(c,.30)*.78; float wet=a.b*.62+g.b*.28+f.b*.10, line=0.; for(int i=0;i<3;i++){ float e=wet-.46-.06*float(i); line+=exp(-e*e*30000.)*.7+smoothstep(.028,.0,e)*step(0.,e)*.35; }
    float crack=abs(noise4(p*1.1+3.+seed*7.).r+(f.r-.5)*.025-.5), thin=smoothstep(.0050,.0008,crack)*smoothstep(.38,.55,a.r); c*=mix(vec3(1.),vec3(.60,.44,.27),min(line,1.)*.75); m.c=mix(m.c*vec3(1.05,.97,.84),c*mix(vec3(1.),min(m.c/uStuff[PLASTER].rgb,vec3(1.7)),.5),smoothstep(.40,.50,a.g*.3+g.a*.4+f.a*.2+.12)); m.c*=1.-.85*thin; m.hollow*=1.-.7*thin; float near=smoothstep(.690,.742,off); m.c*=1.-.35*near; m.rough=.92; grow=.02;
  } else if(kind<3.5){ // Tiles.
    float splash=step(1.5,pattern), high=mix(1.62,1.50,splash);
    if(p.y>high){ vec3 c=aged(mix(vec3(.34,.50,.55),vec3(.62,.44,.11),splash),.35)*.8; float keep=smoothstep(.42,.45,a.r*.5+g.r*.3+f.r*.12+.08); m.c=mix(m.c*vec3(1.05,.96,.82)*.85,c*mix(vec3(1.),min(m.c/uStuff[PLASTER].rgb,vec3(1.8)),.5),keep); m.rough=.85; grow=.08; if(p.y<high+.012){ m.c=vec3(.42,.40,.33); tilt.y-=.8; m.rough=.3; } }
    else {
      float s=mix(.15,.125,splash); vec2 q=p/s, t=floor(q), u=fract(q), e=min(u,1.-u)*s, c2=abs(u-.5); float h=hash2(t+pattern*17.), edge=min(e.x,e.y), joint=smoothstep(.0030+aa*.6,.0016,edge), band=step(high-s*1.001,p.y)+step(high-s*8.,p.y)*step(p.y,high-s*7.); vec3 c;
      if(splash>.5){ float check=mod(t.x+t.y,2.); c=mix(vTone,vInk,check*.9); if(check<.5&&h>.6){ float r=length(u-.5), o=atan(u.x-.5,u.y-.5); c=mix(c,vec3(.52,.16,.07),smoothstep(aa*9.,-aa*9.,r-.30*(.6+.4*cos(o*4.)))); } }
      else { c=mix(vTone,vInk,min(1.,band)); c=mix(c,mix(vInk,vTone,min(1.,band)),smoothstep(aa*9.,-aa*9.,.86-c2.x-c2.y)); if(band>.5) c=mix(c,vec3(.60,.48,.20),smoothstep(aa*9.,-aa*9.,c2.x+c2.y-.20)); }
      // Glaze: hair cracks, chips at the corners, and a brown film that is thickest above the joints.
      float hair=smoothstep(.016,.002,abs(noise4(p*41.+h*50.).r-.5))*step(.30,fract(h*9.)), film=smoothstep(.34,.72,a.g*.45+g.r*.35+f.g*.15+smoothstep(.02,.0,edge)*.16), chip=step(.985,h+.05*f.r)+smoothstep(.60,.63,f.b*.55+g.b*.35+smoothstep(.010,.0,edge)*.14), gone=min(chip+step(.955,h)*(1.-step(.5,band)),1.);
      c=aged(c,.15)*(.60+.14*h); c*=1.-.40*hair; c=mix(c,vec3(.085,.075,.036),film*.62); vec3 mortar=m.c*vec3(.95,.86,.70)*.55; float glaze=(1.-joint)*(1.-gone); m.c=mix(mortar,c,glaze); m.rough=mix(.95,.09+.42*film,glaze); m.hollow=mix(m.hollow*.8,1.,glaze); m.n.xy*=mix(1.,.05,glaze); tilt=((vec2(hash2(t+3.),hash2(t+9.))-.5)*.09+(step(.5,u)*2.-1.)*vec2(smoothstep(.006,.0,e.x),smoothstep(.006,.0,e.y))*.9)*glaze; grow=.06+.10*smoothstep(.8,0.,p.y);
    }
  } else if(kind<4.5){ // A floor of squares.
    float s=pattern<1.5?.30:.20; vec2 q=p/s; if(pattern>1.5) q=mat2(.7071,.7071,-.7071,.7071)*q; vec2 t=floor(q), u=fract(q), e=min(u,1.-u)*s; float h=hash2(t+3.), edge=min(e.x,e.y), joint=smoothstep(.0032+aa*.6,.0014,edge), worn=smoothstep(.36,.62,a.r*.45+g.r*.30+f.r*.15+.05); vec3 rel=min(m.c/uStuff[SLABS].rgb,vec3(1.8)), c=aged(mix(vTone,vInk,mod(t.x+t.y,2.)),.18)*(.70+.18*h);
    m.c=mix(c*mix(vec3(1.),rel,.35),c*rel*vec3(.80,.76,.68),worn); m.rough=mix(.17+.12*g.g,.62,worn); m.n.xy*=mix(.14,.6,worn); m.hollow=mix(1.,m.hollow,.5*worn); m.c=mix(m.c,vec3(.045,.040,.030),joint*.85); m.rough=mix(m.rough,.95,joint); m.hollow*=1.-.6*joint; tilt=(vec2(hash2(t+31.),hash2(t+19.))-.5)*.05; if(pattern<1.5) tilt+=(step(.5,u)*2.-1.)*vec2(smoothstep(.005,.0,e.x),smoothstep(.005,.0,e.y))*.6; sand=smoothstep(.56,.81,a.g*.58+g.g*.30+f.g*.10+(1.-corner)*.16); grow=.06;
  } else { coated(m,aged(vTone,.3)*.62,left,.38+.2*g.r); grow=.10; }

  m.n=normalize(vec3(m.n.xy*vec2(1.,1.)+tilt,max(m.n.z,.2))); Stuff was=m; vec3 n=N;
  if(grow>.0) sunken(m,metal,p*1.3+seed*20.,dx*1.3,dy*1.3,grow,seed);
  m.n.xy=was.n.xy+(m.n.xy-was.n.xy)*.8; n=normalize(N*m.n.z+leaning(N,vec3(dx,0.),vec3(dy,0.),vec3(m.n.xy,0.)));
  if(sand>.004) laid(m,n,vPos,sand,1.7);
  vec3 color=roomLit(m.c,n,N,vPos,clamp(m.rough,.07,1.),metal,mix(1.,m.hollow,.85),0.,corner)+vec3(.34,.95,.52)*glow*uCharge*.62;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

const thingFragment = /* glsl */ `
${waterGlsl}
${indoorGlsl}
uniform vec3 uTint; uniform float uGlow, uDust, uMood; uniform int uSkin;
varying vec3 vPos, vNor, vColor, vIn; varying vec4 vMat, vOwn;
${grownGlsl}
${STUFF.map((name, i) => `const int IS_${name.toUpperCase()}=${i};`).join(" ")}
${skinGlsl}
void main(){
  vec3 N=normalize(vNor); if(!gl_FrontFacing) N=-N; PX=dFdx(vPos); PY=dFdy(vPos); vec3 o=vOwn.xyz, ox=dFdx(o), oy=dFdy(o), F=abs(cross(ox,oy));
  // Across the grain and along it, on the side that is seen.
  bool end=F.x>max(F.y,F.z), flat1=end||F.y>F.z; vec3 A=flat1?vec3(0.,0.,1.):vec3(0.,1.,0.), L=end?vec3(0.,1.,0.):vec3(1.,0.,0.); vec2 q=vec2(dot(o,A),dot(o,L)), dx=vec2(dot(ox,A),dot(ox,L)), dy=vec2(dot(oy,A),dot(oy,L));
  int is=int(vMat.z+.5); float s=vOwn.w, gloss=vMat.x, through=vMat.w, metal=0., sand=0., lod=max(length(dx),length(dy)), edge=clamp(length(fwidth(N))/max(length(PX)+length(PY),1e-6)*.013,0.,1.); vec3 tone=vColor*uTint; vec2 tilt=vec2(0.);
  vec4 a=noise4(q*2.3+s*40.), b=noise4(q*12.+s*90.), f=noise4(q*53.+s*23.); float light=dot(tone,vec3(.3,.55,.15));
  int k=WOOD; vec2 at=q; float size=1.6;
  if(is==IS_WOOD||is==IS_PAINT) at=plankAt(q*size,.2,s); else { k=is==IS_METAL||is==IS_ENAMEL?RUST:is==IS_CRUST||is==IS_SPONGE||is==IS_FLESH?CRUST:is==IS_CLOTH||is==IS_SAND?SAND:PLASTER; size=is==IS_SPONGE?5.:is==IS_CRUST?3.:is==IS_SAND?1.:2.2; at=q*size+vec2(s*7.,s*3.); }
  Stuff m=photo(k,at,dx*size,dy*size); vec3 rel=min(m.c/uStuff[k].rgb,vec3(2.2));
  if(is==IS_WOOD){ // Varnish that went dull, and came off where hands and feet were.
    float keep=smoothstep(.30,.48,a.r*.38+b.r*.28+f.r*.12+gloss*.20-edge*.09+.06); vec4 fine=noise4(q*vec2(310.,9.)+s*77.); rel*=.84+.32*fine.r; m.c=mix(mix(m.c*1.35,vec3(light)*rel,.45),aged(tone,.12)*.80*rel,keep); m.rough=mix(.82,mix(.52,.17,gloss)+.16*b.g,keep); m.n.xy*=mix(1.,.30,keep); m.hollow=mix(m.hollow,1.,.6*keep); tilt+=(b.gb-.5)*.05;
  }
  else if(is==IS_PAINT){ float keep=smoothstep(.33,.43,a.g*.30+b.g*.30+f.g*.22+(m.high-.5)*.14-edge*.14+.12); coated(m,aged(tone,.14)*(.80+.12*b.r),keep,mix(.60,.30,gloss)+.14*b.b); tilt+=(b.gb-.5)*.05; }
  else if(is==IS_METAL){
    bool brass=tone.r>tone.b*2.2; float eaten=smoothstep(.40,.60,a.r*.42+b.r*.30+f.r*.12+(1.-gloss)*.30-edge*.10+.05);
    if(brass){ m.c=mix(tone*1.12,mix(vec3(.055,.125,.095),vec3(.10,.065,.030),b.g)*rel,eaten*.85); metal=mix(.9,.15,eaten); m.rough=mix(.26,.72,eaten); }
    else { m.c=mix(tone*.8,m.c*vec3(1.6,1.15,.9),eaten); metal=mix(.85,.10,eaten); m.rough=mix(.28,.88,eaten); }
    m.n.xy*=mix(.10,.9,eaten); m.hollow=1.;
  }
  else if(is==IS_CHINA){ // Glaze with hair cracks and a brown film.
    float film=smoothstep(.40,.74,a.g*.45+b.r*.32+f.g*.14+.03), hair=smoothstep(.014,.002,abs(noise4(q*67.+s*31.).r-.5))*step(.45,fract(s*7.))*smoothstep(.0016,.0006,lod); vec3 c=aged(tone,.08)*.86; c*=1.-.35*hair; c=mix(c,vec3(.085,.075,.036)+c*.12,film*.55); m=Stuff(c,vec3(0.,0.,1.),1.,.08+.34*film,.5); tilt=(b.gb-.5)*.03;
  }
  else if(is==IS_ENAMEL){ // White iron: rust wherever something bumped into it, and brown tears below.
    float keep=smoothstep(.36,.42,m.hollow*.12+a.r*.32+b.g*.30+f.r*.20-edge*.10+.12), tear=smoothstep(.52,.72,noise4(vec2(q.x*21.,q.y*1.7)+s*50.).r*.7+a.g*.3)*.55; vec3 c=aged(tone,.10)*.82*(.90+.14*b.r); c=mix(c,vec3(.17,.075,.026),tear); m.c=mix(m.c*vec3(1.35,1.,.80),c,keep)*(1.-.5*smoothstep(0.,.4,keep)*smoothstep(1.,.6,keep)); m.n.xy*=mix(1.1,.05,keep); m.rough=mix(.92,.12+.22*a.b+.3*tear,keep); m.hollow=1.; tilt+=(b.gb-.5)*.02;
  }
  else if(is==IS_CLOTH){ // Threads over and under each other, and what the water left in them.
    vec2 t=q*1150.; float near1=smoothstep(2.2,.7,lod*1150.); vec2 w=vec2(sin(t.x),sin(t.y)); float wet=a.b*.6+b.b*.3+f.b*.1, line=0.; for(int i=0;i<2;i++){ float e=wet-.45-.08*float(i); line+=exp(-e*e*14000.)*.6+smoothstep(.04,.0,e)*step(0.,e)*.3; }
    m.c=aged(tone,.16+.18*a.g)*(.74+.22*b.r+.12*f.r)*mix(vec3(1.),rel,.30)*(1.+.22*w.x*w.y*near1); m.c*=mix(vec3(1.),vec3(.62,.50,.34),min(line,1.)*.7); m.n.xy*=.35; tilt+=vec2(cos(t.x)*w.y,w.x*cos(t.y))*.30*near1+(b.gb-.5)*.22+(a.gb-.5)*.20; m.rough=mix(.95,.55,smoothstep(.4,.7,gloss)); m.hollow=.75+.25*m.hollow;
  }
  else if(is==IS_PAPER){ m.c=aged(tone,.32)*(.62+.25*b.r)*mix(vec3(1.),rel,.35)*(1.-.3*edge*f.r); m.n.xy*=.5; tilt+=(b.gb-.5)*.22+(a.gb-.5)*.16; m.rough=mix(.9,.55,gloss); }
  else if(is==IS_RUBBER){ m.c=aged(tone,.08)*.74*(.86+.2*a.r); m.c=mix(m.c,vec3(.10,.095,.05),smoothstep(.56,.80,a.g*.6+b.g*.4)*.35*uDust); m.n.xy*=.06; m.rough=mix(.45,.17,gloss)+.12*b.r; m.hollow=1.; }
  else if(is==IS_WICKER){ vec2 t=q/.011; float over=mod(floor(t.x)+floor(t.y),2.); vec2 u=fract(t)-.5; float x=over>.5?u.x:u.y, h=1.-3.6*x*x, along=over>.5?q.y:q.x; m.c=aged(tone,.2)*.66*(.55+.7*noise4(vec2(x*9.+t.x,along*60.)).r)*(.35+.65*h); tilt=(over>.5?vec2(x,0.):vec2(0.,x))*1.5; m.n.xy*=.2; m.hollow=.4+.6*h; m.rough=.7; }
  else if(is==IS_SAND) m.c*=vec3(.78,.74,.66);
  else if(is==IS_LEAF){ vec4 v=noise4(vIn.xz*31.+vIn.y*vec2(19.,57.)); m=Stuff(tone*(.50+.8*v.r)*mix(vec3(1.),vec3(1.25,.85,.6),smoothstep(.45,.75,b.g)),vec3(0.,0.,1.),.8+.2*v.g,.42,.5); m.c=mix(m.c,vec3(.26,.25,.20),smoothstep(.66,.72,v.b)*.7); tilt=(v.rg-.5)*.6; }
  else if(is==IS_FLESH){ vec4 v=noise4(q*160.+s*13.); m=Stuff(tone*(.62+.28*b.r+.16*v.r),vec3(0.,0.,1.),1.,mix(.50,.16,gloss)+.10*v.g,.5); tilt=(v.gb-.5)*.24; through=max(through,.18); }
  else if(is==IS_CRUST){ dye(m,CRUST,mix(vec3(light),tone,.78)*.70,.93); m.n.xy*=1.3; m.rough=.9; }
  else if(is==IS_SPONGE){ vec2 h=q/.013; h+=(b.rg-.5)*1.2; vec2 id=floor(h); float hole=smoothstep(.34,.22,length(fract(h)-.5-(vec2(hash2(id),hash2(id+7.))-.5)*.4)+.10*step(.6,hash2(id+3.))); m.c=aged(tone,.04)*(.72+.25*a.r)*mix(vec3(1.),rel,.35)*(1.-.55*hole); m.hollow=1.-.5*hole; m.n.xy*=.9; m.rough=.95; through=max(through,.3); }
  if(uSkin>0){ vec3 c=m.c/.74; float own=uSkin==2?step(.9,vColor.b):1.; gloss=mix(.55,gloss,step(.5,1.-own)); vec3 c0=c; skin(c,gloss,b); if(own>.5){ m.c=c*(uSkin==3?.80:mix(.60,.82,uMood)); m.rough=mix(.62,.20,gloss)+.10*f.r; m.n=vec3(0.,0.,1.); tilt=(f.gb-.5)*.22+(b.gb-.5)*.14; metal=uSkin==3?smoothstep(.6,.9,gloss)*.8:0.; } }
  m.n=normalize(vec3(m.n.xy+tilt,max(m.n.z,.2))); 
  // Dust, and sand on whatever looks up.
  bool living1=is==IS_LEAF||is==IS_FLESH||is==IS_CRUST||is==IS_SAND; if(uDust>.01&&!living1&&through<.5) sunken(m,metal,q*2.+s*30.,dx*2.,dy*2.,uDust*.07,s);
  vec3 n=normalize(N*m.n.z+leaning(N,ox,oy,A*m.n.x+L*m.n.y));
  if(!living1&&uDust>.01){ float up=smoothstep(.45,.95,N.y)*uDust*(1.-.6*through)*(is==IS_CHINA||is==IS_ENAMEL?.62:1.); m.c=mix(m.c,vec3(.17,.145,.10),up*(.16+.30*b.g)); m.rough=mix(m.rough,.9,up*.5); sand=smoothstep(.50,.74,a.g*.42+b.g*.40+f.g*.14)*up; if(sand>.004) laid(m,n,vPos,sand*.95,4.2); }
  vec3 color=roomLit(m.c,n,N,vPos,clamp(m.rough,.07,1.),metal,mix(1.,m.hollow,.8),through,1.)+vColor*uTint*vMat.y*uGlow;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

const box = (name) => `vec4(${PIECES[name].map((v) => v.toFixed(1)).join(",")})`;
const artFragment = /* glsl */ `
${waterGlsl}
${indoorGlsl}
uniform sampler2D uSheet; varying vec3 vPos, vNor; varying vec2 vUv; varying float vGloss;
${grownGlsl}
/** How far a point of the sheet lies inside one of its pictures, in its own pixels. */
float within(vec2 at,vec4 box){ vec2 e=min(at-box.xy,box.xy+box.zw-at); return min(e.x,e.y); }
void main(){
  vec3 N=normalize(vNor); if(!gl_FrontFacing) N=-N; PX=dFdx(vPos); PY=dFdy(vPos); vec3 h=placeInHouse(vPos), M=abs(toHouse(N)); vec2 q=M.y>.5?h.xz:M.x>.5?h.zy:h.xy, dx=dFdx(q), dy=dFdy(q), sheet=vec2(${SHEET[0]}.,${SHEET[1]}.), at=vec2(vUv.x,1.-vUv.y)*sheet; float lod=max(length(dx),length(dy)), gloss=vGloss, sand=0., corner=1.;
  vec4 a=noise4(q*2.1+9.), b=noise4(q*11.+3.), f=noise4(q*61.); vec2 tilt; float rug=max(within(at,${box("rug")}),max(within(at,${box("runner")}),within(at,${box("kidrug")})));
  Stuff m=photo(rug>0.?SAND:PLASTER,q*2.2,dx*2.2,dy*2.2); vec3 rel=min(m.c/uStuff[rug>0.?SAND:PLASTER].rgb,vec3(2.));
  if(rug>0.){ // Knots in rows, trodden flat in the middle, with the colours that are left.
    vec3 c=textureGrad(uSheet,vUv+(noise4(q*170.).rg-.5)*7./sheet,dFdx(vUv),dFdy(vUv)).rgb; vec2 t=q*900.; float near1=smoothstep(2.2,.7,lod*900.), pile=noise4(q*330.).r; vec2 w=vec2(sin(t.x),sin(t.y)); if(rug<1.5+3.*b.r) discard;
    m.c=aged(c,.24+.25*a.g)*(.42+.40*pile+.22*b.r)*mix(vec3(1.),rel,.3)*(1.+.25*w.x*w.y*near1); tilt=(noise4(q*260.).gb-.5)*.7+(b.gb-.5)*.3+vec2(cos(t.x)*w.y,w.x*cos(t.y))*.25*near1; m.n.xy*=.4; m.rough=.96; m.hollow=.55+.45*pile; sand=smoothstep(.55,.80,a.g*.52+b.g*.34+f.g*.12+.02)*.9;
  } else {
    vec3 c=texture2D(uSheet,vUv).rgb; float wet=a.b*.5+b.b*.4+f.b*.1, line=0.; for(int i=0;i<2;i++){ float e=wet-.44-.08*float(i); line+=exp(-e*e*12000.)*.6+smoothstep(.04,.0,e)*step(0.,e)*.3; }
    float hair=smoothstep(.022,.004,abs(noise4(q*83.).r-.5))*smoothstep(.0014,.0005,lod), glass=smoothstep(.2,.4,gloss); c=aged(c,.26)*.74*(1.-.30*hair*glass)*mix(vec3(1.),rel,.25); c*=mix(vec3(1.),vec3(.62,.48,.31),min(line,1.)*.75); float film=smoothstep(.44,.74,a.g*.5+b.r*.4+f.g*.1);
    if(gloss>.97){ c=mix(vec3(.05,.07,.07),vec3(.012,.011,.009),smoothstep(.50,.62,b.r*.6+f.r*.4)); m.rough=.09+.4*film; } else m.rough=mix(.9,.14+.40*film,glass);
    m.c=mix(c,vec3(.10,.095,.055),film*.30*glass); m.n.xy*=mix(.5,.06,glass); tilt=((b.gb-.5)*.20+(a.gb-.5)*.16)*(1.-glass); m.hollow=1.; sand=smoothstep(.55,.80,b.g*.5+a.g*.2+.14)*step(.5,N.y)*.8;
  }
  m.n=normalize(vec3(m.n.xy+tilt,max(m.n.z,.2))); vec3 n=normalize(N*m.n.z+leaning(N,vec3(dx,0.),vec3(dy,0.),vec3(m.n.xy,0.))); if(sand>.004&&N.y>.5) laid(m,n,vPos,sand,2.4);
  gl_FragColor=vec4(submerge(roomLit(m.c,n,N,vPos,clamp(m.rough,.07,1.),0.,m.hollow,.10,corner),vPos),1.);
}`;

/** The water in the small room mirrors the old paper. */
const still = stillFragment(`${indoorGlsl} vec3 onWall(vec3 c,vec3 n,vec3 p){ return roomLit(aged(c,.30)*.88,n,n,p,.92,0.,1.,0.,1.); }`);

const parts = { wall: [wallVertex, wallFragment], art: [artVertex, artFragment], thing: [thingVertex, thingFragment], still: [stillVertex, still] };
/** The realistic twin of a material of the rooms. */
export function realRoom(material) {
  const { uniforms, side, transparent, depthWrite, blending, blendSrc, blendDst, userData } = material;
  const [vertexShader, fragmentShader] = parts[userData.room];
  return new THREE.ShaderMaterial({ uniforms, side, transparent, depthWrite, blending, blendSrc, blendDst, vertexShader, fragmentShader, defines: { REAL: 1 } });
}
