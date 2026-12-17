/**
 * run() must fail closed: if any step fails, nothing is written or committed.
 */
const core = require('@actions/core')
const getStats = require('../src/getStats')
const updateFile = require('../src/updateFile')
const cardGenerator = require('../src/cardGenerator')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { readActionInputs } = require('../scripts/agent/lib/action-yml')
const { fullProfile } = require('./fixtures/trailhead')
const main = require('../src/main')

jest.mock('@actions/core')
jest.mock('puppeteer-core', () => ({}))
jest.mock('../src/getStats')
jest.mock('../src/updateFile', () => ({
  ...jest.requireActual('../src/updateFile'),
  updateStatsOnFile: jest.fn(),
  pushUpdatedFile: jest.fn(),
  switchToBranch: jest.fn()
}))
jest.mock('../src/cardGenerator', () => ({
  ...jest.requireActual('../src/cardGenerator'),
  generateCard: jest.fn()
}))

const FETCHERS = [
  'fetchTrailblazerRankInfo',
  'fetchTrailblazerBadgesInfo',
  'fetchTrailblazerSuperBadgesInfo',
  'fetchTrailblazerEventBadgesInfo',
  'fetchTrailblazerCertifsInfo',
  'fetchTrailblazerSkillsInfo',
  'fetchTrailblazerEarnedStampsInfo'
]

const defaults = Object.fromEntries(
  [...readActionInputs()].map(([name, spec]) => [name, spec.default])
)

function setInputs(overrides = {}) {
  const values = {
    ...defaults,
    'trailhead-username': 'thUsername',
    'no-commit': 'false',
    token: 'gh-token',
    ...overrides
  }
  core.getInput.mockImplementation(name => values[name] ?? '')
}

function expectNothingWritten() {
  expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()
  expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
  expect(core.setOutput).not.toHaveBeenCalled()
}

// Cards are written into a throwaway workspace. The generateCard stub writes
// a file where the real one would, so the copy step runs for real.
const writeCard = async (_data, inputs, theme) => {
  const file = path.join(inputs.cardPath, `TScard-${theme}.png`)
  fs.writeFileSync(file, `${theme} png`)
  return file
}

describe('run', () => {
  const savedWorkspace = process.env.GITHUB_WORKSPACE
  let workspace, restoreCheckout

  afterEach(() => {
    fs.rmSync(workspace, { recursive: true, force: true })
    if (savedWorkspace === undefined) delete process.env.GITHUB_WORKSPACE
    else process.env.GITHUB_WORKSPACE = savedWorkspace
  })

  beforeEach(() => {
    jest.clearAllMocks()
    workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'th-main-'))
    process.env.GITHUB_WORKSPACE = workspace
    const profile = fullProfile()
    FETCHERS.forEach((name, i) => getStats[name].mockResolvedValue(profile[i]))
    cardGenerator.generateCard.mockImplementation(writeCard)
    // Implementations set by a test survive clearMocks.
    updateFile.updateStatsOnFile.mockReset()
    updateFile.switchToBranch.mockReset()
    restoreCheckout = jest.fn()
    updateFile.switchToBranch.mockReturnValue(restoreCheckout)
  })

  it('updates, commits and outputs the stats', async () => {
    setInputs()

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.updateStatsOnFile).toHaveBeenCalledWith(
      'README.md',
      expect.stringContaining('Rank')
    )
    // Text mode commits the display file only, with the token input.
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledWith(
      'README.md',
      [],
      'gh-token'
    )
    expect(core.setOutput).toHaveBeenCalledWith('stats', expect.any(String))
  })

  it('renders a card without writing when output-only is set', async () => {
    setInputs({ 'display-type': 'card', 'output-only': 'true' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(cardGenerator.generateCard).toHaveBeenCalledTimes(2)
    expect(updateFile.updateStatsOnFile).not.toHaveBeenCalled()
    expect(core.setOutput).toHaveBeenCalledWith('stats', expect.any(String))
  })

  it('commits only the two card images for a card', async () => {
    setInputs({ 'display-type': 'card', 'card-path': 'images' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).toHaveBeenCalledWith(
      'README.md',
      ['images/TScard-light.png', 'images/TScard-dark.png'],
      'gh-token'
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

  it('does not commit when no-commit is set', async () => {
    setInputs({ 'no-commit': 'true' })

    await main.run()

    expect(updateFile.updateStatsOnFile).toHaveBeenCalled()
    expect(updateFile.pushUpdatedFile).not.toHaveBeenCalled()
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
    const profile = fullProfile()
    const pending = FETCHERS.map((name, i) => {
      let resolve
      getStats[name].mockReturnValue(
        new Promise(r => {
          resolve = () => r(profile[i])
        })
      )
      return () => resolve()
    })

    const running = main.run()
    await new Promise(setImmediate)

    // All seven calls are in flight while none has resolved yet.
    for (const name of FETCHERS) {
      expect(getStats[name]).toHaveBeenCalledWith('thUsername')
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

  it('does not switch branch when output-only is set', async () => {
    setInputs({ branch: 'gh-pages', 'output-only': 'true' })

    await main.run()

    expect(core.setFailed).not.toHaveBeenCalled()
    expect(updateFile.switchToBranch).not.toHaveBeenCalled()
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
