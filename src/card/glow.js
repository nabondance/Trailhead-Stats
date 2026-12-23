// The `card-glow` input: a soft light behind the icons, in the rank color.
import { luminance, rankColor, withLuminance } from './palette.js'

// A darker color barely shows as a light on the dark card.
const MIN_DARK_LUMINANCE = 0.3
const ALPHA = { light: 'b3', dark: 'e6' }

// The `icon` and `table` lists glow as one group: overlapping icons share one
// light, and hundreds of icons cost one filter. A logo with its own inline
// filter keeps it, and so has no light of its own.
const TARGETS = [
  '.rank-logo',
  '.compact-rank img',
  '.agentblazer-medal',
  '.detail-logo',
  '.latest-icon',
  '.icon-container',
  '.table-container',
  '.compact-icons'
]

function glowColor(rank, styleTheme) {
  const color = rankColor(rank)
  const tooDark = styleTheme === 'dark' && luminance(color) < MIN_DARK_LUMINANCE
  const lit = tooDark ? withLuminance(color, MIN_DARK_LUMINANCE) : color
  return `${lit}${ALPHA[styleTheme]}`
}

// Only emitted when visible, so the other cards keep the same CSS.
function glowStyles(data, inputs, styleTheme) {
  if (inputs.cardGlow !== 'visible') return ''
  const color = glowColor(data.rank, styleTheme)
  return `
                <style>
                  ${TARGETS.join(', ')} {
                    filter: drop-shadow(0 0 4px ${color}) drop-shadow(0 0 14px ${color});
                  }
                  /* No light in the transparent corners of the PNG. */
                  .card {
                    clip-path: inset(0 round 12px);
                  }
                </style>`
}

export { glowStyles }
