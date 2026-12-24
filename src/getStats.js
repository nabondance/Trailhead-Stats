import http from 'node:http'
import * as core from '@actions/core'
import {
  GET_TRAILBLAZER_RANK,
  GET_TRAILBLAZER_BADGES,
  GET_TRAILBLAZER_CERTIFS,
  GET_TRAILBLAZER_SKILLS,
  GET_TRAILBLAZER_EARNED_STAMPS
} from './queries.js'

const PROFILE_ENDPOINT = 'https://profile.api.trailhead.com/graphql'
const MOBILE_ENDPOINT = 'https://mobile.api.trailhead.com/graphql'
const PAGE_SIZE = 100
// The API fills at most 50 awards per request: in a larger page, the others come
// back with `award: null`, so without a title or an icon.
const AWARD_PAGE_SIZE = 50
const AWARD_PAGES_AT_ONCE = 6
// 5,000 badges. Above it, the announced total is not trusted.
const MAX_AWARD_PAGES = 100
// Every `award.type` seen so far. The superbadges and the event badges are
// sorted out of the full list by type.
const AWARD_TYPES = ['MODULE', 'PROJECT', 'SUPERBADGE', 'EVENT']

// Every fetch fails closed: an error or an incomplete response is retried, then
// thrown, so a broken card is never rendered or committed. Mutable so tests can
// run without waiting.
const retryConfig = {
  delaysMs: [2000, 5000],
  timeoutMs: 30000
}

class TrailheadApiError extends Error {
  constructor(message, { retryable = true } = {}) {
    super(message)
    this.name = 'TrailheadApiError'
    this.retryable = retryable
  }
}

// Waits `ms`, or rejects with the abort reason as soon as `signal` aborts, so
// a cancelled fetch does not sit out its retry delay.
function sleep(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(signal.reason)
      return
    }
    const onAbort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

function describeFetchError(error) {
  if (error?.name === 'TimeoutError') {
    return `timeout of ${retryConfig.timeoutMs}ms exceeded`
  }
  // Network failures are a TypeError('fetch failed') with the reason in cause.
  const cause = error?.cause?.message
  return cause ? `${error.message} (${cause})` : String(error?.message ?? error)
}

// Node's fetch ignores HTTPS_PROXY unless NODE_USE_ENV_PROXY=1 is set when the
// process starts, which an action cannot do, so self-hosted runners behind a
// proxy would fail every request. Like axios before, only the HTTPS proxy is
// used: every Trailhead endpoint is HTTPS, and leaving HTTP_PROXY out keeps the
// global http agent, and so Puppeteer's ws://127.0.0.1 link, off the proxy.
function configureProxy(env = process.env) {
  const httpsProxy = env.https_proxy || env.HTTPS_PROXY
  // NODE_USE_ENV_PROXY=1 means Node already applies the proxy variables.
  if (!httpsProxy || env.NODE_USE_ENV_PROXY === '1') return false
  if (typeof http.setGlobalProxyFromEnv !== 'function') {
    core.warning(
      `HTTPS_PROXY is set, but Node ${process.version} cannot apply it to fetch (Node 24.14.0 or later is needed). Requests to Trailhead will not use the proxy.`
    )
    return false
  }
  http.setGlobalProxyFromEnv({
    HTTPS_PROXY: httpsProxy,
    NO_PROXY: env.no_proxy || env.NO_PROXY
  })
  return true
}

let proxyConfigured = false

// Before the first request, whichever it is.
function ensureProxy() {
  if (proxyConfigured) return
  proxyConfigured = true
  configureProxy()
}

// The GraphQL errors that must fail the request. The Agentblazer levels are the
// only optional data: an error on them alone gives no level instead of failing
// the run of every user, most of whom do not show it.
function requiredErrors(body) {
  const errors = Array.isArray(body?.errors) ? body.errors : []
  const stats = body?.data?.profile?.trailheadStats
  const required = errors.filter(
    e => !(Array.isArray(e?.path) && e.path.includes('learnerStatusLevels'))
  )
  if (!stats || required.length > 0 || errors.length === 0) return errors
  stats.learnerStatusLevels = null
  core.warning(
    `Trailhead could not return the Agentblazer levels, none is shown: ${errors.map(e => e.message).join('; ')}`
  )
  return []
}

// `signal` is optional: when it aborts, the request stops and rejects with its
// reason, which is not retried.
async function postGraphql(endpoint, query, variables, signal) {
  ensureProxy()
  // One controller per request, aborted by the timeout or by `signal`. Linked
  // by hand: AbortSignal.any can lose its link to `signal` once garbage
  // collected, and then the request would not be cancelled.
  const controller = new AbortController()
  const timer = setTimeout(() => {
    controller.abort(
      new DOMException('The operation timed out.', 'TimeoutError')
    )
  }, retryConfig.timeoutMs)
  const cancel = () => controller.abort(signal.reason)
  signal?.addEventListener('abort', cancel, { once: true })
  let body
  try {
    // The timeout covers the response and reading its body.
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: controller.signal
    })
    if (!response.ok) {
      response.body?.cancel().catch(() => {})
      const status = response.status
      // Other 4xx answers will not change on a retry.
      const retryable = status >= 500 || status === 408 || status === 429
      throw new TrailheadApiError(
        `request failed: Request failed with status code ${status}`,
        { retryable }
      )
    }
    body = await response.json()
  } catch (error) {
    if (signal?.aborted) throw signal.reason
    if (error instanceof TrailheadApiError) throw error
    // Network errors, timeouts and unparsable bodies are all retried.
    throw new TrailheadApiError(`request failed: ${describeFetchError(error)}`)
  } finally {
    clearTimeout(timer)
    signal?.removeEventListener('abort', cancel)
  }

  // GraphQL errors come back with HTTP 200, so they need their own check.
  const errors = requiredErrors(body)
  if (errors.length > 0) {
    const notFound = errors.some(e => e.extensions?.code === 'NOT_FOUND')
    const messages = errors.map(e => e.message).join('; ')
    throw new TrailheadApiError(
      notFound
        ? `profile not found (${messages})`
        : `GraphQL error: ${messages}`,
      { retryable: !notFound }
    )
  }
  if (!body?.data) {
    throw new TrailheadApiError('response has no data')
  }
  return body.data
}

// One request, retried with backoff. `validate` throws when the payload is
// incomplete (for example `trailheadStats: null`) and returns what to keep.
// Once `signal` aborts, it stops quietly: no further attempt, wait or warning,
// and it rejects with the abort reason. `retry: false` makes a single attempt.
async function request(
  label,
  username,
  endpoint,
  query,
  variables,
  validate,
  signal,
  retry = true
) {
  const attempts = retry ? retryConfig.delaysMs.length + 1 : 1
  for (let attempt = 1; ; attempt++) {
    signal?.throwIfAborted()
    try {
      return validate(await postGraphql(endpoint, query, variables, signal))
    } catch (error) {
      if (signal?.aborted) throw signal.reason
      if (error.retryable === false || attempt >= attempts) {
        const tries = attempt > 1 ? ` after ${attempt} attempts` : ''
        throw new Error(
          `Could not fetch Trailhead ${label} for "${username}"${tries}: ${error.message}`
        )
      }
      const delay = retryConfig.delaysMs[attempt - 1]
      core.warning(
        `Trailhead ${label} for "${username}": ${error.message}. Retrying in ${delay} ms (${attempt + 1}/${attempts}).`
      )
      await sleep(delay, signal)
    }
  }
}

function incomplete(what) {
  return new TrailheadApiError(`incomplete response, ${what} is missing`)
}

function publicProfile(data) {
  const profile = data.profile
  if (!profile) throw incomplete('profile')
  if (profile.__typename === 'PrivateProfile') {
    throw new TrailheadApiError(
      'the profile is private, make it public on Trailhead',
      { retryable: false }
    )
  }
  return profile
}

function hasPage(connection) {
  return Array.isArray(connection?.edges) && connection.pageInfo
}

// Follows `pageInfo` until the last page. Any failed page fails the whole
// fetch, so counts are never silently low. Null when a page repeats an item of
// an earlier one: the list moved during the read. The API then gives page 1
// again, because the last item of page 1 is now on page 2.
async function readPages(fetchPage, firstPage) {
  let edges = []
  let pageInfo = null
  let first = null
  const seen = new Set()
  const seenIds = new Set()
  do {
    const page =
      first || !firstPage
        ? await fetchPage(pageInfo ? pageInfo.endCursor : null)
        : firstPage
    first = first || page
    // Stamps have no id, and their cursors do not depend on a page number.
    const ids = page.connection.edges
      .map(edge => edge?.node?.id)
      .filter(Boolean)
    if (ids.some(id => seenIds.has(id))) return null
    ids.forEach(id => seenIds.add(id))
    edges = edges.concat(page.connection.edges)
    pageInfo = page.connection.pageInfo
    if (pageInfo.hasNextPage) {
      if (!pageInfo.endCursor || seen.has(pageInfo.endCursor)) {
        throw new Error('Trailhead pagination did not advance')
      }
      seen.add(pageInfo.endCursor)
    }
  } while (pageInfo.hasNextPage)
  return { first, edges, pageInfo }
}

// The first read of a list, and two more when it moves meanwhile.
const MAX_LIST_READS = 3

// Every page of a list, read again from a new page 1 when the list moved.
// `firstPage` is the first page, when it is already fetched.
async function fetchAllPages(fetchPage, firstPage) {
  for (let read = 1; read <= MAX_LIST_READS; read++) {
    const list = await readPages(fetchPage, read === 1 ? firstPage : undefined)
    if (list) return list
    core.debug(`The list moved during read ${read}/${MAX_LIST_READS}`)
  }
  throw new Error(
    `The Trailhead list kept changing during ${MAX_LIST_READS} reads, run the action again`
  )
}

// The cursors of the award pages 2 to `count`, built from the one that ends page
// 1: base64 JSON with the last award id (`s`), the page size (`pp`) and the page
// number (`pn`). The API returns page `pn` when `s` is not on it, and what
// follows `s` when it is, so page 2 needs the original cursor. This format is
// not documented: null when it is not the expected one.
function awardPageCursors(endCursor, count) {
  let cursor
  try {
    cursor = JSON.parse(Buffer.from(endCursor, 'base64').toString())
  } catch {
    return null
  }
  if (!cursor?.s || cursor.pp !== AWARD_PAGE_SIZE || cursor.pn !== 1) {
    return null
  }
  const cursors = [endCursor]
  for (let pn = 3; pn <= count; pn++) {
    const json = JSON.stringify({ ...cursor, pn })
    cursors.push(Buffer.from(json).toString('base64url'))
  }
  return cursors
}

// The pages of these cursors, in order, a few at a time. No retry: the first
// failure cancels the requests in flight and is thrown once they have stopped.
async function fetchPagesAtOnce(fetchPage, cursors, signal) {
  signal?.throwIfAborted()
  const batch = new AbortController()
  const cancel = () => batch.abort(signal.reason)
  signal?.addEventListener('abort', cancel, { once: true })
  const pages = []
  let next = 0
  const worker = async () => {
    while (next < cursors.length && !batch.signal.aborted) {
      const index = next++
      try {
        pages[index] = await fetchPage(cursors[index], batch.signal, false)
      } catch (error) {
        batch.abort(error)
      }
    }
  }
  await Promise.all(Array.from({ length: AWARD_PAGES_AT_ONCE }, worker))
  signal?.removeEventListener('abort', cancel)
  batch.signal.throwIfAborted()
  return pages
}

// All the award pages at once, or null when they cannot be trusted. A wrong
// cursor gives a wrong page and no error, so the result only counts when it is
// provably complete: `total` different awards, and nothing after the last page.
async function fetchAwardPagesAtOnce(fetchPage, first, total, signal) {
  const count = Math.ceil(total / AWARD_PAGE_SIZE)
  // Up to two pages, one by one is as fast.
  if (!(count > 2 && count <= MAX_AWARD_PAGES)) return null
  if (!first.connection.pageInfo.hasNextPage) return null
  const cursors = awardPageCursors(first.connection.pageInfo.endCursor, count)
  if (!cursors) return null

  let pages
  try {
    pages = await fetchPagesAtOnce(fetchPage, cursors, signal)
  } catch (error) {
    signal?.throwIfAborted()
    core.debug(`Award pages at once: ${error.message}`)
    return null
  }
  const edges = [first, ...pages].flatMap(page => page.connection.edges)
  const ids = new Set(edges.map(edge => edge?.node?.id).filter(Boolean))
  const { pageInfo } = pages.at(-1).connection
  if (edges.length !== total || ids.size !== total || pageInfo.hasNextPage) {
    core.debug(
      `Award pages at once: ${edges.length} awards, ${ids.size} different, ${total} expected`
    )
    return null
  }
  return { first, edges, pageInfo }
}

// Every fetcher takes an optional AbortSignal. Aborting it cancels the
// request in flight, any retry wait and the remaining pages.
async function fetchTrailblazerRankInfo(trailheadUsername, signal) {
  const data = await request(
    'rank',
    trailheadUsername,
    PROFILE_ENDPOINT,
    GET_TRAILBLAZER_RANK,
    { hasSlug: true, slug: trailheadUsername },
    payload => {
      const stats = publicProfile(payload).trailheadStats
      if (!stats) throw incomplete('trailheadStats')
      if (!stats.rank?.title) throw incomplete('trailheadStats.rank')
      return payload
    },
    signal
  )
  return { data }
}

async function fetchAwards(trailheadUsername, label, filter, signal) {
  const fetchPage = (after, pageSignal = signal, retry = true) =>
    request(
      label,
      trailheadUsername,
      PROFILE_ENDPOINT,
      GET_TRAILBLAZER_BADGES,
      {
        count: AWARD_PAGE_SIZE,
        after,
        ...(filter ? { filter } : {}),
        hasSlug: true,
        slug: trailheadUsername
      },
      payload => {
        const profile = publicProfile(payload)
        if (!profile.trailheadStats) throw incomplete('trailheadStats')
        if (!hasPage(profile.earnedAwards)) throw incomplete('earnedAwards')
        return { profile, connection: profile.earnedAwards }
      },
      pageSignal,
      retry
    )
  const firstPage = await fetchPage(null)
  // The profile only gives the total of the unfiltered list.
  const total = filter
    ? undefined
    : firstPage.profile.trailheadStats.earnedBadgesCount
  const { first, edges, pageInfo } =
    (await fetchAwardPagesAtOnce(fetchPage, firstPage, total, signal)) ??
    (await fetchAllPages(fetchPage, firstPage))
  return {
    data: {
      profile: {
        __typename: first.profile.__typename,
        trailheadStats: first.profile.trailheadStats,
        earnedAwards: { edges, pageInfo }
      }
    }
  }
}

async function fetchTrailblazerBadgesInfo(trailheadUsername, signal) {
  return fetchAwards(trailheadUsername, 'badges', undefined, signal)
}

async function fetchTrailblazerSuperBadgesInfo(trailheadUsername, signal) {
  return fetchAwards(trailheadUsername, 'superbadges', 'SUPERBADGE', signal)
}

async function fetchTrailblazerEventBadgesInfo(trailheadUsername, signal) {
  return fetchAwards(trailheadUsername, 'event badges', 'EVENT', signal)
}

// The badges, the superbadges and the event badges, from the full list alone. The
// API filters the last two itself when the types cannot be trusted: one that is
// not known (it could be a new name for these), or a number of superbadges that
// is not the one of the profile.
async function fetchTrailblazerBadgeLists(trailheadUsername, signal) {
  const badges = await fetchTrailblazerBadgesInfo(trailheadUsername, signal)
  const { trailheadStats, earnedAwards } = badges.data.profile
  const typeOf = edge => edge?.node?.award?.type
  const ofType = type => ({
    data: {
      profile: {
        ...badges.data.profile,
        earnedAwards: {
          ...earnedAwards,
          edges: earnedAwards.edges.filter(edge => typeOf(edge) === type)
        }
      }
    }
  })
  const superBadges = ofType('SUPERBADGE')
  const unknown = earnedAwards.edges.find(
    edge => !AWARD_TYPES.includes(typeOf(edge))
  )
  const count = superBadges.data.profile.earnedAwards.edges.length
  if (!unknown && count === trailheadStats.superbadgeCount) {
    return [badges, superBadges, ofType('EVENT')]
  }
  core.debug(
    unknown
      ? `Badge lists: unknown award type ${typeOf(unknown)}`
      : `Badge lists: ${count} superbadges, ${trailheadStats.superbadgeCount} expected`
  )
  return [
    badges,
    ...(await Promise.all([
      fetchTrailblazerSuperBadgesInfo(trailheadUsername, signal),
      fetchTrailblazerEventBadgesInfo(trailheadUsername, signal)
    ]))
  ]
}

async function fetchTrailblazerCertifsInfo(trailheadUsername, signal) {
  const profile = await request(
    'certifications',
    trailheadUsername,
    PROFILE_ENDPOINT,
    GET_TRAILBLAZER_CERTIFS,
    { hasSlug: true, slug: trailheadUsername, count: PAGE_SIZE },
    payload => {
      const p = publicProfile(payload)
      if (!Array.isArray(p.credential?.certifications)) {
        throw incomplete('credential.certifications')
      }
      return p
    },
    signal
  )
  return {
    data: {
      profile: {
        __typename: profile.__typename,
        id: profile.id,
        credential: {
          messages: profile.credential.messages,
          messagesOnly: profile.credential.messagesOnly,
          brands: profile.credential.brands,
          certifications: profile.credential.certifications
        }
      }
    }
  }
}

async function fetchTrailblazerSkillsInfo(trailheadUsername, signal) {
  const profile = await request(
    'skills',
    trailheadUsername,
    PROFILE_ENDPOINT,
    GET_TRAILBLAZER_SKILLS,
    { hasSlug: true, slug: trailheadUsername },
    payload => {
      const p = publicProfile(payload)
      if (!Array.isArray(p.earnedSkills)) throw incomplete('earnedSkills')
      return p
    },
    signal
  )
  return {
    data: {
      profile: {
        __typename: profile.__typename,
        id: profile.id,
        earnedSkills: profile.earnedSkills
      }
    }
  }
}

async function fetchTrailblazerEarnedStampsInfo(trailheadUsername, signal) {
  const { edges, pageInfo } = await fetchAllPages(after =>
    request(
      'stamps',
      trailheadUsername,
      MOBILE_ENDPOINT,
      GET_TRAILBLAZER_EARNED_STAMPS,
      {
        first: PAGE_SIZE,
        count: PAGE_SIZE,
        after,
        hasSlug: true,
        slug: trailheadUsername
      },
      payload => {
        if (!hasPage(payload.earnedStamps)) throw incomplete('earnedStamps')
        return { connection: payload.earnedStamps }
      },
      signal
    )
  )
  return { data: { earnedStamps: { edges, pageInfo } } }
}

export {
  retryConfig,
  configureProxy,
  ensureProxy,
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerBadgeLists,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
}
