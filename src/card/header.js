import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { agentblazerMedal } from './agentblazer.js'
import { countersBlock, hasCounters } from './counters.js'
import { headerMedals } from './medalRow.js'
import { mvpLabel } from './mvp.js'
import { sfdxHardisMedal } from './sfdxHardis.js'
import { isModern } from './modern.js'

function headerSection(data, inputs) {
  if (isModern(inputs)) return modernHeader(data, inputs)
  return `<div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div>
                            <h1>${escapeHtml(data.rank)}${mvpLabel(data, inputs)}</h1>
                            ${
                              hasCounters(inputs)
                                ? countersBlock(data, inputs)
                                : figuresLine(data, inputs)
                            }
                        </div>
                    </div>`
}

// The width that is left for the title of the modern card, by number of medals,
// and the width of its characters and of the MVP label, in em.
const TITLE_ROOM = [608, 456, 388]
const TITLE_SIZE = { max: 50, min: 32, character: 0.475, mvp: 2.05 }

// A smaller title when the medals and the MVP label would wrap it.
function titleStyle(rank, label, medals) {
  const { max, min, character, mvp } = TITLE_SIZE
  const width = String(rank).length * character + (label ? mvp : 0)
  const size = Math.floor(TITLE_ROOM[medals.length] / width)
  return size < max ? ` style="font-size: ${Math.max(size, min)}px"` : ''
}

// The figures in columns, and the medals on the right.
function modernHeader(data, inputs) {
  const medals = [
    agentblazerMedal(data, inputs),
    sfdxHardisMedal(data, inputs)
  ].filter(Boolean)
  const label = mvpLabel(data, inputs)
  return `<div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div class="header-text">
                            <h1${titleStyle(data.rank, label, medals)}>${escapeHtml(data.rank)}${label}</h1>
                            ${
                              hasCounters(inputs)
                                ? countersBlock(data, inputs)
                                : figureColumns(data, inputs)
                            }
                        </div>${headerMedals(medals)}
                    </div>`
}

function figureColumns(data, { locale }) {
  const figures = [
    [data.nbBadges, data.nbBadges > 1 ? 'Badges' : 'Badge'],
    [data.points, 'Points'],
    [data.trails, data.trails > 1 ? 'Trails' : 'Trail']
  ]
    .filter(([value]) => value !== undefined && value !== null)
    .map(
      ([value, label]) =>
        `<div><b>${escapeHtml(formatNumber(value, locale))}</b>${label}</div>`
    )
  return `<div class="figures">${figures.join('')}</div>`
}

function figuresLine(data, { locale }) {
  const count = value =>
    escapeHtml(
      value === undefined || value === null
        ? undefined
        : formatNumber(value, locale)
    )
  return `<p><b>${count(data.nbBadges)}</b> Badge${data.nbBadges > 1 ? 's' : ''},
                            <b>${count(data.points)}</b> Points,
                            <b>${count(data.trails)}</b> Trail${data.trails > 1 ? 's' : ''}</p>`
}

export { headerSection }
