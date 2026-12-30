// The inputs that a run does nothing with, for one line of the log.
import * as core from '@actions/core'
import { isCompact, isIgnored, unusedInCard } from './inputRules.js'

// The runner passes an input that is not set with its default, so only a
// different value shows that it was. The same as action.yml, without `token`,
// which is never named, and the required `trailhead-username`.
const INPUT_DEFAULTS = {
  'display-type': 'text',
  'file-format': 'md',
  locale: '',
  'display-file': 'README.md',
  'card-path': 'images',
  'dark-style': 'dimmed',
  'card-background': 'theme',
  'card-glow': 'hidden',
  'card-format': 'png',
  'card-resolution': 'high',
  'card-link': 'profile',
  'card-layout': 'full',
  'show-counter': 'hidden',
  'show-counter-list': 'badges,superbadges,certifications',
  'card-style': 'modern',
  commit: 'true',
  'commit-message': 'Update Trailhead Stats in {file}',
  branch: '',
  'card-branch': '',
  'show-mvp': 'visible',
  'show-agentblazer': 'hidden',
  'show-sfdx-hardis': 'hidden',
  'show-next-rank': 'hidden',
  'show-skill': 'visible',
  'show-skill-number': '5',
  'show-skill-theme': 'default',
  'show-skill-custom-color-high': '',
  'show-skill-custom-color-medium': '',
  'show-skill-custom-color-low': '',
  'show-certification': 'detail',
  'show-certification-latest': 'visible',
  'show-certification-maintenance': 'hidden',
  'certification-expired': 'visible',
  'certification-retired': 'visible',
  'certification-sort': 'default',
  'show-certification-limit': '',
  'show-badge': 'hidden',
  'show-badge-latest': 'visible',
  'show-badge-limit': '',
  'show-superbadge': 'icon',
  'show-superbadge-latest': 'visible',
  'show-superbadge-limit': '',
  'show-event-badge': 'icon',
  'show-event-badge-latest': 'visible',
  'show-event-badge-limit': '',
  'show-stamp': 'table',
  'show-stamp-latest': 'visible',
  'show-stamp-group': 'none',
  'show-stamp-limit': ''
}

// The inputs that the text display does not read, apart from the file ones.
const CARD_ONLY =
  /^(card-|dark-style$|certification-|show-(?!(mvp|agentblazer|sfdx-hardis|next-rank)$))/

const CUSTOM_COLORS = ['high', 'medium', 'low'].map(
  level => `show-skill-custom-color-${level}`
)

// The custom colors replace the theme, but only the three together.
function unusedColor(name, values) {
  const all = CUSTOM_COLORS.every(color => values[color])
  if (all) {
    return name === 'show-skill-theme'
      ? 'the three custom colors replace it'
      : undefined
  }
  return CUSTOM_COLORS.includes(name)
    ? 'the three custom colors are needed'
    : undefined
}

// The compact card only reads whether it is `hidden`.
function unusedDisplay(name, values) {
  return name === 'show-certification' &&
    isCompact(values) &&
    values[name] !== 'hidden'
    ? 'card-layout is compact'
    : undefined
}

// Why the run is the same without this input, or undefined.
function unusedReason(name, values) {
  const type = values['display-type']
  if (name === 'display-type') return undefined
  if (type === 'output') return 'display-type is output'
  if (isIgnored(name, values)) {
    if (type === 'text' && /^card-/.test(name)) return 'display-type is text'
    // Without a commit, `branch` still does something: the update is written on
    // it, and lost when the checkout is restored.
    return name === 'branch' ? undefined : 'commit is false'
  }
  if (type === 'text') {
    return CARD_ONLY.test(name) ? 'display-type is text' : undefined
  }
  return (
    unusedInCard(name, values) ??
    unusedDisplay(name, values) ??
    unusedColor(name, values)
  )
}

// Takes the validated inputs for `commit`, which has several spellings.
function reportUnusedInputs({ commit }) {
  const values = Object.fromEntries(
    Object.keys(INPUT_DEFAULTS).map(name => [name, core.getInput(name)])
  )
  values.commit = String(commit)
  const byReason = new Map()
  for (const [name, initial] of Object.entries(INPUT_DEFAULTS)) {
    const reason = values[name] !== initial && unusedReason(name, values)
    if (reason) byReason.set(reason, [...(byReason.get(reason) ?? []), name])
  }
  if (byReason.size === 0) return
  const parts = [...byReason].map(
    ([reason, names]) => `${names.join(', ')} (${reason})`
  )
  core.info(`Inputs without effect here: ${parts.join('; ')}`)
}

export { INPUT_DEFAULTS, reportUnusedInputs, unusedReason }
