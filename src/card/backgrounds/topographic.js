// A topographic map. Badges add contour lines, superbadges are summits, trails
// are dashed paths between summits, and each certification family lights up the
// lines around one spot in its color.
import { periodicNoise } from './random.js'
import { CARD_WIDTH, art as drawing, smoothPath, wash } from './svg.js'
import { heightGrid, contourLines, thinned } from './contours.js'
import { alongCard, clamp } from './art.js'

const CELL = 14
// Contour paths are drawn at twice the size: whole numbers are then half
// pixels, precise enough for thin lines.
const SCALE = 2

function terrain(random, height) {
  const octaves = [
    { cells: 4, weight: 1 },
    { cells: 8, weight: 0.24 },
    { cells: 18, weight: 0.04 }
  ].map(({ cells, weight }) => {
    const size = CARD_WIDTH / cells
    return {
      weight,
      size,
      offset: random(),
      noise: periodicNoise(random, cells + 2, Math.ceil(height / size) + 2)
    }
  })
  return (x, y) =>
    octaves.reduce(
      (sum, { weight, size, offset, noise }) =>
        sum + weight * noise(x / size + offset, y / size + offset),
      0
    )
}

// The highest points first, at least `gap` apart and away from the edges.
function summits(grid, gap = 90) {
  const margin = Math.ceil(30 / grid.cell) + 1
  const found = []
  for (let row = margin; row <= grid.rows - margin; row++) {
    for (let column = margin; column <= grid.columns - margin; column++) {
      const value = grid.at(column, row)
      const isTop = [-1, 0, 1].every(dy =>
        [-1, 0, 1].every(dx => grid.at(column + dx, row + dy) <= value)
      )
      if (isTop && value > 0.1) {
        found.push({
          x: (column - 1) * grid.cell,
          y: (row - 1) * grid.cell,
          value
        })
      }
    }
  }
  found.sort((a, b) => b.value - a.value)
  return found.filter((summit, index) =>
    found
      .slice(0, index)
      .every(other => Math.hypot(other.x - summit.x, other.y - summit.y) > gap)
  )
}

// Curves from summit to summit, each to the nearest one not visited yet, from the
// top of the card: the start, two control points and the end.
function trailPaths(peaks, count, random) {
  const rest = [...peaks].sort((a, b) => a.y - b.y)
  const paths = []
  let from = rest.shift()
  while (from && rest.length > 0 && paths.length < count) {
    const distance = to => Math.hypot(to.x - from.x, to.y - from.y)
    rest.sort((a, b) => distance(a) - distance(b))
    const to = rest.shift()
    const [dx, dy] = [to.x - from.x, to.y - from.y]
    const bend = (random() < 0.5 ? -1 : 1) * (0.15 + random() * 0.2)
    // An S curve: the two control points are on opposite sides.
    const point = (share, side) => [
      Math.round(from.x + dx * share - dy * bend * side),
      Math.round(from.y + dy * share + dx * bend * side)
    ]
    paths.push([
      [from.x, from.y],
      point(0.35, 1),
      point(0.65, -1),
      [to.x, to.y]
    ])
    from = to
  }
  return paths
}

// The spots of the certification families, on the right first: the text of the
// card starts on the left.
function familySpots(art) {
  const random = art.random('families')
  return alongCard(art, 110, 560).map(({ color, count, y, step }, index) => ({
    color,
    x: CARD_WIDTH * (index % 2 ? 0.1 + random() * 0.3 : 0.65 + random() * 0.25),
    y: y + step * (0.3 + random() * 0.4),
    radius: 130 + 45 * Math.sqrt(Math.min(count, 12))
  }))
}

function topographic(art) {
  const grid = heightGrid(terrain(art.random('terrain'), art.height), CELL, {
    width: CARD_WIDTH,
    height: art.height
  })
  const count = Math.round(clamp(6 + Math.sqrt(art.badges) / 2.2, 6, 20))
  const levels = Array.from({ length: count }, (_, index) => {
    const share = (index + 0.5) / count
    const lines = contourLines(grid, -0.62 + 1.24 * share).map(
      ({ points, closed }) => ({
        points: thinned(points, CELL).map(([x, y]) => [x * SCALE, y * SCALE]),
        closed
      })
    )
    return { index, share, lines }
  }).filter(level => level.lines.length > 0)

  const defs = levels.map(
    ({ index, lines }) =>
      `<path id='l${index}' d='${lines.map(line => smoothPath(line.points, line.closed)).join('')}'/>`
  )
  const all = levels.map(({ index }) => `<use href='#l${index}'/>`).join('')
  const contours = levels.map(({ index, share }) => {
    const isMain = index % 4 === 1
    return {
      name: 'contour',
      isMain,
      svg: `<use href='#l${index}' stroke='${art.tone(isMain ? 0.6 : 0.3, share * 50 - 25)}' stroke-width='${isMain ? 3 : 1.8}'/>`
    }
  })

  const lights = familySpots(art).map(({ color, x, y, radius }, index) => {
    const at = [x, y, radius].map(value => Math.round(value * SCALE))
    defs.push(
      `<radialGradient id='f${index}' gradientUnits='userSpaceOnUse' cx='${at[0]}' cy='${at[1]}' r='${at[2]}'><stop stop-color='${color}'/><stop offset='.45' stop-color='${color}' stop-opacity='.75'/><stop offset='1' stop-color='${color}' stop-opacity='0'/></radialGradient>`
    )
    return {
      name: 'light',
      x,
      y,
      radius,
      svg: `<g stroke='url(#f${index})' stroke-width='3.4'>${all}</g>`
    }
  })

  const peaks = summits(grid)
  const conquered = peaks.slice(0, art.superbadges)
  const trails = trailPaths(
    peaks,
    Math.ceil(art.trails / 12),
    art.random('trails')
  )
  const trailPath = trails
    .map(curve => curve.map(point => point.join(' ')))
    .map(([from, ...rest]) => `M${from}C${rest.join(' ')}`)
    .join('')
  const marks = conquered.map(({ x, y }) => `M${x} ${y - 8}l7 12h-14z`).join('')

  return [
    drawing(defs, [
      {
        attributes: `fill='none' transform='scale(${1 / SCALE})'`,
        parts: [...contours, ...lights]
      },
      {
        parts: [
          {
            name: 'trail',
            curves: trails,
            svg: `<path d='${trailPath}' fill='none' stroke='${art.tone(0.85, 20)}' stroke-width='2' stroke-linecap='round' stroke-dasharray='6 7'/>`
          },
          {
            name: 'summits',
            points: conquered,
            svg: `<path d='${marks}' fill='${art.tone(1)}' stroke='${art.base}' stroke-width='2' paint-order='stroke' stroke-linejoin='round'/>`
          }
        ]
      }
    ]),
    wash(art.tone(1, 10), { x: 1, y: 0 }, 620, art.isDark ? 0.3 : 0.16),
    wash(art.tone(1, -20), { x: 0, y: 0.55 }, 560, art.isDark ? 0.22 : 0.12),
    wash(art.tone(1, 18), { x: 1, y: 1 }, 620, art.isDark ? 0.25 : 0.14)
  ]
}

export { topographic }
