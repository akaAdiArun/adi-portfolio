// One initial scene per document. A cached module or an early fallback can
// finish before the intro mounts, so always replay the settled milestones.
type Step = 'modules' | 'physics' | 'frame' | 'fallback'
type Listener = (step: Step) => void
const settled = new Set<Step>()
const listeners = new Set<Listener>()

export function reportScene(step: Step) {
  if (settled.has(step)) return
  settled.add(step)
  listeners.forEach((notify) => notify(step))
}

export function observeScene(notify: Listener, signal: AbortSignal) {
  listeners.add(notify)
  signal.addEventListener('abort', () => listeners.delete(notify), { once: true })
  settled.forEach(notify)
}
