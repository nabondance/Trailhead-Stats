/**
 * The warning about the inputs that do not exist. The names are the ones the
 * runner gives: in uppercase, with the hyphens kept.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import { KNOWN_INPUTS, reportUnknownInputs } from '../src/unknownInputs.js'
import { run } from '../src/main.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

// Sets an input as the runner does.
const setInput = (name, value = 'x') =>
  vi.stubEnv(`INPUT_${name.replaceAll(' ', '_').toUpperCase()}`, value)

describe('reportUnknownInputs', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    for (const key of Object.keys(process.env)) {
      if (key.startsWith('INPUT_')) vi.stubEnv(key, undefined)
    }
  })
  afterEach(() => vi.unstubAllEnvs())

  it('knows the inputs of action.yml', () => {
    expect([...KNOWN_INPUTS].sort()).toEqual(
      [...readActionInputs().keys()].sort()
    )
  })

  it('says nothing when all the inputs exist, in any letter case', () => {
    for (const name of KNOWN_INPUTS) setInput(name)
    setInput('Card-Style')
    reportUnknownInputs()
    expect(core.warning).not.toHaveBeenCalled()
  })

  it('leaves the inputs removed in v3 to their own message', () => {
    setInput('no-commit', 'false')
    setInput('output-only', 'false')
    reportUnknownInputs()
    expect(core.warning).not.toHaveBeenCalled()
  })

  it.each([
    ['cardStyle', 'cardstyle', 'card-style'],
    ['card_style', 'card_style', 'card-style'],
    ['card style', 'card_style', 'card-style'],
    ['showSuperBadgeLimit', 'showsuperbadgelimit', 'show-superbadge-limit'],
    ['show-badges', 'show-badges', 'show-badge'],
    ['show-certifcation', 'show-certifcation', 'show-certification'],
    ['noCommit', 'nocommit', 'commit']
  ])('suggests the right name for %s', (written, shown, meant) => {
    setInput(written)
    reportUnknownInputs()
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(
        `Unknown inputs, ignored: ${shown} (did you mean ${meant}?).`
      )
    )
  })

  it('names them all in one warning, without their values', () => {
    setInput('cardStyle', 'classic')
    setInput('github-api-key', 'my-secret')
    reportUnknownInputs()
    expect(core.warning).toHaveBeenCalledOnce()
    const [message] = core.warning.mock.calls[0]
    expect(message).toContain(
      'ignored: cardstyle (did you mean card-style?), github-api-key. '
    )
    expect(message).not.toContain('my-secret')
  })

  it('warns before the run fails on the missing username', async () => {
    setInput('trailheadUsername')
    core.getInput.mockImplementation((name, options) => {
      if (options?.required) throw new Error(`not supplied: ${name}`)
      return ''
    })
    await run()
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining('(did you mean trailhead-username?)')
    )
    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('not supplied: trailhead-username')
    )
  })
})
