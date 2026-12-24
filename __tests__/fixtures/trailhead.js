// Synthetic Trailhead responses, in the shapes returned by src/getStats.js.
// Icons are inline so that rendering needs no network.
const icon = color =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='64' height='64'%3E%3Ccircle cx='32' cy='32' r='30' fill='%23${color}'/%3E%3C/svg%3E`

const award = (title, color) => ({
  node: {
    award: {
      title,
      icon: icon(color),
      content: { webUrl: `https://example.com/${title.replace(/ /g, '-')}` }
    }
  }
})

const awards = (edges, superbadgeCount = 0) => ({
  data: {
    profile: {
      __typename: 'PublicProfile',
      trailheadStats: { superbadgeCount },
      earnedAwards: {
        edges,
        pageInfo: { hasNextPage: false, endCursor: null }
      }
    }
  }
})

const rank = (title, points, badges, trails) => ({
  data: {
    profile: {
      __typename: 'PublicProfile',
      trailheadStats: {
        earnedPointsSum: points,
        earnedBadgesCount: badges,
        completedTrailCount: trails,
        rank: { title, imageUrl: icon('1b96ff') }
      }
    }
  }
})

const certifs = certifications => ({
  data: { profile: { credential: { certifications } } }
})

const skills = earnedSkills => ({ data: { profile: { earnedSkills } } })

const stamps = edges => ({
  data: {
    earnedStamps: {
      edges,
      pageInfo: { hasNextPage: false, endCursor: null }
    }
  }
})

function fullProfile() {
  return [
    rank('Ranger', 123456, 321, 42),
    awards([
      award('Apex Basics', '2e844a'),
      award('Flow Fundamentals', 'dd7a01')
    ]),
    awards([award('Security Specialist', '9050e9')], 1),
    awards([award('World Tour Paris', 'ba0517')]),
    certifs([
      {
        title: 'Platform Administrator',
        dateCompleted: '2023-03-15',
        status: { title: 'Active' },
        logoUrl: icon('0176d3')
      },
      {
        title: 'Platform Developer',
        dateCompleted: '2024-06-20',
        status: { title: 'Expired' },
        logoUrl: icon('706e6b')
      }
    ]),
    skills([
      { skill: { name: 'Apex' }, earnedPointsSum: 50000 },
      { skill: { name: 'Flow' }, earnedPointsSum: 12000 },
      { skill: { name: 'Security' }, earnedPointsSum: 3000 }
    ]),
    stamps([
      {
        node: {
          name: 'Dreamforce',
          eventDate: '2024-09-17',
          kind: 'EVENT_IN_PERSON',
          eventLocation: 'San Francisco',
          iconUrl: icon('fe9339')
        }
      },
      {
        node: {
          name: 'Community Live',
          eventDate: '2025-01-10',
          kind: 'EVENT_VIRTUAL',
          iconUrl: icon('06a59a')
        }
      }
    ])
  ]
}

// One certification per status, in no date order. Dates are not padded and
// every status carries a maintenance date, as in the live API.
function certificationsProfile() {
  const certification = (title, color, dates, status, expired = false) => ({
    title,
    ...dates,
    status: { title: status, expired },
    logoUrl: icon(color)
  })
  const profile = fullProfile()
  profile[4] = certifs([
    certification(
      'Platform App Builder',
      '0176d3',
      {
        dateCompleted: '2021-4-2',
        dateExpired: null,
        maintenanceDueDate: '2027-3-3'
      },
      'Maintenance Due'
    ),
    certification(
      'Platform Foundations',
      '2e844a',
      {
        dateCompleted: '2023-10-23',
        dateExpired: null,
        maintenanceDueDate: '2027-4-16'
      },
      'Active'
    ),
    certification(
      'Marketing Cloud Administrator',
      'dd7a01',
      {
        dateCompleted: '2020-11-5',
        dateExpired: '2023-12-15',
        maintenanceDueDate: '2023-12-15'
      },
      'Expired',
      true
    ),
    certification(
      'AI Associate',
      '9050e9',
      {
        dateCompleted: '2025-3-6',
        dateExpired: '2026-02-02',
        maintenanceDueDate: '2027-8-20'
      },
      'Retired'
    )
  ])
  return profile
}

function emptyProfile() {
  return [
    rank('Scout', 0, 0, 0),
    awards([]),
    awards([]),
    awards([]),
    certifs([]),
    skills([]),
    stamps([])
  ]
}

const stamp = (name, kind, apiName, color, fields) => ({
  node: { name, kind, apiName, iconUrl: icon(color), ...fields }
})

// Stamps of every category, newest first like the API. WORKSHOP_GLOBAL is what
// Trailhead returns for the FDE and Implementation Ready stamps.
function stampsProfile() {
  const WORKSHOP = 'WORKSHOP_GLOBAL'
  return [
    ...fullProfile().slice(0, 6),
    stamps([
      stamp(
        'Agentforce FDE Ready Practitioner',
        WORKSHOP,
        'agentforce-fde-level-2-2026',
        '9050e9',
        { eventDate: '2026-05-28', eventLocation: 'Global' }
      ),
      stamp(
        'Agentforce FDE Ready Foundation',
        WORKSHOP,
        'agentforce-fde-level-1-2026',
        'c398f5',
        { eventDate: '2026-04-17', eventLocation: 'Global' }
      ),
      stamp(
        'Data 360 Implementation Ready',
        WORKSHOP,
        'data-360-ir-2026',
        '0176d3',
        { eventDate: '2026-03-27', eventLocation: null }
      ),
      stamp(
        'Agentforce Implementation Ready 2026',
        WORKSHOP,
        'agentforce-ir-2026',
        '1b96ff',
        { eventDate: '2026-01-02', eventLocation: null }
      ),
      stamp(
        'Agentforce Implementation Ready 2025',
        WORKSHOP,
        'agentforce-ir-2025',
        '78b0fd',
        { eventDate: '2025-12-11', eventLocation: null }
      ),
      stamp(
        'Dreamforce 2025',
        'EVENT_IN_PERSON',
        'dreamforce-san-francisco-in-person-2025',
        'fe9339',
        { eventDate: '2025-10-13', eventLocation: 'San Francisco, CA' }
      ),
      stamp(
        'Dreamforce 2024',
        'EVENT_VIRTUAL',
        'dreamforce-san-francisco-virtual-2024',
        '06a59a',
        { eventDate: '2024-09-17', eventLocation: null }
      ),
      stamp(
        'Community Workshop',
        WORKSHOP,
        'community-workshop-2024',
        'ba0517',
        {
          eventDate: '2024-05-02',
          eventLocation: 'Paris'
        }
      ),
      // Only a name and an icon.
      { node: { name: 'Mystery Stamp', iconUrl: icon('706e6b') } }
    ])
  ]
}

// A lower rank with an Agentblazer level: Innovator is the current one, as
// Legend is active but not earned yet, and the 2025 Legend is a past edition.
const agentblazer = (title, level, edition, progress) => ({
  statusName: 'Agentblazer',
  title,
  level,
  edition,
  active: edition === '2026',
  progress,
  completedAt: progress === 100 ? `${edition}-02-01T10:00:00+00:00` : null,
  medalImageUrl: icon('5a1ba9')
})

function climbingProfile() {
  const profile = fullProfile()
  Object.assign(profile[0].data.profile.trailheadStats, {
    earnedPointsSum: 88000,
    earnedBadgesCount: 185,
    rank: {
      title: 'Ranger',
      requiredPointsSum: 50000,
      requiredBadgesCount: 100,
      imageUrl: icon('1b96ff')
    },
    nextRank: {
      title: 'Double Star Ranger',
      requiredPointsSum: 100000,
      requiredBadgesCount: 200
    },
    learnerStatusLevels: [
      agentblazer('Legend', 3, '2026', 41.5),
      agentblazer('Legend', 3, '2025', 100),
      agentblazer('Champion', 1, '2026', 100),
      agentblazer('Innovator', 2, '2026', 100)
    ]
  })
  return profile
}

// The climbing profile of a Salesforce MVP.
function mvpProfile() {
  return [...climbingProfile(), { isMvp: true }]
}

// What the sfdx-hardis training site answers for a user with every level.
function sfdxHardisRecord() {
  const origin = 'https://sfdx-hardis-training.cloudity.com'
  const badge = (level, name, checks) => ({
    type: 'Achievement',
    level,
    name: `sfdx-hardis ${name}`,
    issuer: { name: 'Cloudity', url: 'https://cloudity.com', course: origin },
    issuedOn: '2026-11-09',
    image: `${origin}/badges/img/fixture-user-level-${level}.svg`,
    bannerImage: `${origin}/badges/img/banner-level-${level}.svg`,
    checksPassed: checks,
    checksTotal: checks
  })
  return {
    recipient: 'fixture-user',
    trailblazer: 'fixture-user',
    badges: [
      badge(1, 'Contributor Basics', 6),
      badge(2, 'Contributor Advanced', 14),
      badge(3, 'Release Manager', 24)
    ]
  }
}

// The climbing profile with the sfdx-hardis training badge.
function trainedProfile() {
  return [
    ...climbingProfile(),
    {
      sfdxHardis: {
        name: 'sfdx-hardis Release Manager',
        level: 3,
        imageUrl: icon('5a1ba9')
      }
    }
  ]
}

// More certifications and event badges than fit on a line, several superbadges,
// and the longest rank name.
const COLORS = ['0176d3', '2e844a', 'dd7a01', '9050e9', 'ba0517', '06a59a']

function busyProfile(certificationCount = 40) {
  const profile = fullProfile()
  const items = (count, toItem) =>
    Array.from({ length: count }, (_, index) =>
      toItem(index + 1, COLORS[index % COLORS.length])
    )
  Object.assign(profile[0].data.profile.trailheadStats, {
    earnedPointsSum: 1234567,
    earnedBadgesCount: 1234,
    completedTrailCount: 321,
    rank: { title: 'Triple Star Ranger', imageUrl: icon('1b96ff') }
  })
  profile[2] = awards(
    items(3, (number, color) => award(`Superbadge ${number}`, color)),
    3
  )
  profile[3] = awards(
    items(18, (number, color) => award(`Event ${number}`, color))
  )
  profile[4] = certifs(
    items(certificationCount, (number, color) => ({
      title: `Certification ${number}`,
      dateCompleted: '2024-1-1',
      status: { title: 'Active', expired: false },
      logoUrl: icon(color)
    }))
  )
  return profile
}

// A top profile with certifications of several products, for the generative
// backgrounds.
function generativeProfile() {
  const profile = fullProfile()
  const certification = (title, product, color, status = 'Active') => ({
    title,
    product,
    dateCompleted: '2024-06-20',
    status: { title: status, expired: status === 'Expired' },
    logoUrl: icon(color)
  })
  profile[0] = rank('All Star Ranger', 311525, 855, 95)
  profile[2].data.profile.trailheadStats.superbadgeCount = 16
  profile[4] = certifs([
    certification('Platform Administrator', 'Platform', '0176d3'),
    certification('Platform Developer', 'Platform', '0176d3'),
    certification('Agentforce Specialist', 'Agentforce', '06a59a'),
    certification('Data 360 Consultant', 'Data 360', 'fe9339'),
    certification('Sales Cloud Consultant', 'Sales', '2e844a', 'Expired')
  ])
  return profile
}

// Names a hostile profile could carry. Rendering must show them as text,
// and the remote icon must be blocked by the card's image allowlist.
const HOSTILE = '<img src=x onerror=alert(1)>'

function hostileProfile() {
  const [, , , , , , stampList] = fullProfile()
  stampList.data.earnedStamps.edges[0].node.name = '"Quoted" & <i>Stamp</i>'
  return [
    rank(HOSTILE, 1000, 2, 1),
    awards([
      award('**bold** [link](https://example.com)', '2e844a'),
      award('<script>alert(1)</script>', 'dd7a01')
    ]),
    awards([award('`code` | pipe', '9050e9')], 1),
    awards([
      {
        node: {
          award: {
            title: 'Remote icon',
            icon: 'https://tracker.example.com/pixel.png',
            content: { webUrl: 'https://example.com/remote' }
          }
        }
      }
    ]),
    certifs([
      {
        title: HOSTILE,
        dateCompleted: '2024-01-01',
        status: { title: '<b>Active</b>' },
        logoUrl: icon('0176d3')
      }
    ]),
    skills([
      { skill: { name: '<u>Apex</u>' }, earnedPointsSum: 5000 },
      { skill: { name: '**Flow**' }, earnedPointsSum: 800 }
    ]),
    stampList
  ]
}

// Uses every card display shape: detail, number, icon and table.
const fixtureInputs = {
  trailheadUsername: 'fixture-user',
  displayFile: 'README.md',
  displayType: 'text',
  fileFormat: 'md',
  cardPath: 'images',
  darkStyle: 'dimmed',
  cardBackground: 'theme',
  cardStyle: 'classic',
  commit: false,
  showSkill: 'visible',
  showSkillNumber: 5,
  showSkillTheme: 'default',
  showSkillCustomColorHigh: '',
  showSkillCustomColorMedium: '',
  showSkillCustomColorLow: '',
  showCertification: 'detail',
  showCertificationLatest: 'visible',
  showBadge: 'number',
  showBadgeLatest: 'visible',
  showSuperBadge: 'icon',
  showSuperBadgeLatest: 'visible',
  showEventBadge: 'detail',
  showEventBadgeLatest: 'visible',
  showStamp: 'table',
  showStampLatest: 'visible',
  showStampGroup: 'none'
}

export {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  stampsProfile,
  climbingProfile,
  mvpProfile,
  sfdxHardisRecord,
  trainedProfile,
  busyProfile,
  certificationsProfile,
  generativeProfile,
  hostileProfile
}
