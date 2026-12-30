import fs from 'fs'
import os from 'os'
import path from 'path'
import { setTimeout as sleep } from 'timers/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  generateCard,
  isAllowedImageUrl,
  reloadBrokenIcons
} from '../src/cardGenerator.js'
import { generateHtmlContent } from '../src/card/html.js'
import { selectHtmlDisplay } from '../src/card/display.js'
import { makeLatestHtml } from '../src/card/latest.js'
import { ActionInputs } from '../src/actionInputs.js'
import { prepareData } from '../src/displayStats.js'
import { getSkillColorMap } from '../src/cardCss.js'
import { fixtureInputs, fullProfile } from './fixtures/trailhead.js'
import * as core from '@actions/core'
import puppeteer from 'puppeteer-core'
import { resolveBrowserPath } from '../src/browserPath.js'

// Mocking Puppeteer
vi.mock('puppeteer-core', () => ({
  default: {
    launch: vi.fn().mockResolvedValue({
      newPage: vi.fn().mockResolvedValue({
        setJavaScriptEnabled: vi.fn().mockResolvedValue(null),
        setRequestInterception: vi.fn().mockResolvedValue(null),
        on: vi.fn(),
        setViewport: vi.fn().mockResolvedValue(null),
        setContent: vi.fn().mockResolvedValue(null),
        screenshot: vi.fn().mockResolvedValue('image data'),
        $: vi.fn().mockResolvedValue({
          $$eval: vi.fn().mockResolvedValue([]),
          boundingBox: vi.fn().mockResolvedValue({ width: 840, height: 1500 }),
          screenshot: vi.fn().mockResolvedValue('element image data')
        })
        // ... other necessary mock implementations
      }),
      close: vi.fn().mockResolvedValue(null)
    })
  }
}))

// No real wait between two requests of an icon
vi.mock('timers/promises', () => ({ setTimeout: vi.fn() }))

// Mocking @actions/core
vi.mock('@actions/core')

// The browser path is resolved from the host, so pin it for these tests
vi.mock('../src/browserPath.js', () => ({
  resolveBrowserPath: vi.fn(() => '/usr/bin/chromium-browser')
}))

// Shaped like puppeteer's TimeoutError, which the mock does not export
function timeoutError(message) {
  const error = new Error(message)
  error.name = 'TimeoutError'
  return error
}

function mockBrowser(setContent) {
  const close = vi.fn().mockResolvedValue(null)
  const screenshot = vi.fn().mockResolvedValue('image')
  puppeteer.launch.mockResolvedValueOnce({
    newPage: vi.fn().mockResolvedValue({
      setJavaScriptEnabled: vi.fn().mockResolvedValue(null),
      setRequestInterception: vi.fn().mockResolvedValue(null),
      on: vi.fn(),
      setViewport: vi.fn().mockResolvedValue(null),
      setContent,
      $: vi.fn().mockResolvedValue({
        $$eval: vi.fn().mockResolvedValue([]),
        boundingBox: vi.fn().mockResolvedValue({ width: 840, height: 1500 }),
        screenshot
      })
    }),
    close
  })
  return { close, screenshot }
}

describe('cardGenerator Tests', () => {
  // Mocks
  const mockData = {
    rank: 'Triple Star Ranger',
    rankIcon:
      'https://res.cloudinary.com/trailhead/image/upload/public-trailhead/assets/images/ranks/triple-star-ranger.png',
    nbBadges: 481,
    badgeDetails: [
      {
        title: 'Quest For Data Literacy',
        iconUrl:
          'https://dfc-static-production.s3.amazonaws.com/resource/images/trailhead/badges/community/trailhead_community_quest_data_literacy.png'
      }
    ],
    lastBadge: 'Quest For Data Literacy',
    points: 185400,
    trails: 45,
    nbSuperBadges: 5,
    superBadgeDetails: [
      {
        title: 'Access Governance Superbadge Unit',
        iconUrl:
          'https://res.cloudinary.com/hy4kyit2a/f_auto,fl_lossy,q_70/learn/superbadges/superbadge_governing_access_sbu/476d05ca5f8e4373526963bf410cc2e0_badge.png',
        webUrl:
          'https://trailhead.salesforce.com/content/learn/superbadges/superbadge_governing_access_sbu'
      }
    ],
    lastSuperBadge: 'Access Governance Superbadge Unit',
    eventBadgeDetails: [
      {
        title: 'Become An Accessibility Champion Quest',
        type: 'EVENT',
        iconUrl:
          'https://dfc-static-production.s3.amazonaws.com/resource/images/trailhead/badges/community/trailhead_community_accessibilitychampion_quest2023.png'
      },
      {
        title: 'Data Cloud Quest',
        type: 'EVENT',
        iconUrl:
          'https://dfc-static-production.s3.amazonaws.com/resource/images/trailhead/badges/community/trailhead_community_datacloudquest_2023.png'
      }
    ],
    lastEventBadge: 'Become An Accessibility Champion Quest',
    nbCertifs: 1,
    certificationsDetails: [
      {
        title: 'Salesforce Certified Platform App Builder',
        dateCompleted: '2021-4-2',
        status: 'Active',
        iconUrl:
          'https://drm.file.force.com/servlet/servlet.ImageServer?id=0153k00000A5Mtl&oid=00DF0000000gZsu&lastMod=1617268490000'
      }
    ],
    lastCertif: 'Salesforce Certified Platform App Builder',
    skillPointsDetails: [
      { name: 'CRM', points: 30325 },
      { name: 'Chatter', points: 1250 }
    ],
    nbEarnedStamps: 1,
    lastEarnedStamp: 'Salesforce stamp',
    earnedStampsDetails: [
      {
        name: 'Salesforce stamp',
        kind: 'EVENT_IN_PERSON',
        eventLocation: 'San Francisco, CA',
        iconUrl:
          'https://res.cloudinary.com/hy4kyit2a/f_auto,q_85,w_200/trailblazer-stamps/dreamforce-2023.png',
        eventDate: '2023-09-12T07:00:00.000+0000'
      }
    ]
  }

  let mockInputs
  beforeEach(() => {
    mockInputs = {
      trailheadUsername: 'username',
      displayFile: 'dummyFile.txt',
      displayType: 'text',
      fileFormat: 'md',
      cardPath: './path/to/',
      showSkillNumber: 123,
      commit: false,
      showSkill: 'visible',
      showCertification: 'detail',
      showCertificationLatest: 'visible',
      showBadge: 'hidden',
      showBadgeLatest: 'visible',
      showSuperBadge: 'icon',
      showSuperBadgeLatest: 'visible',
      showEventBadge: 'number',
      showEventBadgeLatest: 'visible',
      showStamp: 'table',
      showStampLatest: 'visible'
    }
  })

  describe('generateCard function', () => {
    it('should correctly generate a card', async () => {
      const result = await generateCard(mockData, mockInputs, 'theme')

      // Assertions
      expect(result).toBe('path/to/TScard-theme.png')
      expect(puppeteer.launch).toHaveBeenCalled()
      // More assertions to verify correct function behavior
    })

    it('should work when no data', async () => {
      const result = await generateCard({}, mockInputs, undefined)

      // Assertions
      expect(result).toBe('path/to/TScard-undefined.png')
      expect(puppeteer.launch).toHaveBeenCalled()
      // More assertions to verify correct function behavior
    })

    it.each([
      ['setContent fails', { setContent: 'Target closed' }],
      ['the card element is missing', { card: null }]
    ])('closes the browser when %s', async (_label, failure) => {
      const close = vi.fn().mockResolvedValue(null)
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi.fn().mockResolvedValue({
          setJavaScriptEnabled: vi.fn().mockResolvedValue(null),
          setRequestInterception: vi.fn().mockResolvedValue(null),
          on: vi.fn(),
          setViewport: vi.fn().mockResolvedValue(null),
          setContent: failure.setContent
            ? vi.fn().mockRejectedValue(new Error(failure.setContent))
            : vi.fn().mockResolvedValue(null),
          $: vi.fn().mockResolvedValue(failure.card)
        }),
        close
      })

      await expect(generateCard(mockData, mockInputs, 'light')).rejects.toThrow(
        failure.setContent || '.card not found in the card HTML'
      )
      expect(close).toHaveBeenCalledTimes(1)
    })

    it('disables JavaScript before loading the card', async () => {
      const calls = []
      const track = name =>
        vi.fn().mockImplementation(async () => {
          calls.push(name)
        })
      const setJavaScriptEnabled = track('disableJs')
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi.fn().mockResolvedValue({
          setJavaScriptEnabled,
          setRequestInterception: track('intercept'),
          on: vi.fn(),
          setViewport: vi.fn().mockResolvedValue(null),
          setContent: track('setContent'),
          $: vi.fn().mockResolvedValue({
            $$eval: vi.fn().mockResolvedValue([]),
            boundingBox: vi
              .fn()
              .mockResolvedValue({ width: 840, height: 1500 }),
            screenshot: vi.fn().mockResolvedValue('image')
          })
        }),
        close: vi.fn().mockResolvedValue(null)
      })

      await generateCard(mockData, mockInputs, 'light')

      expect(setJavaScriptEnabled).toHaveBeenCalledWith(false)
      expect(calls).toEqual(['disableJs', 'intercept', 'setContent'])
    })

    it('draws a generative background at the height of the card', async () => {
      const calls = []
      const track = (name, result = null) =>
        vi.fn().mockImplementation(async () => {
          calls.push(name)
          return result
        })
      const $eval = track('art')
      const screenshot = track('screenshot')
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi.fn().mockResolvedValue({
          setJavaScriptEnabled: vi.fn(),
          setRequestInterception: vi.fn(),
          on: vi.fn(),
          setViewport: track('viewport'),
          setContent: track('setContent'),
          waitForNetworkIdle: track('idle'),
          $eval,
          $: vi.fn().mockResolvedValue({
            $$eval: vi.fn().mockResolvedValue([]),
            boundingBox: track('measure', { width: 840, height: 1234.5 }),
            screenshot
          })
        }),
        close: vi.fn()
      })

      const inputs = { ...fixtureInputs, cardBackground: 'mountains' }
      await generateCard(prepareData(...fullProfile()), inputs, 'light')

      expect(calls).toEqual([
        'setContent',
        'viewport',
        'measure',
        'measure',
        'art',
        'idle',
        'screenshot'
      ])
      const [selector, fill, css] = $eval.mock.calls[0]
      expect(selector).toBe('#card-art')
      expect(css).toContain("width='840' height='1235'")
      const style = {
        ownerDocument: { body: { getBoundingClientRect: vi.fn() } }
      }
      fill(style, css)
      expect(style.textContent).toBe(css)
    })

    it('writes an SVG card, without a screenshot or a resolution', async () => {
      const cardPath = fs.mkdtempSync(path.join(os.tmpdir(), 'th-svg-'))
      const setViewport = vi.fn()
      const setContent = vi.fn()
      const screenshot = vi.fn()
      const page = {
        setJavaScriptEnabled: vi.fn(),
        setRequestInterception: vi.fn(),
        on: vi.fn(),
        setViewport,
        setContent,
        $: vi.fn().mockResolvedValue({
          $$eval: vi.fn().mockResolvedValue([]),
          evaluate: vi
            .fn()
            .mockResolvedValueOnce({ icons: [], glows: [] })
            .mockResolvedValueOnce('<svg/>'),
          screenshot
        })
      }
      const encoder = {
        evaluate: vi.fn().mockResolvedValue(true),
        close: vi.fn()
      }
      const close = vi.fn()
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi
          .fn()
          .mockResolvedValueOnce(page)
          .mockResolvedValueOnce(encoder),
        close
      })

      try {
        const file = await generateCard(
          mockData,
          {
            ...mockInputs,
            cardPath,
            cardFormat: 'svg',
            cardResolution: 'xhigh'
          },
          'dark'
        )
        expect(file).toBe(path.join(cardPath, 'TScard-dark.svg'))
        expect(fs.readFileSync(file, 'utf8')).toBe('<svg/>')
      } finally {
        fs.rmSync(cardPath, { recursive: true, force: true })
      }
      expect(setContent.mock.calls[0][0]).toMatch(/^<!DOCTYPE html>/)
      expect(page.setJavaScriptEnabled).toHaveBeenCalledWith(false)
      expect(setViewport).toHaveBeenCalledTimes(1)
      expect(screenshot).not.toHaveBeenCalled()
      expect(close).toHaveBeenCalledTimes(1)
    })

    describe('card-resolution', () => {
      const viewports = async (cardResolution, height) => {
        const setViewport = vi.fn().mockResolvedValue(null)
        puppeteer.launch.mockResolvedValueOnce({
          newPage: vi.fn().mockResolvedValue({
            setJavaScriptEnabled: vi.fn(),
            setRequestInterception: vi.fn(),
            on: vi.fn(),
            setViewport,
            setContent: vi.fn(),
            $: vi.fn().mockResolvedValue({
              $$eval: vi.fn().mockResolvedValue([]),
              boundingBox: vi.fn().mockResolvedValue({ width: 840, height }),
              screenshot: vi.fn()
            })
          }),
          close: vi.fn()
        })
        core.warning.mockClear()
        await generateCard(mockData, { ...mockInputs, cardResolution }, 'light')
        const [first, ...others] = setViewport.mock.calls.flat()
        expect(first).toEqual({ width: 1000, height: 10000 })
        return others
      }

      it.each([
        ['high', 1500.2, 2],
        ['high', 6000, 2],
        ['xhigh', 1500.2, 3],
        ['xhigh', 4000, 3]
      ])('draws %s, %d px high', async (resolution, height, scale) => {
        expect(await viewports(resolution, height)).toEqual([
          {
            width: 1000,
            height: Math.ceil(height) + 100,
            deviceScaleFactor: scale
          }
        ])
        expect(core.warning).not.toHaveBeenCalled()
      })

      it('lowers the resolution of a tall card, with a warning', async () => {
        const [viewport] = await viewports('xhigh', 4001)
        expect(viewport.deviceScaleFactor).toBe(2)
        expect(core.warning).toHaveBeenCalledWith(
          expect.stringContaining('card-resolution: xhigh is lowered to 2x')
        )
        for (const resolution of ['high', 'xhigh']) {
          expect(await viewports(resolution, 6001)).toEqual([])
          expect(core.warning).toHaveBeenCalledTimes(1)
        }
      })

      it('fits the window to a card that is taller', async () => {
        expect(await viewports('standard', 10000)).toEqual([])
        expect(await viewports('standard', 10000.2)).toEqual([
          { width: 1000, height: 10001 }
        ])
        expect(await viewports('standard', 16384)).toEqual([
          { width: 1000, height: 16384 }
        ])
        expect(core.warning).not.toHaveBeenCalled()
      })

      it('warns about a card too tall to be captured', async () => {
        expect(await viewports('standard', 16385)).toEqual([
          { width: 1000, height: 16385 }
        ])
        expect(core.warning).toHaveBeenCalledWith(
          expect.stringContaining('The card is 16385 px high')
        )
      })

      it.each(['standard', undefined])(
        'changes nothing for %s',
        async value => {
          expect(await viewports(value, 1500)).toEqual([])
          expect(core.warning).not.toHaveBeenCalled()
        }
      )
    })

    it('only lets allowed images through', async () => {
      const on = vi.fn()
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi.fn().mockResolvedValue({
          setJavaScriptEnabled: vi.fn().mockResolvedValue(null),
          setRequestInterception: vi.fn().mockResolvedValue(null),
          on,
          setViewport: vi.fn().mockResolvedValue(null),
          setContent: vi.fn().mockResolvedValue(null),
          $: vi.fn().mockResolvedValue({
            $$eval: vi.fn().mockResolvedValue([]),
            boundingBox: vi
              .fn()
              .mockResolvedValue({ width: 840, height: 1500 }),
            screenshot: vi.fn().mockResolvedValue('image')
          })
        }),
        close: vi.fn().mockResolvedValue(null)
      })
      await generateCard(mockData, mockInputs, 'light')
      const handler = on.mock.calls.find(([event]) => event === 'request')[1]
      const request = (type, url) => ({
        resourceType: () => type,
        url: () => url,
        continue: vi.fn().mockResolvedValue(null),
        abort: vi.fn().mockResolvedValue(null)
      })

      const image = request('image', 'https://res.cloudinary.com/a.png')
      const internal = request('image', 'http://169.254.169.254/latest')
      const frame = request('document', 'https://res.cloudinary.com/a.html')
      for (const item of [image, internal, frame]) handler(item)

      expect(image.continue).toHaveBeenCalledTimes(1)
      expect(image.abort).not.toHaveBeenCalled()
      expect(internal.abort).toHaveBeenCalledTimes(1)
      expect(frame.abort).toHaveBeenCalledTimes(1)
      expect(core.warning).toHaveBeenCalledWith(
        'Card request blocked: 169.254.169.254'
      )

      // A bad URL is blocked, and a request that can no longer be aborted
      // (page closed) must not become an unhandled rejection.
      core.warning.mockClear()
      const invalid = request('image', 'not a url')
      invalid.abort.mockRejectedValue(new Error('page closed'))
      handler(invalid)
      handler(request('image', 'also not a url'))
      await new Promise(setImmediate)

      expect(core.warning).toHaveBeenCalledTimes(1)
      expect(core.warning).toHaveBeenCalledWith(
        'Card request blocked: invalid URL'
      )
      expect(core.debug).toHaveBeenCalledWith('Card request: page closed')
    })

    it('retries the Chromium launch once with a 90 s timeout', async () => {
      puppeteer.launch.mockClear()
      puppeteer.launch.mockRejectedValueOnce(
        new Error('Timed out after 90000 ms while waiting for the WS endpoint')
      )

      const result = await generateCard(mockData, mockInputs, 'light')

      expect(result).toBe('path/to/TScard-light.png')
      expect(puppeteer.launch).toHaveBeenCalledTimes(2)
      expect(puppeteer.launch).toHaveBeenLastCalledWith(
        expect.objectContaining({ timeout: 90000 })
      )
      expect(core.warning).toHaveBeenCalledWith(
        expect.stringContaining('retrying once')
      )
    })

    it('launches the resolved browser with the sandbox flags', async () => {
      puppeteer.launch.mockClear()
      resolveBrowserPath.mockReturnValueOnce('/opt/chrome/chrome')

      await generateCard(mockData, mockInputs, 'light')

      expect(puppeteer.launch).toHaveBeenCalledWith({
        executablePath: '/opt/chrome/chrome',
        args: ['--no-sandbox', '--disable-setuid-sandbox'],
        timeout: 90000
      })
    })

    it('fails without launching when no browser is found', async () => {
      puppeteer.launch.mockClear()
      resolveBrowserPath.mockImplementationOnce(() => {
        throw new Error('No Chrome or Chromium found to render the card.')
      })

      await expect(generateCard(mockData, mockInputs, 'light')).rejects.toThrow(
        'No Chrome or Chromium found'
      )
      expect(puppeteer.launch).not.toHaveBeenCalled()
    })

    it('retries a timed-out card render once on the same page', async () => {
      core.warning.mockClear()
      const setContent = vi
        .fn()
        .mockRejectedValueOnce(
          timeoutError('Navigation timeout of 90000 ms exceeded')
        )
        .mockResolvedValueOnce(null)
      const { close, screenshot } = mockBrowser(setContent)

      const result = await generateCard(mockData, mockInputs, 'light')

      expect(result).toBe('path/to/TScard-light.png')
      expect(setContent).toHaveBeenCalledTimes(2)
      expect(setContent).toHaveBeenLastCalledWith(expect.any(String), {
        waitUntil: 'networkidle0',
        timeout: 90000
      })
      expect(screenshot).toHaveBeenCalledTimes(1)
      expect(close).toHaveBeenCalledTimes(1)
      expect(core.warning).toHaveBeenCalledWith(
        'Card render timed out, retrying once: Navigation timeout of 90000 ms exceeded'
      )
    })

    it('goes on when the card render times out twice', async () => {
      core.warning.mockClear()
      const setContent = vi
        .fn()
        .mockRejectedValue(timeoutError('Navigation timeout of 90000 ms'))
      const evaluate = vi.fn()
      const screenshot = vi.fn()
      puppeteer.launch.mockResolvedValueOnce({
        newPage: vi.fn().mockResolvedValue({
          setJavaScriptEnabled: vi.fn(),
          setRequestInterception: vi.fn(),
          on: vi.fn(),
          setViewport: vi.fn(),
          setContent,
          evaluate,
          $: vi.fn().mockResolvedValue({
            $$eval: vi.fn().mockResolvedValue([]),
            boundingBox: vi
              .fn()
              .mockResolvedValue({ width: 840, height: 1500 }),
            screenshot
          })
        }),
        close: vi.fn()
      })

      await generateCard(mockData, mockInputs, 'light')

      expect(setContent).toHaveBeenCalledTimes(2)
      // What is still loading is stopped before the icons are counted.
      expect(evaluate).toHaveBeenCalledTimes(1)
      const stop = vi.fn()
      vi.stubGlobal('window', { stop })
      evaluate.mock.calls[0][0]()
      vi.unstubAllGlobals()
      expect(stop).toHaveBeenCalledTimes(1)
      expect(screenshot).toHaveBeenCalledTimes(1)
      expect(core.warning).toHaveBeenCalledWith(
        'Card render timed out again, going on without what did not load: Navigation timeout of 90000 ms'
      )
    })

    it('fails when the retry of a timed-out render fails otherwise', async () => {
      const setContent = vi
        .fn()
        .mockRejectedValueOnce(timeoutError('90000 ms'))
        .mockRejectedValueOnce(new Error('Target closed'))
      const { close, screenshot } = mockBrowser(setContent)

      await expect(generateCard(mockData, mockInputs, 'light')).rejects.toThrow(
        'Target closed'
      )
      expect(screenshot).not.toHaveBeenCalled()
      expect(close).toHaveBeenCalledTimes(1)
    })

    describe('icons that fail to load', () => {
      const ICON = 'https://res.cloudinary.com/a.png'
      const OTHER = 'https://res.cloudinary.com/b.png'
      const BLOCKED = 'https://example.com/c.png'

      // The real functions run on these icons. `loads(src, count)` tells whether
      // the request number `count` of an icon works.
      function fakeCard(sources, loads) {
        const requests = {}
        const icons = sources.map(source => ({
          naturalWidth: 0,
          complete: true,
          removeAttribute: vi.fn(),
          get src() {
            return source
          },
          set src(value) {
            requests[value] = (requests[value] ?? 0) + 1
            this.naturalWidth = loads(value, requests[value]) ? 64 : 0
          }
        }))
        const page = { evaluate: vi.fn() }
        const card = {
          $$eval: vi.fn(async (_, run, ...args) => run(icons, ...args))
        }
        return { page, card, icons, requests }
      }

      beforeEach(() => {
        core.warning.mockClear()
        sleep.mockReset()
      })

      // The waits before a new try, without the polls of the icons.
      const delays = () =>
        sleep.mock.calls.flat().filter(delay => delay !== 250)

      it('waits for nothing when every icon loaded', async () => {
        const { page, card, icons } = fakeCard([ICON, ''], () => true)
        icons[0].naturalWidth = 64
        await reloadBrokenIcons(page, card)

        expect(sleep).not.toHaveBeenCalled()
        expect(core.warning).not.toHaveBeenCalled()
      })

      it('asks again for the broken ones only', async () => {
        const { page, card, icons, requests } = fakeCard(
          [ICON, OTHER, ICON],
          () => true
        )
        icons[1].naturalWidth = 64
        await reloadBrokenIcons(page, card)

        expect(requests).toEqual({ [ICON]: 2 })
        expect(delays()).toEqual([1000])
        expect(core.warning).not.toHaveBeenCalled()
      })

      it('stops after two tries, with a warning', async () => {
        const { page, card, requests } = fakeCard(
          [ICON, OTHER, OTHER],
          source => source === ICON
        )
        await reloadBrokenIcons(page, card)

        expect(requests).toEqual({ [ICON]: 1, [OTHER]: 4 })
        expect(delays()).toEqual([1000, 3000])
        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 1'
        )
      })

      it('does not ask again for a blocked image', async () => {
        const { page, card, requests } = fakeCard([BLOCKED], () => true)
        await reloadBrokenIcons(page, card)

        expect(requests).toEqual({})
        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 1'
        )
      })

      const icons = count =>
        Array.from({ length: count }, (_, i) => `${ICON}?${i}`)
      // The first `count` icons work.
      const first = count => source => Number(source.split('?')[1]) < count

      it.each([
        [2, 2],
        [3, 4],
        [3, 5]
      ])('throws when %d icons of %d are missing', async (lost, total) => {
        const { page, card } = fakeCard(icons(total), first(total - lost))

        await expect(reloadBrokenIcons(page, card)).rejects.toThrow(
          `Card icons that did not load: ${lost} of ${total}. The card was not updated, run the workflow again later`
        )
        expect(core.warning).not.toHaveBeenCalled()
      })

      it.each([
        [1, 1],
        [2, 4],
        [3, 6]
      ])('only warns when %d icons of %d are missing', async (lost, total) => {
        const { page, card } = fakeCard(icons(total), first(total - lost))

        await reloadBrokenIcons(page, card)

        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          `Card icons that did not load: ${lost}`
        )
      })

      it('counts each address once, and no inline image', async () => {
        const inline = ['a', 'b', 'c'].map(name => `data:image/png,${name}`)
        const down = fakeCard([...inline, ICON, OTHER], () => false)
        down.icons.slice(0, 3).forEach(icon => (icon.naturalWidth = 64))
        await expect(reloadBrokenIcons(down.page, down.card)).rejects.toThrow(
          '2 of 2'
        )

        // Two of the six images, but one address of the three.
        const repeated = fakeCard(
          [ICON, ICON, OTHER, `${OTHER}?2`],
          source => source !== ICON
        )
        await reloadBrokenIcons(repeated.page, repeated.card)
        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 1'
        )
      })

      it('leaves blocked addresses out of the outage count', async () => {
        const blocked = [1, 2, 3].map(i => `${BLOCKED}?${i}`)

        // Three of the four are missing, but only one that could load.
        const one = fakeCard([...blocked.slice(0, 2), ICON], () => false)
        await reloadBrokenIcons(one.page, one.card)
        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 3'
        )

        const down = fakeCard([...blocked, ICON, OTHER], () => false)
        await expect(reloadBrokenIcons(down.page, down.card)).rejects.toThrow(
          'Card icons that did not load: 2 of 2.'
        )
      })

      it('waits for a slow icon instead of asking for it again', async () => {
        const { page, card, icons } = fakeCard([ICON], () => false)
        let asked = 0
        Object.defineProperty(icons[0], 'src', {
          get: () => ICON,
          set() {
            asked++
            icons[0].complete = false
          }
        })
        // The body comes a few polls after the start of the response.
        let polls = 0
        sleep.mockImplementation(async delay => {
          if (delay !== 250 || ++polls < 8) return
          Object.assign(icons[0], { complete: true, naturalWidth: 64 })
        })

        await reloadBrokenIcons(page, card)

        expect(asked).toBe(1)
        expect(page.evaluate).not.toHaveBeenCalled()
        expect(core.warning).not.toHaveBeenCalled()
      })

      it('counts a half-loaded icon as missing, and does not draw it', async () => {
        const { page, card, icons } = fakeCard([ICON, OTHER], () => false)
        for (const icon of icons) {
          icon.naturalWidth = 64
          icon.complete = true
          icon.removeAttribute = vi.fn()
        }
        Object.assign(icons[0], { complete: false })
        // Asking again does not give it a size: it keeps the one it has.
        Object.defineProperty(icons[0], 'src', { get: () => ICON, set() {} })

        await reloadBrokenIcons(page, card)

        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 1'
        )
        expect(icons[0].removeAttribute).toHaveBeenCalledExactlyOnceWith('src')
        expect(icons[1].removeAttribute).not.toHaveBeenCalled()
      })

      it('stops an icon that never ends, after 30 s', async () => {
        const { page, card, icons } = fakeCard([ICON], () => false)
        icons[0].complete = false

        await reloadBrokenIcons(page, card)

        expect(core.warning).toHaveBeenCalledExactlyOnceWith(
          'Card icons that did not load: 1'
        )
        // The requests still open are stopped, after each try.
        expect(page.evaluate).toHaveBeenCalledTimes(2)
        expect(sleep.mock.calls.flat().filter(d => d === 250)).toHaveLength(240)
      })
    })

    it('screenshots the card without the page background', async () => {
      const { screenshot } = mockBrowser(vi.fn().mockResolvedValue(null))

      await generateCard(mockData, mockInputs, 'dark')

      // Transparent PNG corners outside the card's border-radius
      expect(screenshot).toHaveBeenCalledWith({
        path: 'path/to/TScard-dark.png',
        type: 'png',
        omitBackground: true,
        scrollIntoView: false
      })
    })

    it('does not retry a card render that fails for another reason', async () => {
      core.warning.mockClear()
      const setContent = vi
        .fn()
        .mockRejectedValue(new Error('net::ERR_ABORTED'))
      const { close, screenshot } = mockBrowser(setContent)

      await expect(generateCard(mockData, mockInputs, 'light')).rejects.toThrow(
        'net::ERR_ABORTED'
      )
      expect(setContent).toHaveBeenCalledTimes(1)
      expect(screenshot).not.toHaveBeenCalled()
      expect(close).toHaveBeenCalledTimes(1)
      expect(core.warning).not.toHaveBeenCalled()
    })
  })

  // Tests for helper functions
  describe('cardGenerator Utility Function Tests', () => {
    describe('generateHtmlContent function', () => {
      it('should correctly generate HTML content', () => {
        const result = generateHtmlContent(mockData, mockInputs, 'light')

        expect(result).toContain('<html>')
        expect(result).toContain('<h1>Triple Star Ranger</h1>')
        expect(result).toContain('Salesforce Certified Platform App Builder')
      })

      it('should escape every Trailhead value in the card', () => {
        const evil = '"><img src=x onerror=alert(1)>&'
        const safe = '&quot;&gt;&lt;img src=x onerror=alert(1)&gt;&amp;'
        const detail = { title: evil, status: evil, kind: evil, iconUrl: evil }
        const data = {
          ...mockData,
          rank: evil,
          rankIcon: evil,
          nbBadges: evil,
          points: evil,
          trails: evil,
          lastBadge: evil,
          lastEarnedStamp: evil,
          skillPointsDetails: [{ name: evil, points: evil }],
          certificationsDetails: [detail],
          badgeDetails: [detail],
          superBadgeDetails: [detail],
          eventBadgeDetails: [detail],
          earnedStampsDetails: [detail]
        }

        for (const display of ['icon', 'table', 'detail']) {
          const result = generateHtmlContent(
            data,
            {
              ...mockInputs,
              showCertification: display,
              showBadge: display,
              showSuperBadge: display,
              showEventBadge: display,
              showStamp: display
            },
            'light'
          )

          expect(result).not.toContain('<img src=x')
          expect(result).not.toContain('"><img')
          expect(result).toContain(`<h1>${safe}</h1>`)
          expect(result).toContain(`<p>Last Stamp: ${safe}</p>`)
        }
      })
    })

    describe('isAllowedImageUrl function', () => {
      it.each([
        'https://res.cloudinary.com/hy4kyit2a/badge.png',
        'https://dfc-static-production.s3.amazonaws.com/a.png',
        'https://dfc-static-production.s3.us-east-1.amazonaws.com/a.png',
        'https://developer.salesforce.com/a.png',
        'https://drm.my.salesforce.com/a.png',
        'https://drm.file.force.com/servlet/servlet.ImageServer?id=1&oid=2',
        'https://cdn.prod.website-files.com/67d18d987a52ccd810a5b040/logo.svg',
        'data:image/svg+xml,%3Csvg%3E%3C/svg%3E'
      ])('should allow %s', url => {
        expect(isAllowedImageUrl(url)).toBe(true)
      })

      it.each([
        'http://res.cloudinary.com/a.png',
        'https://res.cloudinary.com:8443/a.png',
        'https://evil.example/a.png',
        'https://res.cloudinary.com.evil.example/a.png',
        'https://evilsalesforce.com/a.png',
        'https://res.cloudinary.com@evil.example/a.png',
        'https://other-bucket.s3.amazonaws.com/a.png',
        'https://website-files.com/a.png',
        'https://cdn.prod.website-files.com.evil.example/a.png',
        'http://169.254.169.254/latest/meta-data',
        'http://127.0.0.1/a.png',
        'file:///etc/passwd',
        'data:text/html,<script>1</script>',
        'not a url'
      ])('should block %s', url => {
        expect(isAllowedImageUrl(url)).toBe(false)
      })
    })

    describe('selectHtmlDisplay function', () => {
      it('should correctly generate HTML content for detail display', () => {
        const result = selectHtmlDisplay(
          'detail',
          mockData.certificationsDetails,
          'Certification'
        )

        expect(result).toContain('<h2>1 Certification:</h2>')
        expect(result).toContain('Salesforce Certified Platform App Builder')
      })

      it('should correctly generate HTML content for icon display', () => {
        const result = selectHtmlDisplay(
          'icon',
          mockData.superBadgeDetails,
          'Super Badge'
        )

        expect(result).toContain('<h2>1 Super Badge:</h2>')
        expect(result).toContain('Access Governance Superbadge Unit')
      })

      it('should correctly generate HTML content for number display', () => {
        const result = selectHtmlDisplay(
          'number',
          mockData.eventBadgeDetails,
          'Event Badge'
        )

        expect(result).toContain('<h2>2 Event Badges</h2>')
      })

      it('should correctly generate HTML content for table display', () => {
        const result = selectHtmlDisplay(
          'table',
          mockData.earnedStampsDetails,
          'Stamp'
        )

        expect(result).toContain('<h2>1 Stamp:</h2>')
        expect(result).toContain('dreamforce-2023.png')
      })

      it('should return empty string for hidden display', () => {
        const result = selectHtmlDisplay(
          'hidden',
          mockData.certificationsDetails,
          'Certification'
        )

        expect(result).toBe('')
      })

      it('should return empty string for invalid display', () => {
        const result = selectHtmlDisplay('invalid', [], 'Certifications')

        expect(result).toBe('')
      })
    })

    describe('makeLatestHtml function', () => {
      it('should correctly generate HTML content for latest stats', () => {
        const result = makeLatestHtml(
          'Last Certification',
          mockData.lastCertif,
          'visible'
        )

        expect(result).toContain('<p>Last Certification:')
        expect(result).toContain('Salesforce Certified Platform App Builder')
      })

      it('should return empty string for hidden display', () => {
        const result = makeLatestHtml(
          'Last Certification',
          mockData.lastCertif,
          'hidden'
        )

        expect(result).toBe('')
      })
    })
  })

  // Snapshot tests for HTML/CSS output
  describe('Snapshot testing', () => {
    it('should match the snapshot', async () => {
      const htmlContent = generateHtmlContent(mockData, mockInputs, 'light')

      expect(htmlContent).toMatchSnapshot()
    })
  })

  // Integration tests
  describe('Integration testing', () => {
    it('should give the card CSS a # for custom skill colors set without it', () => {
      const actionInputs = {
        'trailhead-username': 'username',
        'display-file': 'README.md',
        'display-type': 'card',
        'file-format': 'md',
        'card-path': 'images',
        'show-skill-number': '5',
        'show-skill-theme': 'default',
        'show-skill-custom-color-high': 'FF0000',
        'show-skill-custom-color-medium': '00FF00',
        'show-skill-custom-color-low': '#0000FF',
        'commit-message': 'Update Trailhead Stats in {file}',
        'dark-style': 'dimmed',
        'card-background': 'theme',
        'card-glow': 'hidden',
        'card-format': 'png',
        'card-resolution': 'standard',
        'card-link': 'profile',
        'card-layout': 'full',
        'show-counter': 'hidden',
        'card-style': 'classic',
        'show-mvp': 'visible',
        'show-agentblazer': 'hidden',
        'show-sfdx-hardis': 'hidden',
        'show-next-rank': 'hidden',
        'show-skill': 'visible',
        'show-certification': 'detail',
        'show-certification-latest': 'visible',
        'show-certification-maintenance': 'hidden',
        'certification-expired': 'visible',
        'certification-retired': 'visible',
        'certification-sort': 'default',
        'show-badge': 'number',
        'show-badge-latest': 'visible',
        'show-superbadge': 'icon',
        'show-superbadge-latest': 'visible',
        'show-event-badge': 'detail',
        'show-event-badge-latest': 'visible',
        'show-stamp': 'table',
        'show-stamp-latest': 'visible',
        'show-stamp-group': 'none'
      }
      core.getInput.mockImplementation(name => actionInputs[name] ?? '')
      core.getBooleanInput.mockReturnValue(false)

      const inputs = new ActionInputs()
      const html = generateHtmlContent(mockData, inputs, 'light')

      const skillColors = [
        ...html.matchAll(
          /class="skill-bar" style="[^"]*background-color: ([^;]+);/g
        )
      ].map(match => match[1])
      expect(skillColors.length).toBeGreaterThan(0)
      for (const color of skillColors) {
        expect(['#FF0000', '#00FF00', '#0000FF']).toContain(color)
      }
      expect(html).not.toMatch(/background-color: (FF0000|00FF00);/)
    })
  })
})

// A bar width or color computed over a zero point range used to render
// `width: NaNpx`: one skill shown, or every shown skill with equal points.
describe('skill bars with a zero point range', () => {
  const withSkills = earnedSkills =>
    fullProfile().map(response =>
      response?.data?.profile?.earnedSkills
        ? { data: { profile: { earnedSkills } } }
        : response
    )

  async function renderBars(profile, inputOverrides = {}) {
    const inputs = { ...fixtureInputs, ...inputOverrides }
    const data = prepareData(...profile)
    const html = generateHtmlContent(data, inputs, 'light')
    const bars = [
      ...html.matchAll(
        /class="skill-bar" style="width: ([^;]*)px; background-color: ([^;]+);/g
      )
    ].map(([, width, color]) => ({ width: Number(width), color }))
    return { html, bars }
  }

  const high = getSkillColorMap('light', fixtureInputs).get('high')

  it('draws one full-width bar for show-skill-number 1', async () => {
    const { html, bars } = await renderBars(fullProfile(), {
      showSkillNumber: 1
    })
    expect(html).not.toContain('NaN')
    expect(bars).toEqual([{ width: 800, color: high }])
  })

  it('draws one full-width bar for a profile with a single skill', async () => {
    const { html, bars } = await renderBars(
      withSkills([{ skill: { name: 'Apex' }, earnedPointsSum: 12000 }])
    )
    expect(html).not.toContain('NaN')
    expect(bars).toEqual([{ width: 800, color: high }])
  })

  it('counts the drawn skills in the title, not show-skill-number', async () => {
    const { html } = await renderBars(fullProfile(), { showSkillNumber: 5 })
    expect(html).toContain('<h2>Top 3 Skills')
  })

  it('has a singular title for a single skill', async () => {
    const { html } = await renderBars(
      withSkills([{ skill: { name: 'Apex' }, earnedPointsSum: 12000 }])
    )
    expect(html).toMatch(/<h2>Top 1 Skill:?<\/h2>/)
  })

  it.each([
    ['a profile without a skill', withSkills([]), 5],
    ['show-skill-number 0', fullProfile(), 0],
    ['a negative show-skill-number', fullProfile(), -1]
  ])('has no skills section for %s', async (_, profile, showSkillNumber) => {
    const { html, bars } = await renderBars(profile, { showSkillNumber })
    expect(bars).toEqual([])
    expect(html).not.toContain('class="skills-bar-chart"')
    expect(html).not.toMatch(/<h2>Top [^<]*Skill/)
  })

  it('draws equal full-width bars when every skill has the same points', async () => {
    const { html, bars } = await renderBars(
      withSkills(
        ['Apex', 'Flow', 'Security'].map(name => ({
          skill: { name },
          earnedPointsSum: 12000
        }))
      )
    )
    expect(html).not.toContain('NaN')
    expect(bars).toEqual(Array(3).fill({ width: 800, color: high }))
  })

  it('keeps the log scale between 200 and 800 when skills differ', async () => {
    const { bars } = await renderBars(fullProfile())
    expect(bars.map(bar => bar.width)).toEqual([800, expect.any(Number), 200])
    expect(bars[1].width).toBeGreaterThan(200)
    expect(bars[1].width).toBeLessThan(800)
  })

  it('treats a skill with 0 points as the smallest bar', async () => {
    const { html, bars } = await renderBars(
      withSkills([
        { skill: { name: 'Apex' }, earnedPointsSum: 12000 },
        { skill: { name: 'Flow' }, earnedPointsSum: 0 }
      ])
    )
    expect(html).not.toContain('NaN')
    expect(bars.map(bar => bar.width)).toEqual([800, 200])
  })
})
