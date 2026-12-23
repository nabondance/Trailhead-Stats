/**
 * v2 output baseline. The snapshot was generated from the v2.0.0 source, so any
 * diff here is a change users will see. Update it only when that is intended:
 * bash scripts/agent/golden.sh --update
 */
import { describe, expect, it, vi } from 'vitest'
import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/cardGenerator.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const render = (profile, overrides) =>
  displayStats({ ...fixtureInputs, ...overrides }, prepareData(...profile()))

describe.each([
  ['full', fullProfile],
  ['empty', emptyProfile]
])('golden output: %s profile', (_name, profile) => {
  it('renders markdown text', async () => {
    expect(
      await render(profile, { displayType: 'text', fileFormat: 'md' })
    ).toMatchSnapshot()
  })

  it('renders html text', async () => {
    expect(
      await render(profile, { displayType: 'text', fileFormat: 'html' })
    ).toMatchSnapshot()
  })

  it('returns the v3 JSON output', () => {
    expect(
      toStatsOutput('fixture-user', prepareData(...profile()))
    ).toMatchSnapshot()
  })

  it.each(['light', 'dark'])('renders the %s card html', async theme => {
    const data = prepareData(...profile())
    expect(generateHtmlContent(data, fixtureInputs, theme)).toMatchSnapshot()
  })
})
