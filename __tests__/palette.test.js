import { describe, expect, it } from 'vitest'
import {
  RANKS,
  rankColor,
  rankSkillColors,
  hexToHsl,
  hslToHex,
  luminance,
  contrast,
  withLuminance
} from '../src/card/palette.js'
import { getSkillColorMap } from '../src/cardCss.js'
import { generateHtmlContent } from '../src/card/html.js'
import { prepareData } from '../src/displayStats.js'
import {
  fixtureInputs,
  fullProfile,
  hostileProfile
} from './fixtures/trailhead.js'

const FALLBACK = '#22C3B5'
const THEMES = ['light', 'dark']
const UNKNOWN = [undefined, null, '', 'Galactic Ranger', 'constructor', 7]

describe('rank color', () => {
  it('has one color for each of the 12 ranks', () => {
    expect(RANKS).toHaveLength(12)
    expect(new Set(RANKS.map(rankColor)).size).toBe(12)
    expect(rankColor('All Star Ranger')).toBe('#B5278F')
  })

  it.each(UNKNOWN)('uses the fallback for %j', rank => {
    expect(rankColor(rank)).toBe(FALLBACK)
  })
})

describe('rank skill colors', () => {
  const cases = [...RANKS, 'Unknown'].flatMap(rank =>
    THEMES.map(theme => [rank, theme])
  )

  it.each(cases)('%s, %s: white text reads on three steps', (rank, theme) => {
    const { high, medium, low } = rankSkillColors(rank, theme)
    for (const color of [high, medium, low]) {
      expect(color).toMatch(/^#[0-9a-f]{6}$/i)
      expect(contrast(color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
    }
    expect(contrast(high, medium)).toBeGreaterThan(1.3)
    expect(contrast(medium, low)).toBeGreaterThan(1.3)
  })

  it.each(RANKS)('%s: bars stand out from every dark card', rank => {
    const { low } = rankSkillColors(rank, 'dark')
    for (const background of ['#202830', '#0E1117', '#02040A']) {
      expect(contrast(low, background)).toBeGreaterThan(1.4)
    }
  })

  it('keeps a color that is already dark enough', () => {
    expect(rankSkillColors('All Star Ranger', 'light').high).toBe('#B5278F')
  })
})

describe('rank skill theme', () => {
  const rankInputs = { ...fixtureInputs, showSkillTheme: 'rank' }

  it('follows the rank', () => {
    const colors = rank => [
      ...getSkillColorMap('light', rankInputs, rank).entries()
    ]
    expect(colors('Scout')).not.toEqual(colors('Ranger'))
    expect(colors('Ranger')).toEqual(
      Object.entries(rankSkillColors('Ranger', 'light'))
    )
  })

  it('lets the custom colors win', () => {
    const inputs = {
      ...rankInputs,
      showSkillCustomColorHigh: '#111111',
      showSkillCustomColorMedium: '#222222',
      showSkillCustomColorLow: '#333333'
    }
    expect([...getSkillColorMap('light', inputs, 'Ranger').values()]).toEqual([
      '#111111',
      '#222222',
      '#333333'
    ])
  })

  it.each(
    THEMES.flatMap(theme => [
      [theme, 'full'],
      [theme, 'compact']
    ])
  )('colors the bars of the %s %s card', (theme, cardLayout) => {
    const data = prepareData(...fullProfile())
    const html = generateHtmlContent(data, { ...rankInputs, cardLayout }, theme)
    const { high, low } = rankSkillColors('Ranger', theme)
    expect(html).toContain(`background-color: ${high};`)
    expect(html).toContain(`background-color: ${low};`)
  })

  it('uses the fallback for a hostile rank', () => {
    const data = prepareData(...hostileProfile())
    const html = generateHtmlContent(data, rankInputs, 'light')
    const { high } = rankSkillColors(undefined, 'light')
    expect(html).toContain(`background-color: ${high};`)
  })
})

describe('color helpers', () => {
  it.each(['#000000', '#ffffff', '#808080', '#f7c948', '#2196e8', '#b5278f'])(
    'converts %s to HSL and back',
    hex => {
      expect(hslToHex(...hexToHsl(hex))).toBe(hex)
    }
  )

  it('never goes over the target luminance', () => {
    for (const rank of RANKS) {
      const value = luminance(withLuminance(rankColor(rank), 0.18))
      expect(value).toBeLessThanOrEqual(0.18)
      expect(value).toBeGreaterThan(0.17)
    }
  })
})
