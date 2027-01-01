// Each peripheral region has one empty cell. The middle columns on
// desktop and the taller middle row on phones never enter the move list.
function layout(columns: number, rows: number[], regions: number[][]) {
  const gaps = regions.map(([first]) => first)
  const positions = rows.flatMap((_, row) => {
    const y = rows.slice(0, row).reduce((a, b) => a + b, 0)
    return Array.from({ length: columns }, (_, column) => `translate(${100 * column}%, ${y}px)`)
  })
  // Only render the open windows. Each SVG rectangle keeps its own size
  // and identity when it lands, including across successive slides.
  const cells = positions.map((_, i) => i).filter((i) => !gaps.includes(i))
  const initial = cells.map((i) => positions[i])
  const heights = cells.map((i) => rows[Math.floor(i / columns)])
  return { columns, regions, positions, cells, gaps, initial, heights }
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

export function animatePanes(root: SVGGElement, layout: typeof wideWindows) {
  const { columns, regions, positions, initial } = layout
  const panes = Array.from(root.children) as SVGRectElement[]
  const cells = [...layout.cells]
  const gaps = [...layout.gaps]
  const between = (min: number, max: number) => min + Math.random() * (max - min)
  let animation: Animation
  let playing = false
  let lastPane = -1
  let lastRegion = -1
  let streak = 0

  function advance() {
    // Pick a shared edge, never a diagonal. Avoid immediately undoing
    // the last slide or letting one side monopolize the sequence.
    const moves = regions.flatMap((region, side) => {
      if (side === lastRegion && streak === 2) return []
      const to = gaps[side]
      return region.flatMap((from) => {
        const dx = Math.abs((from % columns) - (to % columns))
        const dy = Math.abs(Math.floor(from / columns) - Math.floor(to / columns))
        if (dx + dy !== 1) return []
        const index = cells.indexOf(from)
        return index === lastPane ? [] : [{ side, from, to, index }]
      })
    })
    const { side, from, to, index } = moves[Math.floor(Math.random() * moves.length)]
    const pane = panes[index]
    animation = pane.animate(
      { transform: [positions[from], positions[to]] },
      {
        duration: between(2200, 2650),
        delay: lastPane === -1 ? 850 : between(1100, 2000),
        easing: 'cubic-bezier(.42,0,.58,1)',
        fill: 'both',
      },
    )
    if (!playing) animation.pause()
    animation.onfinish = () => {
      pane.style.transform = positions[to]
      cells[index] = to
      gaps[side] = from
      lastPane = index
      streak = side === lastRegion ? streak + 1 : 1
      lastRegion = side
      animation.cancel()
      advance()
    }
  }
  advance()

  return {
    setPlaying(value: boolean) {
      playing = value
      if (animation.playState === 'finished') return
      if (playing) animation.play()
      else animation.pause()
    },
    dispose() {
      animation.onfinish = null
      animation.cancel()
      initial.forEach((transform, index) => {
        panes[index].style.transform = transform
      })
    },
  }
}
