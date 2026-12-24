// The sfdx-hardis training badge of Cloudity. A training, not a Salesforce
// certification, so it never counts as one. Same checks as Trailhead-Banner.
import * as core from '@actions/core'
import { fetchOptional } from './optionalFetch.js'

const ORIGIN = 'https://sfdx-hardis-training.cloudity.com'
const USERNAME = /^[a-z0-9._-]{1,60}$/
const MAX_NAME_LENGTH = 100
// The images weigh 4 to 6 KB.
const MAX_IMAGE_BYTES = 100000

const imageUrl = level => `${ORIGIN}/badges/img/banner-level-${level}.svg`

const isText = value => typeof value === 'string' && value.trim() !== ''

function isVerified(badge) {
  return (
    badge?.type === 'Achievement' &&
    [1, 2, 3].includes(badge.level) &&
    isText(badge.name) &&
    badge.name.trim().length <= MAX_NAME_LENGTH &&
    isText(badge.issuedOn) &&
    Number.isInteger(badge.checksTotal) &&
    badge.checksTotal > 0 &&
    badge.checksPassed === badge.checksTotal &&
    badge.issuer?.name === 'Cloudity' &&
    badge.issuer.course === ORIGIN &&
    // The exact address, so nothing else can ever be loaded.
    badge.bannerImage === imageUrl(badge.level)
  )
}

// The highest verified level of this record, or null. `username` is in lower
// case.
function highestBadge(record, username) {
  const owner = record?.trailblazer
  if (!isText(owner) || owner.trim().toLowerCase() !== username) return null
  if (!Array.isArray(record.badges)) return null
  const [best] = record.badges
    .filter(isVerified)
    .sort((a, b) => b.level - a.level)
  return best ? { name: best.name.trim(), level: best.level } : null
}

// A redirect could lead to any other host.
const get = (url, signal) => fetch(url, { signal, redirect: 'error' })

function checkStatus(response) {
  if (!response.ok) throw new Error(`status code ${response.status}`)
}

async function fetchBadge(username, signal) {
  const response = await get(
    `${ORIGIN}/badges/${encodeURIComponent(username)}.json`,
    signal
  )
  if (response.status === 404) {
    core.info(`No sfdx-hardis training badge for ${username}.`)
    return null
  }
  checkStatus(response)
  const badge = highestBadge(await response.json(), username)
  if (!badge) throw new Error('the record has no valid badge')
  return badge
}

// Embedded in the card as a data: URL. Loaded by Chromium instead, a host that
// does not answer would hold the card back until its render times out.
async function fetchImage(level, signal) {
  const response = await get(imageUrl(level), signal)
  checkStatus(response)
  if (!response.headers.get('content-type')?.startsWith('image/svg+xml')) {
    throw new Error('the image is not an SVG')
  }
  const bytes = Buffer.from(await response.arrayBuffer())
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('the image is too large')
  return `data:image/svg+xml;base64,${bytes.toString('base64')}`
}

// The compact card has a fixed content, and the `stats` output only holds
// Trailhead data.
function showsSfdxHardis({ showSfdxHardis, displayType, cardLayout }) {
  if (showSfdxHardis !== 'visible') return false
  return (
    displayType === 'text' ||
    (displayType === 'card' && cardLayout !== 'compact')
  )
}

// Null when it is not asked for, when there is no badge and when it cannot be
// read. Without its image, the badge still has its name.
async function fetchSfdxHardis(inputs, signal) {
  if (!showsSfdxHardis(inputs)) return null
  const username = inputs.trailheadUsername.trim().toLowerCase()
  if (!USERNAME.test(username)) return null
  const badge = await fetchOptional(
    'The sfdx-hardis training badge',
    abort => fetchBadge(username, abort),
    signal
  )
  if (!badge || inputs.displayType !== 'card') return badge
  const image = await fetchOptional(
    'The image of the sfdx-hardis training badge',
    abort => fetchImage(badge.level, abort),
    signal
  )
  return { ...badge, imageUrl: image }
}

export { fetchSfdxHardis, highestBadge }
