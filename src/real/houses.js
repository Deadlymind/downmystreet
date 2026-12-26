// Houses made of photos: bricks, plaster that comes off in sheets, dressed stone, roof tiles. Openings near the player are real holes.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";
import { goneGlsl, houseHelpers, houseVertex } from "../world/materials.js";
import { grownGlsl, wetGlsl } from "./grown.js";
import { lotGlsl } from "./walls.js";

const vertex = houseVertex.replace("void main(){", "attribute vec4 aLay; flat varying vec4 vLay;\nvoid main(){ vLay=aLay;");

/** Where the windows and doors of a wall are. The same sums stand in openings.js. */
export const openingGlsl = /* glsl */ `
flat varying vec4 vLay;
struct Hole { bool any, door; vec2 q, size; float sill, off, col, storey, cw; };
Hole holeAt(vec2 p,float s){
  Hole h; h.any=false; h.off=9.; float L=vInfo.z, fh=vInfo.w, high=vMore.z, flags=mod(vMore.w,128.); bool holy=mod(flags,64.)>31., gable=mod(flags,32.)>15., shop=mod(flags,2.)>.5;
  if(vInfo.y>.5||holy) return h;
  if(gable){ if(L>4.5){ h.any=true; h.door=false; h.q=vec2(p.x-L*.5,p.y-(high-L*.31)+.42); h.size=vec2(.72,.84); h.sill=0.; h.col=h.storey=0.; h.cw=3.; } }
  else {
    float count=vLay.x, tall=smoothstep(26.,40.,high); h.storey=floor(p.y/fh); if(count<.5||p.y<0.||(h.storey+1.)*fh>=high+.35) return h;
    h.any=true; h.cw=L/count; h.col=floor(p.x/h.cw); h.q=vec2(p.x-(h.col+.5)*h.cw,p.y-h.storey*fh); h.door=h.storey<.5&&abs(h.col-vLay.y)<.5; h.sill=.86;
    h.size=vec2(min(h.cw*.62,mix(.95,1.55,fract(s*3.7))),min(fh*.56,mix(1.35,1.75,fract(s*11.3)))); if(tall>.5){ h.size=vec2(h.cw*.84,fh*.70); h.sill=.55; }
    if(h.storey<.5&&shop){ h.size=vec2(h.cw*.80,min(2.05,fh*.70)); h.sill=.42; }
    if(h.door){ h.size=vec2(min(1.02,h.cw*.8),min(2.12,fh*.8)); h.sill=0.; }
  }
  vec2 e=abs(h.q-vec2(0.,h.sill+h.size.y*.5))-h.size*.5; h.off=max(e.x,e.y); return h;
}
/** Windows near the player are built, so there the wall has a hole. */
bool built(vec3 T,Hole h){ return distance(vPos.xz-T.xz*h.q.x,uNearby.xy)<uNearby.z; }
`;

const fragment = /* glsl */ `
${waterGlsl}
${goneGlsl}
${houseHelpers}
${grownGlsl}
${openingGlsl}
uniform vec4 uCrafted;
#ifdef FILM
${wetGlsl}
${lotGlsl}
#endif
/** Above zero the plaster has come off. */
float lost(vec2 p,float s,float worn){ return noise4(p*.62+s*777.).r*.80+noise4(p*3.1+s*400.).g*.24+noise4(p*12.+s*90.).b*.05+worn*.13-.66; }

void main(){
  bool wood; if(gone(wood)) discard; float s=houseSeed(), part=fract(vInfo.x); vec3 toCam=uCam-vPos, extra=vec3(0.); float near=length(toCam);
#ifdef FILM
  float old=smoothstep(.04,.9,uAge);
#else
  const float old=1.; if(indoors(vPos)) discard;
  if(clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4)<hash2(floor(gl_FragCoord.xy))) discard;
#endif
  vec3 N=normalize(vNor); bool back=dot(N,toCam)<0.; if(back) N=-N;
  vec2 p=vUv, dx=dFdx(p), dy=dFdy(p); float lod=max(length(dx),length(dy)), metal=0., grow=.25, sandy=0., dark=1.; vec3 T,U,n; Stuff m; vec4 wide=noise4(p*.21+s*331.);
  vec3 base=vec3(0.); float amount=1.; bool pane=false; vec3 glass=vec3(0.); float gloss=0.;
  if(vInfo.y<.5){
    float kind; vec3 tone=wallColor(s,kind); tone=mix(vec3(dot(tone,vec3(.34,.50,.16))),tone,mix(.92,.82,old));
    T=normalize(vec3(-vNor.z,0.,vNor.x)); if(dot(T,T)<.5) T=vec3(1.,0.,0.); U=vec3(0.,1.,0.);
    float L=vInfo.z, fh=vInfo.w, y=vUv.y, high=vMore.z, decay=vMore.y, flags=vMore.w; bool shaft=flags>127.; flags=mod(flags,128.); bool tower=flags>63.; flags=mod(flags,64.); bool holy=flags>31.; flags=mod(flags,32.); bool gable=flags>15., shop=mod(flags,2.)>.5;
    float tall=holy?0.:smoothstep(26.,40.,high); vec2 at=p+vec2(floor(part*37.)*5.3,0.);
    Hole h=holeAt(vUv,s); bool open=false; int ka=PLASTER, kb=BRICK; float za=.8, how=1., gain=1., slope1=1., off=-1., zb=1., howB=0.; vec3 ca=tone;
    if(!back&&h.any){ open=built(T,h); if(open&&h.off<0.) discard; }
    if(back){
      // The inside of the house: old paper on plaster.
      float floorNo=floor(y/fh); ca=abs(y-floorNo*fh)<.16?vec3(.12,.10,.08):wallpaper(fract(s*3.+floorNo*.37),vUv); grow=.30;
    } else if(holy){
      float k=fract(s*17.3); kind=k<.62?2.:k<.86?PLASTERED:BRICKS; tone=k<.40?vec3(.40,.36,.28):k<.62?vec3(.36,.27,.19):k<.86?vec3(.62,.59,.51):vec3(.40,.17,.11);
      ca=tone; if(kind>1.5){ ka=STONE; how=.85; } else if(kind>.5){ ka=BRICK; za=1.; how=0.; }
    } else if(tall>.5){ za=.5; ca=vec3(.27,.28,.27); slope1=.6; }
    else if(kind>.5){ ka=BRICK; za=1.; ca=tone*.8; how=.42; gain=1.25; }
    else { off=lost(at,s,decay)+.10*smoothstep(1.1,.0,y)*wide.g+(h.any?.035*smoothstep(.30,.0,h.off):0.)-(1.-old)*2.; za=.72; ca=tone*(.82+.36*wide.r); slope1=1.15; if(fract(s*23.)>.55){ kb=STONE; zb=1.3; howB=.7; } }
#ifdef FILM
    float fell=smoothstep(.12,.9,uAge), raw=vMore.x<9000.&&!back?smoothstep(.55,.10,mix(vMore.z+3.,vMore.x,fell)+ragged(vUv.x+part*31.,s)*fell-y)*step(.12,uAge):0.;
#else
    float raw=vMore.x<9000.&&!back?smoothstep(.55,.10,vMore.x+ragged(vUv.x+part*31.,s)-y):0.;
#endif
    m=Stuff(vec3(0.),vec3(0.,0.,1.),1.,1.,.5);
    if(off<.014){ m=loose(ka,at*za,dx*za,dy*za,s); dye(m,ka,ca,how); m.c*=gain; m.n.xy*=slope1; }
    if(off>0.||raw>.01){
      Stuff u=loose(kb,at*zb,dx*zb,dy*zb,s+.2); dye(u,kb,vec3(.26,.215,.155),howB); u.c*=1.15;
      // The plaster was two fingers thick: it throws a shadow on the bricks, and its edge is pale.
      if(off>0.){ u.hollow*=mix(.30,1.,smoothstep(.0,.05,off)); vec3 l=uLampPos-vPos; vec2 way=vec2(dot(l,T),l.y)/max(dot(l,N),.4); u.c*=mix(1.,.35,smoothstep(.018,-.006,lost(at+clamp(way,-3.,3.)*.022,s,decay))); grow+=.14; }
      m=melt(m,u,max(smoothstep(.0,.010,off),raw)); grow+=raw*.25;
    }
    if(off>-.05){
      float edge=smoothstep(.026,.004,abs(off-.004))*smoothstep(.06,.01,lod); float det=dx.x*dy.y-dx.y*dy.x; if(edge>.01&&abs(det)>1e-12){ vec2 o=vec2(dFdx(off),dFdy(off)), slope=vec2(o.x*dy.y-o.y*dx.y,o.y*dx.x-o.x*dy.x)/det; m.n=normalize(m.n+vec3(-slope*.9*edge,0.)*min(1.,1.6/max(length(slope),.4))); m.c=mix(m.c,uStuff[PLASTER].rgb*1.25,edge*.35); }
    }
    if(holy&&!back){
      // Openings of churches, and their clock.
      float x=vUv.x-L*.5, blur=max(lod*.8,.004); vec3 stone=tone*1.35; float wq=0.; vec2 q0=vec2(0.); float seed=0.;
      if(gable){ vec2 q=vec2(x,y-(high-L*.5)); float r=min(L*.135,1.75), d=length(q), e=d-r; dye(m,PLASTER,stone,smoothstep(.26+blur,.26-blur,e)*.8);
        if(e<0.){ float a=atan(q.y,q.x)/6.28318*8.; if(e>-.07||abs(d-r*.40)<.05||(d>r*.40&&abs(fract(a)-.5)>.5-.06/max(d,.1))) m.c=stone*.6; else { pane=true; q0=q+7.; seed=fract(s*3.1); } } }
      else if(tower){
        float r=min(L*.27,1.9), top=high-1., hh=min(L*.62,3.4), w=L*.115; vec2 q=vec2(abs(x)-L*.19,y-(top-hh)); float e=q.y<hh-w?max(abs(q.x)-w,-q.y):length(vec2(q.x,q.y-hh+w))-w; dye(m,STONE,stone*.8,smoothstep(.17+blur,.17-blur,e)*.7);
        if(e<0.){ float slat=fract(q.y/.26); m.c=vec3(.06,.05,.04)*(.18+1.4*slat*slat); m.n=normalize(vec3(0.,slat-.4,1.)); }
        float low=top-hh-r*2.-.95; bool face=L>2.6&&high>11.; if(abs(x)<.13&&abs(mod(y,5.4)-2.7)<.6&&y>3.&&y<low-.6) m.c=vec3(.004);
        float band=max(step(abs(y-high+.3),.24),step(abs(y-top+hh+.28),.13)); if(face) band=max(band,step(abs(y-low),.13)); m.c=mix(m.c,stone*.8,band*.5); m.n=normalize(m.n+vec3(0.,band*.25,0.));
        vec2 c=vec2(-x,y-(top-hh-.48-r))/r; float d=length(c); if(face&&d<1.){ float a=atan(c.x,c.y), tick=abs(fract(a/6.28318*12.+.5)-.5)*.5236*d; vec3 ink=vec3(.02,.05,.20); m.n=vec3(0.,0.,1.); m.c=vec3(.60,.57,.48)*(.72+.4*wide.r); if(d>.92||(d>.70&&d<.86&&tick<.035)) m.c=ink; if(hand(c,3.176,.52,.075)||hand(c,.419,.80,.05)||d<.06) m.c=vec3(.02,.03,.08); m.rough=.4;
#ifdef FILM
          extra=m.c*vec3(1.,.80,.50)*1.6*(1.-old)*burns(vPos.y,.5,s);
#endif
        }
      } else if(!shaft){
        float gap=mix(3.1,4.4,fract(s*7.31)), n1=floor((L-.9)/gap);
        if(n1>=1.&&high>2.4){
          float cw=L/n1, col=floor(vUv.x/cw), qx=vUv.x-(col+.5)*cw; bool sharp=fract(s*6.1)<.62; float w=min(cw*.26,mix(.55,.95,fract(s*3.7))), sill=high<4.5?high*.27:clamp(high*.22,1.5,4.2), arch=high*.87-w*(sharp?1.73:1.);
          bool door=high>4.5&&L>6.&&col==floor(hash1(part*77.)*n1)&&hash1(part*31.)<.45; if(door){ w=min(1.15,cw*.3); sill=0.; arch=2.35; }
          if(arch>sill+.45){ float e=y<arch?max(abs(qx)-w,sill-y):sharp?max(length(vec2(qx+w,y-arch)),length(vec2(qx-w,y-arch)))-2.*w:length(vec2(qx,y-arch))-w; m.c=mix(m.c,stone*.9,smoothstep(.2+blur,.2-blur,e)*.6);
            if(e<0.){ if(door){ float plank=fract(qx/.19); m.c=vec3(.085,.060,.040)*(.6+.8*noise4(vec2(qx*31.,y*1.7)).r)*smoothstep(.0,.07,min(plank,1.-plank)); if(abs(qx)<.02) m.c*=.1; } else if(e>-.06||(w>.62&&abs(qx)<.04)||abs(fract((y-sill)/1.25)-.5)>.475) m.c=stone*.45; else { pane=true; q0=vec2(qx,y); seed=fract(s*3.1+col*.137); } } }
        }
      }
      if(pane){ vec3 k=N; float a1; glass=stained(q0,seed,lod,k,a1); m.n=vec3(0.,0.,1.); m.c=vec3(.012); m.rough=.2; amount=a1; }
    }
#ifdef FILM
    if(!back&&!holy&&!gable&&tall<.5&&near>40.&&vMore.x>0.){
      float far1=smoothstep(40.,48.,distance(vPos.xz,uCam.xz)), y1=high-y, blur1=max(lod,.01), ledge=smoothstep(.34+blur1,.34-blur1,y1)*step(-.4,y1), under1=smoothstep(.62,.34,y1)*step(.34,y1); vec3 stone1=mix(vec3(.31,.285,.235),tone*1.05,fract(s*9.1)*.7);
      if(high>fh*1.7&&fract(s*41.)<.6&&!shop) ledge=max(ledge,smoothstep(.075+blur1,.075-blur1,abs(y-fh+.06))); if(fract(s*43.)>.3&&!shop) ledge=max(ledge,smoothstep(.46+blur1,.46-blur1,y)); m.c=mix(m.c*(1.-.45*under1*far1),stone1*(.72+.5*wide.r),ledge*far1);
    }
    if(h.any&&!back&&!open){
      // Far away a painted window is enough: a pale frame, glass, and the light somebody has left on.
      float blur=max(lod*.8,.004), frame=smoothstep(.12+blur,.12-blur,h.off), in1=smoothstep(blur,-blur,h.off), w1=lot(part,h.col,h.storey,1u), w2=lot(part,h.col,h.storey,2u), rs=fract(w1*7.7+part), shop1=shop&&h.storey<.5?1.:0., office=step(.5,tall); vec2 r=h.q-vec2(0.,h.sill+h.size.y*.5);
      float bar=max(smoothstep(-.07-blur,-.07+blur,h.off),max(smoothstep(.03+blur,.03-blur,abs(r.x)),smoothstep(.026+blur,.026-blur,abs(r.y-h.size.y*.16)))); if(h.door) bar=1.;
      float life=office>.5?step(.46,lot(part,floor(h.col/5.),h.storey,3u)*.7+w2*.3):step(shop1>.5?.08:mod(flags,8.)>3.5?0.:mod(flags,4.)>1.5?.07:.42,w2), on=life*burns(vPos.y-h.q.y+h.sill,.02+.98*w2,s)*(1.-old);
      vec3 warm=mix(mix(vec3(1.,.50,.17),vec3(1.,.68,.38),fract(rs*7.7)),vec3(.80,.90,1.),office*.55); if(fract(rs*19.3)>.92&&office<.5) warm=vec3(.24,.42,1.)*(.55+.7*noise4(vec2(uTime*3.1,rs*50.)).b); float cur=fract(w1*31.7), wide1=cur<.14?.06:mix(.25,.8,fract(w1*77.)), veil=cur<.66&&office<.5&&shop1<.5?smoothstep(wide1-.05,wide1+.05,abs(r.x)/(h.size.x*.5)):0.;
      m.c=mix(m.c,mix(vec3(.60,.57,.49),tone*1.3,fract(s*9.1)*.7)*(.7+.5*wide.g),frame*(1.-in1)*.85); vec3 wood1=h.door?(fract(s*29.)<.34?vec3(.16,.028,.02):fract(s*29.)<.67?vec3(.028,.085,.062):vec3(.13,.075,.035)):mix(vec3(.52,.50,.45),mix(vec3(.05,.085,.065),vec3(.085,.048,.027),step(.5,fract(s*67.))),step(.62,fract(s*21.)));
      m.c=mix(m.c,mix(vec3(.006,.008,.010),wood1,bar),in1); m.rough=mix(m.rough,mix(.06,.6,bar),in1); m.hollow=mix(m.hollow,1.,in1); m.n=mix(m.n,vec3((w2-.5)*.03,(w1-.5)*.03,1.),in1);
      extra+=warm*on*in1*(1.-bar)*mix(1.15+.6*smoothstep(-.5,.5,r.y),.55,veil)*(shop1>.5?1.5:1.)*(.75+.5*hash2(floor(r*vec2(3.,2.)+w1*50.)));
    }
#else
    if(h.any&&!back&&!open){
      // Far away a dark opening with a pale frame is enough.
      float blur=max(lod*.8,.004), frame=smoothstep(.12+blur,.12-blur,h.off); m.c=mix(m.c,m.c*.7+vec3(.10,.095,.08),frame*.6); vec2 r=h.q-vec2(0.,h.sill+h.size.y*.5); float in1=smoothstep(blur,-blur,h.off), bar=max(smoothstep(-.07-blur,-.07+blur,h.off),max(smoothstep(.03+blur,.03-blur,abs(r.x)),smoothstep(.026+blur,.026-blur,abs(r.y-h.size.y*.16))));
      vec3 hole=mix(vec3(.004,.005,.005),h.door?vec3(.07,.05,.035):vec3(.12,.105,.085),h.door?.8:bar*step(.3,hash2(vec2(h.col,h.storey)+floor(part*997.)))); m.c=mix(m.c,hole,in1); m.hollow=mix(m.hollow,.4,in1); m.n=mix(m.n,vec3(0.,0.,1.),in1); grow*=1.-in1;
    }
#endif
    // Rain, rust and weed ran down from every sill, and the foot of a wall is always the dirtiest.
    if(h.any&&!back){ float drip=smoothstep(h.size.x*.64,h.size.x*.30,abs(h.q.x))*smoothstep(-1.9,-.05,h.q.y-h.sill)*step(h.q.y,h.sill)*smoothstep(.32,.70,noise4(vec2(vUv.x*24.,y*1.3+s*90.)).g); m.c*=1.-mix(.16,.55,old)*drip; grow+=.10*drip; }
    float foot=smoothstep(2.4,.0,y+wide.b), top1=smoothstep(1.6,.0,high-y); m.c*=1.-mix(.18,.35,old)*foot-mix(.10,.22,old)*top1*noise4(vec2(vUv.x*3.,y*.4)).r; grow+=.20*foot+.16*top1+.18*(wide.g-.4)+decay*.10; sandy=foot*.35;
  } else if(vInfo.y<1.5){
    p=vPos.xz; dx=dFdx(p); dy=dFdy(p); T=vec3(1.,0.,0.); U=vec3(0.,0.,-1.); vec2 q=vec2(p.x,-p.y); m=loose(PLASTER,q*.6,dx*vec2(.6,-.6),dy*vec2(.6,-.6),s); dye(m,PLASTER,mix(vec3(.11,.105,.10),vec3(.22,.205,.18),fract(s*27.)),1.); if(N.y<0.) U=-U; grow=.42; sandy=.42;
  } else {
    U=normalize(vec3(0.,1.,0.)-vNor*vNor.y+vec3(0.,1e-4,0.)); T=normalize(cross(U,normalize(vNor))); if(back) T=-T;
    if(wood&&distance(vPos.xz,uCrafted.xy)<uCrafted.z) discard; bool planks=wood||back; float z1=planks?.9:1.12; vec2 q=(planks?p.yx:p)*z1+vec2(planks?0.:floor(s*61.)*.25,0.);
    m=photo(planks?WOOD:TILES,q,(planks?dx.yx:dx)*z1,(planks?dy.yx:dy)*z1);
    if(planks) m.c*=wood?.7:.45;
    else {
      float k=fract(s*19.7); vec3 clay=k<.5?vec3(.30,.135,.075):k<.75?vec3(.125,.13,.14):vec3(.19,.125,.085); if(vMore.w>31.) clay=k<.38?vec3(.10,.21,.165):k<.72?vec3(.10,.11,.13):vec3(.27,.12,.07);
      dye(m,TILES,clay,k<.5&&vMore.w<31.?.55:.86); m.c*=.70+.6*wide.r; m.n.xy*=1.35; m.hollow*=m.hollow;
      if(vUv.y>vInfo.w-.16) m.hollow=1.;
    }
    grow=.34+.25*(wide.g-.3)+.10*(1.-vUv.y/max(vInfo.w,.1)); sandy=.16+.25*wide.b;
  }
#ifdef FILM
  n=turned(m.n,T,U,N,1.15); amount*=wetted(m,n,vPos,near,extra,glass,pane);
#else
  float grew=near>90.?0.:1.; if(grew>.5&&!pane) sunken(m,metal,p+s*50.,dx,dy,clamp(grow,0.,1.),s);
  n=turned(m.n,T,U,N,1.25); if(!pane) silted(m,n,N,sandy);
#endif
  m.hollow=mix(1.,m.hollow,.85);
  base=lit(m.c*amount,n,N,vPos,pane?.15:m.rough,metal,m.hollow,0.); if(pane) base+=glass; base+=extra;
  gl_FragColor=vec4(submerge(base,vPos),1.);
}`;

const shadow = /* glsl */ `
uniform sampler2D uNoise; uniform vec4 uNearby; uniform float uAge;
float hash1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 noise4(vec2 p){ return texture2D(uNoise,p/64.); }
${goneGlsl}
${openingGlsl}
void main(){ bool wood; if(gone(wood)) discard; if(vInfo.y<.5){ Hole h=holeAt(vUv,houseSeed()); if(h.any&&h.off<0.&&built(normalize(vec3(-vNor.z,0.,vNor.x)),h)) discard; } gl_FragColor=vec4(1.); }`;

export const crafted = { value: new THREE.Vector4(0, 0, 0, 0) };

/** With `film` they are three hundred years younger. */
export function realHouses(film = false) {
  const make = (fragmentShader) => new THREE.ShaderMaterial({ uniforms: uniformsWith({ uCrafted: crafted }), defines: { REAL: 1, ...(film && { FILM: 1 }) }, vertexShader: vertex, fragmentShader, side: THREE.DoubleSide });
  return { picture: make(fragment), shadow: make(shadow) };
}
