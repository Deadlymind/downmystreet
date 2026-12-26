// How light behaves in the realistic look. It is part of every shader there, right after the water.
import * as THREE from "../../vendor/three.module.min.js";

const flat = (r, g, b, a) => {
  const one = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
  one.needsUpdate = true;
  return one;
};
export const lights = {
  // How much of the light from above reaches a place, near the ground, at 5, 12 and 25 metres.
  uOpen: { value: flat(255, 255, 255, 255) },
  // Distance to the edge of the next roadway, pavement and footpath: below zero inside.
  uStreets: { value: flat(255, 255, 255, 255) },
  // How high the sand lies.
  uGround: { value: flat(0, 0, 0, 0) },
  // The corner of the town on these three maps, one over its width, and one over the width of the sand map.
  uTownBox: { value: new THREE.Vector4(-600, -600, 1 / 1200, 1) },
  uGroundBox: { value: new THREE.Vector4(-600, -600, 1 / 1200, 1 / 1200) },
  // Where the lamp hits something, that place shines too: where it is, and how large the bright spot is.
  uBounce: { value: new THREE.Vector4(0, -999, 0, 1) },
  uBounceColor: { value: new THREE.Vector3() },
  // The light that comes down here from above, and how much of it a wall gets.
  uTop: { value: new THREE.Vector3(0.1, 0.25, 0.285) },
  uSides: { value: new THREE.Vector4(0.45, 0.14, 0.2, 2.2) },
  // Windows this near to a place are real openings: x, z, and how far that goes.
  uNearby: { value: new THREE.Vector4(0, 0, 0, 0) },
  // How far around the player everything is really built. 1 is all of it, weaker computers get less.
  uReach: { value: 1 },
  // How many looks at a shadow map one point takes: to find what stands in the light, and then for the soft edge.
  uLooks: { value: new THREE.Vector2(6, 12) },
  // The evening sky as a small picture, for everything that mirrors it.
  uSkyMap: { value: flat(20, 26, 40, 255) },
  // What the low sun can see, on the evening the sea came. The last number is how many metres deep that view is, or 0 without shadows.
  uSunMap: { value: flat(255, 255, 255, 255) },
  uSunMat: { value: new THREE.Matrix4() },
  uSunBox: { value: new THREE.Vector4(1, 1, 1, 0) },
};

/** The sky in a direction; the softer, the more of it at once (0 to 8). Below the horizon it is mirrored. */
export const skyMapGlsl = /* glsl */ `
uniform sampler2D uSkyMap;
vec3 skyIn(vec3 d,float soft){ return textureLod(uSkyMap,vec2(atan(d.x,d.z)*.1591549,sqrt(clamp(abs(d.y),.0002,1.))),soft).rgb; }
`;

export const lightGlsl = /* glsl */ `
uniform sampler2D uOpen, uStreets, uGround; uniform vec4 uTownBox, uGroundBox, uBounce, uNearby, uSides; uniform vec3 uBounceColor, uTop; uniform vec2 uLooks;
float openness(vec3 p){
  vec2 q=(p.xz-uTownBox.xy)*uTownBox.z; if(q.x<0.||q.y<0.||q.x>1.||q.y>1.) return 1.; vec4 o=textureLod(uOpen,q,0.); float y=p.y;
  return y<5.?mix(o.r,o.g,clamp((y-.6)/4.4,0.,1.)):y<12.?mix(o.g,o.b,(y-5.)/7.):mix(o.b,mix(o.a,1.,smoothstep(25.,45.,y)),clamp((y-12.)/13.,0.,1.));
}
/** The lamp is as wide as a plate, so shadows get softer the further they fall. */
float lampSoft(vec3 pos){
  vec4 q=uLampMat*vec4(pos,1.); vec3 s=q.xyz/q.w*.5+.5; if(q.w<=0.||s.x<0.||s.x>1.||s.y<0.||s.y>1.||s.z>1.) return 1.;
  float d=q.w, a=hash2(gl_FragCoord.xy)*6.283, z=s.z-.00010-.00035/max(d,1.); vec2 turn=vec2(cos(a),sin(a)); float near=0., n=0.;
  for(int i=0;i<6;i++){ if(float(i)>=uLooks.x) break; float r=sqrt((float(i)+.5)/uLooks.x), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*(.06/(1.62*max(d*.4,1.))); float m=textureLod(uLampMap,s.xy+o,0.).r; if(m<z){ near+=.70/(1.0039-(m*2.-1.)*.99223); n++; } }
  if(n<.5) return 1.;
  near=near/n; float soft=clamp(.13*(d-near)/max(near,.5)/(1.62*d),.0006,.03), lit=0.;
  for(int i=0;i<12;i++){ if(float(i)>=uLooks.y) break; float r=sqrt((float(i)+.5)/uLooks.y), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*soft; lit+=step(z,textureLod(uLampMap,s.xy+o,0.).r); }
  return lit/uLooks.y;
}
float gleam(vec3 n,vec3 v,vec3 l,float rough){ float a=max(rough*rough,.02), nh=max(dot(n,normalize(v+l)),0.), nl=max(dot(n,l),0.), nv=max(dot(n,v),.03), k=a*.5, e=nh*nh*(a*a-1.)+1.; return a*a/(3.1416*e*e)*.25/((nl*(1.-k)+k)*(nv*(1.-k)+k))*nl; }
uniform sampler2D uSunMap; uniform mat4 uSunMat; uniform vec4 uSunBox;
/** Where the sun shines past the houses. It is a disc, so far shadows are soft. */
float sunny(vec3 pos){
  if(uSunBox.w<=0.) return 1.; vec3 s=(uSunMat*vec4(pos,1.)).xyz*.5+.5; if(min(min(s.x,s.y),min(1.-s.x,1.-s.y))<0.||s.z>1.) return 1.;
  float a=hash2(gl_FragCoord.xy+3.)*6.283, near=0., n=0., z=s.z-.0004; vec2 turn=vec2(cos(a),sin(a));
  for(int i=0;i<6;i++){ if(float(i)>=uLooks.x) break; float r=sqrt((float(i)+.5)/uLooks.x), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*.55*uSunBox.xy; float m=textureLod(uSunMap,s.xy+o,0.).r; if(m<z){ near+=m; n++; } }
  if(n<.5) return 1.; float soft=clamp((z-near/n)*uSunBox.w*.011,.012,.55), lit=0.;
  float all=min(uLooks.y,10.); for(int i=0;i<10;i++){ if(float(i)>=all) break; float r=sqrt((float(i)+.5)/all), b=float(i)*2.39996; vec2 o=vec2(cos(b)*turn.x-sin(b)*turn.y,cos(b)*turn.y+sin(b)*turn.x)*r*soft*uSunBox.xy; lit+=step(z,textureLod(uSunMap,s.xy+o,0.).r); }
  return lit/all;
}
/** The same for one point with a hard edge: enough for a glint. */
float sunAt(vec3 pos){ if(uSunBox.w<=0.) return 1.; vec3 s=(uSunMat*vec4(pos,1.)).xyz*.5+.5; return min(min(s.x,s.y),min(1.-s.x,1.-s.y))<0.||s.z>1.?1.:step(s.z-.0004,textureLod(uSunMap,s.xy,0.).r); }
#ifdef POOLS
uniform sampler2D uMirror; uniform mat4 uMirrorMat; uniform float uMirrorY;
/** What wet ground mirrors: the street above it, drawn out towards the eye where the ground is rough. */
vec3 mirrored(vec3 pos,vec3 n,vec3 view,float rough){
  float far=length(uCam-pos), t=hash2(gl_FragCoord.xy+fract(uTime)*37.); vec4 q=uMirrorMat*vec4(pos.x,2.*uMirrorY-pos.y,pos.z,1.); vec2 uv=q.xy/q.w, f=normalize(view.xz), s=n.xz/max(n.y,.3); vec2 to=vec2(dot(s,vec2(f.y,-f.x)),dot(s,f)*1.5)*.24/(1.+far*.07);
  float lod=clamp(.1+rough*6.,.1,4.2); vec3 c=vec3(0.); for(int i=0;i<4;i++){ float k=(float(i)+t)*.5-1.; c+=min(textureLod(uMirror,clamp(uv+to+vec2((hash2(gl_FragCoord.yx+float(i))-.5)*rough*.03,rough*.17*k),.002,.998),lod).rgb,vec3(9.)); } return c*.25;
}
#endif
/** Light above the water: the whole evening sky, the low sun, and lamps. */
vec3 evening(vec3 albedo,vec3 n,vec3 geo,vec3 pos,float rough,float metal,float hollow,float through){
  vec3 view=normalize(uCam-pos), r=reflect(-view,n), body=albedo*(1.-metal), f0=mix(vec3(.04),albedo,metal); float open=openness(pos+geo*.7), up=n.y, dark=1.;
  vec3 low=vec3(n.x,.16+.5*max(up,0.),n.z), sun=normalize(uSun+vec3(0.,.035,0.)), sunColor=vec3(3.1,1.22,.44);
#ifndef FILM
  float night=nightly(); sun=normalize(mix(sun,moonAt(),night)); sunColor=mix(sunColor,vec3(.17,.235,.33),night);
#endif
  // Soft light: from the side it looks at, from straight above, and a little back from the ground.
  vec3 side=skyIn(low,6.), top=skyIn(vec3(.02,1.,.01),6.), all=skyIn(vec3(1.,.3,.2),9.), dome=mix(side*(.62+.38*up),top*.75+all*.75,max(up,0.)); dome=mix(all*vec3(.20,.17,.14)*1.4,dome,smoothstep(-1.,.35,up));
  vec3 sum=body*dome*mix(.42,1.,open)*hollow*2.9;
  float nl=dot(n,sun), day=max(nl,0.)*smoothstep(-.02,.10,dot(geo,sun))+max(-nl,0.)*through; if(day>.001||rough<.75){ float shade=sunny(pos+geo*.05); vec3 beam=sunColor*shade; sum+=beam*(body*day*mix(1.,hollow,.5)+f0*gleam(n,view,sun,max(rough,.12))*2.2); }
  // The sky in what is smooth. In a street, houses hide the lower part of it.
  float f=pow(1.-clamp(dot(n,view),0.,1.),5.), seen=r.y<0.?0.:smoothstep(-.10,.14,r.y-(1.-open)*.60); vec3 F=f0+(max(vec3(1.-rough),f0)-f0)*f;
#ifdef POOLS
  sum+=F*mirrored(pos,n,view,rough)*mix(1.,hollow,.8);
#else
  sum+=F*mix(all*vec3(.17,.16,.15),skyIn(r,.6+rough*6.4),seen)*mix(1.,hollow,.8);
#endif
  for(int i=0;i<POINTS;i++){ vec3 w=uPoint[i].xyz-pos; float d=length(w), reach=uPoint[i].w; if(d<reach){ float k=1.-d/reach, l=dot(n,w/d); sum+=uPointColor[i]*(body*(max(l,0.)*.92+.08*hollow+max(-l,0.)*through)+f0*gleam(n,view,w/d,max(rough,.10))*2.5)*k*k/(1.+d*d*.06); } }
  return sum;
}
/** All the light on a surface. geo is the surface without its small relief, hollow says how deep a point lies in it, and through how much light passes. */
vec3 lit(vec3 albedo,vec3 n,vec3 geo,vec3 pos,float rough,float metal,float hollow,float through){
  if(uUnder<.5) return evening(albedo,n,geo,pos,rough,metal,hollow,through);
#ifndef FILM
  vec3 view=normalize(uCam-pos); float down=clamp((uSea-pos.y)/uSea,0.,1.15), light=exp(-down*3.1), open=openness(pos+geo*1.6);
  vec3 body=albedo*(1.-metal), shine1=mix(vec3(.016),albedo,metal); float rim=pow(1.-clamp(dot(n,view),0.,1.),5.);
  // From above comes nearly everything, from the sides a little out of the water itself, from below what the sand gives back.
  vec3 top=mix(uTop,vec3(.12,.46,.50),smoothstep(.12,.95,light)); float up=n.y;
  float face=up>0.?mix(uSides.x,1.,up*(.35+.65*up)):mix(uSides.x,uSides.y,-up); vec3 around=top*(face*mix(uSides.z,1.,open)*uSides.w)*uDay*uAmbient*hollow;
  vec3 sum=body*around+body*vec3(.10,.42,.42)*caustics(pos)*max(n.y,0.)*(.05+light*1.3)*uDay*open;
  sum+=openWater(reflect(-view,n),pos.y)*(shine1+(1.-rough)*rim*.5)*hollow*(.25+.75*open)*(1.-rough*.7);
  sum+=body*top*.30*through*uDay*uAmbient*(1.-up*.5)*open;
  vec3 l; float d; float cone=lampCone(pos,l,d);
  if(cone>.0005){
    float nl=dot(n,l), gl=dot(geo,l), face1=max(nl,0.)*smoothstep(-.05,.12,gl*sign(1.-step(.01,through)*step(gl,0.)*2.)); float shade=lampSoft(pos+geo*.035*sign(gl)+l*.02);
    vec3 beam=uLampColor*lampFade(d)*cone*shade;
    sum+=beam*(body*(face1+max(-nl,0.)*through)*mix(1.,hollow,.6)+shine1*gleam(n,view,l,rough)*3.1416);
  }
  // The bright spot on the wall lights up what is around it.
  vec3 v=uBounce.xyz-pos; float r2=dot(v,v); sum+=uBounceColor*(body*(max(dot(n,v)/sqrt(r2+.01),0.)*.85+.15+through*.3)*hollow)*uBounce.w/(uBounce.w+r2)*exp(-sqrt(r2)*.05);
  for(int i=0;i<POINTS;i++){
    vec3 w=uPoint[i].xyz-pos; float r=length(w), reach=uPoint[i].w; if(r<reach){ float f=1.-r/reach, nl=dot(n,w/r); sum+=uPointColor[i]*(body*(max(nl,0.)*.9+.10*hollow+max(-nl,0.)*through)+shine1*gleam(n,view,w/r,rough)*2.)*f*f/(1.+r*r*.09); }
  }
  return sum;
#endif
}
`;
