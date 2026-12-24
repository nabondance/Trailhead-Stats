// Checks that action.yml, src/actionInputs.js, the README and docs/ai-setup.md
// agree.
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { ROOT, readActionInputs } from './lib/action-yml.js'

function parseSourceInputs(source) {
  const inputs = new Map()
  const validated = new Set()
  const pattern =
    /\bget(Boolean|Multiline)?Input\(\s*'([^']+)'(?:,\s*\{[^}]*?\brequired:\s*(true|false)[^}]*\})?/g
  for (const [, type, name, required] of source.matchAll(pattern)) {
    inputs.set(name, required === 'true')
    // getBooleanInput rejects non-boolean values itself.
    if (type === 'Boolean') validated.add(name)
  }
  for (const [, name] of source.matchAll(
    /validate\w+Field\(\s*this\.\w+,\s*'([^']+)'/g
  )) {
    validated.add(name)
  }
  return { inputs, validated }
}

function readSourceInputs() {
  return parseSourceInputs(
    fs.readFileSync(path.join(ROOT, 'src', 'actionInputs.js'), 'utf8')
  )
}

function section(text, start, end) {
  const from = text.indexOf(start)
  if (from === -1) return ''
  const to = text.indexOf(end, from + start.length)
  return text.slice(from, to === -1 ? undefined : to)
}

function readReadmeInputs() {
  const readme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8')
  const tables =
    section(readme, '## Inputs', '## Outputs') +
    section(readme, '### Card Display customization', 'You can see')
  const inputs = new Map()
  for (const line of tables.split('\n')) {
    const cells = line.split('|').map(cell => cell.trim())
    const name = cells[1]?.match(/^`([a-z][a-z-]*)`$/)
    if (!name) continue
    const lastCell = cells[cells.length - 2]
    inputs.set(name[1], lastCell.replace(/`/g, ''))
  }
  return inputs
}

// The values a description such as `Type of display: text|card|output` lists.
function allowedValues(description) {
  return description.match(/[\w-]+(?:\|[\w-]+)+/)?.[0].split('|')
}

// The `## Inputs` table of the guide: Input, Required, Default, Type and
// allowed values, Effect.
function parseGuideInputs(guide) {
  const inputs = new Map()
  for (const line of section(guide, '\n## Inputs\n', '\n## ').split('\n')) {
    const cells = line.split('|').map(cell => cell.trim())
    const name = cells[1]?.match(/^`([a-z][a-z-]*)`$/)
    if (!name) continue
    inputs.set(name[1], {
      required: cells[2],
      default: cells[3].replace(/`/g, ''),
      values: [...cells[4].matchAll(/`([^`]*)`/g)].map(match => match[1])
    })
  }
  return inputs
}

function checkGuide(action, guideText) {
  const guide = parseGuideInputs(guideText)
  const problems = []

  for (const [name, spec] of action) {
    const row = guide.get(name)
    if (!row) {
      problems.push(`${name}: missing from the guide table`)
      continue
    }
    const required = spec.required ? 'yes' : 'no'
    if (row.required !== required) {
      problems.push(
        `${name}: required is '${required}' in action.yml, '${row.required}' in the guide`
      )
    }
    if (row.default !== spec.default) {
      problems.push(
        `${name}: default is '${spec.default}' in action.yml, '${row.default}' in the guide`
      )
    }
    const values = allowedValues(spec.description)
    if (values && [...values].sort().join() !== [...row.values].sort().join()) {
      problems.push(
        `${name}: allowed values are '${values.join('|')}' in action.yml, '${row.values.join('|')}' in the guide`
      )
    }
  }
  for (const name of guide.keys()) {
    if (!action.has(name)) {
      problems.push(`${name}: in the guide, not in action.yml`)
    }
  }
  return problems
}

function readGuide() {
  return fs.readFileSync(path.join(ROOT, 'docs', 'ai-setup.md'), 'utf8')
}

function checkContract() {
  const action = readActionInputs()
  const { inputs: source, validated } = readSourceInputs()
  const readme = readReadmeInputs()
  const problems = []

  for (const [name, spec] of action) {
    if (!source.has(name)) {
      problems.push(`${name}: in action.yml, not read by actionInputs.js`)
    } else if (source.get(name) !== spec.required) {
      problems.push(`${name}: required differs (action.yml vs actionInputs.js)`)
    }
    if (!validated.has(name)) {
      problems.push(`${name}: not validated in actionInputs.js`)
    }
    if (!readme.has(name)) {
      problems.push(`${name}: missing from the README tables`)
    } else if (readme.get(name) !== spec.default) {
      problems.push(
        `${name}: default is '${spec.default}' in action.yml, '${readme.get(name)}' in README`
      )
    }
  }
  for (const name of source.keys()) {
    if (!action.has(name)) {
      problems.push(`${name}: read by actionInputs.js, not in action.yml`)
    }
  }
  for (const name of readme.keys()) {
    if (!action.has(name)) {
      problems.push(`${name}: in the README, not in action.yml`)
    }
  }
  problems.push(...checkGuide(action, readGuide()))
  return { problems, count: action.size }
}

// Not import.meta.main: before Node 24.2 it is undefined, and the check would
// pass without running.
const isEntryPoint =
  Boolean(process.argv[1]) &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)

if (isEntryPoint) {
  const { problems, count } = checkContract()
  if (problems.length > 0) {
    console.error(`Contract: FAIL (${problems.length})`)
    for (const problem of problems) console.error(`- ${problem}`)
    process.exit(1)
  }
  console.log(`Contract: OK (${count} inputs)`)
}

export {
  allowedValues,
  checkContract,
  checkGuide,
  parseSourceInputs,
  readGuide
}
