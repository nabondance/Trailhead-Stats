// The CSS of `card-style: modern`: an embedded font and a new type scale.
import { FIGTREE_LATIN, FIGTREE_LATIN_EXT } from './fonts/figtree.js'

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
                  }
                  .modern .card-header {
                    font-size: 24px;
                    padding-bottom: 20px;
                    margin-bottom: 20px;
                    border-bottom-color: color-mix(in srgb, var(--color-line) 25%, transparent);
                  }
                  .modern .rank-logo {
                    max-width: 170px;
                    max-height: 170px;
                    margin-right: 24px;
                  }
                  .modern .card-header h1 {
                    margin: 0 0 10px;
                    font-size: 46px;
                    font-weight: 800;
                    line-height: 1.1;
                    letter-spacing: -0.02em;
                  }
                  .modern .card-header p {
                    margin: 0;
                    color: var(--color-muted);
                    font-weight: 500;
                  }
                  .modern .card-header p b {
                    color: var(--color-text);
                    font-weight: 700;
                  }
                  .modern .agentblazer {
                    font-size: 24px;
                    font-weight: 700;
                    letter-spacing: -0.01em;
                  }
                  .modern .next-rank {
                    margin-bottom: 20px;
                  }
                  .modern .next-rank-text {
                    color: var(--color-muted);
                    font-size: 18px;
                    font-weight: 500;
                    align-items: baseline;
                  }
                  .modern .next-rank-text b {
                    color: var(--color-text);
                    font-size: 22px;
                    font-weight: 700;
                  }
                  .modern .next-rank-bar {
                    height: 14px;
                    padding: 0;
                    border: 0;
                    border-radius: 7px;
                    background-color: color-mix(in srgb, var(--color-text) 16%, transparent);
                  }
                  .modern .next-rank-fill {
                    border-radius: 7px;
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
                    font-weight: 600;
                  }
                  .modern .card-content .skill-bar {
                    margin-bottom: 6px;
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
                    padding: 10px 14px;
                  }
                  .modern .detail b {
                    font-weight: 700;
                  }
                  .modern .detail-logo {
                    max-width: 76px;
                    max-height: 76px;
                    margin-right: 16px;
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
                  .modern .latest {
                    display: grid;
                    grid-template-columns: 1fr 1fr;
                    gap: 14px 24px;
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
                </style>`

// Nothing without `modern`, so the classic card keeps the same HTML.
const modernStyles = inputs => (isModern(inputs) ? css : '')

// The narrow no-break space of French numbers is too thin in Figtree: 311 525
// would read as one block.
const modernText = (html, inputs) =>
  isModern(inputs) ? html.replaceAll('\u202f', '\u00a0') : html

export { isModern, modernStyles, modernText }
