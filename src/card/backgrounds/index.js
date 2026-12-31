// The generative values of `card-background`. A style is a function that gets
// the art of the profile and returns the layers of the background, see svg.js.
import { backgroundArt } from './art.js'
import { topographic } from './topographic.js'
import { mountains } from './mountains.js'
import { nightSky } from './nightSky.js'
import { cssLayers } from './svg.js'
import { isModern } from '../modern.js'

const STYLES = new Map([
  ['topographic', topographic],
  ['mountains', mountains],
  ['night-sky', nightSky]
])
const GENERATIVE_BACKGROUNDS = [...STYLES.keys()]

// Text sits on the art, so it gets a halo in the card color, like the labels of
// a map. The skill bars have their own background, and so do the detail blocks
// of the classic card.
const HALO = [1, 2, 3, 5]
  .map(blur => `0 0 ${blur}px var(--color-background)`)
  .join(', ')

// The art is drawn at the size of the card, which is only known once the card is
// laid out. So the HTML holds an empty style for it, and what shows the card
// measures it, then fills this style with what
// artDrawer gives.
const ART_STYLE_ID = 'card-art'

// Chromium cannot capture a taller card, so a PNG needs no more art. An SVG is
// not captured.
const MAX_PNG_HEIGHT = 16384

// Only emitted with a generative background, so the other cards keep the same
// CSS.
function backgroundStyles(inputs) {
  if (!STYLES.has(inputs.cardBackground)) return ''
  return `
                <style>
                  .card {
                    text-shadow: ${HALO};
                  }
                  .skill-bar${isModern(inputs) ? '' : ', .detail'} {
                    text-shadow: none;
                  }
                </style>
                <style id="${ART_STYLE_ID}"></style>`
}

// Returns what draws the art of the card: a function of its height in pixels, which
// gives the CSS. Nothing without a generative background.
function artDrawer(data, inputs, styleTheme) {
  const draw = STYLES.get(inputs.cardBackground)
  if (!draw) return undefined
  const maxHeight = inputs.cardFormat === 'svg' ? Infinity : MAX_PNG_HEIGHT
  return height => {
    const artHeight = Math.min(Math.ceil(height), maxHeight)
    const layers = draw(backgroundArt(data, inputs, styleTheme, artHeight))
    const images = cssLayers(layers, artHeight)
    return `.card { background-image: ${images.join(', ')}; background-repeat: no-repeat; }`
  }
}

export {
  ART_STYLE_ID,
  GENERATIVE_BACKGROUNDS,
  MAX_PNG_HEIGHT,
  artDrawer,
  backgroundStyles
}
