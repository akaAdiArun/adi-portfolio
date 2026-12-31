import { holdScroll, traceNavigation } from './scroll'
import Link from 'next/link'
import Router from 'next/router'
import { gsap } from 'gsap'
import { createContext, useContext, useEffect, useRef, type ComponentProps, type ReactNode } from 'react'

const Navigation = createContext<(href: string) => boolean>(() => false)

// The curtain outlives the link that started the navigation. Keep one owner for
// both tweens, including when the old page unmounts during Router.push().
export function PageTransitions({ children }: { children: ReactNode }) {
  const curtain = useRef<HTMLDivElement>(null)
  const navigate = useRef<(href: string) => boolean>(() => false)

  useEffect(() => {
    const root = curtain.current!
    const panels = Array.from(root.children)
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    type Run = {
      href: string
      source: string
      phase: 'enter' | 'push' | 'exit'
      timer?: number
      tween?: gsap.core.Tween
    }
    let current: Run | null = null

    function uncover(run: Run) {
      run.tween?.kill()
      run.tween = undefined
      holdScroll(false)
      delete root.dataset.busy
      gsap.set(panels, { clearProps: 'transform' })
    }

    function reset() {
      const run = current
      if (!run) return
      current = null
      window.clearTimeout(run.timer)
      uncover(run)
    }

    function routeStart(url: string) {
      if (current?.phase !== 'push' || url !== Router.basePath + current.href) reset()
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
        gsap.set(panels, { y: 0, yPercent: 0 })
      }
      run.timer = window.setTimeout(() => fallback(run), 7000)
      try {
        const ok = await Router.push(run.href, undefined, { scroll: false })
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
      run.timer = window.setTimeout(finish, 1200)
      run.tween = gsap.to(panels, {
        y: 0,
        yPercent: -105,
        duration: 0.54,
        stagger: 0.032,
        ease: 'power3.inOut',
        onComplete: finish,
        onInterrupt: finish,
      })
    }

    function motionChanged() {
      if (!reduced.matches || !current) return
      if (current.phase === 'enter') void push(current, true)
      if (current?.phase === 'push') uncover(current)
      else reset()
    }

    navigate.current = (href) => {
      if (current && current.phase !== 'exit') return true
      reset()
      const run: Run = { href, source: location.href, phase: 'enter' }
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
      run.timer = window.setTimeout(skip, 950)
      run.tween = gsap.fromTo(
        panels,
        { y: 0, yPercent: 105 },
        {
          y: 0,
          yPercent: 0,
          duration: 0.4,
          stagger: 0.024,
          ease: 'power3.inOut',
          onInterrupt: skip,
          onComplete: () => {
            void push(run)
          },
        },
      )
      return true
    }

    function restored(event: PageTransitionEvent) {
      traceNavigation(event.persisted ? 'restored' : 'loaded')
      // The first pageshow can fire after hydration, even during a card click.
      if (event.persisted) reset()
    }
    Router.events.on('routeChangeStart', routeStart)
    Router.events.on('hashChangeStart', reset)
    window.addEventListener('popstate', reset, true)
    window.addEventListener('pagehide', reset)
    window.addEventListener('pageshow', restored)
    reduced.addEventListener('change', motionChanged)
    return () => {
      reset()
      navigate.current = () => false
      Router.events.off('routeChangeStart', routeStart)
      Router.events.off('hashChangeStart', reset)
      window.removeEventListener('popstate', reset, true)
      window.removeEventListener('pagehide', reset)
      window.removeEventListener('pageshow', restored)
      reduced.removeEventListener('change', motionChanged)
    }
  }, [])

  return (
    <Navigation.Provider value={(href) => navigate.current(href)}>
      <div className="curtain" ref={curtain} aria-hidden="true">
        <i />
        <i />
        <i />
        <i />
        <i />
      </div>
      {children}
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
