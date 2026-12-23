import { describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { COUNTERS } from '../src/card/counters.js'
import { contrast } from '../src/card/palette.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  certificationsProfile,
  emptyProfile,
  hostileProfile,
  stampsProfile
} from './fixtures/trailhead.js'

const ALL = [...COUNTERS.keys()]
const LAYOUTS = ['full', 'compact']

const render = (
  overrides = {},
  data = {},
  profile = stampsProfile(),
  theme = 'light'
) =>
  generateHtmlContent(
    { ...prepareData(...profile), ...data },
    { ...fixtureInputs, ...overrides },
    theme
  )

// The text of each pill, in order.
const pills = html =>
  [...html.matchAll(/<span class="counter" [^>]*>(.*?)<\/span>/g)].map(match =>
    match[1].replace(/<\/?b>/g, '').replace(/\s/g, ' ')
  )

describe.each(LAYOUTS)('card-counters, %s layout', cardLayout => {
  const counters = (cardCounters, data, profile, overrides = {}) =>
    render({ cardLayout, cardCounters, ...overrides }, data, profile)

  it.each([undefined, '', []])('keeps the default card with %j', value => {
    const html = counters(value)
    expect(html).toBe(render({ cardLayout }))
    expect(html).not.toContain('counter')
  })

  it('draws every counter in place of the figures line', () => {
    const html = counters(ALL)
    expect(pills(html)).toEqual([
      expect.stringMatching(/^[\d ]+ Badges$/),
      expect.stringMatching(/^\d+ Superbadges?$/),
      '2 Certifications',
      expect.stringMatching(/^\d+ Trails$/),
      expect.stringMatching(/^[\d ]+ Points$/),
      '9 Stamps',
      'FDE Level 2',
      '2 Implementation Ready'
    ])
    expect(html).not.toContain('</b> Points,')
    expect(html).not.toMatch(/<\/b>Points<\/div>/)
    expect(findRenderIssues('card', html)).toEqual([])
  })

  it('takes the raw input, in its order, without duplicates', () => {
    const html = counters(' Stamps,,fde-level , stamps')
    expect(pills(html)).toEqual(['9 Stamps', 'FDE Level 2'])
  })

  // ActionInputs refuses it. The configurator site renders the raw input.
  it('skips an unknown name', () => {
    expect(pills(counters('rank, stamps'))).toEqual(['9 Stamps'])
  })

  it('uses the singular for one, except for points', () => {
    const data = {
      nbBadges: 1,
      nbSuperBadges: 1,
      trails: 1,
      points: 1,
      nbEarnedStamps: 1
    }
    expect(
      pills(counters('badges,superbadges,trails,points,stamps', data))
    ).toEqual(['1 Badge', '1 Superbadge', '1 Trail', '1 Points', '1 Stamp'])
  })

  it.each([0, undefined, null])('leaves out a value of %j', value => {
    const html = counters('badges,points', { nbBadges: value })
    expect(pills(html)).toEqual([expect.stringContaining('Points')])
  })

  it('has no wrapper and no figures without any pill', () => {
    const html = counters(ALL, {}, emptyProfile())
    expect(pills(html)).toEqual([])
    expect(html).not.toContain('class="counters"')
    expect(html).not.toContain('.counter {')
    expect(html).not.toContain('Trail</')
    expect(html).not.toContain('</b> Points')
  })

  it('counts the certifications that the card shows', () => {
    const html = counters('certifications', {}, certificationsProfile(), {
      certificationExpired: 'hidden',
      certificationRetired: 'hidden'
    })
    expect(pills(html)).toEqual(['2 Certifications'])
  })

  it('formats the numbers with the locale', () => {
    const data = { points: 1234567 }
    expect(pills(counters('points', data))).toEqual(['1 234 567 Points'])
    expect(
      pills(counters('points', data, undefined, { locale: 'de' }))
    ).toEqual(['1.234.567 Points'])
  })

  it('escapes hostile values', () => {
    const html = counters(
      ALL,
      { nbBadges: '<script>x</script>' },
      hostileProfile()
    )
    expect(html).not.toContain('<script>')
    expect(pills(html)[0]).toBe('&lt;script&gt;x&lt;/script&gt; Badge')
  })
})

describe('counter colors', () => {
  it.each([...COUNTERS])('%s carries white text', (name, { color }) => {
    expect(contrast(color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })
})
