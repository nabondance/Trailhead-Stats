import { describe, expect, it, vi } from 'vitest'
vi.mock('puppeteer-core', () => ({ default: {} }))

import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
import { formatDay, formatNumber } from '../src/format.js'
import { loadInputs } from '../scripts/agent/lib/inputs.js'
import {
  fixtureInputs,
  busyProfile,
  certificationsProfile,
  climbingProfile
} from './fixtures/trailhead.js'

const card = (profile, overrides = {}) =>
  generateHtmlContent(
    prepareData(...profile()),
    { ...fixtureInputs, ...overrides },
    'light'
  )
const text = (profile, overrides = {}) =>
  displayStats(
    { ...fixtureInputs, displayType: 'text', ...overrides },
    prepareData(...profile())
  )
// Intl uses several kinds of spaces.
const plain = html => html.replace(/\s/g, ' ')

describe('format', () => {
  it('keeps the default formats without a locale', () => {
    expect(plain(formatNumber(1234567))).toBe('1 234 567')
    expect(plain(formatNumber(1234567, ''))).toBe('1 234 567')
    expect(formatDay(Date.UTC(2027, 2, 3))).toBe('March 3, 2027')
    expect(formatNumber(undefined, 'de')).toBeUndefined()
    expect(formatNumber(null, 'de')).toBeUndefined()
  })
})

describe('locale on the card', () => {
  it.each(['full', 'compact'])('is unchanged when empty, %s', cardLayout => {
    expect(card(busyProfile, { cardLayout, locale: '' })).toBe(
      card(busyProfile, { cardLayout })
    )
  })

  it.each([
    ['en-US', '1,234', '1,234,567'],
    ['de', '1.234', '1.234.567']
  ])('formats the numbers in %s', (locale, badges, points) => {
    const full = card(busyProfile, { locale })
    expect(full).toContain(`<b>${badges}</b> Badges`)
    expect(full).toContain(`<b>${points}</b> Points`)
    const compact = card(busyProfile, { locale, cardLayout: 'compact' })
    expect(compact).toContain(`<b>${badges}</b>Badges`)
    expect(compact).toContain(`<b>${points}</b>Points`)
  })

  it.each(['icon', 'table', 'detail', 'number'])(
    'formats the counts of the %s display',
    showBadge => {
      const profile = () => busyProfile(1)
      const data = prepareData(...profile())
      data.badgeDetails = Array(2500).fill(data.badgeDetails[0])
      const html = generateHtmlContent(
        data,
        { ...fixtureInputs, showBadge, showBadgeLimit: 1, locale: 'de' },
        'light'
      )
      expect(html).toContain('<h2>2.500 Badges')
      if (showBadge !== 'number') expect(html).toContain('+2.499')
    }
  )

  it.each([
    [undefined, 'March 3, 2027'],
    ['en-US', 'March 3, 2027'],
    ['de', '3. März 2027'],
    ['pt-BR', '3 de março de 2027']
  ])('writes the maintenance date for %s', (locale, date) => {
    const html = card(certificationsProfile, {
      locale,
      showCertificationMaintenance: 'visible'
    })
    expect(html).toContain(
      `Maintenance due by ${date.replaceAll(' ', '\u00a0')}`
    )
  })

  it('formats the next rank and the skill points', () => {
    const html = card(climbingProfile, {
      locale: 'de',
      showNextRank: 'visible'
    })
    const usual = card(climbingProfile, { showNextRank: 'visible' })
    const grouped = [...plain(usual).matchAll(/\b\d{1,3}(?: \d{3})+\b/g)]
    expect(grouped.length).toBeGreaterThan(0)
    for (const [number] of grouped) {
      expect(html).toContain(number.replaceAll(' ', '.'))
    }
  })
})

describe('locale in the text display', () => {
  it.each([
    ['md', ' Points: 1234567  \n'],
    ['html', '<li>Points: 1234567</li>']
  ])('keeps raw numbers without a locale, %s', async (fileFormat, line) => {
    expect(await text(busyProfile, { fileFormat, locale: '' })).toContain(line)
  })

  it.each([
    ['md', 'en-US', ' Points: 1,234,567  \n'],
    ['md', 'de', ' Points: 1.234.567  \n'],
    ['html', 'en-US', '<li>Points: 1,234,567</li>'],
    ['html', 'de', '<li>Badges: 1.234</li>']
  ])('formats %s numbers in %s', async (fileFormat, locale, line) => {
    expect(await text(busyProfile, { fileFormat, locale })).toContain(line)
  })

  it('formats the next rank line', async () => {
    const out = await text(climbingProfile, {
      locale: 'en-US',
      showNextRank: 'visible'
    })
    expect(out).toMatch(/Next rank: .*\d,\d{3} points/)
  })
})

describe('locale input', () => {
  it('is read from the action input', () => {
    const user = { 'trailhead-username': 'fixture-user' }
    expect(loadInputs(user).locale).toBe('')
    expect(loadInputs({ ...user, locale: 'pt-br' }).locale).toBe('pt-BR')
  })

  it('does not change the stats output', () => {
    const data = prepareData(...busyProfile())
    const before = JSON.stringify(toStatsOutput('fixture-user', data))
    generateHtmlContent(data, { ...fixtureInputs, locale: 'de' }, 'light')
    displayStats({ ...fixtureInputs, displayType: 'text', locale: 'de' }, data)
    expect(JSON.stringify(toStatsOutput('fixture-user', data))).toBe(before)
  })
})
