/**
 * The line of the log about the inputs without effect. A listed input must
 * change nothing, so whole runs are compared with and without it: the text, the
 * card HTML, the files and the output.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import * as core from '@actions/core'
import fs from 'fs'
import os from 'os'
import path from 'path'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import { allowedValues } from '../scripts/agent/action-contract.js'
import * as getStats from '../src/getStats.js'
import * as updateFile from '../src/updateFile.js'
import * as cardBranch from '../src/cardBranch.js'
import * as cardGenerator from '../src/cardGenerator.js'
import * as sfdxHardis from '../src/sfdxHardis.js'
import * as mvpStatus from '../src/mvpStatus.js'
import { generateHtmlContent } from '../src/card/html.js'
import { artDrawer } from '../src/card/backgrounds/index.js'
import { isDrawn } from '../src/optionalFetch.js'
import { INPUT_DEFAULTS, unusedReason } from '../src/unusedInputs.js'
import { fullProfile } from './fixtures/trailhead.js'
import { run } from '../src/main.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))
vi.mock('../src/getStats.js')
vi.mock('../src/mvpStatus.js')
vi.mock('../src/sfdxHardis.js')
vi.mock('../src/updateFile.js', async importOriginal => ({
  ...(await importOriginal()),
  updateStatsOnFile: vi.fn(),
  pushUpdatedFile: vi.fn(),
  switchToBranch: vi.fn()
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

const actionInputs = readActionInputs()

describe('INPUT_DEFAULTS', () => {
  it('has the defaults of action.yml, without the token', () => {
    const expected = [...actionInputs]
      .filter(([name, spec]) => name !== 'token' && !spec.required)
      .map(([name, spec]) => [name, spec.default])
    expect(Object.entries(INPUT_DEFAULTS)).toEqual(expected)
  })
})

// The values to try for the inputs that take any text or number.
const FREE = {
  locale: ['de'],
  'display-file': ['docs/stats.md'],
  'card-path': ['cards'],
  'show-counter-list': ['points,stamps', 'certifications'],
  'commit-message': ['Stats'],
  branch: ['stats'],
  'card-branch': ['cards'],
  'show-skill-number': ['1'],
  'show-skill-custom-color-high': ['#c23934'],
  'show-skill-custom-color-medium': ['#ffb75d'],
  'show-skill-custom-color-low': ['#04844b']
}
const valuesOf = name =>
  allowedValues(actionInputs.get(name).description) ?? FREE[name] ?? ['1']

const CARD = { 'display-type': 'card' }
const COLORS = {
  'show-skill-custom-color-high': '#111111',
  'show-skill-custom-color-medium': '#222222',
  'show-skill-custom-color-low': '#333333'
}
const HIDDEN = Object.fromEntries(
  [
    'show-skill',
    'show-certification',
    'show-badge',
    'show-superbadge',
    'show-event-badge',
    'show-stamp'
  ].map(name => [name, 'hidden'])
)
const NUMBERS = Object.fromEntries(
  Object.keys(HIDDEN)
    .filter(name => name !== 'show-skill')
    .map(name => [name, 'number'])
)
// Settings that make other inputs useless, or useful again.
const CONTEXTS = [
  {},
  { 'file-format': 'html', commit: 'false' },
  { 'display-type': 'output' },
  CARD,
  { ...CARD, commit: 'false' },
  { ...CARD, ...COLORS, 'card-format': 'svg', 'card-background': 'night-sky' },
  { ...CARD, ...HIDDEN },
  {
    ...CARD,
    ...HIDDEN,
    'show-certification-latest': 'hidden',
    'show-counter': 'pill'
  },
  { ...CARD, ...NUMBERS },
  { ...CARD, 'card-layout': 'compact' },
  { ...CARD, 'card-layout': 'compact', ...HIDDEN, 'card-style': 'classic' }
]

const BASE = { ...INPUT_DEFAULTS, 'trailhead-username': 'example' }
const savedWorkspace = process.env.GITHUB_WORKSPACE
let workspace

beforeAll(() => {
  workspace = fs.mkdtempSync(path.join(os.tmpdir(), 'th-unused-'))
  process.env.GITHUB_WORKSPACE = workspace

  const [rank, badges, superBadges, eventBadges, certifs, skills, stamps] =
    fullProfile()
  getStats.fetchTrailblazerRankInfo.mockResolvedValue(rank)
  getStats.fetchTrailblazerBadgeLists.mockResolvedValue([
    badges,
    superBadges,
    eventBadges
  ])
  getStats.fetchTrailblazerCertifsInfo.mockResolvedValue(certifs)
  getStats.fetchTrailblazerSkillsInfo.mockResolvedValue(skills)
  getStats.fetchTrailblazerEarnedStampsInfo.mockResolvedValue(stamps)
  mvpStatus.fetchMvpStatus.mockImplementation(async inputs =>
    isDrawn(inputs.showMvp, inputs)
  )
  sfdxHardis.fetchSfdxHardis.mockImplementation(async inputs =>
    isDrawn(inputs.showSfdxHardis, inputs) ? { name: 'Expert', level: 3 } : null
  )
  // The card is its HTML, plus what only changes the picture of it.
  cardGenerator.generateCard.mockImplementation(async (data, inputs, theme) => {
    const { cardFormat, cardResolution } = inputs
    const file = path.join(inputs.cardPath, `TScard-${theme}.${cardFormat}`)
    const picture = cardFormat === 'svg' ? 'svg' : cardResolution
    fs.writeFileSync(
      file,
      `${picture}${generateHtmlContent(data, inputs, theme)}${artDrawer(data, inputs, theme)?.(1500)}`
    )
    return file
  })
})

afterAll(() => {
  fs.rmSync(workspace, { recursive: true, force: true })
  if (savedWorkspace === undefined) delete process.env.GITHUB_WORKSPACE
  else process.env.GITHUB_WORKSPACE = savedWorkspace
})

// Everything a run with these values does.
async function effects(values) {
  vi.clearAllMocks()
  for (const entry of fs.readdirSync(workspace)) {
    fs.rmSync(path.join(workspace, entry), { recursive: true })
  }
  core.getInput.mockImplementation(name => values[name] ?? '')
  core.getBooleanInput.mockImplementation(name => values[name] === 'true')
  updateFile.switchToBranch.mockReturnValue(() => {})
  await run()
  expect(core.setFailed).not.toHaveBeenCalled()
  const cards = fs
    .readdirSync(workspace, { recursive: true })
    .filter(file => file.includes('TScard'))
    .map(file => [file, fs.readFileSync(path.join(workspace, file), 'utf8')])
  return JSON.stringify([
    cards,
    updateFile.switchToBranch.mock.calls,
    updateFile.updateStatsOnFile.mock.calls,
    updateFile.pushUpdatedFile.mock.calls.map(call => call.slice(0, 4)),
    cardBranch.publishCards.mock.calls.map(([files, inputs]) => [
      files,
      inputs.cardBranch,
      inputs.commitMessage
    ]),
    core.setOutput.mock.calls
  ])
}

describe('unused inputs', () => {
  it.each(CONTEXTS.map(context => [JSON.stringify(context), context]))(
    'change nothing with %s',
    async (_, context) => {
      const settings = { ...BASE, ...context }
      const changing = []
      for (const name of Object.keys(INPUT_DEFAULTS)) {
        if (name in context) continue
        const without = await effects(settings)
        for (const value of valuesOf(name)) {
          const values = { ...settings, [name]: value }
          if (value === INPUT_DEFAULTS[name]) continue
          if (!unusedReason(name, values)) continue
          if ((await effects(values)) !== without) changing.push([name, value])
        }
      }
      expect(changing).toEqual([])
    },
    60000
  )

  it('keeps branch without a commit, as the update is then lost', () => {
    const values = { ...BASE, commit: 'false', branch: 'stats' }
    expect(unusedReason('branch', values)).toBeUndefined()
  })

  it('keeps show-certification when it hides them on the compact card', () => {
    const compact = { ...BASE, ...CARD, 'card-layout': 'compact' }
    const values = { ...compact, 'show-certification': 'hidden' }
    expect(unusedReason('show-certification', values)).toBeUndefined()
  })

  it.each([
    [
      'card-resolution',
      { ...CARD, 'card-format': 'svg' },
      'card-format is svg'
    ],
    ['show-badge-limit', CARD, 'show-badge is hidden'],
    [
      'show-badge-latest',
      { ...CARD, 'card-layout': 'compact' },
      'card-layout is compact'
    ],
    [
      'show-certification',
      { ...CARD, 'card-layout': 'compact', 'show-certification': 'table' },
      'card-layout is compact'
    ],
    [
      'certification-sort',
      { ...CARD, 'show-certification': 'number' },
      'show-certification is number'
    ],
    [
      'certification-expired',
      {
        ...CARD,
        'show-certification': 'number',
        'certification-expired': 'dimmed'
      },
      'show-certification is number'
    ],
    [
      'show-skill-theme',
      { ...CARD, ...COLORS },
      'the three custom colors replace it'
    ],
    ['commit-message', { commit: 'false' }, 'commit is false'],
    ['show-mvp', { 'display-type': 'output' }, 'display-type is output']
  ])('says why %s does nothing', (name, context, reason) => {
    expect(unusedReason(name, { ...BASE, ...context })).toBe(reason)
  })
})
