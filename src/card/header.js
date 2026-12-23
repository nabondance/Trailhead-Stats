import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'

function headerSection(data, { locale }) {
  return `<div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div>
                            <h1>${escapeHtml(data.rank)}</h1>
                            <p><b>${escapeHtml(formatNumber(data.nbBadges, locale))}</b> Badge${data.nbBadges > 1 ? 's' : ''},
                            <b>${escapeHtml(formatNumber(data.points, locale))}</b> Points,
                            <b>${escapeHtml(formatNumber(data.trails, locale))}</b> Trail${data.trails > 1 ? 's' : ''}</p>
                        </div>
                    </div>`
}

export { headerSection }
