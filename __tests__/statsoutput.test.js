import { describe, expect, it, vi } from 'vitest'
import { prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  stampsProfile,
  climbingProfile,
  certificationsProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const output = profile => toStatsOutput('someone', prepareData(...profile))

const KEYS = [
  'username',
  'rank',
  'rankIconUrl',
  'points',
  'trails',
  'agentblazer',
  'badges',
  'superbadges',
  'eventBadges',
  'certifications',
  'stamps',
  'skills'
]
const AWARD_KEYS = ['title', 'iconUrl', 'webUrl']
const ITEM_KEYS = {
  badges: AWARD_KEYS,
  superbadges: AWARD_KEYS,
  eventBadges: AWARD_KEYS,
  certifications: [
    'title',
    'dateCompleted',
    'status',
    'maintenanceDueDate',
    'dateExpired',
    'iconUrl'
  ],
  stamps: ['title', 'eventDate', 'location', 'iconUrl']
}

describe('toStatsOutput', () => {
  it('has every key of the public shape for a full profile', () => {
    const stats = output(fullProfile())

    expect(Object.keys(stats)).toEqual(KEYS)
    for (const [name, keys] of Object.entries(ITEM_KEYS)) {
      expect(Object.keys(stats[name])).toEqual(['count', 'latest', 'items'])
      expect(stats[name].items.length).toBeGreaterThan(0)
      for (const item of stats[name].items) {
        expect(Object.keys(item)).toEqual(keys)
      }
    }
    expect(stats.username).toBe('someone')
    expect(stats.points).toBe(123456)
    expect(stats.certifications.latest).toBe('Platform Developer')
    expect(stats.stamps.items.map(stamp => stamp.location)).toEqual([
      'San Francisco',
      'Virtual'
    ])
    expect(stats.skills[0]).toEqual({ name: 'Apex', points: 50000 })
  })

  it('never exposes the raw kind of a stamp, nor the grouping fields', () => {
    const { stamps } = output(stampsProfile())

    expect(stamps.count).toBe(9)
    expect(stamps.latest).toBe('Agentforce FDE Ready Practitioner')
    expect(stamps.items.map(stamp => stamp.location)).toEqual([
      'Global',
      'Global',
      null,
      null,
      null,
      'San Francisco, CA',
      'Virtual',
      'Paris',
      null
    ])
    for (const item of stamps.items) {
      expect(Object.keys(item)).toEqual(ITEM_KEYS.stamps)
    }
    expect(JSON.stringify(stamps)).not.toContain('WORKSHOP_GLOBAL')
  })

  it('keeps every key, with nulls and empty lists, for an empty profile', () => {
    const stats = output(emptyProfile())
    const none = { count: 0, latest: null, items: [] }

    expect(Object.keys(stats)).toEqual(KEYS)
    expect(stats).toMatchObject({ points: 0, trails: 0, skills: [] })
    for (const name of Object.keys(ITEM_KEYS)) {
      expect(stats[name]).toStrictEqual(none)
    }
  })

  it('gives the current Agentblazer level, or null', () => {
    expect(output(climbingProfile()).agentblazer).toStrictEqual({
      title: 'Innovator',
      level: 2,
      edition: '2026',
      imageUrl: expect.stringMatching(/^data:image/)
    })
    expect(output(fullProfile()).agentblazer).toBeNull()
  })

  it('keeps the Agentblazer keys when its values are missing', () => {
    const profile = climbingProfile()
    profile[0].data.profile.trailheadStats.learnerStatusLevels = [
      { statusName: 'Agentblazer', level: 1, active: true, progress: 100 }
    ]

    expect(output(profile).agentblazer).toStrictEqual({
      title: null,
      level: 1,
      edition: null,
      imageUrl: null
    })
  })

  it('has the raw certification dates, or null', () => {
    const items = profile =>
      output(profile).certifications.items.map(item => [
        item.status,
        item.maintenanceDueDate,
        item.dateExpired
      ])

    expect(items(certificationsProfile())).toEqual([
      ['Maintenance Due', '2027-3-3', null],
      ['Active', '2027-4-16', null],
      ['Expired', '2023-12-15', '2023-12-15'],
      ['Retired', '2027-8-20', '2026-02-02']
    ])
    expect(items(fullProfile())).toEqual([
      ['Active', null, null],
      ['Expired', null, null]
    ])
  })

  it('turns missing values into null, so JSON keeps the keys', () => {
    const profile = fullProfile()
    profile[1].data.profile.earnedAwards.edges = [{ node: {} }]
    delete profile[0].data.profile.trailheadStats.rank.imageUrl

    const stats = output(profile)

    expect(stats.rankIconUrl).toBeNull()
    expect(stats.badges.latest).toBeNull()
    expect(stats.badges.items).toStrictEqual([
      { title: null, iconUrl: null, webUrl: null }
    ])
    expect(JSON.parse(JSON.stringify(stats))).toStrictEqual(stats)
  })
})

it('does not change once the card is rendered from the same data', () => {
  const data = prepareData(...fullProfile())
  data.skillPointsDetails.reverse() // not sorted by points
  const before = toStatsOutput('someone', data)

  generateHtmlContent(data, fixtureInputs, 'light')

  expect(toStatsOutput('someone', data)).toStrictEqual(before)
})
