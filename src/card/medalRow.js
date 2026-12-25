import { escapeHtml } from '../escape.js'

// Only emitted with the row, so the default card keeps the same CSS.
const css = `
                    <style>
                      .agentblazer {
                        display: flex;
                        align-items: center;
                        font-size: 24px;
                        font-weight: bold;
                        margin: 10px 0;
                        overflow-wrap: anywhere;
                      }
                      .agentblazer-medal {
                        max-width: 80px;
                        max-height: 80px;
                        margin-right: 10px;
                      }
                    </style>`

function medalImage(imageUrl) {
  // With an empty alt and no fixed size, a medal that fails to load takes no
  // room instead of showing a broken image.
  return imageUrl
    ? `<img src="${escapeHtml(imageUrl)}" alt="" class="agentblazer-medal">`
    : ''
}

// A medal and its name, under the header, or nothing without a medal. The
// classes keep the name of the first row that used them.
function medalRow(medal) {
  if (!medal) return ''
  return `${css}
                    <div class="agentblazer">${medalImage(medal.imageUrl)}<span>${escapeHtml(medal.text)}</span></div>`
}

// The same medals in the header of the modern card.
function headerMedals(medals) {
  if (medals.length === 0) return ''
  const items = medals.map(
    ({ imageUrl, text }) =>
      `<div class="medal">${medalImage(imageUrl)}<span>${escapeHtml(text)}</span></div>`
  )
  return `<div class="medals${medals.length === 1 ? ' medals-single' : ''}">${items.join('')}</div>`
}

export { headerMedals, medalRow }
