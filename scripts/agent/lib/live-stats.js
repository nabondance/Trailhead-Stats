// Fetches every stat the action needs for one public Trailhead profile, the
// Trailhead calls of src/main.js. The optional ones, from other services, are
// left to the caller. Throws on a private or missing profile.
import {
  fetchTrailblazerRankInfo,
  fetchTrailblazerBadgeLists,
  fetchTrailblazerCertifsInfo,
  fetchTrailblazerSkillsInfo,
  fetchTrailblazerEarnedStampsInfo
} from '../../../src/getStats.js'

async function fetchLiveStats(username) {
  const rank = await fetchTrailblazerRankInfo(username)
  const profile = rank?.data?.profile
  if (profile?.__typename === 'PrivateProfile') {
    throw new Error(`${username} has a private profile`)
  }
  if (!profile?.trailheadStats) throw new Error('rank: trailheadStats is null')
  return [
    rank,
    ...(await fetchTrailblazerBadgeLists(username)),
    await fetchTrailblazerCertifsInfo(username),
    await fetchTrailblazerSkillsInfo(username),
    await fetchTrailblazerEarnedStampsInfo(username)
  ]
}

export { fetchLiveStats }
