import { describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

import { prepareData } from '../src/displayStats.js'
import { selectHtmlDisplay } from '../src/card/display.js'
import { generateHtmlContent } from '../src/card/html.js'
import { certificationsSection } from '../src/card/certifications.js'
import { stampsSection } from '../src/card/stamps.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  busyProfile,
  certificationsProfile,
  stampsProfile
} from './fixtures/trailhead.js'

const DRAWN = ['icon', 'table', 'detail']
const item = number => ({
  title: `Item ${number}`,
  iconUrl: 'data:image/png,x'
})
const items = count => Array.from({ length: count }, (_, i) => item(i + 1))

const headings = html =>
  [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(match => match[1])
const titles = html => [...html.matchAll(/ alt="([^"]*)"/g)].map(m => m[1])
// The visible text of the tile, or of the row.
const tiles = html => [...html.matchAll(/>(\+[^<]*)</g)].map(match => match[1])

describe.each(DRAWN)('limit in %s', display => {
  const render = (details, limit) =>
    selectHtmlDisplay(display, details, 'Badge', limit, 'badge')

  it('keeps the first items, the full count and adds the tile last', () => {
    const html = render(items(5), 2)
    expect(headings(html)).toEqual(['5 Badges:'])
    expect(titles(html)).toEqual(['Item 1', 'Item 2'])
    expect(tiles(html)).toEqual(['+3'])
    expect(html.indexOf('+3')).toBeGreaterThan(html.indexOf('Item 2'))
  })

  it.each([undefined, '', 5, 6])('changes nothing with %j for 5', limit => {
    expect(render(items(5), limit)).toBe(render(items(5)))
    expect(tiles(render(items(5), limit))).toEqual([])
  })

  it('adds up to the title when some items have no icon', () => {
    const details = [{ title: 'No icon' }, ...items(5), { title: 'No icon' }]
    const html = render(details, 2)
    expect(headings(html)).toEqual(['7 Badges:'])
    expect(titles(html)).toEqual(['Item 1', 'Item 2'])
    expect(tiles(html)).toEqual(['+5'])
  })

  it.each([null, ''])('counts an item whose icon is %j', iconUrl => {
    const html = render([{ title: 'No icon', iconUrl }, ...items(3)], 2)
    // It only has a place in `detail`, where its text is drawn.
    const first = display === 'detail' ? 'No icon' : 'Item 2'
    expect(titles(html).sort()).toEqual(['Item 1', first])
    expect(tiles(html)).toEqual(['+2'])
  })

  it('has no tile when the limit hides no icon', () => {
    const details = [...items(2), { title: 'No icon' }]
    expect(render(details, 2)).toBe(render(details))
    expect(tiles(render(details, 2))).toEqual([])
  })

  it('renders nothing for an empty or missing list', () => {
    expect(render([], 2)).toBe('')
    expect(render(undefined, 2)).toBe('')
  })
})

it.each([null, ''])('keeps every row when an icon is %j', iconUrl => {
  const details = [...items(2), { title: 'No icon', iconUrl }]
  const render = limit => selectHtmlDisplay('detail', details, 'Badge', limit)
  expect(render(3)).toBe(render())
  expect(titles(render(3))).toContain('No icon')
})

it.each(['number', 'hidden'])('has no effect in %s', display => {
  expect(selectHtmlDisplay(display, items(5), 'Badge', 2)).toBe(
    selectHtmlDisplay(display, items(5), 'Badge')
  )
})

it('keeps a large count inside the tile', () => {
  const html = selectHtmlDisplay('icon', items(12001), 'Badge', 1, 'badge')
  expect(tiles(html)).toEqual([`+${(12000).toLocaleString('fr')}`])
  expect(html).toContain('font-size: 17px')
})

it('applies after the certification filters and sort', () => {
  const html = certificationsSection(prepareData(...certificationsProfile()), {
    ...fixtureInputs,
    showCertification: 'icon',
    certificationExpired: 'hidden',
    certificationSort: 'oldest',
    showCertificationLimit: 2
  })
  expect(headings(html)).toEqual(['3 Certifications:'])
  expect(titles(html)).toEqual(['Platform App Builder', 'Platform Foundations'])
  expect(tiles(html)).toEqual(['+1'])
})

it('applies to each stamp category', () => {
  const html = stampsSection(prepareData(...stampsProfile()), {
    ...fixtureInputs,
    showStampGroup: 'category',
    showStampLimit: 1
  })
  expect(headings(html)).toEqual([
    '1 Agentforce FDE Stamp:',
    '2 Implementation Ready Stamps:',
    '2 Event Stamps:',
    '2 Other Stamps:'
  ])
  expect(tiles(html)).toEqual(['+1', '+1', '+1'])
})

it.each([
  ['showCertificationLimit', 'showCertification', '+39'],
  ['showBadgeLimit', 'showBadge', '+1'],
  ['showEventBadgeLimit', 'showEventBadge', '+17'],
  ['showStampLimit', 'showStamp', '+1']
])('%s only limits its section', (limit, show, text) => {
  const html = generateHtmlContent(
    prepareData(...busyProfile()),
    { ...fixtureInputs, [show]: 'icon', [limit]: 1 },
    'light'
  )
  expect(tiles(html)).toEqual([text])
  expect(findRenderIssues(limit, html)).toEqual([])
})

it('showSuperBadgeLimit limits the superbadges', () => {
  const data = { ...prepareData(...busyProfile()), superBadgeDetails: items(3) }
  const inputs = { ...fixtureInputs, showSuperBadgeLimit: 1 }
  expect(tiles(generateHtmlContent(data, inputs, 'light'))).toEqual(['+2'])
})

it('gives the tile the shape of the icons it follows', () => {
  const busy = prepareData(...busyProfile())
  const data = {
    ...busy,
    certificationsDetails: items(2),
    badgeDetails: items(2),
    superBadgeDetails: items(2),
    eventBadgeDetails: items(2),
    earnedStampsDetails: items(2)
  }
  const inputs = {
    ...fixtureInputs,
    showCertification: 'table',
    showBadge: 'icon',
    showEventBadge: 'icon',
    showCertificationLimit: 1,
    showBadgeLimit: 1,
    showSuperBadgeLimit: 1,
    showEventBadgeLimit: 1,
    showStampLimit: 1
  }
  const html = generateHtmlContent(data, inputs, 'light')
  // Each tile has its whole shape, then its border around the inside.
  const paths = [...html.matchAll(/<path d="([^"]*)"/g)].map(match => match[1])
  const shapes = paths.filter((_path, index) => index % 2 === 0)
  shapes.forEach((shape, index) => {
    expect(paths[index * 2 + 1].startsWith(shape)).toBe(true)
  })
  const [certification, badge, superbadge, eventBadge, stamp] = shapes
  expect(shapes).toHaveLength(5)
  expect(eventBadge).toBe(badge)
  expect(new Set([certification, badge, superbadge, stamp]).size).toBe(4)
  for (const shape of shapes) expect(shape).toMatch(/^M[-\d. MLQalz]+z$/)
})
