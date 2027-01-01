import { useEffect, useRef } from 'react'
import { alignHomeReload, contractedScale } from './scroll'
import { observeScene } from './sceneReadiness'
import { profile } from '@/content'
import { gsap } from 'gsap'
import { Monogram } from './Structure'

// The weights describe initialization work, not estimated transfer bytes.
const weights = { mounted: 12, font: 15, poster: 20, modules: 23, physics: 15, frame: 15, page: 0 }
const documentWeights = { mounted: 25, font: 45, page: 30 }

export function Intro() {
  const root = useRef<HTMLDivElement>(null)
  const counter = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    const el = root.current!
    const html = document.documentElement
    if (!html.classList.contains('initializing')) return alignHomeReload()
    const reduce = matchMedia('(prefers-reduced-motion: reduce)')
    // Full document visits get one timeline. The persistent app keeps this
    // component mounted when the router exchanges pages beneath it.
    const page = document.getElementById('top')!
    const image = document.querySelector<HTMLImageElement>('.still')
    const needsScene = image && (!location.hash || location.hash === '#top')
    const milestones: Partial<typeof weights> = needsScene ? weights : documentWeights
    const state = { value: 0 }
    const counted = new Set<keyof typeof weights>()
    let ready = false
    let fallback = false
    let visible = 0
    let lastTick = performance.now()
    let countDeadline = Infinity
    let revealStart: number | undefined
    let count: gsap.core.Tween | undefined
    let done = false
    const listeners = new AbortController()
    const { signal } = listeners
    const phase = (name: string) => {
      el.dataset.phase = name
    }
    const select = gsap.utils.selector(el)
    const sky = el.querySelector<HTMLElement>('.introSky')!
    const gate = el.querySelector<HTMLElement>('.introGate')!
    // Cut the same rounded opening out of the surround. This leaves the
    // actual page visible when the greeting slides up inside the opening.
    const aperture = { amount: 0 }
    let w = el.clientWidth
    let h = el.clientHeight
    const frame = () => {
      const inset = (aperture.amount * (1 - contractedScale)) / 2
      const r = aperture.amount * 22
      const x = w * inset,
        y = h * inset
      const right = w - x,
        bottom = h - y
      gate.style.inset = inset * 100 + '%'
      gate.style.borderRadius = r + 'px'
      const arc = `A${r} ${r} 0 0 1`
      const hole = [
        `M${x + r} ${y} H${right - r} ${arc} ${right} ${y + r}`,
        `V${bottom - r} ${arc} ${right - r} ${bottom}`,
        `H${x + r} ${arc} ${x} ${bottom - r}`,
        `V${y + r} ${arc} ${x + r} ${y} Z`,
      ].join(' ')
      sky.style.clipPath = `path(evenodd, "M0 0H${w}V${h}H0Z ${hole}")`
    }
    window.addEventListener(
      'resize',
      () => {
        w = el.clientWidth
        h = el.clientHeight
        frame()
      },
      { signal },
    )
    // The signature starts on the first CSS paint, before hydration. Never
    // rewind already visible letters when the scene bundle arrives.
    const started = performance.now()
    // Resource deadlines can open this gate, but only the animation can
    // advance the greeting, contraction and reveal once it has opened.
    const reveal = gsap
      .timeline({ paused: true, onComplete: () => finish('complete') })
      .call(() => phase('greeting'), [], 0.12)
      .to(select('.signature b, .meter'), {
        yPercent: -115,
        opacity: 0,
        stagger: 0.04,
        duration: 0.42,
        ease: 'power3.in',
      })
      .fromTo(
        select('.greeting b'),
        { y: 0, yPercent: 115 },
        { y: 0, yPercent: 0, ease: 'power4.out', duration: 0.66, stagger: 0.08 },
        '-=.16',
      )
      .call(() => phase('frame'), [], '+=.26')
      .to(aperture, {
        amount: 1,
        onUpdate: frame,
        duration: 0.68,
        ease: 'power3.inOut',
      })
      .to(select('.introType'), { scale: contractedScale, duration: 0.68, ease: 'power3.inOut' }, '<')
      .to(select('.introMark'), { opacity: 0, duration: 0.22 }, '<')
      .call(
        () => {
          alignHomeReload()
          phase('reveal')
          html.classList.add('revealing')
        },
        [],
        '+=.08',
      )
      .to(select('.introFrame'), { yPercent: -101, duration: 0.7, ease: 'power3.inOut' })
      .to(aperture, { amount: 0, onUpdate: frame, duration: 0.82, ease: 'power3.inOut' }, '-=.52')

    function clear() {
      done = true
      clearTimeout(assetDeadline)
      clearInterval(watchdog)
      listeners.abort()
      page.inert = false
      reveal.kill()
      gsap.killTweensOf(state)
    }
    function finish(reason: 'complete' | 'reduced' | 'pagehide' | 'stalled') {
      if (done) return
      if (reason === 'stalled' || reason === 'reduced') alignHomeReload()
      clear()
      el.dataset.outcome = reason
      el.hidden = true
      html.classList.remove('initializing', 'revealing')
      window.dispatchEvent(new Event('intro-end'))
    }
    function animateCount(target: number) {
      if (ready || done) return
      if (target === 100) {
        ready = true
        countDeadline = Math.max(1800, visible + 1000)
        clearTimeout(assetDeadline)
        el.dataset.readiness = fallback ? 'fallback' : needsScene ? 'scene' : 'document'
      }
      count = gsap.to(state, {
        value: target,
        overwrite: true,
        duration: ready ? Math.max(0.38, 1.22 - (performance.now() - started) * 0.001) : 0.5,
        ease: 'power2.out',
        onUpdate: () => {
          el.style.setProperty('--fraction', String(state.value / 100))
          counter.current!.textContent = String(Math.floor(state.value))
        },
        onComplete: () => {
          if (target !== 100 || done) return
          revealStart = visible
          phase('loaded')
          reveal.play()
        },
      })
    }
    function mark(task: keyof typeof weights | 'fallback') {
      if (done || ready) return
      if (task === 'fallback') {
        fallback = true
        counted.add('modules')
        counted.add('physics')
        counted.add('frame')
      } else {
        if (!(task in milestones) || counted.has(task)) return
        counted.add(task)
      }
      const target = [...counted].reduce((sum, key) => sum + (milestones[key] ?? 0), 0)
      animateCount(target)
    }

    // A late live scene can still take over from the existing poster. Never
    // hold the visitor here for an unavailable font, image, module or GPU.
    const assetDeadline = window.setTimeout(() => {
      fallback = true
      animateCount(100)
    }, 3500)
    // GSAP smooths long frame gaps. On very slow devices a moving timeline
    // can therefore fall many seconds behind. Catch up locally, preserving
    // timeline callbacks and leaving the shared animation clock untouched.
    const watchdog = window.setInterval(() => {
      const now = performance.now()
      if (!document.hidden) visible += now - lastTick
      lastTick = now
      if (document.hidden || done) return
      if (visible >= 8500) return finish('stalled')
      if (revealStart === undefined) {
        if (visible >= countDeadline) {
          count?.progress(1)
        }
      } else {
        const elapsed = (visible - revealStart) / 1000
        if (elapsed > reveal.time() + 0.6) reveal.time(Math.min(elapsed, reveal.duration()), false)
      }
    }, 200)
    window.dispatchEvent(new Event('intro-start'))
    page.inert = true
    document.addEventListener(
      'visibilitychange',
      () => {
        lastTick = performance.now()
      },
      { signal },
    )
    window.addEventListener('wheel', (event) => event.preventDefault(), { passive: false, signal })
    window.addEventListener('pagehide', () => finish('pagehide'), { signal })
    reduce.addEventListener(
      'change',
      () => {
        if (reduce.matches) finish('reduced')
      },
      { signal },
    )
    // Router hydration can replace the current URL or update its hash.
    // Neither event ends the document-level intro.
    if (reduce.matches) {
      finish('reduced')
      return
    }
    mark('mounted')
    document.fonts.ready.then(() => mark('font'))
    if (needsScene) {
      observeScene(mark, signal)
      image.decode().then(
        () => mark('poster'),
        () => mark('poster'),
      )
    } else {
      const frame = requestAnimationFrame(() => mark('page'))
      signal.addEventListener('abort', () => cancelAnimationFrame(frame))
    }
    return clear
  }, [])
  const [first, last] = profile.name.split(' ')
  return (
    <div data-lenis-prevent className="intro" ref={root} data-phase="name">
      <div data-wave-sky className="introSky" aria-hidden="true" />
      <div className="introGate">
        <div className="introFrame">
          <div className="introMark">
            <Monogram />
          </div>
          <div className="introType">
            <div className="signature">
              <b data-wave-ink>{first}</b> <b data-wave-ink>{last}</b>
            </div>
            <div className="greeting">
              <b data-wave-ink>Call me</b>{' '}
              <b data-wave-ink>
                {profile.preferred}
                <em>.</em>
              </b>
            </div>
          </div>
          <div className="meter">
            <div data-wave-ink className="number">
              <span ref={counter}>0</span>
              <sup>%</sup>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
