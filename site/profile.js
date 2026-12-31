// The real profile of the user, for the preview. Trailhead does not let another
// website read it, so Trailhead Banner, of the same author, does it.
import { prepareData } from '../src/prepareData.js'

const PROFILE_API = 'https://thb.nabondance.me/api/stats/profile'
const TIMEOUT_MS = 30000
// How many of the latest badges it gives. They are counted from the rank.
const LATEST_BADGES = 50

const MESSAGES = {
  username: 'This is not a Trailhead username.',
  'not-found':
    'No Trailhead profile has this username. It is the last part of the address of your profile.',
  private:
    'This profile is private. Make it public on Trailhead, then try again.'
}
const UNAVAILABLE =
  'Your card could not be loaded. Try again in a minute, or go on with the example: the workflow does not need it.'

const awards = (list, stats) => ({
  data: {
    profile: {
      trailheadStats: stats,
      earnedAwards: {
        edges: list.map(({ title, icon }) => ({
          node: { award: { title, icon } }
        }))
      }
    }
  }
})

// In the shapes that the action gets from Trailhead, so the card is the same.
function toCardData(profile) {
  const { stats, badges, superbadges, eventBadges, superbadgeCount } = profile
  const data = prepareData(
    { data: { profile: { trailheadStats: stats } } },
    awards(badges),
    awards(superbadges, { superbadgeCount }),
    awards(eventBadges),
    {
      data: {
        profile: { credential: { certifications: profile.certifications } }
      }
    },
    {
      data: {
        profile: {
          earnedSkills: profile.skills.map(({ name, points }) => ({
            skill: { name },
            earnedPointsSum: points
          }))
        }
      }
    },
    {
      data: { earnedStamps: { edges: profile.stamps.map(node => ({ node })) } }
    },
    { isMvp: profile.isMvp, sfdxHardis: profile.sfdxHardis }
  )
  if (![data.nbBadges, data.points, data.trails].every(Number.isInteger)) {
    throw new Error('A counter is missing')
  }
  // Only the latest badges are read. The others count, and have nothing to draw.
  const missing = Math.max(0, data.nbBadges - data.badgeDetails.length)
  data.badgeDetails.push(...Array.from({ length: missing }, () => ({})))
  return data
}

// The data of the card, or an error with a message for the user.
async function loadProfile(username) {
  let response
  let body
  try {
    response = await fetch(PROFILE_API, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(TIMEOUT_MS)
    })
    body = await response.json()
    if (response.ok) return toCardData(body)
  } catch {
    throw new Error(UNAVAILABLE)
  }
  throw new Error(
    Object.hasOwn(MESSAGES, body?.error) ? MESSAGES[body.error] : UNAVAILABLE
  )
}

export { LATEST_BADGES, PROFILE_API, loadProfile, toCardData }
