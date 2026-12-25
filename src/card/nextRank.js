import { escapeHtml } from '../escape.js'
import { nextRankRemaining } from '../rankStatus.js'
import { isModern } from './modern.js'

// Only emitted with the block, so the default card keeps the same CSS. The
// outline keeps an empty bar visible on every background.
const css = color => `
                    <style>
                      .next-rank {
                        margin: 10px 0 15px;
                        overflow-wrap: anywhere;
                      }
                      .next-rank-text {
                        display: flex;
                        flex-wrap: wrap;
                        justify-content: space-between;
                        column-gap: 20px;
                        margin-bottom: 8px;
                      }
                      .next-rank-bar {
                        box-sizing: border-box;
                        height: 20px;
                        padding: 3px;
                        border: 1px solid var(--color-line);
                        border-radius: 10px;
                      }
                      .next-rank-fill {
                        height: 100%;
                        border-radius: 6px;
                        background-color: ${color};
                      }
                    </style>`

function nextRankSection(data, inputs, styleTheme) {
  if (inputs.showNextRank !== 'visible' || !data.nextRank) return ''
  const { title, progress } = data.nextRank
  // Rounded down: only a reached rank fills the bar.
  const width = Math.floor(progress * 1000) / 10
  const texts = `<span>Next rank: <b>${escapeHtml(title)}</b></span>
                            <span>${escapeHtml(nextRankRemaining(data.nextRank, inputs.locale))}</span>`
  // The bar is the background of the texts.
  if (isModern(inputs)) {
    return `
                    <div class="next-rank" style="background-size: ${width}% 100%">
                            ${texts}
                    </div>`
  }
  return `${css(styleTheme === 'dark' ? '#54AEFF' : '#0969DA')}
                    <div class="next-rank">
                        <div class="next-rank-text">
                            ${texts}
                        </div>
                        <div class="next-rank-bar"><div class="next-rank-fill" style="width: ${width}%;"></div></div>
                    </div>`
}

export { nextRankSection }
