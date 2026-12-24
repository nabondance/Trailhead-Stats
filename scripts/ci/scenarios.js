// Card preview scenarios for the PR comment, and the manifest and summary
// built from their results. No browser here, so Vitest can cover it.
import { loadInputs } from '../agent/lib/inputs.js'
import {
  fullProfile,
  certificationsProfile,
  emptyProfile,
  stampsProfile,
  climbingProfile,
  mvpProfile,
  trainedProfile,
  busyProfile,
  generativeProfile,
  hostileProfile
} from '../../__tests__/fixtures/trailhead.js'

const PROFILES = {
  full: fullProfile,
  certifications: certificationsProfile,
  empty: emptyProfile,
  stamps: stampsProfile,
  climbing: climbingProfile,
  mvp: mvpProfile,
  trained: trainedProfile,
  busy: busyProfile,
  generative: generativeProfile,
  hostile: hostileProfile
}

// Every scenario starts from the action.yml defaults, as a new user would. Only
// the resolution differs: the default one is too heavy for this many previews,
// and card-previews.yml publishes no image above 2 MB.
const BASE_INPUTS = {
  'trailhead-username': 'fixture-user',
  'display-type': 'card',
  'card-resolution': 'standard',
  commit: 'false'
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
    id: 'transparent-light',
    title: 'Transparent background, light',
    profile: 'full',
    theme: 'light',
    inputs: { 'card-background': 'transparent' }
  },
  {
    id: 'transparent-dimmed',
    title: 'Transparent background, dark (dimmed)',
    profile: 'full',
    theme: 'dark',
    inputs: { 'dark-style': 'dimmed', 'card-background': 'transparent' }
  },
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
    id: 'skill-number-1',
    title: 'Top skill only',
    profile: 'full',
    theme: 'light',
    inputs: { 'show-skill-number': '1' }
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
  ...['table', 'detail'].map(display => ({
    id: `stamps-category-${display}`,
    title: `Stamps by category (${display})`,
    profile: 'stamps',
    theme: 'light',
    inputs: { 'show-stamp': display, 'show-stamp-group': 'category' }
  })),
  {
    id: 'stamps-category-dark',
    title: 'Stamps by category (detail), dark',
    profile: 'stamps',
    theme: 'dark',
    inputs: { 'show-stamp': 'detail', 'show-stamp-group': 'category' }
  },
  ...['light', 'dark'].map(theme => ({
    id: `agentblazer-next-rank-${theme}`,
    title: `Agentblazer level and next rank, ${theme}`,
    profile: 'climbing',
    theme,
    inputs: { 'show-agentblazer': 'visible', 'show-next-rank': 'visible' }
  })),
  ...['light', 'dark'].map(theme => ({
    id: `mvp-${theme}`,
    title: `Salesforce MVP label, ${theme}`,
    profile: 'mvp',
    theme,
    inputs: { 'show-mvp': 'visible' }
  })),
  {
    id: 'mvp-classic',
    title: 'Salesforce MVP label, classic style, dark',
    profile: 'mvp',
    theme: 'dark',
    inputs: { 'show-mvp': 'visible', 'card-style': 'classic' }
  },
  ...['light', 'dark'].map(theme => ({
    id: `sfdx-hardis-${theme}`,
    title: `sfdx-hardis training badge, ${theme}`,
    profile: 'trained',
    theme,
    inputs: { 'show-sfdx-hardis': 'visible', 'show-agentblazer': 'visible' }
  })),
  ...['light', 'dark'].map(theme => ({
    id: `certifications-dimmed-${theme}`,
    title: `Certification maintenance dates, expired and retired dimmed, ${theme}`,
    profile: 'certifications',
    theme,
    inputs: {
      'show-certification-maintenance': 'visible',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed'
    }
  })),
  {
    id: 'certifications-hidden',
    title: 'Certification icons, newest first, without expired and retired',
    profile: 'certifications',
    theme: 'light',
    inputs: {
      'show-certification': 'icon',
      'certification-expired': 'hidden',
      'certification-retired': 'hidden',
      'certification-sort': 'newest'
    }
  },
  ...[
    ['topographic', 'dimmed', { 'show-skill-theme': 'rank' }],
    ['mountains', 'dark', {}],
    ['night-sky', 'high-contrast', {}]
  ].flatMap(([style, darkStyle, inputs]) => [
    {
      id: `background-${style}-light`,
      title: `Generative background (${style}), light`,
      profile: 'generative',
      theme: 'light',
      inputs: { 'card-background': style, ...inputs }
    },
    {
      id: `background-${style}-dark`,
      title: `Generative background (${style}), dark (${darkStyle})`,
      profile: 'generative',
      theme: 'dark',
      inputs: {
        'card-background': style,
        'dark-style': darkStyle,
        ...inputs
      }
    }
  ]),
  {
    id: 'limit-icons',
    title: 'Icon limits with a +X tile',
    profile: 'busy',
    theme: 'light',
    inputs: {
      'show-certification': 'table',
      'show-certification-limit': '6',
      'show-event-badge-limit': '5'
    }
  },
  {
    id: 'limit-details',
    title: 'Certification limit in detail, dark',
    profile: 'busy',
    theme: 'dark',
    inputs: { 'show-certification-limit': '3' }
  },
  {
    id: 'compact-light',
    title: 'Compact layout, 40 certifications, light',
    profile: 'busy',
    theme: 'light',
    inputs: { 'card-layout': 'compact' }
  },
  {
    id: 'compact-dark',
    title: 'Compact layout, expired and retired dimmed, dark',
    profile: 'certifications',
    theme: 'dark',
    inputs: {
      'card-layout': 'compact',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed'
    }
  },
  {
    id: 'compact-background',
    title: 'Compact layout on a generative background, dark',
    profile: 'busy',
    theme: 'dark',
    inputs: {
      'card-layout': 'compact',
      'card-background': 'topographic',
      'show-skill-theme': 'rank'
    }
  },
  {
    id: 'locale-de',
    title: 'German numbers and dates',
    profile: 'certifications',
    theme: 'light',
    inputs: { locale: 'de', 'show-certification-maintenance': 'visible' }
  },
  {
    id: 'locale-compact',
    title: 'Compact layout, US numbers',
    profile: 'busy',
    theme: 'light',
    inputs: { locale: 'en-US', 'card-layout': 'compact' }
  },
  ...['pill', 'stat', 'label'].map(style => ({
    id: `counters-${style}`,
    title: `Every counter, ${style}`,
    profile: 'stamps',
    theme: style === 'stat' ? 'light' : 'dark',
    inputs: {
      'show-counter': style,
      'show-counter-list':
        'badges,superbadges,certifications,trails,points,stamps,fde-level,implementation-ready'
    }
  })),
  {
    id: 'counters-compact',
    title: 'Compact layout with four counters',
    profile: 'busy',
    theme: 'light',
    inputs: {
      'card-layout': 'compact',
      'show-counter': 'label',
      'show-counter-list': 'certifications,superbadges,badges,points'
    }
  },
  {
    id: 'glow-light',
    title: 'Icon glow, light',
    profile: 'climbing',
    theme: 'light',
    inputs: { 'card-glow': 'visible', 'show-agentblazer': 'visible' }
  },
  {
    id: 'glow-compact',
    title: 'Icon glow, compact layout, dark',
    profile: 'certifications',
    theme: 'dark',
    inputs: {
      'card-glow': 'visible',
      'card-layout': 'compact',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed'
    }
  },
  {
    id: 'resolution-high',
    title: 'Double resolution, compact layout, dark',
    profile: 'certifications',
    theme: 'dark',
    inputs: { 'card-layout': 'compact', 'card-resolution': 'high' }
  },
  {
    id: 'svg-classic',
    title: 'SVG card, classic style, every section as icons, light',
    profile: 'full',
    theme: 'light',
    inputs: {
      'card-format': 'svg',
      'card-style': 'classic',
      ...allSections('icon')
    }
  },
  {
    id: 'svg-modern',
    title: 'SVG card, modern style on a generative background, dark',
    profile: 'generative',
    theme: 'dark',
    inputs: { 'card-format': 'svg', 'card-background': 'mountains' }
  },
  {
    id: 'svg-effects',
    title: 'SVG card, glow, expired and retired dimmed, dark',
    profile: 'full',
    theme: 'dark',
    inputs: {
      'card-format': 'svg',
      'card-glow': 'visible',
      'show-certification': 'table',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed'
    }
  },
  ...['light', 'dark'].map(theme => ({
    id: `classic-${theme}`,
    title: `Classic style, every section as details, ${theme}`,
    profile: 'climbing',
    theme,
    inputs: {
      'card-style': 'classic',
      'show-agentblazer': 'visible',
      'show-next-rank': 'visible',
      ...allSections('detail')
    }
  })),
  {
    id: 'classic-compact',
    title: 'Classic style, compact layout, 40 certifications',
    profile: 'busy',
    theme: 'light',
    inputs: { 'card-style': 'classic', 'card-layout': 'compact' }
  },
  {
    id: 'classic-background',
    title: 'Classic style on a generative background, dark',
    profile: 'generative',
    theme: 'dark',
    inputs: {
      'card-style': 'classic',
      'card-background': 'topographic',
      'show-skill-theme': 'rank'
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

// Rendered from the real Trailhead profile, so the comment also shows real
// icons and current data. A network problem here never fails the run.
const LIVE_SCENARIOS = [
  {
    id: 'live-light',
    title: 'Live profile, light',
    profile: 'live',
    theme: 'light',
    inputs: {}
  },
  {
    id: 'live-dark',
    title: 'Live profile, dark',
    profile: 'live',
    theme: 'dark',
    inputs: {}
  },
  ...['light', 'dark'].map(theme => ({
    id: `live-options-${theme}`,
    title: `Live profile with the opt-in options, ${theme}`,
    profile: 'live',
    theme,
    inputs: {
      'show-agentblazer': 'visible',
      'show-next-rank': 'visible',
      'show-certification-maintenance': 'visible',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed',
      'certification-sort': 'newest',
      'show-stamp-group': 'category'
    }
  }))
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

function manifestScenario(result) {
  return {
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
  }
}

// `ok` covers the fixture scenarios only: the live section is informative.
function buildManifest({
  results,
  text,
  errors = [],
  live = null,
  totalMs,
  generatedAt
}) {
  const failed = results.filter(result => result.error)
  return {
    generatedAt,
    totalMs,
    ok: failed.length === 0 && errors.length === 0,
    errors,
    text,
    scenarios: results.map(manifestScenario),
    live: live && {
      username: live.username,
      error: live.error ?? null,
      scenarios: (live.results ?? []).map(manifestScenario)
    }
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
  const rows = scenarios =>
    scenarios.map(scenario => {
      const size = scenario.error
        ? '-'
        : `${scenario.width}x${scenario.height}, ${Math.round(scenario.bytes / 1024)} KB`
      const notes = scenario.error
        ? `FAILED: ${scenario.error}`
        : scenario.warnings.join('; ')
      return `| ${escapeCell(scenario.title)} | ${formatSettings(scenario.settings)} | ${size} | ${scenario.renderMs ?? '-'} ms | ${escapeCell(notes)} |`
    })
  lines.push(...rows(manifest.scenarios))
  if (manifest.live) {
    lines.push(
      '',
      `### Live profile (${escapeCell(manifest.live.username)}), not a check`,
      ''
    )
    if (manifest.live.error) {
      lines.push(`Live render failed: ${escapeCell(manifest.live.error)}`, '')
    }
    if (manifest.live.scenarios.length > 0) {
      lines.push(
        '| Scenario | Settings | Size | Render | Notes |',
        '| --- | --- | --- | --- | --- |',
        ...rows(manifest.live.scenarios)
      )
    }
  }
  return `${lines.join('\n')}\n`
}

export {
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
}
