import { createHash } from 'crypto'
import { describe, expect, it, vi } from 'vitest'
import {
  ART_STYLE_ID,
  GENERATIVE_BACKGROUNDS,
  artDrawer,
  backgroundStyles
} from '../src/card/backgrounds/index.js'
import { BASE_COLORS, backgroundArt } from '../src/card/backgrounds/art.js'
import { periodicNoise, seeded } from '../src/card/backgrounds/random.js'
import { smoothPath } from '../src/card/backgrounds/svg.js'
import {
  contourLines,
  heightGrid,
  thinned
} from '../src/card/backgrounds/contours.js'
import { generateHtmlContent } from '../src/card/html.js'
import { generateCss } from '../src/cardCss.js'
import { contrast, luminance, RANKS } from '../src/card/palette.js'
import { prepareData } from '../src/displayStats.js'
import { isAllowedImageUrl } from '../src/cardGenerator.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  generativeProfile,
  hostileProfile
} from './fixtures/trailhead.js'

const THEMES = ['light', 'dark']
const CASES = GENERATIVE_BACKGROUNDS.flatMap(style =>
  THEMES.map(theme => [style, theme])
)
const inputsFor = (cardBackground, overrides) => ({
  ...fixtureInputs,
  cardBackground,
  ...overrides
})
const data = profile => prepareData(...profile())
const HEIGHT = 2000
const render = (
  style,
  theme,
  profile = data(generativeProfile),
  overrides,
  height = HEIGHT
) => artDrawer(profile, inputsFor(style, overrides), theme)(height)

// The SVG images of the CSS, decoded.
const images = css =>
  [...css.matchAll(/url\("(data:[^"]*)"\)/g)].map(match => match[1])
const svg = css =>
  images(css)
    .map(url => decodeURIComponent(url.slice(url.indexOf(',') + 1)))
    .join('')

describe('card without a generative background', () => {
  it.each(['theme', 'transparent', undefined, 'constructor'])(
    'has no extra CSS for %s',
    style => {
      const inputs = inputsFor(style)
      expect(backgroundStyles(inputs)).toBe('')
      expect(
        artDrawer(data(generativeProfile), inputs, 'light')
      ).toBeUndefined()
    }
  )
})

describe.each(CASES)('%s background, %s', (style, theme) => {
  it('only adds its styles to the card HTML', () => {
    const profile = data(generativeProfile)
    const styles = backgroundStyles(inputsFor(style))
    const html = generateHtmlContent(profile, inputsFor(style), theme)
    expect(styles).toContain(`<style id="${ART_STYLE_ID}"></style>`)
    expect(html.replace(styles, '')).toBe(
      generateHtmlContent(profile, inputsFor('theme'), theme)
    )
  })

  it.each([333, 1338.4, 6000])('is drawn once, %s pixels high', height => {
    const css = render(style, theme, undefined, undefined, height)
    expect(css).toContain('background-repeat: no-repeat')
    expect(svg(css)).toContain(
      `width='840' height='${Math.ceil(height)}' viewBox='0 0 840 ${Math.ceil(height)}'`
    )
    expect(findRenderIssues(style, svg(css) + css)).toEqual([])
  })

  it('stops where the browser stops capturing', () => {
    const at = height => render(style, theme, undefined, undefined, height)
    expect(at(60000)).toBe(at(16384))
  })

  it('draws the whole height of an SVG card', () => {
    const svgCard = { cardFormat: 'svg' }
    const css = render(style, theme, undefined, svgCard, 60000)
    expect(svg(css)).toContain("height='60000'")
  })

  it('is always the same for the same username and stats', () => {
    const random = vi.spyOn(Math, 'random')
    const now = vi.spyOn(Date, 'now')
    const css = render(style, theme)
    expect(render(style, theme)).toBe(css)
    expect(
      render(style, theme, undefined, { trailheadUsername: 'Fixture-User' })
    ).toBe(css)
    expect(random).not.toHaveBeenCalled()
    expect(now).not.toHaveBeenCalled()
    vi.restoreAllMocks()
  })

  it('changes with the username', () => {
    expect(
      render(style, theme, undefined, { trailheadUsername: 'someone-else' })
    ).not.toBe(render(style, theme))
  })

  // Superbadges are not drawn on the mountains.
  const fields = ['rank', 'nbBadges', 'trails']
  if (style !== 'mountains') fields.push('nbSuperBadges')

  it.each(fields)('changes with %s', field => {
    const profile = data(generativeProfile)
    const less = { ...profile, [field]: field === 'rank' ? 'Scout' : 1 }
    expect(render(style, theme, less)).not.toBe(render(style, theme))
  })

  it('changes with the active certifications only', () => {
    const profile = data(generativeProfile)
    const keep = test => ({
      ...profile,
      certificationsDetails: profile.certificationsDetails.filter(test)
    })
    const css = render(style, theme)
    expect(
      render(
        style,
        theme,
        keep(cert => !cert.expired)
      )
    ).toBe(css)
    expect(
      render(
        style,
        theme,
        keep(cert => cert.product !== 'Data 360')
      )
    ).not.toBe(css)
  })

  it('loads as an allowed image, with nothing to load inside', () => {
    const css = render(style, theme)
    expect(images(css).length).toBeGreaterThan(0)
    for (const url of images(css)) expect(isAllowedImageUrl(url)).toBe(true)
    expect(css.toLowerCase()).not.toContain('</style><')
    const content = svg(css)
    for (const unexpected of ['<script', '<image', '<text', '"', 'undefined']) {
      expect(content).not.toContain(unexpected)
    }
    expect(content.match(/href='[^#]/g)).toBeNull()
    expect(content.match(/https?:/g)).toHaveLength(images(css).length)
  })

  it('stays small', () => {
    const veryTall = { ...data(generativeProfile), nbBadges: 5000, trails: 999 }
    expect(render(style, theme, veryTall).length).toBeLessThan(80 * 1024)
  })

  it.each([
    ['empty', data(emptyProfile)],
    ['full', data(fullProfile)],
    [
      'incomplete',
      {
        rank: undefined,
        nbBadges: null,
        nbSuperBadges: undefined,
        trails: 'many',
        certificationsDetails: undefined
      }
    ],
    [
      'out of range',
      {
        ...data(generativeProfile),
        nbBadges: Infinity,
        nbSuperBadges: -4,
        trails: NaN
      }
    ]
  ])('renders an %s profile', (_name, profile) => {
    const css = render(style, theme, profile)
    expect(findRenderIssues(style, svg(css) + css)).toEqual([])
    // "NaN" inside a path is not a separate word.
    expect(svg(css) + css).not.toMatch(/NaN|Infinity|undefined|null/)
  })

  it('never contains a value of the API', () => {
    const profile = data(hostileProfile)
    const evil = `');}</style><img src=x>`
    profile.rank = evil
    profile.nbBadges = evil
    profile.nbSuperBadges = evil
    profile.trails = evil
    for (const cert of profile.certificationsDetails) {
      cert.product = evil
      cert.title = evil
    }
    const css = render(style, theme, profile, { trailheadUsername: evil })
    expect(svg(css) + css).not.toContain('src=x')
    expect(css).not.toContain('</style')
  })
})

// The exact output, so a refactoring cannot change a card. Update these hashes
// only for an intended change of a background.
it.each(CASES)('draws the same %s background as before, %s', (style, theme) => {
  const profiles = {
    empty: emptyProfile,
    full: fullProfile,
    generative: generativeProfile
  }
  const hashes = {}
  for (const [name, profile] of Object.entries(profiles)) {
    for (const height of [280, 2609, 16000]) {
      const css = render(style, theme, data(profile), undefined, height)
      hashes[`${name}, ${height} px`] = createHash('sha256')
        .update(css)
        .digest('hex')
        .slice(0, 16)
    }
  }
  expect(hashes).toMatchSnapshot()
})

describe('art of a profile', () => {
  const art = (overrides, theme = 'light', inputs) =>
    backgroundArt(
      { ...data(generativeProfile), ...overrides },
      inputsFor('topographic', inputs),
      theme,
      HEIGHT
    )

  it('uses the same backgrounds as the card', () => {
    const background = (theme, darkStyle) =>
      generateCss(theme, darkStyle).match(/--color-background: ([^;]+);/)[1]
    expect(background('light')).toBe('white')
    expect(BASE_COLORS.light).toBe('#FFFFFF')
    for (const style of ['dimmed', 'dark', 'high-contrast']) {
      expect(BASE_COLORS[style]).toBe(background('dark', style))
    }
  })

  it('groups the certifications by product, the most held first', () => {
    expect(art().families.map(family => family.count)).toEqual([2, 1, 1])
    const cert = { status: 'Active' }
    const unknown = art({
      certificationsDetails: [cert, cert, { ...cert, product: 'New Cloud' }]
    })
    expect(unknown.families.map(family => family.count)).toEqual([2, 1])
    for (const { color } of unknown.families) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it.each(RANKS)('keeps text readable on every tone for %s', rank => {
    for (const shift of [-25, 0, 25]) {
      const light = art({ rank }).tone(1, shift)
      expect(contrast(light, '#1F2328')).toBeGreaterThan(4.5)
      for (const darkStyle of ['dimmed', 'dark', 'high-contrast']) {
        const dark = art({ rank }, 'dark', { darkStyle }).tone(1, shift)
        expect(contrast(dark, '#FFFFFF')).toBeGreaterThan(4.5)
      }
    }
    expect(luminance(art({ rank }).tone(0))).toBe(1)
  })
})

describe('on a long card', () => {
  const heights = (css, pattern) =>
    [...svg(css).matchAll(pattern)].map(match => Number(match[1]))
  const long = style => render(style, 'light', undefined, undefined, 8000)
  // From the top to the bottom, without a gap larger than `gap`.
  const expectSpread = (values, gap) => {
    const sorted = [0, ...values.sort((a, b) => a - b), 8000]
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i] - sorted[i - 1]).toBeLessThan(gap)
    }
  }

  it('has different ridges down to the bottom', () => {
    const css = long('mountains')
    expectSpread(heights(css, /translate\(0 (\d+)\)/g), 500)
    const ridges = [...svg(css).matchAll(/id='r\d+'[^>]* d='([^']+)'/g)]
    expect(new Set(ridges.map(match => match[1])).size).toBe(ridges.length)
  })

  it('has family lights down to the bottom of topographic', () => {
    const centers = heights(long('topographic'), / cy='(\d+)'/g)
    expectSpread(
      centers.map(y => y / 2),
      1200
    )
  })

  it('has the milky way down to the bottom of night-sky', () => {
    expectSpread(heights(long('night-sky'), / cy='(\d+)'/g), 200)
  })
})

describe('drawing helpers', () => {
  it('gives numbers from 0 to 1, and the same ones for the same seed', () => {
    const [a, b] = [seeded('one'), seeded('one')]
    for (let i = 0; i < 100; i++) {
      const value = a()
      expect(value).toBeGreaterThanOrEqual(0)
      expect(value).toBeLessThan(1)
      expect(b()).toBe(value)
    }
    expect(seeded('two')()).not.toBe(seeded('one')())
  })

  it('repeats the noise without a seam', () => {
    const noise = periodicNoise(seeded('noise'), 4, 8)
    for (const [x, y] of [
      [0.3, 0.7],
      [3.9, 7.9],
      [2.5, 0]
    ]) {
      expect(noise(x + 4, y)).toBeCloseTo(noise(x, y), 10)
      expect(noise(x, y + 8)).toBeCloseTo(noise(x, y), 10)
    }
  })

  it('joins a contour into one closed line', () => {
    const hill = (x, y) => -Math.hypot(x - 50, y - 50)
    const grid = heightGrid(hill, 10, { width: 100, height: 100 })
    const lines = contourLines(grid, -30)
    expect(lines).toHaveLength(1)
    expect(lines[0].closed).toBe(true)
    for (const [x, y] of lines[0].points) {
      expect(Math.hypot(x - 50, y - 50)).toBeCloseTo(30, 0)
    }
    expect(contourLines(grid, 5)).toEqual([])
  })

  it('leaves a contour that crosses the grid open', () => {
    const grid = heightGrid(x => x, 10, { width: 100, height: 100 })
    const lines = contourLines(grid, 42)
    expect(lines).toHaveLength(1)
    expect(lines[0].closed).toBe(false)
    expect(lines[0].points).toHaveLength(13)
  })

  it('draws smooth paths that end where the line ends', () => {
    const points = [
      [0, 0],
      [10.4, 9.7],
      [21.2, -3.3],
      [30, 4]
    ]
    // Relative numbers: every end point is a pair after the control point.
    const [x, y, , , ...ends] = smoothPath(points, false)
      .match(/-?\d+/g)
      .map(Number)
    const total = axis =>
      ends.filter((_, index) => index % 2 === axis).reduce((a, b) => a + b, 0)
    expect([x + total(0), y + total(1)]).toEqual([30, 4])
    expect(smoothPath(points, true)).toMatch(/^M[\d -]+q[\d t-]+z$/)
    expect(smoothPath(points.slice(0, 2), false)).toBe('M0 0l10 10')
  })

  it('thins a line but keeps its ends', () => {
    const line = Array.from({ length: 11 }, (_, x) => [x, 0])
    expect(thinned(line, 4)).toEqual([
      [0, 0],
      [4, 0],
      [8, 0],
      [10, 0]
    ])
  })
})
