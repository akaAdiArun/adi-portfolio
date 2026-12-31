// A pane owns both endpoints until its move has finished. That keeps independent
// sequences from trading places or crossing when their timings overlap.
export function animatePanes(root: SVGGElement, columns: number, initial: number[]) {
  const panes = Array.from(root.children) as SVGRectElement[]
  const reserved = new Set(initial)
  const animations = new Set<Animation>()
  const position = (n: number) => `translate(${100 * (n % columns)}%, ${100 * Math.floor(n / columns)}%)`
  const ease = 'cubic-bezier(.64,0,.19,1)'
  const between = (min: number, max: number) => min + Math.random() * (max - min)
  let playing = false
  let disposed = false

  function sequence(pane: SVGRectElement, cell: number, index: number) {
    let fold = index % 2 === 0

    // Idle time uses the same animation clock as the movement so pause/resume
    // preserves the current layout and remaining delays, including out of view.
    function play(frames: Keyframe[], duration: number, next: () => void) {
      const animation = pane.animate(frames, { duration, fill: 'forwards' })
      animations.add(animation)
      if (!playing) animation.pause()
      animation.onfinish = () => {
        animations.delete(animation)
        animation.cancel()
        if (!disposed) next()
      }
    }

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
            { transform: from + shut, offset: 0.36 },
            { transform: to + shut, offset: 0.59, easing: ease },
            { transform: to, offset: 1 },
          ]
        : [{ transform: from, easing: ease }, { transform: to }]
      play(frames, closing ? between(1850, 2650) : between(1100, 1650), () => {
        if (cell !== next) reserved.delete(cell)
        cell = next
        pane.style.transform = to
        fold = closing ? Math.random() < 0.22 : Math.random() < 0.75
        play([], between(3400, 7500), move)
      })
    }
    play([], 450 + index * 390 + between(0, 210), move)
  }

  // Keep one central opening anchored so the primary form stays in view.
  const anchor = columns + Math.floor(columns / 2)
  initial.forEach((cell, index) => {
    if (cell !== anchor) sequence(panes[index], cell, index)
  })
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
      animations.forEach((animation) => animation.cancel())
      animations.clear()
      initial.forEach((cell, index) => {
        panes[index].style.transform = position(cell)
      })
    },
  }
}
