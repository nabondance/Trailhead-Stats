// Card preview scenarios for the PR comment, and the manifest and summary
// built from their results. No browser here, so Vitest can cover it.
import { loadInputs } from '../agent/lib/inputs.js'
import { COUNTERS } from '../../src/card/counters.js'
import {
  fullProfile,
  certificationsProfile,
  emptyProfile,
  stampsProfile,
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

const SECTIONS = [
  'certification',
  'badge',
  'superbadge',
  'event-badge',
  'stamp'
]
const everySection = (name, value) =>
  Object.fromEntries(SECTIONS.map(section => [name(section), value]))
const allSections = value => everySection(section => `show-${section}`, value)

const EVERY_COUNTER = [...COUNTERS.keys()].join(',')

// One picture shows several options at once, to render few of them. Every value of
// every card input is still in one picture at least, where it changes the card:
// card-previews.test.js checks it, and also renders each value to HTML with every
// profile, theme, style and layout. So a new value goes to a scenario that has
// room for it, rather than to a new one.
const SCENARIOS = [
  {
    id: 'default-light',
    title: 'Default card, light',
    profile: 'full',
    theme: 'light',
    inputs: {}
  },
  {
    id: 'default-dark',
    title: 'Default card, dark, Salesforce MVP',
    profile: 'mvp',
    theme: 'dark',
    inputs: {}
  },
  {
    id: 'empty',
    title: 'Empty profile',
    profile: 'empty',
    theme: 'light',
    inputs: {}
  },
  {
    id: 'hostile',
    title: 'Hostile names (HTML and markdown in values)',
    profile: 'hostile',
    theme: 'light',
    inputs: allSections('detail')
  },
  {
    id: 'sections-icon',
    title: 'Every section as icons',
    profile: 'full',
    theme: 'dark',
    inputs: {
      ...allSections('icon'),
      'dark-style': 'dark',
      'show-skill-theme': 'olympic'
    }
  },
  {
    id: 'sections-table',
    title: 'Every section as a table, with +X tiles',
    profile: 'busy',
    theme: 'light',
    inputs: {
      ...allSections('table'),
      'show-certification-limit': '6',
      'show-badge-limit': '1',
      'show-superbadge-limit': '1',
      'show-event-badge-limit': '5',
      'show-stamp-limit': '1',
      'show-skill-theme': 'halloween'
    }
  },
  {
    id: 'sections-detail',
    title: 'Every section as details, with limits',
    profile: 'busy',
    theme: 'dark',
    inputs: {
      ...allSections('detail'),
      'show-certification-limit': '3',
      'show-event-badge-limit': '2',
      'dark-style': 'high-contrast',
      'show-skill-theme': 'winter'
    }
  },
  {
    id: 'sections-number',
    title: 'Every section as a number, nothing latest, top skill only',
    profile: 'full',
    theme: 'light',
    inputs: {
      ...allSections('number'),
      ...everySection(section => `show-${section}-latest`, 'hidden'),
      'show-skill-number': '1'
    }
  },
  {
    id: 'sections-hidden',
    title: 'Every section, the skills and the MVP status hidden',
    profile: 'mvp',
    theme: 'light',
    inputs: {
      ...allSections('hidden'),
      'show-skill': 'hidden',
      'show-mvp': 'hidden'
    }
  },
  {
    id: 'classic-light',
    title: 'Classic style, every status, every section as details',
    profile: 'trained',
    theme: 'light',
    inputs: {
      ...allSections('detail'),
      'card-style': 'classic',
      'show-agentblazer': 'visible',
      'show-next-rank': 'visible',
      'show-sfdx-hardis': 'visible'
    }
  },
  {
    id: 'classic-dark',
    title: 'Classic style, Salesforce MVP, icon glow',
    profile: 'mvp',
    theme: 'dark',
    inputs: { 'card-style': 'classic', 'card-glow': 'visible' }
  },
  {
    id: 'status-glow',
    title: 'Every status and icon glow, custom skill colors',
    profile: 'trained',
    theme: 'light',
    inputs: {
      'card-glow': 'visible',
      'show-agentblazer': 'visible',
      'show-next-rank': 'visible',
      'show-sfdx-hardis': 'visible',
      'show-skill-custom-color-high': '#c23934',
      'show-skill-custom-color-medium': 'ffb75d',
      'show-skill-custom-color-low': '04844b'
    }
  },
  {
    id: 'certifications-dimmed',
    title:
      'Maintenance dates, expired and retired dimmed, oldest first, in German',
    profile: 'certifications',
    theme: 'dark',
    inputs: {
      'show-certification-maintenance': 'visible',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed',
      'certification-sort': 'oldest',
      locale: 'de'
    }
  },
  {
    id: 'certifications-hidden',
    title: 'Expired and retired hidden, newest first, transparent background',
    profile: 'certifications',
    theme: 'light',
    inputs: {
      'certification-expired': 'hidden',
      'certification-retired': 'hidden',
      'certification-sort': 'newest',
      'card-background': 'transparent'
    }
  },
  {
    id: 'stamps-category-table',
    title: 'Stamps by category as a table, every counter as a tile',
    profile: 'stamps',
    theme: 'light',
    inputs: {
      'show-stamp-group': 'category',
      'show-counter': 'stat',
      'show-counter-list': EVERY_COUNTER
    }
  },
  {
    id: 'stamps-category-detail',
    title: 'Stamps by category as details, every counter as a pill',
    profile: 'stamps',
    theme: 'dark',
    inputs: {
      'show-stamp': 'detail',
      'show-stamp-group': 'category',
      'show-counter': 'pill',
      'show-counter-list': EVERY_COUNTER
    }
  },
  {
    id: 'background-topographic',
    title: 'Topographic background, rank colors',
    profile: 'generative',
    theme: 'light',
    inputs: { 'card-background': 'topographic', 'show-skill-theme': 'rank' }
  },
  {
    id: 'background-mountains',
    title: 'Mountains background, spring colors',
    profile: 'generative',
    theme: 'light',
    inputs: { 'card-background': 'mountains', 'show-skill-theme': 'spring' }
  },
  {
    id: 'background-night-sky',
    title: 'Night sky background, summer colors',
    profile: 'generative',
    theme: 'dark',
    inputs: { 'card-background': 'night-sky', 'show-skill-theme': 'summer' }
  },
  {
    id: 'compact-light',
    title: 'Compact layout, 40 certifications, four counters',
    profile: 'busy',
    theme: 'light',
    inputs: {
      'card-layout': 'compact',
      'show-counter': 'label',
      'show-counter-list': 'certifications,superbadges,badges,points'
    }
  },
  {
    id: 'compact-dark',
    title:
      'Compact layout, glow, expired and retired dimmed, triple resolution',
    profile: 'certifications',
    theme: 'dark',
    inputs: {
      'card-layout': 'compact',
      'card-glow': 'visible',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed',
      'card-resolution': 'xhigh'
    }
  },
  {
    id: 'compact-classic',
    title:
      'Compact layout, classic style, topographic background, double resolution',
    profile: 'busy',
    theme: 'dark',
    inputs: {
      'card-layout': 'compact',
      'card-style': 'classic',
      'card-background': 'topographic',
      'card-resolution': 'high'
    }
  },
  {
    id: 'svg-classic',
    title: 'SVG card, classic style, every section as icons',
    profile: 'full',
    theme: 'light',
    inputs: {
      ...allSections('icon'),
      'card-format': 'svg',
      'card-style': 'classic'
    }
  },
  {
    id: 'svg-background',
    title: 'SVG card, modern style, mountains background',
    profile: 'generative',
    theme: 'dark',
    inputs: { 'card-format': 'svg', 'card-background': 'mountains' }
  },
  {
    id: 'svg-effects',
    title: 'SVG card, icon glow, expired and retired dimmed',
    profile: 'certifications',
    theme: 'dark',
    inputs: {
      'card-format': 'svg',
      'card-glow': 'visible',
      'show-certification': 'table',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed'
    }
  }
]

// Rendered from the real Trailhead profile, so the comment also shows real
// icons and current data. A network problem here never fails the run.
const LIVE_SCENARIOS = [
  {
    id: 'live-default',
    title: 'Live profile, light',
    profile: 'live',
    theme: 'light',
    inputs: {}
  },
  {
    id: 'live-options',
    title: 'Live profile with the opt-in options, dark',
    profile: 'live',
    theme: 'dark',
    inputs: {
      'show-agentblazer': 'visible',
      'show-next-rank': 'visible',
      'show-certification-maintenance': 'visible',
      'certification-expired': 'dimmed',
      'certification-retired': 'dimmed',
      'certification-sort': 'newest',
      'show-stamp-group': 'category'
    }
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
