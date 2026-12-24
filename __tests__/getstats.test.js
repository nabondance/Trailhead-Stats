import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
import * as core from '@actions/core'
import {
  retryConfig,
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerBadgeLists,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from '../src/getStats.js'

const PROFILE = 'https://profile.api.trailhead.com/graphql'
const MOBILE = 'https://mobile.api.trailhead.com/graphql'
const OPTIONS = {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: expect.any(String),
  signal: expect.any(AbortSignal)
}

// fetch resolves with a Response whose JSON body is the GraphQL payload.
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })
const ok = data => json({ data })
const gqlErrors = (...errors) => json({ errors, data: null })
const httpError = status => json({ message: 'error' }, status)
const networkError = reason =>
  Object.assign(new TypeError('fetch failed'), { cause: new Error(reason) })

// The GraphQL `{ query, variables }` sent on the nth call (1-based).
const sent = n => JSON.parse(fetch.mock.calls[n - 1][1].body)
const expectSent = (n, endpoint, variables) => {
  expect(fetch).toHaveBeenNthCalledWith(n, endpoint, OPTIONS)
  expect(sent(n)).toEqual({ query: expect.any(String), variables })
}

const realFetch = global.fetch
const realTimeoutMs = retryConfig.timeoutMs
afterAll(() => {
  global.fetch = realFetch
})

const stats = {
  earnedPointsSum: 1000,
  earnedBadgesCount: 10,
  superbadgeCount: 1,
  rank: { title: 'Ranger', imageUrl: 'rank.png' }
}
const rankData = {
  profile: { __typename: 'PublicProfile', trailheadStats: stats }
}
const page = (edges, hasNextPage = false, endCursor = null) => ({
  edges,
  pageInfo: { hasNextPage, endCursor }
})
const awardsData = connection => ({
  profile: {
    __typename: 'PublicProfile',
    trailheadStats: stats,
    earnedAwards: connection
  }
})
const certifsData = {
  profile: {
    __typename: 'PublicProfile',
    id: 'p1',
    credential: {
      messages: [],
      messagesOnly: false,
      brands: [],
      certifications: [{ title: 'Admin' }]
    }
  }
}
const skillsData = {
  profile: {
    __typename: 'PublicProfile',
    id: 'p1',
    earnedSkills: [{ earnedPointsSum: 5 }]
  }
}
const stampsData = connection => ({ earnedStamps: connection })

beforeEach(() => {
  vi.resetAllMocks()
  global.fetch = vi.fn()
  retryConfig.delaysMs = [0, 0]
  retryConfig.timeoutMs = realTimeoutMs
})

describe('successful fetches keep the v2 return shapes', () => {
  it('rank', async () => {
    fetch.mockImplementation(async () => ok(rankData))

    await expect(fetchTrailblazerRankInfo('user')).resolves.toEqual({
      data: rankData
    })
    expectSent(1, PROFILE, { hasSlug: true, slug: 'user' })
  })

  it.each([
    ['badges', fetchTrailblazerBadgesInfo, undefined],
    ['superbadges', fetchTrailblazerSuperBadgesInfo, 'SUPERBADGE'],
    ['event badges', fetchTrailblazerEventBadgesInfo, 'EVENT']
  ])('%s, across pages', async (_label, fetchStats, filter) => {
    fetch
      .mockResolvedValueOnce(ok(awardsData(page([{ id: 1 }], true, 'c1'))))
      .mockResolvedValueOnce(ok(awardsData(page([{ id: 2 }]))))

    await expect(fetchStats('user')).resolves.toEqual({
      data: {
        profile: {
          __typename: 'PublicProfile',
          trailheadStats: stats,
          earnedAwards: {
            edges: [{ id: 1 }, { id: 2 }],
            pageInfo: { hasNextPage: false, endCursor: null }
          }
        }
      }
    })
    // 50 is the most awards the API fills per request.
    const variables = after => ({
      count: 50,
      after,
      ...(filter ? { filter } : {}),
      hasSlug: true,
      slug: 'user'
    })
    expectSent(1, PROFILE, variables(null))
    expectSent(2, PROFILE, variables('c1'))
  })

  it('certifications', async () => {
    fetch.mockImplementation(async () => ok(certifsData))

    await expect(fetchTrailblazerCertifsInfo('user')).resolves.toEqual({
      data: certifsData
    })
    expectSent(1, PROFILE, { hasSlug: true, slug: 'user', count: 100 })
  })

  it('certifications, none earned', async () => {
    const none = structuredClone(certifsData)
    none.profile.credential.certifications = []
    fetch.mockImplementation(async () => ok(none))

    await expect(fetchTrailblazerCertifsInfo('user')).resolves.toEqual({
      data: none
    })
  })

  it('skills', async () => {
    fetch.mockImplementation(async () => ok(skillsData))

    await expect(fetchTrailblazerSkillsInfo('user')).resolves.toEqual({
      data: skillsData
    })
  })

  it('stamps, across pages', async () => {
    fetch
      .mockResolvedValueOnce(ok(stampsData(page([{ id: 1 }], true, 's1'))))
      .mockResolvedValueOnce(ok(stampsData(page([{ id: 2 }]))))

    await expect(fetchTrailblazerEarnedStampsInfo('user')).resolves.toEqual({
      data: {
        earnedStamps: {
          edges: [{ id: 1 }, { id: 2 }],
          pageInfo: { hasNextPage: false, endCursor: null }
        }
      }
    })
    expectSent(2, MOBILE, {
      first: 100,
      count: 100,
      after: 's1',
      hasSlug: true,
      slug: 'user'
    })
  })
})

// Answers like the API: a cursor holds an award id, a page size and a page
// number. The page is the one numbered `pn`, or what follows the id when it is
// on that page.
describe('badge pages at once', () => {
  const SIZE = 50
  const encode = cursor =>
    Buffer.from(JSON.stringify(cursor)).toString('base64url')
  const decode = cursor => JSON.parse(Buffer.from(cursor, 'base64').toString())
  const awards = count =>
    Array.from({ length: count }, (_, i) => ({ node: { id: `a${i + 1}` } }))

  const answer = (list, after, { total = list.length, toCursor = encode }) => {
    let start = 0
    let pn = 1
    if (after) {
      const cursor = decode(after)
      const found = list.findIndex(({ node }) => node.id === cursor.s)
      const onPage = Math.floor(found / SIZE) + 1 === cursor.pn
      start = onPage ? found + 1 : (cursor.pn - 1) * SIZE
      pn = Math.floor(start / SIZE) + 1
    }
    const edges = list.slice(start, start + SIZE)
    const data = awardsData(
      page(
        edges,
        start + SIZE < list.length,
        toCursor({ s: edges.at(-1)?.node.id, pp: SIZE, pn })
      )
    )
    data.profile.trailheadStats = { ...stats, earnedBadgesCount: total }
    return ok(data)
  }
  const afterOf = options => JSON.parse(options.body).variables.after
  const serve = (list, options = {}) =>
    fetch.mockImplementation(async (_url, request) =>
      answer(list, afterOf(request), options)
    )
  const edgesOf = result => result.data.profile.earnedAwards.edges

  it.each([
    ['one page', 50, 1],
    ['two pages', 100, 2],
    ['a last page with one badge', 451, 10],
    ['full pages only', 450, 9]
  ])('returns every badge once, in order: %s', async (_label, count, calls) => {
    serve(awards(count))

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(count))
    expect(result.data.profile.earnedAwards.pageInfo.hasNextPage).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(calls)
  })

  it('runs at most 6 requests at a time', async () => {
    let running = 0
    let most = 0
    fetch.mockImplementation(async (_url, request) => {
      most = Math.max(most, ++running)
      await new Promise(resolve => setTimeout(resolve, 2))
      running--
      return answer(awards(855), afterOf(request), {})
    })

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(855))
    expect(most).toBe(6)
  })

  it('reads the event badges one by one, their total is unknown', async () => {
    serve(awards(200))

    const result = await fetchTrailblazerEventBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(200))
    expect(fetch.mock.calls.map(([, o]) => afterOf(o))).toEqual([
      null,
      encode({ s: 'a50', pp: SIZE, pn: 1 }),
      encode({ s: 'a100', pp: SIZE, pn: 2 }),
      encode({ s: 'a150', pp: SIZE, pn: 3 })
    ])
  })

  // Page 1, then the 4 others at once, then the 4 others one by one.
  it.each([
    ['the total is too high', { total: 240 }],
    ['the total is too low', { total: 210 }]
  ])('reads one by one when %s', async (_label, options) => {
    serve(awards(230), options)

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(230))
    expect(fetch).toHaveBeenCalledTimes(9)
  })

  it.each([
    ['above 100 pages', 5001],
    ['absurd', 1e15],
    ['missing', null]
  ])('asks for no page at once when the total is %s', async (_label, total) => {
    serve(awards(230), { total })

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(230))
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('reads one by one when the pages at once repeat badges', async () => {
    // A cursor whose id is not on its page gives page 1 again.
    fetch.mockImplementation(async (_url, request) => {
      const after = afterOf(request)
      const list = awards(250)
      if (!after) return answer(list, null, {})
      const { s, pn } = decode(after)
      const known = Number(s.slice(1)) === pn * SIZE
      return answer(list, known ? after : null, {})
    })

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(awards(250))
    expect(fetch).toHaveBeenCalledTimes(9)
  })

  it.each([
    ['another page size', c => encode({ ...c, pp: 100 })],
    ['another numbering', c => encode({ ...c, pn: c.pn - 1 })],
    ['no id', c => encode({ pp: c.pp, pn: c.pn })],
    ['no JSON', c => `page-${c.pn}`],
    ['a JSON null', c => (c.pn === 1 ? encode(null) : `page-${c.pn}`)]
  ])('reads one by one when the cursor has %s', async (_label, toCursor) => {
    const list = awards(230)
    let calls = 0
    fetch.mockImplementation(async () => {
      const start = calls++ * SIZE
      const before = start
        ? encode({ s: `a${start}`, pp: SIZE, pn: start / SIZE })
        : null
      return answer(list, before, { toCursor })
    })

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(list)
    expect(fetch).toHaveBeenCalledTimes(5)
  })

  it('cancels the pages at once on a failure, then reads one by one', async () => {
    const list = awards(500)
    const cancelled = []
    fetch.mockImplementation(async (_url, { body, signal }) => {
      const { after } = JSON.parse(body).variables
      const { s, pn } = after ? decode(after) : {}
      // Page 4 fails, and pages 3, 5, 6 and 7 never answer, only when asked for
      // with the id that ends page 1.
      if (s !== 'a50' || pn === 1) return answer(list, after, {})
      if (pn === 4) return httpError(503)
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => {
          cancelled.push(pn)
          reject(signal.reason)
        })
      })
    })

    const result = await fetchTrailblazerBadgesInfo('user')

    expect(edgesOf(result)).toEqual(list)
    expect(cancelled.length).toBeGreaterThanOrEqual(4)
    // Page 1, then at most 7 at once, then the 9 others one by one.
    expect(fetch.mock.calls.length).toBeLessThanOrEqual(17)
    // The single attempt is not retried, so there is nothing to warn about.
    expect(core.warning).not.toHaveBeenCalled()
  })

  // Earns a badge after each of these requests (1-based).
  const earnAfter = (count, requests) => {
    let list = awards(count)
    let calls = 0
    fetch.mockImplementation(async (_url, request) => {
      const response = answer(list, afterOf(request), {})
      if (requests(++calls)) list = [{ node: { id: `new${calls}` } }, ...list]
      return response
    })
    return () => list
  }

  it.each([
    ['badges, one by one', fetchTrailblazerBadgesInfo, 90],
    ['badges, at once', fetchTrailblazerBadgesInfo, 230],
    ['event badges', fetchTrailblazerEventBadgesInfo, 230]
  ])(
    'reads again when a badge is earned meanwhile: %s',
    async (_label, fetchStats, count) => {
      const current = earnAfter(count, call => call === 1)

      const result = await fetchStats('user')

      expect(edgesOf(result)).toEqual(current())
      expect(edgesOf(result)).toHaveLength(count + 1)
      // From the new page 1, like the list.
      expect(result.data.profile.trailheadStats.earnedBadgesCount).toBe(
        count + 1
      )
    }
  )

  it('throws when the list never stops moving', async () => {
    earnAfter(90, () => true)

    await expect(fetchTrailblazerBadgesInfo('user')).rejects.toThrow(
      'The Trailhead list kept changing during 3 reads'
    )
    expect(fetch).toHaveBeenCalledTimes(6)
  })

  it('throws when a page fails one by one too', async () => {
    fetch.mockImplementation(async (_url, request) => {
      const after = afterOf(request)
      return after ? httpError(503) : answer(awards(500), null, {})
    })

    await expect(fetchTrailblazerBadgesInfo('user')).rejects.toThrow(
      'Could not fetch Trailhead badges for "user" after 3 attempts'
    )
  })

  it('stops without reading one by one once aborted', async () => {
    const controller = new AbortController()
    fetch.mockImplementation(async (_url, request) => {
      const after = afterOf(request)
      if (!after) return answer(awards(500), null, {})
      return new Promise((_resolve, reject) => {
        request.signal.addEventListener('abort', () =>
          reject(request.signal.reason)
        )
        if (fetch.mock.calls.length === 7) controller.abort(new Error('stop'))
      })
    })

    await expect(
      fetchTrailblazerBadgesInfo('user', controller.signal)
    ).rejects.toThrow('stop')
    expect(fetch).toHaveBeenCalledTimes(7)
    expect(core.warning).not.toHaveBeenCalled()
  })
})

describe('badge lists', () => {
  const award = (id, type) => ({ node: { id, award: { type } } })
  const list = [
    award('a5', 'EVENT'),
    award('a4', 'MODULE'),
    award('a3', 'SUPERBADGE'),
    award('a2', 'EVENT'),
    award('a1', 'PROJECT')
  ]
  // Answers the filtered requests with what only the API could return.
  const serve = (edges, superbadgeCount) =>
    fetch.mockImplementation(async (_url, { body }) => {
      const { filter } = JSON.parse(body).variables
      const data = awardsData(page(filter ? [award(filter, filter)] : edges))
      data.profile.trailheadStats = { ...stats, superbadgeCount }
      return ok(data)
    })
  const idsOf = results =>
    results.map(({ data }) =>
      data.profile.earnedAwards.edges.map(({ node }) => node.id)
    )

  it('sorts the superbadges and event badges out of one request', async () => {
    serve(list, 1)

    const results = await fetchTrailblazerBadgeLists('user')

    expect(idsOf(results)).toEqual([
      ['a5', 'a4', 'a3', 'a2', 'a1'],
      ['a3'],
      ['a5', 'a2']
    ])
    for (const { data } of results) {
      expect(data.profile.trailheadStats.superbadgeCount).toBe(1)
    }
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('returns empty lists for a profile without badges', async () => {
    serve([], 0)

    const results = await fetchTrailblazerBadgeLists('user')

    expect(idsOf(results)).toEqual([[], [], []])
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a type is unknown', [...list, award('a0', 'EVENT_V2')], 1],
    ['an award has no type', [...list, { node: { id: 'a0', award: null } }], 1],
    ['the number of superbadges differs', list, 2]
  ])('lets the API filter when %s', async (_label, edges, superbadgeCount) => {
    serve(edges, superbadgeCount)

    const results = await fetchTrailblazerBadgeLists('user')

    expect(idsOf(results)).toEqual([
      edges.map(({ node }) => node.id),
      ['SUPERBADGE'],
      ['EVENT']
    ])
    expect(fetch).toHaveBeenCalledTimes(3)
  })
})

describe('fails closed', () => {
  it('retries null trailheadStats, then succeeds', async () => {
    fetch
      .mockResolvedValueOnce(
        ok({ profile: { __typename: 'PublicProfile', trailheadStats: null } })
      )
      .mockResolvedValueOnce(ok(rankData))

    await expect(fetchTrailblazerRankInfo('user')).resolves.toEqual({
      data: rankData
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('trailheadStats is missing')
    )
  })

  it('throws when trailheadStats stays null', async () => {
    fetch.mockImplementation(async () =>
      ok({ profile: { __typename: 'PublicProfile', trailheadStats: null } })
    )

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'Could not fetch Trailhead rank for "user" after 3 attempts: incomplete response, trailheadStats is missing'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('throws on GraphQL errors returned with HTTP 200', async () => {
    fetch.mockImplementation(async () =>
      gqlErrors({ message: 'Internal failure' })
    )

    await expect(fetchTrailblazerSkillsInfo('user')).rejects.toThrow(
      'GraphQL error: Internal failure'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  describe('errors on the optional Agentblazer levels', () => {
    const levelsError = {
      message: 'levels down',
      path: ['profile', 'trailheadStats', 'learnerStatusLevels', 0, 'title']
    }
    const withLevels = () => ({
      profile: {
        __typename: 'PublicProfile',
        trailheadStats: { ...stats, learnerStatusLevels: [{ level: 1 }] }
      }
    })

    it('keeps the rank and drops the levels, with a warning', async () => {
      fetch.mockResolvedValueOnce(
        json({ data: withLevels(), errors: [levelsError] })
      )

      const { data } = await fetchTrailblazerRankInfo('u')

      expect(fetch).toHaveBeenCalledTimes(1)
      expect(data.profile.trailheadStats).toEqual({
        ...stats,
        learnerStatusLevels: null
      })
      expect(core.warning).toHaveBeenCalledWith(
        expect.stringContaining('levels down')
      )
    })

    it.each([
      [
        'another field fails too',
        withLevels(),
        [levelsError, { message: 'rank down', path: ['profile', 'rank'] }]
      ],
      ['the error has no path', withLevels(), [{ message: 'no path' }]],
      ['there are no stats', { profile: null }, [levelsError]]
    ])('still fails when %s', async (_label, data, errors) => {
      fetch.mockImplementation(async () => json({ data, errors }))

      await expect(fetchTrailblazerRankInfo('u')).rejects.toThrow(
        'GraphQL error'
      )
    })
  })

  it('throws when the body has no data', async () => {
    fetch.mockImplementation(async () => json({}))

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'response has no data'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not retry an unknown username', async () => {
    fetch.mockImplementation(async () =>
      gqlErrors({
        message: 'profile could not be found',
        extensions: { code: 'NOT_FOUND' }
      })
    )

    await expect(fetchTrailblazerRankInfo('nobody')).rejects.toThrow(
      'Could not fetch Trailhead rank for "nobody": profile not found (profile could not be found)'
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('does not retry a private profile', async () => {
    fetch.mockImplementation(async () =>
      ok({ profile: { __typename: 'PrivateProfile' } })
    )

    await expect(fetchTrailblazerBadgesInfo('user')).rejects.toThrow(
      'the profile is private'
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('retries network errors and timeouts', async () => {
    fetch
      .mockRejectedValueOnce(
        new DOMException('The operation was aborted', 'TimeoutError')
      )
      .mockResolvedValueOnce(httpError(503))
      .mockResolvedValueOnce(ok(skillsData))

    await expect(fetchTrailblazerSkillsInfo('user')).resolves.toEqual({
      data: skillsData
    })
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('does not retry a 400', async () => {
    fetch.mockImplementation(async () => httpError(400))

    await expect(fetchTrailblazerCertifsInfo('user')).rejects.toThrow(
      'request failed: Request failed with status code 400'
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('throws when a later page fails instead of returning partial data', async () => {
    fetch
      .mockResolvedValueOnce(ok(awardsData(page([{ id: 1 }], true, 'c1'))))
      .mockRejectedValue(networkError('socket hang up'))

    await expect(fetchTrailblazerBadgesInfo('user')).rejects.toThrow(
      'Could not fetch Trailhead badges for "user" after 3 attempts: request failed: fetch failed (socket hang up)'
    )
  })

  it('throws when pagination does not advance', async () => {
    fetch.mockImplementation(async () =>
      ok(stampsData(page([{ id: 1 }], true, null)))
    )

    await expect(fetchTrailblazerEarnedStampsInfo('user')).rejects.toThrow(
      'Trailhead pagination did not advance'
    )
  })

  it('throws when pagination cycles', async () => {
    fetch
      .mockResolvedValueOnce(ok(stampsData(page([{ id: 1 }], true, 'a'))))
      .mockResolvedValueOnce(ok(stampsData(page([{ id: 2 }], true, 'b'))))
      .mockResolvedValueOnce(ok(stampsData(page([{ id: 3 }], true, 'a'))))

    await expect(fetchTrailblazerEarnedStampsInfo('user')).rejects.toThrow(
      'Trailhead pagination did not advance'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it.each([
    [
      'certifications',
      fetchTrailblazerCertifsInfo,
      { profile: { credential: null } }
    ],
    ['skills', fetchTrailblazerSkillsInfo, { profile: { earnedSkills: null } }],
    ['stamps', fetchTrailblazerEarnedStampsInfo, { earnedStamps: null }],
    ['badges', fetchTrailblazerBadgesInfo, awardsData(null)],
    ['rank', fetchTrailblazerRankInfo, { profile: null }]
  ])(
    'throws on an incomplete %s response',
    async (_label, fetchStats, data) => {
      fetch.mockImplementation(async () => ok(data))

      await expect(fetchStats('user')).rejects.toThrow('incomplete response')
    }
  )

  it('waits between attempts', async () => {
    retryConfig.delaysMs = [20, 20]
    fetch
      .mockRejectedValueOnce(networkError('ECONNRESET'))
      .mockResolvedValueOnce(ok(skillsData))

    const start = Date.now()
    await fetchTrailblazerSkillsInfo('user')
    expect(Date.now() - start).toBeGreaterThanOrEqual(15)
  })
})

describe('HTTP transport', () => {
  it('posts JSON with a timeout signal', async () => {
    fetch.mockImplementation(async () => ok(rankData))

    await fetchTrailblazerRankInfo('user')
    const { headers, signal } = fetch.mock.calls[0][1]
    expect(headers).toEqual({ 'Content-Type': 'application/json' })
    expect(signal).toBeInstanceOf(AbortSignal)
    expect(signal.aborted).toBe(false)
  })

  it('throws after retrying a 5xx status', async () => {
    fetch.mockImplementation(async () => httpError(500))

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'Could not fetch Trailhead rank for "user" after 3 attempts: request failed: Request failed with status code 500'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it.each([408, 429])('retries a %i status', async status => {
    fetch
      .mockResolvedValueOnce(httpError(status))
      .mockResolvedValueOnce(ok(skillsData))

    await expect(fetchTrailblazerSkillsInfo('user')).resolves.toEqual({
      data: skillsData
    })
    expect(fetch).toHaveBeenCalledTimes(2)
  })

  it('does not retry a 404', async () => {
    fetch.mockImplementation(async () => httpError(404))

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'Could not fetch Trailhead rank for "user": request failed: Request failed with status code 404'
    )
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('throws after retrying a network error', async () => {
    fetch.mockRejectedValue(networkError('getaddrinfo ENOTFOUND'))

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'after 3 attempts: request failed: fetch failed (getaddrinfo ENOTFOUND)'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('aborts a request that exceeds the timeout, then retries', async () => {
    retryConfig.timeoutMs = 20
    // Never answers on its own: only the abort signal ends it, like a hung
    // connection.
    fetch.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'after 3 attempts: request failed: timeout of 20ms exceeded'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
  })

  it('retries a body that is not JSON', async () => {
    fetch
      .mockResolvedValueOnce(new Response('<html>Bad gateway</html>'))
      .mockResolvedValueOnce(ok(rankData))

    await expect(fetchTrailblazerRankInfo('user')).resolves.toEqual({
      data: rankData
    })
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('request failed:')
    )
  })

  it('throws on GraphQL errors without falling back to partial data', async () => {
    fetch.mockImplementation(async () =>
      json({
        errors: [{ message: 'Field failed' }],
        data: {
          profile: { __typename: 'PublicProfile', trailheadStats: stats }
        }
      })
    )

    await expect(fetchTrailblazerRankInfo('user')).rejects.toThrow(
      'after 3 attempts: GraphQL error: Field failed'
    )
  })
})

describe('cancellation', () => {
  // Never answers on its own: only the abort signal ends it, like a request
  // still in flight.
  const hangUntilAborted = (_url, { signal }) =>
    new Promise((_resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason))
    })

  it('keeps the v2 result when a signal is passed but never aborted', async () => {
    const controller = new AbortController()
    fetch.mockImplementation(async () => ok(rankData))

    await expect(
      fetchTrailblazerRankInfo('user', controller.signal)
    ).resolves.toEqual({ data: rankData })
    expectSent(1, PROFILE, { hasSlug: true, slug: 'user' })
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(false)
  })

  it('does not fetch once the signal is already aborted', async () => {
    const controller = new AbortController()
    controller.abort()

    await expect(
      fetchTrailblazerSkillsInfo('user', controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('cancels the request in flight without retrying or warning', async () => {
    const controller = new AbortController()
    fetch.mockImplementation(hangUntilAborted)

    const pending = fetchTrailblazerCertifsInfo('user', controller.signal)
    await new Promise(setImmediate)
    controller.abort()

    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(fetch.mock.calls[0][1].signal.aborted).toBe(true)
    expect(core.warning).not.toHaveBeenCalled()
  })

  it('stops the retry wait at once when aborted', async () => {
    // A wait the test would time out on if it were not cut short.
    retryConfig.delaysMs = [60000, 60000]
    const controller = new AbortController()
    fetch.mockRejectedValue(networkError('ECONNRESET'))
    // Abort right as the retry is announced, so during the wait.
    core.warning.mockImplementation(() => controller.abort())

    const start = Date.now()
    await expect(
      fetchTrailblazerRankInfo('user', controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(Date.now() - start).toBeLessThan(1000)
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(core.warning).toHaveBeenCalledTimes(1)
  })

  it('does not warn about a failure that follows the abort', async () => {
    const controller = new AbortController()
    fetch.mockImplementation(async () => {
      controller.abort()
      throw networkError('socket hang up')
    })

    await expect(
      fetchTrailblazerSkillsInfo('user', controller.signal)
    ).rejects.toMatchObject({ name: 'AbortError' })
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(core.warning).not.toHaveBeenCalled()
  })

  it.each([
    ['badges', fetchTrailblazerBadgesInfo, awardsData],
    ['stamps', fetchTrailblazerEarnedStampsInfo, stampsData]
  ])('stops paging %s after an abort', async (_label, fetchStats, wrap) => {
    const controller = new AbortController()
    fetch.mockImplementation(async () => {
      controller.abort()
      return ok(wrap(page([{ id: 1 }], true, 'c1')))
    })

    await expect(fetchStats('user', controller.signal)).rejects.toMatchObject({
      name: 'AbortError'
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('still times out a request when a signal is passed', async () => {
    retryConfig.timeoutMs = 20
    const controller = new AbortController()
    fetch.mockImplementation(hangUntilAborted)

    await expect(
      fetchTrailblazerRankInfo('user', controller.signal)
    ).rejects.toThrow(
      'after 3 attempts: request failed: timeout of 20ms exceeded'
    )
    expect(fetch).toHaveBeenCalledTimes(3)
    expect(controller.signal.aborted).toBe(false)
  })
})
