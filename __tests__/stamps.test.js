import { describe, expect, it, vi } from 'vitest'
import { prepareData } from '../src/displayStats.js'
import { generateHtmlContent } from '../src/card/html.js'
import { groupStamps, stampsSection } from '../src/card/stamps.js'
import { findRenderIssues } from '../scripts/agent/lib/render-issues.js'
import {
  fixtureInputs,
  emptyProfile,
  fullProfile,
  stampsProfile
} from './fixtures/trailhead.js'

vi.mock('@actions/core')
vi.mock('puppeteer-core', () => ({ default: {} }))

const byCategory = { ...fixtureInputs, showStampGroup: 'category' }
const section = (showStamp, profile = stampsProfile()) =>
  stampsSection(prepareData(...profile), { ...byCategory, showStamp })
const headings = html =>
  [...html.matchAll(/<h2>(.*?)<\/h2>/g)].map(match => match[1])

const withStamps = nodes => {
  const profile = fullProfile()
  profile[6].data.earnedStamps.edges = nodes.map(node => ({ node }))
  return profile
}

const stamp = (apiName, stampKind = 'WORKSHOP_GLOBAL') => ({
  apiName,
  stampKind
})
// The apiName of the stamps kept in each category.
const grouped = stamps =>
  Object.fromEntries(
    Object.entries(groupStamps(stamps)).map(([name, items]) => [
      name,
      items.map(item => item.apiName)
    ])
  )

describe('groupStamps', () => {
  it('keeps the highest FDE level, compared as a number', () => {
    const { fde, other } = grouped([
      stamp('agentforce-fde-level-9-2027'),
      stamp('agentforce-fde-level-10-2026'),
      stamp('agentforce-fde-level-1-2026')
    ])
    expect(fde).toEqual(['agentforce-fde-level-10-2026'])
    expect(other).toEqual([])
  })

  it('keeps the latest year of the highest FDE level', () => {
    expect(
      grouped([
        stamp('agentforce-fde-level-2-2026'),
        stamp('agentforce-fde-level-2-2027'),
        stamp('agentforce-fde-level-1-2028')
      ]).fde
    ).toEqual(['agentforce-fde-level-2-2027'])
  })

  it('keeps the latest year of each IR product, in the given order', () => {
    expect(
      grouped([
        stamp('data-360-ir-2025'),
        stamp('agentforce-ir-2025'),
        stamp('agentforce-ir-2026')
      ]).ir
    ).toEqual(['data-360-ir-2025', 'agentforce-ir-2026'])
  })

  it('never drops a stamp it cannot classify', () => {
    const unknown = [
      stamp(undefined),
      stamp(null, null),
      stamp('', undefined),
      stamp('agentforce-fde-level-x-2026'),
      stamp('agentforce-ir-soon'),
      stamp('my-workshop-2026', 'SOMETHING_NEW')
    ]
    expect(groupStamps(unknown)).toEqual({
      fde: [],
      ir: [],
      event: [],
      other: unknown
    })
  })

  it('keeps an event without an apiName', () => {
    const events = [stamp(null, 'EVENT_VIRTUAL'), stamp(null, 'EVENT_NEW_KIND')]
    expect(groupStamps(events)).toMatchObject({ event: events, other: [] })
  })
})

describe('show-stamp-group: category', () => {
  it.each(['icon', 'table', 'detail'])(
    'gives each category its heading and stamps with show-stamp: %s',
    showStamp => {
      const html = section(showStamp)
      expect(headings(html)).toEqual([
        '1 Agentforce FDE Stamp:',
        '2 Implementation Ready Stamps:',
        '2 Event Stamps:',
        '2 Other Stamps:'
      ])
      expect([...html.matchAll(/alt="(.*?)"/g)].map(match => match[1])).toEqual(
        [
          'Agentforce FDE Ready Practitioner',
          'Data 360 Implementation Ready',
          'Agentforce Implementation Ready 2026',
          'Dreamforce 2025',
          'Dreamforce 2024',
          'Community Workshop',
          'Mystery Stamp'
        ]
      )
      expect(findRenderIssues(showStamp, html)).toEqual([])
    }
  )

  it('shows only the headings with show-stamp: number', () => {
    expect(section('number')).toBe(
      '<h2>1 Agentforce FDE Stamp</h2><h2>2 Implementation Ready Stamps</h2><h2>2 Event Stamps</h2><h2>2 Other Stamps</h2>'
    )
  })

  it('shows nothing when hidden, or without stamps', () => {
    expect(section('hidden')).toBe('')
    expect(section('table', emptyProfile())).toBe('')
    expect(stampsSection({}, byCategory)).toBe('')
  })

  it('leaves out the empty categories', () => {
    expect(headings(section('table', fullProfile()))).toEqual([
      '2 Event Stamps:'
    ])
  })

  it('escapes hostile values', () => {
    const evil = '"><script>alert(1)</script>'
    const html = section(
      'detail',
      withStamps([
        { name: evil, apiName: evil, kind: evil, eventLocation: evil },
        { name: evil, apiName: `${evil}-ir-2026`, iconUrl: evil }
      ])
    )
    expect(html).not.toContain('<script>')
    expect(headings(html)).toEqual([
      '1 Implementation Ready Stamp:',
      '1 Other Stamp:'
    ])
  })

  it('changes only the stamps section, so Last Stamp covers every stamp', () => {
    const data = prepareData(...stampsProfile())
    const none = generateHtmlContent(data, fixtureInputs, 'light')
    const category = generateHtmlContent(data, byCategory, 'light')

    expect(headings(none)).toContain('9 Stamps:')
    expect(category).toBe(
      none.replace(
        stampsSection(data, fixtureInputs),
        stampsSection(data, byCategory)
      )
    )
    expect(category).toContain(
      '<p>Last Stamp: Agentforce FDE Ready Practitioner</p>'
    )
  })
})

describe('stamp location on the card', () => {
  const detail = nodes =>
    stampsSection(prepareData(...withStamps(nodes)), {
      ...fixtureInputs,
      showStamp: 'detail'
    })
  const node = fields => ({
    name: 'Ready',
    iconUrl: 'data:image/png,',
    ...fields
  })

  it.each([
    ['the location', { eventLocation: 'Global' }, '&nbsp;-&nbsp;Global'],
    ['nothing without one', { eventLocation: null }, ''],
    ['nothing when it is empty', { eventLocation: '' }, ''],
    ['nothing when it is missing', {}, '']
  ])('shows %s for WORKSHOP_GLOBAL', (_label, fields, shown) => {
    const html = detail([node({ kind: 'WORKSHOP_GLOBAL', ...fields })])
    expect(html).toContain(`<b>Ready</b>${shown}\n`)
    expect(html).not.toContain('WORKSHOP_GLOBAL')
  })

  it('keeps Virtual for a virtual event', () => {
    expect(detail([node({ kind: 'EVENT_VIRTUAL' })])).toContain(
      '<b>Ready</b>&nbsp;-&nbsp;Virtual\n'
    )
  })
})
