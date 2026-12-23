// The `card-counters` input: figures drawn as colored pills.
import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { certificationList } from './certifications.js'
import { fdeLevel, groupStamps } from './stamps.js'

const plural = (value, name) => `${name}${value > 1 ? 's' : ''}`

// Every color is dark enough for white text.
const COUNTERS = new Map([
  [
    'badges',
    {
      color: '#1F6FB2',
      value: data => data.nbBadges,
      label: value => plural(value, 'Badge')
    }
  ],
  [
    'superbadges',
    {
      color: '#B45309',
      value: data => data.nbSuperBadges,
      label: value => plural(value, 'Superbadge')
    }
  ],
  [
    'certifications',
    {
      color: '#8A00C4',
      value: (data, inputs) => certificationList(data, inputs, 'table').length,
      label: value => plural(value, 'Certification')
    }
  ],
  [
    'trails',
    {
      color: '#06693F',
      value: data => data.trails,
      label: value => plural(value, 'Trail')
    }
  ],
  [
    'points',
    { color: '#18477D', value: data => data.points, label: () => 'Points' }
  ],
  [
    'stamps',
    {
      color: '#0B7A70',
      value: data => data.nbEarnedStamps,
      label: value => plural(value, 'Stamp')
    }
  ],
  [
    'fde-level',
    {
      color: '#0B5CAB',
      value: data => fdeLevel(data.earnedStampsDetails ?? []),
      label: () => 'FDE Level',
      labelFirst: true
    }
  ],
  [
    'implementation-ready',
    {
      color: '#5B3E96',
      value: data => groupStamps(data.earnedStampsDetails ?? []).ir.length,
      label: () => 'Implementation Ready'
    }
  ]
])

// Only emitted with pills, so the default card keeps the same CSS. The light
// border sets the pills apart from the dark cards.
const css = `
                <style>
                  .counters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 10px;
                    margin: 20px 0;
                    font-size: 22px;
                    line-height: 1.2;
                  }
                  .counter {
                    padding: 6px 14px;
                    border: 1px solid color-mix(in srgb, white 25%, transparent);
                    border-radius: 999px;
                    color: white;
                    font-weight: 500;
                    white-space: nowrap;
                    text-shadow: none;
                  }
                  .compact .counters {
                    gap: 8px;
                    margin: 0;
                    font-size: 18px;
                  }
                  .compact-only .counters {
                    justify-content: center;
                  }
                </style>`

// Takes the raw input or the list it gives. Empty means no pills.
function parseCounters(value, name = 'card-counters') {
  const items = Array.isArray(value) ? value : String(value ?? '').split(',')
  const names = items.map(item => item.trim().toLowerCase()).filter(Boolean)
  const unknown = names.find(name => !COUNTERS.has(name))
  if (unknown !== undefined) {
    throw new Error(
      `${name} must be a comma-separated list of [${[...COUNTERS.keys()].join(', ')}], got: ${JSON.stringify(unknown)}`
    )
  }
  return [...new Set(names)]
}

function pill(name, data, inputs) {
  const counter = COUNTERS.get(name)
  const value = counter.value(data, inputs)
  if (!value) return ''
  const number = `<b>${escapeHtml(formatNumber(value, inputs.locale))}</b>`
  const label = counter.label(value)
  const text = counter.labelFirst ? `${label} ${number}` : `${number} ${label}`
  return `<span class="counter" style="background-color: ${counter.color}">${text}</span>`
}

// Nothing, not even a wrapper, when every counter is missing or 0.
function counterPills(names, data, inputs) {
  const pills = names.map(name => pill(name, data, inputs)).join('')
  return pills ? `${css}<div class="counters">${pills}</div>` : ''
}

export { COUNTERS, parseCounters, counterPills }
