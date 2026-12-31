// A pane owns both endpoints until its move has finished. That keeps independent
// sequences from trading places or crossing when their timings overlap.
export function animatePanes(root: SVGGElement, columns: number, initial: number[]) {
  const panes = Array.from(root.children) as SVGRectElement[]
  const reserved = new Set(initial)
  const animations = new Set<Animation>()
  const position = (n: number) => `translate(${100 * (n % columns)}%, ${100 * Math.floor(n / columns)}%)`
  const ease = 'cubic-bezier(.42,0,.58,1)'
  const between = (min: number, max: number) => min + Math.random() * (max - min)
  const ready: (() => void)[] = []
  let playing = false
  let disposed = false

  // Stagger, rest and motion share the same pausable clock.
  function play(target: SVGElement, frames: Keyframe[], duration: number, next: () => void) {
    const animation = target.animate(frames, { duration, fill: 'forwards' })
    animations.add(animation)
    if (!playing) animation.pause()
    animation.onfinish = () => {
      animations.delete(animation)
      animation.cancel()
      if (!disposed) next()
    }
  }

  // Space starts so even the longest fold (4.5s) finishes before the
  // fourth pane can start. Resting panes rejoin in their own time.
  function advance() {
    ready.shift()?.()
    play(root, [], between(1750, 2250), advance)
  }

  function sequence(pane: SVGRectElement, cell: number, index: number) {
    let fold = index % 2 === 0

    function move() {
      const open = [cell - columns, cell + columns]
      if (cell % columns > 0) open.push(cell - 1)
      if (cell % columns < columns - 1) open.push(cell + 1)
      const free = open.filter((n) => n >= 0 && n < columns * 3 && !reserved.has(n))
      const next = free[Math.floor(Math.random() * free.length)] ?? cell
      reserved.add(next)
      const from = position(cell),
        to = position(next)
      const closing = fold || next === cell
      const horizontal = Math.random() < 0.5
      const shut = horizontal ? ' scaleX(0)' : ' scaleY(0)'
      const frames: Keyframe[] = closing
        ? [
            { transform: from, offset: 0, easing: ease },
            { transform: from + shut, offset: 0.4 },
            { transform: to + shut, offset: 0.58, easing: ease },
            { transform: to, offset: 1 },
          ]
        : [{ transform: from, easing: ease }, { transform: to }]
      play(pane, frames, closing ? between(3200, 4500) : between(2200, 3000), () => {
        if (cell !== next) reserved.delete(cell)
        cell = next
        pane.style.transform = to
        fold = closing ? Math.random() < 0.22 : Math.random() < 0.75
        play(pane, [], between(6000, 12000), () => ready.push(move))
      })
    }
    ready.push(move)
  }

  // Keep one central opening anchored so the primary form stays in view.
  const anchor = columns + Math.floor(columns / 2)
  initial.forEach((cell, index) => {
    if (cell !== anchor) sequence(panes[index], cell, index)
  })
  play(root, [], between(900, 1400), advance)
  function setPlaying(value: boolean) {
    playing = value
    animations.forEach((animation) => {
      if (animation.playState !== 'finished') {
        if (playing) animation.play()
        else animation.pause()
      }
    })
  }
  return {
    setPlaying,
    dispose() {
      disposed = true
      ready.length = 0
      animations.forEach((animation) => animation.cancel())
      animations.clear()
      initial.forEach((cell, index) => {
        panes[index].style.transform = position(cell)
      })
    },
  }
}
