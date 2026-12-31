// What the card and the text show, from the answers of Trailhead. Also used by the
// configurator, so no Node module and no package.
import { currentAgentblazer, nextRankProgress } from './rankStatus.js'
import { newestFirst } from './format.js'

// The badges, superbadges or event badges of one list.
const awardDetails = profile =>
  profile.earnedAwards.edges.map(({ node }) => ({
    title: node.award?.title,
    iconUrl: node.award?.icon,
    webUrl: node.award?.content?.webUrl
  }))

function prepareData(
  thRank,
  thBadges,
  thSuperBadges,
  thEventBadges,
  thCertifs,
  thSkills,
  thEarnedStamps,
  // What does not come from the Trailhead profile, and may be missing.
  { isMvp = false, sfdxHardis = null } = {}
) {
  // Prepare dataToFormat
  const trailheadStats = thRank?.data?.profile?.trailheadStats
  const trailheadBadges = thBadges?.data?.profile
  const trailheadSuperBadges = thSuperBadges?.data?.profile
  const trailheadEventBadges = thEventBadges?.data?.profile
  const trailheadCertif = thCertifs?.data?.profile?.credential?.certifications
  const trailheadSkills = thSkills?.data?.profile?.earnedSkills
  const trailheadEarnedStamps = thEarnedStamps?.data?.earnedStamps

  // Refuse to render from incomplete data: it would show `undefined`.
  const missing = Object.entries({
    trailheadStats,
    badges: trailheadBadges?.earnedAwards?.edges,
    superbadges: trailheadSuperBadges?.earnedAwards?.edges,
    'event badges': trailheadEventBadges?.earnedAwards?.edges,
    certifications: trailheadCertif,
    skills: trailheadSkills,
    stamps: trailheadEarnedStamps?.edges
  })
    .filter(([, value]) => value === undefined || value === null)
    .map(([name]) => name)
  if (missing.length > 0) {
    throw new Error(
      `Trailhead data is incomplete (missing: ${missing.join(', ')}), nothing was rendered`
    )
  }

  const badgeDetails = awardDetails(trailheadBadges)
  const superBadgeDetails = awardDetails(trailheadSuperBadges)
  const eventBadgeDetails = awardDetails(trailheadEventBadges)

  // Certifs
  const certificationsDetails = trailheadCertif.map(cert => ({
    title: cert.title,
    dateCompleted: cert.dateCompleted,
    status: cert.status.title,
    expired: cert.status.expired === true,
    maintenanceDueDate: cert.maintenanceDueDate,
    dateExpired: cert.dateExpired,
    // Only used by the generative card backgrounds.
    product: cert.product,
    iconUrl: cert.logoUrl
  }))
  const [lastCertification] = newestFirst(
    certificationsDetails,
    'dateCompleted'
  )

  // Skills
  const skillPointsDetails = trailheadSkills.map(skill => ({
    name: skill.skill.name,
    points: skill.earnedPointsSum
  }))

  // Stamps
  const earnedStampsDetails = trailheadEarnedStamps?.edges.map(edge => ({
    title: edge.node.name,
    eventDate: edge.node.eventDate,
    // The location shown to users, never the raw API kind.
    kind:
      edge.node.kind === 'EVENT_VIRTUAL'
        ? 'Virtual'
        : edge.node.eventLocation || null,
    iconUrl: edge.node.iconUrl,
    // Only used to group the stamps on the card.
    apiName: edge.node.apiName,
    stampKind: edge.node.kind
  }))
  const [lastEarnedStamp] = newestFirst(earnedStampsDetails, 'eventDate')

  return {
    rank: trailheadStats?.rank.title,
    rankIcon: trailheadStats?.rank.imageUrl,
    isMvp,
    points: trailheadStats?.earnedPointsSum,
    trails: trailheadStats?.completedTrailCount,
    agentblazer: currentAgentblazer(trailheadStats.learnerStatusLevels),
    nextRank: nextRankProgress(trailheadStats),
    sfdxHardis,
    badgeDetails,
    nbBadges: trailheadStats?.earnedBadgesCount,
    lastBadge: badgeDetails[0]?.title,
    superBadgeDetails,
    nbSuperBadges: trailheadSuperBadges?.trailheadStats.superbadgeCount,
    lastSuperBadge: superBadgeDetails[0]?.title,
    eventBadgeDetails,
    nbEventBadges: trailheadEventBadges?.earnedAwards?.edges?.length,
    lastEventBadge: eventBadgeDetails[0]?.title,
    certificationsDetails,
    nbCertifs: trailheadCertif?.length,
    lastCertif: lastCertification?.title,
    skillPointsDetails,
    nbEarnedStamps: earnedStampsDetails.length,
    lastEarnedStamp: lastEarnedStamp?.title,
    earnedStampsDetails
  }
}

export { prepareData }
