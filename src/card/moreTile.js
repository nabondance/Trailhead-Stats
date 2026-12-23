// The "+X" tile that ends a list of icons, in the shape of the icons it follows:
// same outline and same size, in a 100 by 100 box.

const between = ([ax, ay], [bx, by], share) =>
  [ax + (bx - ax) * share, ay + (by - ay) * share].map(value =>
    Number(value.toFixed(1))
  )

// A polygon whose corners are rounded over `share` of each side.
function roundedPolygon(points, share) {
  const corners = points.map((point, index) => {
    const start = between(point, points.at(index - 1), share)
    const end = between(point, points[(index + 1) % points.length], share)
    return `${start.join(' ')}Q${point.join(' ')} ${end.join(' ')}`
  })
  return `M${corners.join('L')}z`
}

// The edge of a stamp: a half circle is cut out at every step.
function perforatedRectangle(left, top, columns, rows, step) {
  const side = (count, dx, dy) => {
    const flat = `l${dx * step * 0.25} ${dy * step * 0.25}`
    const hole = `a${step * 0.25} ${step * 0.25} 0 0 0 ${dx * step * 0.5} ${dy * step * 0.5}`
    return `${flat}${hole}${flat}`.repeat(count)
  }
  return `M${left} ${top}${side(columns, 1, 0)}${side(rows, 0, 1)}${side(columns, -1, 0)}${side(rows, 0, -1)}z`
}

const SHAPES = {
  badge: { path: 'M50 3a47 47 0 0 1 0 94a47 47 0 0 1 0-94z' },
  superbadge: {
    path: roundedPolygon(
      [
        [50, 1],
        [94, 25.5],
        [94, 74.5],
        [50, 99],
        [6, 74.5],
        [6, 25.5]
      ],
      0.16
    )
  },
  certification: {
    path: roundedPolygon(
      [
        [27, 2],
        [73, 2],
        [99, 36],
        [89.5, 79],
        [50, 98],
        [10.5, 79],
        [1, 36]
      ],
      0.12
    ),
    middle: 48
  },
  stamp: { path: perforatedRectangle(8, 2, 14, 16, 6) }
}

// An inline SVG scales with the class of the icons it follows, and needs no CSS
// of its own.
function moreTile(text, shape, className) {
  const { path, middle = 50 } = SHAPES[shape]
  const fontSize = Math.min(36, Math.floor(120 / text.length))
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${text}" class="${className}">
              <path d="${path}" style="fill: var(--color-block); stroke: var(--color-line); stroke-opacity: 0.4; stroke-width: 2; stroke-linejoin: round"/>
              <text x="50" y="${middle}" dy="0.36em" text-anchor="middle" style="fill: var(--color-text); font-size: ${fontSize}px; font-weight: bold">${text}</text>
            </svg>`
}

export { moreTile }
