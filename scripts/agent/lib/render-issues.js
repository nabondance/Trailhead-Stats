import { isDeepStrictEqual } from 'util'

// Finds values that leaked into rendered output as literal text.
const PATTERNS = [
  { label: 'undefined', regex: /\bundefined\b/ },
  { label: 'NaN', regex: /\bNaN(?:px)?\b/ },
  { label: 'null', regex: /(?:>|="|:\s)null(?:<|"|\s|$)/m }
]

function findRenderIssues(label, content) {
  const issues = []
  for (const { label: kind, regex } of PATTERNS) {
    const match = regex.exec(content)
    if (match) {
      const start = Math.max(0, match.index - 40)
      const excerpt = content
        .slice(start, match.index + match[0].length + 20)
        .replace(/\s+/g, ' ')
      issues.push(`${label}: literal ${kind} near "${excerpt}"`)
    }
  }
  return issues
}

const REQUIRED = [
  'username',
  'rank',
  'rankIconUrl',
  'points',
  'trails',
  'skills'
]
const SECTIONS = [
  'badges',
  'superbadges',
  'eventBadges',
  'certifications',
  'stamps'
]

// Checks the `stats` output: required fields set, and nothing that JSON would
// drop or change, such as undefined or NaN.
function findOutputIssues(output) {
  const required = [
    ...REQUIRED.map(name => [name, output[name]]),
    ...SECTIONS.flatMap(name => [
      [`${name}.count`, output[name]?.count],
      [`${name}.items`, output[name]?.items]
    ])
  ]
  const issues = required
    .filter(([, value]) => value === undefined || value === null)
    .map(([name]) => `output: ${name} is missing`)
  // An item without a title is an award that Trailhead did not fill.
  for (const name of SECTIONS) {
    const empty = (output[name]?.items ?? []).filter(item => !item.title)
    if (empty.length > 0) {
      issues.push(`output: ${empty.length} of ${name}.items have no title`)
    }
  }
  if (!isDeepStrictEqual(JSON.parse(JSON.stringify(output)), output)) {
    issues.push('output: does not survive a JSON round trip')
  }
  return issues
}

export { findRenderIssues, findOutputIssues }
