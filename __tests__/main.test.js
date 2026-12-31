/**
 * run() must fail closed: if any step fails, nothing is written or committed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import * as getStats from '../src/getStats.js'
import * as updateFile from '../src/updateFile.js'
import * as cardBranch from '../src/cardBranch.js'
import * as cardGenerator from '../src/cardGenerator.js'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import { fullProfile } from './fixtures/trailhead.js'
import * as main from '../src/main.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))
vi.mock('../src/getStats.js')
vi.mock('../src/updateFile.js', async importOriginal => ({
  ...(await importOriginal()),
  updateStatsOnFile: vi.fn(),
  pushUpdatedFile: vi.fn(),
  switchToBranch: vi.fn(),
  currentBranchRef: vi.fn(() => 'refs/heads/main')
}))
vi.mock('../src/cardBranch.js', async importOriginal => ({
  ...(await importOriginal()),
  assertCardBranch: vi.fn(),
  cardBranchLink: vi.fn((branch, file) => `https://cards/${branch}/${file}`),
  publishCards: vi.fn()
}))
vi.mock('../src/cardGenerator.js', async importOriginal => ({
  ...(await importOriginal()),
  generateCard: vi.fn()
}))

const FETCHERS = [
  'fetchTrailblazerRankInfo',
  'fetchTrailblazerBadgeLists',
  'fetchTrailblazerCertifsInfo',
  'fetchTrailblazerSkillsInfo',
  'fetchTrailblazerEarnedStampsInfo'
]

// What each fetcher returns, in the same order.
function fullAnswers() {
  const [rank, badges, superBadges, eventBadges, ...others] = fullProfile()
  return [rank, [badges, superBadges, eventBadges], ...others]
}

const defaults = Object.fromEntries(
  [...readActionInputs()].map(([name, spec]) => [name, spec.default])
)

function setInputs(overrides = {}) {
  const values = {
    ...defaults,
    'trailhead-username': 'thUsername',
    token: 'gh-token',
    ...overrides
  }
  core.getInput.mockImplementation(name => values[name] ?? '')
  core.getBooleanInput.mockImplementation(name => values[name] === 'true')
}

function expectNothingWritten() {
  expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()
  expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
  expect(core.setOutput).not.toHaveBeenCalled()
}

// Cards are written into a throwaway workspace. The generateCard stub writes
// a file where the real one would, so the copy step runs for real.
const writeCard = async (_data, inputs, theme) => {
  const file = path.join(
    inputs.cardPath,
    `TScard-${theme}.${inputs.cardFormat}`
  )
  fs.writeFileSync(file, `${theme} card`)
  return file
}

// The only request that does not go through getStats.js.
const answerMvp = body =>
  fetch.mockImplementation(async () => new Response(JSON.stringify(body)))
const mvpStatus = isMvp => ({ data: { profileData: { isMvp } } })

describe('run', () => {
  const savedWorkspace = process.env.GITHUB_WORKSPACE
  const realFetch = global.fetch
  let workspace, restoreCheckout

  afterEach(() => {
    global.fetch = realFetch
    fs.rmSync(workspace, { recursive: true, force: true })
    if (savedWorkspace === undefined) delete process.env.GITHUB_WORKSPACE
    else process.env.GITHUB_WORKSPACE = savedWorkspace
  })

  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    answerMvp(mvpStatus(false))
    workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'th-main-'))
    process.env.GITHUB_WORKSPACE = workspace
    const answers = fullAnswers()
    FETCHERS.forEach((name, i) => getStats[name].mockResolvedValue(answers[i]))
    cardGenerator.generateCard.mockImplementation(writeCard)
    // Implementations set by a test survive clearMocks.
    updateFile.updateStatsOnFile.mockReset()
    updateFile.switchToBranch.mockReset()
    cardBranch.assertCardBranch.mockReset()
    cardBranch.publishCards.mockReset()
    restoreCheckout = vi.fn()
    updateFile.switchToBranch.mockReturnValue(restoreCheckout)
  })

  it('updates, commits and outputs the stats', async () => {
    setInputs({ 'display-type': 'text' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.updateStatsOnFile).toHaveBeenCalledWith(
      'README.md',
      expect.stringContaining('Rank')
    )
    // Text mode commits the display file only, with the token input and the
    // default commit message.
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledWith(
      'README.md',
      [],
      'gh-token',
      'Update Trailhead Stats in {file}',
      expect.any(Function)
    )
    expect(core.setOutput).toHaveBeenCalledWith('stats', expect.any(Object))

    // What the push calls to start over writes the same block again.
    updateFile.pushUpdatedFile.mock.calls[0][4]()
    const [first, again] = updateFile.updateStatsOnFile.mock.calls
    expect(again).toEqual(first)
  })

  it('says when the file was updated and not committed', async () => {
    setInputs({ commit: 'false' })

    await main.run()

    expect(core.info).toHaveBeenCalledWith(
      'commit is false: README.md was updated and not committed.'
    )
  })

  it.each([
    ['refs/heads/main', 'warning', expect.stringMatching(/gh-pages is lost/)],
    // Nothing is restored, so the update stays in the workspace.
    ['refs/heads/gh-pages', 'info', expect.stringMatching(/not committed\.$/)]
  ])(
    'says what becomes of an update without a commit on a branch: from %s',
    async (current, level, line) => {
      updateFile.currentBranchRef.mockReturnValueOnce(current)
      setInputs({ commit: 'false', branch: 'gh-pages' })

      await main.run()

      expect(core[level]).toHaveBeenCalledWith(line)
    }
  )

  it('says when only the output was set', async () => {
    setInputs({ 'display-type': 'output' })

    await main.run()

    expect(core.info).toHaveBeenCalledWith(
      'display-type is output: only the stats output was set.'
    )
  })

  it('draws the card by default', async () => {
    setInputs()

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.updateStatsOnFile).toHaveBeenCalledWith(
      'README.md',
      expect.stringContaining('TScard-light.png')
    )
  })

  it('lists the inputs without effect, never the token', async () => {
    setInputs({
      'display-type': 'text',
      'card-style': 'classic',
      'card-layout': 'compact'
    })

    await main.run()

    expect(core.info).toHaveBeenCalledWith(
      'Inputs without effect here: card-layout, card-style (display-type is text)'
    )
    expect(JSON.stringify(core.info.mock.calls)).not.toContain('gh-token')
  })

  it('lists nothing with the default inputs', async () => {
    setInputs()

    await main.run()

    expect(core.info).not.toHaveBeenCalledWith(
      expect.stringContaining('without effect')
    )
  })

  it('shows the MVP status by default', async () => {
    answerMvp(mvpStatus(true))
    setInputs({ 'display-type': 'text' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.updateStatsOnFile).toHaveBeenCalledWith(
      'README.md',
      expect.stringContaining('Salesforce MVP: Yes')
    )
  })

  it.each([
    ['not an MVP', () => answerMvp(mvpStatus(false))],
    ['without a status', () => answerMvp(mvpStatus(null))],
    [
      'out of the community',
      () => answerMvp({ errors: [{ extensions: { code: 'USER_NOT_FOUND' } }] })
    ],
    [
      'unknown because the community is down',
      () => fetch.mockRejectedValue(new TypeError('fetch failed'))
    ]
  ])('updates the file as before for a user %s', async (_label, answer) => {
    setInputs({ 'show-mvp': 'hidden' })
    await main.run()
    expect(fetch).not.toHaveBeenCalled()

    answer()
    setInputs()
    await main.run()

    expect(fetch).toHaveBeenCalledTimes(1)
    expect(core.setFailed).not.toHaveBeenCalled()
    expect(core.warning).not.toHaveBeenCalled()
    const [before, after] = updateFile.updateStatsOnFile.mock.calls
    expect(after).toEqual(before)
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledTimes(2)
  })

  it('sets the same JSON output for every display type', async () => {
    const outputs = []
    for (const displayType of ['text', 'card', 'output']) {
      core.setOutput.mockClear()
      setInputs({ 'display-type': displayType })
      await main.run()
      expect(core.setOutput).toHaveBeenCalledTimes(1)
      outputs.push(core.setOutput.mock.calls[0])
    }

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(outputs[0]).toEqual([
      'stats',
      expect.objectContaining({
        username: 'thUsername',
        rank: 'Ranger',
        points: 123456,
        badges: expect.objectContaining({ count: 321, latest: 'Apex Basics' })
      })
    ])
    expect(outputs[1]).toStrictEqual(outputs[0])
    expect(outputs[2]).toStrictEqual(outputs[0])
  })

  it('commits with the commit-message input', async () => {
    setInputs({
      'display-type': 'text',
      'commit-message': '  chore: stats for {file}  '
    })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledWith(
      'README.md',
      [],
      'gh-token',
      'chore: stats for {file}',
      expect.any(Function)
    )
  })

  it('writes nothing when commit-message has a line break', async () => {
    setInputs({ 'commit-message': 'one\ntwo' })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('commit-message must be a single line')
    )
    expectNothingWritten()
  })

  it.each(['true', 'false'])(
    'only sets the output for display-type output with commit %s',
    async commit => {
      setInputs({ 'display-type': 'output', branch: 'gh-pages', commit })

      await main.run()

      expect(core.setFailed).not.toHaveBeenCalled()
      expect(updateFile.switchToBranch).not.toHaveBeenCalled()
      expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()
      expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
      expect(core.setOutput).toHaveBeenCalledWith('stats', expect.any(Object))
    }
  )

  it.each(['png', 'svg'])('commits only the two %s cards', async format => {
    setInputs({
      'display-type': 'card',
      'card-path': 'images',
      'card-format': format
    })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledWith(
      'README.md',
      [`images/TScard-light.${format}`, `images/TScard-dark.${format}`],
      'gh-token',
      'Update Trailhead Stats in {file}',
      expect.any(Function)
    )
  })

  it('writes nothing when card-path leaves the repository', async () => {
    setInputs({ 'display-type': 'card', 'card-path': '../outside' })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      'Error generating the card: card-path must stay inside the repository, got: ../outside'
    )
    expect(cardGenerator.generateCard).not.toHaveBeenCalled()
    expectNothingWritten()
  })

  it.each(['text', 'card'])(
    'writes a %s without pushing when commit is false',
    async displayType => {
      setInputs({ 'display-type': displayType, commit: 'false' })

      await main.run()

      expect(core.setFailed).not.toHaveBeenCalled()
      expect(updateFile.updateStatsOnFile).toHaveBeenCalled()
      expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
      expect(core.setOutput).toHaveBeenCalledWith('stats', expect.any(Object))
    }
  )

  it('writes nothing when a v2 workflow still sets no-commit', async () => {
    process.env['INPUT_NO-COMMIT'] = 'true'
    setInputs()

    await main.run()
    delete process.env['INPUT_NO-COMMIT']

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('no-commit input was removed in v3')
    )
    expect(getStats.fetchTrailblazerRankInfo).not.toHaveBeenCalled()
    expectNothingWritten()
  })

  it.each(FETCHERS)('writes nothing when %s fails', async name => {
    setInputs()
    getStats[name].mockRejectedValue(
      new Error('Could not fetch Trailhead data: boom')
    )

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      'Could not fetch Trailhead data: boom'
    )
    expectNothingWritten()
  })

  it('starts every fetch before any of them resolves', async () => {
    setInputs()
    const answers = fullAnswers()
    const pending = FETCHERS.map((name, i) => {
      let resolve
      getStats[name].mockReturnValue(
        new Promise(r => {
          resolve = () => r(answers[i])
        })
      )
      return () => resolve()
    })

    const running = main.run()
    await new Promise(setImmediate)

    // All the calls are in flight while none has resolved yet.
    for (const name of FETCHERS) {
      expect(getStats[name]).toHaveBeenCalledWith(
        'thUsername',
        expect.any(AbortSignal)
      )
    }
    expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()

    pending.forEach(resolve => resolve())
    await running

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).toHaveBeenCalled()
  })

  it.each(FETCHERS)(
    'fails without waiting for the others when %s rejects',
    async name => {
      setInputs()
      // Every other fetch stays pending: the run must not wait for them or
      // render whatever it already has.
      FETCHERS.forEach(other =>
        getStats[other].mockReturnValue(new Promise(() => {}))
      )
      getStats[name].mockRejectedValue(
        new Error('Could not fetch Trailhead data: boom')
      )

      await main.run()

      expect(core.setFailed).toHaveBeenCalledWith(
        'Could not fetch Trailhead data: boom'
      )
      expectNothingWritten()
    }
  )

  it('passes every fetch one signal that stays open on success', async () => {
    setInputs()

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    const signals = FETCHERS.map(name => getStats[name].mock.calls[0][1])
    expect(signals[0]).toBeInstanceOf(AbortSignal)
    expect(new Set(signals).size).toBe(1)
    expect(signals[0].aborted).toBe(false)
  })

  it.each(FETCHERS)(
    'aborts the other fetches and reports the failure of %s',
    async name => {
      setInputs()
      // The others end only when aborted, rejecting with the AbortError.
      FETCHERS.forEach(other =>
        getStats[other].mockImplementation(
          (_username, signal) =>
            new Promise((_resolve, reject) => {
              signal.addEventListener('abort', () => reject(signal.reason))
            })
        )
      )
      getStats[name].mockRejectedValue(
        new Error('Could not fetch Trailhead data: boom')
      )

      await main.run()

      for (const other of FETCHERS) {
        expect(getStats[other].mock.calls[0][1].aborted).toBe(true)
      }
      expect(core.setFailed).toHaveBeenCalledTimes(1)
      expect(core.setFailed).toHaveBeenCalledWith(
        'Could not fetch Trailhead data: boom'
      )
      expectNothingWritten()
    }
  )

  it('reports the first failure, not one that follows the abort', async () => {
    setInputs()
    // Every other fetch fails as soon as it is aborted, with its own error.
    FETCHERS.forEach(other =>
      getStats[other].mockImplementation(
        (_username, signal) =>
          new Promise((_resolve, reject) => {
            signal.addEventListener('abort', () =>
              reject(new Error(`${other} failed after the abort`))
            )
          })
      )
    )
    getStats.fetchTrailblazerSkillsInfo.mockRejectedValue(
      new Error('Could not fetch Trailhead skills: boom')
    )

    await main.run()

    expect(core.setFailed).toHaveBeenCalledTimes(1)
    expect(core.setFailed).toHaveBeenCalledWith(
      'Could not fetch Trailhead skills: boom'
    )
    expectNothingWritten()
  })

  it('writes nothing when the rank stats are null', async () => {
    setInputs()
    getStats.fetchTrailblazerRankInfo.mockResolvedValue({
      data: { profile: { trailheadStats: null } }
    })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('missing: trailheadStats')
    )
    expectNothingWritten()
  })

  it('writes nothing when the card times out', async () => {
    setInputs({ 'display-type': 'card' })
    cardGenerator.generateCard.mockRejectedValue(
      new Error('Navigation timeout of 30000 ms exceeded')
    )

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      'Error generating the card: Navigation timeout of 30000 ms exceeded'
    )
    expectNothingWritten()
  })

  it('does not push when the file update fails', async () => {
    setInputs()
    updateFile.updateStatsOnFile.mockImplementation(() => {
      throw new Error('Error updating README.md: tags not found')
    })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      'Error updating README.md: tags not found'
    )
    expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
    expect(core.setOutput).not.toHaveBeenCalled()
  })

  it('stays on the checked out branch without the branch input', async () => {
    setInputs({ 'display-type': 'card' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.switchToBranch).not.toHaveBeenCalled()
  })

  it('switches to the branch input before writing any card', async () => {
    setInputs({ 'display-type': 'card', branch: 'gh-pages' })
    updateFile.switchToBranch.mockImplementation(() => {
      expect(cardGenerator.generateCard).not.toHaveBeenCalled()
      return restoreCheckout
    })
    // The checkout is restored only once the push is done.
    restoreCheckout.mockImplementation(() =>
      expect(updateFile.pushUpdatedFile).toHaveBeenCalled()
    )

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.switchToBranch).toHaveBeenCalledWith(
      'gh-pages',
      'gh-token'
    )
    expect(restoreCheckout).toHaveBeenCalledTimes(1)
  })

  it('restores the checkout when a step after the switch fails', async () => {
    setInputs({ branch: 'gh-pages' })
    updateFile.pushUpdatedFile.mockImplementationOnce(() => {
      throw new Error('Error pushing changes: rejected')
    })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      'Error pushing changes: rejected'
    )
    expect(restoreCheckout).toHaveBeenCalledTimes(1)
  })

  it('fails the step when the checkout cannot be restored', async () => {
    setInputs({ branch: 'gh-pages' })
    restoreCheckout.mockImplementation(() => {
      throw new Error('Error restoring the checkout after branch gh-pages: x')
    })

    await main.run()

    expect(updateFile.pushUpdatedFile).toHaveBeenCalled()
    expect(core.setFailed).toHaveBeenCalledWith(
      'Error restoring the checkout after branch gh-pages: x'
    )
  })

  it('switches to the branch input without committing too', async () => {
    setInputs({ branch: 'gh-pages', commit: 'false' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.switchToBranch).toHaveBeenCalled()
    expect(updateFile.updateStatsOnFile).toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
  })

  it('writes nothing when the branch cannot be checked out', async () => {
    setInputs({ 'display-type': 'card', branch: 'missing' })
    updateFile.switchToBranch.mockImplementation(() => {
      throw new Error(
        'Error switching to branch missing: branch missing does not exist on origin'
      )
    })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('does not exist on origin')
    )
    expect(cardGenerator.generateCard).not.toHaveBeenCalled()
    expectNothingWritten()
  })

  describe('with card-branch', () => {
    const CARDS = ['images/TScard-light.png', 'images/TScard-dark.png']

    it('publishes the cards, then commits the display file alone', async () => {
      setInputs({ 'display-type': 'card', 'card-branch': 'cards' })
      let folder
      cardBranch.publishCards.mockImplementation((files, inputs) => {
        folder = inputs.cardFolder
        for (const file of files) {
          expect(fs.existsSync(path.join(folder, file))).toBe(true)
        }
        // A display file without its tags fails before anything is pushed.
        expect(updateFile.updateStatsOnFile).toHaveBeenCalled()
        expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
      })

      await main.run()

      expect(core.setFailed).not.toHaveBeenCalled()
      expect(cardBranch.publishCards).toHaveBeenCalledWith(
        CARDS,
        expect.objectContaining({ cardBranch: 'cards', token: 'gh-token' })
      )
      expect(updateFile.pushUpdatedFile.mock.calls[0][1]).toEqual([])
      expect(updateFile.updateStatsOnFile.mock.calls[0][1]).toContain(
        'https://cards/cards/images/TScard-dark.png'
      )
      // Nothing is left in the checkout or in the temporary folder.
      expect(fs.readdirSync(workspace)).toEqual([])
      expect(fs.existsSync(folder)).toBe(false)
    })

    it('is checked on the original checkout, before the switch', async () => {
      setInputs({
        'display-type': 'card',
        branch: 'stats',
        'card-branch': 'cards'
      })
      cardBranch.assertCardBranch.mockImplementation(() => {
        expect(updateFile.switchToBranch).not.toHaveBeenCalled()
        throw new Error('it is the checked out branch')
      })

      await main.run()

      expect(core.setFailed).toHaveBeenCalledWith(
        'it is the checked out branch'
      )
      expect(updateFile.switchToBranch).not.toHaveBeenCalled()
      expect(cardGenerator.generateCard).not.toHaveBeenCalled()
      expectNothingWritten()
    })

    it('does not push the display file when the cards are refused', async () => {
      setInputs({ 'display-type': 'card', 'card-branch': 'cards' })
      cardBranch.publishCards.mockImplementation(() => {
        throw new Error('refused')
      })

      await main.run()

      expect(core.setFailed).toHaveBeenCalledWith('refused')
      expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
    })

    it.each([
      [{ 'display-type': 'text' }],
      [{ 'display-type': 'output' }],
      [{ 'display-type': 'card', commit: 'false' }]
    ])('does nothing with %j', async inputs => {
      setInputs({ 'card-branch': 'cards', ...inputs })

      await main.run()

      expect(core.setFailed).not.toHaveBeenCalled()
      expect(cardBranch.assertCardBranch).not.toHaveBeenCalled()
      expect(cardBranch.publishCards).not.toHaveBeenCalled()
      if (inputs.commit) {
        expect(updateFile.updateStatsOnFile.mock.calls[0][1]).toContain(
          '"images/TScard-dark.png'
        )
        expect(fs.existsSync(path.join(workspace, CARDS[0]))).toBe(true)
      }
    })
  })

  it('stops before fetching when the branch input is invalid', async () => {
    setInputs({ branch: '--force' })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining('branch must be a valid git branch name')
    )
    expect(getStats.fetchTrailblazerRankInfo).not.toHaveBeenCalled()
    expect(updateFile.switchToBranch).not.toHaveBeenCalled()
    expectNothingWritten()
  })

  it('stops before fetching when an input is invalid', async () => {
    setInputs({ 'display-type': 'svg' })

    await main.run()

    expect(core.setFailed).toHaveBeenCalledWith(
      expect.stringContaining("Invalid display-type 'svg'")
    )
    expect(getStats.fetchTrailblazerRankInfo).not.toHaveBeenCalled()
    expectNothingWritten()
  })
})
