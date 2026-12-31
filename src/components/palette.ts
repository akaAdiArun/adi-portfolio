import { gsap } from 'gsap'

// Both WebGL contexts and the DOM read the same frame timestamp, even when
// the pointer is idle. The existing GSAP ticker publishes only changes.
let elapsed = 0
let since: number | null = null
const now = () => Number(document.timeline.currentTime ?? performance.now())

export function installPalette() {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)')
  const root = document.documentElement
  let last = -1
  elapsed = 0
  function publish() {
    const amount = Math.round(1000 * crimsonMix())
    if (amount === last) return
    last = amount
    root.style.setProperty('--crimson', amount / 10 + '%')
  }
  function sync() {
    gsap.ticker.remove(publish)
    if (since !== null) elapsed += now() - since
    const intro = root.classList.contains('initializing')
    if (reduce.matches) elapsed = 0
    since = intro || document.hidden || reduce.matches ? null : now()
    publish()
    if (since !== null) gsap.ticker.add(publish)
  }
  sync()
  window.addEventListener('intro-end', sync)
  document.addEventListener('visibilitychange', sync)
  reduce.addEventListener('change', sync)
  return () => {
    gsap.ticker.remove(publish)
    root.style.removeProperty('--crimson')
    window.removeEventListener('intro-end', sync)
    document.removeEventListener('visibilitychange', sync)
    reduce.removeEventListener('change', sync)
    since = null
  }
}

export function crimsonMix() {
  const phase = (elapsed + (since === null ? 0 : now() - since)) % 15400
  const blend = Math.max(0, Math.min(1, (phase - 8000) / 1200, (15400 - phase) / 1200))
  return blend * blend * (3 - 2 * blend)
}
