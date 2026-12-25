import { describe, expect, it, vi } from 'vitest'
vi.mock('puppeteer-core', () => ({ default: {} }))

import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { generateCss } from '../src/cardCss.js'
import { modernStyles } from '../src/card/modern.js'
import {
  RANKS,
  accentColor,
  contrast as ratio,
  neighborColors
} from '../src/card/palette.js'
import { isAllowedRequest } from '../src/cardGenerator.js'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  busyProfile,
  certificationsProfile,
  stampsProfile,
  hostileProfile,
  climbingProfile,
  trainedProfile
} from './fixtures/trailhead.js'

const modern = { ...fixtureInputs, cardStyle: 'modern' }
const card = (data, overrides = {}) =>
  generateHtmlContent(data, { ...modern, ...overrides }, 'light')
const render = (profile, overrides) =>
  card(prepareData(...profile()), overrides)
const rows = html =>
  [
    ...html.matchAll(
      /<span class="latest-kind">(.*?)<\/span><span class="latest-title">(.*?)<\/span>/g
    )
  ].map(([, kind, title]) => [kind, title])

describe('card-style classic', () => {
  it.each(['full', 'compact'])('has nothing of modern, %s', cardLayout => {
    const html = render(fullProfile, { cardStyle: 'classic', cardLayout })
    expect(html).not.toMatch(/modern|@font-face|latest-row|detail-text/)
  })
})

describe('card-style modern', () => {
  it('is the default of the action', () => {
    expect(readActionInputs().get('card-style').default).toBe('modern')
  })

  it.each(['full', 'compact'])('marks the card and embeds the font, %s', l => {
    const html = render(fullProfile, { cardLayout: l })
    expect(html).toMatch(/<div class="card (compact )?modern/)
    // Latin, then the letters of the other Latin languages.
    expect(html.match(/url\(data:font\/woff2;base64,d09GMg/g)).toHaveLength(2)
  })

  it('writes the headings without a colon, as plain h2', () => {
    const html = render(fullProfile)
    const headings = [...html.matchAll(/<h2[^>]*>(.*?)<\/h2>/g)]
    expect(headings.map(([tag]) => tag)).toEqual([
      '<h2>Latest achievements</h2>',
      '<h2>Top 5 Skills</h2>',
      '<h2>2 Certifications</h2>',
      '<h2>2 Badges</h2>',
      '<h2>1 Superbadge</h2>',
      '<h2>1 Event Badge</h2>',
      '<h2>2 Stamps</h2>'
    ])
  })

  // The narrow space is too thin in the font of the modern card.
  it('separates the thousands with a wider space', () => {
    expect(render(fullProfile, { cardStyle: 'classic' })).toContain(
      '123\u202f456'
    )
    const html = render(fullProfile)
    expect(html).toContain('123\u00a0456')
    expect(html).not.toContain('\u202f')
  })

  it('lists the latest achievements in order, with their dates', () => {
    expect(rows(render(fullProfile))).toEqual([
      ['Certification · June 20, 2024', 'Platform Developer'],
      ['Badge', 'Apex Basics'],
      ['Superbadge', 'Security Specialist'],
      ['Event badge', 'World Tour Paris'],
      ['Stamp · January 10, 2025', 'Community Live']
    ])
  })

  it('formats the dates with the locale, padded or not', () => {
    const html = render(certificationsProfile, { locale: 'de' })
    expect(rows(html)[0]).toEqual([
      'Certification · 6. März 2025',
      'AI Associate'
    ])
  })

  it('skips the certifications that the card hides', () => {
    const html = render(certificationsProfile, {
      certificationRetired: 'hidden'
    })
    expect(rows(html)[0][1]).toBe('Platform Foundations')
  })

  it.each([undefined, '', '2025-02-31', 'soon'])(
    'leaves out the date %s',
    date => {
      const data = prepareData(...fullProfile())
      data.earnedStampsDetails = [{ title: 'Stamp A', eventDate: date }]
      expect(rows(card(data)).at(-1)).toEqual(['Stamp', 'Stamp A'])
    }
  )

  it('trims titles and drops the superbadge prefix', () => {
    const data = prepareData(...fullProfile())
    data.superBadgeDetails = [{ title: ' Superbadge: Data Quality ' }]
    expect(rows(card(data))[2]).toEqual(['Superbadge', 'Data Quality'])
  })

  it('keeps the place of a missing icon without a broken image', () => {
    const data = prepareData(...fullProfile())
    data.badgeDetails = [{ title: 'No icon', iconUrl: '' }]
    const html = card(data)
    expect(html).toContain(
      '<span class="latest-icon"></span><div><span class="latest-kind">Badge<'
    )
    expect(html).not.toContain('<img src="" alt="" class="latest-icon">')
  })

  it('only shows the rows of the visible inputs', () => {
    const html = render(fullProfile, {
      showCertificationLatest: 'hidden',
      showEventBadgeLatest: 'hidden',
      showStampLatest: undefined
    })
    expect(rows(html).map(([kind]) => kind)).toEqual(['Badge', 'Superbadge'])
  })

  it('has no latest heading without any row', () => {
    expect(render(emptyProfile)).not.toContain('Latest achievements')
  })

  it('escapes the latest titles and the detail rows', () => {
    const html = render(hostileProfile, { showBadge: 'detail' })
    for (const raw of ['<script', '<i>', '<b>Active', 'onerror=alert(1)>']) {
      expect(html).not.toContain(raw)
    }
    expect(html).toContain('&lt;script&gt;')
  })

  it('puts the status and kind under the title', () => {
    const html = render(stampsProfile, { showStamp: 'detail' })
    expect(html).toContain(
      '<div class="detail-text"><b>Dreamforce 2025</b><span class="detail-status">San Francisco, CA</span></div>'
    )
    expect(html).toContain(
      '<div class="detail-text"><b>Mystery Stamp</b></div>'
    )
    expect(html).not.toContain('&nbsp;-&nbsp;')
  })

  it('joins status and kind, and treats a maintenance date the same', () => {
    const data = prepareData(...certificationsProfile())
    data.eventBadgeDetails = [
      { title: 'T', iconUrl: '', status: 'A', kind: 'B' }
    ]
    const html = card(data, { showCertificationMaintenance: 'visible' })
    expect(html).toContain('<span class="detail-status">A · B</span>')
    expect(html).toMatch(
      /<div class="detail-text"><b>Platform App Builder<\/b><span class="detail-status"><span class="status-dot"[^>]*><\/span>Maintenance due by/
    )
  })

  it('keeps the compact content', () => {
    const strip = html =>
      html
        .slice(html.indexOf('<body>'))
        .replace(' modern', '')
        .replace(/<style>[\s\S]*?<\/style>|\s+/g, '')
        // The skills have the colors of the style.
        .replace(/background-color:#\w+/g, '')
    const data = prepareData(...busyProfile())
    const inputs = { cardLayout: 'compact' }
    expect(strip(card(data, inputs))).toBe(
      strip(card(data, { ...inputs, cardStyle: 'classic' }))
    )
  })
})

describe('header of the modern card', () => {
  const status = {
    showAgentblazer: 'visible',
    showSfdxHardis: 'visible',
    showNextRank: 'visible'
  }
  const header = html =>
    html.slice(html.indexOf('class="card-header"'), html.indexOf('<h2>'))

  it('shows the figures in columns', () => {
    const html = header(render(fullProfile))
    expect(html.match(/<div><b>[^<]+<\/b>\w+<\/div>/g)).toEqual([
      '<div><b>321</b>Badges</div>',
      '<div><b>123\u00a0456</b>Points</div>',
      '<div><b>42</b>Trails</div>'
    ])
    expect(html).not.toContain('class="medals')
  })

  it.each(['nbBadges', 'points', 'trails'])('fails without %s', name => {
    const data = { ...prepareData(...fullProfile()), [name]: null }
    expect(() => card(data)).toThrow(TypeError)
  })

  it.each(['pill', 'stat', 'label'])('shows the %s counters', showCounter => {
    const html = header(render(fullProfile, { showCounter }))
    expect(html).toContain(`class="counters counters-${showCounter}"`)
    expect(html).not.toContain('class="figures"')
  })

  it('has one large medal, or two small ones', () => {
    const one = header(render(climbingProfile, status))
    expect(one).toContain('class="medals medals-single"')
    expect(one.match(/class="medal"/g)).toHaveLength(1)
    const two = header(render(trainedProfile, status))
    expect(two).toContain('class="medals"')
    expect(two.match(/class="medal"/g)).toHaveLength(2)
    expect(two).toContain('sfdx-hardis Release Manager')
  })

  it.each(['showAgentblazer', 'showSfdxHardis'])('hides %s alone', name => {
    const html = render(trainedProfile, { ...status, [name]: 'hidden' })
    expect(html.match(/class="medal"/g)).toHaveLength(1)
  })

  it('makes the title smaller only when it would wrap', () => {
    const size = (rank, isMvp, overrides) => {
      const data = { ...prepareData(...trainedProfile()), rank, isMvp }
      const html = card(data, { showMvp: 'visible', ...overrides })
      const [, style] = html.match(/<h1([^>]*)>/)
      return Number(style.match(/font-size: (\d+)px/)?.[1] ?? 50)
    }
    const one = { showAgentblazer: 'visible' }
    expect(size('Double Star Ranger', true)).toBe(50)
    expect(size('Double Star Ranger', false, one)).toBe(50)
    expect(size('Double Star Ranger', true, one)).toBe(43)
    expect(size('Double Star Ranger', false, status)).toBe(45)
    expect(size('Double Star Ranger', true, status)).toBe(36)
    expect(size('Ranger', true, status)).toBe(50)
    expect(size('A rank with a very long name', true, status)).toBe(32)
  })

  it('draws the next rank as the background of its text', () => {
    const html = render(climbingProfile, status)
    expect(html).toContain(
      'class="next-rank" style="background-size: 76% 100%"'
    )
    expect(html).toContain('Next rank: <b>Double Star Ranger</b>')
    expect(html).not.toContain('next-rank-bar')
    expect(render(climbingProfile)).not.toContain('class="next-rank"')
  })
})

describe('rows of the modern card', () => {
  const LATEST = [
    'showCertificationLatest',
    'showBadgeLatest',
    'showSuperBadgeLatest',
    'showEventBadgeLatest',
    'showStampLatest'
  ]

  it.each([1, 2, 3, 4, 5])('leaves no hole with %i latest', count => {
    const hidden = LATEST.slice(count).map(name => [name, 'hidden'])
    const html = render(fullProfile, Object.fromEntries(hidden))
    expect(rows(html)).toHaveLength(count)
    const large = html.match(/class="latest-row latest-first"/g) ?? []
    expect(large).toHaveLength(count % 2)
  })

  it('shortens the titles of the certifications and the superbadges', () => {
    const data = prepareData(...fullProfile())
    const [cert] = data.certificationsDetails
    data.certificationsDetails = [
      { ...cert, title: 'Salesforce Certified Data 360 Consultant' },
      { ...cert, title: 'Salesforce Certified' }
    ]
    data.superBadgeDetails = [{ title: 'Superbadge: Apex', iconUrl: '' }]
    const html = card(data, {
      showCertification: 'detail',
      showSuperBadge: 'detail'
    })
    for (const title of ['Data 360 Consultant', 'Salesforce Certified', 'Apex'])
      expect(html).toContain(`<div class="detail-text"><b>${title}</b>`)
  })

  it('puts a dot before a known status only', () => {
    const data = prepareData(...fullProfile())
    data.eventBadgeDetails = ['Expired', 'Unknown', '"><i>'].map(status => ({
      title: 'T',
      iconUrl: '',
      status
    }))
    const html = card(data, {
      showEventBadge: 'detail',
      showCertification: 'hidden'
    })
    expect(html.match(/class="status-dot"/g)).toHaveLength(1)
    expect(html).toContain('background-color: #D1383D"></span>Expired<')
    expect(html).not.toContain('<i>')
  })

  it('keeps the dot of a status written as a date', () => {
    const html = render(certificationsProfile, {
      showCertificationMaintenance: 'visible'
    })
    expect(html).toMatch(/#D4880B"><\/span>Maintenance due by/)
  })

  it('ends a limited list with a tile', () => {
    const html = render(certificationsProfile, {
      showCertification: 'detail',
      showCertificationLimit: 1
    })
    expect(html).toMatch(/<svg [^>]*aria-label="\+3" class="detail-logo"/)
  })
})

describe('skill colors of the modern card', () => {
  const colors = overrides =>
    [
      ...render(fullProfile, overrides).matchAll(
        /class="skill-bar" style="width: [\d.]+px; background-color: ([^;]+);/g
      )
    ].map(([, color]) => color)

  it.each(['full', 'compact'])('has one color per skill, %s', cardLayout => {
    const found = colors({ cardLayout, showSkillTheme: 'default' })
    expect(found).toEqual(neighborColors('Ranger', 'light', found.length))
    expect(new Set(found).size).toBe(found.length)
  })

  it.each(['olympic', 'halloween', 'winter', 'spring', 'summer', 'rank'])(
    'keeps the %s theme',
    showSkillTheme => {
      expect(colors({ showSkillTheme })).toEqual(
        colors({ showSkillTheme, cardStyle: 'classic' })
      )
    }
  )

  it('keeps the custom colors, only when all three are set', () => {
    const custom = {
      showSkillCustomColorHigh: '#111111',
      showSkillCustomColorMedium: '#222222',
      showSkillCustomColorLow: '#333333'
    }
    expect(colors(custom)[0]).toBe('#111111')
    expect(colors({ ...custom, showSkillCustomColorLow: '' })).toEqual(colors())
  })

  const ranks = [...RANKS, 'Unknown'].flatMap(rank =>
    ['light', 'dark'].map(theme => [rank, theme])
  )

  it.each(ranks)('%s, %s: white text reads on every bar', (rank, theme) => {
    for (const number of [1, 5, 20]) {
      const found = neighborColors(rank, theme, number)
      expect(found).toHaveLength(number)
      for (const color of found) {
        expect(ratio(color, '#FFFFFF')).toBeGreaterThanOrEqual(4.5)
        // Every bar stands out from the dark cards.
        if (theme === 'dark')
          expect(ratio(color, '#202830')).toBeGreaterThan(2.5)
      }
    }
  })

  it.each(ranks)('%s, %s: text reads on the tints', (rank, theme) => {
    const channels = hex =>
      [1, 3, 5].map(at => parseInt(hex.slice(at, at + 2), 16))
    const mix = (over, under, share) =>
      `#${channels(over)
        .map((value, i) =>
          Math.round(value * share + channels(under)[i] * (1 - share))
            .toString(16)
            .padStart(2, '0')
        )
        .join('')}`
    const accent = accentColor(rank, theme)
    const text = theme === 'dark' ? '#FFFFFF' : '#1F2328'
    const cards =
      theme === 'dark' ? ['#202830', '#0E1117', '#02040A'] : ['#FFFFFF']
    for (const background of cards) {
      // The next rank, then the small gray labels of the header.
      const fill = mix(accent, mix(text, background, 0.09), 0.38)
      expect(ratio(text, fill)).toBeGreaterThanOrEqual(4.5)
      const wash = mix(accent, background, 0.24)
      expect(ratio(mix(text, wash, 0.68), wash)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('muted text contrast', () => {
  const hex = color => {
    if (color === 'white') return [255, 255, 255]
    return [1, 3, 5].map(at => parseInt(color.slice(at, at + 2), 16))
  }
  const luminance = rgb => {
    const [r, g, b] = rgb.map(value => {
      const c = value / 255
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const contrast = (a, b) => {
    const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y)
    return (high + 0.05) / (low + 0.05)
  }
  const share =
    Number(
      /--color-muted: color-mix\(in srgb, var\(--color-text\) (\d+)%/.exec(
        modernStyles({ rank: 'Ranger' }, modern, 'light')
      )[1]
    ) / 100

  it.each([
    ['light', 'dimmed'],
    ['dark', 'dimmed'],
    ['dark', 'dark'],
    ['dark', 'high-contrast']
  ])('is at least 4.5:1, %s %s', (theme, darkStyle) => {
    const css = generateCss(theme, darkStyle)
    const color = name =>
      hex(new RegExp(`--color-${name}: ([^;]+);`).exec(css)[1])
    for (const name of ['background', 'block']) {
      const under = color(name)
      const muted = color('text').map(
        (value, i) => share * value + (1 - share) * under[i]
      )
      expect(contrast(muted, under)).toBeGreaterThanOrEqual(4.5)
    }
  })
})

describe('isAllowedRequest', () => {
  const request = (type, url) => ({ resourceType: () => type, url: () => url })

  it.each([
    ['font', 'data:font/woff2;base64,d09GMg', true],
    ['image', 'https://res.cloudinary.com/a.png', true],
    ['image', 'data:image/png;base64,iVBOR', true],
    ['image', 'https://tracker.example.com/a.png', false],
    ['font', 'https://res.cloudinary.com/a.woff2', false],
    ['font', 'https://fonts.gstatic.com/s/figtree.woff2', false],
    ['font', 'data:text/html;base64,PGI+', false],
    ['document', 'data:font/woff2;base64,d09GMg', false],
    ['script', 'data:text/javascript,alert(1)', false],
    ['image', 'data:font/woff2;base64,d09GMg', false]
  ])('%s %s: %s', (type, url, allowed) => {
    expect(isAllowedRequest(request(type, url))).toBe(allowed)
  })
})
