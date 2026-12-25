// The CSS of `card-style: modern`: an embedded font, a new type scale and the
// color of the Trailhead rank. No position, filter, opacity or clip-path here:
// see SVG_STYLE in cardSvg.js.
import { FIGTREE_LATIN, FIGTREE_LATIN_EXT } from './fonts/figtree.js'
import { accentColor } from './palette.js'

const isModern = inputs => inputs.cardStyle === 'modern'

// The range given with this subset by Google Fonts.
const LATIN_EXT_RANGE =
  'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113, U+2C60-2C7F, U+A720-A7FF'

const fontFace = (base64, range) => `
                  @font-face {
                    font-family: 'Card Figtree';
                    src: url(data:font/woff2;base64,${base64}) format('woff2');
                    font-weight: 300 900;${
                      range
                        ? `
                    unicode-range: ${range};`
                        : ''
                    }
                  }`

const css = `
                <style>${fontFace(FIGTREE_LATIN)}${fontFace(FIGTREE_LATIN_EXT, LATIN_EXT_RANGE)}
                  body {
                    font-family: 'Card Figtree', Arial, sans-serif;
                  }
                  .modern {
                    --color-muted: color-mix(in srgb, var(--color-text) 68%, transparent);
                    --color-wash: color-mix(in srgb, var(--color-accent) 24%, transparent);
                  }
                  .modern .card-header {
                    margin: -20px -20px 0;
                    padding: 28px 28px 20px;
                    border-bottom: 0;
                    border-radius: 12px 12px 0 0;
                    background-image: linear-gradient(var(--color-wash), transparent);
                  }
                  .modern .rank-logo {
                    max-width: 150px;
                    max-height: 150px;
                    margin-right: 26px;
                  }
                  .modern .card-header h1 {
                    margin: 0 0 14px;
                    font-size: 50px;
                    font-weight: 800;
                    line-height: 1.05;
                    letter-spacing: -0.03em;
                  }
                  .modern .card-header .mvp {
                    font-size: 0.48em;
                  }
                  .modern .next-rank {
                    --color-fill: color-mix(in srgb, var(--color-accent) 38%, transparent);
                    display: flex;
                    flex-wrap: wrap;
                    align-items: center;
                    justify-content: space-between;
                    gap: 4px 20px;
                    min-height: 62px;
                    box-sizing: border-box;
                    margin: 14px 0 0;
                    padding: 10px 20px;
                    border-radius: 12px;
                    background-color: color-mix(in srgb, var(--color-text) 9%, transparent);
                    background-image: linear-gradient(var(--color-fill), var(--color-fill));
                    background-repeat: no-repeat;
                    font-size: 20px;
                    font-weight: 500;
                    overflow-wrap: anywhere;
                  }
                  .modern .card-content {
                    line-height: 1.35;
                  }
                  .modern .card-content h2 {
                    margin: 28px 0 12px;
                    font-size: 26px;
                    font-weight: 700;
                    line-height: 1.2;
                    letter-spacing: -0.01em;
                  }
                  .modern .skill-bar {
                    border-radius: 8px;
                    font-weight: 600;
                  }
                  .modern .card-content .skill-container {
                    max-width: 800px;
                    overflow: hidden;
                  }
                  .modern .card-content .skill-bar {
                    min-width: max-content;
                    column-gap: 16px;
                    height: 42px;
                    margin-bottom: 7px;
                    line-height: 42px;
                  }
                  .modern .skill-name {
                    padding-left: 12px;
                  }
                  .modern .skill-points {
                    padding-right: 12px;
                    font-variant-numeric: tabular-nums;
                  }
                  .modern .detail {
                    color: var(--color-text);
                    font-weight: 500;
                    min-width: 0;
                    margin: 0;
                    padding: 0;
                    background-color: transparent;
                  }
                  .modern .detail b {
                    font-weight: 700;
                  }
                  .modern .detail-logo {
                    max-width: 76px;
                    max-height: 76px;
                    margin-right: 16px;
                  }
                  .modern svg.detail-logo {
                    width: 76px;
                    height: 76px;
                  }
                  .modern .detail-text {
                    min-width: 0;
                    overflow-wrap: anywhere;
                  }
                  .modern .detail-text b {
                    display: block;
                    line-height: 1.25;
                  }
                  .modern .detail-status {
                    color: var(--color-muted);
                    font-size: 18px;
                  }
                  .modern .latest-row {
                    display: flex;
                    align-items: center;
                    min-width: 0;
                  }
                  .modern .latest-row > div {
                    min-width: 0;
                  }
                  .modern .latest-icon {
                    flex: none;
                    width: 64px;
                    height: 64px;
                    object-fit: contain;
                    margin-right: 14px;
                  }
                  .modern .latest-kind {
                    display: block;
                    color: var(--color-muted);
                    font-size: 16px;
                    font-weight: 500;
                  }
                  .modern .latest-title {
                    display: block;
                    font-size: 20px;
                    font-weight: 700;
                    line-height: 1.25;
                    overflow-wrap: anywhere;
                  }
                  .modern.compact h1 {
                    font-weight: 800;
                    letter-spacing: -0.02em;
                  }
                  .modern .compact-figure {
                    color: var(--color-muted);
                    font-size: 18px;
                    font-weight: 500;
                  }
                  .modern .compact-figure b {
                    color: var(--color-text);
                    font-size: 38px;
                    font-weight: 800;
                    letter-spacing: -0.02em;
                    line-height: 1.1;
                  }
                  .modern .compact-rank {
                    border-right-color: color-mix(in srgb, var(--color-line) 25%, transparent);
                  }
                  .modern .card-header > .header-text {
                    flex: 1;
                    min-width: 0;
                    overflow-wrap: anywhere;
                  }
                  .modern .counters {
                    margin: 0;
                  }
                  .modern .figures {
                    display: flex;
                    flex-wrap: wrap;
                    gap: 10px 34px;
                    color: var(--color-muted);
                    font-size: 18px;
                    font-weight: 500;
                    line-height: 1.2;
                  }
                  .modern .figures b {
                    display: block;
                    color: var(--color-text);
                    font-size: 34px;
                    font-weight: 800;
                    line-height: 1.1;
                    letter-spacing: -0.02em;
                  }
                  .modern .medals {
                    flex: none;
                    display: grid;
                    gap: 12px;
                    width: 200px;
                    margin-left: 20px;
                    font-size: 17px;
                    font-weight: 600;
                    line-height: 1.2;
                    overflow-wrap: anywhere;
                  }
                  .modern .medal {
                    display: flex;
                    align-items: center;
                  }
                  .modern .medal > span {
                    min-width: 0;
                  }
                  .modern .agentblazer-medal {
                    flex: none;
                    max-width: 62px;
                    max-height: 62px;
                    margin-right: 12px;
                    object-fit: contain;
                  }
                  .modern .medals-single {
                    width: 132px;
                    text-align: center;
                  }
                  .modern .medals-single .medal {
                    flex-direction: column;
                  }
                  .modern .medals-single .agentblazer-medal {
                    max-width: 92px;
                    max-height: 92px;
                    margin: 0 0 8px;
                  }
                  .modern .latest {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 18px 28px;
                  }
                  .modern .latest-first {
                    grid-column: 1 / -1;
                  }
                  .modern .latest-first .latest-icon {
                    width: 104px;
                    height: 104px;
                    margin-right: 22px;
                  }
                  .modern .latest-first .latest-kind {
                    font-size: 19px;
                  }
                  .modern .latest-first .latest-title {
                    font-size: 30px;
                    letter-spacing: -0.015em;
                  }
                  .modern .detail-list {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 18px 28px;
                  }
                  .modern .status-dot {
                    display: inline-block;
                    width: 10px;
                    height: 10px;
                    margin-right: 8px;
                    border-radius: 5px;
                  }
                </style>`

// Nothing without `modern`, so the classic card keeps the same HTML.
const modernStyles = (data, inputs, styleTheme) =>
  isModern(inputs)
    ? `${css}
                <style>
                  .modern {
                    --color-accent: ${accentColor(data.rank, styleTheme)};
                  }
                </style>`
    : ''

// The narrow no-break space of French numbers is too thin in Figtree: 311 525
// would read as one block.
const modernText = (html, inputs) =>
  isModern(inputs) ? html.replaceAll('\u202f', '\u00a0') : html

export { isModern, modernStyles, modernText }
