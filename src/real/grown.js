// What three hundred years on the ground of the sea do to everything: crusts, weed and sand, on photos of the real thing.
/** The evening the sea came: everything is wet up to the water, with a line of foam on it. Gives how much of the surface is left to shine. */
export const wetGlsl = /* glsl */ `
float wetted(inout Stuff m,inout vec3 n,vec3 p,float near,inout vec3 extra,inout vec3 glass,bool pane){
  float over=p.y-flood(p.xz); if(over>2.4) return 1.; vec4 a=noise4(vec2(p.x+p.z,p.y)*vec2(1.3,.6)+uTime*.05), b=noise4(vec2(p.x-p.z,p.y)*vec2(5.,2.)+uTime*.7);
  float wet=smoothstep(1.3,.15,over-a.r*.9+.3); m.c*=1.-.55*wet; m.rough=mix(m.rough,.22,wet*.85);
  float white=smoothstep(.05+.42*a.g*b.b,.0,over)*(.35+.6*b.b)*smoothstep(90.,30.,near); m.c=mix(m.c,vec3(.60,.63,.66),white); m.rough=mix(m.rough,.9,white); extra*=1.-white; glass*=1.-white; return 1.;
}
`;
export const grownGlsl = /* glsl */ `
/** The colours of what grows on wrecks: chalk, wine red, orange, violet, ochre, bone. */
vec3 living(float k){ return k<.34?vec3(.25,.225,.175):k<.62?vec3(.150,.140,.078):k<.74?vec3(.245,.130,.110):k<.82?vec3(.33,.180,.080):k<.87?vec3(.185,.135,.150):vec3(.40,.37,.30); }
/** Crust and weed. p is a place on the surface in metres, grow says how much of it is overgrown (0 to 1). */
void sunken(inout Stuff m,inout float metal,vec2 p,vec2 dx,vec2 dy,float grow,float seed){
  vec4 a=noise4(p*.83+seed*51.), b=noise4(p*3.7+seed*23.), c=noise4(p*13.+seed*11.);
  // A brown green film in all the hollows first.
  float film=smoothstep(.30,.85,a.g*.55+b.r*.30+grow*.45+(.5-m.high)*.35); m.c=mix(m.c,m.c*vec3(.50,.56,.30)+vec3(.010,.014,.004),film*.80); m.rough=mix(m.rough,.95,film*.7);
  // Whole walls stay nearly clean, others are covered.
  float amount=a.r*.44+b.g*.26+c.b*.12+(noise4(p*.19+seed*77.).r-.5)*.55+grow*.74-.70;
  if(amount>-.20){
    Stuff k=loose(CRUST,p*.9,dx*.9,dy*.9,seed+.31); float which=fract(noise4(p*.31+seed*9.).g*1.7+noise4(p*2.9+seed*5.).b*1.1+noise4(p*7.1).r*.35);
    dye(k,CRUST,living(which),.80); k.c*=.75+.5*c.g; m=cover(m,k,clamp(amount*2.1+.32,0.,1.),.13); metal*=1.-smoothstep(.0,.12,amount);
  }
}
/** Sand and mud on whatever looks up. */
void silted(inout Stuff m,inout vec3 n,vec3 N,float amount){
  float k=smoothstep(.36,.80,n.y*.72+N.y*.22+amount*.55-(m.high-.5)*.30+(noise4(vPos.xz*2.3+vPos.y).g-.5)*.30); if(k<.004) return;
  vec2 w=vPos.xz; Stuff d=loose(SAND,w,dFdx(w),dFdy(w),.7); d.c*=vec3(.78,.74,.66); m=melt(m,d,k); n=normalize(mix(n,vec3(d.n.x*.7,1.,-d.n.y*.7),k*.75));
}
`;
