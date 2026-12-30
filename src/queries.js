// all the graphQL queries used

const GET_TRAILBLAZER_RANK = `
  fragment TrailheadRank on TrailheadRank {
    title
    requiredPointsSum
    requiredBadgesCount
    imageUrl
  }

  fragment PublicProfile on PublicProfile {
    trailheadStats {
      earnedPointsSum
      earnedBadgesCount
      completedTrailCount
      rank {
        ...TrailheadRank
      }
      nextRank {
        ...TrailheadRank
      }
      learnerStatusLevels {
        statusName
        title
        level
        completedAt
        progress
        edition
        medalImageUrl
        active
      }
    }
  }

  query GetTrailheadRank($slug: String, $hasSlug: Boolean!) {
    profile(slug: $slug) @include(if: $hasSlug) {
      ... on PublicProfile {
        ...PublicProfile
      }
      ... on PrivateProfile {
        __typename
      }
    }
  }
`

const GET_TRAILBLAZER_BADGES = `
  fragment EarnedAward on EarnedAwardBase {
    id
    award {
      title
      type
      icon
      content {
        webUrl
      }
    }
  }

  fragment StatsBadgeCount on TrailheadProfileStats {
    earnedBadgesCount
    superbadgeCount
  }

  fragment ProfileBadges on PublicProfile {
    trailheadStats {
      ... on TrailheadProfileStats {
        ...StatsBadgeCount
      }
    }
    earnedAwards(first: $count, after: $after, awardType: $filter) {
      edges {
        node {
          ... on EarnedAwardBase {
            ...EarnedAward
          }
        }
      }
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }

  query GetTrailheadBadges($slug: String, $hasSlug: Boolean!, $count: Int = 8, $after: String = null, $filter: AwardTypeFilter = null) {
    profile(slug: $slug) @include(if: $hasSlug) {
      __typename
      ... on PublicProfile {
        ...ProfileBadges
      }
    }
  }
`

const GET_TRAILBLAZER_CERTIFS = `
  query GetUserCertifications($slug: String, $hasSlug: Boolean!) {
    profile(slug: $slug) @include(if: $hasSlug) {
      __typename
      ... on PublicProfile {
        credential {
          certifications {
            dateCompleted
            dateExpired
            logoUrl
            maintenanceDueDate
            product
            status {
              title
              expired
            }
            title
          }
        }
      }
    }
  }
`

const GET_TRAILBLAZER_SKILLS = `
  fragment EarnedSkill on EarnedSkill {
    earnedPointsSum
    skill {
      name
    }
  }

  query GetEarnedSkills($slug: String, $hasSlug: Boolean!) {
    profile(slug: $slug) @include(if: $hasSlug) {
      __typename
      ... on PublicProfile {
        earnedSkills {
          ...EarnedSkill
        }
      }
    }
  }
`

const GET_TRAILBLAZER_EARNED_STAMPS = `
  query EarnedStamps($slug: String!, $first: Int, $after: String) {
    earnedStamps(slug: $slug, first: $first, after: $after) {
      edges {
        node {
          ...EarnedStamp
        }
      }
      pageInfo {
        endCursor
        hasNextPage
      }
    }
  }

  fragment EarnedStamp on StampEarned {
    kind
    apiName
    name
    eventDate
    eventLocation
    iconUrl
  }
`

const GET_MVP_STATUS = `
  query GetMvpStatus($userSlug: ID!) {
    profileData(userSlug: $userSlug) {
      isMvp
    }
  }
`

export {
  GET_MVP_STATUS,
  GET_TRAILBLAZER_RANK,
  GET_TRAILBLAZER_BADGES,
  GET_TRAILBLAZER_CERTIFS,
  GET_TRAILBLAZER_SKILLS,
  GET_TRAILBLAZER_EARNED_STAMPS
}
