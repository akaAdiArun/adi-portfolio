import { skyField } from './studio'

// This pass also works on direct article visits, where the Three.js scene
// isn't mounted. Draw only while the opening exposes the sky.
export function introSky(host: HTMLElement, signal: AbortSignal) {
  const canvas = document.createElement('canvas')
  const scale = Math.min(1, 800 / Math.max(innerWidth, innerHeight))
  canvas.width = Math.round(innerWidth * scale)
  canvas.height = Math.round(innerHeight * scale)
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
  host.append(canvas)
  const start = performance.now()
  let last = -Infinity
  let frame = 0
  const draw = (now: number) => {
    if (signal.aborted) return
    if (!document.hidden && now - last >= 1000 / 30) {
      last = now
      gl.uniform1f(time, 2.4 + (now - start) / 1000)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    frame = requestAnimationFrame(draw)
  }
  signal.addEventListener(
    'abort',
    () => {
      cancelAnimationFrame(frame)
      canvas.remove()
      gl.deleteProgram(program)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
    { once: true },
  )
  draw(start)
}
