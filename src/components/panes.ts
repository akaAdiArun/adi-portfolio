// One gap per edge group, initially at its first cell. The entire middle
// row stays open so the main ring can drift across the scene.
function layout(columns: number, edges: number[][]) {
  const positions = Array.from(
    { length: columns * 3 },
    (_, cell) => `translate(${100 * (cell % columns)}%, ${100 * Math.floor(cell / columns)}%)`,
  )
  const initial = positions.map((position, cell) =>
    edges.some(([gap]) => gap === cell) ? position + ' scaleY(0)' : position,
  )
  return { columns, edges, positions, initial }
}

export const wideWindows = layout(7, [
  [1, 0],
  [18, 19, 20],
  [6, 4],
  [14, 15, 16],
])
export const compactWindows = layout(4, [
  [3, 2],
  [8, 9],
])

export function animatePanes(root: SVGGElement, { edges, positions, initial }: typeof wideWindows) {
  const panes = Array.from(root.children) as SVGRectElement[]
  const gaps = edges.map(([cell]) => cell)
  const between = (min: number, max: number) => min + Math.random() * (max - min)
  let animations: Animation[] = []
  let playing = false
  let turn = 0

  function advance() {
    const index = turn % edges.length
    const gap = gaps[index]
    const neighbors = edges[index].filter((cell) => Math.abs(cell - gap) === 1)
    const fold = !neighbors.length || (edges.length === 2 && turn % 5 === 2)
    const choices = fold ? edges[index].filter((cell) => cell !== gap) : neighbors
    const cell = choices[Math.floor(Math.random() * choices.length)]
    const from = positions[cell]
    const to = positions[gap]
    const shut = ' scaleY(0)'
    const timing: KeyframeAnimationOptions = {
      duration: fold ? between(3200, 4500) : between(2200, 3000),
      delay: turn === 0 ? between(900, 1400) : between(1200, 2400),
      easing: 'cubic-bezier(.42,0,.58,1)',
      fill: 'both',
    }

    // A slide trades places with a gap. During a fold the two openings
    // exchange equal areas on the same clock, so coverage stays constant.
    animations = [panes[cell].animate({ transform: [from, fold ? from + shut : to] }, timing)]
    if (fold) animations.push(panes[gap].animate({ transform: [to + shut, to] }, timing))
    if (!playing) animations.forEach((animation) => animation.pause())
    animations[0].onfinish = () => {
      panes[cell].style.transform = from + shut
      panes[gap].style.transform = to
      gaps[index] = cell
      turn++
      animations.forEach((animation) => animation.cancel())
      advance()
    }
  }
  advance()

  return {
    setPlaying(value: boolean) {
      playing = value
      animations.forEach((animation) => {
        if (animation.playState !== 'finished') {
          if (playing) animation.play()
          else animation.pause()
        }
      })
    },
    dispose() {
      animations.forEach((animation) => {
        animation.onfinish = null
        animation.cancel()
      })
      initial.forEach((transform, index) => {
        panes[index].style.transform = transform
      })
    },
  }
}
