// Renders every scenario in scenarios.js to PNG from fixtures (no Trailhead
// API), plus the text outputs of the full profile, and writes manifest.json
// and summary.md. Exits 1 if any scenario fails or leaks undefined/null/NaN.
// Usage: node scripts/ci/card-previews.js [--out dir]
const fs = require('fs')
const path = require('path')
const { performance } = require('perf_hooks')
const { ROOT } = require('../agent/lib/action-yml')
const { findRenderIssues } = require('../agent/lib/render-issues')
const { launchBrowser, renderCardPng } = require('../agent/lib/card-render')
const { displayStats } = require('../../src/displayStats')
const { generateHtmlContent } = require('../../src/cardGenerator')
const {
  PROFILES,
  SCENARIOS,
  scenarioInputs,
  pngName,
  buildManifest,
  buildSummary
} = require('./scenarios')

const SET_CONTENT_TIMEOUT_MS = 60000

function parseOutDir(args) {
  const index = args.indexOf('--out')
  if (index === -1) return path.join(ROOT, '.agent-output', 'card-previews')
  if (!args[index + 1]) throw new Error('--out needs a folder')
  return path.resolve(args[index + 1])
}

function assertClean(label, content) {
  const issues = findRenderIssues(label, content)
  if (issues.length > 0) throw new Error(issues.join('; '))
}

async function renderScenario(browser, scenario, outDir) {
  const started = performance.now()
  const inputs = scenarioInputs(scenario)
  const data = await displayStats(
    { ...inputs, displayType: 'output' },
    ...PROFILES[scenario.profile]()
  )
  const html = generateHtmlContent(data, inputs, scenario.theme)
  assertClean(`${scenario.id} card`, html)
  const file = path.join(outDir, pngName(scenario))
  const card = await renderCardPng(browser, html, file, {
    timeout: SET_CONTENT_TIMEOUT_MS
  })
  return {
    ...card,
    bytes: fs.statSync(file).size,
    renderMs: Math.round(performance.now() - started)
  }
}

async function writeTextOutputs(outDir) {
  const inputs = scenarioInputs({ inputs: {} })
  const text = {}
  for (const fileFormat of ['md', 'html']) {
    const content = await displayStats(
      { ...inputs, displayType: 'text', fileFormat },
      ...PROFILES.full()
    )
    assertClean(`full text ${fileFormat}`, content)
    text[fileFormat] = `full-text.${fileFormat}`
    fs.writeFileSync(path.join(outDir, text[fileFormat]), content)
  }
  return text
}

async function main() {
  const outDir = parseOutDir(process.argv.slice(2))
  fs.mkdirSync(outDir, { recursive: true })
  const started = performance.now()

  const text = await writeTextOutputs(outDir)
  const results = []
  const browser = await launchBrowser()
  try {
    for (const scenario of SCENARIOS) {
      try {
        results.push({
          scenario,
          ...(await renderScenario(browser, scenario, outDir))
        })
      } catch (error) {
        results.push({ scenario, error: error.message })
      }
    }
  } finally {
    await browser.close()
  }

  const manifest = buildManifest({
    results,
    text,
    totalMs: Math.round(performance.now() - started),
    generatedAt: new Date().toISOString()
  })
  fs.writeFileSync(
    path.join(outDir, 'manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  )
  fs.writeFileSync(path.join(outDir, 'summary.md'), buildSummary(manifest))

  for (const scenario of manifest.scenarios) {
    const status = scenario.error
      ? `FAIL ${scenario.error}`
      : `${scenario.width}x${scenario.height} ${scenario.renderMs} ms`
    console.log(`${scenario.id}: ${status}`)
    for (const warning of scenario.warnings) console.log(`  ! ${warning}`)
  }
  if (!manifest.ok) {
    console.error(`Card previews: FAIL - ${outDir}`)
    process.exit(1)
  }
  console.log(`Card previews: PASS (${SCENARIOS.length}) - ${outDir}`)
}

main().catch(error => {
  console.error(`Card previews: FAIL - ${error.stack || error.message}`)
  process.exit(1)
})
