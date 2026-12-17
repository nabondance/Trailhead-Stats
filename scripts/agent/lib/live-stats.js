// Fetches every stat the action needs for one public Trailhead profile, the
// same calls as src/main.js. Throws on a private or missing profile.
const {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgesInfo,
  fetchTrailblazerSuperBadgesInfo,
  fetchTrailblazerEventBadgesInfo,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} = require('../../../src/getStats')

async function fetchLiveStats(username) {
  const rank = await fetchTrailblazerRankInfo(username)
  const profile = rank?.data?.profile
  if (profile?.__typename === 'PrivateProfile') {
    throw new Error(`${username} has a private profile`)
  }
  if (!profile?.trailheadStats) throw new Error('rank: trailheadStats is null')
  return [
    rank,
    await fetchTrailblazerBadgesInfo(username),
    await fetchTrailblazerSuperBadgesInfo(username),
    await fetchTrailblazerEventBadgesInfo(username),
    await fetchTrailblazerCertifsInfo(username),
    await fetchTrailblazerSkillsInfo(username),
    await fetchTrailblazerEarnedStampsInfo(username)
  ]
}

module.exports = { fetchLiveStats }
