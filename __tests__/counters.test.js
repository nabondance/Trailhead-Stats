import { describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

import fs from 'fs'
import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { COUNTERS, STYLES, parseCounters } from '../src/card/counters.js'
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

describe.each(LAYOUTS)('show-counter, %s layout', cardLayout => {
  const counters = (showCounterList, data, profile, overrides = {}) =>
    render(
      { cardLayout, showCounter: 'pill', showCounterList, ...overrides },
      data,
      profile
    )

  it.each([undefined, '', 'hidden'])('keeps the card with %j', showCounter => {
    const html = counters(ALL, {}, undefined, { showCounter })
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

  it.each([undefined, '', []])('draws the default ones for %j', value => {
    expect(pills(counters(value))).toEqual([
      expect.stringContaining('Badges'),
      expect.stringContaining('Superbadge'),
      '2 Certifications'
    ])
  })

  it.each([
    [
      'stat',
      '<b>9</b><small>Stamps</small>',
      '<b>2</b><small>FDE Level</small>'
    ],
    [
      'label',
      '<small>Stamps</small><b style="background-color: #0B7A70">9</b>',
      '<small>FDE Level</small><b style="background-color: #0B5CAB">2</b>'
    ]
  ])('draws the %s style', (showCounter, ...items) => {
    const html = counters('stamps,fde-level', {}, undefined, { showCounter })
    const drawn = items.map(item => `<span class="counter">${item}</span>`)
    expect(html).toContain(
      `<div class="counters counters-${showCounter}">${drawn.join('')}</div>`
    )
    expect(html).not.toContain('border-radius: 999px')
    expect(findRenderIssues('card', html)).toEqual([])
  })

  it.each(Object.keys(STYLES))('escapes hostile values in %s', showCounter => {
    const data = { nbBadges: '<script>x</script>' }
    const html = counters(ALL, data, hostileProfile(), { showCounter })
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;script&gt;x')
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
})

describe('counter colors', () => {
  it.each([...COUNTERS])('%s carries white text', (name, { color }) => {
    expect(contrast(color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
  })
})

it('has the same default list as action.yml', () => {
  const [, list] = /show-counter-list:[^]*?default: '(.*)'/.exec(
    fs.readFileSync(new URL('../action.yml', import.meta.url), 'utf8')
  )
  expect(parseCounters('')).toEqual(list.split(','))
})
