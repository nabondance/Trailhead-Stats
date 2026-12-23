import { escapeHtml } from '../escape.js'

function headerSection(data) {
  return `<div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div>
                            <h1>${escapeHtml(data.rank)}</h1>
                            <p><b>${escapeHtml(data.nbBadges?.toLocaleString('fr'))}</b> Badge${data.nbBadges > 1 ? 's' : ''},
                            <b>${escapeHtml(data.points?.toLocaleString('fr'))}</b> Points,
                            <b>${escapeHtml(data.trails?.toLocaleString('fr'))}</b> Trail${data.trails > 1 ? 's' : ''}</p>
                        </div>
                    </div>`
}

export { headerSection }
