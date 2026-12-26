// What the shader paints on the smooth sheets of cars and buses: glass and its seals, the gaps around doors and lids, grilles, lamps, plates.
// All places are in metres on the thing itself: x across, y up, z to the front.

/** The wheels: how far they stand from the middle, how high their axle lies, and how large the arches above them are. */
export const AXLE = 1.35;
export const HUB = 0.315;
export const ARCH = 0.365;
/** The same for a bus. Its rear wheels do not stand as far from the middle as its front wheels. */
export const BUS = { front: 3.7, back: -3.1, hub: 0.48, arch: 0.6 };

/** `kind` numbers come from solids.js. */
export const paintworkGlsl = ({ PANE, STEEL, RUBBER, TRIM }) => /* glsl */ `
float panel(vec2 q,vec2 low,vec2 high){ vec2 d=max(low-q,q-high); return max(d.x,d.y); }
/** A row of signs that nobody can read any more. */
float glyphs(float along,float up,float many,float seed){
  float c=floor(along), x=fract(along); if(c<0.||c>=many||abs(up)>1.||x<.18||x>.82) return 0.;
  float h=hash2(vec2(c,3.)+seed); return min(step(x,.36)*step(.25,h)+step(.64,x)*step(.2,fract(h*7.))+step(.72,abs(up))*step(.3,fract(h*13.))+step(abs(up),.16)*step(.4,fract(h*29.)),1.);
}
/** Which part of a car a point belongs to: its kind, photo and colour, how deep it lies in a gap (2 is all dark), and how it shines (1 metal, 2 glass). */
void paintwork(vec3 p,vec3 R,float px,inout int kind,inout int k,inout float size,inout vec3 tone,inout float gap,inout float shine){
  vec3 f=abs(R); float part=vMat.x, glass=9., cut=9., which=0.; bool small=abs(part-.6)<.01, large=abs(part-.64)<.01;
  if(small){
    kind=${STEEL}; float up=clamp((p.y-.94)/.46,0.,1.), post=mix(1.05,.45,up), tail=mix(-1.46,-.80,up); which=f.x>.55?3.+step(-.07,p.z)+2.*step(0.,p.x):step(0.,p.z);
    if(f.x>.55){
      if(p.y>.95) glass=max(max(max(p.y-1.352,.985-p.y),max((p.z-post+.10)*.77,(tail+.235-p.z)*.80)),.036-abs(p.z+.07));
      // Two doors on each side. The second one makes room for the wheel.
      float one=max(panel(p.zy,vec2(-.07,.335),vec2(.88,1.385)),(p.z-post+.05)*.77), two=max(max(panel(p.zy,vec2(-1.07,.335),vec2(-.07,1.385)),(tail+.17-p.z)*.80),.415-length(p.zy-vec2(-${AXLE},${HUB})));
      cut=min(abs(one),abs(two)); if(p.x>0.) cut=min(cut,abs(panel(p.zy,vec2(-1.70,.80),vec2(-1.57,.915))));
      float wheel=length(vec2(abs(p.z)-${AXLE},p.y-${HUB}));
      if(p.y<.602&&p.y>.558&&wheel>.40&&abs(p.z)<1.72){ kind=${RUBBER}; tone=vec3(.014); } else if(p.y<.300&&wheel>${ARCH}) tone*=.35;
      // Handles.
      if(min(panel(p.zy,vec2(-.015,.832),vec2(.135,.862)),panel(p.zy,vec2(-1.0,.832),vec2(-.85,.862)))<0.){ kind=${RUBBER}; tone=vec3(.012); }
      // Indicators around the corner.
      if(p.z>1.90&&p.y>.572&&p.y<.690){ kind=${TRIM}; tone=vec3(.42,.13,.012); shine=2.; }
    } else if(p.y>.95&&f.y<.93){
      glass=max(abs(p.x)-mix(.768,.588,up)+.088,max(p.y-1.368,.985-p.y)*1.5);
      // Wipers.
      if(p.z>0.){ vec2 q=vec2(p.x+.20,p.y-.99), e=vec2(.50,.035); float t=clamp(dot(q,e)/dot(e,e),0.,1.), w=length((q-e*t)*vec2(1.,1.5)); q.x-=.47; t=clamp(dot(q,e)/dot(e,e),0.,1.); w=min(w,length((q-e*t)*vec2(1.,1.5))); if(w<.008){ kind=${RUBBER}; tone=vec3(.01); glass=9.; } }
    } else if(f.y>.5&&p.y<1.1){
      cut=abs(p.z>0.?panel(vec2(abs(p.x),p.z),vec2(-1.,1.075),vec2(.675,1.955)):panel(vec2(abs(p.x),p.z),vec2(-1.,-1.985),vec2(.675,-1.485)));
      if(p.z>1.02&&p.z<1.07&&abs(p.x)<.70){ kind=${RUBBER}; tone=vec3(.012); }
    }
    if(p.z>1.9&&p.y<.71&&abs(p.x)<.40&&p.y>.555){
      // The grille between the lamps.
      float slat=abs(fract(p.y*36.)-.5)*2.; kind=${RUBBER}; tone=mix(vec3(.004),vec3(.045),smoothstep(.35,.75,slat)*smoothstep(.016,.006,px)+.35*smoothstep(.006,.016,px)); if(length(p.xy-vec2(0.,.632))<.036){ kind=${TRIM}; tone=vec3(.42,.43,.44); shine=1.; }
    }
    if(p.z<-1.95&&p.y<.76&&p.y>.585&&abs(p.x)<.33){ kind=${RUBBER}; tone=vec3(.013); } else if(p.z<-1.95) cut=min(cut,abs(p.y-.575));
  } else if(large){
    // A city bus: light above, coloured below, large windows, and two doors on its right side.
    kind=${STEEL}; if(p.y>1.2) tone=mix(vec3(.47,.44,.36),tone,.06); cut=abs(p.y-1.2);
    if(f.x>.55){
      float u=(p.z+5.02)/1.3, x=(fract(u)-.5)*1.3, mid=p.z>2.4?4.63:.41, door=panel(p.zy,vec2(mid-.60,.42),vec2(mid+.60,2.58)); which=floor(u)+9.*step(0.,p.x);
      if(p.x<0.&&door<0.){ cut=min(-door,abs(p.z-mid)); glass=max(abs(abs(p.z-mid)-.30)-.235,max(.60-p.y,p.y-2.46)); which+=30.; }
      else { if(p.y<1.18) cut=min(cut,.65-abs(x)); glass=u<0.||u>8.?9.:max(abs(x)-.61,max(1.30-p.y,p.y-2.36)); if(p.x<0.) glass=max(glass,.05-door); }
    } else if(f.z>.55){
      if(p.z>0.){
        glass=max(max(abs(p.x)-1.07,max(1.16-p.y,p.y-2.30)),.018-abs(p.x)); which=40.+step(0.,p.x);
        // Where it was going.
        if(panel(p.xy,vec2(-.84,2.42),vec2(.84,2.76))<0.){ kind=${TRIM}; shine=2.; tone=mix(vec3(.006),vec3(.50,.44,.27),glyphs((p.x+.68)/.137,(p.y-2.59)/.095,10.,floor(vSeed*997.))*smoothstep(.05,.02,px)); }
        if(p.y<1.1&&p.y>.74&&abs(p.x)<.55){ kind=${RUBBER}; tone=mix(vec3(.004),vec3(.05),smoothstep(.35,.75,abs(fract(p.y*22.)-.5)*2.)); }
      } else {
        glass=max(abs(p.x)-.92,max(1.56-p.y,p.y-2.36)); which=43.; cut=min(cut,abs(panel(p.xy,vec2(-.88,.62),vec2(.88,1.40))));
        if(abs(p.x)<.70&&p.y>.72&&p.y<1.12){ kind=${RUBBER}; tone=mix(vec3(.004),vec3(.05),smoothstep(.35,.75,abs(fract(p.y*22.)-.5)*2.)); }
      }
    } else if(p.y>2.8) cut=abs(fract(p.z/1.3+.36)-.5)*1.3;
  }
  if(small||large){
    if(glass<-.013){
      // Half of the windows broke long ago. Pieces are left in the frames.
      kind=${PANE}; vec2 q=f.x>.55?p.zy:p.xy; if(uUnder*uAge>.5&&fract(sin(vSeed*91.7+which*37.3)*4375.5)<.5) gap=smoothstep(-.004,.004,-glass-.012-.20*abs(noise4(q*2.3+which+vSeed*9.).r-.42)-.05*noise4(q*9.+which).g);
    } else if(glass<.013){ kind=${RUBBER}; tone=vec3(.009); }
    float w=max(.0036,px*.5); if(kind==${STEEL}) gap=smoothstep(w+px*.5,w-px*.5,cut)*min(1.,.0048/px);
  } else if(abs(part-.31)<.02){
    // The dark under it has a soft edge.
    vec2 e=abs(p.xz)-(part>.31?vec2(1.24,5.56):vec2(.84,2.08)); if(hash2(floor(gl_FragCoord.xy)+7.)>smoothstep(0.,.24,-max(e.x,e.y))) discard; kind=${RUBBER}; gap=2.;
  } else if(abs(part-.54)<.03){
    // Steel wheels with a ring of holes.
    kind=${TRIM}; vec2 q=part>.54?vec2(p.z-(p.z>0.?${BUS.front.toFixed(1)}:${BUS.back.toFixed(1)}),p.y-${BUS.hub})*.66:vec2(p.z-sign(p.z)*${AXLE},p.y-${HUB}); float r=length(q), hole=max(abs(r-.118)-.020,(abs(fract(atan(q.y,q.x)*1.9099)-.5)-.24)*r*.52); gap=smoothstep(px,-px,hole)*step(r,.2); shine=1.;
  } else if(abs(part-.44)<.01){
    kind=${TRIM}; gap=.92*glyphs((p.x*sign(p.z)+.21)/.06,(p.y-(p.z>0.?.452:.67))/.036,7.,floor(vSeed*997.))*smoothstep(.02,.008,px);
  } else if(part>.9){
    // Lamps with ribs in the glass. The ones at the back are red, with a white and an orange piece.
    kind=${TRIM}; shine=2.; float u=abs(p.x), rib=abs(fract(u*46.)-.5)*2.; if(p.z<0.){ bool bus=p.z<-3.; if(bus?p.y>1.24:u>.675) tone=vec3(.40,.12,.012); else if(bus?p.y<.98:u<.49) tone=vec3(.36,.35,.33); } tone*=mix(1.,.55+.75*rib,smoothstep(.014,.005,px));
  }
  if(kind==${RUBBER}){ k=CRUST; size=1.4; } else { k=RUST; size=.8; }
}
`;
