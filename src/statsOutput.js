// The `stats` output, a public API: the same plain JSON for every display-type.
// Every key is always present, a missing value being null, because
// JSON.stringify drops undefined ones.

const pick = (source, keys) =>
  Object.fromEntries(
    Object.entries(keys).map(([name, key]) => [name, source[key] ?? null])
  )

const AWARD = { title: 'title', iconUrl: 'iconUrl', webUrl: 'webUrl' }
const CERTIFICATION = {
  title: 'title',
  dateCompleted: 'dateCompleted',
  status: 'status',
  // Set on active and retired certifications too: only the `Maintenance Due`
  // status means that maintenance is due.
  maintenanceDueDate: 'maintenanceDueDate',
  dateExpired: 'dateExpired',
  iconUrl: 'iconUrl'
}
const STAMP = {
  title: 'title',
  eventDate: 'eventDate',
  // Where it was earned, such as a city or "Virtual". Null when unknown.
  location: 'kind',
  iconUrl: 'iconUrl'
}
const AGENTBLAZER = {
  title: 'title',
  level: 'level',
  edition: 'edition',
  imageUrl: 'imageUrl'
}

const section = (count, latest, items, keys) => ({
  count: count ?? null,
  latest: latest ?? null,
  items: items.map(item => pick(item, keys))
})

// `data` is what prepareData returns.
function toStatsOutput(username, data) {
  return {
    username,
    rank: data.rank ?? null,
    rankIconUrl: data.rankIcon ?? null,
    points: data.points ?? null,
    trails: data.trails ?? null,
    agentblazer: data.agentblazer ? pick(data.agentblazer, AGENTBLAZER) : null,
    badges: section(data.nbBadges, data.lastBadge, data.badgeDetails, AWARD),
    superbadges: section(
      data.nbSuperBadges,
      data.lastSuperBadge,
      data.superBadgeDetails,
      AWARD
    ),
    eventBadges: section(
      data.nbEventBadges,
      data.lastEventBadge,
      data.eventBadgeDetails,
      AWARD
    ),
    certifications: section(
      data.nbCertifs,
      data.lastCertif,
      data.certificationsDetails,
      CERTIFICATION
    ),
    stamps: section(
      data.nbEarnedStamps,
      data.lastEarnedStamp,
      data.earnedStampsDetails,
      STAMP
    ),
    skills: data.skillPointsDetails.map(skill =>
      pick(skill, { name: 'name', points: 'points' })
    )
  }
}

export { toStatsOutput }
