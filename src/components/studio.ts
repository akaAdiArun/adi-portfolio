// Colour is authored in display space. The light rig is an analytic environment,
// so the same soft boxes are available on every device, without an HDR download.
export const vertex = `
varying vec3 N;
varying vec3 P;
varying vec2 coords;


void main(){
  vec4 p = modelViewMatrix * vec4(position,1.);
  N = normalMatrix * normal;
  coords = uv;
  P = p.xyz;

  gl_Position = projectionMatrix * p;
}
`

export const fragment = `
varying vec3 N;
varying vec3 P;
varying vec2 coords;

uniform float kind;
uniform float crimson;
uniform vec2 resolution;
uniform sampler2D behind;
uniform vec2 pointer;
uniform float elapsed;

float hash(vec2 v) {
  vec3 p = fract(v.xyx * vec3(.1031,.1030,.0973));
  p += dot(p, p.yzx+33.33);
  return fract((p.x+p.y)*p.z);
}

float strip(float p, float a, float b, float blur) {
  return smoothstep(a-blur, a+blur, p)*(1.-smoothstep(b-blur,b+blur,p));
}
vec3 room(vec3 r, float blur){
  float h = r.y+.16*r.x-.14*r.z;
  vec3 dark = vec3(.042,.046,.060);
  vec3 ceiling = vec3(.88,.91,.97);
  vec3 floorLight = vec3(.91,.91,.90);
  vec3 c = mix(dark, ceiling, smoothstep(-.08-blur,.19+blur,h));
  c = mix(c,floorLight,.95*(1.-smoothstep(-.63-blur,-.23+blur,h)));
  c *= 1. - .84*strip(r.x-.3*r.y, .2,.64,blur+.065)*smoothstep(.1,.5,r.z);
  c += vec3(.67)*strip(h,.48,.8,blur+.028);
  c += vec3(.98)*strip(r.x+.27*r.z,-.94,-.8,blur+.016)*smoothstep(-.7,.2,r.y);
  c += vec3(.62)*strip(r.z-.25*r.y,-.62,-.52,blur+.012);
  c += vec3(.6)*strip(h,-.44,-.395,blur+.009);
  c *= 1.-.87*smoothstep(.62-blur,.79+blur,r.x+.29*r.y);
  return c;
}
void main(){
  float u = coords.x;
  vec3 n = normalize(N);
  vec3 eye = normalize(vec3(-P.xy*.38,-P.z));
  float mat = kind;
  vec2 delta = P.xy - pointer;
  float dist = length(delta);
  float wave = sin(dist*7.-elapsed*3.)*exp(-dist*1.25);
  n = normalize(n+vec3(delta*wave*.115,0.));
  float facing = clamp(dot(n,eye),0.,1.);
  float edge = pow(1.-facing,3.);
  vec3 r = reflect(-eye,n);
  float grain = hash(gl_FragCoord.xy)-.5;
  float brush = hash(vec2(floor(coords.y*1550.),floor(u*16.)))-.5;

  vec3 key = normalize(vec3(-.55,.79,.36));
  float light = .5+.5*dot(n,key);
  vec3 c;
  if(mat<.5){
    vec3 env = room(r,.155);
    float finish = .12+.29*light;
    c = mix(env,vec3(.96,.966,.98)*light,finish);
    c = mix(c,room(r,.021),.16+edge*.44);
    c *= .896 + brush*.071 + grain*.066;
    c = min(c, .905 + .09*smoothstep(.9,1.48,c));

  } else if(mat<1.5){
    // Approximate the second glass interface with the local tube curvature.
    vec3 refracted = refract(-eye,n,.675);
    vec3 inside = reflect(refracted,-n);
    vec3 sky = room(r,.012);
    float glow = .6*room(inside,.035).b+.4*room(refracted,.02).b;
    float band = pow(.5+.5*sin(17.*facing+4.*n.y+2.*n.x),3.);
    c = mix(vec3(.003,.014,.29),vec3(.012,.205,1.05),.12+.8*light+.35*band);
    c += vec3(.01,.12,.4)*glow + vec3(.012,.07,.42)*band;
    c *= .46+.54*smoothstep(-.45,.16,n.y+.2*n.x);
    c += vec3(.18,.32,.75)*pow(1.-facing,1.5);
    // Shift the pigment in display space, retaining the neutral studio highlights.
    vec3 red = vec3(c.b*.94,c.r*.88,c.g*.46+c.b*.065);
    c = mix(c,red,crimson) * (1.+.32*sin(crimson*3.14159));
    c += sky*(.036+edge*.85)+vec3(.8)*smoothstep(1.29,1.9,sky.r)*(.16+.62*edge);
    c += vec3(.20,.34,.52)*strip(facing,.19,.24,.032);
    c += grain*.022;
  } else if(mat<2.5) {
    float freq = 112.;
    float rib = u*freq;
    float bump = sin(rib*6.28318);
    float visibility = 1.-smoothstep(.18,.52,fwidth(rib));
    vec3 tangent = normalize(dFdx(P)*dFdx(u)+dFdy(P)*dFdy(u));
    vec3 normalRib = normalize(n + tangent*bump*.58*visibility);
    vec3 spec = room(reflect(-eye,normalRib),.18);
    c = (.035+pow(light,3.)*.09)*vec3(.88,.92,1.) + spec*.145;
    c *= .86-.38*cos(rib*6.28318)*visibility;
    c += edge*.24+grain*.027;
  } else {
    vec2 uv = gl_FragCoord.xy/resolution;
    vec2 bend = n.xy*(.09+.14*facing)/vec2(resolution.x/resolution.y,1.);
    vec2 sampleAt = clamp(uv - bend,.001,.999);
    vec3 glass=texture2D(behind,sampleAt).rgb;
    glass.r=texture2D(behind,sampleAt-.035*bend).r;
    glass.b=texture2D(behind,sampleAt+.035*bend).b;
    float fresnel=.053+.93*pow(1.-facing,2.5);
    c=mix(glass*vec3(.8,.86,.96),room(r,.03),fresnel);
    c+=smoothstep(1.14,1.64,room(r,.05).r)*.23;
    c+=vec3(.54,.67,.9)*strip(facing,.22,.25,.026);
  }

  c += mix(vec3(.13,.25,.87),vec3(.94,.038,.16),crimson)*max(0.,wave)*.35;
  gl_FragColor = vec4(c,1.);
}
`

// Every pass samples the same presentation timestamp, including after an
// offscreen pause. Keep the fractional frame on high-refresh displays.
export function waveTime() {
  return Number(document.timeline.currentTime ?? performance.now()) * 0.001
}

// Map the transformed surface to the fixed viewport behind the page. CSS
// measures from the top left, while the shaders use a bottom-left origin.
export function waveRegion(rect: DOMRectReadOnly, region: Float32Array) {
  region[0] = rect.left / innerWidth
  region[1] = 1 - rect.bottom / innerHeight
  region[2] = rect.width / innerWidth
  region[3] = rect.height / innerHeight
  return region
}

export const skyVertex = `
varying vec2 st;
void main() {
  st=uv;
  gl_Position=vec4(position.xy, .9999,1.);
}
`
export const skyField = `
uniform vec4 waveRect;
uniform float waveTime;
float random(vec2 a){
  vec3 b=fract(vec3(a.xyx)*.1031);
  b+=dot(b,b.yzx+33.33);
  return fract((b.x+b.y)*b.z);
}
float noise(vec2 p){
  vec2 i=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(random(i),random(i+vec2(1,0)),f.x),mix(random(i+vec2(0,1)),random(i+1.),f.x),f.y);
}
vec3 waveParameters(vec2 uv){
  vec2 st=waveRect.xy+uv*waveRect.zw;
  // Contours of a single warped coordinate stay ordered. The nearest
  // crest owns the light, so two bands can never add up to a white patch.
  // A short sweep crosses the signature and meter as soon as they appear.
  // Its speed eases into the same continuous clock used by the scene.
  float t=waveTime*.61-1.85*exp(-.82*waveTime);
  vec2 p=st*vec2(2.84,.93);
  float swell=noise(p*1.16+vec2(-t*.61,t*.32));
  float detail=noise(p*2.13+vec2(t*.4,-t*.47));
  float bend=p.y+.237*sin(2.54*p.x+1.39*t+.78*swell+.85*p.y)
            +.093*sin(4.1*p.x-t*.88-2.*p.y)+.19*(swell-.5)+.052*(detail-.5);
  float gap=.343+.062*sin(1.4*p.x-.55*t);
  float phase=(bend-.49-.085*sin(t+p.x))/gap;
  float strength=.28+.53*smoothstep(.13,.85,detail)+.13*swell;
  return vec3(phase,strength,.04*detail+.034*swell);
}
`

// Interpolate only smooth, unwrapped coordinates. Shaping the narrow
// highlights before interpolation would expose the triangles as moving ribs.
export const waveLight = `
vec3 atmosphere(vec3 parameters){
  float phase=parameters.x;
  float d=fract(phase+.5)-.5;
  float ribbon=.65*exp(-166.*d*d)+.35*exp(-38.*d*d);
  // Let the dim side of each fold move through small glyphs even when
  // the narrow crest misses them. Leave the peak luminance unchanged.
  float flank=.062*(1.+sin(6.2831853*d));
  float light=mix(flank,parameters.y,ribbon)+parameters.z;
  return mix(vec3(.022,.024,.03),vec3(.353,.36,.384),light);
}
`

// Grain is a static function of the display pixel, never of time or the
// wave grid. Two uniform samples give a soft, zero-mean triangular distribution.
export const filmGrain = `
float grainAt(vec2 pixel) {
  uvec2 p=uvec2(ivec2(floor(pixel)));
  uint h=p.x*1597334677u+p.y*3812015801u;
  h=(h^(h>>16u))*2246822519u;
  h=(h^(h>>13u))*3266489917u;
  h^=h>>16u;
  return (float((h&255u)+((h>>8u)&255u))/255.-1.)*(5.1/255.);
}
`

export const skyFragment = `
varying vec2 st;
uniform vec2 wavePixels;
${skyField}
${waveLight}
${filmGrain}
void main(){
  vec2 pixel=(waveRect.xy+st*waveRect.zw)*wavePixels;
  // Keep the graphite visible as the 3D renderer adapts its resolution,
  // with less contrast for samples spanning several display pixels.
  vec2 footprint=fwidth(pixel);
  float strength=1.-.38*smoothstep(1.,2.5,max(footprint.x,footprint.y));
  gl_FragColor=vec4(atmosphere(waveParameters(st))+strength*grainAt(pixel),1.);
}
`
