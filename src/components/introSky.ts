import { skyField } from './studio'

// Only the wave field is copied. Glyphs stay in the browser's text layer,
// with their original font metrics, selection and accessibility semantics.
function ink(selector: string, offset = 0, span = 1) {
  const host = document.querySelector<HTMLElement>(selector)
  if (!host) return
  const layer = document.createElement('canvas')
  layer.className = 'waveInk'
  layer.setAttribute('aria-hidden', 'true')
  layer.width = Math.ceil(432 * span)
  layer.height = 96
  const ctx = layer.getContext('2d', { alpha: false })
  if (!ctx) return
  host.append(layer)
  return {
    paint(source: HTMLCanvasElement) {
      ctx.drawImage(
        source,
        source.width * offset,
        0,
        source.width * span,
        source.height,
        0,
        0,
        layer.width,
        layer.height,
      )
    },
    remove: () => layer.remove(),
  }
}

// One low-power pass serves the visible surfaces, even on project routes
// without a Three.js scene. The sky and ink use the scene's exact GLSL field.
export function installAtmosphere() {
  if (matchMedia('(forced-colors: active)').matches || !CSS.supports('mix-blend-mode', 'lighten')) return
  const canvas = document.createElement('canvas')
  canvas.className = 'waveSky'
  canvas.setAttribute('aria-hidden', 'true')
  const gl = canvas.getContext('webgl2', { antialias: false, depth: false, powerPreference: 'low-power' })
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
    out vec2 st;
    void main(){
      st=vec2((gl_VertexID<<1)&2,gl_VertexID&2);
      gl_Position=vec4(st*2.-1.,0.,1.);
    }`,
  )
  attach(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    in vec2 st;
    uniform float elapsed;
    out vec4 color;
    ${skyField}
    void main(){ color=vec4(atmosphere(st,elapsed),1.); }`,
  )
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return
  }
  gl.useProgram(program)
  const time = gl.getUniformLocation(program, 'elapsed')
  const intro = document.querySelector<HTMLElement>('.intro')!
  const surround = intro.querySelector<HTMLElement>('.introSky')!
  const copy = document.querySelector<HTMLElement>('.hero .copy')
  const footer = document.querySelector<HTMLElement>('#contact')!
  const initializing = () => document.documentElement.classList.contains('initializing')
  const signature = initializing()
    ? [
        ink('.signature b:first-child', 0, 0.6),
        ink('.signature b:last-child', 0.6, 0.4),
        ink('.number', 0.25, 0.5),
      ]
    : []
  const greeting = initializing()
    ? [ink('.greeting b:first-child', 0, 0.57), ink('.greeting b:last-child', 0.57, 0.43)]
    : []
  const title = [ink('.copy h1 span', 0, 0.24), ink('.copy h1 b', 0.24, 0.76), ink('.copy p')]

  let showTitle = false
  let showFooter = false
  let frame = 0
  let elapsed = 0
  let last = 0
  let display: HTMLElement | null = null
  let sizeChanged = true
  const resize = () => {
    const scale = display ? Math.min(1, 800 / Math.max(display.clientWidth, display.clientHeight)) : 1
    canvas.width = display ? Math.max(1, Math.round(display.clientWidth * scale)) : 432
    canvas.height = display ? Math.max(1, Math.round(display.clientHeight * scale)) : 96
    gl.viewport(0, 0, canvas.width, canvas.height)
    sizeChanged = false
  }
  const bounds = new ResizeObserver(() => {
    sizeChanged = true
  })
  const draw = (now: number) => {
    frame = requestAnimationFrame(draw)
    if (last && now - last < 1000 / 30 - 1) return
    if (last) elapsed += Math.min(now - last, 100) / 1000
    last = now
    const opening = initializing()
    const phase = intro.dataset.phase
    const framing = phase === 'frame' || phase === 'reveal'
    const host = opening && framing ? surround : !opening && showFooter ? footer : null
    if (display !== host) {
      bounds.disconnect()
      canvas.remove()
      display = host
      if (host) {
        host.append(canvas)
        bounds.observe(host)
      }
      sizeChanged = true
    }
    if (sizeChanged) resize()
    gl.uniform1f(time, elapsed)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    if (opening) {
      if (!framing) signature.forEach((layer) => layer?.paint(canvas))
      if (phase === 'greeting' || framing) greeting.forEach((layer) => layer?.paint(canvas))
    }
    if (showTitle && (!opening || phase === 'reveal')) title.forEach((layer) => layer?.paint(canvas))
  }

  function sync() {
    if (!document.hidden && (initializing() || showTitle || showFooter)) {
      if (!frame) frame = requestAnimationFrame(draw)
    } else {
      cancelAnimationFrame(frame)
      frame = last = 0
    }
  }
  const observer = new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.target === copy) showTitle = entry.isIntersecting
      if (entry.target === footer) showFooter = entry.isIntersecting
    }
    sync()
  })
  if (copy) observer.observe(copy)
  observer.observe(footer)
  function revealed() {
    for (const layer of [...signature, ...greeting]) layer?.remove()
    sync()
  }
  window.addEventListener('intro-end', revealed, { once: true })
  document.addEventListener('visibilitychange', sync)
  sync()
  return () => {
    cancelAnimationFrame(frame)
    observer.disconnect()
    bounds.disconnect()
    window.removeEventListener('intro-end', revealed)
    document.removeEventListener('visibilitychange', sync)
    for (const layer of [...signature, ...greeting, ...title]) layer?.remove()
    canvas.remove()
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
