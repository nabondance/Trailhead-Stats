import { readActionInputs } from './action-yml.js'
import { ActionInputs } from '../../../src/actionInputs.js'

// src/ logs whole payloads through core.debug, too noisy for local scripts.
// The ESM exports of @actions/core are read-only, so drop its command lines.
const write = process.stdout.write.bind(process.stdout)
process.stdout.write = (chunk, ...args) =>
  String(chunk).startsWith('::debug::') || write(chunk, ...args)

// Builds real ActionInputs from the action.yml defaults plus overrides.
function loadInputs(overrides = {}) {
  for (const [name, spec] of readActionInputs()) {
    const value = overrides[name] ?? spec.default
    process.env[`INPUT_${name.replace(/ /g, '_').toUpperCase()}`] = value
  }
  return new ActionInputs()
}

export { loadInputs }
