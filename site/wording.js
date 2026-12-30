// Friendlier words and pictures for the options, all optional: without an entry
// here, an option keeps the text of action.yml and its values are made readable.
import { isIgnored } from './config.js'
import { COUNTERS, parseCounters } from '../src/card/counters.js'

const VALUES = {
  hidden: 'Hidden',
  visible: 'Shown',
  dimmed: 'Faded',
  icon: 'Icons',
  table: 'Grid',
  detail: 'List',
  number: 'Count',
  html: 'HTML',
  md: 'Markdown'
}

const OWN_COLORS = {
  title: 'Use my own colors',
  help: 'They replace the colors above.'
}

// Offered for the numbers and dates. The browser gives their names. The languages
// of the user come first, so this only has the most likely ones.
const LOCALES =
  'ar bg ca cs da de de-AT de-CH el en-AU en-CA en-GB en-IE en-IN en-US es es-AR es-MX et fi fr fr-BE fr-CA fr-CH he hi hr hu id it ja ko lt lv ms nb nl nl-BE pl pt-BR pt-PT ro ru sk sl sr sv th tr uk vi zh-CN zh-TW'.split(
    ' '
  )
const languageNames = new Intl.DisplayNames('en', {
  type: 'language',
  languageDisplay: 'standard'
})

// A link can have a valid tag without a name, such as `ar-u-nu-latn`.
function languageName(locale) {
  try {
    return languageNames.of(locale)
  } catch {
    return locale
  }
}

// The compact card has a fixed content.
const isCompact = values => values['card-layout'] === 'compact'

// The certifications that the card names or counts outside of their own part.
// The compact card has no latest achievements.
const usesCertifications = values =>
  (!isCompact(values) && values['show-certification-latest'] === 'visible') ||
  (values['show-counter'] !== 'hidden' &&
    parseCounters(values['show-counter-list']).includes('certifications'))

// The first match wins. `picture` is how the values are drawn: `card` is a small
// example card, `bars` the skill bars, `display` a sketch of the display mode.
// `needs` is the value of another option without which this one does nothing.
// `alsoFor` tells when it still does something although its part is hidden.
// So that nobody has to type a value: `items` are the names to tick and to sort,
// `menu` the values to pick from, and `quick` the usual ones, next to a field.
const WORDING = [
  {
    match: /^trailhead-username$/,
    label: 'Trailhead username',
    help: 'Or paste the address of your profile.'
  },
  { match: /^card-layout$/, label: 'Layout' },
  {
    match: /^card-background$/,
    label: 'Background',
    values: { theme: 'Plain' }
  },
  {
    match: /^dark-style$/,
    label: 'In dark mode',
    values: { dimmed: 'Dimmed' }
  },
  { match: /^card-style$/, label: 'Style' },
  { match: /^card-glow$/, label: 'Glow behind the icons' },
  {
    match: /^card-format$/,
    label: 'Image format',
    // Both look the same.
    picture: undefined,
    help: 'SVG is sharp on every screen, and lighter than a sharp PNG.',
    values: { png: 'PNG', svg: 'SVG' }
  },
  {
    match: /^card-resolution$/,
    needs: { 'card-format': 'png' },
    label: 'Sharpness',
    // The small pictures would all look the same.
    picture: undefined,
    help: 'For high density screens. Compared with Standard, the images are about 2.5 times heavier for High, 5 times for Extra high.',
    values: { xhigh: 'Extra high' }
  },
  {
    match: /^card-link$/,
    label: 'Link on the card',
    // It does not change the card.
    picture: undefined,
    values: { none: 'None', profile: 'Your Trailhead profile' }
  },
  {
    match: /^show-counter$/,
    label: 'Show them as',
    values: {
      hidden: 'Line of text',
      pill: 'Pills',
      stat: 'Large numbers',
      label: 'Labels'
    }
  },
  {
    match: /^show-counter-list$/,
    label: 'Which ones',
    help: 'A counter at 0 is not shown.',
    items: [...COUNTERS.keys()],
    values: {
      'fde-level': 'Agentforce FDE level',
      'implementation-ready': 'Implementation Ready'
    }
  },
  {
    match: /^locale$/,
    label: 'Number and date format',
    help: 'The texts stay in English.',
    menu: LOCALES,
    nameOf: languageName,
    empty: 'Default'
  },
  {
    match: /^show-mvp$/,
    label: 'Salesforce MVP',
    help: 'Only shown if you are one.'
  },
  { match: /^show-agentblazer$/, label: 'Agentblazer level' },
  {
    match: /^show-sfdx-hardis$/,
    label: 'Training badge (sfdx-hardis)',
    help: 'Your highest level in the training of Cloudity. Only shown if you have one.'
  },
  { match: /^show-next-rank$/, label: 'Progress to the next rank' },
  { match: /^show-certification-latest$/, label: 'Certification' },
  { match: /^show-badge-latest$/, label: 'Badge' },
  { match: /^show-superbadge-latest$/, label: 'Superbadge' },
  { match: /^show-event-badge-latest$/, label: 'Event badge' },
  { match: /^show-stamp-latest$/, label: 'Stamp' },
  { match: /^show-skill$/, label: 'Show my skills' },
  {
    match: /^show-skill-number$/,
    label: 'How many',
    quick: ['3', '5', '10', '20']
  },
  { match: /^show-skill-theme$/, label: 'Colors', picture: 'bars' },
  { match: /^show-skill-custom-color-high$/, label: 'High', set: OWN_COLORS },
  {
    match: /^show-skill-custom-color-medium$/,
    label: 'Medium',
    set: OWN_COLORS
  },
  { match: /^show-skill-custom-color-low$/, label: 'Low', set: OWN_COLORS },
  {
    match: /^show-(certification|(super|event-)?badge|stamp)$/,
    label: 'Show them as',
    picture: 'display'
  },
  {
    match: /^show-.*-limit$/,
    label: 'How many at most',
    help: '',
    quick: ['', '5', '10', '20', '50'],
    empty: 'No limit'
  },
  {
    match: /^show-certification-maintenance$/,
    label: 'Maintenance due dates',
    needs: { 'show-certification': 'detail' }
  },
  {
    match: /^certification-expired$/,
    label: 'Expired ones',
    alsoFor: usesCertifications
  },
  {
    match: /^certification-retired$/,
    label: 'Retired ones',
    alsoFor: usesCertifications
  },
  {
    match: /^certification-sort$/,
    label: 'Order',
    values: {
      default: 'Default',
      newest: 'Newest first',
      oldest: 'Oldest first'
    }
  },
  {
    match: /^show-stamp-group$/,
    label: 'Grouping',
    values: { none: 'All together', category: 'By category' }
  },
  {
    match: /^display-type$/,
    label: 'What you get',
    values: { card: 'Card', text: 'Text', output: 'Data only' }
  },
  { match: /^file-format$/, label: 'File format' },
  { match: /^display-file$/, label: 'File to update' },
  { match: /^card-path$/, label: 'Folder for the images' },
  {
    match: /^commit$/,
    label: 'Commit the update',
    help: 'Without it, the file only changes during the run.'
  },
  {
    match: /^commit-message$/,
    label: 'Commit message',
    help: '{file} becomes the name of the file.'
  },
  {
    match: /^branch$/,
    label: 'Branch',
    help: 'It must exist.',
    empty: 'The current one'
  },
  {
    match: /^card-branch$/,
    label: 'Branch for the images',
    help: 'Keeps the old images out of your history. Use a new name, like trailhead-stats: the branch is created for you.',
    empty: 'With the file'
  }
]

// `night-sky` gives `Night sky`.
function humanize(value) {
  const text = value.replaceAll('-', ' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// Every choice about the look of the whole card is drawn, new ones included.
function defaultPicture({ name, choices }) {
  return choices && /^(card|dark)-/.test(name) ? 'card' : undefined
}

function describeOption(option) {
  const { match, ...words } =
    WORDING.find(item => item.match.test(option.name)) ?? {}
  return {
    label: option.label,
    help: words.label ? '' : option.help,
    picture: defaultPicture(option),
    values: {},
    ...words
  }
}

function valueLabel(option, value) {
  const { values, empty, nameOf } = describeOption(option)
  if (value === '' && empty) return empty
  return values[value] ?? nameOf?.(value) ?? VALUES[value] ?? humanize(value)
}

const isOnOff = ({ kind, choices }) =>
  kind === 'boolean' ||
  (choices?.length === 2 &&
    choices.includes('hidden') &&
    choices.includes('visible'))

// Only these inputs still change the compact card.
const IN_COMPACT =
  /^show-(skill(-theme|-custom-color-.*)?|certification(-limit)?|counter(-list)?)$/

// An option that would do nothing with the current values is not offered.
function isUseful(option, { lead }, values) {
  if (isIgnored(option.name, values)) return false
  if (
    isCompact(values) &&
    option.name.startsWith('show-') &&
    !IN_COMPACT.test(option.name)
  ) {
    return false
  }
  const isCount = !isCompact(values) && values[lead] === 'number'
  if (isCount && /(-limit|^certification-sort)$/.test(option.name)) return false
  const { needs = {}, alsoFor } = describeOption(option)
  const isSet = ([name, value]) => values[name] === value
  const isDrawn =
    option.name === lead ||
    values[lead] !== 'hidden' ||
    Boolean(alsoFor?.(values))
  return isDrawn && Object.entries(needs).every(isSet)
}

// The user sees these at once, or they only change the card. A sentence does not
// fit in them, unless they are long.
const PLAIN_TEXTS = ['trailhead-username', 'locale']
const PLAIN_LENGTH = 30

function isPlain(name, value) {
  // Only known names are valid in this one.
  if (name === 'show-counter-list') return true
  return PLAIN_TEXTS.includes(name) && value.length <= PLAIN_LENGTH
}

// What the user has to know about the link that opened the page. Someone else may
// have written its texts, which end up in a commit or in the prompt for an AI
// assistant, and their part of the form is closed. Gives strings and `{ value }`,
// so the page can set a value apart: its text could look like the words around.
function describeLink(options, { values, ignored }) {
  const texts = options.filter(
    ({ name, kind, default: initial }) =>
      kind === 'text' &&
      values[name] !== '' &&
      values[name] !== initial &&
      !isPlain(name, values[name])
  )
  const parts = []
  if (texts.length > 0) {
    parts.push('This link also sets: ')
    for (const [index, option] of texts.entries()) {
      parts.push(`${index > 0 ? ', ' : ''}${describeOption(option).label} `)
      parts.push({ value: values[option.name] })
    }
    parts.push('. Check it before you use the workflow or the prompt. ')
  }
  if (ignored === 1) {
    parts.push('One setting of this link is not valid. It was ignored.')
  } else if (ignored > 1) {
    parts.push(
      `${ignored} settings of this link are not valid. They were ignored.`
    )
  }
  return parts
}

// What a part of the card shows, in a word or two.
function summarize({ id, lead, options }, values, initial) {
  const leadOption = options.find(({ name }) => name === lead)
  if (id === 'counters') return valueLabel(leadOption, values[lead])
  if (values[lead] === 'hidden') return 'Hidden'
  if (id === 'skills') {
    if (isCompact(values)) return 'Top 3'
    // At 0 or less, the card has no skills
    const number = values['show-skill-number']
    return parseInt(number) <= 0 ? 'Hidden' : `Top ${number}`
  }
  if (isCompact(values) && lead) return VALUES.icon
  if (leadOption) return valueLabel(leadOption, values[lead])
  if (options.every(isOnOff)) {
    const shown = options.filter(({ name }) =>
      ['visible', 'true'].includes(values[name])
    ).length
    if (shown === 0) return 'Hidden'
    return shown === options.length ? 'All' : `${shown} of ${options.length}`
  }
  if (id === 'file') {
    return valueLabel(
      options.find(({ name }) => name === 'display-type'),
      values['display-type']
    )
  }
  const changed = options.filter(({ name }) => values[name] !== initial[name])
  if (changed.length === 0) return 'Default'
  if (changed.length > 1) return `${changed.length} changes`
  const [option] = changed
  return option.choices
    ? valueLabel(option, values[option.name])
    : describeOption(option).label
}

export {
  describeLink,
  describeOption,
  isOnOff,
  isUseful,
  summarize,
  valueLabel
}
