import { describe, expect, it } from 'vitest'
import { glowStyles } from '../src/card/glow.js'
import { generateHtmlContent } from '../src/card/html.js'
import { luminance, RANKS, rankColor } from '../src/card/palette.js'
import { prepareData } from '../src/displayStats.js'
import {
  certificationsProfile,
  climbingProfile,
  fixtureInputs,
  hostileProfile
} from './fixtures/trailhead.js'

const THEMES = ['light', 'dark']
const data = profile => prepareData(...profile())
const on = overrides => ({
  ...fixtureInputs,
  cardGlow: 'visible',
  ...overrides
})
const colors = css =>
  [...css.matchAll(/drop-shadow\(0 0 \d+px (#[0-9a-fA-F]{8})\)/g)].map(
    match => match[1]
  )
const colorOf = (rank, theme) => colors(glowStyles({ rank }, on(), theme))[0]

describe('card without a glow', () => {
  it.each(['hidden', undefined])('adds nothing for %s', cardGlow => {
    const profile = data(climbingProfile)
    const inputs = { ...fixtureInputs, cardGlow }
    expect(glowStyles(profile, inputs, 'light')).toBe('')
    for (const theme of THEMES) {
      const html = generateHtmlContent(profile, inputs, theme)
      expect(html).not.toContain('drop-shadow')
      expect(html).toBe(generateHtmlContent(profile, fixtureInputs, theme))
    }
  })
})

describe.each(['full', 'compact'])('glow on the %s layout', cardLayout => {
  it.each(THEMES)('only adds its style to the %s card', theme => {
    const profile = data(climbingProfile)
    const inputs = on({ cardLayout, showAgentblazer: 'visible' })
    const styles = glowStyles(profile, inputs, theme)
    const html = generateHtmlContent(profile, inputs, theme)
    expect(colors(styles)).toHaveLength(2)
    expect(html.replace(styles, '')).toBe(
      generateHtmlContent(profile, { ...inputs, cardGlow: 'hidden' }, theme)
    )
  })

  it('targets classes that the card has', () => {
    const profile = data(climbingProfile)
    const inputs = on({ cardLayout, showAgentblazer: 'visible' })
    const styles = glowStyles(profile, inputs, 'light')
    const html = generateHtmlContent(profile, inputs, 'light')
    const classes =
      cardLayout === 'compact'
        ? ['compact-rank', 'compact-icons']
        : [
            'rank-logo',
            'agentblazer-medal',
            'detail-logo',
            'icon-container',
            'table-container'
          ]
    for (const name of classes) {
      expect(styles).toContain(`.${name}`)
      expect(html).toContain(`class="${name}"`)
    }
  })
})

describe('glow color', () => {
  it.each(RANKS)('is the %s color on the light card', rank => {
    expect(colorOf(rank, 'light').slice(0, 7)).toBe(rankColor(rank))
  })

  it.each(RANKS)('is light enough for %s on the dark card', rank => {
    const color = colorOf(rank, 'dark').slice(0, 7)
    // Rounding to 8-bit channels can end just under the target.
    expect(luminance(color)).toBeGreaterThan(0.29)
    if (luminance(rankColor(rank)) >= 0.3) expect(color).toBe(rankColor(rank))
    else expect(luminance(color)).toBeLessThan(0.31)
  })

  it('lightens a dark rank color only on the dark card', () => {
    expect(colorOf('Five Star Ranger', 'dark').slice(0, 7)).not.toBe(
      rankColor('Five Star Ranger')
    )
  })

  it.each([
    'Grand Master',
    'constructor',
    'red); } body { display: none',
    undefined
  ])('is a palette color for the rank %s', rank => {
    for (const theme of THEMES) {
      expect(glowStyles({ rank }, on(), theme)).toBe(
        glowStyles({ rank: 'Unknown' }, on(), theme)
      )
    }
  })

  it('keeps a hostile rank title out of the CSS', () => {
    const profile = data(hostileProfile)
    const styles = glowStyles(profile, on(), 'light')
    expect(styles).not.toContain('onerror')
    expect(colors(styles)[0].slice(0, 7)).toBe(rankColor('Unknown'))
  })
})

describe('glow with dimmed certifications', () => {
  const dimmed = {
    certificationExpired: 'dimmed',
    certificationRetired: 'dimmed'
  }
  const inlineStyles = html => html.match(/(filter|opacity): [^"]*(?=" ?>)/g)

  it.each(['icon', 'table', 'detail'])(
    'keeps the logo styles of the %s display',
    showCertification => {
      const profile = data(certificationsProfile)
      const inputs = on({ ...dimmed, showCertification })
      const html = generateHtmlContent(profile, inputs, 'dark')
      expect(inlineStyles(html)).toHaveLength(2)
      expect(inlineStyles(html)).toEqual(
        inlineStyles(
          generateHtmlContent(
            profile,
            { ...inputs, cardGlow: 'hidden' },
            'dark'
          )
        )
      )
      expect(glowStyles(profile, inputs, 'dark')).not.toContain('!important')
    }
  )
})
