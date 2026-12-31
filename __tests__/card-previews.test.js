/**
 * Unit tests for the CI card preview scenarios (scripts/ci/scenarios.js).
 * No browser: rendering itself runs in the card-previews workflow.
 */
import fs from 'fs'
import path from 'path'
import { afterEach, describe, expect, it, vi } from 'vitest'
vi.mock('puppeteer-core', () => ({ default: { launch: vi.fn() } }))

import {
  BASE_INPUTS,
  PROFILES,
  SCENARIOS,
  LIVE_SCENARIOS,
  scenarioInputs,
  scenarioSettings,
  pngName,
  buildManifest,
  buildSummary,
  escapeCell,
  formatSettings
} from '../scripts/ci/scenarios.js'
import { ROOT, readActionInputs } from '../scripts/agent/lib/action-yml.js'
import { allowedValues } from '../scripts/agent/action-contract.js'
import * as browserPath from '../src/browserPath.js'
import { findBrowser } from '../scripts/agent/lib/card-render.js'
import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { artDrawer } from '../src/card/backgrounds/index.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'

const savedEnv = { ...process.env }
afterEach(() => {
  for (const name of Object.keys(process.env)) {
    if (!(name in savedEnv)) delete process.env[name]
  }
  Object.assign(process.env, savedEnv)
})

const byId = id => SCENARIOS.find(scenario => scenario.id === id)

function cardHtml(profile, theme, overrides) {
  const inputs = scenarioInputs({ inputs: overrides })
  const data = prepareData(...PROFILES[profile]())
  const html = generateHtmlContent(data, inputs, theme)
  return html + (artDrawer(data, inputs, theme)?.(1500) ?? '')
}

describe('scenarios', () => {
  it('have unique ids that are safe file names', () => {
    const ids = SCENARIOS.map(scenario => scenario.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const id of ids) expect(id).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/)
    for (const scenario of SCENARIOS) {
      expect(pngName(scenario)).toMatch(/^[a-z0-9-]+\.png$/)
    }
  })

  it('use a known profile and theme, and have a title', () => {
    for (const scenario of SCENARIOS) {
      expect(Object.keys(PROFILES)).toContain(scenario.profile)
      expect(['light', 'dark']).toContain(scenario.theme)
      expect(scenario.title).toEqual(expect.any(String))
    }
  })

  it('include light and dark live scenarios with ids unused by fixtures', () => {
    const ids = new Set(SCENARIOS.map(scenario => scenario.id))
    for (const scenario of LIVE_SCENARIOS) {
      expect(ids.has(scenario.id)).toBe(false)
      expect(pngName(scenario)).toMatch(/^[a-z0-9-]+\.png$/)
      expect(scenario.profile).toBe('live')
    }
    expect(new Set(LIVE_SCENARIOS.map(s => s.theme))).toEqual(
      new Set(['light', 'dark'])
    )
  })

  it('cover every fixture profile', () => {
    const profiles = new Set(SCENARIOS.map(s => s.profile))
    expect([...profiles].sort()).toEqual(Object.keys(PROFILES).sort())
  })

  it('fit in the PR comment', () => {
    const workflow = fs.readFileSync(
      path.join(ROOT, '.github/workflows/card-previews.yml'),
      'utf8'
    )
    const limit = Number(workflow.match(/#names\[@\]\}" -ge (\d+)/)[1])
    expect(SCENARIOS.length + LIVE_SCENARIOS.length).toBeLessThanOrEqual(limit)
  })

  it.each(
    [...SCENARIOS, ...LIVE_SCENARIOS].map(scenario => [scenario.id, scenario])
  )('%s passes the real input validation', (id, scenario) => {
    expect(() => scenarioInputs(scenario)).not.toThrow()
  })

  it.each(SCENARIOS.map(scenario => [scenario.id, scenario]))(
    '%s renders card HTML without undefined, null or NaN',
    (id, { profile, theme, inputs }) => {
      expect(findRenderIssues(id, cardHtml(profile, theme, inputs))).toEqual([])
    }
  )

  it('escapes hostile names in the card HTML', async () => {
    const scenario = byId('hostile')
    const inputs = scenarioInputs(scenario)
    const data = prepareData(...PROFILES.hostile())
    const html = generateHtmlContent(data, inputs, scenario.theme)
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
})

// Not a setting of the card. Any other input of action.yml is one, so a new input
// has to be in a scenario, or here.
const OTHER_INPUTS = [
  'trailhead-username',
  'display-type',
  'file-format',
  'display-file',
  'card-path',
  // Around the card, in the file.
  'card-link',
  'commit',
  'commit-message',
  'token',
  'branch',
  'card-branch'
]
// Used when the picture is taken, so the HTML is the same with every value.
const PICTURE_INPUTS = ['card-format', 'card-resolution']
// The values to check for the inputs that take any text or number.
const FREE_VALUES = {
  locale: ['de', 'en-US', 'ar-EG'],
  'show-counter-list': ['points', 'stamps,fde-level,implementation-ready'],
  'show-skill-number': ['1', '2', '50'],
  'show-skill-custom-color-high': ['#c23934', 'c23934'],
  'show-skill-custom-color-medium': ['#ffb75d', 'ffb75d'],
  'show-skill-custom-color-low': ['#04844b', '04844b'],
  'show-certification-limit': ['1', '50', 'none'],
  'show-badge-limit': ['1', '50', 'none'],
  'show-superbadge-limit': ['1', '50', 'none'],
  'show-event-badge-limit': ['1', '50', 'none'],
  'show-stamp-limit': ['1', '50', 'none']
}
// What an input needs to change something.
const CONTEXT = { 'show-counter-list': { 'show-counter': 'pill' } }

const cardInputs = [...readActionInputs()].filter(
  ([name]) => !OTHER_INPUTS.includes(name)
)

describe('every card input', () => {
  it.each(cardInputs)('%s is in a picture, with each value', (name, spec) => {
    // Setting it has to change the card: some values do nothing with a profile
    // or a layout, and the default is what the other pictures show.
    const isShown = ({ profile, theme, inputs }) => {
      if (PICTURE_INPUTS.includes(name)) return true
      const { [name]: _, ...others } = inputs
      return (
        cardHtml(profile, theme, inputs) !== cardHtml(profile, theme, others)
      )
    }
    const shown = SCENARIOS.filter(isShown).map(
      ({ inputs }) => ({ ...BASE_INPUTS, ...inputs })[name]
    )
    const values = allowedValues(spec.description)
    if (values)
      expect([spec.default, ...shown]).toEqual(expect.arrayContaining(values))
    else expect(shown).not.toEqual([])
  })

  it.each(
    cardInputs.flatMap(([name, spec]) => {
      const values = allowedValues(spec.description) ?? FREE_VALUES[name]
      if (!values) throw new Error(`Add ${name} to FREE_VALUES`)
      return values.map(value => [name, value])
    })
  )(
    '%s: %s renders with every profile, theme, style and layout',
    (name, value) => {
      for (const profile of Object.keys(PROFILES)) {
        for (const theme of ['light', 'dark']) {
          for (const style of ['modern', 'classic']) {
            for (const layout of ['full', 'compact']) {
              const label = [profile, theme, style, layout].join(' ')
              const html = cardHtml(profile, theme, {
                'card-style': style,
                'card-layout': layout,
                ...CONTEXT[name],
                [name]: value
              })
              expect(findRenderIssues(label, html)).toEqual([])
            }
          }
        }
      }
    }
  )
})

describe('manifest and summary', () => {
  const results = [
    {
      scenario: byId('default-light'),
      width: 840,
      height: 1338,
      bytes: 2048,
      renderMs: 900,
      warnings: []
    },
    {
      scenario: byId('sections-icon'),
      error: 'Navigation timeout | <b>'
    }
  ]

  it('records every scenario, and fails when one did', () => {
    const manifest = buildManifest({
      results,
      text: { md: 'full-text.md', html: 'full-text.html' },
      totalMs: 1234,
      generatedAt: '2026-01-01T00:00:00.000Z'
    })
    expect(manifest.ok).toBe(false)
    expect(manifest.scenarios).toEqual([
      expect.objectContaining({
        id: 'default-light',
        file: 'default-light.png',
        settings: { theme: 'light' },
        width: 840,
        height: 1338,
        bytes: 2048,
        renderMs: 900,
        error: null
      }),
      expect.objectContaining({
        id: 'sections-icon',
        file: null,
        settings: expect.objectContaining({
          theme: 'dark',
          'dark-style': 'dark'
        }),
        warnings: [],
        error: 'Navigation timeout | <b>'
      })
    ])
  })

  it('is ok when every scenario rendered', () => {
    const manifest = buildManifest({
      results: [results[0]],
      text: {},
      totalMs: 1,
      generatedAt: 'now'
    })
    expect(manifest.ok).toBe(true)
    expect(manifest.errors).toEqual([])
  })

  it('fails on a run-level error and lists it in the summary', () => {
    const manifest = buildManifest({
      results: [results[0]],
      text: {},
      errors: ['browser: no Chrome @here'],
      totalMs: 1,
      generatedAt: 'now'
    })
    expect(manifest.ok).toBe(false)
    expect(buildSummary(manifest)).toContain(
      '- browser: no Chrome &#64;here\n\n| Scenario |'
    )
  })

  it('writes an escaped summary table', () => {
    const summary = buildSummary(
      buildManifest({ results, text: {}, totalMs: 1234, generatedAt: 'now' })
    )
    expect(summary).toContain('## Card previews FAILED')
    expect(summary).toContain('| Default card, light | theme: light |')
    expect(summary).toContain('840x1338, 2 KB')
    expect(summary).toContain('FAILED: Navigation timeout &#124; &lt;b&gt;')
    expect(summary).not.toContain('<b>')
  })

  it('keeps the live section out of ok, and reports its failures', () => {
    const live = {
      username: 'some@user',
      error: 'fetch: boom',
      results: [{ scenario: LIVE_SCENARIOS[0], error: 'timeout' }]
    }
    const manifest = buildManifest({
      results: [results[0]],
      text: {},
      live,
      totalMs: 1,
      generatedAt: 'now'
    })
    expect(manifest.ok).toBe(true)
    expect(manifest.live).toEqual({
      username: 'some@user',
      error: 'fetch: boom',
      scenarios: [
        expect.objectContaining({
          id: 'live-default',
          file: null,
          error: 'timeout'
        })
      ]
    })
    const summary = buildSummary(manifest)
    expect(summary).toContain('## Card previews rendered')
    expect(summary).toContain('### Live profile (some&#64;user), not a check')
    expect(summary).toContain('Live render failed: fetch: boom')
    expect(summary).toContain('FAILED: timeout')
  })

  it('has no live section unless asked', () => {
    const manifest = buildManifest({
      results: [results[0]],
      text: {},
      totalMs: 1,
      generatedAt: 'now'
    })
    expect(manifest.live).toBeNull()
    expect(buildSummary(manifest)).not.toContain('Live profile')
  })

  it('escapes table cells', () => {
    expect(escapeCell('a|b `c` <d> [e](f)\nnext')).toBe(
      'a&#124;b &#96;c&#96; &lt;d&gt; &#91;e&#93;(f) next'
    )
    expect(escapeCell('@octocat #12 "q" & https://x.io')).toBe(
      '&#64;octocat &#35;12 &quot;q&quot; &amp; https:&#47;&#47;x.io'
    )
    expect(formatSettings(scenarioSettings(byId('background-mountains')))).toBe(
      'theme: light<br>card-background: mountains<br>show-skill-theme: spring'
    )
  })
})

describe('card-render browser', () => {
  it('reuses the action browser resolver', () => {
    expect(findBrowser).toBe(browserPath.findBrowser)
  })
})
