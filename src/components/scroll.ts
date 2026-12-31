import Router from 'next/router'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import Lenis from 'lenis'

let lenis: Lenis | undefined
let locked = false
let trace = false

export function traceNavigation(event: string, url = location.pathname) {
  if (process.env.NODE_ENV !== 'development' || !trace) return
  console.debug('[navigation]', Math.round(performance.now()), event, url, {
    key: history.state?.key,
    y: scrollY,
    target: lenis?.targetScroll,
    actual: lenis?.actualScroll,
    locked,
  })
}

export function holdScroll(hold: boolean) {
  traceNavigation(hold ? 'cover' : 'release')
  locked = hold
  lenis?.reset()
  if (hold) lenis?.lock()
  else lenis?.unlock()
}

// Only the initial document can request this. A fresh section link or
// history traversal while the intro is up should still win.
export function alignHomeReload() {
  const root = document.documentElement
  if (!root.hasAttribute('data-home-reload')) return
  delete root.dataset.homeReload
  if (location.hash || Router.pathname !== '/') return
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  // Reset both the animated and target positions, cancelling any queued inertia.
  lenis?.reset()
  ScrollTrigger.update()
}

export function installScroll() {
  trace = new URLSearchParams(location.search).has('traceScroll')
  const media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const scroll = new Lenis({ lerp: 0.115, smoothWheel: true, anchors: false })
    lenis = scroll
    if (locked) scroll.lock()
    const frame = (time: number) => scroll.raf(time * 1000)
    const unsubscribe = scroll.on('scroll', ScrollTrigger.update)
    gsap.ticker.add(frame)
    function anchor(event: MouseEvent) {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
      const link = (event.target as Element).closest('a')
      const hash = link?.getAttribute('href')
      if (!hash?.startsWith('#')) return
      const target = document.getElementById(hash.slice(1))
      if (!target) return
      event.preventDefault()
      if (location.hash !== hash) {
        // Keep Next's history keys and URL in sync for Back and Forward.
        void Router.push(Router.asPath.split('#')[0] + hash, undefined, { scroll: false })
      }
      target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
      scroll.scrollTo(target, { duration: 1.05, easing: (t) => 1 - (1 - t) ** 4 })
    }
    document.addEventListener('click', anchor)

    return () => {
      document.removeEventListener('click', anchor)
      gsap.ticker.remove(frame)
      unsubscribe()
      scroll.destroy()
      lenis = undefined
    }
  })

  // Use Next's entry keys, since repeated visits to the same URL can have
  // different reading positions. Only a history traversal consumes a saved Y.
  const previous = history.scrollRestoration
  // ScrollTrigger also writes history.scrollRestoration during refresh.
  ScrollTrigger.clearScrollMemory('manual')
  let deferred: number | undefined
  const positions = new Map<string, number>()
  let key = history.state?.key
  let restoring: string | undefined
  function save() {
    if (key) positions.set(key, scrollY)
  }
  // A cached page may commit before a separate window popstate listener
  // runs. Capture the source inside the router's own traversal callback.
  function pop() {
    delete document.documentElement.dataset.homeReload
    window.clearTimeout(deferred)
    save()
    restoring = history.state?.key
    lenis?.reset()
    traceNavigation('pop')
    return true
  }
  function start(url: string) {
    window.clearTimeout(deferred)
    traceNavigation('start', url)
    if (!restoring) save()
    lenis?.reset()
  }
  function complete(url: string, hashOnly = false) {
    key = history.state?.key
    const y = restoring && restoring === key ? positions.get(key) : undefined
    restoring = undefined
    // Ordinary in-page links already have a smooth scroll in flight.
    if (!hashOnly || y !== undefined) {
      const target = document.getElementById(location.hash.slice(1))
      lenis?.reset()
      lenis?.resize()
      // Refresh can put the scroller back at its cached pre-measurement Y.
      // Apply the committed position last, then notify the new triggers.
      ScrollTrigger.refresh()
      function position() {
        if (y === undefined && target) target.scrollIntoView({ behavior: 'instant' })
        else window.scrollTo({ top: y ?? 0, behavior: 'instant' })
        lenis?.reset()
        ScrollTrigger.update()
      }
      position()
      // Pages Router queues scrollIntoView() for fragments in componentDidUpdate,
      // even on popstate. Reapply only this entry's saved position after it.
      if (target && y !== undefined) {
        const entry = key
        deferred = window.setTimeout(() => {
          if (history.state?.key === entry) position()
        }, 0)
      }
    }
    traceNavigation('commit', url)
  }
  const routeComplete = (url: string) => complete(url)
  const hashComplete = (url: string) => complete(url, true)
  function error(_error: unknown, url: string) {
    traceNavigation('error', url)
    restoring = undefined
  }
  const events = Router.events
  events.on('routeChangeStart', start)
  events.on('hashChangeStart', save)
  events.on('routeChangeComplete', routeComplete)
  events.on('hashChangeComplete', hashComplete)
  events.on('routeChangeError', error)
  Router.beforePopState(pop)
  return () => {
    media.revert()
    window.clearTimeout(deferred)
    ScrollTrigger.clearScrollMemory(previous)
    events.off('routeChangeStart', start)
    events.off('hashChangeStart', save)
    events.off('routeChangeComplete', routeComplete)
    events.off('hashChangeComplete', hashComplete)
    events.off('routeChangeError', error)
    Router.beforePopState(() => true)
  }
}
