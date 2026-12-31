import { holdScroll, installScroll, traceNavigation } from './scroll'
import Link from 'next/link'
import Router from 'next/router'
import { gsap } from 'gsap'
import { createContext, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

const contraction = 0.6
const expansion = 0.72
const Navigation = createContext<(href: string) => boolean>(() => false)

// The surround and viewport persist while Next replaces only the main content.
export function PageTransitions({ children }: { children: ReactNode }) {
  const sky = useRef<HTMLDivElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const navigate = useRef<(href: string) => boolean>(() => false)

  useEffect(() => {
    const root = sky.current!
    const viewport = frame.current!
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    type Run = {
      href: string
      traversal: boolean
      amount: number
      raf?: number
      source: string
      phase: 'enter' | 'push' | 'exit'
      timer?: number
      tween?: gsap.core.Tween
    }
    let current: Run | null = null

    // Transform only the visible slice of the in-flow document. The origin
    // follows the real scroll position, so even a deep link stays centered.
    function paint() {
      const run = current
      if (!run || !root.dataset.busy || root.dataset.committing) return
      const amount = run.amount
      const y = scrollY
      const height = document.documentElement.clientHeight
      const scale = 1 - 0.3 * amount
      viewport.style.transformOrigin = '50% ' + (y + height / 2) + 'px'
      viewport.style.clipPath =
        'inset(' + y + 'px 0 calc(100% - ' + (y + height) + 'px) 0 round ' + (22 * amount) / scale + 'px)'
      viewport.style.transform = 'scale(' + scale + ')'
      viewport.style.setProperty('--content-alpha', String(Math.min(1, (1 - amount) * 16)))
    }

    function clearFrame() {
      viewport.style.removeProperty('transform')
      viewport.style.removeProperty('transform-origin')
      viewport.style.removeProperty('clip-path')
      viewport.style.removeProperty('--content-alpha')
    }
    // Release the transform before React's layout effects and ScrollTrigger
    // measure the new route. A matching paper inset bridges this short swap.
    function committing() {
      if (current?.phase !== 'push' || !root.dataset.busy) return
      root.dataset.committing = 'true'
      clearFrame()
    }
    function uncover(run: Run) {
      if (run.raf) cancelAnimationFrame(run.raf)
      run.tween?.kill()
      run.tween = undefined
      holdScroll(false)
      delete root.dataset.busy
      delete root.dataset.committing
      clearFrame()
    }

    function reset() {
      const run = current
      if (!run) return
      current = null
      window.clearTimeout(run.timer)
      uncover(run)
    }

    function routeStart(url: string) {
      const normalize = (path: string) => path.replace(/\/(?=[?#]|$)/, '')
      if (current?.phase !== 'push' || normalize(url) !== normalize(Router.basePath + current.href)) reset()
    }

    function fallback(run: Run) {
      if (current !== run || run.phase !== 'push') return
      reset()
      const target = new URL(Router.basePath + run.href, location.origin)
      if (target.origin !== location.origin) return
      // A failed render may already have written Next's history entry.
      if (location.href === target.href) location.replace(target.href)
      else if (location.href === run.source) location.assign(target.href)
    }

    async function push(run: Run, skip = false) {
      if (current !== run || run.phase !== 'enter') return
      // Claim the navigation before killing the tween. Its interrupt callback
      // and the entrance deadline can never start a second push.
      run.phase = 'push'
      window.clearTimeout(run.timer)
      if (skip && root.dataset.busy) {
        run.tween?.kill()
        run.amount = 1
        paint()
      }
      run.timer = window.setTimeout(() => fallback(run), 7000)
      try {
        const ok = run.traversal
          ? await Router.replace(run.href, undefined, { scroll: false })
          : await Router.push(run.href, undefined, { scroll: false })
        if (current !== run) return
        // Next returns false on cancellation (including its own hard redirects).
        if (!ok) return reset()
      } catch (error) {
        if (current !== run) return
        if ((error as { cancelled?: boolean } | null)?.cancelled) return reset()
        return fallback(run)
      }

      window.clearTimeout(run.timer)
      run.phase = 'exit'
      if (!run.href.includes('#')) document.getElementById('main')?.focus({ preventScroll: true })
      traceNavigation('reveal', run.href)
      if (skip || !root.dataset.busy) return reset()
      const finish = () => {
        if (current === run) reset()
      }
      run.timer = window.setTimeout(finish, expansion * 1000 + 860)
      // Let the router restore its history entry and measure the destination
      // at full scale. Bound image readiness independently of the route timeout.
      const image = viewport.querySelector<HTMLImageElement>('.study figure img, .still')
      if (image && !image.complete && image.getBoundingClientRect().top < innerHeight) {
        await Promise.race([
          image.decode().catch(() => {}),
          new Promise((resolve) => window.setTimeout(resolve, 160)),
        ])
      }
      if (current !== run) return
      run.raf = requestAnimationFrame(() => {
        if (current !== run) return
        // The expansion supplies the arrival animation on client routes.
        viewport
          .querySelector('.study')
          ?.getAnimations()
          .forEach((animation) => {
            if (animation instanceof CSSAnimation && animation.animationName === 'enter') animation.finish()
          })
        delete root.dataset.committing
        paint()
        run.tween = gsap.to(run, {
          amount: 0,
          duration: expansion,
          ease: 'power2.inOut',
          onUpdate: paint,
          onComplete: finish,
          onInterrupt: finish,
        })
      })
    }

    function motionChanged() {
      if (!reduced.matches || !current) return
      if (current.phase === 'enter') void push(current, true)
      if (current?.phase === 'push') uncover(current)
      else reset()
    }

    function start(href: string, traversal = false) {
      if (traversal && (reduced.matches || document.documentElement.classList.contains('initializing')))
        return false
      if (!traversal && href.split(/[?#]/)[0] === Router.asPath.split(/[?#]/)[0]) return false
      if (current && current.phase !== 'exit') return true
      reset()
      const run: Run = { href, traversal, amount: 0, source: location.href, phase: 'enter' }
      current = run
      if (reduced.matches) {
        void push(run, true)
        return true
      }
      holdScroll(true)
      root.dataset.busy = 'true'
      // This deadline advances the request even with no animation frames.
      const skip = () => {
        void push(run, true)
      }
      run.timer = window.setTimeout(skip, contraction * 1000 + 500)
      paint()
      run.tween = gsap.to(run, {
        amount: 1,
        duration: contraction,
        ease: 'power2.inOut',
        onUpdate: paint,
        onInterrupt: skip,
        onComplete: () => {
          void push(run)
        },
      })
      return true
    }

    navigate.current = start
    const release = installScroll((href) => start(href, true), reset)
    function restored(event: PageTransitionEvent) {
      traceNavigation(event.persisted ? 'restored' : 'loaded')
      // The first pageshow can fire after hydration, even during a card click.
      if (event.persisted) reset()
    }
    Router.events.on('beforeHistoryChange', committing)
    window.addEventListener('resize', paint)
    window.addEventListener('scroll', paint, { passive: true })
    Router.events.on('routeChangeStart', routeStart)
    Router.events.on('hashChangeStart', reset)
    window.addEventListener('pagehide', reset)
    window.addEventListener('pageshow', restored)
    reduced.addEventListener('change', motionChanged)
    return () => {
      reset()
      release()
      Router.events.off('beforeHistoryChange', committing)
      window.removeEventListener('resize', paint)
      window.removeEventListener('scroll', paint)
      navigate.current = () => false
      Router.events.off('routeChangeStart', routeStart)
      Router.events.off('hashChangeStart', reset)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('pageshow', restored)
      reduced.removeEventListener('change', motionChanged)
    }
  }, [])

  return (
    <Navigation.Provider value={(href) => navigate.current(href)}>
      <div className="routeSky" ref={sky} data-wave-sky aria-hidden="true" />
      <div className="pageViewport" ref={frame}>
        {children}
      </div>
    </Navigation.Provider>
  )
}

export function TransitionLink(props: ComponentProps<typeof Link> & { href: string }) {
  const navigate = useContext(Navigation)
  return (
    <Link
      {...props}
      onNavigate={(event) => {
        if (navigate(props.href)) event.preventDefault()
      }}
    />
  )
}
