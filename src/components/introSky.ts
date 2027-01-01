import { filmGrain, skyField, waveLight, waveRegion, waveTime } from './studio'

// Reuse the compositor's capability check instead of creating and losing
// another GPU context on the critical path to the first scene.
let available: boolean | undefined
export function supportsScene() {
  if (available !== undefined) return available
  const probe = document.createElement('canvas').getContext('webgl2')
  available = !!probe
  probe?.getExtension('WEBGL_lose_context')?.loseContext()
  return available
}

// Snap both edges, as the compositor does. Rounding just the height can
// stretch the grain by one row when a footer starts on a fractional pixel.
function pixels(box: DOMRectReadOnly, scale: number) {
  const left = Math.round(box.left * scale)
  const top = Math.round(box.top * scale)
  const bottom = Math.round(box.bottom * scale)
  return {
    scale,
    left,
    top,
    bottom,
    width: Math.max(1, Math.round(box.right * scale) - left),
    height: Math.max(1, bottom - top),
  }
}

// The browser paints and selects real text. Each aperture only owns a 2D
// crop of the shared WebGL frame, never a shader, clock or animation loop.
function aperture(host: HTMLElement) {
  const layer = document.createElement('canvas')
  const ink = host.hasAttribute('data-wave-ink')
  layer.className = ink ? 'waveInk' : 'waveSky'
  layer.setAttribute('aria-hidden', 'true')
  const ctx = layer.getContext('2d', { alpha: false })
  if (!ctx) return
  const intro = host.closest('.intro')
  const greeting = host.closest('.greeting')
  const scales = greeting || host.hasAttribute('data-assemble')
  let previous: DOMRectReadOnly | undefined
  return {
    host,
    layer,
    intro,
    accepts(phase: string | undefined) {
      if (!intro) return !phase || phase === 'reveal'
      if (!phase) return false
      const framing = phase === 'frame' || phase === 'reveal'
      if (!ink) return framing
      return greeting ? phase === 'greeting' || framing : !framing
    },
    measure() {
      // Read all transformed bounds before changing any canvas dimensions.
      const box = layer.getBoundingClientRect()
      const changed =
        !previous ||
        box.x !== previous.x ||
        box.y !== previous.y ||
        box.width !== previous.width ||
        box.height !== previous.height
      previous = box
      return { box, changed }
    },
    paint(source: HTMLCanvasElement, crop: ReturnType<typeof pixels>) {
      // The greeting and section titles scale. Avoid reallocating their backing stores
      // per frame. At rest every output pixel comes from one source pixel.
      const width = scales ? Math.round(layer.clientWidth * crop.scale) : crop.width
      const height = scales ? Math.round(layer.clientHeight * crop.scale) : crop.height
      if (layer.width !== width) layer.width = width
      if (layer.height !== height) layer.height = height
      ctx.drawImage(source, crop.left, crop.top, crop.width, crop.height, 0, 0, width, height)
    },
    detach() {
      layer.remove()
      layer.width = layer.height = 1
      previous = undefined
    },
  }
}

// One low-power pass serves the visible surfaces, even on project routes
// without a Three.js scene. The sky and ink use the scene's exact GLSL field.
export function installAtmosphere() {
  if (matchMedia('(forced-colors: active)').matches || !CSS.supports('mix-blend-mode', 'lighten')) return
  const canvas = document.createElement('canvas')
  canvas.className = 'waveSource'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'low-power' })
  available = !!gl
  if (!gl) return
  const program = gl.createProgram()
  if (!program) return
  const attach = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) return
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(
    gl.VERTEX_SHADER,
    `#version 300 es
    ${skyField}
    uniform ivec2 grid;
    out vec3 parameters;
    void main(){
      // One strip per row with a degenerate join. Adjacent cells share
      // edge vertices, cutting field evaluations by almost two thirds.
      int stride=2*(grid.x+2);
      int row=gl_VertexID/stride;
      int n=clamp(gl_VertexID%stride-1,0,2*grid.x+1);
      ivec2 point=ivec2(n/2,row+1-(n%2));
      vec2 uv=vec2(point)/vec2(grid);
      parameters=waveParameters(uv);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`,
  )
  attach(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 parameters;
    out vec4 color;
    ${waveLight}
    ${filmGrain}
    void main(){ color=vec4(atmosphere(parameters)+grainAt(gl_FragCoord.xy),1.); }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const time = gl.getUniformLocation(program, 'waveTime')
  const rect = gl.getUniformLocation(program, 'waveRect')
  const grid = gl.getUniformLocation(program, 'grid')
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
  const region = new Float32Array(4)
  const intro = document.querySelector<HTMLElement>('.intro')!
  const targets = new Map<HTMLElement, NonNullable<ReturnType<typeof aperture>>>()
  const visible = new Set<NonNullable<ReturnType<typeof aperture>>>()
  const initializing = () => document.documentElement.classList.contains('initializing')
  let frame = 0
  let last = -1
  let lastScale = 0

  // One bounded viewport, independent of document length and heading count.
  // Render only occupied rectangles. A heading and the footer can share a
  // frame without either inheriting the other's origin or sampling scale.
  const draw = () => {
    frame = requestAnimationFrame(draw)
    const tick = waveTime()
    const phase = initializing() ? intro.dataset.phase : undefined
    const scale = Math.min(
      devicePixelRatio,
      limit / Math.max(innerWidth, innerHeight),
      Math.sqrt(9_000_000 / (innerWidth * innerHeight)),
    )
    const width = Math.round(innerWidth * scale)
    const height = Math.round(innerHeight * scale)
    const resized = canvas.width !== width || canvas.height !== height || lastScale !== scale
    const updates = []
    for (const target of visible) {
      if (!target.accepts(phase)) continue
      const { box, changed } = target.measure()
      if (!changed && !resized && last === tick) continue
      if (!box.width || !box.height) continue
      updates.push({ target, box, crop: pixels(box, scale) })
    }
    if (!updates.length) return
    last = tick
    lastScale = scale
    if (canvas.width !== width) canvas.width = width
    if (canvas.height !== height) canvas.height = height
    gl.uniform1f(time, tick)
    // gl_FragCoord is already in display pixels, with a bottom-left origin.
    for (const { box, crop } of updates) {
      gl.viewport(crop.left, height - crop.bottom, crop.width, crop.height)
      gl.uniform4fv(rect, waveRegion(box, region))
      const columns = Math.ceil(box.width / Math.min(12, innerWidth / 192))
      const rows = Math.ceil(box.height / Math.min(12, innerHeight / 96))
      gl.uniform2i(grid, columns, rows)
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 2 * (columns + 2) * rows)
    }
    for (const { target, crop } of updates) target.paint(canvas, crop)
  }

  function sync() {
    if (!document.hidden && visible.size) {
      if (!frame) frame = requestAnimationFrame(draw)
    } else {
      cancelAnimationFrame(frame)
      frame = 0
      last = -1
    }
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      const target = targets.get(entry.target as HTMLElement)
      if (!target || !target.host.isConnected) continue
      if (entry.isIntersecting) {
        visible.add(target)
        target.host.append(target.layer)
      } else if (visible.delete(target)) {
        target.detach()
      }
    }
    sync()
  })
  // Keep the GL program, surround and footer alive through page commits.
  function refreshTargets() {
    for (const [host, target] of targets) {
      if (host.isConnected) continue
      observer.unobserve(host)
      visible.delete(target)
      targets.delete(host)
      target.detach()
    }
    for (const host of document.querySelectorAll<HTMLElement>('[data-wave-ink], [data-wave-sky]')) {
      if (targets.has(host)) continue
      const target = aperture(host)
      if (!target || (target.intro && !initializing())) continue
      targets.set(host, target)
      observer.observe(host)
    }
    sync()
  }
  refreshTargets()
  window.addEventListener('page-apertures', refreshTargets)
  function revealed() {
    for (const [host, target] of targets) {
      if (!target.intro) continue
      observer.unobserve(host)
      visible.delete(target)
      targets.delete(host)
      target.detach()
    }
    last = -1
    sync()
  }
  window.addEventListener('intro-end', revealed, { once: true })
  document.addEventListener('visibilitychange', sync)
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    window.removeEventListener('page-apertures', refreshTargets)
    window.removeEventListener('intro-end', revealed)
    document.removeEventListener('visibilitychange', sync)
    for (const target of visible) target.detach()
    visible.clear()
    targets.clear()
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
