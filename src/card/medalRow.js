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

// A medal and its name, under the header. The classes keep the name of the first
// row that used them.
function medalRow(imageUrl, text) {
  // With an empty alt and no fixed size, a medal that fails to load takes no
  // room instead of showing a broken image.
  const medal = imageUrl
    ? `<img src="${escapeHtml(imageUrl)}" alt="" class="agentblazer-medal">`
    : ''
  return `${css}
                    <div class="agentblazer">${medal}<span>${escapeHtml(text)}</span></div>`
}

export { medalRow }
