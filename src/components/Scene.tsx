import { crimsonMix } from './palette'
import { reportScene } from './sceneReadiness'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei/core/PerformanceMonitor'
import { useFBO } from '@react-three/drei/core/Fbo'
import {
  BallCollider,
  Physics,
  RigidBody,
  useBeforePhysicsStep,
  type RapierRigidBody,
} from '@react-three/rapier'
import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import * as T from 'three'
import { vertex, fragment, skyVertex, skyFragment, waveRegion, waveTime } from './studio'

type Props = { active: boolean; lost: () => void }
type Form = [number, number, number, number, number, number, number, number]
// Normalized screen centre, depth, radius, finish, tubing, initial pitch and yaw.
// A tube of zero denotes a solid orb. Finish 3 samples the opaque prepass.
const wide: Form[] = [
  [-0.01, 0.64, 1, 1.85, 1, 0.31, 0.81, -0.42],
  [0.095, 0.12, 0, 0.74, 3, 0, 0, 0],
  [0.16, 0.43, -1, 1.33, 2, 0.39, -0.37, 0.88],
  [0.195, 0.98, 0.5, 1.72, 0, 0.28, 0.62, 0.77],
  [0.25, 0.18, -0.9, 0.43, 1, 0, 0, 0],
  [0.315, 0.66, 1, 0.85, 3, 0, 0, 0],
  [0.38, 0.12, 0.3, 1.95, 0, 0.27, 0.73, -0.53],
  [0.42, 0.93, -0.5, 0.82, 2, 0, 0, 0],
  [0.505, 0.56, 0.9, 2.26, 1, 0.32, -0.68, 0.64],
  [0.56, 0.02, -0.6, 0.78, 3, 0, 0, 0],
  [0.61, 0.88, 0.2, 0.51, 0, 0, 0, 0],
  [0.675, 0.37, -0.75, 1.22, 3, 0.36, 0.38, 0.5],
  [0.738, 0.9, 1.1, 1.88, 2, 0.31, 0.93, -0.47],
  [0.81, 0.18, 0.4, 1.28, 1, 0, 0, 0],
  [0.86, 0.63, -0.7, 0.65, 3, 0, 0, 0],
  [0.962, 0.55, 0.55, 2.01, 0, 0.34, -0.67, -0.55],
  [0.99, 0.02, -0.5, 0.5, 2, 0, 0, 0],
]
const narrow: Form[] = [
  [0.08, 0.14, 0.55, 1.67, 0, 0.32, 0.2, 0.88],
  [0.71, 0.04, 0.15, 0.82, 3, 0, 0, 0],
  [0.23, 0.49, -0.25, 0.72, 2, 0, 0, 0],
  [0.73, 0.43, 0.35, 1.95, 1, 0.32, -0.85, 0.45],
  [0.04, 0.76, 0.6, 0.88, 3, 0, 0, 0],
  [0.44, 1, 0.27, 1.7, 2, 0.33, -0.3, -0.55],
  [0.96, 0.83, -0.5, 0.73, 0, 0, 0, 0],
  [0.34, 0.23, -1, 0.38, 1, 0, 0, 0],
]
const segments = Array.from({ length: 12 }, (_, i) => (Math.PI * i) / 6)
function Bodies({ active, ready, lost }: Props & { ready: () => void }) {
  const gl = useThree((s) => s.gl)
  const width = useThree((s) => s.viewport.width)
  const height = useThree((s) => s.viewport.height)
  const small = width / height < 1.55
  const forms = small ? narrow : wide
  const target = useFBO(small ? 540 : 960, Math.round(((small ? 540 : 960) * height) / width), {
    type: T.UnsignedByteType,
  })
  const finishes = useRef<(T.ShaderMaterial | null)[]>([])
  const glass = useRef<(T.Mesh | null)[]>([])
  const bodies = useRef<(RapierRigidBody | null)[]>([])
  const started = useRef(false)
  const compiling = useRef(false)
  const compiled = useRef(false)
  const rig = useMemo(
    () => ({
      pointer: { value: new T.Vector2(100, 100) },
      resolution: { value: new T.Vector2() },
      elapsed: { value: 0 },
      crimson: { value: 0 },
    }),
    [],
  )
  const aim = useMemo(() => new T.Vector2(100, 100), [])
  const simulation = useRef(0)
  const sky = useRef<T.ShaderMaterial>(null)
  const skyUniforms = useMemo(
    () => ({
      waveTime: { value: 0 },
      waveRect: { value: new Float32Array(4) },
      wavePixels: { value: new T.Vector2() },
    }),
    [],
  )
  const layout = useMemo(() => {
    const factor = Math.min(1, width / height / (small ? 1 : 2.45))
    return forms.map(([u, v, z, size, kind, tube, rx, ry], i) => {
      const radius = size * factor
      const k = (19 - z) / 19
      const position: [number, number, number] = [(u - 0.5) * width * k, (0.5 - v) * height * k, z]
      const rotation: [number, number, number] = [rx, ry, i * 1.82]
      const uniforms = {
        ...rig,
        kind: { value: kind },
        behind: { value: kind === 3 ? target.texture : null },
      }
      return { radius, kind, tube, position, rotation, uniforms }
    })
  }, [width, height, forms, rig, target, small])
  useEffect(() => {
    function move(e: PointerEvent) {
      const b = gl.domElement.getBoundingClientRect()
      aim.set(((e.clientX - b.left) / b.width - 0.5) * width, (0.5 - (e.clientY - b.top) / b.height) * height)
    }
    function leave() {
      aim.set(100, 100)
    }
    const el = gl.domElement
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerleave', leave)
    el.addEventListener('webglcontextlost', lost)
    return () => {
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerleave', leave)
      el.removeEventListener('webglcontextlost', lost)
    }
  }, [aim, width, height, gl, lost])
  useBeforePhysicsStep(() => {
    if (!active) return
    const dt = 1 / 60
    // Slow only the ambient motion. Keep the sky, collisions and pointer on real time.
    simulation.current += dt
    const drift = 0.74
    const t = simulation.current * drift
    rig.pointer.value.lerp(aim, 0.17)
    layout.forEach(({ position, radius }, i) => {
      const b = bodies.current[i]
      if (!b) return
      const p = b.translation(),
        mass = b.mass()
      const phi = i * 2.4,
        size = small ? 0.66 : 1
      const dx = p.x - aim.x,
        dy = p.y - aim.y
      const push = 18 * Math.exp(-(dx * dx + dy * dy) / (radius + 1.35))
      const x = position[0] + size * (1.04 * Math.sin(0.51 * t + phi) + 0.56 * Math.sin(0.88 * t - phi))
      const y = position[1] + size * (0.86 * Math.sin(0.61 * t - phi) + 0.44 * Math.cos(0.82 * t + phi))
      const z = position[2] + 0.52 * Math.cos(t * 0.49 + phi)
      b.applyImpulse(
        {
          x: (2.6 * (x - p.x) + dx * push) * mass * dt,
          y: (2.6 * (y - p.y) + dy * push) * mass * dt,
          z: 2.3 * (z - p.z) * mass * dt,
        },
        true,
      )
      const torque = mass * dt * drift
      b.applyTorqueImpulse(
        {
          x: Math.sin(t * 0.68 + phi) * torque * 0.32,
          y: Math.cos(t * 0.53 + phi) * torque * 0.35,
          z: 0.085 * torque,
        },
        true,
      )
    })
  })
  useFrame(({ scene, camera, invalidate }) => {
    // Defer the first synchronous uniform lookup until both refraction and
    // screen programs have linked, keeping the loader free to paint.
    if (!compiled.current) {
      if (!compiling.current) {
        compiling.current = true
        gl.setRenderTarget(target)
        const refraction = gl.compileAsync(scene, camera)
        gl.setRenderTarget(null)
        Promise.all([refraction, gl.compileAsync(scene, camera)]).then(() => {
          compiled.current = true
          invalidate()
        }, lost)
      }
      return
    }
    if (
      started.current &&
      (!active ||
        (document.documentElement.classList.contains('initializing') &&
          !document.documentElement.classList.contains('revealing')))
    )
      return
    // The refraction prepass and the final render use the same screen-space sky.
    if (sky.current) {
      const { uniforms } = sky.current
      uniforms.waveTime.value = waveTime()
      uniforms.wavePixels.value.set(innerWidth * devicePixelRatio, innerHeight * devicePixelRatio)
      waveRegion(gl.domElement.getBoundingClientRect(), uniforms.waveRect.value)
    }
    const tint = crimsonMix()
    finishes.current.forEach((material) => {
      if (!material) return
      material.uniforms.crimson.value = tint
      material.uniforms.elapsed.value = simulation.current
    })
    gl.getDrawingBufferSize(rig.resolution.value)
    // Refract the actual moving scene. No glass can sample the target it writes to.
    glass.current.forEach((mesh) => {
      if (mesh) mesh.visible = false
    })
    gl.setRenderTarget(target)
    gl.render(scene, camera)
    gl.setRenderTarget(null)
    glass.current.forEach((mesh) => {
      if (mesh) mesh.visible = true
    })
    gl.render(scene, camera)
    if (!started.current) {
      started.current = true
      reportScene('physics')
      requestAnimationFrame(() => {
        ready()
        reportScene('frame')
      })
    }
  }, 1)
  return (
    <>
      <mesh frustumCulled={false} renderOrder={-1}>
        <planeGeometry args={[2, 2]} />
        <shaderMaterial
          vertexShader={skyVertex}
          fragmentShader={skyFragment}
          ref={sky}
          uniforms={skyUniforms}
          depthWrite={false}
        />
      </mesh>
      {layout.map(({ position, radius, rotation, kind, tube, uniforms }, i) => (
        <RigidBody
          key={i + '-' + small}
          ref={(b) => {
            bodies.current[i] = b
          }}
          position={position}
          rotation={rotation}
          colliders={false}
          linearDamping={1.55}
          angularDamping={1.05}
          restitution={0.68}
          friction={0.28}
          canSleep={false}
        >
          {tube ? (
            segments.map((a) => (
              <BallCollider
                key={a}
                args={[radius * tube]}
                position={[Math.cos(a) * radius * (1 - tube), Math.sin(a) * radius * (1 - tube), 0]}
              />
            ))
          ) : (
            <BallCollider args={[radius]} />
          )}
          <mesh
            ref={(mesh) => {
              glass.current[i] = kind === 3 ? mesh : null
            }}
          >
            {tube ? (
              <torusGeometry args={[radius * (1 - tube), radius * tube, small ? 32 : 56, small ? 84 : 148]} />
            ) : (
              <sphereGeometry args={[radius, 56, 40]} />
            )}
            <shaderMaterial
              ref={(material) => {
                finishes.current[i] = material
              }}
              uniforms={uniforms}
              vertexShader={vertex}
              fragmentShader={fragment}
            />
          </mesh>
        </RigidBody>
      ))}
    </>
  )
}

export default function Scene(props: Props) {
  const [ready, setReady] = useState(false)
  const initial = Math.min(devicePixelRatio, matchMedia('(pointer:coarse)').matches ? 1.3 : 1.65)
  const [dpr, setDpr] = useState(initial)
  return (
    <Canvas
      resize={{ offsetSize: true }}
      data-ready={ready}
      dpr={dpr}
      frameloop={props.active ? 'always' : 'demand'}
      gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
      camera={{ position: [0, 0, 19], fov: 25, near: 1, far: 40 }}
    >
      <PerformanceMonitor
        bounds={() => [30, 54]}
        onDecline={() => setDpr(Math.max(0.8, initial * 0.7))}
        onIncline={() => setDpr(initial)}
      />
      <Suspense fallback={null}>
        <Physics gravity={[0, 0, 0]} paused={!props.active} timeStep={1 / 60}>
          <Bodies {...props} ready={() => setReady(true)} />
        </Physics>
      </Suspense>
    </Canvas>
  )
}
