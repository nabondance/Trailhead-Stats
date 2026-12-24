import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import { fetchSfdxHardis, highestBadge } from '../src/sfdxHardis.js'
import { optionalConfig } from '../src/optionalFetch.js'
import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
import { isAllowedImageUrl } from '../src/cardGenerator.js'
import {
  climbingProfile,
  fixtureInputs,
  fullProfile,
  sfdxHardisRecord,
  trainedProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const ORIGIN = 'https://sfdx-hardis-training.cloudity.com'
const SVG = '<svg xmlns="http://www.w3.org/2000/svg"/>'
const NAME = 'sfdx-hardis Release Manager'

const inputs = overrides => ({
  trailheadUsername: 'Fixture-User',
  displayType: 'card',
  cardLayout: 'full',
  showSfdxHardis: 'visible',
  ...overrides
})
const json = body => new Response(JSON.stringify(body))
const svg = (body = SVG, type = 'image/svg+xml') =>
  new Response(body, { headers: { 'Content-Type': type } })
// Answers with the record, then with the image.
const serve = (record, image = () => svg()) =>
  fetch.mockImplementation(async url =>
    String(url).endsWith('.json') ? record() : image()
  )
// Never answers, and rejects once aborted, like the real fetch.
const hang = (_url, { signal }) =>
  new Promise((_resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason))
  })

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

describe('highestBadge', () => {
  const change = overrides => {
    const record = sfdxHardisRecord()
    Object.assign(record.badges[2], overrides)
    return highestBadge(record, 'fixture-user')
  }

  it('returns the highest verified level', () => {
    expect(highestBadge(sfdxHardisRecord(), 'fixture-user')).toEqual({
      name: NAME,
      level: 3
    })
  })

  it.each([
    ['another type', { type: 'Other' }],
    ['an unknown level', { level: 4 }],
    ['a level as text', { level: '3' }],
    ['no name', { name: ' ' }],
    ['a very long name', { name: 'x'.repeat(101) }],
    ['no date', { issuedOn: undefined }],
    ['a failed check', { checksPassed: 23 }],
    ['no check', { checksPassed: 0, checksTotal: 0 }],
    ['another issuer', { issuer: { name: 'Other', course: ORIGIN } }],
    [
      'another course',
      { issuer: { name: 'Cloudity', course: 'https://example.com' } }
    ],
    ['the image of another level', { bannerImage: bannerImage(1) }],
    [
      'an image on another host',
      { bannerImage: 'https://example.com/badges/img/banner-level-3.svg' }
    ],
    ['an image with a query', { bannerImage: `${bannerImage(3)}?a=1` }]
  ])('ignores a badge with %s', (_label, overrides) => {
    expect(change(overrides)?.level).toBe(2)
  })

  it.each([
    ['null', null],
    ['no owner', { badges: sfdxHardisRecord().badges }],
    ['another owner', { ...sfdxHardisRecord(), trailblazer: 'someone' }],
    ['no list', { ...sfdxHardisRecord(), badges: {} }],
    ['an empty list', { ...sfdxHardisRecord(), badges: [] }],
    ['a null badge', { ...sfdxHardisRecord(), badges: [null] }]
  ])('returns null for a record with %s', (_label, record) => {
    expect(highestBadge(record, 'fixture-user')).toBeNull()
  })
})

function bannerImage(level) {
  return `${ORIGIN}/badges/img/banner-level-${level}.svg`
}

describe('fetchSfdxHardis', () => {
  it('reads the badge and embeds its image', async () => {
    serve(() => json(sfdxHardisRecord()))

    const badge = await fetchSfdxHardis(inputs())

    expect(badge).toEqual({
      name: NAME,
      level: 3,
      imageUrl: `data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`
    })
    // Chromium loads it without any request to the training site.
    expect(isAllowedImageUrl(badge.imageUrl)).toBe(true)
    expect(fetch.mock.calls.map(([url]) => url)).toEqual([
      `${ORIGIN}/badges/fixture-user.json`,
      bannerImage(3)
    ])
    for (const [, options] of fetch.mock.calls) {
      expect(options.redirect).toBe('error')
    }
    expect(core.warning).not.toHaveBeenCalled()
  })

  it('does not load the image for the text display', async () => {
    serve(() => json(sfdxHardisRecord()))

    expect(await fetchSfdxHardis(inputs({ displayType: 'text' }))).toEqual({
      name: NAME,
      level: 3
    })
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['hidden', { showSfdxHardis: 'hidden' }],
    ['the input is missing', { showSfdxHardis: undefined }],
    ['the display type is output', { displayType: 'output' }],
    ['the card is compact', { cardLayout: 'compact' }],
    ['the username cannot have a badge', { trailheadUsername: '../a/b' }]
  ])('makes no request when %s', async (_label, overrides) => {
    expect(await fetchSfdxHardis(inputs(overrides))).toBeNull()
    expect(fetch).not.toHaveBeenCalled()
  })

  it('gives nothing without a warning when there is no badge', async () => {
    serve(() => new Response('', { status: 404 }))

    expect(await fetchSfdxHardis(inputs())).toBeNull()
    expect(core.warning).not.toHaveBeenCalled()
  })

  it.each([
    ['a server error', () => new Response('', { status: 500 }), '500'],
    ['no JSON', () => new Response('<html>'), 'JSON'],
    ['an invalid record', () => json({}), 'no valid badge'],
    ['a huge record', () => json('x'.repeat(100001)), 'too large'],
    ['an empty answer', () => new Response(null), 'JSON'],
    [
      'a network error',
      () => {
        throw new TypeError('fetch failed', { cause: new Error('ENOTFOUND') })
      },
      'ENOTFOUND'
    ]
  ])('gives nothing and warns on %s', async (_label, record, reason) => {
    serve(record)

    expect(await fetchSfdxHardis(inputs())).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(core.warning).toHaveBeenCalledTimes(1)
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining(reason))
  })

  it.each([
    ['is missing', () => new Response('', { status: 404 })],
    ['is not an SVG', () => svg('<html>', 'text/html')],
    ['is too large', () => svg('x'.repeat(100001))]
  ])('keeps the name when the image %s', async (_label, image) => {
    serve(() => json(sfdxHardisRecord()), image)

    expect(await fetchSfdxHardis(inputs())).toEqual({
      name: NAME,
      level: 3,
      imageUrl: null
    })
    expect(core.warning).toHaveBeenCalledTimes(1)
  })

  it('gives up on a site that does not answer', async () => {
    optionalConfig.timeoutMs = 20
    fetch.mockImplementation(hang)

    expect(await fetchSfdxHardis(inputs())).toBeNull()
    expect(core.warning).toHaveBeenCalledWith(
      'The sfdx-hardis training badge could not be read, it is not shown: no answer within 20 ms'
    )
  })

  it('stops quietly when the run fails', async () => {
    const run = new AbortController()
    fetch.mockImplementation(hang)

    const result = fetchSfdxHardis(inputs(), run.signal)
    run.abort(new Error('rank failed'))

    expect(await result).toBeNull()
    expect(await fetchSfdxHardis(inputs(), run.signal)).toBeNull()
    expect(fetch).toHaveBeenCalledTimes(1)
    expect(core.warning).not.toHaveBeenCalled()
  })
})

describe('the badge in the card and the text', () => {
  const VISIBLE = { ...fixtureInputs, showSfdxHardis: 'visible' }
  const card = (profile, options = VISIBLE) =>
    generateHtmlContent(prepareData(...profile), options, 'light')
  const text = (profile, fileFormat, options = VISIBLE) =>
    displayStats({ ...options, fileFormat }, prepareData(...profile))

  it('is drawn under the Agentblazer level', () => {
    const html = card(trainedProfile(), {
      ...VISIBLE,
      showAgentblazer: 'visible'
    })

    expect(html).toContain(`<span>${NAME}</span>`)
    expect(html.indexOf('Agentblazer Innovator')).toBeLessThan(
      html.indexOf(NAME)
    )
    expect(html.indexOf(NAME)).toBeLessThan(
      html.indexOf('class="card-content"')
    )
  })

  it('has its own line in the text', async () => {
    expect(await text(trainedProfile(), 'md')).toContain(
      ` Training badge: ${NAME}  \n`
    )
    expect(await text(trainedProfile(), 'html')).toContain(
      `<li>Training badge: ${NAME}</li>`
    )
  })

  it('changes nothing when it is hidden or missing', async () => {
    const hidden = { ...fixtureInputs, showSfdxHardis: 'hidden' }
    expect(card(trainedProfile(), hidden)).toBe(
      card(climbingProfile(), fixtureInputs)
    )
    expect(card(fullProfile())).toBe(card(fullProfile(), fixtureInputs))
    expect(await text(trainedProfile(), 'md', hidden)).toBe(
      await text(climbingProfile(), 'md', fixtureInputs)
    )
    expect(await text(fullProfile(), 'html')).toBe(
      await text(fullProfile(), 'html', fixtureInputs)
    )
  })

  it('is neither a certification nor in the stats output', () => {
    const trained = prepareData(...trainedProfile())
    const other = prepareData(...climbingProfile())

    expect(trained.nbCertifs).toBe(other.nbCertifs)
    expect(toStatsOutput('user', trained)).toStrictEqual(
      toStatsOutput('user', other)
    )
  })

  it('escapes its name, and has no image when it could not be read', () => {
    const profile = trainedProfile()
    Object.assign(profile[7].sfdxHardis, { name: '<b>x</b>', imageUrl: null })

    const html = card(profile)

    expect(html).toContain(
      '<div class="agentblazer"><span>&lt;b&gt;x&lt;/b&gt;</span></div>'
    )
  })
})
