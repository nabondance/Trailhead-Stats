// The Salesforce MVP status, from the Trailblazer Community. The community is
// read-only since 2026-10-30 and its API may disappear, so this is optional.
import * as core from '@actions/core'
import { fetchOptional, readJson } from './optionalFetch.js'
import { GET_MVP_STATUS } from './queries.js'

const COMMUNITY_ENDPOINT = 'https://community.api.trailhead.com/graphql'

async function readMvpStatus(username, signal) {
  const response = await fetch(COMMUNITY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: GET_MVP_STATUS,
      variables: { userSlug: username }
    }),
    signal,
    redirect: 'error'
  })
  if (!response.ok) throw new Error(`status code ${response.status}`)
  const body = await readJson(response)
  const errors = Array.isArray(body?.errors) ? body.errors : []
  // Not everyone with a Trailhead profile is in the community.
  if (errors.some(error => error?.extensions?.code === 'USER_NOT_FOUND')) {
    return false
  }
  if (errors.length > 0) {
    throw new Error(errors.map(error => error?.message).join('; '))
  }
  const isMvp = body?.data?.profileData?.isMvp
  if (typeof isMvp !== 'boolean') throw new Error('the answer has no status')
  return isMvp
}

// The compact card has a fixed content, and the `stats` output only holds
// Trailhead data.
function showsMvp({ showMvp, displayType, cardLayout }) {
  if (showMvp !== 'visible') return false
  return (
    displayType === 'text' ||
    (displayType === 'card' && cardLayout !== 'compact')
  )
}

// True only for a confirmed MVP: false when it is hidden or cannot be read. It is
// on by default, so a failure is no warning: most users are not MVPs.
async function fetchMvpStatus(inputs, signal) {
  if (!showsMvp(inputs)) return false
  const isMvp = await fetchOptional(
    'The MVP status',
    abort => readMvpStatus(inputs.trailheadUsername, abort),
    signal,
    core.info
  )
  return isMvp === true
}

export { fetchMvpStatus }
