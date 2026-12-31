// A background is a list of layers, the first on top. They describe what is drawn,
// as numbers and named parts, and cssLayers writes them as CSS.
import { hexToRgb } from '../palette.js'

// The width of every card. The height is only known once the card is laid out.
const CARD_WIDTH = 840

// An SVG as a CSS image. The markup only holds single quotes.
function svgImage(content, height) {
  const width = CARD_WIDTH
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${height}' viewBox='0 0 ${width} ${height}'>${content}</svg>`
  const encoded = svg.replace(/[%#<>]/g, encodeURIComponent)
  return `url("data:image/svg+xml,${encoded}")`
}

// A place on the card: `x` and `y` from 0 to 1, whatever the height of the card, or
// `right` and `top` in pixels.
function cssPosition({ x, y, right, top }) {
  if (right !== undefined) return `calc(100% - ${right}px) ${top}px`
  const percent = share => (share === 0 ? '0' : `${Math.round(share * 100)}%`)
  return `${percent(x)} ${percent(y)}`
}

// A soft spot of color.
const wash = (color, place, radius, opacity) => ({
  type: 'wash',
  color,
  place,
  radius,
  opacity
})

// A sun or a moon.
const disc = (color, place) => ({ type: 'disc', color, place })

// The drawing. A group has `parts`, in order, and maybe the `attributes` that they
// share. A part has a `name`, its `svg`, and what it is drawn from.
const art = (defs, groups) => ({ type: 'art', defs, groups })

const groupSvg = ({ attributes, parts }) => {
  const content = parts.map(({ svg }) => svg).join('')
  return attributes ? `<g ${attributes}>${content}</g>` : content
}

const CSS_LAYER = {
  wash({ color, place, radius, opacity }) {
    const [r, g, b] = hexToRgb(color)
    return `radial-gradient(circle ${radius}px at ${cssPosition(place)}, rgba(${r},${g},${b},${opacity}), rgba(${r},${g},${b},0))`
  },
  disc: ({ color, place }) =>
    `radial-gradient(circle 32px at ${cssPosition(place)}, ${color} 29px, transparent 31px)`,
  art: ({ defs, groups }, height) =>
    svgImage(
      `<defs>${defs.join('')}</defs>${groups.map(groupSvg).join('')}`,
      height
    )
}

// The layers as CSS background images, on a card of this height.
const cssLayers = (layers, height) =>
  layers.map(layer => CSS_LAYER[layer.type](layer, height))

// Path data with relative whole numbers, the shortest form. Rounding is done on
// the absolute position, so the errors do not add up.
function linePath(points) {
  let [x, y] = points[0].map(Math.round)
  let path = `M${x} ${y}l`
  for (const point of points.slice(1)) {
    const [nextX, nextY] = point.map(Math.round)
    path += `${nextX - x} ${nextY - y} `
    x = nextX
    y = nextY
  }
  return path.trimEnd()
}

// A smooth line: each point bends the curve between the middles of its two
// segments. `t` mirrors the previous control point, which lands on the next
// point, so a curve costs two numbers. Each end is computed from the mirrored
// position, so the rounding errors do not add up.
function smoothPath(points, closed) {
  const middle = (a, b) => [
    Math.round((a[0] + b[0]) / 2),
    Math.round((a[1] + b[1]) / 2)
  ]
  const start = closed
    ? middle(points[points.length - 1], points[0])
    : points[0].map(Math.round)
  const bends = closed ? points : points.slice(1, -1)
  if (bends.length === 0) return linePath(points)
  const end = closed ? start : points[points.length - 1].map(Math.round)
  let control = bends[0].map(Math.round)
  let position = start
  let path = `M${start.join(' ')}q${control[0] - start[0]} ${control[1] - start[1]} `
  bends.forEach((_, index) => {
    const next =
      index === bends.length - 1 ? end : middle(control, bends[index + 1])
    path += `${index === 1 ? 't' : ''}${next[0] - position[0]} ${next[1] - position[1]} `
    control = [2 * next[0] - control[0], 2 * next[1] - control[1]]
    position = next
  })
  return path.trimEnd() + (closed ? 'z' : '')
}

export { CARD_WIDTH, art, cssLayers, disc, linePath, smoothPath, wash }
