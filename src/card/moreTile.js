// The "+X" tile that ends a list of icons, in the shape of the icons it follows:
// same outline, same size and same border, in a 100 by 100 box.

// The border of the badges and superbadges. Certifications have none, and get
// the same one.
const BORDER = 4.5
const STAMP_BORDER = 5.5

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
  const quarter = step / 4
  const side = (count, dx, dy) => {
    const flat = `l${dx * quarter} ${dy * quarter}`
    const hole = `a${quarter} ${quarter} 0 0 0 ${dx * 2 * quarter} ${dy * 2 * quarter}`
    return `${flat}${hole}${flat}`.repeat(count)
  }
  return `M${left} ${top}${side(columns, 1, 0)}${side(rows, 0, 1)}${side(columns, -1, 0)}${side(rows, 0, -1)}z`
}

const circle = radius =>
  `M50 ${50 - radius}a${radius} ${radius} 0 0 1 0 ${2 * radius}a${radius} ${radius} 0 0 1 0-${2 * radius}z`

// The same polygon, `inset` closer to the center than its sides, which are about
// `apothem` away from it.
const shrunk = (points, inset, apothem) =>
  points.map(point => between(point, [50, 50], inset / apothem))

const HEXAGON = [
  [50, -1.5],
  [95, 25],
  [95, 75],
  [50, 101.5],
  [5, 75],
  [5, 25]
]
const HEPTAGON = [
  [26.5, 1],
  [73.5, 1],
  [100, 35.7],
  [90.3, 79.6],
  [50, 99],
  [9.7, 79.6],
  [0, 35.7]
]

// The outline of each icon, and the one of what its border surrounds.
const SHAPES = {
  badge: { outer: circle(49.5), inner: circle(49.5 - BORDER) },
  superbadge: {
    outer: roundedPolygon(HEXAGON, 0.16),
    inner: roundedPolygon(shrunk(HEXAGON, BORDER, 45), 0.12)
  },
  certification: {
    outer: roundedPolygon(HEPTAGON, 0.12),
    inner: roundedPolygon(shrunk(HEPTAGON, BORDER, 47), 0.09),
    middle: 48
  },
  stamp: {
    outer: perforatedRectangle(7, 0.8, 14, 16, 6.16),
    inner: roundedPolygon(
      [
        [7 + STAMP_BORDER, 0.8 + STAMP_BORDER],
        [93 - STAMP_BORDER, 0.8 + STAMP_BORDER],
        [93 - STAMP_BORDER, 99.2 - STAMP_BORDER],
        [7 + STAMP_BORDER, 99.2 - STAMP_BORDER]
      ],
      0.05
    )
  }
}

// An inline SVG scales with the class of the icons it follows, and needs no CSS
// of its own. It is opaque, as it can overlap the icon before it.
function moreTile(text, shape, className) {
  const { outer, inner, middle = 50 } = SHAPES[shape]
  const fontSize = Math.min(36, Math.floor(120 / text.length))
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${text}" class="${className}">
              <path d="${outer}" style="fill: var(--color-block)"/>
              <path d="${outer}${inner}" style="fill: var(--color-line); fill-opacity: 0.25; fill-rule: evenodd"/>
              <text x="50" y="${middle}" dy="0.36em" text-anchor="middle" style="fill: var(--color-text); font-size: ${fontSize}px; font-weight: bold">${text}</text>
            </svg>`
}

export { moreTile }
