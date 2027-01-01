import Router from 'next/router'
import { gsap } from 'gsap'
import { ScrollTrigger } from 'gsap/dist/ScrollTrigger'
import Lenis from 'lenis'

// The opening greeting and route changes share the same viewport framing.
export const contractedScale = 0.9

let lenis: Lenis | undefined
let locked = false
let trace = false

// ScrollTrigger and scrollIntoView need document coordinates. Only lift
// the scale for synchronous measurements, never across a rendered frame.
export function withPageLayout<T>(measure: () => T): T {
  const viewport = document.querySelector<HTMLElement>('.routeSky[data-busy] + .pageViewport')
  if (!viewport?.style.transform) return measure()
  const scale = viewport.style.transform
  viewport.style.removeProperty('transform')
  try {
    return measure()
  } finally {
    viewport.style.transform = scale
  }
}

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

// Lenis publishes wheel and native scrolls. Read the real position after
// restoration too, even when the destination doesn't emit a scroll event.
function trackProgress(scroll: Lenis) {
  const indicator = document.querySelector<HTMLElement>('.scrollIndicator')!
  let timer = 0
  let y = scroll.actualScroll
  function update() {
    const actual = scroll.actualScroll
    const progress = scroll.limit > 0 ? gsap.utils.clamp(0, 1, actual / scroll.limit) : 0
    indicator.style.setProperty('--progress', String(progress))
    if (actual === y) return
    y = actual
    indicator.classList.add('moving')
    clearTimeout(timer)
    timer = window.setTimeout(() => indicator.classList.remove('moving'), 900)
  }
  function measure() {
    scroll.dimensions.resize()
    update()
  }
  const off = scroll.on('scroll', update)
  const resize = new ResizeObserver(measure)
  resize.observe(document.body)
  window.addEventListener('resize', measure)
  Router.events.on('routeChangeComplete', measure)
  update()
  return () => {
    off()
    resize.disconnect()
    clearTimeout(timer)
    indicator.classList.remove('moving')
    window.removeEventListener('resize', measure)
    Router.events.off('routeChangeComplete', measure)
  }
}

export function installScroll(traverse: (href: string) => boolean, cancel: () => void) {
  trace = new URLSearchParams(location.search).has('traceScroll')
  const media = gsap.matchMedia()
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const scroll = new Lenis({ lerp: 0.115, smoothWheel: true, anchors: false })
    lenis = scroll
    const untrack = trackProgress(scroll)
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
      // The header is interactive while the destination is held at 70%.
      // Finish that transition before Lenis measures and follows the link.
      if (locked) cancel()
      const source = history.state?.key
      const origin = scrollY
      target.setAttribute('tabindex', '-1')
      target.focus({ preventScroll: true })
      // Keyboard scrolling or a viewport resize may have moved the document
      // since Lenis last sampled it. Anchor offsets use animatedScroll.
      scroll.reset()
      scroll.scrollTo(target, {
        duration: 1.05,
        easing: (t) => 1 - (1 - t) ** 4,
        onComplete() {
          // Pages Router queues scrollIntoView even for scroll:false. Write
          // the hash only once that native jump will land where Lenis stopped.
          if (location.hash === hash || history.state?.key !== source || !target.isConnected) return
          void Router.push(Router.asPath.split('#')[0] + hash, undefined, { scroll: false }).then((ok) => {
            if (ok && source) positions.set(source, origin)
          })
        },
      })
    }
    document.addEventListener('click', anchor)

    return () => {
      document.removeEventListener('click', anchor)
      gsap.ticker.remove(frame)
      untrack()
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
    cancel()
    delete document.documentElement.dataset.homeReload
    window.clearTimeout(deferred)
    save()
    restoring = history.state?.key
    lenis?.reset()
    traceNavigation('pop')
    // The browser has already selected the history entry. Only cross-page
    // traversals defer the render, and they must replace, never push.
    const path = location.pathname.slice(Router.basePath.length) || '/'
    if (path.replace(/\/$/, '') === Router.asPath.split(/[?#]/)[0].replace(/\/$/, '')) return true
    return !traverse(path + location.search + location.hash)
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
    // Ordinary in-page links have already reached their target.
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
  const routeComplete = (url: string) => withPageLayout(() => complete(url))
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
