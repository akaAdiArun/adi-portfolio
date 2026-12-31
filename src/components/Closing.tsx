import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'
import { entryMarks } from './entryMarks'

const Symbols = dynamic(() => import('./Symbols'), { ssr: false })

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
    let near = false
    let visible = false
    let supported: boolean | undefined
    function sync() {
      const enabled =
        !motion.matches && !document.hidden && !document.documentElement.classList.contains('initializing')
      play(enabled && visible)
      if (motion.matches) mount(false)
      else if (enabled && (near || visible)) {
        // A deep link can reach the ending before the hero has mounted.
        if (supported === undefined) {
          supported = !!document.querySelector('.field canvas')
          if (!supported) {
            const gl = document.createElement('canvas').getContext('webgl2')
            supported = !!gl
            gl?.getExtension('WEBGL_lose_context')?.loseContext()
          }
        }
        mount(supported)
      }
    }
    // Prepare once within a viewport on either approach. Retain the sleeping
    // world on exit so a reversal can resume without rebuilding its resources.
    let preparation: IntersectionObserver
    function observeApproach() {
      preparation?.disconnect()
      preparation = new IntersectionObserver(
        (entries) => {
          near = entries[entries.length - 1].isIntersecting
          sync()
        },
        { rootMargin: window.innerHeight + 'px 0px' },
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
      preparation.disconnect()
      observer.disconnect()
      window.removeEventListener('resize', observeApproach)
      window.removeEventListener('intro-end', sync)
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    <section className="closing" ref={host}>
      <h2 data-wave-ink>
        Let&apos;s turn good ideas into working software<span>.</span>
      </h2>
      <div className="closingArt" aria-hidden="true" data-active={active}>
        {entryMarks.map(({ title, path }) => (
          <svg className="entryMark" key={title} viewBox="-9 -9 42 42">
            <path d={path} />
          </svg>
        ))}
        {mounted && (
          <Artwork>
            <Symbols active={active} />
          </Artwork>
        )}
      </div>
    </section>
  )
}
