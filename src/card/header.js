import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { counterPills, parseCounters } from './counters.js'

function headerSection(data, inputs) {
  const counters = parseCounters(inputs.cardCounters)
  return `<div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div>
                            <h1>${escapeHtml(data.rank)}</h1>
                            ${
                              counters.length > 0
                                ? counterPills(counters, data, inputs)
                                : figuresLine(data, inputs)
                            }
                        </div>
                    </div>`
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
