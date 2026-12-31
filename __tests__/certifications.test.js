import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

import { displayStats, prepareData } from '../src/displayStats.js'
import { certificationsSection } from '../src/card/certifications.js'
import { generateHtmlContent } from '../src/card/html.js'
import {
  fixtureInputs,
  certificationsProfile,
  fullProfile
} from './fixtures/trailhead.js'

const LOGO_MODES = ['icon', 'table', 'detail']
const APP_BUILDER = 'Platform App Builder'
const FOUNDATIONS = 'Platform Foundations'
const MARKETING = 'Marketing Cloud Administrator'
const AI = 'AI Associate'

function profileWith(certifications) {
  const profile = fullProfile()
  profile[4].data.profile.credential.certifications = certifications
  return profile
}

const cert = overrides => ({
  title: 'Cert',
  dateCompleted: '2024-1-1',
  status: { title: 'Active', expired: false },
  logoUrl: 'data:image/png,x',
  ...overrides
})

const section = (overrides, profile = certificationsProfile()) =>
  certificationsSection(prepareData(...profile), {
    ...fixtureInputs,
    ...overrides
  })

const DUE = 'Maintenance due by March\u00a03,\u00a02027'

const heading = html => html.match(/<h2>(.*?)<\/h2>/)?.[1]
const titles = html => [...html.matchAll(/ alt="([^"]*)"/g)].map(m => m[1])
const allStyles = html =>
  [...html.matchAll(/<img [^>]*alt="([^"]*)"[^>]*? style="([^"]*)"/g)].map(
    m => [m[1], m[2]]
  )
// Without the crop, which every logo has.
const styles = html =>
  Object.fromEntries(
    allStyles(html)
      .map(([title, style]) => [
        title,
        style.replace(/^object-fit: cover(; [a-z-]*(height|block): [^;]*)+/, '')
      ])
      .filter(([, style]) => style)
      .map(([title, style]) => [title, style.replace(/^; /, '')])
  )

describe('show-certification-maintenance', () => {
  const savedTz = process.env.TZ
  afterEach(() => {
    if (savedTz === undefined) delete process.env.TZ
    else process.env.TZ = savedTz
  })

  const maintenance = (maintenanceDueDate, title = 'Maintenance Due') =>
    section(
      { showCertificationMaintenance: 'visible' },
      profileWith([cert({ maintenanceDueDate, status: { title } })])
    )

  it('replaces the status of the certifications concerned only', () => {
    const html = section({ showCertificationMaintenance: 'visible' })

    expect(html).toContain(
      `<span><b>${APP_BUILDER}</b>&nbsp;-&nbsp;${DUE}</span>`
    )
    expect(html).not.toContain('Maintenance Due')
    expect(html.match(/due by|<span>/g)).toHaveLength(2)
    for (const status of ['Active', 'Expired', 'Retired']) {
      expect(html).toContain(`&nbsp;-&nbsp;${status}`)
    }
  })

  it.each(['Pacific/Kiritimati', 'UTC', 'Pacific/Pago_Pago'])(
    'shows the same day in %s',
    zone => {
      process.env.TZ = zone
      for (const date of ['2027-3-3', '2027-03-03', '2027-03-03T23:30:00Z']) {
        expect(maintenance(date)).toContain(DUE)
      }
    }
  )

  it.each([
    undefined,
    null,
    '',
    'soon',
    '2027-13-1',
    '2027-2-31',
    '2027-3-333',
    '<b>2027-3-3</b>',
    20270303
  ])('keeps the status with the unusable date %s', date => {
    expect(maintenance(date)).toContain('&nbsp;-&nbsp;Maintenance Due\n')
  })

  it('shows them as active by default', () => {
    for (const value of ['hidden', undefined]) {
      const html = section({ showCertificationMaintenance: value })
      expect(html).toContain(`<b>${APP_BUILDER}</b>&nbsp;-&nbsp;Active\n`)
      expect(html).not.toContain('Maintenance')
      for (const status of ['Expired', 'Retired']) {
        expect(html).toContain(`&nbsp;-&nbsp;${status}`)
      }
    }
  })

  it('never shows an expired one as active', () => {
    const status = { title: 'Maintenance Due', expired: true }
    expect(section({}, profileWith([cert({ status })]))).not.toContain('Active')
  })

  it('escapes a hostile status', () => {
    const html = maintenance('2027-3-3', '<b>Maintenance Due</b>')
    expect(html).toContain('&lt;b&gt;Maintenance Due&lt;/b&gt;')
  })
})

describe('logo crop', () => {
  const crop = options => allStyles(section(options)).map(([, style]) => style)

  it.each([
    ['icon', {}, 'height: calc(100px * 0.98)'],
    ['table', {}, 'height: calc(100px * 0.98)'],
    ['detail', {}, 'min-height: 97px'],
    ['detail', { cardStyle: 'modern' }, 'min-height: 73.5px']
  ])('crops every logo in %s %j', (showCertification, options, height) => {
    const found = crop({ showCertification, ...options })
    expect(found).toHaveLength(4)
    for (const style of found) {
      expect(style).toMatch(/^object-fit: cover; /)
      expect(style).toContain(height)
    }
  })

  it('crops the logo of the latest certification only', () => {
    const html = generateHtmlContent(
      prepareData(...fullProfile()),
      { ...fixtureInputs, cardStyle: 'modern' },
      'light'
    )
    const latest = html.match(/class="latest-icon"[^>]*>/g)
    expect(latest.length).toBeGreaterThan(1)
    expect(latest.filter(tag => tag.includes('object-fit'))).toEqual([
      latest[0]
    ])
    // Of the five rows, the first one is larger.
    expect(latest[0]).toContain('height: calc(104px * 0.98)')
  })

  it('keeps no room for a missing logo', () => {
    const [, , , , certifs] = profileWith([cert({ logoUrl: null })])
    const profile = fullProfile()
    profile[4] = certifs
    const html = certificationsSection(prepareData(...profile), fixtureInputs)
    expect(html).not.toContain('min-height')
  })
})

describe('certification-expired and certification-retired', () => {
  it.each(LOGO_MODES)('dim only the logos of their group in %s', mode => {
    const html = section({
      showCertification: mode,
      certificationExpired: 'dimmed',
      certificationRetired: 'dimmed'
    })

    expect(heading(html)).toBe('4 Certifications:')
    expect(styles(html)).toEqual({
      [MARKETING]: 'filter: grayscale(1)',
      [AI]:
        mode === 'icon'
          ? expect.stringMatching(/^filter: opacity\(0\.5\) drop-shadow/)
          : 'opacity: 0.5'
    })
  })

  it.each([
    ['icon', '3 Certifications:'],
    ['table', '3 Certifications:'],
    ['detail', '3 Certifications:'],
    ['number', '3 Certifications']
  ])('hide a group and lower the count in %s', (mode, expected) => {
    for (const [option, title] of [
      ['certificationExpired', MARKETING],
      ['certificationRetired', AI]
    ]) {
      const html = section({ showCertification: mode, [option]: 'hidden' })
      expect(heading(html)).toBe(expected)
      expect(html).not.toContain(title)
    }
  })

  it('use the singular for one certification left', () => {
    const profile = certificationsProfile()
    profile[4].data.profile.credential.certifications.splice(0, 1)
    const html = section(
      { certificationExpired: 'hidden', certificationRetired: 'hidden' },
      profile
    )
    expect(heading(html)).toBe('1 Certification:')
  })

  it.each([...LOGO_MODES, 'number'])(
    'remove the %s section when nothing is left',
    mode => {
      const html = section(
        { showCertification: mode, certificationExpired: 'hidden' },
        profileWith([cert({ status: { title: 'Expired', expired: true } })])
      )
      expect(html).toBe('')
    }
  )

  it.each([
    ['the expired flag', { title: 'Lapsed', expired: true }, true],
    ['the Expired title', { title: 'Expired' }, true],
    ['Retired over the flag', { title: 'Retired', expired: true }, false],
    ['an empty status', {}, false]
  ])('find the expired group from %s', (_label, status, expired) => {
    const html = section(
      { certificationExpired: 'hidden' },
      profileWith([cert({ status, dateExpired: '2020-01-01' })])
    )
    expect(html === '').toBe(expired)
    expect(html).not.toMatch(/undefined|null/)
  })

  it('stops the run on a certification without a status', () => {
    expect(() =>
      prepareData(...profileWith([cert({ status: null })]))
    ).toThrow()
  })
})

describe('certification-sort', () => {
  it.each([
    ['default', [APP_BUILDER, FOUNDATIONS, MARKETING, AI]],
    ['newest', [AI, FOUNDATIONS, APP_BUILDER, MARKETING]],
    ['oldest', [MARKETING, APP_BUILDER, FOUNDATIONS, AI]]
  ])('%s', (certificationSort, expected) => {
    for (const showCertification of LOGO_MODES) {
      expect(titles(section({ showCertification, certificationSort }))).toEqual(
        expected
      )
    }
  })

  it.each([
    ['newest', ['new', 'old', 'none', 'empty', 'bad']],
    ['oldest', ['old', 'new', 'none', 'empty', 'bad']]
  ])('puts missing dates last with %s', (certificationSort, expected) => {
    const profile = profileWith([
      cert({ title: 'none', dateCompleted: undefined }),
      cert({ title: 'old', dateCompleted: '2024-9-30' }),
      cert({ title: 'empty', dateCompleted: null }),
      cert({ title: 'new', dateCompleted: '2024-10-1' }),
      cert({ title: 'bad', dateCompleted: 'unknown' })
    ])
    expect(titles(section({ certificationSort }, profile))).toEqual(expected)
  })
})

describe('the Last Certification line', () => {
  const lastOf = (overrides, profile = certificationsProfile()) =>
    generateHtmlContent(
      prepareData(...profile),
      { ...fixtureInputs, ...overrides },
      'light'
    ).match(/<p>Last Certification: (.*?)<\/p>/)?.[1]
  const HIDE_BOTH = {
    certificationExpired: 'hidden',
    certificationRetired: 'hidden'
  }

  it.each([
    ['nothing is hidden', {}, AI],
    ['they are dimmed', { certificationRetired: 'dimmed' }, AI],
    ['only an older one is hidden', { certificationExpired: 'hidden' }, AI],
    ['the latest is hidden', { certificationRetired: 'hidden' }, FOUNDATIONS],
    [
      'the list is hidden or sorted otherwise',
      {
        ...HIDE_BOTH,
        showCertification: 'hidden',
        certificationSort: 'oldest'
      },
      FOUNDATIONS
    ]
  ])('is right when %s', (_case, overrides, title) => {
    expect(lastOf(overrides)).toBe(title)
  })

  it('is left out when every certification is hidden', () => {
    const retired = { title: 'Retired', expired: false }
    const profile = profileWith([cert({ status: retired })])
    expect(lastOf({}, profile)).toBe('Cert')
    expect(lastOf(HIDE_BOTH, profile)).toBeUndefined()
  })

  it('takes the heading with it when it was the only line', () => {
    const headingWith = (overrides, details) =>
      generateHtmlContent(
        prepareData(...profileWith(details)),
        {
          ...fixtureInputs,
          showBadgeLatest: 'hidden',
          showSuperBadgeLatest: 'hidden',
          showEventBadgeLatest: 'hidden',
          showStampLatest: 'hidden',
          ...overrides
        },
        'light'
      ).includes('Latest Achievements:')
    const retired = [cert({ status: { title: 'Retired', expired: false } })]
    expect(headingWith({}, retired)).toBe(true)
    expect(headingWith(HIDE_BOTH, retired)).toBe(false)
    // Same output as before for a profile without certifications.
    expect(headingWith(HIDE_BOTH, [])).toBe(true)
  })
})

describe('the rest of the output', () => {
  const options = {
    showCertificationMaintenance: 'visible',
    certificationExpired: 'hidden',
    certificationRetired: 'hidden',
    certificationSort: 'oldest'
  }

  it('keeps the other sections of the card', () => {
    const data = prepareData(...certificationsProfile())
    const card = inputs =>
      generateHtmlContent(data, { ...fixtureInputs, ...inputs }, 'light')
    const withoutSection = inputs =>
      card(inputs)
        .replace(
          certificationsSection(data, { ...fixtureInputs, ...inputs }),
          ''
        )
        .replace(/Last Certification: [^<]*/, '')

    expect(withoutSection(options)).toBe(withoutSection({}))
  })

  it.each(['md', 'html'])('keeps the %s text', async fileFormat => {
    const text = inputs =>
      displayStats(
        { ...fixtureInputs, fileFormat, ...inputs },
        prepareData(...certificationsProfile())
      )
    expect(await text(options)).toBe(await text({}))
  })
})
