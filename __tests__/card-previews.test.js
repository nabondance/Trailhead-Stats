/**
 * Unit tests for the CI card preview scenarios (scripts/ci/scenarios.js).
 * No browser: rendering itself runs in the card-previews workflow.
 */
jest.mock('puppeteer-core', () => ({ launch: jest.fn() }))

const {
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
} = require('../scripts/ci/scenarios')
const { findBrowser } = require('../scripts/agent/lib/card-render')
const { displayStats } = require('../src/displayStats')
const { generateHtmlContent } = require('../src/cardGenerator')
const { findRenderIssues } = require('../scripts/agent/lib/render-issues')

const savedEnv = { ...process.env }
afterEach(() => {
  for (const name of Object.keys(process.env)) {
    if (!(name in savedEnv)) delete process.env[name]
  }
  Object.assign(process.env, savedEnv)
})

const byId = id => SCENARIOS.find(scenario => scenario.id === id)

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
    expect(LIVE_SCENARIOS.map(s => s.theme).sort()).toEqual(['dark', 'light'])
  })

  it('cover every dark style and the empty and hostile profiles', () => {
    const darkStyles = SCENARIOS.filter(s => s.theme === 'dark').map(
      s => s.inputs['dark-style']
    )
    expect(darkStyles.sort()).toEqual(['dark', 'dimmed', 'high-contrast'])
    const profiles = new Set(SCENARIOS.map(s => s.profile))
    expect([...profiles].sort()).toEqual(['empty', 'full', 'hostile'])
  })

  it.each(SCENARIOS.map(scenario => [scenario.id, scenario]))(
    '%s passes the real input validation',
    (id, scenario) => {
      expect(() => scenarioInputs(scenario)).not.toThrow()
    }
  )

  it('normalises custom colors given without #', () => {
    const withHash = scenarioInputs(byId('colors-hash'))
    const withoutHash = scenarioInputs(byId('colors-no-hash'))
    for (const field of [
      'showSkillCustomColorHigh',
      'showSkillCustomColorMedium',
      'showSkillCustomColorLow'
    ]) {
      expect(withoutHash[field]).toMatch(/^#[0-9a-f]{6}$/)
      expect(withoutHash[field]).toBe(withHash[field])
    }
  })

  it.each(SCENARIOS.map(scenario => [scenario.id, scenario]))(
    '%s renders card HTML without undefined, null or NaN',
    async (id, scenario) => {
      const inputs = scenarioInputs(scenario)
      const data = await displayStats(
        { ...inputs, displayType: 'output' },
        ...PROFILES[scenario.profile]()
      )
      const html = generateHtmlContent(data, inputs, scenario.theme)
      expect(findRenderIssues(id, html)).toEqual([])
    }
  )

  it('escapes hostile names in the card HTML', async () => {
    const scenario = byId('hostile')
    const inputs = scenarioInputs(scenario)
    const data = await displayStats(
      { ...inputs, displayType: 'output' },
      ...PROFILES.hostile()
    )
    const html = generateHtmlContent(data, inputs, scenario.theme)
    expect(html).not.toContain('<img src=x')
    expect(html).not.toContain('<script>')
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
})

describe('manifest and summary', () => {
  const results = [
    {
      scenario: byId('full-light'),
      width: 840,
      height: 1338,
      bytes: 2048,
      renderMs: 900,
      warnings: []
    },
    {
      scenario: byId('full-dark'),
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
        id: 'full-light',
        file: 'full-light.png',
        settings: { theme: 'light' },
        width: 840,
        height: 1338,
        bytes: 2048,
        renderMs: 900,
        error: null
      }),
      expect.objectContaining({
        id: 'full-dark',
        file: null,
        settings: { theme: 'dark', 'dark-style': 'dark' },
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
    expect(summary).toContain('| Full profile, light | theme: light |')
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
          id: 'live-light',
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
    expect(formatSettings(scenarioSettings(byId('full-dimmed')))).toBe(
      'theme: dark<br>dark-style: dimmed'
    )
  })
})

describe('findBrowser', () => {
  it('prefers CHROME_PATH, then the first existing candidate', () => {
    expect(findBrowser({ CHROME_PATH: '/x/chrome' }, () => true)).toBe(
      '/x/chrome'
    )
    expect(findBrowser({}, file => file === '/usr/bin/chromium-browser')).toBe(
      '/usr/bin/chromium-browser'
    )
    expect(findBrowser({}, () => false)).toBeUndefined()
  })
})
