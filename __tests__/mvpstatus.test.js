import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import { fetchMvpStatus } from '../src/mvpStatus.js'
import { optionalConfig } from '../src/optionalFetch.js'
import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
import {
  climbingProfile,
  fixtureInputs,
  mvpProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const inputs = overrides => ({
  trailheadUsername: 'fixture-user',
  displayType: 'card',
  cardLayout: 'full',
  showMvp: 'visible',
  ...overrides
})
const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status })
const status = isMvp => json({ data: { profileData: { isMvp } } })
const failure = code =>
  json({ data: null, errors: [{ message: 'Oops', extensions: { code } }] })

const realFetch = global.fetch
const { timeoutMs } = optionalConfig
afterAll(() => {
  global.fetch = realFetch
})
beforeEach(() => {
  vi.clearAllMocks()
  global.fetch = vi.fn()
  optionalConfig.timeoutMs = timeoutMs
})

describe('fetchMvpStatus', () => {
  it.each([true, false])('reads the status: %s', async isMvp => {
    fetch.mockResolvedValue(status(isMvp))

    expect(await fetchMvpStatus(inputs())).toBe(isMvp)
    const [url, { body }] = fetch.mock.calls[0]
    expect(url).toBe('https://community.api.trailhead.com/graphql')
    expect(JSON.parse(body)).toEqual({
      query: expect.stringContaining('isMvp'),
      variables: { userSlug: 'fixture-user' }
    })
    expect(core.warning).not.toHaveBeenCalled()
  })

  it.each([
    ['hidden', { showMvp: 'hidden' }],
    ['the input is missing', { showMvp: undefined }],
    ['the display type is output', { displayType: 'output' }],
    ['the card is compact', { cardLayout: 'compact' }]
  ])('makes no request when %s', async (_label, overrides) => {
    expect(await fetchMvpStatus(inputs(overrides))).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('is false without a warning for a user out of the community', async () => {
    fetch.mockResolvedValue(failure('USER_NOT_FOUND'))

    expect(await fetchMvpStatus(inputs())).toBe(false)
    expect(core.warning).not.toHaveBeenCalled()
    expect(core.info).not.toHaveBeenCalled()
  })

  it.each([
    ['a server error', () => json({}, 503), '503'],
    ['a closed service', () => json({}, 410), '410'],
    ['a GraphQL error', () => failure('INTERNAL'), 'Oops'],
    ['no JSON', () => new Response('<html>'), 'JSON'],
    ['a null answer', () => json(null), 'no status'],
    ['no profile', () => json({ data: { profileData: null } }), 'no status'],
    ['a status as text', () => status('true'), 'no status'],
    ['a null status', () => status(null), 'no status'],
    [
      'a network error',
      () => {
        throw new TypeError('fetch failed', { cause: new Error('ENOTFOUND') })
      },
      'ENOTFOUND'
    ]
  ])(
    'is false, with a line in the log, on %s',
    async (_label, answer, reason) => {
      fetch.mockImplementation(async () => answer())

      expect(await fetchMvpStatus(inputs())).toBe(false)
      expect(fetch).toHaveBeenCalledTimes(1)
      expect(core.warning).not.toHaveBeenCalled()
      expect(core.info).toHaveBeenCalledTimes(1)
      expect(core.info).toHaveBeenCalledWith(expect.stringContaining(reason))
    }
  )

  it('keeps the error of the service on one line of the log', async () => {
    fetch.mockResolvedValue(
      json({ errors: [{ message: 'Oops\r\n::error::x\n::stop-commands::y' }] })
    )

    expect(await fetchMvpStatus(inputs())).toBe(false)
    expect(core.info).toHaveBeenCalledWith(
      'The MVP status could not be read, it is not shown: Oops ::error::x ::stop-commands::y'
    )
  })

  it('gives up on a service that does not answer', async () => {
    optionalConfig.timeoutMs = 20
    fetch.mockImplementation(
      (_url, { signal }) =>
        new Promise((_resolve, reject) => {
          signal.addEventListener('abort', () => reject(signal.reason))
        })
    )

    expect(await fetchMvpStatus(inputs())).toBe(false)
    expect(core.info).toHaveBeenCalledWith(
      'The MVP status could not be read, it is not shown: no answer within 20 ms'
    )
  })

  it('makes no request once the run has failed', async () => {
    const signal = AbortSignal.abort(new Error('rank failed'))

    expect(await fetchMvpStatus(inputs(), signal)).toBe(false)
    expect(fetch).not.toHaveBeenCalled()
    expect(core.warning).not.toHaveBeenCalled()
  })
})

describe('the status in the card and the text', () => {
  const VISIBLE = { ...fixtureInputs, showMvp: 'visible' }
  const card = (profile, options = VISIBLE) =>
    generateHtmlContent(prepareData(...profile), options, 'light')
  const text = (profile, fileFormat, options = VISIBLE) =>
    displayStats({ ...options, fileFormat }, prepareData(...profile))

  it('is next to the rank', async () => {
    expect(card(mvpProfile())).toContain(
      '<h1>Ranger <span class="mvp">MVP</span>'
    )
    expect(await text(mvpProfile(), 'md')).toContain(' Salesforce MVP: Yes  \n')
    expect(await text(mvpProfile(), 'html')).toContain(
      '<li>Salesforce MVP: Yes</li>'
    )
  })

  it('changes nothing when it is hidden or not an MVP', async () => {
    const hidden = { ...fixtureInputs, showMvp: 'hidden' }
    const usual = card(climbingProfile(), fixtureInputs)
    expect(card(mvpProfile(), hidden)).toBe(usual)
    expect(card(climbingProfile())).toBe(usual)
    for (const format of ['md', 'html']) {
      const usualText = await text(climbingProfile(), format, fixtureInputs)
      expect(await text(mvpProfile(), format, hidden)).toBe(usualText)
      expect(await text(climbingProfile(), format)).toBe(usualText)
    }
  })

  it('is not in the stats output', () => {
    expect(toStatsOutput('user', prepareData(...mvpProfile()))).toStrictEqual(
      toStatsOutput('user', prepareData(...climbingProfile()))
    )
  })
})
