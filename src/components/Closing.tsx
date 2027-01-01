import { Component, Fragment, useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { observeScene } from './sceneReadiness'
import { supportsScene } from './introSky'

const loadSymbols = () => import('./Symbols')
const Symbols = dynamic(loadSymbols, { ssr: false })
const message = "Let's turn good ideas into working software"
const words = message.split(' ')

// Keep the real, selectable heading available on a failed chunk or GPU outage.
class Artwork extends Component<{ children: ReactNode }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

export function Closing() {
  const host = useRef<HTMLElement>(null)
  const [mounted, mount] = useState(false)
  const [active, play] = useState(false)
  useEffect(() => {
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const section = host.current!
    // Fetch the small artwork chunk once the hero has drawn. It shares
    // Three and Rapier with the hero and never gates the introduction.
    const preload = new AbortController()
    observeScene((step) => {
      if (step === 'frame' && !motion.matches && !document.hidden) {
        // A failed speculative request can be retried when the scene mounts.
        void loadSymbols().catch(() => {})
      }
    }, preload.signal)
    let near = false
    let visible = false
    function sync() {
      const enabled =
        !motion.matches && !document.hidden && !document.documentElement.classList.contains('initializing')
      play(enabled && visible)
      if (motion.matches) mount(false)
      else if (enabled && (near || visible)) {
        mount(supportsScene())
      }
    }
    // Prepare on approach in either direction. Retain the sleeping
    // world on exit so a reversal can resume without rebuilding its resources.
    let preparation: IntersectionObserver
    function observeApproach() {
      preparation?.disconnect()
      preparation = new IntersectionObserver(
        (entries) => {
          near = entries[entries.length - 1].isIntersecting
          sync()
        },
        { rootMargin: Math.ceil(1.5 * window.innerHeight) + 'px 0px' },
      )
      preparation.observe(section)
    }
    observeApproach()
    const observer = new IntersectionObserver(
      (entries) => {
        visible = entries[entries.length - 1].intersectionRatio >= 0.001
        sync()
      },
      { threshold: 0.001 },
    )
    observer.observe(section)
    window.addEventListener('resize', observeApproach)
    window.addEventListener('intro-end', sync)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      preload.abort()
      preparation.disconnect()
      observer.disconnect()
      window.removeEventListener('resize', observeApproach)
      window.removeEventListener('intro-end', sync)
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    <div className="closingTrack">
      <section className="closing" ref={host}>
        <h2 data-wave-ink aria-label={message + '.'}>
          {words.map((word, i) => (
            <Fragment key={word}>
              {i > 0 && ' '}
              <i aria-hidden="true">
                {word}
                {i === words.length - 1 && <span>.</span>}
              </i>
            </Fragment>
          ))}
        </h2>
        <div className="closingArt" aria-hidden="true" data-active={active}>
          {mounted && (
            <Artwork>
              <Symbols active={active} />
            </Artwork>
          )}
        </div>
      </section>
    </div>
  )
}
