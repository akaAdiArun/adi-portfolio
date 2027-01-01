import { Component, useEffect, useState, useRef, type ReactNode } from 'react'
import Image from 'next/image'
import dynamic from 'next/dynamic'
import { profile, asset } from '@/content'
import { reportScene } from './sceneReadiness'
import { supportsScene } from './introSky'
import { visitorPlace, type Place } from './visitor'
import { Arrow } from './Structure'
import { animatePanes, compactWindows, wideWindows } from './panes'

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
  const [{ place, time, zone }, setClock] = useState<{ place?: Place; time: string; zone: string }>({
    time: '',
    zone: '',
  })
  useEffect(() => {
    let active = true
    let location: Place | undefined
    let timer: number
    const locate = async () => {
      const result = await visitorPlace()
      if (active && result) {
        location = result
        tick()
      }
    }
    function tick() {
      window.clearTimeout(timer)
      const now = new Date()
      const parts = new Intl.DateTimeFormat('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: location?.timeZone,
        timeZoneName: 'short',
      }).formatToParts(now)
      const zone = parts.find((part) => part.type === 'timeZoneName')?.value
      const time = parts
        .filter((part) => part.type !== 'timeZoneName')
        .map((part) => part.value)
        .join('')
        .trim()
      setClock({ place: location, time, zone: zone || 'Local time' })
      timer = window.setTimeout(tick, 60000 - (now.getTime() % 60000))
    }
    tick()
    if (document.documentElement.classList.contains('initializing')) {
      window.addEventListener('intro-end', locate, { once: true })
    } else void locate()
    document.addEventListener('visibilitychange', tick)
    return () => {
      active = false
      window.removeEventListener('intro-end', locate)
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [])
  return (
    <div
      className="local"
      title={
        place
          ? `Approximate IP location · ${place.city}, ${place.country} · ${place.timeZone} (${zone})`
          : 'Device time'
      }
    >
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
      <span>
        {place ? (
          <>
            {place.city}, <span className="country">{place.country}</span>
            <span className="countryCode">{place.code}</span>
          </>
        ) : (
          zone
        )}
      </span>{' '}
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
        const gl = !motion.matches && supportsScene()
        enable(gl)
        if (!gl) reportScene('fallback')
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
  const windows = compact ? compactWindows : wideWindows
  const { columns, heights, initial } = windows
  const panes = useRef<ReturnType<typeof animatePanes> | null>(null)
  useEffect(() => {
    // Keep the mobile mask still, including on phones rotated to the wide
    // layout. The scene and the touch reveal have independent lifecycles.
    if (!live || compact || !mask.current || matchMedia('(pointer: coarse) and (hover: none)').matches) return
    const controller = animatePanes(mask.current, wideWindows)
    panes.current = controller
    return () => {
      controller.dispose()
      panes.current = null
    }
  }, [live, compact])
  useEffect(() => {
    panes.current?.setPlaying(active)
  }, [active, columns])
  return (
    <section className="hero wrap" aria-label="Introduction">
      <div className="copy">
        <h1>
          <span data-wave-ink>{profile.preferred}</span>{' '}
          <b data-wave-ink>
            {profile.surname}
            <em>.</em>
          </b>
        </h1>
        <p data-wave-ink>{profile.intro}</p>
      </div>
      <div
        ref={box}
        className="stage"
        role="img"
        aria-label="Floating cobalt and crimson, glass, graphite and aluminium forms behind geometric windows"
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
                {initial.map((transform, index) => (
                  <rect
                    key={columns + '-' + index}
                    width="100"
                    height={heights[index]}
                    style={{ transform }}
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
