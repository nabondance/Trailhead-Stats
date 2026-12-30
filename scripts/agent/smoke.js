// Live read-only run: fetches and renders, never calls updateFile.
import { loadInputs } from './lib/inputs.js'
import { findRenderIssues, findOutputIssues } from './lib/render-issues.js'
import { fetchLiveStats } from './lib/live-stats.js'
import { fetchMvpStatus } from '../../src/mvpStatus.js'
import { fetchSfdxHardis } from '../../src/sfdxHardis.js'
import { displayStats, prepareData } from '../../src/displayStats.js'
import { toStatsOutput } from '../../src/statsOutput.js'
import { generateHtmlContent } from '../../src/card/html.js'

function fail(problems) {
  console.error(`Smoke: FAIL (${problems.length})`)
  for (const problem of problems) console.error(`- ${problem}`)
  process.exit(1)
}

// The fetchers throw once retries are exhausted, which main() reports. This
// also records GraphQL errors that a retry recovered from, so a flaky API
// still fails the smoke run.
function watchFetchFailures() {
  const failures = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (...args) => {
    const response = await realFetch(...args)
    const body = await response
      .clone()
      .json()
      .catch(() => null)
    if (body?.errors?.length) {
      failures.push(`GraphQL errors: ${JSON.stringify(body.errors)}`)
    }
    return response
  }
  return failures
}

async function main() {
  const username = process.argv[2] || 'nabondance'
  const inputs = loadInputs({
    'trailhead-username': username,
    'show-sfdx-hardis': 'visible',
    commit: 'false'
  })
  const failures = watchFetchFailures()

  const stats = await fetchLiveStats(username)
  if (failures.length > 0) fail(failures)
  const problems = []

  // After the check above: an error here only means no label and no badge. The
  // two services are optional, so their failures are a line in the log.
  const cardInputs = { ...inputs, displayType: 'card' }
  const isMvp = await fetchMvpStatus(cardInputs)
  const sfdxHardis = await fetchSfdxHardis(cardInputs)
  const data = prepareData(...stats, { isMvp, sfdxHardis })
  const render = (displayType, fileFormat) =>
    displayStats({ ...inputs, displayType, fileFormat }, data)

  problems.push(...findOutputIssues(toStatsOutput(username, data)))

  const outputs = {
    'text/md': await render('text', 'md'),
    'text/html': await render('text', 'html'),
    'card/light': generateHtmlContent(data, inputs, 'light'),
    'card/dark': generateHtmlContent(data, inputs, 'dark')
  }
  for (const [label, content] of Object.entries(outputs)) {
    problems.push(...findRenderIssues(label, content))
  }
  if (problems.length > 0) fail(problems)

  console.log(
    `Smoke: PASS (${username}: ${data.rank}, ${data.nbBadges} badges, ${data.points} points${isMvp ? ', MVP' : ''}${sfdxHardis ? `, ${sfdxHardis.name}` : ''})`
  )
}

main().catch(error => fail([error.stack || error.message]))
