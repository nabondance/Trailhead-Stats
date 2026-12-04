// Card preview scenarios for the PR comment, and the manifest and summary
// built from their results. No browser here, so Jest can cover it.
const { loadInputs } = require('../agent/lib/inputs')
const {
  fullProfile,
  emptyProfile,
  hostileProfile
} = require('../../__tests__/fixtures/trailhead')

const PROFILES = {
  full: fullProfile,
  empty: emptyProfile,
  hostile: hostileProfile
}

// Every scenario starts from the action.yml defaults, as a new user would.
const BASE_INPUTS = {
  'trailhead-username': 'fixture-user',
  'display-type': 'card',
  'output-only': 'true',
  'no-commit': 'true'
}

const SHOW_SECTIONS = [
  'show-badge',
  'show-superbadge',
  'show-certification',
  'show-event-badge',
  'show-stamp'
]
const allSections = value =>
  Object.fromEntries(SHOW_SECTIONS.map(name => [name, value]))

const SCENARIOS = [
  {
    id: 'full-light',
    title: 'Full profile, light',
    profile: 'full',
    theme: 'light',
    inputs: {}
  },
  ...['dimmed', 'dark', 'high-contrast'].map(darkStyle => ({
    id: `full-${darkStyle}`,
    title: `Full profile, dark (${darkStyle})`,
    profile: 'full',
    theme: 'dark',
    inputs: { 'dark-style': darkStyle }
  })),
  {
    id: 'empty-light',
    title: 'Empty profile, light',
    profile: 'empty',
    theme: 'light',
    inputs: {}
  },
  {
    id: 'show-icons',
    title: 'Every section as icons',
    profile: 'full',
    theme: 'light',
    inputs: allSections('icon')
  },
  {
    id: 'show-details',
    title: 'Every section as details',
    profile: 'full',
    theme: 'light',
    inputs: allSections('detail')
  },
  {
    id: 'show-hidden',
    title: 'Every section and skills hidden',
    profile: 'full',
    theme: 'light',
    inputs: { ...allSections('hidden'), 'show-skill': 'hidden' }
  },
  {
    id: 'skill-number-2',
    title: 'Top 2 skills only',
    profile: 'full',
    theme: 'light',
    inputs: { 'show-skill-number': '2' }
  },
  {
    id: 'colors-hash',
    title: 'Custom skill colors with #',
    profile: 'full',
    theme: 'light',
    inputs: {
      'show-skill-custom-color-high': '#c23934',
      'show-skill-custom-color-medium': '#ffb75d',
      'show-skill-custom-color-low': '#04844b'
    }
  },
  {
    id: 'colors-no-hash',
    title: 'Custom skill colors without #',
    profile: 'full',
    theme: 'light',
    inputs: {
      'show-skill-custom-color-high': 'c23934',
      'show-skill-custom-color-medium': 'ffb75d',
      'show-skill-custom-color-low': '04844b'
    }
  },
  {
    id: 'hostile',
    title: 'Hostile names (HTML and markdown in values)',
    profile: 'hostile',
    theme: 'light',
    inputs: allSections('detail')
  }
]

// Real ActionInputs, so the validators normalise values as in a real run.
function scenarioInputs(scenario) {
  return loadInputs({ ...BASE_INPUTS, ...scenario.inputs })
}

const pngName = scenario => `${scenario.id}.png`

// What differs from the defaults, theme first.
function scenarioSettings(scenario) {
  return { theme: scenario.theme, ...scenario.inputs }
}

function buildManifest({ results, text, errors = [], totalMs, generatedAt }) {
  const failed = results.filter(result => result.error)
  return {
    generatedAt,
    totalMs,
    ok: failed.length === 0 && errors.length === 0,
    errors,
    text,
    scenarios: results.map(result => ({
      id: result.scenario.id,
      title: result.scenario.title,
      profile: result.scenario.profile,
      settings: scenarioSettings(result.scenario),
      file: result.error ? null : pngName(result.scenario),
      width: result.width ?? null,
      height: result.height ?? null,
      bytes: result.bytes ?? null,
      renderMs: result.renderMs ?? null,
      warnings: result.warnings ?? [],
      error: result.error ?? null
    }))
  }
}

// Escapes a value for a markdown table cell: no HTML, links, code spans,
// mentions or issue references. Same rules as the comment in
// .github/workflows/card-previews.yml.
function escapeCell(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/#/g, '&#35;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\|/g, '&#124;')
    .replace(/`/g, '&#96;')
    .replace(/\[/g, '&#91;')
    .replace(/\]/g, '&#93;')
    .replace(/"/g, '&quot;')
    .replace(/@/g, '&#64;')
    .replace(/:\/\//g, ':&#47;&#47;')
    .replace(/\s*[\r\n]+\s*/g, ' ')
}

function formatSettings(settings) {
  return Object.entries(settings)
    .map(([name, value]) => `${escapeCell(name)}: ${escapeCell(value)}`)
    .join('<br>')
}

function buildSummary(manifest) {
  const lines = [
    `## Card previews ${manifest.ok ? 'rendered' : 'FAILED'}`,
    '',
    `${manifest.scenarios.length} scenarios in ${manifest.totalMs} ms.`,
    '',
    ...manifest.errors.map(error => `- ${escapeCell(error)}`),
    ...(manifest.errors.length > 0 ? [''] : []),
    '| Scenario | Settings | Size | Render | Notes |',
    '| --- | --- | --- | --- | --- |'
  ]
  for (const scenario of manifest.scenarios) {
    const size = scenario.error
      ? '-'
      : `${scenario.width}x${scenario.height}, ${Math.round(scenario.bytes / 1024)} KB`
    const notes = scenario.error
      ? `FAILED: ${scenario.error}`
      : scenario.warnings.join('; ')
    lines.push(
      `| ${escapeCell(scenario.title)} | ${formatSettings(scenario.settings)} | ${size} | ${scenario.renderMs ?? '-'} ms | ${escapeCell(notes)} |`
    )
  }
  return `${lines.join('\n')}\n`
}

module.exports = {
  BASE_INPUTS,
  PROFILES,
  SCENARIOS,
  scenarioInputs,
  scenarioSettings,
  pngName,
  buildManifest,
  buildSummary,
  escapeCell,
  formatSettings
}
