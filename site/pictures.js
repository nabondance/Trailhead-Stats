// What an option value looks like: a small example card made by the real card
// code, the skill bars in its colors, or a sketch of a display mode.
import { ART_STYLE_ID, artDrawer } from '../src/card/backgrounds/index.js'
import { generateHtmlContent } from '../src/card/html.js'
import { el, svg } from './dom.js'

const CARD_WIDTH = 840

// A frame is in standards mode, but the action draws the card in quirks mode. It
// would leave a gap under each row of icons there, and a card that is too tall.
const QUIRKS = '<style>.icon > *, .table > * { vertical-align: top }</style>'

// The card code runs here; its result only goes in a frame without scripts. The
// page can measure the frame, nothing more.
function cardFrame(html, title) {
  const frame = el('iframe', {
    sandbox: 'allow-same-origin',
    title,
    tabindex: '-1',
    srcdoc: html + QUIRKS
  })
  frame.width = CARD_WIDTH
  return frame
}

// What draws the generative background of the card in a frame, and what is drawn.
const arts = new WeakMap()

// A generative background is not in the HTML of the card, so two backgrounds can
// have the same HTML. The next fitFrame draws it.
function setArt(frame, drawArt) {
  arts.set(frame, { ...arts.get(frame), drawArt, height: 0 })
}

// The card is centered in its frame, so the frame takes the height of the card.
// A frame that is not on screen has nothing to measure, and gets no height yet.
function fitFrame(frame) {
  const card = frame.contentDocument.querySelector('.card')
  const height = Math.ceil(card?.getBoundingClientRect().height ?? 0)
  if (height > 0) {
    frame.height = height
    showArt(frame, height)
  }
  return card
}

// Like addArt for the PNG: drawn at the height of the card, once it is laid out.
function showArt(frame, height) {
  const art = arts.get(frame)
  if (!art?.drawArt || art.height === height) return
  art.height = height
  const css = art.drawArt(height)
  // The same image again would load again, and flash.
  if (art.css === css) return
  art.css = css
  frame.contentDocument.getElementById(ART_STYLE_ID).textContent = css
}

// The outline that Trailhead gives to each kind of icon, 2 units wide. The first
// match wins, and the badges are round.
const OUTLINES = [
  [/superbadge/, 'M0-1 .87-.5v1L0 1l-.87-.5v-1z'],
  [/certification/, 'M-.48-1h.96L1-.3.8.6 0 1-.8.6-1-.3z'],
  [/stamp/, 'M-.86-1H.86V1H-.86z'],
  [/./, 'M0-1a1 1 0 0 1 0 2 1 1 0 0 1 0-2z']
]

function sketchParts(name) {
  const [, d] = OUTLINES.find(([match]) => match.test(name))
  const shape = (x, y, size) =>
    svg('path', { d, transform: `translate(${x} ${y}) scale(${size})` })
  const row = (y, width) => [
    shape(9, y, 5.5),
    svg('rect', { x: 18, y: y - 2, width, height: 4, rx: 2 })
  ]
  return {
    hidden: () => [
      svg('rect', { class: 'sketch-empty', x: 5, y: 5, width: 38, height: 22 })
    ],
    icon: () => [11, 19.5, 28, 36.5].map(x => shape(x, 16, 7)),
    table: () =>
      [9, 24, 39].flatMap(x => [shape(x, 8.5, 6), shape(x, 23.5, 6)]),
    detail: () => [...row(8, 24), ...row(23, 17)],
    number: () => {
      const text = svg('text', { x: 24, y: 24, 'text-anchor': 'middle' })
      text.textContent = '12'
      return [text]
    }
  }
}

// A display mode, with the icons of the option it belongs to.
function sketch({ name }, value) {
  const parts = sketchParts(name)
  if (!Object.hasOwn(parts, value)) return undefined
  return svg(
    'svg',
    { class: 'sketch', viewBox: '0 0 48 32', 'aria-hidden': 'true' },
    ...parts[value]()
  )
}

// The colors are read from the skill bars of the card itself, so a new theme
// needs nothing here.
function drawBars(element, { html }) {
  const card = new DOMParser().parseFromString(html, 'text/html')
  const colors = [...card.querySelectorAll('.skill-bar')].map(
    bar => bar.style.backgroundColor
  )
  element.replaceChildren(
    ...[...new Set(colors)].map(color => {
      const bar = el('i')
      bar.style.backgroundColor = color
      return bar
    })
  )
}

function drawCard(element, { html, drawArt }) {
  const frame = cardFrame(html, 'Small example card')
  setArt(frame, drawArt)
  frame.addEventListener('load', () => fitFrame(frame))
  element.replaceChildren(frame)
}

// The pictures made from a card. Each is drawn when it is on screen, and again
// when its card changes. `inputsOf` gives the inputs and the theme of the card.
function createPictures(data) {
  const pictures = []
  const add = (kind, inputsOf) => {
    const element = el('span', {
      class: `picture-${kind}`,
      'aria-hidden': 'true'
    })
    const draw = kind === 'bars' ? drawBars : drawCard
    pictures.push({ element, draw, inputsOf })
    return element
  }
  const refresh = () => {
    for (const picture of pictures) {
      if (picture.element.offsetParent === null) continue
      const { inputs, theme } = picture.inputsOf()
      const html = generateHtmlContent(data, inputs, theme)
      if (picture.html === html) {
        // It may have loaded while it was not on screen.
        const frame = picture.element.querySelector('iframe:not([height])')
        if (frame) fitFrame(frame)
        continue
      }
      picture.html = html
      const drawArt = artDrawer(data, inputs, theme)
      picture.draw(picture.element, { html, drawArt })
    }
  }
  return { add, refresh }
}

export { CARD_WIDTH, cardFrame, createPictures, fitFrame, setArt, sketch }
