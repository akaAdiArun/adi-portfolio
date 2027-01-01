import { crimsonMix, installPalette } from './palette'
import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'

// All positions are in grid cells and velocities in cells per 60 Hz tick.
// RG holds velocity, B holds dye, A holds dye-weighted age in ticks.
// Curl, divergence and pressure use scalar targets.
const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  uv=v;
  gl_Position=vec4(2.*v-1.,0.,1.);
}`
const fragment = `#version 300 es
precision highp float;
uniform sampler2D field;
uniform sampler2D scalar;
uniform int pass;
uniform vec2 px;
uniform float dt;
uniform vec2 a,b;
uniform float speed;
uniform float cellsPerPixel;
uniform float crimson;
uniform vec4 drift;
in vec2 uv;
out vec4 value;

// Reconstruct density in grid space *before* applying the nonlinear transfer
// curves. Pair adjacent cubic B-spline weights into four bilinear reads.
vec2 density(vec2 st) {
  // Let the tip flex around the pointer without moving the hit point.
  // Both display passes sample the same dye and its weighted age.
  vec2 grid=st/px;
  vec2 offset=grid-b;
  float head=1.-smoothstep(10.*cellsPerPixel,46.*cellsPerPixel,length(offset));
  vec2 bend=offset.yx*drift.xy+cellsPerPixel*drift.zw;
  grid-=.5+head*(offset*.21+bend);
  vec2 t=fract(grid), s=1.-t;
  vec2 w0=s*s*s/6., w3=t*t*t/6.;
  vec2 w1=(4.-6.*t*t+3.*t*t*t)/6.;
  vec2 left=w0+w1, right=1.-left;
  vec2 base=floor(grid)+.5;
  vec2 a=(base-1.+w1/left)*px;
  vec2 b=(base+1.+w3/right)*px;
  vec2 lo=mix(texture(field,a).zw,texture(field,vec2(b.x,a.y)).zw,right.x);
  vec2 hi=mix(texture(field,vec2(a.x,b.y)).zw,texture(field,b).zw,right.x);
  vec2 ink=mix(lo,hi,right.y);
  return vec2(ink.x,ink.y/max(.0001,ink.x));
}

void main(){
  vec2 x=vec2(px.x,0.), y=vec2(0.,px.y);
  vec4 f=texture(field,uv);
  if(pass==0){
    // Backtrace the flow and deposit momentum all along the sampled stroke.
    vec4 adv=texture(field,uv-f.xy*px*dt);
    vec2 dir=b-a;
    float travel=length(dir);
    vec2 axis=dir/max(.001,travel);
    vec2 normal=vec2(-axis.y,axis.x);
    vec2 tip=uv/px-b;
    float along=dot(tip,axis);
    // Let existing flow bend the stroke as the pointer changes direction.
    float crossFlow=dot(adv.xy,normal);
    float across=dot(tip,normal)-clamp(crossFlow,-1.5,1.5)*.68;
    float fast=smoothstep(5.,24.,speed/cellsPerPixel);
    float radius=max(1.,cellsPerPixel*mix(6.6,5.35,fast));
    float dist=across/radius;
    // Integrate a smooth footprint over the whole pointer segment. The
    // outgoing and incoming ends share one falloff at each sample.
    float reach=max(2.05*radius,min(20.*cellsPerPixel,.7*travel));
    float coverage=smoothstep(-reach,reach,along+travel)-smoothstep(-reach,reach,along);
    float gentle=1.-smoothstep(0.,4.,speed/cellsPerPixel);
    float feed=coverage*(mix(1.48,.77,fast)+.85*gentle);
    // Widen dye across the stroke independently of reach and momentum.
    float dyeDistance=dist/1.21;
    float amount=feed*exp(-dyeDistance*dyeDistance);
    vec2 impulse=axis*speed*mix(.3,.14,fast)*exp(-.6*dist*dist)*coverage;
    impulse+=normal*crossFlow*.42*exp(-.8*dist*dist)*coverage;
    adv.xy=adv.xy*exp(-.095*dt)+impulse;
    // Taper the wake from its edges, retaining the fresh core at the tip.
    float age=adv.w/max(adv.z,.0001);
    float edge=1.-smoothstep(.16,.76,adv.z);
    float decay=.105+.15*edge+.225*smoothstep(.75,5.,age);
    float retained=adv.z*exp(-decay*dt);
    // Replenish only missing dye under a resting pointer. The same
    // advected field carries this small reservoir away on the next stroke.
    // A slight shear and bend keep the resting edge softly irregular.
    vec2 seed=tip/max(1.,cellsPerPixel*5.85);
    seed.y+=.2*(seed.x*seed.x-.45);
    float rest=.72*gentle*exp(-dot(seed,seed));
    float total=max(retained+amount,rest);
    float dye=min(.83,total);
    // Account for when the pointer passed each point within this frame.
    float elapsed=clamp(-along/max(travel,.01),0.,1.)*dt;
    value=vec4(adv.xy,dye,((age+dt)*retained+elapsed*amount)*dye/max(total,.0001));
  }else if(pass==1 || pass==3){
    vec2 dx=texture(field,uv+x).xy-texture(field,uv-x).xy;
    vec2 dy=texture(field,uv+y).xy-texture(field,uv-y).xy;
    value=vec4(.5*(pass==1?dx.y-dy.x:dx.x+dy.y),0,0,1);
  }else if(pass==6 || pass==7){
    vec2 sampleInk=density(uv);
    float ink=sampleInk.x;
    // Let older dye become translucent smoke along its actual flow path.
    // A freshly fed tip stays dense even during very slow movement.
    float age=sampleInk.y*smoothstep(6.,21.,length(uv/px-b)/cellsPerPixel);
    float fresh=exp(-.24*age*age);
    if(pass==6){
      float core=.90*smoothstep(.118,.42,ink);
      float vapor=.32*smoothstep(.018,.43,ink);
      value=vec4(mix(vapor,core,fresh));
    }else{
      float rim=.39*smoothstep(.048,.18,ink)*(1.-smoothstep(.203,.38,ink));
      rim*=mix(.19,1.,exp(-.094*age*age));
      vec3 dye=mix(vec3(.04,.235,1.),vec3(.97,.035,.2),crimson);
      value=vec4(dye*rim,rim);
    }
  }else{
    float l=texture(scalar,uv-x).x,r=texture(scalar,uv+x).x;
    float u=texture(scalar,uv+y).x,d=texture(scalar,uv-y).x;
    if(pass==2){
      vec2 g=vec2(abs(u)-abs(d),abs(l)-abs(r));
      float w=texture(scalar,uv).x;
      value=vec4(f.xy+.33*dt*w*g/(length(g)+.0001),f.zw);
    }else if(pass==4){
      value=vec4(.25*(l+r+u+d-f.x),0,0,1);
    }else{
      vec2 vel=f.xy-.5*vec2(r-l,u-d);
      if(uv.x<px.x || uv.x>1.-px.x)vel.x=0.;
      if(uv.y<px.y || uv.y>1.-px.y)vel.y=0.;
      value=vec4(clamp(vel,-9.,9.),f.zw);
    }
  }
}`

function simulate(canvas: HTMLCanvasElement, fringe: HTMLCanvasElement) {
  const color = fringe.getContext('2d', { alpha: true })
  if (!color) return
  const context = canvas.getContext('webgl2', {
    alpha: true,
    premultipliedAlpha: true,
    antialias: false,
    depth: false,
    powerPreference: 'low-power',
  })
  if (!context?.getExtension('EXT_color_buffer_float')) return
  const gl = context
  gl.clearColor(0, 0, 0, 0)
  const program = gl.createProgram()!
  function attach(type: number, source: string) {
    const shader = gl.createShader(type)!
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, vertex)
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const loc = (name: string) => gl.getUniformLocation(program, name)
  const uniforms = {
    cellsPerPixel: loc('cellsPerPixel'),
    crimson: loc('crimson'),
    drift: loc('drift'),
    pass: loc('pass'),
    a: loc('a'),
    b: loc('b'),
    dt: loc('dt'),
    speed: loc('speed'),
  }
  gl.uniform1i(loc('field'), 0)
  gl.uniform1i(loc('scalar'), 1)
  function buffer() {
    const image = gl.createTexture()!
    const fb = gl.createFramebuffer()!
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    return { image, fb }
  }
  const all = Array.from({ length: 6 }, buffer)
  let [flow, advected] = all
  const [, , swirl, divergence, p, q] = all
  let columns = 0,
    rows = 0
  function resize() {
    if (columns) reset()
    const gridScale = Math.min(0.28, 512 / innerWidth, 330 / innerHeight)
    columns = Math.max(2, Math.round(innerWidth * gridScale))
    rows = Math.max(2, Math.round(innerHeight * gridScale))
    // Bound the two display surfaces on large monitors and high-DPI panels.
    // Projection, advection and splats still use the inexpensive original grid.
    const displayScale = Math.min(devicePixelRatio, 1.25, Math.sqrt(2_000_000 / (innerWidth * innerHeight)))
    canvas.width = Math.max(2, Math.round(innerWidth * displayScale))
    canvas.height = Math.max(2, Math.round(innerHeight * displayScale))
    fringe.width = canvas.width
    fringe.height = canvas.height
    canvas.dataset.grid = columns + 'x' + rows
    color!.globalCompositeOperation = 'copy'
    gl.uniform1f(uniforms.cellsPerPixel, gridScale)
    gl.uniform2f(loc('px'), 1 / columns, 1 / rows)
    for (const { image } of all) {
      gl.bindTexture(gl.TEXTURE_2D, image)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, columns, rows, 0, gl.RGBA, gl.HALF_FLOAT, null)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  type Target = ReturnType<typeof buffer>
  function draw(pass: number, output: Target | null, input: Target, scalar: Target = input) {
    gl.uniform1i(uniforms.pass, pass)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, input.image)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, scalar.image)
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.fb ?? null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  let x = 0,
    y = 0,
    lastX = 0,
    lastY = 0,
    previous = 0,
    moved = -Infinity,
    frame = 0
  let lastPaint = -Infinity
  let driftMix = 0
  const present = (now: number, resting: boolean) => {
    // Two display passes, one solver. Copy the rim before presenting
    // the neutral core, without a CPU pixel readback or second WebGL context.
    const t = now * 0.001
    // Ease the idle deformation out over the first few moving frames.
    const target = now - moved > 50 ? 1 : 0
    driftMix += (target - driftMix) * (1 - Math.exp(-Math.max(0, now - lastPaint) / (target ? 140 : 50)))
    lastPaint = now
    gl.uniform4f(
      uniforms.drift,
      driftMix * 0.12 * Math.sin(1.83 * t),
      driftMix * 0.083 * Math.cos(2.62 * t),
      driftMix * 1.1 * Math.sin(1.43 * t),
      driftMix * 0.85 * Math.cos(1.97 * t),
    )
    gl.uniform1f(uniforms.crimson, crimsonMix())
    gl.viewport(0, 0, canvas.width, canvas.height)
    // At rest the solver sleeps. Limit reconstruction to the small patch
    // around the last sample, including the fringe on low-density grids.
    const size = Math.ceil(8 * Math.max(canvas.width / columns, canvas.height / rows))
    const left = Math.round((x * canvas.width) / columns) - size
    const bottom = Math.round((y * canvas.height) / rows) - size
    if (resting) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(left, bottom, 2 * size, 2 * size)
    }
    draw(7, null, flow)
    if (resting) {
      const top = canvas.height - bottom - 2 * size
      color.drawImage(canvas, left, top, 2 * size, 2 * size, left, top, 2 * size, 2 * size)
    } else color.drawImage(canvas, 0, 0)
    draw(6, null, flow)
    if (resting) gl.disable(gl.SCISSOR_TEST)
  }
  const drift = () => {
    const now = performance.now()
    if (now - lastPaint >= 32) present(now, true)
  }
  const step = (now: number) => {
    const settled = now - moved >= 1220
    // A suspended tab or stalled frame can skip the entire decay interval.
    // Start the final resting sample without any stale wake or momentum.
    if (settled) {
      clearField()
      lastX = x
      lastY = y
    }
    const dt = Math.min(2, Math.max(0.35, (now - previous) * 0.06))
    previous = now
    const speed = Math.min(7, Math.hypot(x - lastX, y - lastY) / dt)
    gl.uniform1f(uniforms.dt, dt)
    gl.uniform1f(uniforms.speed, speed)
    gl.uniform2f(uniforms.a, lastX, lastY)
    gl.uniform2f(uniforms.b, x, y)
    lastX = x
    lastY = y
    gl.viewport(0, 0, columns, rows)
    draw(0, advected, flow)
    draw(1, swirl, advected)
    draw(2, flow, advected, swirl)
    draw(3, divergence, flow)
    for (let j = 0; j < 5; j++) {
      draw(4, q, divergence, p)
      draw(4, p, divergence, q)
    }
    draw(5, advected, flow, p)
    const old = flow
    flow = advected
    advected = old
    present(now, settled)
    frame = settled ? 0 : requestAnimationFrame(step)
    if (settled) gsap.ticker.add(drift)
  }
  function clearField() {
    for (const target of all) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
  }
  function reset() {
    cancelAnimationFrame(frame)
    gsap.ticker.remove(drift)
    moved = -Infinity
    driftMix = 0
    color!.clearRect(0, 0, fringe.width, fringe.height)
    frame = 0
    clearField()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
  }
  function move(e: PointerEvent) {
    if (
      e.pointerType === 'touch' ||
      document.hidden ||
      document.documentElement.classList.contains('initializing')
    )
      return
    x = (e.clientX / innerWidth) * columns
    y = (1 - e.clientY / innerHeight) * rows
    const now = performance.now()
    // A pause leaves a connected starting point. Only break the stroke
    // on entry or a large pointer jump (for example, a cursor warp).
    if (
      moved === -Infinity ||
      (now - moved > 160 && Math.hypot(x - lastX, y - lastY) > (96 * columns) / innerWidth)
    ) {
      if (moved !== -Infinity) clearField()
      lastX = x
      lastY = y
    }
    moved = now
    if (!frame) {
      gsap.ticker.remove(drift)
      frame = requestAnimationFrame(step)
    }
  }
  resize()
  fringe.dataset.simulation = 'rim'
  canvas.dataset.simulation = 'ready'
  window.addEventListener('pointermove', move, { passive: true })
  document.documentElement.addEventListener('pointerleave', reset)
  window.addEventListener('blur', reset)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', reset)
  return () => {
    reset()
    delete canvas.dataset.simulation
    delete canvas.dataset.grid
    window.removeEventListener('pointermove', move)
    document.documentElement.removeEventListener('pointerleave', reset)
    window.removeEventListener('blur', reset)
    window.removeEventListener('resize', resize)
    delete fringe.dataset.simulation
    document.removeEventListener('visibilitychange', reset)
    all.forEach(({ image, fb }) => {
      gl.deleteTexture(image)
      gl.deleteFramebuffer(fb)
    })
    gl.deleteProgram(program)
  }
}

export function Fluid() {
  const ref = useRef<HTMLCanvasElement>(null)
  const fringe = useRef<HTMLCanvasElement>(null)
  useEffect(installPalette, [])
  useEffect(() => {
    const mode = matchMedia('(pointer:fine) and (prefers-reduced-motion:no-preference)')
    let release: (() => void) | undefined
    const sync = () => {
      release?.()
      release = mode.matches ? simulate(ref.current!, fringe.current!) : undefined
    }
    sync()
    mode.addEventListener('change', sync)
    return () => {
      release?.()
      mode.removeEventListener('change', sync)
    }
  }, [])
  return (
    <>
      <canvas className="fluid" aria-hidden="true" ref={ref} />
      <canvas className="fluid fringe" aria-hidden="true" ref={fringe} />
    </>
  )
}
