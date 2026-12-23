// The counters of the card header: `show-counter` is their style, and
// `show-counter-list` their names, in order.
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

// Only the CSS of the chosen style is emitted, so the default card keeps its own.
const layoutCss = `
                  .counters {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 10px;
                    margin: 20px 0;
                    font-size: 22px;
                    line-height: 1.2;
                  }
                  .counter {
                    white-space: nowrap;
                  }
                  .compact .counters {
                    gap: 8px;
                    margin: 0;
                    font-size: 18px;
                  }
                  .compact-only .counters {
                    justify-content: center;
                  }`

// The light border sets the pills apart from the dark cards.
const pillCss = `
                  .counter {
                    padding: 6px 14px;
                    border: 1px solid color-mix(in srgb, white 25%, transparent);
                    border-radius: 999px;
                    color: white;
                    font-weight: 500;
                    text-shadow: none;
                  }`

// The clip hides the separator of the first counter of each line.
const statCss = `
                  .counters.counters-stat {
                    gap: 14px 0;
                    margin-left: -20px;
                    clip-path: inset(0 0 0 2px);
                  }
                  .counter {
                    display: flex;
                    flex-direction: column;
                    padding: 0 19px;
                    border-left: 1px solid color-mix(in srgb, var(--color-text) 25%, transparent);
                    font-size: 30px;
                    line-height: 1.1;
                  }
                  .counter small {
                    color: color-mix(in srgb, var(--color-text) 75%, transparent);
                    font-size: 16px;
                    line-height: 1.3;
                  }
                  .compact .counters.counters-stat {
                    gap: 12px 0;
                  }
                  .compact .counter {
                    font-size: 26px;
                  }
                  .compact-only .counters.counters-stat {
                    margin-left: 0;
                  }
                  .compact-only .counter {
                    border-color: transparent;
                  }`

const labelCss = `
                  .counters.counters-label {
                    gap: 8px;
                    font-size: 18px;
                  }
                  .counter {
                    display: flex;
                    overflow: hidden;
                    border-radius: 5px;
                    background-color: #555;
                    color: white;
                    line-height: 1;
                    text-shadow: none;
                  }
                  .counter > * {
                    padding: 8px 11px;
                    background-image: linear-gradient(rgb(255 255 255 / 10%), rgb(0 0 0 / 10%));
                    font-size: inherit;
                  }
                  .counter small {
                    font-weight: 600;
                  }
                  .compact .counters.counters-label {
                    font-size: 16px;
                  }`

// How each value of `show-counter` draws one counter.
const STYLES = {
  pill: {
    css: pillCss,
    draw: ({ number, label, color, labelFirst }) =>
      `<span class="counter" style="background-color: ${color}">${labelFirst ? `${label} <b>${number}</b>` : `<b>${number}</b> ${label}`}</span>`
  },
  stat: {
    css: statCss,
    draw: ({ number, label }) =>
      `<span class="counter"><b>${number}</b><small>${label}</small></span>`
  },
  label: {
    css: labelCss,
    draw: ({ number, label, color }) =>
      `<span class="counter"><small>${label}</small><b style="background-color: ${color}">${number}</b></span>`
  }
}

// Same as in action.yml, for an empty list.
const DEFAULT_COUNTERS = ['badges', 'superbadges', 'certifications']

// The renderer skips an unknown name: only the action refuses it.
function parseCounters(value) {
  const names = String(value ?? '')
    .split(',')
    .map(name => name.trim().toLowerCase())
    .filter(Boolean)
  return names.length > 0 ? [...new Set(names)] : DEFAULT_COUNTERS
}

const hasCounters = inputs => Object.hasOwn(STYLES, inputs.showCounter ?? '')

// Nothing, not even a wrapper, when every counter is missing or 0.
function countersBlock(data, inputs) {
  const { css, draw } = STYLES[inputs.showCounter]
  const items = parseCounters(inputs.showCounterList).flatMap(name => {
    const counter = COUNTERS.get(name)
    const value = counter?.value(data, inputs)
    if (!value) return []
    return draw({
      ...counter,
      label: counter.label(value),
      number: escapeHtml(formatNumber(value, inputs.locale))
    })
  })
  if (items.length === 0) return ''
  return `
                <style>${layoutCss}${css}
                </style><div class="counters counters-${inputs.showCounter}">${items.join('')}</div>`
}

export { COUNTERS, STYLES, countersBlock, hasCounters, parseCounters }
