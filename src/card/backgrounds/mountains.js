// Mountain ridges in the mist, one behind the other down the card. Trails add
// ridges, the rank makes them higher, badges are the trees, and each
// certification family lights up a crest. Superbadges change nothing here.
import { periodicNoise } from './random.js'
import { CARD_WIDTH, svgImage, linePath, wash } from './svg.js'
import { alongCard, clamp } from './art.js'

const STEP = 7

// The crest of one ridge, as [x, y] around y = 0.
function crestLine(random, height) {
  const octaves = [3, 7, 17, 41].map((cells, index) => ({
    weight: 0.42 ** index,
    size: CARD_WIDTH / cells,
    offset: random(),
    noise: periodicNoise(random, cells, 1)
  }))
  const points = []
  for (let x = -STEP; x <= CARD_WIDTH + STEP; x += STEP) {
    const value = octaves.reduce(
      (sum, { weight, size, offset, noise }) =>
        sum + weight * (0.5 - 2 * Math.abs(noise(x / size + offset, offset))),
      0
    )
    points.push([x, -value * height])
  }
  return points
}

// Firs on the crest, in groups, as points to insert in its line.
function withTrees(crest, count, random) {
  const trees = new Map()
  for (let tries = 0; trees.size < count && tries < count * 2; tries++) {
    const first = 1 + Math.floor(random() * (crest.length - 2))
    const group = 3 + Math.floor(random() * 7)
    for (let i = 0; i < group && trees.size < count; i++) {
      const index = first + i
      const isGap = random() < 0.25
      if (index < crest.length - 1 && !isGap) {
        trees.set(index, 6 + random() * 9)
      }
    }
  }
  return crest.flatMap(([x, y], index) => {
    const size = trees.get(index)
    return size
      ? [
          [x - 3, y + 1],
          [x, y - size],
          [x + 3, y + 1]
        ]
      : [[x, y]]
  })
}

// The middle of each crest, from the first one below the title to the last one
// just above the bottom of the card.
function crestHeights(cardHeight, gap) {
  const first = Math.min(190, cardHeight * 0.42)
  const room = cardHeight - 40 - first
  const steps = Math.max(1, Math.round(room / gap))
  return Array.from({ length: steps + 1 }, (_, index) =>
    Math.round(first + (room * index) / steps)
  )
}

function mountains(art) {
  const gap = 1680 / clamp(4 + art.trails / 20, 4, 8)
  const crests = crestHeights(art.height, gap)
  const count = crests.length
  const height = 70 + art.tier * 70
  const treesPerRidge = Math.round((Math.min(art.badges, 800) * gap) / 4200)
  // Long enough to end behind the next ridge.
  const depth = Math.round(crests[1] - crests[0] + height * 1.6)

  const ridges = crests.map((y, index) => ({
    y,
    crest: crestLine(art.random(`ridge ${index}`), height)
  }))
  const outlines = ridges.map(({ crest }, index) =>
    withTrees(crest, treesPerRidge, art.random(`trees ${index}`))
  )

  const strength = art.isDark ? 0.62 : 0.46
  const defs = [-7, 7].map(
    (shift, tint) =>
      `<linearGradient id='m${tint}' gradientUnits='userSpaceOnUse' x2='0' y1='${-Math.round(height * 0.8)}' y2='${depth}'><stop stop-color='${art.tone(strength, shift)}'/><stop offset='.3' stop-color='${art.tone(strength * 0.45, shift)}'/><stop offset='.7' stop-color='${art.tone(strength * 0.1, shift)}'/><stop offset='1' stop-color='${art.base}'/></linearGradient>`
  )
  const shapes = outlines.map(
    (outline, index) =>
      `<path id='r${index}' fill='url(#m${index % 2})' d='${linePath(outline)}V${depth}H-${STEP}z'/>`
  )

  // The lit part of a crest fades out at both ends.
  const families = alongCard(
    art,
    art.height / (count * 2),
    art.height / (count / 2)
  )
  const lights = families.map((family, index) => {
    const ridge =
      families.length > count
        ? index % count
        : Math.floor((index * count) / families.length)
    const { crest } = ridges[ridge]
    const share = clamp(0.24 + 0.06 * Math.sqrt(family.count), 0.3, 0.46)
    const random = art.random(`family ${index}`)
    // On the right first, then on the left when the crests are all taken.
    const start = (index < count ? 0.5 : 0) + random() * (0.5 - share)
    const points = crest.slice(
      Math.floor(start * crest.length),
      Math.ceil((start + share) * crest.length)
    )
    defs.push(
      `<linearGradient id='f${index}'><stop stop-color='${family.color}' stop-opacity='0'/><stop offset='.5' stop-color='${family.color}'/><stop offset='1' stop-color='${family.color}' stop-opacity='0'/></linearGradient>`
    )
    return {
      ridge,
      svg: `<g fill='none' stroke='url(#f${index})' stroke-width='2.5' stroke-linejoin='round'><path id='g${index}' d='${linePath(points)}'/><use href='#g${index}' stroke-width='9' opacity='.25'/></g>`
    }
  })

  const place = index => {
    const lit = lights.filter(light => light.ridge === index)
    return `<g transform='translate(0 ${ridges[index].y})'><use href='#r${index}'/>${lit.map(light => light.svg).join('')}</g>`
  }

  return [
    ...sun(art),
    svgImage(
      `<defs>${defs.join('')}${shapes.join('')}</defs>${ridges.map((_, index) => place(index)).join('')}`,
      art.height
    )
  ]
}

// In the corner that the header leaves free, on every card width: a white sun
// on the light card, a pale moon on the dark one.
function sun(art) {
  const random = art.random('sun')
  const position = `calc(100% - ${Math.round(70 + random() * 90)}px) ${Math.round(58 + random() * 20)}px`
  const disc = art.isDark ? art.tone(0.85, 0, 0.7) : art.base
  return [
    `radial-gradient(circle 32px at ${position}, ${disc} 29px, transparent 31px)`,
    wash(art.tone(1, 8), position, 260, art.isDark ? 0.6 : 0.5)
  ]
}

export { mountains }
