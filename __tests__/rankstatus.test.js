import { describe, expect, it, vi } from 'vitest'
import { displayStats, prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import {
  currentAgentblazer,
  agentblazerLabel,
  nextRankProgress,
  nextRankRemaining
} from '../src/rankStatus.js'
import { isAllowedImageUrl } from '../src/cardGenerator.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  climbingProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const MEDAL =
  'https://trailhead.salesforce.com/assets/agentblazer/agentblazer-level-3.png'
const level = overrides => ({
  statusName: 'Agentblazer',
  title: 'Champion',
  level: 1,
  edition: '2026',
  active: true,
  progress: 100,
  completedAt: '2026-01-12T18:35:25+00:00',
  medalImageUrl: MEDAL,
  ...overrides
})
const legend = overrides => level({ title: 'Legend', level: 3, ...overrides })

// The climbing profile with other rank data.
const climbing = overrides => {
  const profile = climbingProfile()
  Object.assign(profile[0].data.profile.trailheadStats, overrides)
  return profile
}
const VISIBLE = { showAgentblazer: 'visible', showNextRank: 'visible' }
const card = (profile, inputs = VISIBLE, theme = 'light') =>
  generateHtmlContent(
    prepareData(...profile),
    { ...fixtureInputs, ...inputs },
    theme
  )
const text = (profile, fileFormat, inputs = VISIBLE) =>
  displayStats(
    { ...fixtureInputs, ...inputs, displayType: 'text', fileFormat },
    prepareData(...profile)
  )
// toLocaleString('fr') groups digits with a narrow no-break space.
const plain = value => value.replace(/\u202f/g, ' ')

describe('currentAgentblazer', () => {
  it('returns the highest level of the current edition', () => {
    expect(
      currentAgentblazer([level(), legend(), level({ level: 2 })])
    ).toEqual({
      title: 'Legend',
      level: 3,
      edition: '2026',
      imageUrl: MEDAL
    })
  })

  it('ignores an active level that is not earned yet', () => {
    const inProgress = legend({ progress: 11.31, completedAt: null })
    expect(currentAgentblazer([inProgress, level()]).title).toBe('Champion')
    expect(currentAgentblazer([inProgress])).toBeNull()
  })

  it.each([
    ['completedAt only', { progress: null }],
    ['progress only', { completedAt: null }]
  ])('counts a level as earned with %s', (_name, overrides) => {
    expect(currentAgentblazer([level(overrides)])?.level).toBe(1)
  })

  it('ignores past editions and other statuses', () => {
    expect(
      currentAgentblazer([
        legend({ edition: '2025', active: false }),
        legend({ statusName: 'Other' })
      ])
    ).toBeNull()
  })

  it.each([
    [undefined],
    [null],
    [[]],
    ['Legend'],
    [{}],
    [[null, undefined, {}, level({ level: null })]]
  ])('returns null for %j', levels => {
    expect(currentAgentblazer(levels)).toBeNull()
  })

  it('labels a level without its missing parts', () => {
    expect(agentblazerLabel(legend())).toBe('Legend 2026')
    expect(agentblazerLabel(legend({ edition: null }))).toBe('Legend')
    expect(agentblazerLabel(legend({ title: undefined }))).toBe('Level 3 2026')
  })
})

describe('nextRankProgress', () => {
  const stats = (points, badges, overrides) => ({
    earnedPointsSum: points,
    earnedBadgesCount: badges,
    rank: { requiredPointsSum: 50000, requiredBadgesCount: 100 },
    nextRank: {
      title: 'Double Star Ranger',
      requiredPointsSum: 100000,
      requiredBadgesCount: 200
    },
    ...overrides
  })
  const remaining = (...args) =>
    plain(nextRankRemaining(nextRankProgress(stats(...args))))

  it('uses the lesser of the points and badges progress', () => {
    expect(nextRankProgress(stats(90000, 125)).progress).toBe(0.25)
    expect(nextRankProgress(stats(75000, 190)).progress).toBe(0.5)
    expect(nextRankProgress(stats(75000, 500)).progress).toBe(0.5)
  })

  it('names only what is missing', () => {
    expect(remaining(88000, 185)).toBe('12 000 points and 15 badges to go')
    expect(remaining(88000, 200)).toBe('12 000 points to go')
    expect(remaining(100000, 185)).toBe('15 badges to go')
    expect(remaining(99999, 199)).toBe('1 point and 1 badge to go')
    expect(remaining(100000, 200)).toBe('Requirements met')
  })

  it('stays between 0 and 1', () => {
    expect(nextRankProgress(stats(50000, 100)).progress).toBe(0)
    expect(nextRankProgress(stats(0, 0)).progress).toBe(0)
    expect(nextRankProgress(stats(900000, 900)).progress).toBe(1)
  })

  it('counts from zero without the requirements of the current rank', () => {
    expect(nextRankProgress(stats(50000, 200, { rank: {} })).progress).toBe(0.5)
  })

  it.each([
    ['at the top rank', { nextRank: null }],
    ['without a next rank', { nextRank: undefined }],
    ['without a title', { nextRank: { requiredPointsSum: 1 } }],
    ['without requirements', { nextRank: { title: 'Ranger' } }],
    ['without a badge count', { earnedBadgesCount: null }]
  ])('returns null %s', (_name, overrides) => {
    expect(nextRankProgress(stats(1, 1, overrides))).toBeNull()
  })
})

describe('Agentblazer level and next rank on the card', () => {
  it('shows both under the header', () => {
    const html = plain(card(climbing()))

    expect(html).toContain('Agentblazer Innovator 2026')
    expect(html).toContain('class="agentblazer-medal"')
    expect(html).toContain('Next rank: <b>Double Star Ranger</b>')
    expect(html).toContain('12 000 points and 15 badges to go')
    expect(html).toContain('class="next-rank-fill" style="width: 76%;"')
    expect(html.indexOf('class="next-rank"')).toBeLessThan(
      html.indexOf('class="card-content"')
    )
  })

  it('puts the next rank first, right under the rank', () => {
    const html = card(climbing())
    expect(html.indexOf('class="next-rank"')).toBeLessThan(
      html.indexOf('class="agentblazer"')
    )
  })

  it.each(['light', 'dark'])('changes nothing when hidden, %s', theme => {
    const hidden = { showAgentblazer: 'hidden', showNextRank: 'hidden' }
    const html = card(climbing(), hidden, theme)

    expect(html).not.toMatch(/agentblazer|next-rank/i)
    expect(html).toBe(card(climbing(), {}, theme))
  })

  it('changes nothing when there is nothing to show', () => {
    const top = climbing({ nextRank: null, learnerStatusLevels: null })
    expect(card(top)).toBe(card(top, {}))
    for (const profile of [fullProfile, emptyProfile]) {
      expect(card(profile())).toBe(card(profile(), {}))
    }
  })

  it('shows each one alone', () => {
    const level = card(climbing(), { showAgentblazer: 'visible' })
    expect(level).toContain('class="agentblazer"')
    expect(level).not.toContain('next-rank')
    const next = card(climbing(), { showNextRank: 'visible' })
    expect(next).toContain('class="next-rank"')
    expect(next).not.toContain('agentblazer')
  })

  it('shows the text alone without a medal', () => {
    const html = card(
      climbing({ learnerStatusLevels: [legend({ medalImageUrl: null })] })
    )
    expect(html).toContain('Agentblazer Legend 2026')
    expect(html).not.toContain('class="agentblazer-medal"')
    expect(findRenderIssues('card', html)).toEqual([])
  })

  it('may load the medal from its Trailhead host', () => {
    expect(isAllowedImageUrl(MEDAL)).toBe(true)
  })

  it('escapes hostile values', () => {
    const hostile = '"><img src=x onerror=alert(1)>'
    const html = card(
      climbing({
        nextRank: {
          title: hostile,
          requiredPointsSum: 100000,
          requiredBadgesCount: 200
        },
        learnerStatusLevels: [
          legend({ title: hostile, edition: hostile, medalImageUrl: hostile })
        ]
      })
    )
    expect(html).not.toContain('<img src=x')
    expect(html.match(/&quot;&gt;&lt;img src=x/g)).toHaveLength(4)
  })
})

describe('Agentblazer level and next rank in the text display', () => {
  it('adds one line each in md and html', async () => {
    expect(plain(await text(climbing(), 'md'))).toContain(
      ' Rank: Ranger  \n Agentblazer: Innovator 2026  \n Next rank: Double Star Ranger (12 000 points and 15 badges to go)  \n Badges: 185  \n'
    )
    expect(plain(await text(climbing(), 'html'))).toContain(
      '<li>Agentblazer: Innovator 2026</li>\n<li>Next rank: Double Star Ranger (12 000 points and 15 badges to go)</li>\n'
    )
  })

  it.each(['md', 'html'])('adds nothing in %s by default', async format => {
    const output = await text(climbing(), format, {})
    expect(output).not.toMatch(/Agentblazer|Next rank/)
    // Nor when there is nothing to show.
    expect(await text(fullProfile(), format)).toBe(
      await text(fullProfile(), format, {})
    )
  })

  it.each(['md', 'html'])('escapes hostile values in %s', async format => {
    const output = await text(
      climbing({
        nextRank: {
          title: '<b>x</b>\n[y](z)',
          requiredPointsSum: 100000,
          requiredBadgesCount: 200
        },
        learnerStatusLevels: [legend({ title: '<script>' })]
      }),
      format
    )
    expect(output).not.toContain('<b>')
    expect(output).not.toContain('<script>')
    if (format === 'md') expect(output).not.toMatch(/\[y\]|\n\[/)
  })
})
