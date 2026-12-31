// Describes the inputs of action.yml for the configurator. The type and the
// property of each input come from the real ActionInputs, run with probe
// values, so the site never keeps its own list.
import { readActionInputs } from '../agent/lib/action-yml.js'
import { allowedValues } from '../agent/action-contract.js'
import { loadInputs } from '../agent/lib/inputs.js'

// Never probed and never in the form: a secret has no place in a shared link.
const SECRET = /(^|-)(token|secret|password|key)(-|$)/
const PROBES = [
  '7',
  '3',
  'true',
  'false',
  'abc',
  'def',
  'en-US',
  'de',
  'badges',
  'points'
]
const USERNAME = { 'trailhead-username': 'probe' }

// The ActionInputs for these values, or null when they are refused.
function tryInputs(values, load) {
  try {
    return { ...load({ ...USERNAME, ...values }) }
  } catch {
    return null
  }
}

// Whether the card reads this value without a word.
function isSilent(values, load) {
  const write = process.stdout.write
  let warned = false
  process.stdout.write = (chunk, ...args) => {
    if (!String(chunk).startsWith('::warning::')) {
      return write.call(process.stdout, chunk, ...args)
    }
    warned = true
    return true
  }
  try {
    return (
      tryInputs({ 'display-type': 'card', ...values }, load) !== null && !warned
    )
  } finally {
    process.stdout.write = write
  }
}

function kindOf(accepted, choices) {
  if (choices) return 'choice'
  const [value, normalized] = accepted[0]
  if (typeof normalized === 'number') return 'integer'
  if (typeof normalized === 'boolean') return 'boolean'
  return normalized === `#${value}` ? 'color' : 'text'
}

function probe(name, choices, load) {
  const runs = (choices ?? PROBES)
    .map(value => [value, tryInputs({ [name]: value }, load)])
    .filter(([, inputs]) => inputs)
  if (runs.length < 2 || (choices && runs.length < choices.length)) {
    throw new Error(`${name}: action.yml and ActionInputs do not agree`)
  }
  const [[, first], [, second]] = runs
  const property = Object.keys(first).find(key => first[key] !== second[key])
  if (!property) throw new Error(`${name}: ActionInputs does not read it`)
  const accepted = runs.map(([value, inputs]) => [value, inputs[property]])
  return { property, kind: kindOf(accepted, choices) }
}

// `Show the skills: hidden|visible` gives the label `Show the skills`. The
// sentences after the first one are the help text.
function describe(description, choices) {
  const text = description
    .trim()
    .replace(/^(['"])(.*)\1$/, '$2')
    .replace(choices?.join('|') ?? '', '')
    .replace(/[\s:]+$/, '')
  const [label, ...help] = text.split(/(?<=\.)\s+/)
  return { label: label.replace(/\.$/, ''), help: help.join(' ') }
}

function readOptions({ actionInputs = readActionInputs(), load } = {}) {
  const loadValues = load ?? loadInputs
  return [...actionInputs]
    .filter(([name]) => !SECRET.test(name))
    .map(([name, spec]) => {
      const choices = allowedValues(spec.description)
      const { property, kind } = probe(name, choices, loadValues)
      const option = {
        name,
        property,
        kind,
        required: spec.required,
        default: spec.default,
        ...describe(spec.description, choices)
      }
      if (choices) option.choices = choices
      if (kind === 'integer') {
        // A value that only gives a warning is not offered.
        option.min = isSilent({ [name]: '0' }, loadValues) ? 0 : 1
        // The word that a limit takes in place of a number.
        if (tryInputs({ [name]: 'none' }, loadValues)) option.none = true
      }
      return option
    })
}

// What ActionInputs gives with the default of every input.
function readBaseInputs() {
  const { token, ...inputs } = loadInputs(USERNAME)
  return { ...inputs, trailheadUsername: '' }
}

export { readBaseInputs, readOptions }
