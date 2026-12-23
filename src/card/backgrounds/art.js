// What a style draws from. Trailhead values only get in as numbers, or as keys
// to the constants below: no text of the API can reach the SVG.
import {
  RANKS,
  rankColor,
  hexToRgb,
  hexToHsl,
  hslToHex,
  withLuminance
} from '../palette.js'
import { hash, seeded } from './random.js'

// The backgrounds of generateCss: the art is drawn over them.
const BASE_COLORS = {
  light: '#FFFFFF',
  dimmed: '#202830',
  dark: '#0E1117',
  'high-contrast': '#02040A'
}

// The strongest tone of the art. Text at 4.5:1 allows down to 0.25 behind the
// dark text of the light card, and up to 0.18 behind white text.
const TONE_LUMINANCE = { light: 0.3, dark: 0.165 }

// Visible on every card. Only used for thin lines and dots, which the halo of the
// text covers.
const FAMILY_LUMINANCE = 0.28

const PRODUCT_COLORS = new Map([
  ['Platform', '#1B96FF'],
  ['Agentforce', '#3EE0C0'],
  ['Data 360', '#FFC20E'],
  ['Sales', '#45C65A'],
  ['Service', '#7F6BFF'],
  ['Marketing', '#FF6A3D'],
  ['Commerce', '#9CEB5A'],
  ['Experience', '#FF5D8F'],
  ['Industries', '#8C9EFF'],
  ['CRM Analytics', '#00D2FF'],
  ['MuleSoft', '#F25C54'],
  ['Slack', '#E36BFF'],
  ['Tableau', '#F2A93B']
])
const OTHER_COLORS = [
  '#FF5D2D',
  '#45C65A',
  '#B07CFF',
  '#F38303',
  '#FF538A',
  '#0D9DDA',
  '#E8E36B',
  '#7AE582'
]

const clamp = (value, low, high) => Math.max(low, Math.min(high, value))
const count = value => (value > 0 && Number.isFinite(value) ? value : 0)

function familyColor(product) {
  return (
    PRODUCT_COLORS.get(product) ??
    OTHER_COLORS[hash(String(product))[0] % OTHER_COLORS.length]
  )
}

// One entry per product, the most held first, without the expired and retired
// certifications.
function certificationFamilies(certifications) {
  const families = new Map()
  for (const { product, status, expired } of certifications ?? []) {
    if (expired || status === 'Expired' || status === 'Retired') continue
    const name = product || 'Other'
    families.set(name, (families.get(name) ?? 0) + 1)
  }
  return [...families]
    .map(([name, held]) => ({ color: familyColor(name), count: held }))
    .sort((a, b) => b.count - a.count)
}

function mix(from, to, share) {
  const target = hexToRgb(to)
  return `#${hexToRgb(from)
    .map((value, index) =>
      Math.round(value + (target[index] - value) * share)
        .toString(16)
        .padStart(2, '0')
    )
    .join('')}`
}

// The families down the card, one every `minGap` to `maxGap` pixels: each has
// its part of the height, `step` pixels from `y`. Their colors come back on a long
// card, so that no part of it is left without any.
function alongCard({ families, height }, minGap, maxGap) {
  if (families.length === 0) return []
  const most = Math.max(1, Math.floor(height / minGap))
  const count = clamp(families.length, Math.ceil(height / maxGap), most)
  const step = height / count
  return Array.from({ length: count }, (_, index) => ({
    ...families[index % families.length],
    y: index * step,
    step
  }))
}

// `height` is the one of the card, in pixels.
function backgroundArt(data, inputs, styleTheme, height) {
  const isDark = styleTheme === 'dark'
  const base = isDark ? BASE_COLORS[inputs.darkStyle] : BASE_COLORS.light
  const target = TONE_LUMINANCE[isDark ? 'dark' : 'light']
  const color = rankColor(data.rank)
  const [hue, saturation] = hexToHsl(color)
  // Yellow turns olive when it gets darker, so those ranks lean to orange.
  const isYellow = hue > 30 && hue < 70
  const shifted = shift => hue + (isYellow ? shift * 0.6 - 14 : shift)
  const rankIndex = RANKS.indexOf(data.rank)
  return {
    isDark,
    base,
    height,
    // 0 for a Scout to 1 for an All Star Ranger.
    tier: rankIndex === -1 ? 0.5 : rankIndex / (RANKS.length - 1),
    badges: count(data.nbBadges),
    superbadges: count(data.nbSuperBadges),
    trails: count(data.trails),
    families: certificationFamilies(data.certificationsDetails).map(family => ({
      ...family,
      color: withLuminance(family.color, FAMILY_LUMINANCE)
    })),
    // The rank color, `shift` degrees away, blended into the card.
    // `luminance` replaces the readable one, for small details that the halo of
    // the text covers.
    tone: (strength, shift = 0, luminance = target) =>
      mix(
        base,
        withLuminance(hslToHex(shifted(shift), saturation, 50), luminance),
        strength
      ),
    // One stream per feature, so a new badge does not move the mountains.
    random: feature =>
      seeded(
        `${String(inputs.trailheadUsername).toLowerCase()}|${inputs.cardBackground}|${feature}`
      )
  }
}

export { BASE_COLORS, alongCard, backgroundArt, clamp }
