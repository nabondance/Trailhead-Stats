// Live read-only run: fetches and renders, never calls updateFile.
import { loadInputs } from './lib/inputs.js'
import { findRenderIssues, findOutputIssues } from './lib/render-issues.js'
import {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from '../../src/getStats.js'
import { fetchMvpStatus } from '../../src/mvpStatus.js'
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
  const logError = console.error
  console.error = (...args) => {
    if (String(args[0]).startsWith('Error fetching data')) {
      failures.push(`fetch failed: ${args[1]?.message ?? args[1]}`)
    } else {
      logError(...args)
    }
  }
  return failures
}

async function main() {
  const username = process.argv[2] || 'nabondance'
  const base = { 'trailhead-username': username, commit: 'false' }
  const inputs = loadInputs(base)
  const failures = watchFetchFailures()

  const rank = await fetchTrailblazerRankInfo(username)
  const profile = rank?.data?.profile
  const problems = [...failures]
  if (profile?.__typename === 'PrivateProfile') {
    problems.push(`${username} has a private profile`)
  }
  if (!profile?.trailheadStats) problems.push('rank: trailheadStats is null')
  if (problems.length > 0) fail(problems)

  const stats = [
    rank,
    await fetchTrailblazerBadgesInfo(username),
    await fetchTrailblazerSuperBadgesInfo(username),
    await fetchTrailblazerEventBadgesInfo(username),
    await fetchTrailblazerCertifsInfo(username),
    await fetchTrailblazerSkillsInfo(username),
    await fetchTrailblazerEarnedStampsInfo(username)
  ]
  if (failures.length > 0) fail(failures)

  // After the check above: an error here only means no label.
  const isMvp = await fetchMvpStatus({ ...inputs, displayType: 'card' })
  const data = prepareData(...stats, { isMvp })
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
    `Smoke: PASS (${username}: ${data.rank}, ${data.nbBadges} badges, ${data.points} points${isMvp ? ', MVP' : ''})`
  )
}

main().catch(error => fail([error.stack || error.message]))
