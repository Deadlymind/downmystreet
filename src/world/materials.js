// What houses, streets, sand and loose things are made of.
import * as THREE from "../../vendor/three.module.min.js";
import { uniformsWith, waterGlsl } from "../render/water.js";

const houseVertex = /* glsl */ `
attribute vec4 aNormal, aInfo, aMore;
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
void main(){
  vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=aNormal.xyz; vUv=uv; vInfo=aInfo; vMore=aMore;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

/** Which parts of a house the sea has taken. Shared by the picture and the shadow. */
const goneGlsl = /* glsl */ `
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
  if(vInfo.y<.5){ if(vMore.x<9000.&&vUv.y>vMore.x+ragged(vUv.x+fract(vInfo.x)*31.,s)) return true; }
  else if(vInfo.y<1.5){ if(vMore.w>3.5&&vMore.w<4.5&&noise4(vPos.xz*2.3+s*311.+vMore.x*7.).r*.8+noise4(vPos.xz*11.).g*.2<vMore.y) return true; }
  else return roofHole(vUv,s,vMore.y,wood);
  return false;
}`;

const houseFragment = /* glsl */ `
${waterGlsl}
${goneGlsl}
const float BRICK=1., PLASTER=0.;

vec3 wallpaper(float s,vec2 p){
  float k=floor(s*7.);
  vec3 a=k<1.?vec3(.62,.30,.24):k<2.?vec3(.30,.42,.36):k<3.?vec3(.66,.55,.32):k<4.?vec3(.30,.36,.50):k<5.?vec3(.60,.42,.44):k<6.?vec3(.52,.50,.40):vec3(.40,.28,.36);
  float stripe=smoothstep(.42,.5,abs(fract(p.x*3.2)-.5)), dots=smoothstep(.2,.12,length(fract(p*vec2(2.6,2.6)+vec2(0.,.5*mod(floor(p.x*2.6),2.)))-.5));
  a*=fract(s*13.)<.5?1.-.28*stripe:.8+.24*dots;
  float peel=noise4(p*6.+s*91.).r; a=mix(a,vec3(.34,.32,.27),smoothstep(.55,.68,peel));
  return a*(.75+.35*noise4(p*14.).g);
}

/** Looks through a window into the room behind it. */
vec3 room(vec3 T,vec3 N,vec2 q,vec2 win,float mid,vec2 size,float s){
  vec3 V=normalize(vPos-uCam);
  vec3 v=vec3(dot(V,T),V.y,max(-dot(V,N),.03)); v.xy=mix(v.xy,vec2(1e-3),step(abs(v.xy),vec2(1e-3)));
  float deep=2.8+fract(s*37.)*2.6;
  vec3 o=vec3(q,0.);
  vec3 t=vec3(((v.x>0.?.5:-.5)*size.x-o.x)/v.x,((v.y>0.?size.y:0.)-o.y)/v.y,deep/v.z); t=max(t,vec3(0.));
  float k=min(t.x,min(t.y,t.z)); vec3 h=o+v*k; vec3 n,c;
  if(k==t.z){
    n=vec3(0.,0.,-1.); c=wallpaper(s,h.xy);
    vec2 f=abs(h.xy-vec2((fract(s*71.)-.5)*size.x*.5,1.62))-vec2(.26,.34);
    if(fract(s*5.7)>.45&&max(f.x,f.y)<0.) c=max(f.x,f.y)>-.05?vec3(.42,.28,.10):mix(vec3(.10,.16,.20),vec3(.45,.36,.24),noise4(h.xy*18.+s*9.).r);
    if(fract(s*3.3)>.62){ vec2 g=abs(h.xy-vec2(size.x*.26,1.))-vec2(.42,1.02); if(max(g.x,g.y)<0.) c=vec3(.012); else if(max(g.x,g.y)<.07) c=vec3(.40,.36,.28); }
  } else if(k==t.x){ n=vec3(-sign(v.x),0.,0.); c=wallpaper(s,h.zy)*.9; }
  else if(v.y>0.){ n=vec3(0.,-1.,0.); c=vec3(.36,.34,.29)*(.6+.5*noise4(h.xz*9.+s*7.).r); }
  else { n=vec3(0.,1.,0.); c=mix(vec3(.24,.15,.08),vec3(.36,.32,.23),smoothstep(.35,.6,noise4(h.xz*8.+s*19.).r)); }
  // The lamp shines through the window and throws its shape on the wall.
  vec3 toLamp=uLampPos-vPos; vec3 lamp=vec3(dot(toLamp,T)+q.x,toLamp.y+q.y,-dot(toLamp,N));
  vec3 sum=c*vec3(.004,.020,.024)*(1.-h.z/deep*.6);
  if(lamp.z<-.05){
    float a=lamp.z/(lamp.z-h.z); vec2 i=mix(lamp.xy,h.xy,a); float blur=.03+.035*h.z;
    vec2 e=smoothstep(win*.5+blur,win*.5-blur,abs(i-vec2(0.,mid)));
    float cross=smoothstep(.0,.04+blur*.3,abs(i.x))*smoothstep(.0,.04+blur*.3,abs(i.y-mid-win.y*.16));
    vec3 l; float d; vec3 P=vPos+V*k; float cone=lampCone(P,l,d);
    vec3 dir=normalize(lamp-h);
    sum+=c*uLampColor*lampFade(d)*cone*e.x*e.y*mix(1.,cross,.8)*(max(dot(n,dir),0.)*.95+.05)*lampShadow(vPos+N*.06);
    // Light that bounces around the room.
    vec3 l2; float d2; float cone2=lampCone(vPos,l2,d2);
    sum+=c*uLampColor*lampFade(d2+2.)*cone2*.055*lampShadow(vPos+N*.06);
  }
  return sum;
}

vec3 wallColor(float s,out float kind){
  float k=floor(fract(s*17.3)*9.); kind=PLASTER;
  if(k<1.) return vec3(.70,.65,.53);
  if(k<2.) return vec3(.70,.49,.24);
  if(k<4.){ kind=BRICK; return fract(s*5.1)<.6?vec3(.48,.19,.12):vec3(.54,.38,.24); }
  if(k<5.) return vec3(.46,.46,.43);
  if(k<6.) return vec3(.67,.37,.31);
  if(k<7.) return vec3(.36,.49,.55);
  if(k<8.) return vec3(.44,.53,.38);
  return vec3(.56,.43,.30);
}

/** Church glass: small leaded panes in old colours, some of them gone. */
vec3 stained(vec2 p,float s,vec3 n,float lod){
  vec2 k=vec2(p.x+p.y*.62,p.x-p.y*.62)/.30, c=floor(k), f=abs(fract(k)-.5); float h=hash2(c+floor(s*97.)), far=smoothstep(.05,.18,lod);
  vec3 t=h<.27?vec3(.72,.05,.05):h<.54?vec3(.05,.15,.78):h<.72?vec3(.92,.52,.06):h<.84?vec3(.06,.46,.21):h<.92?vec3(.46,.10,.50):vec3(.80,.76,.55);
  t=mix(t,vec3(.42,.24,.34),far*.8); float lead=smoothstep(.37,.45,max(f.x,f.y))*(1.-far);
  float hole=step(.60,hash2(c*1.7+s*31.)*.42+noise4(p*.8+s*71.).r*.58)*(1.-far*.7);
  vec3 l; float d; float cone=lampCone(vPos,l,d); vec3 lit=uLampColor*lampFade(d)*cone*lampShadow(vPos+n*.06);
  vec3 glass=t*(lit*1.7+vec3(.010,.030,.034))*(1.-lead*.94);
  glass+=shine(vec3(.012),normalize(n+vec3(h-.5,fract(h*7.)-.5,fract(h*13.)-.5)*.13),vPos,.9,0.)*.4;
  return mix(glass,vec3(.002,.006,.007),hole*(1.-lead));
}
bool hand(vec2 p,float a,float reach,float w){ vec2 u=vec2(sin(a),cos(a)); float k=dot(p,u); return k>-.15&&k<reach&&abs(p.x*u.y-p.y*u.x)<w*(1.-.6*max(k,0.)/reach); }

void main(){
  bool wood; if(gone(wood)) discard;
  float s=houseSeed(), part=fract(vInfo.x);
  vec3 toCam=uCam-vPos; float near=length(toCam);
  // Never let a wall stand between the player and the submarine.
  if(clearOf(vPos,.9+uPeek*2.6,2.6+uPeek*4.4)<hash2(floor(gl_FragCoord.xy))) discard;
  vec3 n=normalize(vNor); bool back=dot(n,toCam)<0.; if(back) n=-n;
  vec3 albedo,color; float gloss=.04, through=0.;
  vec4 grain=noise4(vInfo.y<.5?vUv*vec2(3.1,3.1)+s*400.:vPos.xz*3.1+s*90.);
  vec4 wide=noise4(vInfo.y<.5?vUv*.62+s*777.:vPos.xz*.7);
  float lod=max(length(dFdx(vUv)),length(dFdy(vUv)));
  float silt=0., moss=0.; bool done=false;

  if(vInfo.y<.5){
    float kind; albedo=wallColor(s,kind);
    vec3 T=normalize(vec3(-vNor.z,0.,vNor.x)); if(dot(T,T)<.5) T=vec3(1.,0.,0.);
    float L=vInfo.z, fh=vInfo.w, y=vUv.y, high=vMore.z;
    float flags=vMore.w; bool shaft=flags>127.; flags=mod(flags,128.); bool tower=flags>63.; flags=mod(flags,64.); bool holy=flags>31.; flags=mod(flags,32.); bool gable=flags>15., shop=mod(flags,2.)>.5;
    float tall=holy?0.:smoothstep(26.,40.,high);
    if(holy){ // Dressed stone, white plaster or brick.
      float k=fract(s*17.3); kind=k<.62?2.:k<.86?PLASTER:BRICK; albedo=k<.40?vec3(.60,.55,.43):k<.62?vec3(.54,.41,.29):k<.86?vec3(.74,.71,.62):vec3(.50,.21,.13);
      if(kind>1.5&&!back){ vec2 b=vec2(vUv.x/.78,vUv.y/.37); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float fade=smoothstep(.24,.06,lod); float joint=max(smoothstep(.045,.015,f.x),smoothstep(.09,.03,f.y)); albedo*=mix(1.,.76+.42*hash2(floor(b)+s*9.),fade); albedo*=1.-joint*.5*fade; n=normalize(n+vec3(0.,joint*.3*fade,0.)); }
    }
    if(kind>.5&&kind<1.5&&!back){
      vec2 b=vec2(vUv.x/.25,vUv.y/.085); b.x+=.5*mod(floor(b.y),2.); vec2 f=fract(b); float fade=smoothstep(.10,.03,lod);
      float joint=max(smoothstep(.10,.03,f.x),smoothstep(.20,.07,f.y));
      albedo*=mix(1.,.72+.5*hash2(floor(b)),fade); albedo=mix(albedo,vec3(.42,.38,.31),joint*.6*fade);
      n=normalize(n+(T*(step(.93,f.x)-joint*.2)+vec3(0.,joint*.22,0.))*fade*.5);
    }
    albedo*=.62+.62*grain.r; albedo=mix(albedo,albedo*vec3(.75,.72,.66),wide.r*.8);
    vec3 plaster=albedo;
    if(tall>.0) albedo=mix(albedo,vec3(.40,.41,.40)*(.7+.5*grain.g),tall);
    // Plaster has fallen off in sheets.
    if(kind<.5){ float off=smoothstep(.60,.63,wide.r*.8+grain.g*.24+vMore.y*.10); vec2 b=vec2(vUv.x/.25,vUv.y/.085); b.x+=.5*mod(floor(b.y),2.); albedo=mix(albedo,vec3(.36,.17,.11)*(.6+.7*hash2(floor(b))),off*(1.-tall)); n=normalize(n+vec3(0.,1.,0.)*(smoothstep(.55,.60,wide.r*.8+grain.g*.24+vMore.y*.10)-off)*.5); }

    // Windows, counted from the real length and height of this wall.
    float gap=mix(2.25,3.5,fract(s*7.31)); gap=mix(gap,1.7,tall); float count=floor((L-.5)/gap);
    float ground=step(y,fh); float floorNo=floor(y/fh);
    bool glazed=!back&&!holy&&count>=1.&&y>0.&&(floorNo+1.)*fh<high+.35&&!gable&&lod<.6;
    if(holy&&!back){
      float x=vUv.x-L*.5, blur=max(lod*.8,.004); vec3 stone=plaster*1.3;
      if(gable){ // A round window with eight petals.
        vec2 q=vec2(x,y-(high-L*.5)); float r=min(L*.135,1.75), d=length(q), m=d-r; albedo=mix(albedo,stone,smoothstep(.26+blur,.26-blur,m)*.8);
        if(m<0.){ float a=atan(q.y,q.x)/6.28318*8.; if(m>-.07||abs(d-r*.40)<.05||(d>r*.40&&abs(fract(a)-.5)>.5-.06/max(d,.1))) albedo=stone*.8; else { color=stained(q+7.,fract(s*3.1),n,lod); done=true; } }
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
        // The clock stopped when the water came: six minutes past four.
        vec2 c=vec2(-x,y-(top-h-.48-r))/r; float d=length(c);
        if(face&&d<1.){
          float a=atan(c.x,c.y), tick=abs(fract(a/6.28318*12.+.5)-.5)*.5236*d; vec3 ink=vec3(.03,.07,.30);
          albedo=vec3(.82,.80,.70)*(.72+.4*grain.r); if(d>.92||(d>.70&&d<.86&&tick<.035)) albedo=ink;
          if(hand(c,2.147,.52,.075)||hand(c,.628,.80,.05)||d<.06) albedo=vec3(.02,.03,.08);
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
              else { color=stained(vec2(qx,y),fract(s*3.1+col*.137),n,lod); done=true; }
            }
          }
        }
      }
    }
    if(gable&&!holy&&!back){ // One small window under the roof.
      vec2 q=vec2(vUv.x-L*.5,y-(high-L*.5*.62)); vec2 e=abs(q)-vec2(.36,.42); float m=max(e.x,e.y);
      if(L>4.5&&m<.09){ albedo=vec3(.44,.40,.32); if(m<0.){ color=room(T,vNor,vec2(q.x,q.y+1.2),vec2(.72,.84),1.2,vec2(3.,2.6),part); done=true; } }
    }
    if(glazed){
      float cw=L/count; float col=floor(vUv.x/cw); vec2 q=vec2(vUv.x-(col+.5)*cw,y-floorNo*fh);
      float w1=hash2(vec2(col,floorNo)+floor(part*997.)), w2=fract(w1*57.3), w3=fract(w1*913.7);
      vec2 win=vec2(min(cw*.62,mix(.95,1.55,fract(s*3.7))),min(fh*.56,mix(1.35,1.75,fract(s*11.3)))); float sill=.86;
      if(tall>.5){ win=vec2(cw*.84,fh*.70); sill=.55; }
      bool door=false;
      if(ground>.5){
        if(shop){ win=vec2(cw*.80,min(2.05,fh*.70)); sill=.42; }
        door=col==floor(hash1(part*77.)*count)&&w3<.85; if(door){ win=vec2(min(1.02,cw*.8),min(2.12,fh*.8)); sill=.0; }
      }
      float mid=sill+win.y*.5; vec2 e=abs(q-vec2(0.,mid))-win*.5; float m=max(e.x,e.y);
      float blur=max(lod*.8,.004);
      // Stone or timber around it.
      float surround=smoothstep(.13+blur,.13-blur,m); vec3 trim=mix(vec3(.62,.58,.48),plaster*1.35,fract(s*9.1));
      albedo=mix(albedo,trim*(.7+.5*grain.g),surround*.85);
      // A sill below, dirt running down from it.
      float drip=smoothstep(win.x*.62,win.x*.3,abs(q.x))*smoothstep(-1.7,0.,q.y-sill)*step(q.y,sill)*smoothstep(.3,.75,noise4(vec2(vUv.x*30.,y*1.7+s*90.)).g);
      albedo=mix(albedo,vec3(.10,.12,.05),drip*.75);
      if(m<0.){
        float frame=min(-m,.2); vec2 r=q-vec2(0.,mid);
        bool bar=frame<.055||(!door&&tall<.5&&(abs(r.x)<.028||abs(r.y-win.y*.16)<.024)&&w2>.24);
        float state=w1;
        if(door){ if(state<.55){ float plank=fract(r.x*5.); albedo=mix(vec3(.20,.24,.21),vec3(.42,.16,.10),fract(s*29.))*(.6+.6*grain.r)*(.75+.25*smoothstep(.04,.1,plank)); bar=false; state=9.; } else state=.1; }
        if(bar){ albedo=mix(vec3(.55,.52,.44),vec3(.20,.15,.10),step(.5,fract(s*21.)))*(.55+.7*grain.r); }
        else if(state<.62){ color=room(T,vNor,q,win,mid,vec2(cw,fh),fract(w1*7.7+part)); done=true;
          // Shards still in the frame catch the light.
          float edge=e.x>e.y?r.y:r.x+3.7; float tooth=edge*(3.1+w3*3.)+w1*40.; float tk=floor(tooth); float tall1=hash2(vec2(tk,w1*71.)); float peak=.25+.5*hash2(vec2(tk,w2*31.)); float ft=fract(tooth);
          float reach=.055+tall1*tall1*.42*(ft<peak?ft/peak:(1.-ft)/(1.-peak));
          if(w2>.30&&frame<reach){ vec3 lit=shine(vec3(.05,.085,.075),normalize(n+vec3(w2-.5,tall1-.5,w3-.5)*.16),vPos,.55,0.); color=color*.62+lit*.8; } }
        else if(state<.80){ float pane=noise4(q*vec2(5.,5.)+w1*33.).r; albedo=mix(vec3(.03,.055,.045),vec3(.16,.20,.11),smoothstep(.35,.8,pane+.18*grain.g)); gloss=.85*(1.-pane*.7); n=normalize(n+vec3(w2-.5,w3-.5,w1-.5)*.07); }
        else if(state<.93){ float plank=r.y/.21+r.x*.3*(w2-.5); float k=floor(plank); albedo=vec3(.27,.19,.11)*(.45+.85*hash2(vec2(k,w1*99.)))*(.7+.5*noise4(vec2(q.x*3.,k*7.)).g)*smoothstep(.02,.09,fract(plank)); if(hash2(vec2(k,w1*31.))>.80) albedo=vec3(.008); }
        else if(state<2.){ float slat=fract(r.y/.075); albedo=mix(vec3(.16,.30,.27),vec3(.44,.18,.13),step(.5,fract(s*33.)))*(.35+.65*slat)*(.6+.6*grain.r); }
      }
    }
    float foot=smoothstep(2.6,.0,y+grain.r*1.3-.4);
    silt=foot*.75; moss=smoothstep(.50,.80,wide.g*.7+wide.r*.35+.10*vMore.y+smoothstep(high-2.2,high+.2,y)*.16);
    if(vMore.x<9000.){ float edge=vMore.x+ragged(vUv.x+part*31.,s)-y; float raw=smoothstep(.42,.12,edge); albedo=mix(albedo,vec3(.50,.30,.22)*(.5+.8*hash2(floor(vUv*vec2(4.,11.)))),raw); }
    if(back){ albedo=wallpaper(fract(s*3.+floorNo*.37),vUv)*.8; if(abs(y-floorNo*fh)<.2) albedo=vec3(.30,.28,.24); silt*=.4; }
    if(!done) albedo*=mix(.55,1.,smoothstep(-.2,1.3,y));
  } else if(vInfo.y<1.5){
    float scrap=step(3.5,vMore.w);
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
  if(!done){
    vec3 sand=vec3(.44,.38,.26)*(.7+.5*grain.r), weed=mix(vec3(.10,.15,.05),vec3(.20,.17,.06),grain.g)*(.55+.9*grain.r);
    albedo=mix(albedo,weed,clamp(moss,0.,1.)*.80);
    albedo=mix(albedo,sand,clamp(silt*smoothstep(-.15,.55,vNor.y+.45*(1.-step(.5,vInfo.y))),0.,1.)*.88);
    // Barnacles.
    vec2 bp=(vInfo.y<.5?vUv:vPos.xz)*7.; float bn=noise4(bp*.9+s*50.).b; float patchy=smoothstep(.55,.75,noise4(bp*.13+s*20.).r);
    float dot1=smoothstep(.74,.80,bn)*patchy*smoothstep(.09,.02,lod); albedo=mix(albedo,vec3(.72,.68,.56),dot1); n=normalize(n+vec3(grain.g-.5,grain.b-.5,grain.r-.5)*(.22+.5*dot1));
    color=shine(albedo,n,vPos,gloss,through);
  }
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

const houseShadow = /* glsl */ `
uniform sampler2D uNoise;
float hash1(float n){ return fract(sin(n*127.1+311.7)*43758.5453); }
float hash2(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
vec4 noise4(vec2 p){ return texture2D(uNoise,p/64.); }
${goneGlsl}
void main(){ bool wood; if(gone(wood)) discard; gl_FragColor=vec4(1.); }`;

export function houseMaterials() {
  const picture = new THREE.ShaderMaterial({ uniforms: uniformsWith(), vertexShader: houseVertex, fragmentShader: houseFragment, side: THREE.DoubleSide });
  const shadow = new THREE.ShaderMaterial({ uniforms: uniformsWith(), vertexShader: houseVertex, fragmentShader: houseShadow, side: THREE.DoubleSide });
  return { picture, shadow };
}

export function streetMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: uniformsWith(),
    vertexShader: houseVertex,
    fragmentShader: /* glsl */ `
${waterGlsl}
centroid varying vec3 vPos, vNor; centroid varying vec2 vUv; flat varying vec4 vInfo, vMore;
void main(){
  vec4 g=noise4(vPos.xz*3.3), w=noise4(vPos.xz*.55), fine=noise4(vPos.xz*13.); vec3 n=vec3(0.,1.,0.); vec3 c; float gloss=.05;
  float half1=vInfo.z*.5, side=abs(vUv.y), lod=max(length(dFdx(vPos.xz)),length(dFdy(vPos.xz)));
  if(vInfo.y<.5){
    c=vec3(.074,.078,.086)*(.6+.9*g.r)*(.8+.4*fine.b);
    float crack=abs(noise4(vPos.xz*1.9+31.).r-.5); c*=1.-.75*smoothstep(.022,.004,crack)*smoothstep(.2,.05,lod);
    float blur=max(lod,.01); float worn=smoothstep(.28,.52,g.g+w.r*.35);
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
  float silt=smoothstep(.47,.74,w.r*.62+g.r*.30+w.g*.18); vec3 sand=vec3(.46,.40,.27)*(.68+.55*g.r);
  c=mix(c,sand,silt*.92); gloss*=1.-silt; float moss=smoothstep(.60,.80,w.g)*.55; c=mix(c,vec3(.11,.15,.06)*(.6+.8*g.r),moss*(1.-silt));
  n=normalize(n+vec3(g.g-.5,0.,g.b-.5)*.34);
  gl_FragColor=vec4(submerge(shine(c,n,vPos,gloss,0.),vPos),1.);
}`,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  });
}

export function sandMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: uniformsWith(),
    vertexShader: "varying vec3 vPos, vNor; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xyz; vNor=normal; gl_Position=projectionMatrix*viewMatrix*w; }",
    fragmentShader: /* glsl */ `
${waterGlsl}
varying vec3 vPos, vNor;
void main(){
  vec2 p=vPos.xz; vec4 g=noise4(p*3.1), w=noise4(p*.5), fine=noise4(p*15.); vec3 n=normalize(vNor);
  float lod=max(length(dFdx(p)),length(dFdy(p)));
  // Ripples, bent by slow noise.
  float a=p.x*4.6+p.y*2.1+w.r*17.+g.r*2.4; float amount=smoothstep(.09,.02,lod)*(.35+.65*w.g);
  n=normalize(n+vec3(.91,0.,.41)*cos(a)*.30*amount+vec3(g.g-.5,0.,g.b-.5)*.36+vec3(fine.r-.5,0.,fine.b-.5)*.22);
  vec3 c=mix(vec3(.42,.36,.24),vec3(.53,.46,.32),w.r)*(.72+.42*g.r)*(.90+.12*sin(a)*amount);
  c=mix(c,vec3(.15,.17,.08),smoothstep(.62,.80,w.g*.7+g.g*.3)*.7);
  float shell=smoothstep(.83,.87,fine.b)*step(.62,noise4(p*1.7).b)*smoothstep(.05,.015,lod); c=mix(c,vec3(.78,.72,.62),shell);
  float stone=smoothstep(.76,.80,noise4(p*5.3+9.).b)*smoothstep(.55,.7,w.b); c=mix(c,vec3(.17,.16,.14)*(.6+.8*fine.r),stone);
  gl_FragColor=vec4(submerge(shine(c,n,vPos,.05,0.),vPos),1.);
}`,
  });
}

/** For everything built from simple shapes: colour and surface are stored in the corners. */
const solidVertex = /* glsl */ `
attribute vec3 aColor; attribute vec4 aMat;
#ifdef MANY
attribute vec4 iPlace, iShape;
#endif
uniform float uTime; uniform vec3 uSubPos;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat; varying float vSeed;
#ifdef MOVE
MOVE_CODE
#endif
void main(){
  vec3 p=position, n=normal; vColor=aColor; vMat=aMat; vSeed=0.; vLocal=position;
#ifdef MANY
  p*=iShape.xyz; n=normalize(n/iShape.xyz); vSeed=iShape.w;
  #ifdef MOVE
  move(p,n,iPlace,iShape);
  #endif
  float c=cos(iPlace.w), s=sin(iPlace.w); mat2 r=mat2(c,-s,s,c);
  p.xz=r*p.xz; n.xz=r*n.xz; p+=iPlace.xyz;
  vPos=p; vNor=n; gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
#else
  #ifdef MOVE
  move(p,n,vec4(0.),vec4(1.));
  #endif
  vec4 w=modelMatrix*vec4(p,1.); vPos=w.xyz; vNor=normalize(mat3(modelMatrix)*n); gl_Position=projectionMatrix*viewMatrix*w;
#endif
}`;
const solidFragment = /* glsl */ `
${waterGlsl}
uniform float uGlow; uniform vec3 uTint;
varying vec3 vPos, vNor, vColor, vLocal; varying vec4 vMat; varying float vSeed;
void main(){
  vec3 n=normalize(vNor); if(!gl_FrontFacing) n=-n;
#ifdef FADE
  if(clearOf(vPos,.5,1.7)<hash2(floor(gl_FragCoord.xy))) discard;
#endif
  vec4 g=noise4(vLocal.xz*7.+vLocal.y*vec2(5.,3.)+vSeed*91.), w=noise4(vPos.xz*2.+vPos.y*1.3+vSeed*17.);
  vec3 c=vColor*uTint*(.72+.5*g.r); float gloss=vMat.x;
  // Age: weed and sand on what looks up, rust on metal.
  float grow=vMat.z*(.12+.88*uUnder); float moss=smoothstep(.62-.42*grow,.80-.30*grow,w.g*.62+g.r*.3+n.y*.12)*step(.01,grow);
  float silt=smoothstep(.25,.85,n.y*.75+g.g*.5-.18)*grow;
  c=mix(c,vec3(.33,.13,.05)*(.5+.9*g.g),smoothstep(.45,.7,g.r*.6+w.r*.5)*grow*gloss*1.3);
  c=mix(c,vec3(.11,.15,.055)*(.55+.9*g.r),moss*.85); c=mix(c,vec3(.45,.39,.27)*(.7+.5*g.r),silt*.85); gloss*=1.-max(moss,silt);
  n=normalize(n+vec3(g.g-.5,g.b-.5,g.r-.5)*(.10+.5*grow*.6));
  vec3 color=shine(c,n,vPos,gloss,vMat.w)+vColor*uTint*vMat.y*uGlow;
  gl_FragColor=vec4(submerge(color,vPos),1.);
}`;

export function solidMaterial({ many = false, move = "", fade = false, side = THREE.FrontSide } = {}) {
  const defines = {};
  if (many) defines.MANY = 1;
  if (fade) defines.FADE = 1;
  if (move) defines.MOVE = 1;
  const own = { uGlow: { value: 1 }, uTint: { value: new THREE.Color(1, 1, 1) } };
  const vertexShader = solidVertex.replace("MOVE_CODE", move);
  const picture = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), defines, vertexShader, fragmentShader: solidFragment, side });
  const shadow = new THREE.ShaderMaterial({ uniforms: uniformsWith(own), defines, vertexShader, fragmentShader: "void main(){ gl_FragColor=vec4(1.); }", side });
  return { picture, shadow };
}
