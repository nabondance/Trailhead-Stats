// Colors derived from the Trailhead rank. Rank titles come from the API, so
// they are only ever a key here: a color is always one of these constants, or
// computed from one.
const RANK_COLORS = new Map([
  // Basic ranks, from gold to deep rose.
  ['Scout', '#F7C948'],
  ['Hiker', '#F5A623'],
  ['Explorer', '#F26B50'],
  ['Adventurer', '#E84D30'],
  ['Mountaineer', '#D93B4A'],
  ['Expeditioner', '#C42E5C'],
  // Rangers, from azure to magenta.
  ['Ranger', '#2196E8'],
  ['Double Star Ranger', '#3D6BDB'],
  ['Triple Star Ranger', '#5347C4'],
  ['Four Star Ranger', '#7142B8'],
  ['Five Star Ranger', '#9234A8'],
  ['All Star Ranger', '#B5278F']
])
const FALLBACK_COLOR = '#22C3B5'
const RANKS = [...RANK_COLORS.keys()]

// WCAG AA for normal text, with some margin for the rounding of the colors.
const TEXT_CONTRAST = 4.6

function rankColor(rank) {
  return RANK_COLORS.get(rank) ?? FALLBACK_COLOR
}

function hexToRgb(hex) {
  const value = parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

function hexToHsl(hex) {
  const [r, g, b] = hexToRgb(hex).map(channel => channel / 255)
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const range = max - min
  const l = (max + min) / 2
  if (range === 0) return [0, 0, l * 100]
  const s = range / (1 - Math.abs(2 * l - 1))
  let h
  if (max === r) h = ((g - b) / range + 6) % 6
  else if (max === g) h = (b - r) / range + 2
  else h = (r - g) / range + 4
  return [h * 60, s * 100, l * 100]
}

function hslToHex(h, s, l) {
  const hue = ((h % 360) + 360) % 360
  const light = l / 100
  const spread = (s / 100) * Math.min(light, 1 - light)
  const channel = n => {
    const k = (n + hue / 30) % 12
    const value = light - spread * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(value * 255)
      .toString(16)
      .padStart(2, '0')
  }
  return `#${channel(0)}${channel(8)}${channel(4)}`
}

// WCAG relative luminance, from 0 (black) to 1 (white).
function luminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(value => {
    const channel = value / 255
    return channel <= 0.04045
      ? channel / 12.92
      : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(hexA, hexB) {
  const a = luminance(hexA)
  const b = luminance(hexB)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}

// The same hue and saturation, as light as `target` allows.
function withLuminance(hex, target) {
  const [h, s] = hexToHsl(hex)
  let low = 0
  let high = 100
  for (let step = 0; step < 12; step++) {
    const middle = (low + high) / 2
    if (luminance(hslToHex(h, s, middle)) > target) high = middle
    else low = middle
  }
  return hslToHex(h, s, low)
}

const withWhiteContrast = (hex, ratio) =>
  withLuminance(hex, 1.05 / ratio - 0.05)

// The skill bars carry white text. On the light card they start at the color of
// the rank, darkened only when white is not readable on it. On the dark card
// the darkest bar must still stand out, so the three steps are fixed.
function rankSkillColors(rank, styleTheme) {
  const color = rankColor(rank)
  if (styleTheme === 'dark') {
    return {
      high: withWhiteContrast(color, TEXT_CONTRAST),
      medium: withWhiteContrast(color, 6.8),
      low: withWhiteContrast(color, 9.8)
    }
  }
  const ratio = Math.max(contrast(color, '#FFFFFF'), TEXT_CONTRAST)
  return {
    high: ratio > TEXT_CONTRAST ? color : withWhiteContrast(color, ratio),
    medium: withWhiteContrast(color, ratio * 1.55),
    low: withWhiteContrast(color, ratio * 2.3)
  }
}

// The accent of the modern card, in the color of the rank.
// White text stays readable on the light one, and the dark one stands out.
function accentColor(rank, styleTheme) {
  const color = rankColor(rank)
  return styleTheme === 'dark'
    ? withLuminance(color, Math.max(0.3, luminance(color)))
    : withWhiteContrast(color, 4.6)
}

// One color per skill, from the one of the rank to its neighbors on the color
// wheel. With many skills the steps get smaller, so they never go around it.
const HUE_STEP = 30
const HUE_RANGE = 150

function neighborColors(rank, styleTheme, number) {
  const [hue, saturation] = hexToHsl(rankColor(rank))
  const step = Math.min(HUE_STEP, HUE_RANGE / Math.max(number - 1, 1))
  return Array.from({ length: number }, (_, index) => {
    const color = hslToHex(hue - index * step, Math.min(saturation, 72), 45)
    // The blues are too dark for the dark card, so there every bar is as light
    // as white text allows.
    return styleTheme === 'dark'
      ? withLuminance(color, 1.05 / 4.8 - 0.05)
      : withWhiteContrast(color, 4.8)
  })
}

export {
  accentColor,
  neighborColors,
  RANKS,
  rankColor,
  rankSkillColors,
  hexToRgb,
  hexToHsl,
  hslToHex,
  luminance,
  contrast,
  withLuminance
}
