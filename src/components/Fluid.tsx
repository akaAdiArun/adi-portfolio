import { crimsonMix, installPalette } from './palette'
import { gsap } from 'gsap'
import { useEffect, useRef } from 'react'

const vertex = `#version 300 es
out vec2 uv;
void main(){
  vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  uv=v;
  gl_Position=vec4(2.*v-1.,0.,1.);
}`
// Adapted from the MIT-licensed Giats fluid passes. See public/THIRD-PARTY.txt.
// Velocity and pressure evolve on a small grid. Signed dye travels separately
// so turning the pointer can fold the wake back through itself.
const fragment = `#version 300 es
precision highp float;
uniform sampler2D field, scalar;
uniform int pass, count;
uniform vec4 splats[8];
uniform vec2 px, view, pointer, drift;
uniform float dt, crimson, rest;
in vec2 uv;
out vec4 value;

void main(){
  vec2 dx=vec2(px.x,0.), dy=vec2(0.,px.y);
  if(pass==0){
    vec3 ink=texture(field,uv).xyz;
    for(int i=0;i<count;i++){
      vec2 q=uv-splats[i].xy;
      q.x*=view.x/view.y;
      ink+=vec3(splats[i].zw,10.)*exp(-dot(q,q)/.0012);
    }
    value=vec4(ink,1.);
  }else if(pass==1){
    float curl=texture(field,uv+dx).y-texture(field,uv-dx).y
              -texture(field,uv+dy).x+texture(field,uv-dy).x;
    value=vec4(curl,0.,0.,1.);
  }else if(pass==2){
    vec2 g=vec2(abs(texture(scalar,uv+dy).x)-abs(texture(scalar,uv-dy).x),
                abs(texture(scalar,uv-dx).x)-abs(texture(scalar,uv+dx).x))*.5;
    vec2 v=texture(field,uv).xy+g*texture(scalar,uv).x*(.016*dt)/(length(g)+1.);
    value=vec4(v,0.,1.);
  }else if(pass==3){
    vec2 v=texture(field,uv).xy;
    float l=uv.x<px.x ? -v.x : texture(field,uv-dx).x;
    float r=uv.x>1.-px.x ? -v.x : texture(field,uv+dx).x;
    float u=uv.y>1.-px.y ? -v.y : texture(field,uv+dy).y;
    float d=uv.y<px.y ? -v.y : texture(field,uv-dy).y;
    value=vec4(.5*(r-l+u-d),0.,0.,1.);
  }else if(pass==4 || pass==5){
    float l=texture(scalar,uv-dx).x,r=texture(scalar,uv+dx).x;
    float u=texture(scalar,uv+dy).x,d=texture(scalar,uv-dy).x;
    if(pass==4)value=vec4(.25*(l+r+u+d-texture(field,uv).x),0.,0.,1.);
    else value=vec4(texture(field,uv).xy-vec2(r-l,u-d),0.,1.);
  }else if(pass==6 || pass==7){
    vec2 back=uv-.016*dt*px*texture(field,uv).xy;
    value=texture(scalar,back)*pow(pass==6?.93:.965,dt);
  }else{
    vec3 dye=texture(field,uv).xyz;
    float amount=.0005*dot(dye,dye);
    // Small, continuously changing remnant under a stationary pointer.
    vec2 q=(uv-pointer)*view/10.;
    q+=drift*.1;
    q.y+=.12*drift.x*q.x+.16*(q.x*q.x-.45);
    q.x+=.09*drift.y*q.y;
    amount=max(amount,rest*exp(-1.48*dot(q,q)));
    float core=min(1.,.68*amount);
    if(pass==8){
      value=vec4(.96*core);
    }else{
      // Keep the accent on the high-gradient edge. Fading wisps should
      // stay neutral instead of turning into a long stripe of solid color.
      float rim=.48*smoothstep(.24,.54,core)*(1.-smoothstep(.54,.82,core));
      rim*=smoothstep(.008,.062,fwidth(core));
      vec3 accent=mix(vec3(.04,.235,1.),vec3(.97,.035,.2),crimson);
      value=vec4(accent*rim,rim);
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
  if (!context) return
  if (!context.getExtension('EXT_color_buffer_float') && !context.getExtension('EXT_color_buffer_half_float'))
    return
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
  const pass = loc('pass'),
    dt = loc('dt'),
    count = loc('count'),
    impulses = loc('splats[0]')
  const pointer = loc('pointer'),
    drift = loc('drift'),
    tint = loc('crimson'),
    rest = loc('rest')
  gl.uniform1i(loc('field'), 0)
  gl.uniform1i(loc('scalar'), 1)
  const sim = 50
  function buffer(internal: number, format: number, size = sim) {
    const image = gl.createTexture()!
    const fb = gl.createFramebuffer()!
    const filter = format === gl.RED ? gl.NEAREST : gl.LINEAR
    gl.bindTexture(gl.TEXTURE_2D, image)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    if (size) gl.texImage2D(gl.TEXTURE_2D, 0, internal, size, size, 0, format, gl.HALF_FLOAT, null)
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, image, 0)
    return { image, fb }
  }
  const velocity = buffer(gl.RG16F, gl.RG),
    scratch = buffer(gl.RG16F, gl.RG)
  const curl = buffer(gl.R16F, gl.RED),
    divergence = buffer(gl.R16F, gl.RED)
  const p = buffer(gl.R16F, gl.RED),
    q = buffer(gl.R16F, gl.RED)
  const dye = buffer(gl.RGBA16F, gl.RGBA, 0),
    injected = buffer(gl.RGBA16F, gl.RGBA, 0)
  const all = [velocity, scratch, curl, divergence, p, q, dye, injected]
  let columns = 0,
    rows = 0
  let contact: number | null = null
  let releasedAt = 0
  let viewWidth = 0
  let resizePending = false
  function resize() {
    // The browser toolbar changes viewport height during a native swipe.
    // Don't clear the dye or reallocate both canvases for every change.
    resizePending = true
    if ((contact !== null || releasedAt) && viewWidth === innerWidth) return
    if (columns) reset()
    else allocate()
  }
  function allocate() {
    resizePending = false
    viewWidth = innerWidth
    const gridScale = Math.min(0.28, 512 / innerWidth, 330 / innerHeight)
    columns = Math.max(2, Math.round(innerWidth * gridScale))
    rows = Math.max(2, Math.round(innerHeight * gridScale))
    const displayScale = Math.min(devicePixelRatio, 1.25, Math.sqrt(2_000_000 / (innerWidth * innerHeight)))
    canvas.width = fringe.width = Math.max(2, Math.round(innerWidth * displayScale))
    canvas.height = fringe.height = Math.max(2, Math.round(innerHeight * displayScale))
    canvas.dataset.grid = columns + 'x' + rows
    color!.globalCompositeOperation = 'copy'
    gl.uniform2f(loc('view'), innerWidth, innerHeight)
    gl.uniform2f(loc('px'), (innerHeight + 400) / (innerWidth * sim), 1 / sim)
    for (const target of [dye, injected]) {
      gl.bindTexture(gl.TEXTURE_2D, target.image)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, columns, rows, 0, gl.RGBA, gl.HALF_FLOAT, null)
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  }
  type Target = ReturnType<typeof buffer>
  function draw(id: number, output: Target | null, input: Target, second = input) {
    gl.uniform1i(pass, id)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, input.image)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, second.image)
    gl.bindFramebuffer(gl.FRAMEBUFFER, output?.fb ?? null)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const points = new Float32Array(32)
  // Bound both high-resolution passes to the recent path, with a margin
  // for projected velocity. No readback from the simulation is necessary.
  const path = new Float32Array(192 * 3)
  let cursor = 0
  let pending = 0,
    x = 0,
    y = 0,
    moved = -Infinity,
    lastSplat = -Infinity,
    frame = 0,
    previous = 0,
    lastPaint = 0
  function solve(ticks: number) {
    gl.uniform1f(dt, ticks)
    gl.uniform1i(count, pending)
    if (pending) gl.uniform4fv(impulses, points, 0, pending * 4)
    gl.viewport(0, 0, sim, sim)
    draw(0, scratch, velocity)
    draw(1, curl, scratch)
    draw(2, velocity, scratch, curl)
    draw(3, divergence, velocity)
    gl.bindFramebuffer(gl.FRAMEBUFFER, p.fb)
    gl.clear(gl.COLOR_BUFFER_BIT)
    draw(4, q, divergence, p)
    draw(4, p, divergence, q)
    draw(4, q, divergence, p)
    draw(5, scratch, velocity, q)
    draw(6, velocity, scratch)
    gl.viewport(0, 0, columns, rows)
    draw(0, injected, dye)
    draw(7, dye, scratch, injected)
    pending = 0
  }
  const present = (now: number, settled: boolean) => {
    lastPaint = now
    const time = now * 0.001
    gl.uniform1f(tint, crimsonMix())
    gl.uniform2f(pointer, x / innerWidth, 1 - y / innerHeight)
    gl.uniform2f(drift, Math.sin(time * 1.83), Math.cos(time * 2.62))
    let strength = Math.min(1, Math.max(0, (now - moved) / 180))
    if (contact !== null) strength = 1
    if (releasedAt) strength = Math.max(0, 1 - Math.max(0, now - releasedAt) / 340) ** 2
    gl.uniform1f(rest, 1.95 * strength)
    const w = canvas.width,
      h = canvas.height
    gl.viewport(0, 0, w, h)
    let x0 = x,
      x1 = x,
      y0 = y,
      y1 = y
    if (!settled) {
      for (let i = 0; i < path.length; i += 3) {
        if (!path[i] || now - path[i] > 980) continue
        x0 = Math.min(x0, path[i + 1])
        x1 = Math.max(x1, path[i + 1])
        y0 = Math.min(y0, path[i + 2])
        y1 = Math.max(y1, path[i + 2])
      }
    }
    const pad = settled ? 28 : Math.max(120, innerHeight * 0.26)
    const left = Math.max(0, Math.floor(((x0 - pad) * w) / innerWidth))
    const top = Math.max(0, Math.floor(((y0 - pad) * h) / innerHeight))
    const width = Math.min(w, Math.ceil(((x1 + pad) * w) / innerWidth)) - left
    const height = Math.min(h, Math.ceil(((y1 + pad) * h) / innerHeight)) - top
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(left, h - top - height, width, height)
    draw(9, null, dye)
    color.drawImage(canvas, left, top, width, height, left, top, width, height)
    draw(8, null, dye)
    gl.disable(gl.SCISSOR_TEST)
  }
  const idle = () => {
    const now = performance.now()
    if (releasedAt && now - releasedAt > 340) {
      reset()
      return
    }
    if (now - lastPaint >= 32) present(now, true)
  }
  function clearField() {
    for (const target of all) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb)
      gl.clear(gl.COLOR_BUFFER_BIT)
    }
  }
  function step(now: number) {
    // A tap needs only the contact highlight until a swipe injects dye.
    if (pending) lastSplat = now
    const settled = now - (contact !== null || releasedAt ? lastSplat : moved) > 1500
    if (settled) clearField()
    else solve(Math.max(1, Math.min(2, (now - previous) * 0.06)))
    previous = now
    present(now, settled)
    frame = settled ? 0 : requestAnimationFrame(step)
    if (settled) gsap.ticker.add(idle)
  }
  function reset() {
    cancelAnimationFrame(frame)
    gsap.ticker.remove(idle)
    moved = lastSplat = -Infinity
    contact = null
    releasedAt = 0
    path.fill(0)
    frame = pending = 0
    color!.clearRect(0, 0, fringe.width, fringe.height)
    clearField()
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    gl.clear(gl.COLOR_BUFFER_BIT)
    if (resizePending) allocate()
  }
  function move(e: PointerEvent | Touch) {
    if (document.hidden || document.documentElement.classList.contains('initializing')) return
    const now = performance.now()
    const dx = e.clientX - x,
      dy = y - e.clientY
    if (moved !== -Infinity && !dx && !dy) return
    x = e.clientX
    y = e.clientY
    path[cursor] = now
    path[cursor + 1] = x
    path[cursor + 2] = y
    cursor = (cursor + 3) % path.length
    if (moved !== -Infinity && (now - moved < 160 || Math.hypot(dx, dy) < 110)) {
      // Reconnect a fast departure after the simulation has gone to sleep.
      if (now - moved > 160 && Math.hypot(dx, dy) > 24) {
        points[0] = (x - 0.86 * dx) / innerWidth
        points[1] = 1 - (y + 0.86 * dy) / innerHeight
        points[2] = 0.67 * dx
        points[3] = 0.67 * dy
        pending = 1
      }
      const i = Math.min(pending, 7) * 4
      points[i] = x / innerWidth
      points[i + 1] = 1 - y / innerHeight
      points[i + 2] = dx
      points[i + 3] = dy
      pending = Math.min(8, pending + 1)
    }
    moved = now
    if (!frame) {
      gsap.ticker.remove(idle)
      previous = now
      frame = requestAnimationFrame(step)
    }
  }
  // Browsers can cancel pointer events as soon as scrolling starts. Listen
  // to the native single-touch stream without claiming the scroll gesture.
  function touch(e: TouchEvent) {
    if (document.hidden || document.documentElement.classList.contains('initializing')) return
    if (e.touches.length !== 1) {
      if (e.touches.length > 1 || e.type === 'touchcancel') reset()
      else if (contact !== null) {
        contact = null
        releasedAt = performance.now()
      }
      return
    }
    const finger = e.touches[0]
    if (e.type === 'touchstart') {
      contact = finger.identifier
      releasedAt = 0
      // Separate taps must never inject a velocity between their positions.
      moved = -Infinity
    }
    if (contact === finger.identifier) move(finger)
  }
  function pointerMove(e: PointerEvent) {
    if (e.pointerType === 'touch' || contact !== null) return
    if (releasedAt) reset()
    move(e)
  }
  function leave(e: PointerEvent) {
    if (e.pointerType !== 'touch' && contact === null && !releasedAt) reset()
  }
  resize()
  fringe.dataset.simulation = 'rim'
  canvas.dataset.simulation = 'ready'
  const gestures = ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const
  for (const event of gestures) window.addEventListener(event, touch, { passive: true, capture: true })
  window.addEventListener('pointermove', pointerMove, { passive: true })
  document.documentElement.addEventListener('pointerleave', leave)
  window.addEventListener('blur', reset)
  window.addEventListener('resize', resize)
  document.addEventListener('visibilitychange', reset)
  return () => {
    reset()
    delete canvas.dataset.simulation
    delete canvas.dataset.grid
    for (const event of gestures) window.removeEventListener(event, touch, true)
    window.removeEventListener('pointermove', pointerMove)
    document.documentElement.removeEventListener('pointerleave', leave)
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
    const mode = matchMedia('(prefers-reduced-motion:no-preference)')
    let release: (() => void) | undefined
    const sync = () => {
      release?.()
      release =
        mode.matches && !document.documentElement.classList.contains('initializing')
          ? simulate(ref.current!, fringe.current!)
          : undefined
    }
    sync()
    window.addEventListener('intro-end', sync)
    mode.addEventListener('change', sync)
    return () => {
      window.removeEventListener('intro-end', sync)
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
