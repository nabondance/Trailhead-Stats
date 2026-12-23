import { escapeHtml } from '../escape.js'
import { agentblazerLabel } from '../rankStatus.js'

// Only emitted with the block, so the default card keeps the same CSS.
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

function agentblazerSection(data, inputs) {
  if (inputs.showAgentblazer !== 'visible' || !data.agentblazer) return ''
  const { imageUrl } = data.agentblazer
  // With an empty alt and no fixed size, a medal that fails to load takes no
  // room instead of showing a broken image.
  const medal = imageUrl
    ? `<img src="${escapeHtml(imageUrl)}" alt="" class="agentblazer-medal">`
    : ''
  return `${css}
                    <div class="agentblazer">${medal}<span>Agentblazer ${escapeHtml(agentblazerLabel(data.agentblazer))}</span></div>`
}

export { agentblazerSection }
