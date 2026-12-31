import fs from 'fs'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { apiProfile } from '../scripts/ci/lib/api-profile.js'
import {
  LATEST_BADGES,
  PROFILE_API,
  loadProfile,
  toCardData
} from '../site/profile.js'
import { IMAGE_HOSTS, IMAGE_HOST_SUFFIXES } from '../src/cardGenerator.js'
import { generateHtmlContent } from '../src/card/html.js'
import { prepareData } from '../src/prepareData.js'
import {
  climbingProfile,
  emptyProfile,
  fixtureInputs,
  fullProfile,
  stampsProfile
} from './fixtures/trailhead.js'

const root = path.resolve(import.meta.dirname, '..')
const withoutPoints = apiProfile(fullProfile())
withoutPoints.stats.earnedPointsSum = null
const answer = (status, body) =>
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(body, { status })))
  )

afterEach(() => vi.unstubAllGlobals())

describe('the card of the user in the configurator', () => {
  it.each([
    ['full', fullProfile],
    ['empty', emptyProfile],
    ['stamps', stampsProfile],
    ['climbing', climbingProfile]
  ])('is the one of the action: %s profile', (name, profile) => {
    const responses = profile()
    // The rank of the fixtures does not count the badges of their list.
    responses[0].data.profile.trailheadStats.earnedBadgesCount =
      responses[1].data.profile.earnedAwards.edges.length
    const own = toCardData(apiProfile(responses))
    const real = prepareData(...responses)
    for (const theme of ['light', 'dark']) {
      expect(generateHtmlContent(own, fixtureInputs, theme)).toBe(
        generateHtmlContent(real, fixtureInputs, theme)
      )
    }
  })

  it('counts every badge, and only draws the ones it has', () => {
    const profile = apiProfile(fullProfile())
    profile.stats.earnedBadgesCount = 856
    const html = limit =>
      generateHtmlContent(
        toCardData(profile),
        { ...fixtureInputs, showBadge: 'icon', showBadgeLimit: limit },
        'light'
      )
    for (const limit of ['', 1, LATEST_BADGES]) {
      expect(html(limit)).toContain('856 Badges')
      expect(html(limit)).not.toContain('undefined')
    }
    expect(html(1)).toContain('+855')
  })

  it('keeps the MVP status and the sfdx-hardis badge', () => {
    const sfdxHardis = { name: 'Expert', level: 3, imageUrl: 'https://x.test/' }
    const profile = { ...apiProfile(fullProfile()), isMvp: true, sfdxHardis }
    expect(toCardData(profile)).toMatchObject({ isMvp: true, sfdxHardis })
  })

  it('only sends the username', async () => {
    answer(200, JSON.stringify(apiProfile(fullProfile())))
    expect((await loadProfile('someone')).rank).toBe('Ranger')
    const [url, request] = fetch.mock.calls[0]
    expect(url).toBe(PROFILE_API)
    expect(request.body).toBe('{"username":"someone"}')
    expect(request).toMatchObject({
      credentials: 'omit',
      referrerPolicy: 'no-referrer'
    })
  })

  it.each([
    [403, '{"error":"private"}', /private/],
    [404, '{"error":"not-found"}', /No Trailhead profile/],
    [400, '{"error":"username"}', /not a Trailhead username/],
    [503, '{"error":"unavailable"}', /could not be loaded/],
    [429, '{"error":"toString"}', /could not be loaded/],
    // The service without this page, or an answer without the data.
    [404, '<html>', /could not be loaded/],
    [200, '{}', /could not be loaded/],
    [200, JSON.stringify(withoutPoints), /could not be loaded/]
  ])('explains a %i answer: %s', async (status, body, message) => {
    answer(status, body)
    await expect(loadProfile('someone')).rejects.toThrow(message)
  })

  it('explains a service that does not answer', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    )
    await expect(loadProfile('someone')).rejects.toThrow(/could not be loaded/)
  })

  it('may load the icons and the profile, and nothing else', () => {
    const page = fs.readFileSync(path.join(root, 'site/index.html'), 'utf8')
    const allowed = name =>
      new RegExp(`${name} ([^;"]+)`).exec(page)[1].trim().split(/\s+/)
    expect(allowed('connect-src')).toEqual([
      "'self'",
      new URL(PROFILE_API).origin
    ])
    expect(allowed('img-src').toSorted()).toEqual(
      [
        "'self'",
        'data:',
        ...IMAGE_HOSTS.map(host => `https://${host}`),
        ...IMAGE_HOST_SUFFIXES.map(suffix => `https://*${suffix}`),
        'https://sfdx-hardis-training.cloudity.com'
      ].toSorted()
    )
  })
})
