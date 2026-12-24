// Renders every scenario in scenarios.js to PNG from fixtures (no Trailhead
// API), plus the text outputs of the full profile, and writes manifest.json
// and summary.md. Exits 1 if any scenario fails or leaks undefined/null/NaN.
// With --live, also renders LIVE_SCENARIOS from that user's real profile;
// those never change the exit code, as the network is not under test.
// Usage: node scripts/ci/card-previews.js [--out dir] [--live username]
import fs from 'fs'
import path from 'path'
import { performance } from 'perf_hooks'
import { ROOT } from '../agent/lib/action-yml.js'
import { findRenderIssues } from '../agent/lib/render-issues.js'
import { launchBrowser, renderCardPng } from '../agent/lib/card-render.js'
import { fetchLiveStats } from '../agent/lib/live-stats.js'
import { displayStats, prepareData } from '../../src/displayStats.js'
import { generateHtmlContent } from '../../src/card/html.js'
import { artDrawer } from '../../src/card/backgrounds/index.js'
import {
  PROFILES,
  SCENARIOS,
  LIVE_SCENARIOS,
  scenarioInputs,
  pngName,
  buildManifest,
  buildSummary
} from './scenarios.js'

const SET_CONTENT_TIMEOUT_MS = 60000
// Cards rendered at once, each in its own browser. Several tabs of one browser are
// as fast, but some cards then differ from the ones rendered alone.
const BROWSERS = 6
// The API client retries each request for up to ~97 s, so a slow Trailhead
// could otherwise run the job into its timeout before the manifest exists.
const LIVE_FETCH_TIMEOUT_MS = 3 * 60 * 1000

// Rejects after `ms` without keeping the process alive.
function withDeadline(promise, ms, label) {
  let timer
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`${label} took over ${ms / 1000} s`)),
      ms
    )
    timer.unref()
  })
  return Promise.race([promise, deadline]).finally(() => clearTimeout(timer))
}

function parseOutDir(args) {
  const index = args.indexOf('--out')
  if (index === -1) return path.join(ROOT, '.agent-output', 'card-previews')
  if (!args[index + 1]) throw new Error('--out needs a folder')
  return path.resolve(args[index + 1])
}

function parseLiveUsername(args) {
  const index = args.indexOf('--live')
  if (index === -1) return null
  const username = args[index + 1]
  if (!username || username.startsWith('--')) {
    throw new Error('--live needs a Trailhead username')
  }
  return username
}

function assertClean(label, content) {
  const issues = findRenderIssues(label, content)
  if (issues.length > 0) throw new Error(issues.join('; '))
}

async function renderScenario(browser, scenario, outDir, stats) {
  const started = performance.now()
  const inputs = scenarioInputs(scenario)
  const data = prepareData(...(stats ?? PROFILES[scenario.profile]()))
  const html = generateHtmlContent(data, inputs, scenario.theme)
  assertClean(`${scenario.id} card`, html)
  const file = path.join(outDir, pngName(scenario))
  const card = await renderCardPng(browser, html, file, {
    timeout: SET_CONTENT_TIMEOUT_MS,
    drawArt: artDrawer(data, inputs, scenario.theme),
    cardFormat: inputs.cardFormat,
    cardResolution: inputs.cardResolution
  })
  return {
    ...card,
    bytes: fs.statSync(file).size,
    renderMs: Math.round(performance.now() - started)
  }
}

// Writes each file before checking it, so a leak is visible in the artifact.
async function writeTextOutputs(outDir, text) {
  const inputs = scenarioInputs({ inputs: {} })
  for (const fileFormat of ['md', 'html']) {
    const content = await displayStats(
      { ...inputs, displayType: 'text', fileFormat },
      prepareData(...PROFILES.full())
    )
    text[fileFormat] = `full-text.${fileFormat}`
    fs.writeFileSync(path.join(outDir, text[fileFormat]), content)
    assertClean(`full text ${fileFormat}`, content)
  }
}

// Each browser takes the next scenario as soon as it is done with one. Results
// keep the order of the scenarios.
async function renderList(browsers, scenarios, outDir, results, stats) {
  const queue = scenarios.entries()
  await Promise.all(
    browsers.map(async browser => {
      for (const [index, scenario] of queue) {
        try {
          const card = await renderScenario(browser, scenario, outDir, stats)
          results[index] = { scenario, ...card }
        } catch (error) {
          results[index] = { scenario, error: error.message }
        }
      }
    })
  )
}

// Never rejects: a fetch failure is recorded in `live`.
async function fetchLive(live) {
  try {
    return await withDeadline(
      fetchLiveStats(live.username),
      LIVE_FETCH_TIMEOUT_MS,
      'live fetch'
    )
  } catch (error) {
    live.error = `fetch: ${error.message}`
    return null
  }
}

async function renderAll(outDir, results, live) {
  const launches = await Promise.allSettled(
    Array.from({ length: BROWSERS }, launchBrowser)
  )
  const browsers = launches.flatMap(({ value }) => value ?? [])
  try {
    // Fewer browsers are only slower, so one is enough.
    const failed = launches.filter(({ status }) => status === 'rejected')
    for (const { reason } of failed) {
      console.log(`! browser not started: ${reason.message}`)
    }
    if (browsers.length === 0) throw failed[0].reason
    // The profile is fetched while the fixture cards render.
    const liveStats = live && fetchLive(live)
    await renderList(browsers, SCENARIOS, outDir, results)
    const stats = await liveStats
    if (stats) {
      await renderList(browsers, LIVE_SCENARIOS, outDir, live.results, stats)
    }
  } finally {
    await Promise.all(browsers.map(browser => browser.close()))
  }
}

// The manifest is always written, even when rendering stopped early, so the
// PR comment can say what failed instead of keeping older cards.
async function main() {
  const args = process.argv.slice(2)
  const outDir = parseOutDir(args)
  const liveUsername = parseLiveUsername(args)
  const live = liveUsername && { username: liveUsername, results: [] }
  fs.mkdirSync(outDir, { recursive: true })
  const started = performance.now()
  const text = {}
  const results = []
  const errors = []

  try {
    await writeTextOutputs(outDir, text)
  } catch (error) {
    errors.push(`text output: ${error.message}`)
  }
  try {
    await renderAll(outDir, results, live)
  } catch (error) {
    errors.push(`browser: ${error.message}`)
  }
  SCENARIOS.forEach((scenario, index) => {
    results[index] ??= { scenario, error: 'not rendered' }
  })

  const manifest = buildManifest({
    results,
    text,
    errors,
    live: live && {
      ...live,
      error:
        live.error ??
        (live.results.length === 0 ? 'browser did not start' : null)
    },
    totalMs: Math.round(performance.now() - started),
    generatedAt: new Date().toISOString()
  })
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  )
  fs.writeFileSync(path.join(outDir, 'summary.md'), buildSummary(manifest))

  for (const error of manifest.errors) console.log(`! ${error}`)
  for (const scenario of manifest.scenarios) {
    const status = scenario.error
      ? `FAIL ${scenario.error}`
      : `${scenario.width}x${scenario.height} ${scenario.renderMs} ms`
    console.log(`${scenario.id}: ${status}`)
    for (const warning of scenario.warnings) console.log(`  ! ${warning}`)
  }
  if (manifest.live) {
    if (manifest.live.error) console.log(`! live: ${manifest.live.error}`)
    for (const scenario of manifest.live.scenarios) {
      console.log(
        `${scenario.id}: ${scenario.error ? `FAIL ${scenario.error} (not a check)` : `${scenario.width}x${scenario.height} ${scenario.renderMs} ms`}`
      )
    }
  }
  if (!manifest.ok) {
    console.error(`Card previews: FAIL - ${outDir}`)
    process.exit(1)
  }
  console.log(`Card previews: PASS (${SCENARIOS.length}) - ${outDir}`)
  // A live fetch abandoned at its deadline may still have sockets open.
  process.exit(0)
}

main().catch(error => {
  console.error(`Card previews: FAIL - ${error.stack || error.message}`)
  process.exit(1)
})
