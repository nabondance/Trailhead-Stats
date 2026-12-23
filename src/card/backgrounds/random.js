// Seeded randomness: the same seed always gives the same art. Ported from the
// procedural banners of Trailhead-Banner.

// cyrb128: four 32-bit hashes of a string.
function hash(text) {
  let h1 = 1779033703
  let h2 = 3144134277
  let h3 = 1013904242
  let h4 = 2773480762
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i)
    h1 = h2 ^ Math.imul(h1 ^ code, 597399067)
    h2 = h3 ^ Math.imul(h2 ^ code, 2869860233)
    h3 = h4 ^ Math.imul(h3 ^ code, 951274213)
    h4 = h1 ^ Math.imul(h4 ^ code, 2716044179)
  }
  h1 = Math.imul(h3 ^ (h1 >>> 18), 597399067)
  h2 = Math.imul(h4 ^ (h2 >>> 22), 2869860233)
  h3 = Math.imul(h1 ^ (h3 >>> 17), 951274213)
  h4 = Math.imul(h2 ^ (h4 >>> 19), 2716044179)
  h1 ^= h2 ^ h3 ^ h4
  h2 ^= h1
  h3 ^= h1
  h4 ^= h1
  return [h1 >>> 0, h2 >>> 0, h3 >>> 0, h4 >>> 0]
}

// sfc32: a function that returns the next number, from 0 to 1 excluded.
function seeded(seed) {
  let [a, b, c, d] = hash(seed)
  const next = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 12; i++) next()
  return next
}

const fade = t => t * t * t * (t * (t * 6 - 15) + 10)
const lerp = (a, b, t) => a + (b - a) * t
const wrap = (value, size) => ((value % size) + size) % size

// Gradient noise over `columns` by `rows` cells, about -0.7 to 0.7. It repeats
// beyond them, without a seam.
function periodicNoise(random, columns, rows) {
  const gradients = Array.from({ length: columns * rows }, () => {
    const angle = random() * Math.PI * 2
    return [Math.cos(angle), Math.sin(angle)]
  })
  const corner = (column, row, dx, dy) => {
    const [gx, gy] =
      gradients[wrap(row, rows) * columns + wrap(column, columns)]
    return gx * dx + gy * dy
  }
  return (x, y) => {
    const column = Math.floor(x)
    const row = Math.floor(y)
    const dx = x - column
    const dy = y - row
    const top = lerp(
      corner(column, row, dx, dy),
      corner(column + 1, row, dx - 1, dy),
      fade(dx)
    )
    const bottom = lerp(
      corner(column, row + 1, dx, dy - 1),
      corner(column + 1, row + 1, dx - 1, dy - 1),
      fade(dx)
    )
    return lerp(top, bottom, fade(dy))
  }
}

export { hash, seeded, periodicNoise }
