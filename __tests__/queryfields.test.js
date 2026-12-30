// Every field the action reads is asked for. A made-up API answers with all it
// has, or only with what each query selects: both must give the same outputs.
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  retryConfig,
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgeLists,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from '../src/getStats.js'
import { fetchMvpStatus } from '../src/mvpStatus.js'
import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
import { artDrawer } from '../src/card/backgrounds/index.js'
import { fixtureInputs, stampsProfile } from './fixtures/trailhead.js'
import { filterBySelection, parseQuery } from './fixtures/graphql.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const icon = name => `https://example.com/${name}.png`

// Three pages, so that they are read at once: that needs the cursors and the ids.
const AWARDS = Array.from({ length: 120 }, (_, i) => {
  const type = ['MODULE', 'SUPERBADGE', 'EVENT', 'PROJECT'][i % 4]
  return {
    node: {
      __typename: 'EarnedAwardBase',
      id: `a${i + 1}`,
      award: {
        title: `Award ${i + 1}`,
        type,
        icon: icon(`award-${i + 1}`),
        content: { webUrl: `https://example.com/award-${i + 1}` }
      }
    }
  }
})

const level = (title, number, fields) => ({
  statusName: 'Agentblazer',
  title,
  level: number,
  edition: '2026',
  active: true,
  progress: null,
  completedAt: null,
  medalImageUrl: icon(title),
  ...fields
})

// A level is earned by its date or by its progress: one profile for each.
const LEVELS = {
  'a completed level': [
    level('Champion', 1, { progress: 100 }),
    level('Legend', 3, { completedAt: '2026-02-01T10:00:00+00:00' })
  ],
  'a level at 100%': [
    level('Champion', 1, { completedAt: '2026-02-01T10:00:00+00:00' }),
    level('Legend', 3, { progress: 100 }),
    // Not earned: of a past edition, then of another status.
    level('Past', 4, { progress: 100, active: false }),
    level('Other', 5, { progress: 100, statusName: 'Other' })
  ]
}

const rank = levels => ({
  __typename: 'PublicProfile',
  trailheadStats: {
    earnedPointsSum: 88000,
    earnedBadgesCount: AWARDS.length,
    completedTrailCount: 42,
    rank: {
      title: 'Ranger',
      requiredPointsSum: 50000,
      requiredBadgesCount: 100,
      imageUrl: icon('rank')
    },
    nextRank: {
      title: 'Double Star Ranger',
      requiredPointsSum: 100000,
      requiredBadgesCount: 200
    },
    learnerStatusLevels: levels
  }
})

const certification = (title, status, dates, expired = false) => ({
  title,
  product: title,
  logoUrl: icon(title),
  dateCompleted: '2023-10-23',
  dateExpired: null,
  maintenanceDueDate: '2027-3-3',
  status: { title: status, expired },
  ...dates
})

const CERTIFICATIONS = [
  certification('Platform', 'Maintenance Due'),
  certification('Agentforce', 'Active', { dateCompleted: '2025-9-18' }),
  certification('Sales', 'Expired', { dateExpired: '2023-12-15' }, true),
  certification('Marketing', 'Lapsed', { dateCompleted: '2026-1-5' }, true)
]

const SKILLS = [
  { earnedPointsSum: 3000, skill: { name: 'Security' } },
  { earnedPointsSum: 50000, skill: { name: 'Apex' } }
]

const STAMPS = stampsProfile()[6].data.earnedStamps.edges

// The API also has what the action does not ask for.
const extra = { description: 'not asked for' }

// A cursor holds an award id, a page size and a page number. The page is the one
// numbered `pn`, or what follows the id when it is on that page.
function page(edges, size, after) {
  const cursor = after && JSON.parse(Buffer.from(after, 'base64').toString())
  let start = 0
  if (cursor) {
    const found = edges.findIndex(({ node }) => node.id === cursor.s)
    const onPage = Math.floor(found / size) + 1 === cursor.pn
    start = onPage ? found + 1 : (cursor.pn - 1) * size
  }
  const list = edges.slice(start, start + size)
  const hasNextPage = start + size < edges.length
  const endCursor = hasNextPage
    ? Buffer.from(
        JSON.stringify({
          s: list.at(-1).node.id,
          pp: size,
          pn: start / size + 1
        })
      ).toString('base64url')
    : null
  return { edges: list, pageInfo: { endCursor, hasNextPage, ...extra } }
}

// What the API has for one operation.
const ANSWERS = {
  GetTrailheadRank: (_variables, levels) => ({ profile: rank(levels) }),
  GetTrailheadBadges: ({ count, after, filter }) => {
    const edges = AWARDS.filter(
      ({ node }) => !filter || node.award.type === filter
    )
    return {
      profile: {
        __typename: 'PublicProfile',
        trailheadStats: {
          earnedBadgesCount: AWARDS.length,
          superbadgeCount: 30
        },
        earnedAwards: page(edges, count, after)
      }
    }
  },
  GetUserCertifications: () => ({
    profile: {
      __typename: 'PublicProfile',
      credential: { certifications: CERTIFICATIONS }
    }
  }),
  GetEarnedSkills: () => ({
    profile: { __typename: 'PublicProfile', earnedSkills: SKILLS }
  }),
  // The stamps have no id: their cursors are the ones of this test.
  EarnedStamps: ({ after }) => ({
    earnedStamps: {
      edges: after ? STAMPS.slice(5) : STAMPS.slice(0, 5),
      pageInfo: {
        endCursor: after ? null : 's1',
        hasNextPage: !after,
        ...extra
      }
    }
  }),
  GetMvpStatus: () => ({ profileData: { isMvp: true, ...extra } })
}

const operationName = query => /query (\w+)/.exec(query)[1]

// Replaces fetch for one run, and returns what was sent.
function serve(answer) {
  const requests = []
  vi.stubGlobal('fetch', async (_url, { body }) => {
    const { query, variables } = JSON.parse(body)
    const name = operationName(query)
    requests.push({ name, query, variables })
    return new Response(
      JSON.stringify({ data: answer(name, query, variables) })
    )
  })
  return requests
}

const answerWith = (levels, filtered) => (name, query, variables) => {
  const data = ANSWERS[name](variables, levels)
  return filtered ? filterBySelection(query, data) : data
}

const VISIBLE = {
  trailheadUsername: 'fixture-user',
  showCertificationMaintenance: 'visible',
  showNextRank: 'visible',
  showAgentblazer: 'visible',
  showMvp: 'visible',
  showStampGroup: 'category',
  cardBackground: 'mountains',
  darkStyle: 'dimmed',
  locale: ''
}

const MODES = ['detail', 'icon', 'table', 'number']
const SECTIONS = [
  'showCertification',
  'showBadge',
  'showSuperBadge',
  'showEventBadge',
  'showStamp'
]

// Every output of one run: the JSON, the texts and the cards.
async function outputs(data) {
  const inputs = { ...fixtureInputs, ...VISIBLE }
  const result = { json: toStatsOutput('fixture-user', data) }
  for (const fileFormat of ['md', 'html']) {
    result[`text ${fileFormat}`] = await displayStats(
      { ...inputs, fileFormat },
      data
    )
  }
  for (const cardStyle of ['classic', 'modern']) {
    for (const cardLayout of ['full', 'compact']) {
      for (const mode of MODES) {
        const card = {
          ...inputs,
          cardStyle,
          cardLayout,
          // The expired certifications are told apart by being left out.
          certificationExpired: mode === 'icon' ? 'hidden' : 'visible',
          ...Object.fromEntries(SECTIONS.map(section => [section, mode]))
        }
        result[`${cardStyle} ${cardLayout} ${mode}`] = generateHtmlContent(
          data,
          card,
          'light'
        ).replace(/(font\/woff2;base64,)[\w+/=]+/g, '$1...')
      }
    }
  }
  result.art = artDrawer(data, inputs, 'light')(900)
  return result
}

// The requests are part of the result: a missing field can cost more of them
// for the same outputs.
async function run(levels, filtered) {
  const requests = serve(answerWith(levels, filtered))
  const [thRank, badgeLists, ...rest] = await Promise.all([
    fetchTrailblazerRankInfo('fixture-user'),
    fetchTrailblazerBadgeLists('fixture-user'),
    fetchTrailblazerCertifsInfo('fixture-user'),
    fetchTrailblazerSkillsInfo('fixture-user'),
    fetchTrailblazerEarnedStampsInfo('fixture-user')
  ])
  const isMvp = await fetchMvpStatus({
    trailheadUsername: 'fixture-user',
    displayType: 'card',
    showMvp: 'visible'
  })
  const data = prepareData(thRank, ...badgeLists, ...rest, { isMvp })
  return {
    requests: requests
      .map(({ name, variables }) => `${name} ${JSON.stringify(variables)}`)
      .sort(),
    ...(await outputs(data))
  }
}

const delaysMs = retryConfig.delaysMs
beforeAll(() => {
  retryConfig.delaysMs = [0, 0]
})
afterAll(() => {
  retryConfig.delaysMs = delaysMs
  vi.unstubAllGlobals()
})

describe('the queries ask for every field that is read', () => {
  it.each(Object.entries(LEVELS))(
    'gives the same outputs from the selected fields: %s',
    async (_label, levels) => {
      const full = await run(levels, false)
      // The fixtures reach what they are meant to.
      expect(full.json.agentblazer.title).toBe('Legend')
      expect(full.json.badges.items).toHaveLength(AWARDS.length)
      expect(full.json.stamps.items).toHaveLength(STAMPS.length)
      // One per query, three pages of badges and two of stamps.
      expect(full.requests).toHaveLength(9)

      expect(await run(levels, true)).toStrictEqual(full)
    }
  )

  it.each([
    ['rank', fetchTrailblazerRankInfo],
    ['badges', fetchTrailblazerBadgeLists],
    ['certifications', fetchTrailblazerCertifsInfo],
    ['skills', fetchTrailblazerSkillsInfo]
  ])('sees a private profile: %s', async (_label, fetchStats) => {
    serve((_name, query) =>
      filterBySelection(query, { profile: { __typename: 'PrivateProfile' } })
    )
    await expect(fetchStats('fixture-user')).rejects.toThrow(
      'the profile is private'
    )
  })

  it('sends no variable that the query does not declare', async () => {
    const requests = serve(answerWith([], false))
    await Promise.all([
      fetchTrailblazerRankInfo('fixture-user'),
      fetchTrailblazerBadgeLists('fixture-user'),
      fetchTrailblazerCertifsInfo('fixture-user'),
      fetchTrailblazerSkillsInfo('fixture-user'),
      fetchTrailblazerEarnedStampsInfo('fixture-user')
    ])
    for (const { name, query, variables } of requests) {
      const { variables: declared } = parseQuery(query)
      expect(declared, name).toEqual(
        expect.arrayContaining(Object.keys(variables))
      )
    }
  })
})

describe('the reader of a query', () => {
  it('follows fragments, inline fragments, aliases and lists', () => {
    const query = `
      query Named($id: ID!, $all: Boolean = false) {
        found: thing(id: $id) @include(if: $all) {
          ...Parts
          ... on PublicProfile { list { a } }
          ... on PrivateProfile { __typename }
        }
      }
      fragment Parts on Thing { list { b } }
    `
    const list = [{ a: 1, b: 2, c: 3 }]
    const data = { found: { __typename: 'PublicProfile', list, c: 3 } }
    expect(filterBySelection(query, data)).toStrictEqual({
      found: { list: [{ a: 1, b: 2 }] }
    })
    expect(parseQuery(query).variables).toEqual(['id', 'all'])
  })
})
