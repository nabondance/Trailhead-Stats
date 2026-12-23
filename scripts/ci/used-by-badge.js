// Prints the shields.io endpoint JSON for the "used by" badge. The count comes
// from the public dependents page, as GitHub has no API for it. Exits 1 when
// the page has no usable count, so the badge keeps its last good value.
// Usage: node scripts/ci/used-by-badge.js [owner/repo]
import { fileURLToPath } from 'url'

const DEFAULT_REPO = 'nabondance/Trailhead-Stats'
const TIMEOUT_MS = 30000

// Matches the exact link: the page header repeats the page URL in other links.
// This repo uses its own action, so 0 also means that the page changed.
function parseRepositoryCount(html) {
  const link = html.match(
    /<a\b[^>]*\shref="[^"?]*\/network\/dependents\?dependent_type=REPOSITORY"[^>]*>([\s\S]*?)<\/a>/
  )
  const text = link?.[1].replace(/<[^>]*>/g, ' ')
  const count = text?.match(/^\s*(\d[\d,]*)\s+Repositor(?:y|ies)\s*$/)
  const value = count ? Number(count[1].replaceAll(',', '')) : 0
  if (value === 0) {
    throw new Error('No repository count on the dependents page')
  }
  return value
}

function buildBadge(count) {
  return {
    schemaVersion: 1,
    label: 'used by',
    message: `${count} ${count === 1 ? 'repository' : 'repositories'}`,
    color: 'blue'
  }
}

async function main(repo = DEFAULT_REPO) {
  const response = await fetch(
    `https://github.com/${repo}/network/dependents?dependent_type=REPOSITORY`,
    { signal: AbortSignal.timeout(TIMEOUT_MS) }
  )
  if (!response.ok) {
    throw new Error(`The dependents page returned HTTP ${response.status}`)
  }
  const count = parseRepositoryCount(await response.text())
  console.log(JSON.stringify(buildBadge(count)))
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  main(process.argv[2]).catch(error => {
    console.error(error.message)
    process.exitCode = 1
  })
}

export { parseRepositoryCount, buildBadge }
