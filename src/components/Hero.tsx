import { Component, useEffect, useState, useRef, type ReactNode } from 'react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import { profile, asset } from '@/content'
import { reportScene } from './sceneReadiness'
import { Arrow } from './Structure'
import { animatePanes } from './panes'

// Keep the main ring and the top-right sphere in view at first paint.
// Array order also sets the stagger, alternating across the composition.
const wideCells = [2, 18, 7, 5, 15, 13, 3, 9, 20, 1, 11, 14, 10, 6, 12]
const compactCells = [1, 8, 6, 0, 7, 10, 3, 5, 4]

const Scene = dynamic(
  () =>
    import('./Scene').then((mod) => {
      reportScene('modules')
      return mod
    }),
  { ssr: false },
)

class Guard extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  componentDidCatch() {
    reportScene('fallback')
  }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function LocalTime() {
  const [time, set] = useState('')
  useEffect(() => {
    const fmt = new Intl.DateTimeFormat('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: profile.timeZone,
    })
    const tick = () => set(fmt.format(new Date()))
    tick()
    const id = setInterval(tick, 10000)
    return () => clearInterval(id)
  }, [])
  return (
    <div className="local">
      <svg
        width="19"
        height="19"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.45"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <ellipse cx="12" cy="12" rx="4.6" ry="10" />
        <path d="M2 12h20M4 6.5Q12 10 20 6.5M4 17.5Q12 14 20 17.5" />
      </svg>
      {profile.location}
      <b />
      {time}
    </div>
  )
}

export default function Hero() {
  const [live, enable] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [visible, show] = useState(true)
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => {
      try {
        const gl = !motion.matches && document.createElement('canvas').getContext('webgl2')
        enable(!!gl)
        if (!gl) reportScene('fallback')
        if (gl) gl.getExtension('WEBGL_lose_context')?.loseContext()
      } catch {
        enable(false)
        reportScene('fallback')
      }
    }
    const observer = new IntersectionObserver(([entry]) => show(entry.isIntersecting))
    observer.observe(box.current!)
    update()
    motion.addEventListener('change', update)
    return () => {
      motion.removeEventListener('change', update)
      observer.disconnect()
    }
  }, [])
  useEffect(() => {
    const sync = () => setHidden(document.hidden)
    sync()
    document.addEventListener('visibilitychange', sync)
    return () => document.removeEventListener('visibilitychange', sync)
  }, [])
  const active = live && visible && !hidden
  const mask = useRef<SVGGElement>(null)
  const [compact, setCompact] = useState(false)
  useEffect(() => {
    const media = matchMedia('(max-width:760px)')
    const adapt = () => setCompact(media.matches)
    adapt()
    media.addEventListener('change', adapt)
    return () => media.removeEventListener('change', adapt)
  }, [])
  const cells = compact ? compactCells : wideCells
  const columns = compact ? 4 : 7
  const panes = useRef<ReturnType<typeof animatePanes> | null>(null)
  useEffect(() => {
    if (!live || !mask.current) return
    const controller = animatePanes(mask.current, columns, cells)
    panes.current = controller
    return () => {
      controller.dispose()
      panes.current = null
    }
  }, [live, columns, cells])
  useEffect(() => {
    panes.current?.setPlaying(active)
  }, [active, columns])
  return (
    <section className="hero wrap" aria-label="Introduction">
      <div className="copy">
        <h1>
          <span>{profile.preferred}</span>{' '}
          <b>
            {profile.surname}
            <em>.</em>
          </b>
        </h1>
        <p>{profile.intro}</p>
      </div>
      <div
        ref={box}
        className="stage"
        role="img"
        aria-label="Floating cobalt and crimson, glass, graphite and aluminium forms behind moving windows"
      >
        <div className="sceneCrop">
          <div className="field">
            <picture>
              <source media="(max-width: 760px)" srcSet={asset('mobile.webp')} />
              <Image
                className="still"
                loading="eager"
                fetchPriority="high"
                src={asset('field.webp')}
                fill
                alt=""
              />
            </picture>
            {live && (
              <Guard>
                <Scene
                  active={active}
                  lost={() => {
                    enable(false)
                    reportScene('fallback')
                  }}
                />
              </Guard>
            )}
          </div>
        </div>
        <svg
          className="windows"
          viewBox={'0 0 ' + columns * 100 + ' 300'}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          <defs>
            <mask
              id="apertures"
              maskUnits="userSpaceOnUse"
              x="0"
              y="0"
              width={columns * 100}
              height="300"
              style={{ maskType: 'luminance' }}
            >
              <rect width={columns * 100} height="300" fill="white" />
              <g ref={mask} fill="black">
                {cells.map((n) => (
                  <rect
                    key={columns + '-' + n}
                    width="100"
                    height="100"
                    style={{
                      transform:
                        'translate(' + 100 * (n % columns) + '%,' + 100 * Math.floor(n / columns) + '%)',
                    }}
                  />
                ))}
              </g>
            </mask>
          </defs>
          <rect width={columns * 100} height="300" fill="var(--paper)" mask="url(#apertures)" />
        </svg>
      </div>
      <div className="heroBar">
        <LocalTime />
        <a className="explore" href="#about">
          Scroll to explore <Arrow angle={90} size={16} />
        </a>
      </div>
    </section>
  )
}
