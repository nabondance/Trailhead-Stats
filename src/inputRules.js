// When an input does nothing with the values of the others. The configurator
// leaves such an option out, and the action names it in the log. It also runs in
// a browser: no Node module, no package.
import { parseCounters } from './card/counters.js'

// The options about files that the action does not read with these values.
// Without a commit, a branch is ignored as it would even lose the update.
function isIgnored(name, values) {
  if (values['display-type'] === 'output') {
    return /^(display-file|file-format|card-path|commit|commit-message|(card-)?branch)$/.test(
      name
    )
  }
  if (/^card-(path|branch)$/.test(name) && values['display-type'] === 'text') {
    return true
  }
  return (
    values.commit === 'false' && /^(commit-message|(card-)?branch)$/.test(name)
  )
}

// The inputs that the text display does not read.
const CARD_ONLY =
  /^(card-|dark-style$|certification-|show-(?!(mvp|agentblazer|sfdx-hardis|next-rank)$))/

// Why the text or the output is the same with any value of this input.
function unusedWithoutCard(name, { 'display-type': type }) {
  if (type === 'output' && !/^(display-type|trailhead-username)$/.test(name)) {
    return 'display-type is output'
  }
  return type === 'text' && CARD_ONLY.test(name)
    ? 'display-type is text'
    : undefined
}

// The compact card has a fixed content.
const isCompact = values => values['card-layout'] === 'compact'

// Only these `show-*` inputs still change the compact card.
const IN_COMPACT =
  /^show-(skill(-theme|-custom-color-.*)?|certification(-limit)?|counter(-list)?)$/

// The input that shows or hides the part of the card of this one. The first
// match wins, and the latest achievements have none.
const LEADS = [
  [/-latest$/, undefined],
  [/^show-counter/, 'show-counter'],
  [/skill/, 'show-skill'],
  [/certification/, 'show-certification'],
  [/superbadge/, 'show-superbadge'],
  [/event-badge/, 'show-event-badge'],
  [/badge/, 'show-badge'],
  [/stamp/, 'show-stamp']
]
const leadOf = name => LEADS.find(([match]) => match.test(name))?.[1]

// The certifications that the card names or counts outside of their own part.
// The compact card has no latest achievements.
const usesCertifications = values =>
  (!isCompact(values) && values['show-certification-latest'] === 'visible') ||
  (values['show-counter'] !== 'hidden' &&
    parseCounters(values['show-counter-list']).includes('certifications'))

// Inputs that still do something although their part is hidden.
const ALSO_FOR = {
  'certification-expired': usesCertifications,
  'certification-retired': usesCertifications
}

// The value of another input without which this one does nothing.
const NEEDS = {
  'card-resolution': { 'card-format': 'png' },
  'show-certification-maintenance': { 'show-certification': 'detail' }
}

// Why the card is the same with any value of this input, or undefined when it
// can change it.
function unusedInCard(name, values, lead = leadOf(name)) {
  if (isCompact(values) && name.startsWith('show-') && !IN_COMPACT.test(name)) {
    return 'card-layout is compact'
  }
  const isCount = !isCompact(values) && values[lead] === 'number'
  if (isCount && /(-limit|^certification-sort)$/.test(name)) {
    return `${lead} is number`
  }
  if (name !== lead && values[lead] === 'hidden' && !ALSO_FOR[name]?.(values)) {
    return `${lead} is hidden`
  }
  const unmet = Object.entries(NEEDS[name] ?? {}).find(
    ([other, value]) => values[other] !== value
  )
  return unmet && `${unmet[0]} is ${values[unmet[0]]}`
}

// Why this value gives the same card as the default one, or undefined. Another
// value of the input still changes the card.
function sameAsDefault(name, values) {
  const display = values['show-certification']
  if (name === 'show-certification') {
    return isCompact(values) && display !== 'hidden'
      ? 'card-layout is compact'
      : undefined
  }
  // Without their logos, there is nothing to dim.
  const hasLogos =
    display !== 'hidden' && (display !== 'number' || isCompact(values))
  return /^certification-(expired|retired)$/.test(name) &&
    values[name] === 'dimmed' &&
    !hasLogos
    ? `show-certification is ${display}`
    : undefined
}

const CUSTOM_COLORS = ['high', 'medium', 'low'].map(
  level => `show-skill-custom-color-${level}`
)
// They replace the theme, but only the three together.
const hasCustomColors = values => CUSTOM_COLORS.every(color => values[color])

export {
  CUSTOM_COLORS,
  hasCustomColors,
  isCompact,
  isIgnored,
  leadOf,
  sameAsDefault,
  unusedInCard,
  unusedWithoutCard
}
