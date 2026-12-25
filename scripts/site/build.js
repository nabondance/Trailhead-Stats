// Builds the configurator as a static folder: the site, the src/ modules it
// runs, and its data (options, example profiles).
// Usage: node scripts/site/build.js [--out dir]   (default: _site)
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { parseArgs } from 'util'
import { ROOT } from '../agent/lib/action-yml.js'
import { loadInputs } from '../agent/lib/inputs.js'
import { displayStats, prepareData } from '../../src/displayStats.js'
import { readBaseInputs, readOptions } from './options.js'
import { PROFILES } from './profiles.js'

const SITE = path.join(ROOT, 'site')
const LOGO = path.join(ROOT, 'images', 'readme', 'THS_logo.svg')
const MARKER = 'data.json'

// The files the entry imports, itself included. Relative imports only: the
// browser has nothing else.
function importedFiles(entry, files = new Set()) {
  if (files.has(entry)) return files
  files.add(entry)
  const source = fs.readFileSync(entry, 'utf8')
  for (const [, name] of source.matchAll(
    /^(?:import\s*|(?:import|export)\b[^'";]*\bfrom\s*)['"]([^'"]+)['"]/gm
  )) {
    if (!name.startsWith('.')) {
      throw new Error(`${path.relative(ROOT, entry)} imports ${name}`)
    }
    importedFiles(path.resolve(path.dirname(entry), name), files)
  }
  return files
}

const textOf = (data, values) =>
  displayStats(
    loadInputs({
      'trailhead-username': 'example',
      ...values,
      'display-type': 'text'
    }),
    data
  )

// Every combination of the given options, as `{ name: value }`.
function combinations(options) {
  return options.reduce(
    (sets, { name, choices }) =>
      sets.flatMap(set => choices.map(value => ({ ...set, [name]: value }))),
    [{}]
  )
}

// The text display is not made for a browser, so its samples are rendered here,
// for each combination of the options that change it.
async function textSamples(options, profiles) {
  const [{ data }] = profiles
  const base = await textOf(data, {})
  const changing = []
  for (const option of options) {
    if (!option.choices || option.name === 'display-type') continue
    for (const value of option.choices) {
      if ((await textOf(data, { [option.name]: value })) !== base) {
        changing.push(option)
        break
      }
    }
  }
  const samples = {}
  for (const profile of profiles) {
    samples[profile.id] = {}
    for (const values of combinations(changing)) {
      samples[profile.id][Object.values(values).join('|')] = await textOf(
        profile.data,
        values
      )
    }
  }
  return { options: changing.map(({ name }) => name), samples }
}

async function siteData() {
  const { version } = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')
  )
  const options = readOptions()
  const profiles = PROFILES.map(({ id, label, responses }) => ({
    id,
    label,
    data: prepareData(...responses)
  }))
  return {
    version,
    options,
    baseInputs: readBaseInputs(),
    profiles,
    text: await textSamples(options, profiles)
  }
}

// Replaces only an empty folder or a previous build, never someone's files.
function prepareFolder(out) {
  if (fs.existsSync(out) && fs.readdirSync(out).length > 0) {
    if (!fs.existsSync(path.join(out, 'site', MARKER))) {
      throw new Error(`${out} is not empty and is not a build of the site`)
    }
    fs.rmSync(out, { recursive: true })
  }
  fs.mkdirSync(path.join(out, 'site'), { recursive: true })
}

async function buildSite(out) {
  const data = await siteData()
  prepareFolder(out)
  // First, so that the next build can replace one that stopped halfway.
  fs.writeFileSync(path.join(out, 'site', MARKER), JSON.stringify(data))
  fs.copyFileSync(path.join(SITE, 'index.html'), path.join(out, 'index.html'))
  for (const name of ['style.css', 'share.jpg']) {
    fs.copyFileSync(path.join(SITE, name), path.join(out, 'site', name))
  }
  fs.copyFileSync(LOGO, path.join(out, 'site', 'logo.svg'))
  // Same folders as the repository, so the imports work as they are.
  for (const file of importedFiles(path.join(SITE, 'app.js'))) {
    const target = path.join(out, path.relative(ROOT, file))
    fs.mkdirSync(path.dirname(target), { recursive: true })
    fs.copyFileSync(file, target)
  }
  return data
}

// Not import.meta.main: see scripts/agent/action-contract.js.
if (
  process.argv[1] &&
  fs.realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  const { values } = parseArgs({ options: { out: { type: 'string' } } })
  const out = path.resolve(values.out ?? path.join(ROOT, '_site'))
  const { options, version } = await buildSite(out)
  console.log(`Site: ${options.length} options of v${version} in ${out}`)
}

export { buildSite, siteData }
