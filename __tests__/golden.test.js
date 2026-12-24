/**
 * v2 output baseline. The snapshot was generated from the v2.0.0 source, so any
 * diff here is a change users will see. The v2 card is `card-style: classic`.
 * Update it only when that is intended:
 * bash scripts/agent/golden.sh --update
 */
import { describe, expect, it, vi } from 'vitest'
import { displayStats, prepareData } from '../src/displayStats.js'
import { toStatsOutput } from '../src/statsOutput.js'
import { generateHtmlContent } from '../src/card/html.js'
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
    const inputs = { ...fixtureInputs, cardStyle: 'classic' }
    expect(generateHtmlContent(data, inputs, theme)).toMatchSnapshot()
  })

  // Not in v2: the default look since v3.4, without the long embedded fonts.
  it.each(['light', 'dark'])('renders the modern %s card html', async theme => {
    const data = prepareData(...profile())
    const inputs = { ...fixtureInputs, cardStyle: 'modern' }
    const html = generateHtmlContent(data, inputs, theme)
    expect(
      html.replace(/(font\/woff2;base64,)[\w+/=]+/g, '$1...')
    ).toMatchSnapshot()
  })
})
