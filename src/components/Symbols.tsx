import { Canvas, useFrame, useThree } from '@react-three/fiber'
import {
  Physics,
  RigidBody,
  BallCollider,
  CuboidCollider,
  type RapierRigidBody,
  useBeforePhysicsStep,
} from '@react-three/rapier'
import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import * as T from 'three'
import { marks } from './marks'
import { crimsonMix } from './palette'

const blue = new T.Color('#164df6')
const red = new T.Color('#d30937')
const ink = new T.Color('#17191e')
const paper = new T.Color('#fafaf7')

// Two printed faces share a single sharp alpha mask, independent of the
// viewport and accent. Only material colors change as the palette cycles.
function stamp(path: string) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.scale(256 / 24, 256 / 24)
  ctx.fillStyle = 'white'
  ctx.fill(new Path2D(path))
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 2
  return texture
}

// Wait for a real mesh draw, including on cold jumps past the preload zone.
function painted({ domElement }: T.WebGLRenderer) {
  if (!domElement.dataset.painted) domElement.dataset.painted = 'true'
}

function Medallion({ index, radius }: { index: number; radius: number }) {
  const face = useMemo(() => stamp(marks[index].path), [index])
  useEffect(() => () => face.dispose(), [face])
  const shell = useRef<T.MeshStandardMaterial>(null)
  const print = useRef<T.MeshBasicMaterial>(null)
  function tint() {
    const accent = index % 3 === 0 ? shell.current : index % 3 === 1 ? print.current : null
    accent?.color.lerpColors(blue, red, crimsonMix())
  }
  useLayoutEffect(tint, [index])
  useBeforePhysicsStep(tint)
  return (
    <group scale={radius} name={marks[index].title}>
      <mesh rotation={[Math.PI / 2, 0, 0]} onAfterRender={index === 4 ? painted : undefined}>
        <cylinderGeometry args={[1, 1, 0.24, 64]} />
        <meshStandardMaterial metalness={0.6} roughness={0.27} color="#858997" />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.97, 0.97, 0.29, 64]} />
        <meshStandardMaterial
          ref={shell}
          color={index % 3 === 1 ? paper : ink}
          metalness={0.14}
          roughness={0.28}
        />
      </mesh>
      <mesh>
        <torusGeometry args={[0.954, 0.065, 10, 64]} />
        <meshStandardMaterial metalness={0.58} roughness={0.21} color="#d4d4de" />
      </mesh>
      {[0, Math.PI].map((angle, i) => (
        <mesh key={i} position={[0, 0, i ? -0.15 : 0.15]} rotation={[0, angle, 0]}>
          <planeGeometry args={[1.16, 1.16]} />
          <meshBasicMaterial
            ref={i === 0 ? print : undefined}
            color={i && index % 3 === 1 ? ink : paper}
            map={face}
            transparent
            depthWrite={false}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}

// At z=0 the camera sees ten world units vertically. Keep the launch
// corridors outside the heading at every aspect ratio. Recycle the same
// seven rigid bodies below the crop instead of allocating on a timer.
function Toss({ active }: { active: boolean }) {
  const canvas = useThree((s) => s.gl.domElement)
  // At the footer only a strip of the closing scene may still be on
  // screen. Keep its physics continuous but shade only that strip.
  useFrame(({ gl, size }) => {
    const box = canvas.getBoundingClientRect()
    const bottom = Math.max(0, Math.floor(box.bottom - innerHeight))
    const top = Math.min(size.height, Math.ceil(box.bottom))
    const height = Math.max(0, top - bottom)
    gl.setScissorTest(active && height < size.height)
    if (active && height < size.height) gl.setScissor(0, bottom, size.width, height)
  })
  const invalidate = useThree((s) => s.invalidate)
  // Inside the physics Suspense boundary, draw a real frame on demand to
  // upload textures and compile materials without advancing the simulation.
  useLayoutEffect(() => {
    const lost = () => canvas.removeAttribute('data-painted')
    const restored = () => invalidate()
    canvas.addEventListener('webglcontextlost', lost)
    canvas.addEventListener('webglcontextrestored', restored)
    invalidate()
    return () => {
      canvas.removeEventListener('webglcontextlost', lost)
      canvas.removeEventListener('webglcontextrestored', restored)
      lost()
    }
  }, [canvas, invalidate])
  const width = useThree((s) => s.viewport.width)
  const small = useThree((s) => s.size.width <= 760)
  const barrier = width * (small ? 0.345 : 0.316)
  const bodies = useRef<(RapierRigidBody | null)[]>([])
  const pointer = useRef<{ x: number; y: number } | null>(null)
  const radius = Math.min(1, width * (small ? 0.056 : 0.043))
  // On a return through a narrow strip, the whole paused group may have
  // drifted below it. Re-stage only the nearest unseen body at that edge.
  const entering = useRef(false)
  useLayoutEffect(() => {
    entering.current = active
  }, [active])
  function alignEntry() {
    const box = canvas.getBoundingClientRect()
    const edge = box.top > 0 ? 1 : -1
    const strip = (10 * (edge === 1 ? innerHeight - box.top : box.bottom)) / box.height
    if (strip <= 0 || strip > 2) return
    let nearest: RapierRigidBody | null = null
    let distance = Infinity
    for (const body of bodies.current) {
      if (!body) continue
      const gap = 5 - edge * body.translation().y
      if (gap < distance) {
        nearest = body
        distance = gap
      }
    }
    if (!nearest || (distance >= -radius && distance <= strip + radius)) return
    const side = Math.sign(nearest.translation().x)
    nearest.setTranslation({ x: side * width * 0.405, y: edge * (5 - radius), z: 0 }, true)
    nearest.setRotation(new T.Quaternion().setFromEuler(new T.Euler(-0.24, side * 0.33, side * 0.18)), true)
    nearest.setLinvel({ x: side * width * 0.06, y: edge === 1 ? -1.1 : 3.2, z: 0 }, true)
  }
  useEffect(() => {
    if (!active) return
    function move(event: PointerEvent) {
      if (event.pointerType !== 'mouse') return
      const box = canvas.getBoundingClientRect()
      pointer.current = {
        x: ((event.clientX - box.left) / box.width - 0.5) * width,
        y: (0.5 - (event.clientY - box.top) / box.height) * 10,
      }
    }
    window.addEventListener('pointermove', move, { passive: true })
    return () => {
      window.removeEventListener('pointermove', move)
      pointer.current = null
    }
  }, [active, canvas, width])

  useBeforePhysicsStep(() => {
    if (entering.current) {
      entering.current = false
      alignEntry()
    }
    const mouse = pointer.current
    pointer.current = null
    for (const [i, body] of bodies.current.entries()) {
      if (!body) continue
      const { x, y } = body.translation()
      const side = i % 2 === 0 ? -1 : 1
      const { x: vx, y: vy } = body.linvel()
      const r = radius * (1 - 0.09 * (i % 3))
      const inner = barrier + r
      const outer = width * 0.5 - r
      const lane = inner + (outer - inner) * (0.12 + (0.76 * ((i * 3) % 7)) / 6)
      if (y < -5 - r && vy <= 0) {
        const speed = 6.1 + Math.random() * 1.35
        body.setTranslation({ x: lane * side, y: -5 - r, z: 0 }, true)
        body.setLinvel({ x: 0, y: 0, z: 0 }, true)
        body.applyImpulse({ x: (Math.random() - 0.5) * width * 0.068, y: speed, z: 0 }, true)
        body.setAngvel(
          {
            x: (Math.random() - 0.5) * 0.52,
            y: (Math.random() - 0.5) * 0.52,
            z: side * (0.22 + 0.26 * Math.random()),
          },
          true,
        )
        body.setRotation(new T.Quaternion().setFromEuler(new T.Euler(-0.34, side * 0.35, -side * 0.57)), true)
        continue
      }
      // A damped lateral spring keeps the natural ballistic arc clear
      // of the text. Only real pointer movement supplies extra momentum.
      const dx = side * lane - x
      body.applyImpulse({ x: (dx * 3 - vx * 1.45) / 60, y: 0, z: 0 }, true)
      if (!mouse) continue
      const distance = Math.hypot(mouse.x - x, mouse.y - y)
      const strength = Math.max(0, 1 - distance / (r * 2.5))
      if (strength > 0) {
        const push = Math.sign(x - mouse.x || side) * strength
        body.applyImpulse({ x: push * r * 0.13, y: strength * 0.085, z: 0 }, true)
        body.applyTorqueImpulse({ x: 0, y: 0, z: -push * r * r * 0.04 }, true)
      }
    }
  })

  return (
    <>
      <RigidBody type="fixed" colliders={false}>
        <CuboidCollider args={[barrier, 10, 2]} restitution={0.4} />
      </RigidBody>
      {marks.map(({ title }, i) => {
        const r = radius * (1 - 0.09 * (i % 3))
        const side = i % 2 === 0 ? -1 : 1
        return (
          <RigidBody
            key={title}
            ref={(body) => {
              bodies.current[i] = body
            }}
            colliders={false}
            position={[
              side * (0.403 + 0.012 * (i % 4)) * width,
              // Start one face just inside either edge of the crop. The
              // remaining bodies arrive at different points on their arcs.
              [1.25, -1.7, -3.3, 4.35 - r, 5 - 1.08 * r, -5 + 1.08 * r, -1][i],
              0,
            ]}
            linearVelocity={[i === 4 ? -0.06 * width : 0, [3.1, 5, -3.1, -0.4, -1.1, 3.2, 4][i], 0]}
            rotation={[-0.24, side * 0.33, side * (0.38 - i * 0.12)]}
            angularVelocity={[0.07, side * (i === 4 ? 0.54 : 0.12), side * 0.23]}
            enabledTranslations={[true, true, false]}
            angularDamping={0.18}
            restitution={0.68}
          >
            <BallCollider args={[r]} mass={1} />
            <Medallion index={i} radius={r} />
          </RigidBody>
        )
      })}
    </>
  )
}

export default function Symbols({ active }: { active: boolean }) {
  return (
    <Canvas
      // Scroll debounce otherwise defers the first size measurement until
      // Lenis settles. Pointer interaction already reads live canvas bounds.
      resize={{ scroll: false, debounce: 0 }}
      frameloop={active ? 'always' : 'demand'}
      dpr={[1, 1.5]}
      flat
      camera={{ position: [0, 0, 20], fov: (2 * Math.atan(0.25) * 180) / Math.PI, near: 1, far: 32 }}
      gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
    >
      <hemisphereLight args={['#ffffff', '#c8ccde', 1.6]} />
      <directionalLight position={[-4, 6, 5]} intensity={2.45} />
      <directionalLight position={[5, 1, 2]} intensity={1.25} />
      <Suspense fallback={null}>
        <Physics gravity={[0, -2.85, 0]} timeStep={1 / 60} paused={!active}>
          <Toss active={active} />
        </Physics>
      </Suspense>
    </Canvas>
  )
}
