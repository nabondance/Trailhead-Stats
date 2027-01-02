// The inputs of the workflow that do not exist, such as `cardStyle` instead of
// `card-style`. The runner passes them anyway, and they do nothing.
import * as core from '@actions/core'
import { REMOVED_INPUTS } from './actionInputs.js'
import { INPUT_DEFAULTS } from './unusedInputs.js'

const KNOWN_INPUTS = [
  'trailhead-username',
  'token',
  ...Object.keys(INPUT_DEFAULTS)
]
// `no-commit` and `output-only` have their own message.
const REPORTED_ELSEWHERE = Object.keys(REMOVED_INPUTS)

const MAX_TYPOS = 2

const lettersOf = name => name.replace(/[^a-z0-9]/g, '')

// The Levenshtein distance: how many characters to add, remove or replace.
function typosBetween(a, b) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const next = [i]
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(
        row[j] + 1,
        next[j - 1] + 1,
        row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      )
    }
    row = next
  }
  return row[b.length]
}

// The input that was probably meant, or undefined. Without the separators,
// `cardStyle` and `card_style` are the same as `card-style`.
function closestInput(name) {
  let closest
  let fewest = MAX_TYPOS + 1
  for (const known of KNOWN_INPUTS) {
    const typos = typosBetween(lettersOf(name), lettersOf(known))
    if (typos < fewest) {
      closest = known
      fewest = typos
    }
  }
  return closest
}

// Reads process.env directly, as these are not inputs of action.yml. The runner
// writes the names in uppercase, so the case of the workflow is lost. The values
// are never shown: one can be a token.
function reportUnknownInputs() {
  const unknown = Object.keys(process.env)
    .filter(key => key.startsWith('INPUT_'))
    .map(key => key.slice('INPUT_'.length).toLowerCase())
    .filter(
      name => !KNOWN_INPUTS.includes(name) && !REPORTED_ELSEWHERE.includes(name)
    )
  if (unknown.length === 0) return
  const names = unknown.map(name => {
    const closest = closestInput(name)
    return closest ? `${name} (did you mean ${closest}?)` : name
  })
  core.warning(
    `Unknown inputs, ignored: ${names.join(', ')}. The words of an input name are separated by hyphens, such as card-style, not cardStyle or card_style. All inputs: https://github.com/nabondance/Trailhead-Stats#inputs`
  )
}

export { KNOWN_INPUTS, reportUnknownInputs }
