// The inputs that a run does nothing with, for one line of the log.
import * as core from '@actions/core'
import {
  CUSTOM_COLORS,
  isIgnored,
  sameAsDefault,
  unusedInCard,
  unusedWithoutCard
} from './inputRules.js'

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
  'show-certification-limit': 'none',
  'show-badge': 'hidden',
  'show-badge-latest': 'visible',
  'show-badge-limit': '11',
  'show-superbadge': 'icon',
  'show-superbadge-latest': 'visible',
  'show-superbadge-limit': '11',
  'show-event-badge': 'icon',
  'show-event-badge-latest': 'visible',
  'show-event-badge-limit': '11',
  'show-stamp': 'table',
  'show-stamp-latest': 'visible',
  'show-stamp-group': 'none',
  'show-stamp-limit': '7'
}

// The custom colors replace the theme, but only the three together.
function unusedColor(name, values) {
  if (CUSTOM_COLORS.every(color => values[color])) {
    return name === 'show-skill-theme'
      ? 'the three custom colors replace it'
      : undefined
  }
  return CUSTOM_COLORS.includes(name)
    ? 'the three custom colors are needed'
    : undefined
}

// Why the run is the same without this input, or undefined.
function unusedReason(name, values) {
  const reason = unusedWithoutCard(name, values)
  if (reason) return reason
  if (isIgnored(name, values)) {
    // Without a commit, `branch` still does something: the update is written on
    // it, and lost when the checkout is restored.
    return name === 'branch' ? undefined : 'commit is false'
  }
  if (values['display-type'] === 'text') return undefined
  return (
    unusedInCard(name, values) ??
    sameAsDefault(name, values) ??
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
