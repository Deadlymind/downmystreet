// How the solid things move, sway and get their colour. One shader knows all of these ways, so it is built once and not again for every thing.
import { floodGlsl } from "../render/water.js";

const WAYS = {
  lean: /* glsl */ `
void lean(inout vec3 p,vec4 shape){ float a=(fract(shape.w*7.)-.5)*.055*uAge, b=(fract(shape.w*13.)-.5)*.05*uAge; if(fract(shape.w*31.)>.86) a*=5.; p.x+=a*p.y*(.4+p.y*.12); p.z+=b*p.y; }`,
  // Street lamps: they burn on the evening the sea came, until the first wave has passed them.
  lamp: /* glsl */ `
void lamp(inout vec3 p,vec4 place,vec4 shape){
  lean(p,shape);
  if(vMat.y>.5){ float b=uFlood.w>.5?past(place.xz):uSea*20.; float on=uAge>.1||b>15.?0.:b<1.?1.:step(.5,fract(sin(floor(uTime*14.)*12.9+shape.w*78.2)*43758.5)); if(on>0.) vColor=vec3(1.,.60,.25); vMat.y=on*8.; }
}`,
  // Cars and buses.
  paint: /* glsl */ `
uniform vec4 uLure;
vec3 coat(float s){ float k=floor(s*8.); return k<1.?vec3(.46,.07,.05):k<2.?vec3(.62,.58,.50):k<3.?vec3(.09,.17,.32):k<4.?vec3(.42,.43,.44):k<5.?vec3(.10,.24,.19):k<6.?vec3(.62,.40,.08):k<7.?vec3(.08,.08,.09):vec3(.24,.40,.46); }
void paint(inout vec3 p,inout vec3 n,vec4 place,vec4 shape){
  float s=shape.w; if(vColor.r>5.) vColor=coat(s);
  float on=0.; bool dark=abs(aMat.x-.31)<.02&&aMat.z==0.;
  if(uAge>.5){
    // Sunk in a little, never quite level. One of them may be awake.
    on=step(distance(place.xz,uLure.xy),.05)*uLure.z;
    float a=(fract(s*7.)-.5)*.13, b=(fract(s*13.)-.5)*.10; p.y+=p.x*a+p.z*b-.05-fract(s*3.)*.16; if(dark) p=vec3(0.);
  } else {
    // The water picks it up, carries it a little way and lets it go, nose first.
    float h=flood(place.xz)-.5, most=1.6+fract(s*23.)*5., up=clamp(h,0.,most), under=max(h-most,0.); up=max(up-under*.5,0.); float k=smoothstep(0.,.5,up); if(dark) p*=1.-smoothstep(.0,.08,up);
    float pitch=k*(sin(uTime*1.3+s*40.)*.05+.08+min(under*.16,.75)), roll=k*sin(uTime*1.7+s*70.)*.08, yaw=k*(fract(s*11.)-.5)*1.7*smoothstep(0.,4.,h);
    float c=cos(pitch), q=sin(pitch); p.yz=vec2(c*p.y-q*p.z,q*p.y+c*p.z); n.yz=vec2(c*n.y-q*n.z,q*n.y+c*n.z);
    c=cos(roll); q=sin(roll); p.xy=vec2(c*p.x-q*p.y,q*p.x+c*p.y); n.xy=vec2(c*n.x-q*n.y,q*n.x+c*n.y);
    c=cos(yaw); q=sin(yaw); p.xz=vec2(c*p.x+q*p.z,c*p.z-q*p.x); n.xz=vec2(c*n.x+q*n.z,c*n.z-q*n.x);
    vec2 drift=uFlood.xy*k*min(h*.8,3.); c=cos(place.w); q=sin(place.w); p.xz+=vec2(c*drift.x-q*drift.y,q*drift.x+c*drift.y); p.y+=up;
    // Every third one blinks and howls until its battery drowns.
    on=step(-.3,h)*step(h,2.+fract(s*5.)*3.)*step(.62,fract(s*37.))*step(.5,fract(uTime*1.05+s*7.));
  }
  if(vMat.y>.5){ bool head=position.z>0.; if(on>0.) vColor=head?vec3(1.,.80,.50):vec3(1.,.07,.02); vMat.y=on*(head?7.:4.); }
}`,
  // Trees, which the sea took: they stand only on that evening.
  leafy: /* glsl */ `
void leafy(inout vec3 p,vec4 place,vec4 shape){ float h=p.y, t=uTime*.8+place.x*.2+place.z*.13, deep=max(flood(place.xz),0.); float push=.012+.02*smoothstep(0.,3.,deep); p.x+=sin(t+p.z*.5)*push*h; p.z+=cos(t*.83+p.x*.5)*push*h; vColor=aColor*(.72+.5*fract(shape.w*11.)); if(aMat.y<-.5) vColor=mix(vColor,vColor.gbr*vec3(1.4,.9,.7),fract(shape.w*7.)*.32); }`,
  // Kelp: it swings with the water and bends away from the boat.
  sway: /* glsl */ `
void sway(inout vec3 p,vec4 place,vec4 shape){
  float h=position.y, t=uTime*.55+place.x*.11+place.z*.15+fract(shape.w*9.)*2.; float a=h*sqrt(h)*shape.y;
  vec2 o=vec2(sin(t)*.15+sin(t*1.63+h*3.4)*.07,cos(t*.8+h*2.1)*.11)*a;
  vec3 q=place.xyz+vec3(0.,p.y,0.); vec2 d=q.xz-uSubPos.xz; float r=length(vec3(d,(q.y-uSubPos.y)*.7)); o+=d/max(length(d),.2)*smoothstep(4.2,.6,r)*1.7*h;
  float c=cos(place.w), s=sin(place.w); p.xz+=mat2(c,s,-s,c)*o; p.y-=dot(o,o)/max(shape.y,1.)*.35;
  vColor=mix(aColor,aColor.gbr*vec3(1.2,.9,.5),fract(shape.w*5.)*.35)*(.55+.75*h);
}`,
  stay: /* glsl */ `
void stay(vec4 shape){ vColor=aColor*(.75+.5*fract(shape.w*11.)); }`,
  coral: /* glsl */ `
void coral(vec4 shape){ float k=floor(shape.w*6.); vColor=(k<1.?vec3(.95,.34,.20):k<2.?vec3(.86,.22,.42):k<3.?vec3(.96,.62,.18):k<4.?vec3(.52,.26,.68):k<5.?vec3(.86,.78,.62):vec3(.30,.62,.50))*aColor; }`,
  // Fish: the shader places and turns each of them itself.
  swim: /* glsl */ `
uniform vec4 uShoal[6]; uniform vec4 uHeading[6]; uniform vec4 uCoat[6];
void swim(inout vec3 p,inout vec4 place,vec4 shape){
  int k=int(place.w+.5); vec4 home=uShoal[k]; float s=shape.w; vec3 r=place.xyz; float t=uTime*(.5+.35*fract(s*7.))+s*40.;
  vec3 o=vec3(r.x+sin(t*.7+r.z)*.7,r.y*.55+sin(t*.9+r.x*2.)*.35,r.z+cos(t*.6+r.y)*.7)*home.w;
  vec3 at=home.xyz+o, d=at-uSubPos; float near=length(d); at+=d/max(near,.1)*smoothstep(6.,1.,near)*4.2;
  // The tail beats, faster when something is near.
  float swing=.09;
#ifdef FLESH
  // Some are slender, and some as high as a plate.
  int build=k%3; p.yz*=build==0?vec2(.80,1.06):build==1?vec2(.98,1.02):vec2(1.48,.88); swing=.16*shape.z;
#endif
  p.x+=sin(uTime*(9.+smoothstep(7.,2.,near)*14.)+s*30.+position.z*7.)*swing*(.35-position.z);
  place=vec4(at,uHeading[k].x+sin(t*.8+r.x*1.4)*.42);
  vColor=mix(aColor,aColor*vec3(.75,.95,1.25),fract(s*13.));
  // Warm water has other fish than cold water.
  vColor=mix(vColor,uCoat[k].rgb*(.22+1.1*aColor.g)*(.8+.4*fract(s*13.)),uCoat[k].a);
}`,
  whale: /* glsl */ `
void whale(inout vec3 p,vec4 shape){ float k=max(0.,2.5-position.z)*.1; float t=uTime*.85+shape.w*6.; p.y+=sin(t-position.z*.22)*k*k*1.7*shape.y; if(abs(position.x)>1.75&&position.z>-1.) p.y+=sin(t*.7)*(abs(position.x)-1.75)*.34*shape.y; }`,
  jelly: /* glsl */ `
void jelly(inout vec3 p,vec4 place,vec4 shape){
  float t=uTime*(.9+fract(shape.w*7.)*.5)+shape.w*40.; float beat=sin(t); float y=position.y;
  if(y>-.08){ p.xz*=1.+beat*.13*(1.-y*1.6); p.y*=1.-beat*.10; } else { p.x+=sin(t*.5+y*2.2)*.16*-y*shape.x; p.z+=cos(t*.43+y*1.9)*.16*-y*shape.x; p.xz*=1.+beat*.10*exp(y*1.5); }
  p.y+=beat*.10+sin(uTime*.13+shape.w*30.)*1.1; p.x+=sin(uTime*.09+shape.w*50.)*1.5; float k=floor(shape.w*4.); vColor*=k<1.?vec3(1.5,.62,.50):k<2.?vec3(.55,1.05,1.35):k<3.?vec3(1.35,1.1,.8):vec3(1.2,.55,1.1);
  // One that drifts into the lens shrinks away instead of filling the picture.
  vec3 d=cameraPosition-place.xyz; d.y=max(0.,max(d.y-.5*shape.x,-d.y-2.5*shape.x)); p*=smoothstep(1.2+.5*shape.x,3.2+.9*shape.x,length(d));
}`,
  // Boats that lie on the waves.
  rock: /* glsl */ `
void rock(inout vec3 p,inout vec3 n,vec4 shape){
  float s=shape.w*40., a=sin(uTime*.9+s)*.045, b=sin(uTime*1.25+s*1.7)*.06; p.y+=p.z*a+p.x*b; n=normalize(n+vec3(-b,0.,-a));
}`,
};

const names = Object.keys(WAYS);
/** The number of a way to move, or 0 for things that keep still. */
export const wayOf = (name) => names.indexOf(name) + 1;

/** place is where one copy stands and how it is turned, shape its size and its own number. */
export const movesGlsl = `${floodGlsl}
${Object.values(WAYS).join("")}
void move(int way,inout vec3 p,inout vec3 n,inout vec4 place,vec4 shape){
  ${names.map((name, i) => `${i ? "else " : ""}if(way==${i + 1}) ${name}(${WAYS[name].match(new RegExp(`void ${name}\\(([^)]*)\\)`))[1].replace(/(inout )?vec\d /g, "")});`).join("\n  ")}
}`;
