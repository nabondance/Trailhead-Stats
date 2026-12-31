// What the profile service gives to the configurator (site/profile.js), made from
// the answers of Trailhead that prepareData takes.
function apiProfile([
  rank,
  badges,
  superbadges,
  eventBadges,
  certifications,
  skills,
  stamps
]) {
  const awards = ({ data }) =>
    data.profile.earnedAwards.edges.map(({ node }) => ({
      title: node.award.title,
      icon: node.award.icon
    }))
  return {
    stats: rank.data.profile.trailheadStats,
    badges: awards(badges),
    superbadgeCount: superbadges.data.profile.trailheadStats.superbadgeCount,
    superbadges: awards(superbadges),
    eventBadges: awards(eventBadges),
    certifications: certifications.data.profile.credential.certifications,
    skills: skills.data.profile.earnedSkills.map(
      ({ skill, earnedPointsSum }) => ({
        name: skill.name,
        points: earnedPointsSum
      })
    ),
    stamps: stamps.data.earnedStamps.edges.map(({ node }) => node),
    isMvp: false,
    sfdxHardis: null
  }
}

export { apiProfile }
