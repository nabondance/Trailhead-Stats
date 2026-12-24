import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { countersBlock, hasCounters } from './counters.js'
import { mvpLabel } from './mvp.js'

function headerSection(data, inputs) {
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
