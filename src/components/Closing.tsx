import { Component, useEffect, useRef, useState, type ReactNode } from 'react'
import dynamic from 'next/dynamic'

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
    let visible = false
    let supported: boolean | undefined
    function sync() {
      const run = !motion.matches && visible && !document.hidden
      play(run)
      if (motion.matches) mount(false)
      else if (run) {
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
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(host.current!)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      observer.disconnect()
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [])
  return (
    <section className="closing" ref={host}>
      <h2 data-wave-ink data-reveal>
        Let&apos;s turn good ideas into working software<span>.</span>
      </h2>
      <div className="closingArt" aria-hidden="true" data-active={active}>
        {mounted && (
          <Artwork>
            <Symbols active={active} />
          </Artwork>
        )}
      </div>
    </section>
  )
}
