import { describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  busyProfile,
  certificationsProfile,
  emptyProfile,
  fullProfile,
  hostileProfile
} from './fixtures/trailhead.js'

const render = (profile, overrides = {}, dataOverrides = {}, theme = 'light') =>
  generateHtmlContent(
    { ...prepareData(...profile), ...dataOverrides },
    { ...fixtureInputs, cardLayout: 'compact', ...overrides },
    theme
  )

// The number and label pairs of the card.
const figures = html =>
  [...html.matchAll(/<div class="compact-figure"><b>(.*?)<\/b>(.*?)<\/div>/g)]
    .map(([, value, label]) => `${value} ${label}`)
    .map(text => text.replace(/\s/g, ' '))
const icons = html => html.match(/<img [^>]*class="compact-icon"/g) ?? []
const tile = html => html.match(/>(\+[^<]*)</)?.[1]
const skillNames = html =>
  [...html.matchAll(/class="skill-name">(.*?)</g)].map(match => match[1])

describe('card-layout', () => {
  it.each([undefined, 'full'])('keeps the full card with %s', cardLayout => {
    const html = render(fullProfile(), { cardLayout })
    expect(html).toContain('<div class="card">')
    expect(html).not.toContain('compact')
  })

  it('shows the rank, key numbers, skills and certifications', () => {
    const html = render(busyProfile(5))
    // The PNG is a screenshot of the .card element.
    expect(html.match(/<div class="card[ "]/g)).toHaveLength(1)
    expect(html).toContain('<h1>Triple Star Ranger</h1>')
    expect(figures(html)).toEqual([
      '1 234 Badges',
      '1 234 567 Points',
      '321 Trails',
      'Top 3 Skills',
      '5 Certifications'
    ])
    expect(skillNames(html)).toEqual(['Apex', 'Flow', 'Security'])
    expect(icons(html)).toHaveLength(5)
  })

  it('ignores the other show inputs', () => {
    const ignored = {
      showSkillNumber: 1,
      showCertification: 'number',
      showCertificationLatest: 'hidden',
      showCertificationMaintenance: 'visible',
      showAgentblazer: 'visible',
      showNextRank: 'visible',
      showBadge: 'icon',
      showBadgeLimit: 1,
      showSuperBadge: 'detail',
      showEventBadge: 'table',
      showStamp: 'hidden',
      showStampGroup: 'category'
    }
    expect(render(certificationsProfile(), ignored)).toBe(
      render(certificationsProfile())
    )
  })

  it('removes the hidden blocks', () => {
    const noSkill = render(fullProfile(), { showSkill: 'hidden' })
    expect(skillNames(noSkill)).toEqual([])
    expect(figures(noSkill)).toContain('2 Certifications')

    const noCertification = render(fullProfile(), {
      showCertification: 'hidden'
    })
    expect(icons(noCertification)).toEqual([])
    expect(figures(noCertification)).toContain('Top 3 Skills')
  })

  it('has no empty block for an empty profile', () => {
    const html = render(emptyProfile())
    expect(figures(html)).toEqual(['0 Badge', '0 Points', '0 Trail'])
    expect(html).toContain('class="card compact compact-only"')
    expect(findRenderIssues('empty', html)).toEqual([])
  })
})

describe('compact certifications', () => {
  it.each([
    [1, 1, undefined],
    [12, 12, undefined],
    [13, 11, '+2'],
    [40, 11, '+29']
  ])('draws %i certifications as %i icons', (count, drawn, more) => {
    const html = render(busyProfile(count))
    expect(icons(html)).toHaveLength(drawn)
    expect(tile(html)).toBe(more)
  })

  it.each([
    [3, 3, '+37'],
    [20, 20, '+20'],
    [40, 40, undefined]
  ])('follows a limit of %i', (showCertificationLimit, drawn, more) => {
    const html = render(busyProfile(40), { showCertificationLimit })
    expect(icons(html)).toHaveLength(drawn)
    expect(tile(html)).toBe(more)
  })

  it('applies the filters, the sort and the dimmed style', () => {
    const profile = certificationsProfile()
    const colors = html =>
      [...html.matchAll(/%23(\w{6})'[^>]*class="compact-icon"/g)].map(m => m[1])
    const html = render(profile, {
      certificationExpired: 'hidden',
      certificationRetired: 'dimmed',
      certificationSort: 'newest'
    })
    expect(figures(html)).toContain('3 Certifications')
    expect(colors(html)).toEqual(['9050e9', '2e844a', '0176d3'])
    expect(html.match(/style="opacity: 0\.5"/g)).toHaveLength(1)
  })

  it('never draws a certification without a logo, but counts it', () => {
    const profile = busyProfile(3)
    const list = profile[4].data.profile.credential.certifications
    list[0].logoUrl = null
    delete list[1].logoUrl
    const html = render(profile)
    expect(figures(html)).toContain('3 Certifications')
    expect(icons(html)).toHaveLength(1)
    expect(findRenderIssues('logo', html)).toEqual([])
  })
})

describe('compact values', () => {
  it('leaves out the missing ones', () => {
    const html = render(
      fullProfile(),
      {},
      {
        rank: undefined,
        rankIcon: null,
        points: null,
        trails: undefined,
        skillPointsDetails: undefined,
        certificationsDetails: undefined
      }
    )
    expect(figures(html)).toEqual(['321 Badges'])
    expect(html).toContain('<div class="compact-rank"><h1></h1></div>')
    expect(findRenderIssues('missing', html)).toEqual([])
  })

  it('leaves out the skills without a name or points', () => {
    const skill = (name, points) => ({ name, points })
    const html = render(
      fullProfile(),
      {},
      {
        skillPointsDetails: [
          skill('Apex', 300),
          skill(null, 200),
          skill('Flow', undefined),
          skill('Data', null),
          skill('CRM', 100)
        ]
      }
    )
    expect(skillNames(html)).toEqual(['Apex', 'CRM'])
    expect(findRenderIssues('card', html)).toEqual([])
  })

  it('escapes the hostile ones', () => {
    const profile = hostileProfile()
    profile[0].data.profile.trailheadStats.rank.imageUrl = '"><script>x'
    profile[4].data.profile.credential.certifications[0].logoUrl = '"><script>y'
    const html = render(profile)
    for (const tag of ['<script', '<img src=x', '<u>']) {
      expect(html).not.toContain(tag)
    }
    expect(html).toContain('<h1>&lt;img src=x onerror=alert(1)&gt;</h1>')
    expect(html).toContain('&lt;u&gt;Apex&lt;/u&gt;')
  })

  it('uses the skill colors and the card background', () => {
    const html = render(fullProfile(), {
      cardBackground: 'transparent',
      showSkillCustomColorHigh: '#111111',
      showSkillCustomColorMedium: '#222222',
      showSkillCustomColorLow: '#333333'
    })
    expect(html).toContain('--color-background: transparent')
    expect(html.match(/background-color: #(1{6}|2{6}|3{6})/g)).toHaveLength(3)
  })
})
