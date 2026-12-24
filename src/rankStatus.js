// The Agentblazer level and the progress to the next rank, from the
// `trailheadStats` of the rank query. Used by the card, which must also run in
// a browser: relative imports only.
import { formatNumber } from './format.js'

// The highest level earned in the current edition, or null. The API also flags
// the level in progress as active, so an active level is not always earned.
function currentAgentblazer(levels) {
  if (!Array.isArray(levels)) return null
  const [best] = levels
    .filter(
      level =>
        level?.statusName === 'Agentblazer' &&
        level.active === true &&
        (level.completedAt || level.progress >= 100) &&
        Number.isFinite(level.level)
    )
    .sort((a, b) => b.level - a.level)
  if (!best) return null
  return {
    title: best.title,
    level: best.level,
    edition: best.edition,
    // The round medal. The `imageUrl` of the API is a wide banner.
    imageUrl: best.medalImageUrl
  }
}

// For example `Legend 2026`.
function agentblazerLabel({ title, level, edition }) {
  return [title || `Level ${level}`, edition].filter(Boolean).join(' ')
}

// What is left before the next rank, or null at the top rank and when the API
// does not give both requirements. A rank needs its points and its badges, so
// the progress (0 to 1) since the current rank is the lesser of the two.
function nextRankProgress(stats) {
  const { rank, nextRank, earnedPointsSum, earnedBadgesCount } = stats
  if (!nextRank?.title) return null
  const { requiredPointsSum, requiredBadgesCount } = nextRank
  const values = [
    earnedPointsSum,
    earnedBadgesCount,
    requiredPointsSum,
    requiredBadgesCount
  ]
  if (!values.every(Number.isFinite)) return null
  return {
    title: nextRank.title,
    points: Math.max(requiredPointsSum - earnedPointsSum, 0),
    badges: Math.max(requiredBadgesCount - earnedBadgesCount, 0),
    progress: Math.min(
      share(earnedPointsSum, rank?.requiredPointsSum, requiredPointsSum),
      share(earnedBadgesCount, rank?.requiredBadgesCount, requiredBadgesCount)
    )
  }
}

function share(earned, from, to) {
  if (earned >= to) return 1
  const start = Number.isFinite(from) && from < to ? from : 0
  return Math.max((earned - start) / (to - start), 0)
}

// For example `12 000 points and 15 badges to go`.
function nextRankRemaining({ points, badges }, locale) {
  const parts = [
    [points, 'point'],
    [badges, 'badge']
  ]
    .filter(([count]) => count > 0)
    .map(
      ([count, name]) =>
        `${formatNumber(count, locale)} ${name}${count > 1 ? 's' : ''}`
    )
  // Trailhead can take a moment to grant a rank once it is reached.
  return parts.length > 0 ? `${parts.join(' and ')} to go` : 'Requirements met'
}

export {
  currentAgentblazer,
  agentblazerLabel,
  nextRankProgress,
  nextRankRemaining
}
