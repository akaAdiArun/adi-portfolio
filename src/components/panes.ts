// Each path carries one opening in the paper. Keep the two central
// columns clear on desktop and the taller middle row clear on phones.
function layout(columns: number, rows: number[], paths: number[][]) {
  const heights = rows.flatMap((height) => Array(columns).fill(height) as number[])
  const positions = heights.map((_, cell) => {
    const y = rows.slice(0, Math.floor(cell / columns)).reduce((a, b) => a + b, 0)
    return `translate(${100 * (cell % columns)}%, ${y}px)`
  })
  const initial = positions.map((position, cell) =>
    paths.some(([gap]) => gap === cell) ? position + ' scaleY(0)' : position,
  )
  return { columns, paths, heights, positions, initial }
}

export const wideWindows = layout(
  6,
  [150, 150],
  [
    [1, 0, 6, 7],
    [10, 11, 5, 4],
  ],
)
export const compactWindows = layout(
  3,
  [90, 120, 90],
  [
    [2, 1, 0],
    [6, 7, 8],
  ],
)

export function animatePanes(root: SVGGElement, { columns, paths, positions, initial }: typeof wideWindows) {
  const panes = Array.from(root.children) as SVGRectElement[]
  const gaps = paths.map(() => 0)
  const direction = paths.map(() => 1)
  const between = (min: number, max: number) => min + Math.random() * (max - min)
  let animations: Animation[] = []
  let playing = false
  let turn = 0

  function advance() {
    const lead = turn % paths.length
    const longMove = turn % 5 === 3
    const pair = !longMove && turn % 3 === 0
    const delay = turn === 0 ? 850 : between(630, 1050)
    const duration = longMove ? between(3200, 3900) : between(2200, 2650)
    const shut = ' scaleY(0)'
    animations = []
    const moves = (pair ? [lead, 1 - lead] : [lead]).map((index, order) => {
      const path = paths[index]
      const start = gaps[index]
      // The desktop paths loop around a corner. On a narrow screen
      // bounce along the edge without ever crossing the center row.
      if (path.length === 3 && (start === 0 || start === 2)) direction[index] = start === 0 ? 1 : -1
      const end = (start + direction[index] + path.length) % path.length
      const cell = path[end]
      const gap = path[start]
      // Folding stacked windows splits the opening into two strips.
      // Slide vertically at full height, even on the slower beats.
      const fold = longMove && Math.floor(cell / columns) === Math.floor(gap / columns)
      const from = positions[cell]
      const to = positions[gap]
      const timing: KeyframeAnimationOptions = {
        duration,
        delay: delay + order * 440,
        easing: 'cubic-bezier(.42,0,.58,1)',
        fill: 'both',
      }
      animations.push(panes[cell].animate({ transform: [from, fold ? from + shut : to] }, timing))
      if (fold) animations.push(panes[gap].animate({ transform: [to + shut, to] }, timing))
      return () => {
        panes[cell].style.transform = from + shut
        panes[gap].style.transform = to
        gaps[index] = end
      }
    })
    if (!playing) animations.forEach((animation) => animation.pause())
    // Commit after the trailing pane lands, before clearing the fills.
    animations[animations.length - 1].onfinish = () => {
      moves.forEach((commit) => commit())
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
