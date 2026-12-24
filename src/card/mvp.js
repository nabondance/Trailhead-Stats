// Only emitted with the label, so the default card keeps the same CSS. The
// colors are those of the MVP ribbon of Trailhead-Banner. The light border sets
// it apart from the dark cards.
const css = `
                    <style>
                      .mvp {
                        display: inline-block;
                        padding: 0.2em 0.6em;
                        border: 2px solid #40a2db;
                        border-radius: 8px;
                        background-color: #0d2b4e;
                        color: white;
                        font-size: 24px;
                        font-weight: bold;
                        line-height: 1.2;
                        letter-spacing: 0.06em;
                        text-shadow: none;
                        vertical-align: middle;
                      }
                    </style>`

// Next to the rank. Nothing for someone who is not an MVP.
function mvpLabel(data, inputs) {
  if (inputs.showMvp !== 'visible' || data.isMvp !== true) return ''
  return ` <span class="mvp">MVP</span>${css}`
}

export { mvpLabel }
