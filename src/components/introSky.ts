import { filmGrain, skyField, waveRegion, waveTime } from './studio'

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

// Only the wave field is copied. Glyphs stay in the browser's text layer,
// with their original font metrics, selection and accessibility semantics.
function ink(selector: string) {
  const host = document.querySelector<HTMLElement>(selector)
  if (!host) return
  const layer = document.createElement('canvas')
  layer.className = 'waveInk'
  layer.setAttribute('aria-hidden', 'true')
  const ctx = layer.getContext('2d', { alpha: false })
  if (!ctx) return
  host.append(layer)
  return {
    paint(source: HTMLCanvasElement, surface: ReturnType<typeof pixels>) {
      // Crop the part behind these glyphs, including any GSAP scale or
      // translation. Canvas resolution only changes sample density.
      const box = layer.getBoundingClientRect()
      if (!box.width || !box.height) return
      const crop = pixels(box, surface.scale)
      // Keep a stable backing store while the greeting contracts. At rest
      // copy pixels one-to-one with no filtering between neighbouring grains.
      const scaled = Math.abs(box.width - layer.clientWidth) > 1
      const width = scaled ? Math.round(layer.clientWidth * surface.scale) : crop.width
      const height = scaled ? Math.round(layer.clientHeight * surface.scale) : crop.height
      if (layer.width !== width) layer.width = width
      if (layer.height !== height) layer.height = height
      ctx.drawImage(
        source,
        crop.left - surface.left,
        crop.top - surface.top,
        crop.width,
        crop.height,
        0,
        0,
        width,
        height,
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
    ${skyField}
    uniform ivec2 grid;
    out vec3 charcoal;
    void main(){
      // A pair of triangles per cell. Evaluate only the smooth lighting at
      // the vertices, then interpolate in high precision across the panel.
      const ivec2 corners[6]=ivec2[6](ivec2(0,0),ivec2(1,0),ivec2(0,1),
                                       ivec2(0,1),ivec2(1,0),ivec2(1,1));
      int cell=gl_VertexID/6;
      ivec2 point=ivec2(cell%grid.x,cell/grid.x)+corners[gl_VertexID%6];
      vec2 uv=vec2(point)/vec2(grid);
      charcoal=atmosphere(uv);
      gl_Position=vec4(uv*2.-1.,0.,1.);
    }`,
  )
  attach(
    gl.FRAGMENT_SHADER,
    `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 charcoal;
    uniform vec2 origin;
    out vec4 color;
    ${filmGrain}
    void main(){ color=vec4(charcoal+grainAt(origin+gl_FragCoord.xy),1.); }`,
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
  const origin = gl.getUniformLocation(program, 'origin')
  const limit = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number
  const region = new Float32Array(4)
  const intro = document.querySelector<HTMLElement>('.intro')!
  const surround = intro.querySelector<HTMLElement>('.introSky')!
  const copy = document.querySelector<HTMLElement>('.hero .copy')
  const footer = document.querySelector<HTMLElement>('#contact')!
  const initializing = () => document.documentElement.classList.contains('initializing')
  const signature = initializing()
    ? [ink('.signature b:first-child'), ink('.signature b:last-child'), ink('.number')]
    : []
  const greeting = initializing() ? [ink('.greeting b:first-child'), ink('.greeting b:last-child')] : []
  const title = [ink('.copy h1 span'), ink('.copy h1 b'), ink('.copy p')]

  let showTitle = false
  let showFooter = false
  let frame = 0
  let last = -1
  let previousScroll = 0
  let display: HTMLElement | null = null
  // Budget for a full UHD transition. Only the visible section is allocated
  // after the intro, independent of document length or the 3D render scale.
  const resize = (surface: DOMRectReadOnly) => {
    const { width, height } = surface
    const scale = Math.min(
      devicePixelRatio,
      limit / Math.max(width, height),
      Math.sqrt(9_000_000 / (width * height)),
    )
    const raster = pixels(surface, scale)
    if (canvas.width !== raster.width) canvas.width = raster.width
    if (canvas.height !== raster.height) canvas.height = raster.height
    gl.viewport(0, 0, raster.width, raster.height)
    gl.uniform2f(origin, raster.left, Math.round(innerHeight * scale) - raster.bottom)
    return raster
  }
  const draw = () => {
    frame = requestAnimationFrame(draw)
    const tick = waveTime()
    const opening = initializing()
    // Update the cutout position on every scroll frame, even between sky ticks.
    if (tick === last && scrollY === previousScroll) return
    last = tick
    previousScroll = scrollY
    const phase = intro.dataset.phase
    const framing = phase === 'frame' || phase === 'reveal'
    const host = opening && framing ? surround : !opening && showFooter ? footer : null
    if (display !== host) {
      canvas.remove()
      display = host
      host?.append(canvas)
    }
    const surface = (host ?? (opening ? surround : copy))?.getBoundingClientRect()
    if (!surface?.width || !surface.height) return
    const raster = resize(surface)
    // The lighting grid follows viewport space, with extra samples on large
    // displays. It never sets the resolution of the grain or the text.
    const columns = Math.ceil(surface.width / Math.min(12, innerWidth / 192))
    const rows = Math.ceil(surface.height / Math.min(12, innerHeight / 96))
    gl.uniform2i(grid, columns, rows)
    gl.uniform4fv(rect, waveRegion(surface, region))
    gl.uniform1f(time, tick)
    gl.drawArrays(gl.TRIANGLES, 0, 6 * columns * rows)
    if (opening) {
      if (!framing) signature.forEach((layer) => layer?.paint(canvas, raster))
      if (phase === 'greeting' || framing) greeting.forEach((layer) => layer?.paint(canvas, raster))
    }
    if (showTitle && (!opening || phase === 'reveal')) title.forEach((layer) => layer?.paint(canvas, raster))
  }

  function sync() {
    if (!document.hidden && (initializing() || showTitle || showFooter)) {
      if (!frame) frame = requestAnimationFrame(draw)
    } else {
      cancelAnimationFrame(frame)
      frame = 0
      last = -1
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
    window.removeEventListener('intro-end', revealed)
    document.removeEventListener('visibilitychange', sync)
    for (const layer of [...signature, ...greeting, ...title]) layer?.remove()
    canvas.remove()
    gl.deleteProgram(program)
    gl.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
