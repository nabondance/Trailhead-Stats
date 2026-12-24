/**
 * run() with the real fetchers over a mocked fetch: the first failure cancels
 * the other fetches, which stop quietly, and it is the error reported.
 */
import { afterAll, beforeEach, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import * as updateFile from '../src/updateFile.js'
import { retryConfig } from '../src/getStats.js'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import * as main from '../src/main.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))
vi.mock('../src/updateFile.js', async importOriginal => ({
  ...(await importOriginal()),
  updateStatsOnFile: vi.fn(),
  pushUpdatedFile: vi.fn()
}))

const MOBILE = 'https://mobile.api.trailhead.com/graphql'

const defaults = Object.fromEntries(
  [...readActionInputs()].map(([name, spec]) => [name, spec.default])
)

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' }
  })

const realFetch = global.fetch
const realDelays = retryConfig.delaysMs
afterAll(() => {
  global.fetch = realFetch
  retryConfig.delaysMs = realDelays
})

beforeEach(() => {
  vi.clearAllMocks()
  const values = {
    ...defaults,
    'trailhead-username': 'thUsername',
    token: 'gh-token'
  }
  core.getInput.mockImplementation(name => values[name] ?? '')
  core.getBooleanInput.mockImplementation(name => values[name] === 'true')
  // Long enough that the test would time out if a wait were not cut short.
  retryConfig.delaysMs = [60000, 60000]
})

it('cancels the other fetches on the first failure and reports it', async () => {
  // The first request (rank) never answers on its own, like a slow one still
  // in flight. The other profile requests fail with a retryable 503, so those
  // three fetches sit in a retry wait. Stamps fails for good once they all do.
  let failStamps
  const stampsFailed = new Promise(resolve => {
    failStamps = resolve
  })
  global.fetch = vi.fn(async (url, { signal }) => {
    if (global.fetch.mock.calls.length === 1) {
      return new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason))
      })
    }
    if (url === MOBILE) {
      await stampsFailed
      return json({ message: 'gone' }, 404)
    }
    return json({ message: 'unavailable' }, 503)
  })
  core.warning.mockImplementation(() => {
    if (core.warning.mock.calls.length === 3) failStamps()
  })

  const start = Date.now()
  await main.run()
  // Give any fetch that was not cancelled a chance to log or retry.
  await new Promise(resolve => setTimeout(resolve, 50))

  expect(Date.now() - start).toBeLessThan(5000)
  expect(core.setFailed).toHaveBeenCalledTimes(1)
  expect(core.setFailed).toHaveBeenCalledWith(
    'Could not fetch Trailhead stamps for "thUsername": request failed: Request failed with status code 404'
  )
  // The request in flight was cancelled.
  expect(global.fetch.mock.calls[0][1].signal.aborted).toBe(true)
  // One request per fetch, the MVP status included, and only the three warnings
  // logged before the failure: no retry after the abort.
  expect(global.fetch).toHaveBeenCalledTimes(6)
  expect(core.warning).toHaveBeenCalledTimes(3)
  expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()
  expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
  expect(core.setOutput).not.toHaveBeenCalled()
})
