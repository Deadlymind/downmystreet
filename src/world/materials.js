// What houses, streets, sand and loose things are made of.
import * as THREE from "../../vendor/three.module.min.js";
import { fleshFragment } from "../real/flesh.js";
import { solidFragment as realSolid } from "../real/solids.js";
import { leafFragment, leafShadow, twigs } from "../real/twigs.js";
import { floodGlsl, uniformsWith, waterGlsl } from "../render/water.js";
import { movesGlsl, wayOf } from "./moves.js";

export const houseVertex = /* glsl */ `
attribute vec4 aNormal, aInfo, aMore;
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=aNormal.xyz; vUv=uv; vInfo=aInfo; vMore=aMore;
  gl_Position=projectionMatrix*viewMatrix*w;
#ifndef FILM
  // Roofs that fell in long ago: only the evening the sea came still shows them.
  if(aInfo.y>.5&&aInfo.y<1.5&&aMore.w>63.) gl_Position=vec4(2.,2.,2.,1.);
#endif
}`;

/** Which parts of a house the sea has taken. Shared by the picture and the shadow. */
export const goneGlsl = /* glsl */ `
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
float houseSeed(){ return floor(vInfo.x)/1024.; }
float ragged(float x,float s){ float a=noise4(vec2(x*2.1+s*631.,s*97.)).r*4.6, b=noise4(vec2(x*9.+s*211.,3.7+s*41.)).g*1.5; return floor((a+b-3.3)*3.4)/3.4; }
bool roofHole(vec2 p,float s,float decay,out bool wood){
  wood=false; vec2 t=vec2(p.x/.27,p.y/.34); float row=floor(t.y); t.x+=.5*mod(row,2.);
  float worn=noise4(p*2.6+s*173.).r*.74+hash2(vec2(floor(t.x),row)+s*57.)*.26;
  if(worn<1.-decay*.62) return false;
  float rafter=abs(fract(p.x/.74)-.5)*.74, batten=fract(p.y/.34)*.34;
  if(rafter<.05||(batten<.045&&hash2(vec2(row,floor(p.x/1.9))+s)>.3)){ wood=true; return false; }
  return true;
}
bool gone(out bool wood){
  wood=false; float s=houseSeed();
#ifdef FILM
  // The years take a house down from the top.
  float fell=smoothstep(.12,.9,uAge);
  if(vInfo.y<.5){ if(vMore.x<9000.&&vUv.y>mix(vMore.z+3.,vMore.x,fell)+ragged(vUv.x+fract(vInfo.x)*31.,s)*fell) return true; }
  else if(vInfo.y<1.5){ if(vMore.w>63.) return mix(vMore.z+3.,vMore.x,fell)<vMore.z+noise4(vPos.xz*.9+s*31.).r; if(vMore.w>3.5&&vMore.w<4.5&&noise4(vPos.xz*2.3+s*311.+vMore.x*7.).r*.8+noise4(vPos.xz*11.).g*.2<vMore.y) return true; }
  else return uAge>.05&&roofHole(vUv,s,vMore.y*fell,wood);
#else
  if(vInfo.y<.5){ if(vMore.x<9000.&&vUv.y>vMore.x+ragged(vUv.x+fract(vInfo.x)*31.,s)) return true; }
  else if(vInfo.y<1.5){ if(vMore.w>3.5&&vMore.w<4.5&&noise4(vPos.xz*2.3+s*311.+vMore.x*7.).r*.8+noise4(vPos.xz*11.).g*.2<vMore.y) return true; }
  else return roofHole(vUv,s,vMore.y,wood);
#endif
  return false;
}`;

/** Rooms behind windows, colours of walls, church glass. */
export const houseHelpers = /* glsl */ `
const float BRICKS=1., PLASTERED=0.;

vec3 paper(float s,vec2 p){
  float k=floor(s*7.);
  vec3 a=k<1.?vec3(.62,.30,.24):k<2.?vec3(.30,.42,.36):k<3.?vec3(.66,.55,.32):k<4.?vec3(.30,.36,.50):k<5.?vec3(.60,.42,.44):k<6.?vec3(.52,.50,.40):vec3(.40,.28,.36);
  float stripe=smoothstep(.42,.5,abs(fract(p.x*3.2)-.5)), dots=smoothstep(.2,.12,length(fract(p*vec2(2.6,2.6)+vec2(0.,.5*mod(floor(p.x*2.6),2.)))-.5));
  return a*(fract(s*13.)<.5?1.-.28*stripe:.8+.24*dots);
}
vec3 wallpaper(float s,vec2 p){
  vec3 a=paper(s,p); float peel=noise4(p*6.+s*91.).r; a=mix(a,vec3(.34,.32,.27),smoothstep(.55,.68,peel));
  return a*(.75+.35*noise4(p*14.).g);
}

#ifndef FILM
/** Looks through a window into the room behind it. */
vec3 room(vec3 T,vec3 N,vec2 q,vec2 win,float mid,vec2 size,float s){
  vec3 V=normalize(vPos-uCam);
  vec3 v=vec3(dot(V,T),V.y,max(-dot(V,N),.03)); v.xy=mix(v.xy,vec2(1e-3),step(abs(v.xy),vec2(1e-3)));
  float deep=2.8+fract(s*37.)*2.6;
  vec3 o=vec3(q,0.);
  vec3 t=vec3(((v.x>0.?.5:-.5)*size.x-o.x)/v.x,((v.y>0.?size.y:0.)-o.y)/v.y,deep/v.z); t=max(t,vec3(0.));
  float k=min(t.x,min(t.y,t.z)); vec3 h=o+v*k; vec3 n,c=wallpaper(s,k==t.z?h.xy:h.zy);
  if(k==t.z){
    n=vec3(0.,0.,-1.);
    vec2 f=abs(h.xy-vec2((fract(s*71.)-.5)*size.x*.5,1.62))-vec2(.26,.34);
    if(fract(s*5.7)>.45&&max(f.x,f.y)<0.) c=max(f.x,f.y)>-.05?vec3(.42,.28,.10):mix(vec3(.10,.16,.20),vec3(.45,.36,.24),noise4(h.xy*18.+s*9.).r);
    if(fract(s*3.3)>.62){ vec2 g=abs(h.xy-vec2(size.x*.26,1.))-vec2(.42,1.02); if(max(g.x,g.y)<0.) c=vec3(.012); else if(max(g.x,g.y)<.07) c=vec3(.40,.36,.28); }
  } else if(k==t.x){ n=vec3(-sign(v.x),0.,0.); c*=.9; }
  else { float worn=noise4(h.xz*8.5+s*13.).r; n=vec3(0.,v.y>0.?-1.:1.,0.); c=v.y>0.?vec3(.36,.34,.29)*(.6+.5*worn):mix(vec3(.24,.15,.08),vec3(.36,.32,.23),smoothstep(.35,.6,worn)); }
  // The lamp shines through the window and throws its shape on the wall.
  vec3 toLamp=uLampPos-vPos; vec3 lamp=vec3(dot(toLamp,T)+q.x,toLamp.y+q.y,-dot(toLamp,N));
  vec3 sum=c*vec3(.004,.020,.024)*(1.-h.z/deep*.6);
  if(lamp.z<-.05){
    float a=lamp.z/(lamp.z-h.z); vec2 i=mix(lamp.xy,h.xy,a); float blur=.03+.035*h.z;
    vec2 e=smoothstep(win*.5+blur,win*.5-blur,abs(i-vec2(0.,mid)));
    float cross=smoothstep(.0,.04+blur*.3,abs(i.x))*smoothstep(.0,.04+blur*.3,abs(i.y-mid-win.y*.16));
    vec3 l; float d; vec3 P=vPos+V*k; float cone=lampCone(P,l,d);
    vec3 dir=normalize(lamp-h);
    // And the light that bounces around the room.
    vec3 l2; float d2; float cone2=lampCone(vPos,l2,d2);
    sum+=c*uLampColor*(lampFade(d)*cone*e.x*e.y*mix(1.,cross,.8)*(max(dot(n,dir),0.)*.95+.05)+lampFade(d2+2.)*cone2*.055)*lampShadow(vPos+N*.06);
  }
  return sum;
}
#endif

#ifdef FILM
/** Whether the lights still burn in a window at height y: the water takes them floor by floor. */
float burns(float y,float r,float s){
  float left=min(y+.25+r*.8-flood(vPos.xz),7.+fract(s*53.7)*24.-uSea);
  return step(0.,left)*mix(step(.42,hash1(floor(uTime*15.)+floor(r*91.))),1.,step(.6,left));
}
/** Somebody has left the light on: the same room, three hundred years younger. */
vec3 home(vec3 T,vec3 N,vec2 q,vec2 win,float mid,vec2 size,float s,float on,float office){
  vec3 V=normalize(vPos-uCam);
  vec3 v=vec3(dot(V,T),V.y,max(-dot(V,N),.03)); v.xy=mix(v.xy,vec2(1e-3),step(abs(v.xy),vec2(1e-3)));
  float deep=2.8+fract(s*37.)*2.6; vec3 o=vec3(q,0.);
  vec3 t=vec3(((v.x>0.?.5:-.5)*size.x-o.x)/v.x,((v.y>0.?size.y:0.)-o.y)/v.y,deep/v.z); t=max(t,vec3(0.));
  float k=min(t.x,min(t.y,t.z)); vec3 h=o+v*k; vec3 n,c=paper(s,k==t.z?h.xy:h.zy); float shade=1.;
  if(k==t.z){
    n=vec3(0.,0.,-1.);
    vec2 f=abs(h.xy-vec2((fract(s*71.)-.5)*size.x*.5,1.62))-vec2(.26,.34); float m=max(f.x,f.y);
    if(fract(s*5.7)>.45&&m<0.) c=m>-.05?vec3(.34,.20,.08):mix(vec3(.10,.22,.30),vec3(.70,.50,.26),noise4(h.xy*18.+s*9.).r);
    // A shelf, a cupboard, a door to the next room.
    float g=fract(s*3.3); vec2 e=abs(h.xy-vec2(size.x*(g>.5?.24:-.24),.95))-vec2(.44,.95); if(g>.3&&max(e.x,e.y)<0.) c=g>.72?vec3(.50,.44,.34):vec3(.20,.11,.05)*(.7+.6*step(.12,fract(h.y*2.6)))+vec3(.34,.14,.06)*step(.55,hash2(floor(h.xy*vec2(17.,2.6))))*step(.16,fract(h.y*2.6));
  } else if(k==t.x){ n=vec3(-sign(v.x),0.,0.); c*=.9; }
  else if(v.y>0.){ n=vec3(0.,-1.,0.); c=vec3(.66,.62,.54); }
  else { n=vec3(0.,1.,0.); c=vec3(.26,.14,.07)*(.7+.5*step(.06,fract(h.x*3.))); }
  c=mix(c,vec3(.52,.52,.50),office*.8);
  vec3 warm=mix(vec3(1.,.50,.17),vec3(1.,.70,.40),fract(s*7.7)); warm=mix(warm,vec3(.80,.90,1.),office*.55);
  if(fract(s*19.3)>.90&&office<.5) warm=vec3(.24,.42,1.)*(.55+.7*noise4(vec2(uTime*3.1,s*50.)).b);
  vec3 lamp=vec3((fract(s*43.)-.5)*size.x*.3,size.y-.62,min(deep*.45,1.7)), to=lamp-h; float d=length(to);
  vec3 sum=c*warm*on*((max(dot(n,to/d),0.)*.9+.20)/(1.+d*d*.16))*2.5;
  float b=dot(lamp-o,v)/dot(v,v), miss=length(o+v*b-lamp); sum+=warm*on*(smoothstep(.17,.13,miss)*2.6+exp(-miss*5.)*.35)*step(b,k)*(1.-office);
  if(office>.5) sum+=vec3(.9,.95,1.)*on*step(k,t.y+.001)*step(0.,v.y)*step(.62,fract(h.x*.8))*step(.5,fract(h.z*.6))*1.6;
  // Curtains, half drawn or all the way.
  float cur=fract(s*3.91); if(cur<.62&&office<.5){
    float open=cur<.12?.0:mix(.22,.78,fract(s*31.)), edge=abs(q.x)/(win.x*.5), fold=.62+.38*sin(q.x*44.+s*9.+sin(q.y*2.)*.6);
    vec3 cloth=mix(mix(vec3(.80,.66,.44),vec3(.62,.16,.09),step(.5,fract(s*59.))),vec3(.30,.36,.24),step(.72,fract(s*61.)));
    float veil=smoothstep(open-.015,open+.015,edge); sum=mix(sum,cloth*fold*(warm*on*.80+vec3(.020,.026,.040)),veil*.96); shade=1.-veil*.6;
  }
  // The evening in the glass.
  vec3 r=reflect(V,N); float f=.05+.95*pow(1.-clamp(-dot(V,N),0.,1.),5.); return sum*(1.-f*.7)+duskSky(normalize(vec3(r.x,abs(r.y)+.03,r.z)))*f*(.55+.45*shade)+vec3(.004,.006,.010);
}
#endif

vec3 wallColor(float s,out float kind){
  float k=floor(fract(s*17.3)*9.); kind=PLASTERED;
  if(k<1.) return vec3(.70,.65,.53);
  if(k<2.) return vec3(.70,.49,.24);
  if(k<4.){ kind=BRICKS; return fract(s*5.1)<.6?vec3(.48,.19,.12):vec3(.54,.38,.24); }
  if(k<5.) return vec3(.46,.46,.43);
  if(k<6.) return vec3(.67,.37,.31);
  if(k<7.) return vec3(.36,.49,.55);
  if(k<8.) return vec3(.44,.53,.38);
  return vec3(.56,.43,.30);
}

/** Church glass: small leaded panes in old colours, some of them gone. Gives what comes through, and leaves in amount how much the surface still shines. */
vec3 stained(vec2 p,float s,float lod,inout vec3 n,out float amount){
  vec2 k=vec2(p.x+p.y*.62,p.x-p.y*.62)/.30, c=floor(k), f=abs(fract(k)-.5); float h=hash2(c+floor(s*97.)), far=smoothstep(.05,.18,lod);
  vec3 t=h<.27?vec3(.72,.05,.05):h<.54?vec3(.05,.15,.78):h<.72?vec3(.92,.52,.06):h<.84?vec3(.06,.46,.21):h<.92?vec3(.46,.10,.50):vec3(.80,.76,.55);
  t=mix(t,vec3(.42,.24,.34),far*.8); float lead=smoothstep(.37,.45,max(f.x,f.y))*(1.-far);
  float hole=step(.60,hash2(c*1.7+s*31.)*.42+noise4(p*.8+s*71.).r*.58)*(1.-far*.7);
#ifdef FILM
  float young=1.-smoothstep(.1,.7,uAge); hole*=1.-young; vec3 lit=vec3(1.,.66,.34)*young*.62*burns(vPos.y,.5,s);
#else
  vec3 l; float d; float cone=lampCone(vPos,l,d); vec3 lit=uLampColor*lampFade(d)*cone*lampShadow(vPos+n*.06);
#endif
  vec3 glass=t*(lit*1.7+vec3(.010,.030,.034))*(1.-lead*.94); hole*=1.-lead; amount=.4*(1.-hole);
  n=normalize(n+vec3(h-.5,fract(h*7.)-.5,fract(h*13.)-.5)*.13);
  return mix(glass,vec3(.002,.006,.007),hole);
}
bool hand(vec2 p,float a,float reach,float w){ vec2 u=vec2(sin(a),cos(a)); float k=dot(p,u); return k>-.15&&k<reach&&abs(p.x*u.y-p.y*u.x)<w*(1.-.6*max(k,0.)/reach); }`;

const houseFragment = /* glsl */ `
${waterGlsl}
${goneGlsl}
${houseHelpers}

void main(){
  bool wood; if(gone(wood)) discard;
#ifdef FILM
  float old=smoothstep(.04,.9,uAge); vec3 extra=vec3(0.);
#else
  if(indoors(vPos)) discard;
  const float old=1.;
#endif
  float s=houseSeed(), part=fract(vInfo.x);
  vec3 toCam=uCam-vPos; float near=length(toCam);
  // Never let a wall stand between the player and the submarine.
  if(clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4)<hash2(floor(gl_FragCoord.xy))) discard;
  vec3 n=normalize(vNor); bool back=dot(n,toCam)<0.; if(back) n=-n;
  vec3 albedo; float gloss=.04;
  // What lies behind the surface, and how much light the surface itself takes. Every costly function stands only once in here: browsers copy it into each place that calls it.
  vec3 base=vec3(0.); float amount=1.; int pane=0; bool shard=false; vec2 wq=vec2(0.), wwin=vec2(1.), wsize=vec2(1.); float wmid=0., wseed=0., won=0., woffice=0.;
  vec4 grain=noise4(vInfo.y<.5?vUv*vec2(3.1,3.1)+s*400.:vPos.xz*3.1+s*90.);
  vec4 wide=noise4(vInfo.y<.5?vUv*.62+s*777.:vPos.xz*.7);
  float lod=max(length(dFdx(vUv)),length(dFdy(vUv)));
  float silt=0., moss=0.;

  if(vInfo.y<.5){
    float kind; albedo=wallColor(s,kind);
    vec3 T=normalize(vec3(-vNor.z,0.,vNor.x)); if(dot(T,T)<.5) T=vec3(1.,0.,0.);
    float L=vInfo.z, fh=vInfo.w, y=vUv.y, high=vMore.z;
    float flags=vMore.w; bool shaft=flags>127.; flags=mod(flags,128.); bool tower=flags>63.; flags=mod(flags,64.); bool holy=flags>31.; flags=mod(flags,32.); bool gable=flags>15., shop=mod(flags,2.)>.5, front=mod(flags,8.)>3.5;
    float tall=holy?0.:smoothstep(26.,40.,high);
    if(holy){ // Dressed stone, white plaster or brick.
      float k=fract(s*17.3); kind=k<.62?2.:k<.86?PLASTERED:BRICKS; albedo=k<.40?vec3(.60,.55,.43):k<.62?vec3(.54,.41,.29):k<.86?vec3(.74,.71,.62):vec3(.50,.21,.13);
      if(kind>1.5&&!back){ vec2 b=vec2(vUv.x/.78,vUv.y/.37); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float fade=smoothstep(mix(.13,.24,uUnder),mix(.04,.06,uUnder),lod); float joint=max(smoothstep(.045,.015,f.x),smoothstep(.09,.03,f.y)); albedo*=mix(1.,.76+.42*hash2(floor(b)+s*9.),fade); albedo*=1.-joint*.5*fade; n=normalize(n+vec3(0.,joint*.3*fade,0.)); }
    }
    if(kind>.5&&kind<1.5&&!back){
      vec2 b=vec2(vUv.x/.25,vUv.y/.085); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float fade=smoothstep(mix(.034,.10,uUnder),mix(.012,.03,uUnder),lod);
      float joint=max(smoothstep(.10,.03,f.x),smoothstep(.20,.07,f.y));
      albedo*=mix(1.,.72+.5*hash2(floor(b)),fade); albedo=mix(albedo,vec3(.42,.38,.31),joint*.6*fade);
      n=normalize(n+(T*(step(.93,f.x)-joint*.2)+vec3(0.,joint*.22,0.))*fade*.5);
    }
    albedo*=mix(.90+.16*grain.r,.62+.62*grain.r,old); albedo=mix(albedo,albedo*vec3(.75,.72,.66),wide.r*(.25+.55*old));
    vec3 plaster=albedo;
    if(tall>.0) albedo=mix(albedo,vec3(.40,.41,.40)*(.7+.5*grain.g),tall);
    // Plaster has fallen off in sheets.
    if(kind<.5){ float off=smoothstep(.60,.63,wide.r*.8+grain.g*.24+vMore.y*.10)*old; vec2 b=vec2(vUv.x/.25,vUv.y/.085); b.x+=.5*mod(floor(b.y),2.); albedo=mix(albedo,vec3(.36,.17,.11)*(.6+.7*hash2(floor(b))),off*(1.-tall)); n=normalize(n+vec3(0.,1.,0.)*(smoothstep(.55,.60,wide.r*.8+grain.g*.24+vMore.y*.10)*old-off)*.5); }

#ifdef FILM
    // What frost and seaweed have taken since: cornices, plinths, painted bands.
    if(!holy&&!gable&&!back&&tall<.5){
      float blur=max(lod*.8,.004); vec3 light=mix(vec3(.62,.58,.48),plaster*1.4,fract(s*9.1)); float keep=1.-old;
      float eave=smoothstep(.16+blur,.16-blur,abs(y-high+.18)), below=smoothstep(.62,.0,high-.34-y)*step(y,high-.34), lip=smoothstep(.035+blur,.035-blur,abs(y-high+.37));
      albedo=mix(albedo,light,max(eave,lip*.8)*keep); albedo*=1.-.45*below*keep; n=normalize(n+vec3(0.,(eave*.25-lip*.5)*keep,0.));
      if(high>fh*1.7&&fract(s*41.)<.6) albedo=mix(albedo,light,smoothstep(.075+blur,.075-blur,abs(y-fh+.06))*.85*keep);
      if(fract(s*43.)>.3) albedo=mix(albedo,vec3(.23,.22,.21)*(.75+.5*grain.g),smoothstep(.46+blur,.46-blur,y)*keep);
      float corner=min(vUv.x,L-vUv.x); if(kind<1.5&&fract(s*47.)<.35&&L>3.) albedo=mix(albedo,light,smoothstep(mod(floor(y/.34),2.)>.5?.30:.46,.0,corner-.02)*step(corner,mod(floor(y/.34),2.)>.5?.30:.46)*.8*keep);
    }
#endif

    // Windows, counted from the real length and height of this wall.
    float gap=mix(2.25,3.5,fract(s*7.31)); gap=mix(gap,1.7,tall); float count=floor((L-.5)/gap);
    if(front&&count<2.) count=max(count,floor((L-.5)/2.)); // beside a front door there is always a window, if there is room for one
    float ground=step(y,fh); float floorNo=floor(y/fh);
    bool glazed=!back&&!holy&&count>=1.&&y>0.&&(floorNo+1.)*fh<high+.35&&!gable&&lod<.6;
    if(holy&&!back){
      float x=vUv.x-L*.5, blur=max(lod*.8,.004); vec3 stone=plaster*1.3;
      if(gable){ // A round window with eight petals.
        vec2 q=vec2(x,y-(high-L*.5)); float r=min(L*.135,1.75), d=length(q), m=d-r; albedo=mix(albedo,stone,smoothstep(.26+blur,.26-blur,m)*.8);
        if(m<0.){ float a=atan(q.y,q.x)/6.28318*8.; if(m>-.07||abs(d-r*.40)<.05||(d>r*.40&&abs(fract(a)-.5)>.5-.06/max(d,.1))) albedo=stone*.8; else { pane=2; wq=q+7.; wseed=fract(s*3.1); } }
      } else if(tower){
        float r=min(L*.27,1.9), top=high-1., h=min(L*.62,3.4), w=L*.115;
        // Openings for the bells, with wooden slats.
        vec2 q=vec2(abs(x)-L*.19,y-(top-h)); float m=q.y<h-w?max(abs(q.x)-w,-q.y):length(vec2(q.x,q.y-h+w))-w;
        albedo=mix(albedo,stone,smoothstep(.17+blur,.17-blur,m)*.8);
        if(m<0.){ float slat=fract(q.y/.26); albedo=vec3(.13,.11,.085)*(.18+1.4*slat*slat)*(.6+.6*grain.r); n=normalize(n+vec3(0.,slat-.4,0.)*.7); }
        float low=top-h-r*2.-.95; bool face=L>2.6&&high>11.;
        if(abs(x)<.13&&abs(mod(y,5.4)-2.7)<.6&&y>3.&&y<low-.6) albedo=vec3(.006);
        float band=max(step(abs(y-high+.3),.24),step(abs(y-top+h+.28),.13)); if(face) band=max(band,step(abs(y-low),.13));
        float corner=L*.5-abs(x), odd=mod(floor(y/.42),2.); if(L>2.2&&corner<(odd>.5?.34:.58)) albedo=mix(albedo,stone,.6)*(.86+.22*odd);
        albedo=mix(albedo,stone,band*.75); n=normalize(n+vec3(0.,band*.25,0.));
        // The clock stopped when the water came: four minutes past six.
        vec2 c=vec2(-x,y-(top-h-.48-r))/r; float d=length(c);
        if(face&&d<1.){
          float a=atan(c.x,c.y), tick=abs(fract(a/6.28318*12.+.5)-.5)*.5236*d; vec3 ink=vec3(.03,.07,.30);
          // Smooth, without the stones behind it.
          n=normalize(vNor)*(back?-1.:1.); albedo=vec3(.82,.80,.70)*(.72+.4*grain.r); if(d>.92||(d>.70&&d<.86&&tick<.035)) albedo=ink;
          if(hand(c,3.176,.52,.075)||hand(c,.419,.80,.05)||d<.06) albedo=vec3(.02,.03,.08);
#ifdef FILM
          extra=albedo*vec3(1.,.80,.50)*1.3*(1.-old)*burns(vPos.y,.5,s);
#endif
          gloss=.5;
        }
      } else if(shaft){ float band=step(abs(mod(y,6.)-.3),.2); albedo=mix(albedo,stone,band*.7); if(high-y<1.1) albedo=mix(albedo,stone,.6); }
      else {
        float gap=mix(3.1,4.4,fract(s*7.31)), n1=floor((L-.9)/gap);
        if(n1>=1.&&high>2.4){
          float cw=L/n1, col=floor(vUv.x/cw), qx=vUv.x-(col+.5)*cw; bool sharp=fract(s*6.1)<.62; float w=min(cw*.26,mix(.55,.95,fract(s*3.7)));
          float sill=high<4.5?high*.27:clamp(high*.22,1.5,4.2), arch=high*.87-w*(sharp?1.73:1.);
          bool door=high>4.5&&L>6.&&col==floor(hash1(part*77.)*n1)&&hash1(part*31.)<.45; if(door){ w=min(1.15,cw*.3); sill=0.; arch=2.35; }
          float edge=cw*.5-abs(qx); if(high>4.5&&y<high*.80){ float b=smoothstep(.34,.30,edge); albedo*=1.+.22*b; n=normalize(n-T*sign(qx)*b*smoothstep(.18,.28,edge)*1.1); }
          if(arch>sill+.45){
            float m=y<arch?max(abs(qx)-w,sill-y):sharp?max(length(vec2(qx+w,y-arch)),length(vec2(qx-w,y-arch)))-2.*w:length(vec2(qx,y-arch))-w;
            albedo=mix(albedo,stone,smoothstep(.2+blur,.2-blur,m)*.8);
            if(m<0.){
              if(door){ float plank=fract(qx*4.2); albedo=vec3(.26,.13,.07)*(.6+.6*grain.r)*(.7+.3*smoothstep(.04,.12,plank)); if(abs(mod(y,1.1)-.55)<.05) albedo=vec3(.05); if(abs(qx)<.02) albedo=vec3(.01); }
              else if(m>-.06||(w>.62&&abs(qx)<.04)||abs(fract((y-sill)/1.25)-.5)>.475) albedo=stone*.55;
              else { pane=2; wq=vec2(qx,y); wseed=fract(s*3.1+col*.137); }
            }
          }
        }
      }
    }
    if(gable&&!holy&&!back){ // One small window under the roof.
      vec2 q=vec2(vUv.x-L*.5,y-(high-L*.5*.62)); vec2 e=abs(q)-vec2(.36,.42); float m=max(e.x,e.y);
      if(L>4.5&&m<.09){ albedo=vec3(.44,.40,.32); if(m<0.){ pane=1; wq=vec2(q.x,q.y+1.2); wwin=vec2(.72,.84); wmid=1.2; wsize=vec2(3.,2.6); wseed=part; } }
    }
    if(glazed){
      float cw=L/count; float col=floor(vUv.x/cw); vec2 q=vec2(vUv.x-(col+.5)*cw,y-floorNo*fh);
      float w1=hash2(vec2(col,floorNo)+floor(part*997.)), w2=fract(w1*57.3), w3=fract(w1*913.7);
      vec2 win=vec2(min(cw*.62,mix(.95,1.55,fract(s*3.7))),min(fh*.56,mix(1.35,1.75,fract(s*11.3)))); float sill=.86;
      if(tall>.5){ win=vec2(cw*.84,fh*.70); sill=.55; }
      bool door=false;
      if(ground>.5){
        if(shop){ win=vec2(cw*.80,min(2.05,fh*.70)); sill=.42; }
        door=front?col==floor(count*.5):col==floor(hash1(part*77.)*count)&&w3<.85; if(door){ win=vec2(min(1.02,cw*.8),min(2.12,fh*.8)); sill=.0; }
      }
      float mid=sill+win.y*.5; vec2 e=abs(q-vec2(0.,mid))-win*.5; float m=max(e.x,e.y);
      float blur=max(lod*.8,.004);
      // Stone or timber around it.
      float surround=smoothstep(.13+blur,.13-blur,m); vec3 trim=mix(vec3(.62,.58,.48),plaster*1.35,fract(s*9.1));
      albedo=mix(albedo,trim*(.7+.5*grain.g),surround*.85);
      // A sill below, dirt running down from it.
      float drip=smoothstep(win.x*.62,win.x*.3,abs(q.x))*smoothstep(-1.7,0.,q.y-sill)*step(q.y,sill)*smoothstep(.3,.75,noise4(vec2(vUv.x*30.,y*1.7+s*90.)).g);
      albedo=mix(albedo,vec3(.10,.12,.05),drip*.75*old);
#ifdef FILM
      // The lamp over your front door.
      if(front&&door){ vec2 b=abs(q-vec2(0.,win.y+.34))-vec2(.09,.13); float on=(1.-old)*burns(1.6,.9,.9); extra+=vec3(1.,.62,.26)*on*(smoothstep(.02,-.02,max(b.x,b.y))*5.+exp(-length(max(b,0.))*2.6)*.20); }
#endif
      if(m<0.){
        float frame=min(-m,.2); vec2 r=q-vec2(0.,mid);
        bool bar=frame<.055||(!door&&tall<.5&&(abs(r.x)<.028||abs(r.y-win.y*.16)<.024)&&w2>.24);
        float state=w1;
        // The front of your house: one can look into every room, and one window upstairs is still whole.
        if(front&&floorNo<1.5) state=floorNo>.5&&(count>2.5?col>floor(count*.5):col<floor(count*.5))?.70:.3;
#ifndef FILM
        if(front&&door&&uDoor>.5&&!bar) discard;
#endif
#ifdef FILM
        if(uAge<.08+.6*w3){
          vec3 paint=mix(vec3(.74,.72,.66),mix(vec3(.10,.17,.13),vec3(.16,.09,.05),step(.5,fract(s*67.))),step(.62,fract(s*21.)));
          if(door){
            vec3 coat=front?vec3(.035,.10,.36):fract(s*29.)<.34?vec3(.30,.05,.035):fract(s*29.)<.67?vec3(.05,.15,.11):vec3(.26,.15,.07);
            vec2 p=abs(vec2(abs(r.x)-win.x*.23,mod(r.y+win.y*.5,win.y*.5)-win.y*.25))-vec2(win.x*.16,win.y*.17); float panel=max(p.x,p.y);
            albedo=coat*(.8+.3*grain.r)*(1.-.35*smoothstep(.03,.0,abs(panel))); gloss=.45; if(frame<.05) albedo=paint*.9;
            vec2 light=abs(r-vec2(0.,win.y*.5-.24))-vec2(win.x*.34,.12); if(max(light.x,light.y)<0.) extra=vec3(1.,.56,.22)*.9*burns(floorNo*fh+1.5,w2,s);
            if(length(r-vec2(win.x*.36,-.05))<.045) albedo=vec3(.75,.55,.22);
          } else if(bar) albedo=paint*(.85+.2*grain.r);
          else {
            float office=step(.5,tall), life=office>.5?step(.46,hash2(vec2(floorNo,floor(col/5.))+floor(part*997.))*.7+w2*.3):step(shop&&ground>.5?.08:front?0.:flags>1.5?.07:.42,w2);
            pane=3; wq=q; wwin=win; wmid=mid; wsize=vec2(cw,fh); wseed=fract(w1*7.7+part); won=life*burns(floorNo*fh+sill,w2,s)*(shop&&ground>.5?1.35:1.); woffice=office;
          }
          bar=false; door=false; state=9.;
        }
#endif
        if(door){ if(state<.55||front){ float plank=fract(r.x*5.); albedo=(front?mix(vec3(.045,.135,.37),vec3(.24,.19,.13),smoothstep(.50,.74,grain.g)*.6):mix(vec3(.20,.24,.21),vec3(.42,.16,.10),fract(s*29.)))*(.6+.6*grain.r)*(.75+.25*smoothstep(.04,.1,plank)); bar=false; state=9.; } else state=.1; }
        if(bar){ albedo=mix(vec3(.55,.52,.44),vec3(.20,.15,.10),step(.5,fract(s*21.)))*(.55+.7*grain.r); }
        else if(state<.62){ pane=1; wq=q; wwin=win; wmid=mid; wsize=vec2(cw,fh); wseed=fract(w1*7.7+part);
          // Shards still in the frame catch the light.
          float edge=e.x>e.y?r.y:r.x+3.7; float tooth=edge*(3.1+w3*3.)+w1*40.; float tk=floor(tooth); float tall1=hash2(vec2(tk,w1*71.)); float peak=.25+.5*hash2(vec2(tk,w2*31.)); float ft=fract(tooth);
          float reach=.055+tall1*tall1*.42*(ft<peak?ft/peak:(1.-ft)/(1.-peak));
          if(w2>.30&&frame<reach){ shard=true; albedo=vec3(.05,.085,.075); gloss=.55; n=normalize(n+vec3(w2-.5,tall1-.5,w3-.5)*.16); } }
        else if(state<.80){ float pane=noise4(q*vec2(5.,5.)+w1*33.).r; albedo=mix(vec3(.03,.055,.045),vec3(.16,.20,.11),smoothstep(.35,.8,pane+.18*grain.g)); gloss=.85*(1.-pane*.7); n=normalize(n+vec3(w2-.5,w3-.5,w1-.5)*.07); }
        else if(state<.93){ float plank=r.y/.21+r.x*.3*(w2-.5); float k=floor(plank); albedo=vec3(.27,.19,.11)*(.45+.85*hash2(vec2(k,w1*99.)))*(.7+.5*noise4(vec2(q.x*3.,k*7.)).g)*smoothstep(.02,.09,fract(plank)); if(hash2(vec2(k,w1*31.))>.80) albedo=vec3(.008); }
        else if(state<2.){ float slat=fract(r.y/.075); albedo=mix(vec3(.16,.30,.27),vec3(.44,.18,.13),step(.5,fract(s*33.)))*(.35+.65*slat)*(.6+.6*grain.r); }
      }
#ifdef FILM
      if(tall<.5&&!(shop&&ground>.5)&&uAge<.08+.6*w3){
        vec2 r=q-vec2(0.,mid); bool entry=ground>.5&&(front?col==floor(count*.5):col==floor(hash1(part*77.)*count)&&w3<.85);
        // Shutters on some houses, flowers under some windows.
        float wing=abs(r.x)-win.x*.5-.05, leaf=min(win.x*.46,cw*.5-win.x*.5-.10); bool shut=!entry&&high<15.&&fract(s*53.)<.36&&leaf>.2;
        if(shut&&wing>0.&&wing<leaf&&abs(r.y)<win.y*.5+.02){ float edge=min(min(wing,leaf-wing),win.y*.5+.02-abs(r.y)), slat=fract(r.y/.09); vec3 coat=fract(s*59.)<.34?vec3(.07,.17,.13):fract(s*59.)<.67?vec3(.10,.17,.27):vec3(.32,.09,.06); albedo=coat*(edge<.05?1.:.45+.65*slat)*(.8+.3*grain.r); n=normalize(n+vec3(0.,edge<.05?0.:slat-.4,0.)*.5); pane=0; }
        float f=fract(w3*71.3); if(!entry&&f<(front?.85:flags>1.5?.24:0.)){
          float bx=abs(q.x)-win.x*.5-.04, by=q.y-sill, green=noise4(vUv*23.+s*50.).b*.62+noise4(vUv*9.).g*.38;
          if(bx<0.&&by<-.04&&by>-.25){ albedo=mix(vec3(.26,.13,.06),vec3(.30,.29,.26),step(.5,fract(f*31.)))*(.7+.5*grain.r); pane=0; }
          else if(bx<.05&&by>-.12&&by<.24&&green>.40+smoothstep(-.02,.24,by)*.30+smoothstep(-.08,.05,bx)*.2){ vec3 petal=fract(f*57.)<.4?vec3(.62,.05,.06):fract(f*57.)<.7?vec3(.70,.28,.40):vec3(.72,.50,.08); albedo=noise4(vUv*31.+7.).b>.62?petal:vec3(.06,.13,.035)*(.6+.9*green); pane=0; }
        }
      }
#endif
    }
    float foot=smoothstep(2.6,.0,y+grain.r*1.3-.4);
    silt=foot*.75; moss=smoothstep(.50,.80,wide.g*.7+wide.r*.35+.10*vMore.y+smoothstep(high-2.2,high+.2,y)*.16);
#ifdef FILM
    if(vMore.x<9000.&&uAge>.12){ float fell=smoothstep(.12,.9,uAge), edge=mix(vMore.z+3.,vMore.x,fell)+ragged(vUv.x+part*31.,s)*fell-y; float raw=smoothstep(.42,.12,edge);
#else
    if(vMore.x<9000.){ float edge=vMore.x+ragged(vUv.x+part*31.,s)-y; float raw=smoothstep(.42,.12,edge);
#endif
      albedo=mix(albedo,vec3(.50,.30,.22)*(.5+.8*hash2(floor(vUv*vec2(4.,11.)))),raw); }
    if(back){ albedo=wallpaper(fract(s*3.+floorNo*.37),vUv)*.8; if(abs(y-floorNo*fh)<.2) albedo=vec3(.30,.28,.24); silt*=.4; }
    if(pane==1){
      amount=shard?.8:0.;
#ifdef FILM
      base=vec3(.004,.008,.011);
#else
      base=room(T,vNor,wq,wwin,wmid,wsize,wseed)*(shard?.62:1.);
#endif
    } else if(pane==2){ base=stained(wq,wseed,lod,n,amount); albedo=vec3(.012); gloss=.9; }
#ifdef FILM
    else if(pane==3){ base=home(T,vNor,wq,wwin,wmid,wsize,wseed,won,woffice); amount=0.; }
#endif
    else albedo*=mix(.55,1.,smoothstep(-.2,1.3,y));
  } else if(vInfo.y<1.5){
    float scrap=step(3.5,vMore.w)*step(vMore.w,60.);
    albedo=mix(vec3(.17,.16,.15),vec3(.33,.31,.27),fract(s*27.))*(.55+.8*grain.r);
    vec2 g=abs(fract(vPos.xz/vec2(1.1,8.))-.5); albedo*=1.-.35*smoothstep(.47,.495,max(g.x,g.y))*(1.-scrap);
    if(scrap>.5) albedo=mix(vec3(.36,.34,.30),vec3(.26,.16,.09),step(.5,fract(s*8.)))*(.5+.8*grain.r);
    silt=smoothstep(.36,.62,wide.r*.7+grain.r*.3); moss=smoothstep(.48,.72,wide.g)*.9;
  } else if(wood){ albedo=vec3(.25,.16,.09)*(.5+.9*noise4(vUv*vec2(9.,2.)+s*9.).r); moss=.12; }
  else {
    float k=fract(s*19.7); vec3 base=k<.5?vec3(.56,.22,.11):k<.75?vec3(.21,.23,.27):vec3(.35,.21,.13);
    vec2 t=vec2(vUv.x/.27,vUv.y/.34); float row=floor(t.y); t.x+=.5*mod(row,2.); vec2 f=fract(t); float fade=smoothstep(.20,.06,lod);
    float h=hash2(vec2(floor(t.x),row)+s*57.);
    albedo=base*(mix(1.,.55+.8*h,fade))*(.65+.6*grain.r);
    albedo*=mix(1.,smoothstep(.0,.16,f.y)*(.72+.28*smoothstep(.0,.10,min(f.x,1.-f.x))),fade);
    vec3 up=normalize(vec3(-n.x,0.,-n.z)+1e-4); n=normalize(n+up*(.30-.62*f.y)*fade*.55+cross(up,vec3(0.,1.,0.))*(f.x-.5)*fade*.5);
    if(vMore.w>31.){ // A church: green copper, slate or red tiles.
      vec3 cover=k<.38?vec3(.16,.38,.30):k<.72?vec3(.17,.19,.23):vec3(.50,.20,.10); albedo*=cover/base; base=cover;
      if(k<.38){ float seam=abs(fract(vUv.x/.62)-.5); n=normalize(vNor); if(back) n=-n; albedo=base*(.55+.8*grain.r)*(.8+.5*noise4(vUv*vec2(1.3,.3)+s*5.).g); albedo=mix(albedo,vec3(.24,.13,.07)*(.6+.6*grain.g),smoothstep(.50,.72,wide.g)*.7); albedo*=1.-.45*smoothstep(.43,.47,seam)*fade; }
    }
    if(vUv.y>vInfo.w-.22) albedo=base*.8*(.6+.6*grain.g);
    if(back){ albedo=vec3(.16,.11,.07)*(.5+.8*grain.r); }
    silt=smoothstep(.55,.85,wide.r*.72+grain.g*.34)*.8; moss=smoothstep(.44,.72,wide.g*.8+(1.-vUv.y/max(vInfo.w,.1))*.12);
  }
#ifdef FILM
  silt*=old; moss*=old;
  // Wet up to the water, with a line of foam.
  float over=vPos.y-flood(vPos.xz); if(pane==0){ float wet=smoothstep(1.2,.2,over); albedo*=1.-.5*wet; gloss=max(gloss,.5*wet); }
#endif
  if(pane==0){
    vec3 sand=vec3(.44,.38,.26)*(.7+.5*grain.r), weed=mix(vec3(.10,.15,.05),vec3(.20,.17,.06),grain.g)*(.55+.9*grain.r);
    albedo=mix(albedo,weed,clamp(moss,0.,1.)*.80);
    albedo=mix(albedo,sand,clamp(silt*smoothstep(-.15,.55,vNor.y+.45*(1.-step(.5,vInfo.y))),0.,1.)*.88);
    // Barnacles.
    vec2 bp=(vInfo.y<.5?vUv:vPos.xz)*7.; float bn=noise4(bp*.9+s*50.).b; float patchy=smoothstep(.55,.75,noise4(bp*.13+s*20.).r);
    float dot1=smoothstep(.74,.80,bn)*patchy*smoothstep(.09,.02,lod)*old; albedo=mix(albedo,vec3(.72,.68,.56),dot1); n=normalize(n+vec3(grain.g-.5,grain.b-.5,grain.r-.5)*(.06+.16*old+.5*dot1));
  }
  albedo*=amount; gloss*=amount;
#ifdef FILM
  base+=extra; if(over<.6){ float splash=noise4((vInfo.y<.5?vUv:vPos.xz)*vec2(5.,2.)+uTime*.7).b, f=smoothstep(.05+.40*grain.g*splash,.0,over)*(.35+.6*splash)*smoothstep(90.,30.,near)*(vInfo.y<.5?1.:.12); base*=1.-f; albedo=mix(albedo,vec3(.62,.67,.72),f); amount=max(amount,f); }
#endif
  if(amount>.0) base+=shine(albedo,n,vPos,gloss,0.);
  gl_FragColor=vec4(submerge(base,vPos),1.);
}`;

const houseShadow = /* glsl */ `
uniform sampler2D uNoise;
float hash1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 noise4(vec2 p){ return texture2D(uNoise,p/64.); }
${goneGlsl}
void main(){ bool wood; if(gone(wood)) discard; gl_FragColor=vec4(1.); }`;

/** On the evening the sea came everything is three hundred years younger: a second set of shaders, so the dive pays nothing for it. */
const young = (film) => (film ? { FILM: 1 } : {});

export function filmHouses() {
  return new THREE.ShaderMaterial({ uniforms: uniformsWith(), defines: young(true), vertexShader: houseVertex, fragmentShader: houseFragment, side: THREE.DoubleSide });
}

export function houseMaterials() {
  const picture = new THREE.ShaderMaterial({ uniforms: uniformsWith(), vertexShader: houseVertex, fragmentShader: houseFragment, side: THREE.DoubleSide });
  const shadow = new THREE.ShaderMaterial({ uniforms: uniformsWith(), vertexShader: houseVertex, fragmentShader: houseShadow, side: THREE.DoubleSide });
  return { picture, shadow };
}

export function streetMaterial(film = false) {
  return new THREE.ShaderMaterial({
    uniforms: uniformsWith(),
    defines: young(film),
    vertexShader: houseVertex,
    fragmentShader: /* glsl */ `
${waterGlsl}
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
void main(){
#ifdef FILM
  float old=smoothstep(.04,.9,uAge);
#else
  if(indoors(vPos)) discard;
  const float old=1.;
#endif
  vec4 g=noise4(vPos.xz*3.3), w=noise4(vPos.xz*.55), fine=noise4(vPos.xz*13.); vec3 n=vec3(0.,1.,0.); vec3 c; float gloss=.05+.30*(1.-old);
  float half1=vInfo.z*.5, side=abs(vUv.y), lod=max(length(dFdx(vPos.xz)),length(dFdy(vPos.xz)));
  if(vInfo.y<.5){
    c=vec3(.074,.078,.086)*(.6+.9*g.r)*(.8+.4*fine.b);
    float crack=abs(noise4(vPos.xz*1.9+31.).r-.5); c*=1.-.75*smoothstep(.022,.004,crack)*smoothstep(.2,.05,lod)*old;
    float blur=max(lod,.01); float worn=mix(.95,smoothstep(.28,.52,g.g+w.r*.35),old);
    float dash=step(.45,fract(vUv.x/6.6)); float line=vInfo.z>5.4?smoothstep(.075+blur,.075-blur*.2,side)*dash:0.;
    if(vInfo.w>3.5) line=max(line,smoothstep(.08+blur,.08-blur*.2,abs(side-half1*.5))*step(.5,fract(vUv.x/9.)));
    line=max(line,smoothstep(.06+blur,.06-blur*.2,abs(side-half1+.28))*step(1.5,vInfo.w));
    c=mix(c,vec3(.74,.72,.62),line*worn*.9);
  } else if(vInfo.y<1.5){
    vec2 p=vUv/vec2(.62,.62); p.x+=.5*mod(floor(p.y),2.); vec2 f=fract(p); float joint=max(smoothstep(.07,.02,f.x),smoothstep(.07,.02,f.y))*smoothstep(.16,.05,lod);
    c=mix(vec3(.30,.29,.26),vec3(.25,.22,.19),hash2(floor(p)))*(.6+.7*g.r); c*=1.-.6*joint; n=normalize(n+vec3(hash2(floor(p))-.5,0.,hash2(floor(p)+7.)-.5)*.16);
    if(vInfo.w>.5&&abs(side-(half1-2.1)-.09)<.09) c=vec3(.44,.43,.40)*(.7+.5*g.g);
  } else {
    c=vec3(.20,.18,.16)*(.4+1.1*fine.b)*(.6+.7*fine.g); n=normalize(n+vec3(fine.r-.5,0.,fine.b-.5)*.9);
    if(fract(vUv.x/.65)<.38&&side<1.3) c=vec3(.19,.13,.08)*(.6+.7*g.r);
    if(abs(side-.72)<.045){ c=vec3(.40,.20,.10)*(.7+.6*g.g); gloss=.5; n=vec3(0.,1.,0.); }
  }
  float silt=smoothstep(.47,.74,w.r*.62+g.r*.30+w.g*.18)*old; vec3 sand=vec3(.46,.40,.27)*(.68+.55*g.r);
  c=mix(c,sand,silt*.92); gloss*=1.-silt; float moss=smoothstep(.60,.80,w.g)*.55*old; c=mix(c,vec3(.11,.15,.06)*(.6+.8*g.r),moss*(1.-silt));
  n=normalize(n+vec3(g.g-.5,0.,g.b-.5)*(.12+.22*old));
  gl_FragColor=vec4(submerge(shine(c,n,vPos,gloss,0.),vPos),1.);
}`,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
}

export function sandMaterial(film = false) {
  return new THREE.ShaderMaterial({
    uniforms: uniformsWith(),
    defines: young(film),
    vertexShader: /* glsl */ `
varying vec3 vPos, vNor;
#ifdef FILM
attribute vec2 aLand; varying vec2 vLand; uniform float uAge;
#endif
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vNor=normal;
#ifdef FILM
  // Before the sand came there were gardens and pavements.
  vLand=aLand; float old=smoothstep(.1,.9,uAge); w.y=mix(aLand.y>.5?-.35:-.01,w.y,old); vNor=normalize(mix(vec3(0.,1.,0.),vNor,old));
#endif
  vPos=w.xyz; gl_Position=projectionMatrix*viewMatrix*w;
}`,
    fragmentShader: /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor;
#ifdef FILM
varying vec2 vLand;
/** Lawns, pavements and the water that was always there. */
vec3 land(vec2 p,vec4 g,vec4 w,vec4 fine,float lod){
  vec3 v=normalize(uCam-vPos), n=vec3(0.,1.,0.);
  float lake=smoothstep(.42,.58,vLand.y+(w.r-.5)*.25);
  float lawn=smoothstep(.40,.60,vLand.x+(w.r-.5)*.7+(g.r-.5)*.25);
  vec2 b=p/vec2(.6,.9); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float near=smoothstep(.14,.04,lod);
  vec3 stone=vec3(.24,.225,.20)*(.80+.35*g.r)*mix(1.,.86+.28*hash2(floor(b)),near)*(1.-.45*near*max(smoothstep(.06,.02,f.x),smoothstep(.05,.015,f.y)));
  float blade=noise4(p*vec2(41.,41.)).b*.6+noise4(p*vec2(23.,23.)+7.).a*.4; vec3 grass=mix(vec3(.046,.088,.022),vec3(.098,.122,.036),w.g)*(.50+.45*g.r+.40*fine.g+(blade-.5)*1.1*smoothstep(.06,.012,lod)); grass=mix(grass,vec3(.30,.10,.10),step(.80,fine.b)*step(.66,w.b)*smoothstep(.05,.015,lod)*.7);
  vec3 c=mix(stone,grass,lawn); n=normalize(n+vec3(g.g-.5,0.,g.b-.5)*mix(.10,.55,lawn));
  vec3 color=shine(c,n,vPos,.05,0.);
  if(lake>.0){ vec3 m=normalize(vec3(noise4(p*.9+uTime*.10).r-noise4(p*.9+.4+uTime*.10).r,6.,noise4(p*.9-uTime*.08).g-noise4(p*.9+.4-uTime*.08).g)); vec3 r=reflect(-v,m); r.y=abs(r.y)+.01; color=mix(color,mix(vec3(.004,.016,.022),duskSky(normalize(r)),.03+.97*pow(1.-max(dot(v,m),0.),5.)),lake); }
  return color;
}
#endif
void main(){
#ifndef FILM
  if(indoors(vPos)) discard;
#endif
  vec2 p=vPos.xz; vec4 g=noise4(p*3.1), w=noise4(p*.5), fine=noise4(p*15.); vec3 n=normalize(vNor);
  float lod=max(length(dFdx(p)),length(dFdy(p)));
  // Ripples, bent by slow noise.
  float a=p.x*4.6+p.y*2.1+w.r*17.+g.r*2.4; float amount=smoothstep(.09,.02,lod)*(.35+.65*w.g);
  n=normalize(n+vec3(.91,0.,.41)*cos(a)*.30*amount+vec3(g.g-.5,0.,g.b-.5)*.36+vec3(fine.r-.5,0.,fine.b-.5)*.22);
  vec3 c=mix(vec3(.42,.36,.24),vec3(.53,.46,.32),w.r)*(.72+.42*g.r)*(.90+.12*sin(a)*amount);
  c=mix(c,vec3(.15,.17,.08),smoothstep(.62,.80,w.g*.7+g.g*.3)*.7);
  float shell=smoothstep(.83,.87,fine.b)*step(.62,noise4(p*1.7).b)*smoothstep(.05,.015,lod); c=mix(c,vec3(.78,.72,.62),shell);
  float stone=smoothstep(.76,.80,noise4(p*5.3+9.).b)*smoothstep(.55,.7,w.b); c=mix(c,vec3(.17,.16,.14)*(.6+.8*fine.r),stone);
  vec3 color=shine(c,n,vPos,.05,0.);
#ifdef FILM
  if(uAge<.99) color=mix(land(p,g,w,fine,lod),color,smoothstep(.1,.9,uAge));
#endif
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`,
  });
}

/**
 * For everything built from simple shapes: colour and surface are stored in the corners. All of them share one shader.
 * uSort says: drawn many times or once, how it moves, whether it fades between the player and the boat, whether it stands on the ground.
 */
const solidVertex = /* glsl */ `
attribute vec3 aColor; attribute vec4 aMat, iPlace, iShape;
uniform float uTime, uAge, uSea; uniform vec3 uSubPos; uniform vec4 uFlood; uniform ivec4 uSort; uniform sampler2D uNoise;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat; varying float vSeed;
#ifdef REAL
// The place on the thing itself, in metres, for the photos.
varying vec3 vReal, vRealN; flat varying float vTurn;
#endif
#ifdef LEAVES
attribute vec3 aLeaf; varying vec3 vLeaf;
#endif
#ifdef FLESH
attribute vec3 aSkin; varying vec3 vSkin; flat varying float vShoal;
#endif
${movesGlsl}
void main(){
  vec3 p=position, n=normal; vColor=aColor; vMat=aMat; vSeed=0.; vLocal=position; vec4 place=iPlace; bool many=uSort.x>0;
  if(many){ p*=iShape.xyz; n=normalize(n/iShape.xyz); vSeed=iShape.w; }
#ifdef REAL
  vReal=p; vRealN=n;
#endif
#ifdef LEAVES
  vLeaf=aLeaf;
#endif
#ifdef FLESH
  vSkin=aSkin; vShoal=iPlace.w;
#endif
  if(many){
    move(uSort.y,p,n,place,iShape);
    float c=cos(place.w), s=sin(place.w); mat2 r=mat2(c,-s,s,c); p.xz=r*p.xz; n.xz=r*n.xz; p+=place.xyz;
    // Before the sand came the streets were flat.
    if(uSort.w>0) p.y+=(.09-iPlace.y)*(1.-smoothstep(.1,.9,uAge));
  } else { p=(modelMatrix*vec4(p,1.)).xyz; n=normalize(mat3(modelMatrix)*n); }
#ifdef REAL
  vTurn=place.w;
#endif
  vPos=p; vNor=n; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;
const solidFragment = /* glsl */ `
${waterGlsl}
uniform float uGlow; uniform vec3 uTint; uniform ivec4 uSort;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat; varying float vSeed;
void main(){
  if(uSort.x>0&&indoors(vPos)) discard; if(uSort.z>0&&clearOf(vPos,.5,1.7)<hash2(floor(gl_FragCoord.xy))) discard;
  vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n;
#ifdef LEAF
  // Leaves are cut out of small cards: the first and third number are the place on the card.
  if(vMat.y<-.5){ vec2 q=vMat.xz*3.; vec2 id=floor(q); q=fract(q)-.5; float a=hash2(id+floor(vLocal.xz*3.))*6.28, far=smoothstep(8.,60.,length(vPos-uCam)); q=mat2(cos(a),sin(a),-sin(a),cos(a))*q; if(q.x*q.x*mix(26.,7.,far)+q.y*q.y*mix(5.,3.4,far)>1.) discard; }
#endif
  vec4 g=noise4(vLocal.xz*7.+vLocal.y*vec2(5.,3.)+vSeed*91.), w=noise4(vPos.xz*2.+vPos.y*1.3+vSeed*17.);
  vec3 c=vColor*uTint*(.72+.5*g.r); float gloss=vMat.x, glow=vMat.y;
#ifdef LEAF
  if(vMat.y<-.5){ gloss=.12; glow=0.; }
#endif
  // Age: weed and sand on what looks up, rust on metal.
  float grow=vMat.z*(.12+.88*uUnder)*uAge; float moss=smoothstep(.62-.42*grow,.80-.30*grow,w.g*.62+g.r*.3+n.y*.12)*step(.01,grow);
  float silt=smoothstep(.25,.85,n.y*.75+g.g*.5-.18)*grow;
  c=mix(c,vec3(.33,.13,.05)*(.5+.9*g.g),smoothstep(.45,.7,g.r*.6+w.r*.5)*grow*gloss*1.3);
  c=mix(c,vec3(.11,.15,.055)*(.55+.9*g.r),moss*.85); c=mix(c,vec3(.45,.39,.27)*(.7+.5*g.r),silt*.85); gloss*=1.-max(moss,silt);
  n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*(.10+.5*grow*.6));
  vec3 color=shine(c,n,vPos,gloss,vMat.w)+vColor*uTint*glow*uGlow;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

export function solidMaterial({ many = false, move = "", fade = false, side = THREE.FrontSide, ground = false, leaf = false, green = false, timber = false, car = false, flesh = false } = {}) {
  const defines = leaf ? { LEAF: 1 } : {};
  const own = { uGlow: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) }, uTimber: { value: +timber }, uCar: { value: +car }, uSort: { value: [+many, wayOf(move), +fade, +ground] } };
  const vertexShader = solidVertex;
  const picture = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), defines, vertexShader, fragmentShader: solidFragment, side });
  const shadow = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), defines, vertexShader, fragmentShader: "void main(){ gl_FragColor=vec4(1.); }", side });
  if (green) {
    // Plants of that evening have a shape and a shadow of their own in the realistic look.
    const make = (fragmentShader, more) => new THREE.ShaderMaterial({ uniforms: { ...picture.uniforms, ...twigs }, defines: { ...defines, LEAVES: 1, REAL: 1, FILM: 1 }, vertexShader, fragmentShader, side: THREE.DoubleSide, ...more });
    picture.userData.real = () => make(leafFragment, { alphaToCoverage: true });
    picture.userData.sort = () => ({});
    picture.userData.sun = () => make(leafShadow);
  } else if (flesh) picture.userData.real = () => new THREE.ShaderMaterial({ uniforms: picture.uniforms, defines: { REAL: 1, FLESH: 1 }, vertexShader, fragmentShader: fleshFragment, side });
  else picture.userData.real = (made) => new THREE.ShaderMaterial({ uniforms: picture.uniforms, defines: { ...defines, ...made, REAL: 1 }, vertexShader, fragmentShader: realSolid, side });
  return { picture, shadow };
}
