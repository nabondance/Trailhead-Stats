// Made-up profiles for the preview, in the shapes returned by src/getStats.js.
// No real person. The rank logos are the ones of Trailhead. The other icons are
// drawn here, with the outline that Trailhead gives to each kind.
import fs from 'fs'
import path from 'path'
import { ROOT } from '../agent/lib/action-yml.js'

const GLYPHS = {
  cloud: 'M15 33h19a7 7 0 0 0 1-14 11 11 0 0 0-21-2 8 8 0 0 0 1 16z',
  bolt: 'M27 8 14 27h9l-2 13 13-19h-9z',
  flow: 'M18 9h12v9H18zM8 31h12v9H8zM28 31h12v9H28zM24 18v7M14 31v-6h20v6',
  lock: 'M13 22h22v17H13zM17 22v-5a7 7 0 0 1 14 0v5M24 28v5',
  code: 'M17 15 8 24l9 9M31 15l9 9-9 9M27 11l-6 26',
  chart: 'M9 39h30M14 39V26h5v13M22 39V17h5v22M30 39V10h5v29',
  heart: 'M24 38 10 24a8 8 0 0 1 14-9 8 8 0 0 1 14 9z',
  flag: 'M14 40V9h20l-5 8 5 8H14',
  star: 'm24 9 5 10 11 2-8 8 2 11-10-5-10 5 2-11-8-8 11-2z',
  bot: 'M12 18h24v18H12zM24 18v-7M19 25v3M29 25v3M20 32h8M8 24v6M40 24v6'
}

const image = content =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 100 100">${content}</svg>`
  )}`

const glyph = (name, x = 26, y = 26, scale = 1, color = '#fff') =>
  `<path transform="translate(${x} ${y}) scale(${scale})" d="${GLYPHS[name]}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>`

const label = (text, y, size) =>
  `<text x="50" y="${y}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="bold" font-size="${size}" fill="#fff">${text}</text>`

const badgeIcon = (color, name) =>
  image(
    `<circle cx="50" cy="50" r="49.5" fill="${color}"/><circle cx="50" cy="50" r="45" fill="#fff" fill-opacity=".22"/>${glyph(name)}`
  )

// The gold coin of an Agentblazer level.
const medalIcon = name =>
  image(
    `<linearGradient id="g" x2="1" y2="1"><stop stop-color="#f3d774"/><stop offset=".5" stop-color="#d4a72c"/><stop offset="1" stop-color="#f0d06a"/></linearGradient><circle cx="50" cy="50" r="49.5" fill="url(#g)"/><circle cx="50" cy="50" r="42" fill="none" stroke="#6b4a0b" stroke-width="2"/>${glyph(name, 26, 25, 1, '#6b4a0b')}`
  )

const superbadgeIcon = (color, name) =>
  image(
    `<path d="M50 3.5 91.5 27v46L50 96.5 8.5 73V27z" fill="${color}" stroke="#c8cacb" stroke-width="6" stroke-linejoin="round"/>${glyph(name)}`
  )

const certificationIcon = (color, name) =>
  image(
    `<path d="M28 3h44l26 33-9 42-39 19-39-19-9-42z" fill="${color}" stroke="${color}" stroke-width="4" stroke-linejoin="round"/><path d="m9 69 2 9 39 19 39-19 2-9-41 20z" fill="#fff" fill-opacity=".45"/>${glyph(name, 30, 8, 0.83)}${label('CERTIFIED', 62, 13)}`
  )

// The holes around a stamp are round dots, cut out of its frame.
const stampIcon = (color, name, year) =>
  image(
    `<mask id="m"><path d="M7 1h86v98H7z" fill="#fff"/><path d="M7 1h86v98H7z" fill="none" stroke="#000" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="0 6.13"/></mask><path mask="url(#m)" d="M7 1h86v98H7z" fill="#17295c"/><rect x="12.5" y="6.5" width="75" height="87" rx="4" fill="${color}"/>${glyph(name, 26, 14)}${label(year, 86, 18)}`
  )

const rankLogo = name =>
  `data:image/png;base64,${fs.readFileSync(path.join(ROOT, 'images/ranks', `${name}.png`), 'base64')}`

const award = icon => (title, color, name) => ({
  node: {
    award: {
      title,
      icon: icon(color, name),
      content: { webUrl: 'https://trailhead.salesforce.com' }
    }
  }
})
const badge = award(badgeIcon)
const superbadge = award(superbadgeIcon)

const awards = edges => ({
  data: {
    profile: {
      trailheadStats: { superbadgeCount: edges.length },
      earnedAwards: { edges }
    }
  }
})

const certification = (
  title,
  product,
  color,
  name,
  dateCompleted,
  status,
  dates
) => ({
  title,
  product,
  dateCompleted,
  status: { title: status, expired: status === 'Expired' },
  logoUrl: certificationIcon(color, name),
  ...dates
})

const stamp = (name, color, icon, kind, apiName, eventDate, eventLocation) => ({
  node: {
    name,
    kind,
    apiName,
    eventDate,
    eventLocation,
    iconUrl: stampIcon(color, icon, eventDate.slice(0, 4))
  }
})

const skills = points => ({
  data: {
    profile: {
      earnedSkills: Object.entries(points).map(([name, earnedPointsSum]) => ({
        skill: { name },
        earnedPointsSum
      }))
    }
  }
})

const profile = ({
  stats,
  badges,
  superbadges,
  eventBadges,
  certifications,
  points,
  stamps,
  others = {}
}) => [
  { data: { profile: { trailheadStats: stats } } },
  awards(badges),
  awards(superbadges),
  awards(eventBadges),
  { data: { profile: { credential: { certifications } } } },
  skills(points),
  { data: { earnedStamps: { edges: stamps } } },
  others
]

// More of each kind than the card draws by default, to see the "+X" tiles and
// what the limits change.
const experienced = profile({
  stats: {
    earnedPointsSum: 128400,
    earnedBadgesCount: 261,
    completedTrailCount: 48,
    rank: {
      title: 'Double Star Ranger',
      requiredPointsSum: 100000,
      requiredBadgesCount: 200,
      imageUrl: rankLogo('double-star-ranger')
    },
    nextRank: {
      title: 'Triple Star Ranger',
      requiredPointsSum: 150000,
      requiredBadgesCount: 300
    },
    learnerStatusLevels: [
      {
        statusName: 'Agentblazer',
        title: 'Innovator',
        level: 2,
        edition: '2026',
        active: true,
        progress: 100,
        completedAt: '2026-02-01T10:00:00+00:00',
        medalImageUrl: medalIcon('bot')
      }
    ]
  },
  badges: [
    badge('Agentforce Basics', '#6b3fa0', 'bot'),
    badge('Flow Builder Basics', '#c2410c', 'flow'),
    badge('Apex Basics and Database', '#1d5fa8', 'code'),
    badge('Data Security', '#9b1c4a', 'lock'),
    badge('Reports and Dashboards', '#0f766e', 'chart'),
    badge('Platform Events Basics', '#a16207', 'bolt'),
    badge('Salesforce User Basics', '#0369a1', 'cloud'),
    badge('Accessibility Basics', '#be185d', 'heart'),
    badge('Git and GitHub Basics', '#3f3f46', 'code'),
    badge('Data Modeling', '#15803d', 'flow'),
    badge('Prompt Builder Basics', '#7e22ce', 'star'),
    badge('Lightning Web Components', '#b45309', 'bolt'),
    badge('Permission Set Basics', '#7f1d4e', 'lock'),
    badge('Lead and Opportunity Basics', '#0369a1', 'cloud'),
    badge('Record-Triggered Flows', '#9a3412', 'flow'),
    badge('Apex Triggers', '#1d4e89', 'code'),
    badge('Dashboard Design', '#115e59', 'chart'),
    badge('Agent Topics and Actions', '#5b21b6', 'bot'),
    badge('Trailblazer Community Basics', '#be185d', 'heart'),
    badge('Change Set Basics', '#a16207', 'bolt'),
    badge('Campaign Basics', '#0e7490', 'flag'),
    badge('Service Cloud Basics', '#0369a1', 'cloud'),
    badge('Apex Testing', '#1d4e89', 'code'),
    badge('Data Quality', '#7e22ce', 'star')
  ],
  superbadges: [
    superbadge('Apex Specialist', '#1d4e89', 'code'),
    superbadge('Process Automation Specialist', '#9a3412', 'flow'),
    superbadge('Security Specialist', '#7f1d4e', 'lock'),
    superbadge('Reporting Specialist', '#115e59', 'chart'),
    superbadge('Agentforce Specialist', '#5b21b6', 'bot'),
    superbadge('Data Integration Specialist', '#0369a1', 'cloud'),
    superbadge('Lightning Web Components Specialist', '#a16207', 'bolt'),
    superbadge('App Customization Specialist', '#7e22ce', 'star'),
    superbadge('Selling Specialist', '#0e7490', 'flag'),
    superbadge('Service Specialist', '#be185d', 'heart'),
    superbadge('Advanced Apex Specialist', '#1d4e89', 'code'),
    superbadge('Advanced Flow Specialist', '#9a3412', 'flow'),
    superbadge('User Access Specialist', '#7f1d4e', 'lock'),
    superbadge('Analytics Specialist', '#115e59', 'chart'),
    superbadge('Prompt Builder Specialist', '#5b21b6', 'bot'),
    superbadge('Data Quality Specialist', '#0369a1', 'cloud')
  ],
  eventBadges: [
    badge('Agentforce Quest', '#0e7490', 'flag'),
    badge('Data Cloud Quest', '#4338ca', 'cloud'),
    badge('Accessibility Champion Quest', '#be123c', 'heart'),
    badge('Flow Quest', '#9a3412', 'flow'),
    badge('Security Quest', '#7f1d4e', 'lock'),
    badge('Apex Quest', '#1d4e89', 'code'),
    badge('Analytics Quest', '#115e59', 'chart'),
    badge('Prompt Quest', '#5b21b6', 'bot'),
    badge('Spring Quest', '#7e22ce', 'star'),
    badge('Developer Quest', '#a16207', 'bolt'),
    badge('Admin Quest', '#0369a1', 'cloud'),
    badge('Community Quest', '#be185d', 'heart'),
    badge('Dreamforce Quest', '#0e7490', 'flag'),
    badge('Integration Quest', '#0369a1', 'cloud'),
    badge('Testing Quest', '#1d4e89', 'code'),
    badge('Summer Quest', '#7e22ce', 'star'),
    badge('Automation Quest', '#9a3412', 'flow'),
    badge('Identity Quest', '#7f1d4e', 'lock'),
    badge('Dashboard Quest', '#115e59', 'chart'),
    badge('Agent Builder Quest', '#5b21b6', 'bot'),
    badge('Winter Quest', '#7e22ce', 'star'),
    badge('Release Quest', '#a16207', 'bolt'),
    badge('Mentor Quest', '#be185d', 'heart'),
    badge('Trail Quest', '#0e7490', 'flag')
  ],
  certifications: [
    certification(
      'Platform App Builder',
      'Platform',
      '#1d5fa8',
      'cloud',
      '2023-4-12',
      'Maintenance Due',
      { maintenanceDueDate: '2027-3-3' }
    ),
    certification(
      'Agentforce Specialist',
      'Agentforce',
      '#6b3fa0',
      'bot',
      '2025-9-18',
      'Active'
    ),
    certification(
      'Platform Administrator',
      'Platform',
      '#0f766e',
      'lock',
      '2022-2-7',
      'Active'
    ),
    certification(
      'Marketing Cloud Administrator',
      'Marketing',
      '#c2410c',
      'heart',
      '2020-11-5',
      'Expired',
      { dateExpired: '2023-12-15' }
    ),
    certification(
      'AI Associate',
      'Agentforce',
      '#475569',
      'star',
      '2024-3-6',
      'Retired',
      {
        dateExpired: '2026-02-02'
      }
    )
  ],
  points: {
    'App Logic': 31250,
    CRM: 24800,
    Apex: 18900,
    Automation: 12400,
    Security: 9150,
    'User Interface': 6800,
    'Artificial Intelligence': 5200,
    Data: 3900,
    Analytics: 2100,
    'Change Management': 900
  },
  stamps: [
    stamp(
      'Agentforce FDE Ready Practitioner',
      '#5b21b6',
      'bot',
      'WORKSHOP_GLOBAL',
      'agentforce-fde-level-2-2026',
      '2026-05-28',
      'Global'
    ),
    stamp(
      'Data 360 Implementation Ready',
      '#1d5fa8',
      'chart',
      'WORKSHOP_GLOBAL',
      'data-360-ir-2026',
      '2026-03-27'
    ),
    stamp(
      'Dreamforce 2025',
      '#0369a1',
      'cloud',
      'EVENT_IN_PERSON',
      'dreamforce-san-francisco-in-person-2025',
      '2025-10-14',
      'San Francisco, CA'
    ),
    stamp(
      'World Tour Paris 2025',
      '#9b1c4a',
      'flag',
      'EVENT_IN_PERSON',
      'world-tour-paris-in-person-2025',
      '2025-05-15',
      'Paris'
    ),
    stamp(
      'Dreamforce 2024',
      '#0f766e',
      'star',
      'EVENT_VIRTUAL',
      'dreamforce-san-francisco-virtual-2024',
      '2024-09-17'
    ),
    stamp(
      'Community Workshop',
      '#b45309',
      'heart',
      'WORKSHOP_GLOBAL',
      'community-workshop-2024',
      '2024-05-02',
      'Lyon'
    ),
    stamp(
      'Spring Workshop 2024',
      '#0e7490',
      'flow',
      'WORKSHOP_GLOBAL',
      'spring-workshop-2024',
      '2024-03-21'
    ),
    stamp(
      'World Tour London 2023',
      '#4338ca',
      'flag',
      'EVENT_IN_PERSON',
      'world-tour-london-in-person-2023',
      '2023-06-29',
      'London'
    ),
    stamp(
      'Developer Day 2023',
      '#15803d',
      'code',
      'EVENT_VIRTUAL',
      'developer-day-virtual-2023',
      '2023-04-18'
    ),
    stamp(
      'Dreamforce 2022',
      '#1d4e89',
      'cloud',
      'EVENT_VIRTUAL',
      'dreamforce-san-francisco-virtual-2022',
      '2022-09-20'
    )
  ],
  // What does not come from the Trailhead profile.
  others: {
    isMvp: true,
    sfdxHardis: {
      name: 'sfdx-hardis Release Manager',
      level: 3,
      imageUrl: badgeIcon('#1d4e89', 'flow')
    }
  }
})

const starting = profile({
  stats: {
    earnedPointsSum: 6200,
    earnedBadgesCount: 14,
    completedTrailCount: 2,
    rank: {
      title: 'Adventurer',
      requiredPointsSum: 3000,
      requiredBadgesCount: 5,
      imageUrl: rankLogo('adventurer')
    },
    nextRank: {
      title: 'Mountaineer',
      requiredPointsSum: 9000,
      requiredBadgesCount: 25
    },
    learnerStatusLevels: []
  },
  badges: [
    badge('Salesforce Platform Basics', '#0369a1', 'cloud'),
    badge('Data Modeling', '#15803d', 'flow'),
    badge('Trailhead Basics', '#c2410c', 'flag')
  ],
  superbadges: [],
  eventBadges: [],
  certifications: [],
  points: { CRM: 3200, 'App Logic': 1800, Security: 1200 },
  stamps: []
})

const PROFILES = [
  { id: 'experienced', label: 'Double Star Ranger', responses: experienced },
  { id: 'starting', label: 'New to Trailhead', responses: starting }
]

export { PROFILES }
