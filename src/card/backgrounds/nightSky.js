// The night sky on the dark card, a printed star chart on the light one. Badges
// are the stars along a milky way, superbadges the brightest ones, trails are
// shooting stars, and each certification family is a constellation in its color.
import { CARD_WIDTH, art as drawing, smoothPath, wash } from './svg.js'
import { alongCard, clamp } from './art.js'

const CLOUD_HUES = [0, 14, -14]
// The milky way and the lines of the chart wind once over this height.
const WAVE = 1680

// Dots of one size and one color, as zero-length lines with round caps.
const dots = (points, size, color, opacity = 1) =>
  points.length === 0
    ? ''
    : `<path d='${points.map(([x, y]) => `M${Math.round(x)} ${Math.round(y)}h0`).join('')}' stroke='${color}' stroke-width='${size}' opacity='${opacity}'/>`

const starsPart = (points, size, color, opacity) => ({
  name: 'stars',
  points,
  size,
  color,
  svg: dots(points, size, color, opacity)
})

const gauss = random =>
  Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random())

// The middle of the milky way, at each height.
function milkyWay(random) {
  const phase = random() * Math.PI * 2
  const lean = random() < 0.5 ? -1 : 1
  return y => {
    const turn = (y / WAVE) * Math.PI * 2
    return (
      CARD_WIDTH *
      (0.58 +
        0.2 * lean * Math.sin(turn + phase) +
        0.04 * Math.sin(3 * turn + phase))
    )
  }
}

function starField(art, bandX) {
  const random = art.random('stars')
  const density = clamp(80 + art.badges * 0.7, 80, 780) / 1680
  const count = Math.round(density * art.height)
  return Array.from({ length: count }, () => {
    const y = random() * art.height
    const inBand = random() < 0.55
    const x = inBand ? bandX(y) + gauss(random) * 85 : random() * CARD_WIDTH
    return { x, y, size: random() ** 3 }
  })
}

// A few points around a center, joined by their shortest tree.
function constellation(center, count, height, random) {
  const stars = [center]
  for (let tries = 0; stars.length < count && tries < 200; tries++) {
    const from = stars[Math.floor(random() ** 0.5 * stars.length)]
    const angle = random() * Math.PI * 2
    const reach = 45 + random() * 40
    const star = [
      clamp(from[0] + Math.cos(angle) * reach, 25, CARD_WIDTH - 25),
      clamp(from[1] + Math.sin(angle) * reach, 25, height - 25)
    ]
    if (stars.every(([x, y]) => Math.hypot(x - star[0], y - star[1]) > 38)) {
      stars.push(star)
    }
  }
  const lines = []
  const rest = stars.slice(1)
  const joined = [stars[0]]
  while (rest.length > 0) {
    let best
    for (const from of joined) {
      for (const to of rest) {
        const distance = Math.hypot(from[0] - to[0], from[1] - to[1])
        if (!best || distance < best.distance) best = { from, to, distance }
      }
    }
    lines.push([best.from, best.to])
    joined.push(best.to)
    rest.splice(rest.indexOf(best.to), 1)
  }
  return { stars, lines }
}

// A star with four thin rays.
function sparkle(x, y, size) {
  const ray = Math.round(size)
  return `M${Math.round(x)} ${Math.round(y - size)}q1 ${ray - 1} ${ray} ${ray}q${1 - ray} 1 ${-ray} ${ray}q-1 ${1 - ray} ${-ray} ${-ray}q${ray - 1} -1 ${ray} ${-ray}z`
}

// The curved coordinate lines of a star chart.
function chartGrid(random, height, color) {
  const phase = random() * Math.PI * 2
  const step = 70
  const line = (length, wave, point) => {
    const points = []
    for (let at = -step; at <= length + step; at += step) {
      const turn = (at / wave) * Math.PI * 2
      points.push(point(at, 38 * Math.sin(turn + phase)))
    }
    return smoothPath(points, false)
  }
  const across = Array.from({ length: Math.ceil(height / 210) }, (_, index) =>
    line(CARD_WIDTH, CARD_WIDTH, (x, shift) => [x, 105 + index * 210 + shift])
  )
  const down = Array.from({ length: 4 }, (_, index) =>
    line(height, WAVE, (y, shift) => [105 + index * 210 + shift, y])
  )
  return `<path d='${across.join('')}${down.join('')}' stroke='${color}' stroke-width='1' stroke-dasharray='1 5'/>`
}

function nightSky(art) {
  // The halo of the text covers the stars behind it, so they can be as bright as
  // the text, or as dark as ink on the chart.
  const ink = art.isDark ? '#FFFFFF' : art.tone(1, 0, 0.07)
  const bandX = milkyWay(art.random('milky way'))
  const defs = []

  const dust = art.random('dust')
  const cloudCount = Math.ceil(art.height / 76)
  const clouds = Array.from({ length: cloudCount }, (_, index) => {
    const y = ((index + dust() * 0.6) / cloudCount) * art.height
    const x = bandX(y) + gauss(dust) * 35
    const radius = Math.round(150 + dust() * 90)
    return {
      name: 'cloud',
      svg: `<circle cx='${Math.round(x)}' cy='${Math.round(y)}' r='${radius}' fill='url(#n${index % CLOUD_HUES.length})'/>`
    }
  })
  const cloudOpacity = art.isDark ? 0.27 : 0.15
  CLOUD_HUES.forEach((shift, index) => {
    const color = art.tone(1, shift)
    defs.push(
      `<radialGradient id='n${index}'><stop stop-color='${color}' stop-opacity='${cloudOpacity}'/><stop offset='.5' stop-color='${color}' stop-opacity='${cloudOpacity * 0.4}'/><stop offset='1' stop-color='${color}' stop-opacity='0'/></radialGradient>`
    )
  })

  const stars = starField(art, bandX)
  const sized = (from, to) =>
    stars
      .filter(({ size }) => size >= from && size < to)
      .map(({ x, y }) => [x, y])
  const field = [
    {
      name: 'grid',
      svg: chartGrid(
        art.random('grid'),
        art.height,
        art.tone(art.isDark ? 0.35 : 0.9)
      )
    },
    starsPart(sized(0, 0.15), 1.3, ink, art.isDark ? 0.45 : 0.6),
    starsPart(sized(0.15, 0.5), 2, ink, art.isDark ? 0.65 : 0.75),
    starsPart(sized(0.5, 0.8), 2.8, ink, art.isDark ? 0.85 : 0.9),
    starsPart(sized(0.8, 1), 9, ink, 0.14),
    starsPart(sized(0.8, 1), 3.6, ink)
  ]

  const figures = alongCard(art, 130, 480).map((family, index) => {
    const { color, count, y, step } = family
    const random = art.random(`family ${index}`)
    const share = index % 2 ? 0.12 + random() * 0.25 : 0.68 + random() * 0.2
    const { stars, lines } = constellation(
      [CARD_WIDTH * share, y + step * (0.35 + random() * 0.3)],
      Math.round(clamp(3 + count, 4, 10)),
      art.height,
      random
    )
    const path = lines
      .map(line => line.map(point => point.map(Math.round).join(' ')))
      .map(([from, to]) => `M${from}L${to}`)
      .join('')
    return {
      name: 'constellation',
      color,
      stars,
      lines,
      svg:
        `<path d='${path}' stroke='${color}' stroke-width='2'/>` +
        dots(stars, 15, color, 0.25) +
        dots(stars, 7, color) +
        dots(stars, 3, art.isDark ? ink : art.base)
    }
  })

  const bright = art.random('superbadges')
  const superbadges = Math.min(art.superbadges, 40, Math.ceil(art.height / 25))
  const sparkles = Array.from({ length: superbadges }, (_, index) => {
    const y = ((index + bright()) / superbadges) * (art.height - 60) + 30
    const x = 30 + bright() * (CARD_WIDTH - 60)
    return { x, y, size: 9 + bright() * 7 }
  })
  const glints = {
    name: 'superbadges',
    points: sparkles,
    svg:
      sparkles.length === 0
        ? ''
        : dots(
            sparkles.map(({ x, y }) => [x, y]),
            22,
            ink,
            0.1
          ) +
          `<path stroke='none' fill='${ink}' d='${sparkles.map(({ x, y, size }) => sparkle(x, y, size)).join('')}'/>`
  }

  const falling = art.random('trails')
  const meteorCount = Math.min(
    Math.ceil(art.trails / 15),
    Math.ceil(art.height / 210)
  )
  const meteors = Array.from({ length: meteorCount }, (_, index) => {
    const x = Math.round(160 + falling() * (CARD_WIDTH - 200))
    const y = Math.round(
      40 + ((index + falling() * 0.6) / meteorCount) * (art.height - 40)
    )
    const length = Math.round(70 + falling() * 70)
    return {
      name: 'meteor',
      svg: `<path d='M${x} ${y}l${-length} ${-Math.round(length * 0.42)}' stroke='url(#s)' stroke-width='2'/>`
    }
  })
  defs.push(
    `<linearGradient id='s'><stop stop-color='${ink}' stop-opacity='0'/><stop offset='1' stop-color='${ink}'/></linearGradient>`
  )

  return [
    drawing(defs, [
      { parts: clouds },
      {
        attributes: `fill='none' stroke-linecap='round'`,
        parts: [...field, ...meteors, ...figures, glints]
      }
    ]),
    wash(art.tone(1, 0), { x: 1, y: 0 }, 700, art.isDark ? 0.22 : 0.1)
  ]
}

export { nightSky }
