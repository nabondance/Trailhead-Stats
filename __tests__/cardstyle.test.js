import { describe, expect, it, vi } from 'vitest'
vi.mock('puppeteer-core', () => ({ default: {} }))

import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { generateCss } from '../src/cardCss.js'
import { modernStyles } from '../src/card/modern.js'
import { isAllowedRequest } from '../src/cardGenerator.js'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile,
  busyProfile,
  certificationsProfile,
  stampsProfile,
  hostileProfile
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
      /<div class="detail-text"><b>Platform App Builder<\/b><span class="detail-status">Maintenance due by/
    )
  })

  it('keeps the compact content', () => {
    const strip = html =>
      html
        .slice(html.indexOf('<body>'))
        .replace(' modern', '')
        .replace(/<style>[\s\S]*?<\/style>|\s+/g, '')
    const data = prepareData(...busyProfile())
    const inputs = { cardLayout: 'compact' }
    expect(strip(card(data, inputs))).toBe(
      strip(card(data, { ...inputs, cardStyle: 'classic' }))
    )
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
        modernStyles(modern)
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
