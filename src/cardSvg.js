// The `card-format: svg` card: the HTML of the PNG card in a foreignObject.
// A README shows it as an image, which loads nothing: every icon and font is
// embedded, and the icons are made smaller first, or the file would be huge.
import * as core from '@actions/core'

// Pixels per CSS pixel of the icons, for sharp screens. Text is always sharp.
const ICON_SCALE = 2
const ICON_QUALITY = 0.85
// Icons sent to the browser at once.
const BATCH_SIZE = 50
// The light of `card-glow` is blurred, so half the pixels are enough.
const GLOW_SCALE = 0.5
// How far around the icons the light is drawn, in CSS pixels.
const GLOW_MARGIN = 48
// Safari decodes a larger image (500 KB of pixels) after it draws the SVG, so
// the image never shows.
const MAX_PIXELS = 120000

// An SVG is laid out in standards mode, while the HTML of the card has no
// doctype. With one, the page measures what the SVG shows. The style undoes the
// only difference: some space under each icon of a list.
//
// Safari draws an element with a position, a filter, an opacity or a clip-path
// at the wrong place and size when the SVG is scaled, as on a phone (WebKit bug
// 23113). So the card has none in the SVG: see measureCard and serializeCard.
const SVG_STYLE = `<style>
                  body { display: block; height: auto; }
                  .icon, .table { position: static; }
                  .icon > *, .table > * { display: block; }
                </style>`

function svgHtml(htmlContent) {
  return `<!DOCTYPE html>${htmlContent.replace('</head>', () => `${SVG_STYLE}</head>`)}`
}

const withoutHash = url => url.split('#')[0]

// Keeps the images the page loads, under the address the card gives. To be
// called before the card is loaded. Returns a function that gives them all.
function collectImages(page) {
  const images = new Map()
  const pending = []
  const collect = async request => {
    const response = request.response()
    if (request.resourceType() !== 'image') return
    // A browser shows the image of an error page too, but a redirect has none.
    if (response.status() >= 300 && response.status() < 400) return
    if (request.url().startsWith('data:')) return
    const [first = request] = request.redirectChain()
    const type = (response.headers()['content-type'] ?? '').split(';')[0].trim()
    images.set(withoutHash(first.url()), {
      type,
      base64: (await response.buffer()).toString('base64')
    })
  }
  // Not on the response: the body of one that stalls and is then stopped never
  // comes, and waiting for it would never end.
  page.on('requestfinished', request => {
    pending.push(
      collect(request).catch(error =>
        core.debug(`Card image: ${error.message}`)
      )
    )
  })
  return async () => {
    await Promise.all(pending)
    return images
  }
}

/* v8 ignore start -- these run in the browser: the card previews cover them */

// The icons of the card, with their size and the effects to draw in them, and
// the lights around them: the size of each one, its blurs and what it surrounds.
function measureCard(card) {
  const icons = [...card.querySelectorAll('img')]
  const blurs = filter =>
    [...filter.matchAll(/drop-shadow\((.+?\)) 0px 0px ([\d.]+)px\)/g)]
      .map(([, color, radius]) => ({ color, radius: Number(radius) }))
      .filter(({ radius }) => radius > 0)
  const glows = []
  card.querySelectorAll('*').forEach((element, index) => {
    const lights = blurs(getComputedStyle(element).filter)
    if (lights.length === 0) return
    const box = element.getBoundingClientRect()
    const isIcon = element instanceof HTMLImageElement
    // A "+X" tile of the `detail` display has its own light, like an icon.
    const parts = element.matches('img, svg')
      ? [element]
      : [...element.querySelectorAll('img, svg')]
    glows.push({
      index,
      lights,
      width: box.width,
      height: box.height,
      // Nothing shows through a dimmed icon, except in a group.
      hollow: isIcon && getComputedStyle(element).opacity !== '1',
      parts: parts.map(part => {
        const { x, y, width, height } = part.getBoundingClientRect()
        const place = { x: x - box.x, y: y - box.y, width, height }
        if (part instanceof HTMLImageElement) {
          const cover = getComputedStyle(part).objectFit === 'cover'
          return { ...place, cover, icon: icons.indexOf(part) }
        }
        const tile = part.cloneNode(true)
        tile.setAttribute('width', width)
        tile.setAttribute('height', height)
        const markup = new XMLSerializer().serializeToString(tile)
        const uri = `data:image/svg+xml,${encodeURIComponent(markup)}`
        return { ...place, uri }
      })
    })
  })
  return {
    icons: icons.map(icon => {
      const { filter, opacity, objectFit } = getComputedStyle(icon)
      return {
        src: icon.src,
        width: icon.clientWidth,
        height: icon.clientHeight,
        naturalWidth: icon.naturalWidth,
        naturalHeight: icon.naturalHeight,
        cover: objectFit === 'cover',
        filter: blurs(filter).length > 0 ? 'none' : filter,
        opacity: Number(opacity)
      }
    }),
    glows
  }
}

// Each icon as a WebP of the given size, with its effects, or null when it
// cannot be decoded.
function encodeIcons(icons, quality) {
  const encode = async ({ uri, width, height, filter, opacity }) => {
    const image = new Image()
    image.src = uri
    await image.decode()
    const canvas = new OffscreenCanvas(width, height)
    // Drawn without the GPU, so the same icon always gives the same file.
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    context.filter = filter
    context.globalAlpha = opacity
    context.drawImage(image, 0, 0, width, height)
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
    let binary = ''
    for (const byte of new Uint8Array(await blob.arrayBuffer())) {
      binary += String.fromCharCode(byte)
    }
    return btoa(binary)
  }
  return Promise.all(icons.map(icon => encode(icon).catch(() => null)))
}

// The light around some icons, without them, as the CSS background of a box that
// goes `margin` past them. In bands, so no image has more than `maxPixels`.
async function encodeGlow(glow, { margin, maxScale, maxPixels, quality }) {
  const fullWidth = glow.width + 2 * margin
  const fullHeight = glow.height + 2 * margin
  // Chromium draws no canvas above this height.
  const scale = Math.min(maxScale, 16384 / fullHeight)
  const canvasWidth = Math.ceil(fullWidth * scale)
  const canvasHeight = Math.ceil(fullHeight * scale)
  const layer = (height = canvasHeight) =>
    new OffscreenCanvas(canvasWidth, height).getContext('2d', {
      willReadFrequently: true
    })
  const shape = layer()
  shape.imageSmoothingQuality = 'high'
  const images = await Promise.all(
    glow.parts.map(async ({ uri }) => {
      const image = new Image()
      image.src = uri
      await image.decode()
      return image
    })
  )
  glow.parts.forEach(({ x, y, width, height, cover }, index) => {
    const image = images[index]
    const fit = Math[cover ? 'max' : 'min'](
      width / image.naturalWidth,
      height / image.naturalHeight
    )
    const shownWidth = image.naturalWidth * fit
    const shownHeight = image.naturalHeight * fit
    shape.save()
    shape.scale(scale, scale)
    shape.translate(margin + x, margin + y)
    shape.beginPath()
    shape.rect(0, 0, width, height)
    shape.clip()
    shape.drawImage(
      image,
      (width - shownWidth) / 2,
      (height - shownHeight) / 2,
      shownWidth,
      shownHeight
    )
    shape.restore()
  })
  // Like the CSS filter: each light is the one of all that is drawn before it.
  const light = layer()
  for (const { color, radius } of glow.lights) {
    const blurred = layer()
    blurred.filter = `blur(${radius * scale}px)`
    const drawn = layer()
    drawn.drawImage(light.canvas, 0, 0)
    drawn.drawImage(shape.canvas, 0, 0)
    blurred.drawImage(drawn.canvas, 0, 0)
    blurred.filter = 'none'
    blurred.globalCompositeOperation = 'source-in'
    blurred.fillStyle = color
    blurred.fillRect(0, 0, blurred.canvas.width, blurred.canvas.height)
    light.globalCompositeOperation = 'destination-over'
    light.drawImage(blurred.canvas, 0, 0)
  }
  if (glow.hollow) {
    light.globalCompositeOperation = 'destination-out'
    // A dimmed icon is translucent: once is not enough.
    for (let i = 0; i < 6; i++) light.drawImage(shape.canvas, 0, 0)
  }
  const dataUri = blob =>
    new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error)
      reader.readAsDataURL(blob)
    })
  const bandHeight = Math.floor(maxPixels / canvasWidth)
  const bands = []
  for (let top = 0; top < canvasHeight; top += bandHeight) {
    const height = Math.min(bandHeight, canvasHeight - top)
    const band = layer(height)
    band.drawImage(light.canvas, 0, -top)
    const uri = await dataUri(
      await band.canvas.convertToBlob({ type: 'image/webp', quality })
    )
    bands.push(
      `url("${uri}") 0 ${top / scale}px / ${canvasWidth / scale}px ${height / scale}px no-repeat`
    )
  }
  return bands.join(', ')
}

// Runs with the scripts of the page disabled, so it cannot wait for anything.
function serializeCard(card, uris, glows, glowMargin) {
  const { width, height: exactHeight } = card.getBoundingClientRect()
  const height = Math.ceil(exactHeight)
  // In a document that loads nothing.
  const target = document.implementation.createHTMLDocument('')
  const copy = target.importNode(card, true)
  // The height of a text depends on the font and the browser. Fixed, a text
  // never moves what follows. Not the blocks around it: a fixed height would
  // stop their margins from collapsing.
  const hasText = element =>
    [...element.childNodes].some(
      node => node.nodeType === Node.TEXT_NODE && node.data.trim()
    )
  const originals = card.querySelectorAll('*')
  const blocks = copy.querySelectorAll('*')
  originals.forEach((block, index) => {
    if (!(block instanceof HTMLElement) || !hasText(block)) return
    const { height: blockHeight } = getComputedStyle(block)
    if (blockHeight !== 'auto') blocks[index].style.height = blockHeight
  })
  copy.style.boxSizing = 'border-box'
  copy.style.width = `${width}px`
  copy.style.height = `${height}px`
  const sources = card.querySelectorAll('img')
  copy.querySelectorAll('img').forEach((icon, index) => {
    if (uris[index]) icon.setAttribute('src', uris[index])
    else icon.removeAttribute('src')
    // Already drawn in the icon.
    const { filter, opacity } = getComputedStyle(sources[index])
    if (filter !== 'none') icon.style.filter = 'none'
    if (opacity !== '1') icon.style.opacity = '1'
  })
  // The clip of the `stat` counters only hides the separator of the first one of
  // each line.
  originals.forEach((block, index) => {
    if (getComputedStyle(block).clipPath === 'none') return
    const { left } = block.getBoundingClientRect()
    blocks[index].style.clipPath = 'none'
    ;[...block.children].forEach((child, position) => {
      if (child.getBoundingClientRect().left - left > 1) return
      blocks[index].children[position].style.borderLeftColor = 'transparent'
    })
  })
  // The light is a background that goes past the element: the margins take back
  // what the padding adds, so nothing moves.
  for (const { index, background } of glows) {
    const { style } = blocks[index]
    const current = getComputedStyle(originals[index])
    style.boxSizing = 'content-box'
    style.width = current.width
    style.height = current.height
    style.minWidth = style.minHeight = '0'
    style.maxWidth = style.maxHeight = 'none'
    style.flex = 'none'
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      const margin = parseFloat(current[`margin${side}`])
      style[`margin${side}`] = `${margin - glowMargin}px`
      style[`padding${side}`] = `${glowMargin}px`
    }
    style.filter = 'none'
    style.background = background
  }
  // The SVG cuts the corners instead of the card.
  let clip = ''
  let clipped = ''
  if (getComputedStyle(card).clipPath !== 'none') {
    const radius = parseFloat(getComputedStyle(card).borderTopLeftRadius)
    clip = `<clipPath id="card"><rect width="${width}" height="${height}" rx="${radius}"/></clipPath>`
    clipped = ' clip-path="url(#card)"'
    copy.style.clipPath = 'none'
  }
  const serializer = new XMLSerializer()
  // Some styles are next to the card, not in the head.
  const styles = [...document.querySelectorAll('style')].filter(
    style => !card.contains(style)
  )
  const content = [...styles, copy]
    .map(node => serializer.serializeToString(node))
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${clip}<g${clipped}><foreignObject width="100%" height="100%"><body xmlns="http://www.w3.org/1999/xhtml">${content}</body></foreignObject></g></svg>`
}

async function isReadableSvg(svg) {
  const image = new Image()
  image.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }))
  return image.decode().then(
    () => true,
    () => false
  )
}

/* v8 ignore stop */

// The size an icon is encoded at: never more pixels than it has, or than Safari
// shows.
function iconScale({ width, height, naturalWidth, naturalHeight, cover }) {
  const fit = Math[cover ? 'max' : 'min']
  const shown = fit(width / naturalWidth, height / naturalHeight)
  const largest = Math.sqrt(MAX_PIXELS / (naturalWidth * naturalHeight))
  return Math.min(1, shown * ICON_SCALE, largest)
}

const hasEffect = ({ filter, opacity }) => filter !== 'none' || opacity !== 1

// The same image with another effect is another icon.
const iconKey = ({ src, filter, opacity }) =>
  JSON.stringify([src, filter, opacity])

// Each different icon, with the size to encode it at. The same icon can be on
// the card at two sizes, so the largest one wins.
function differentIcons(icons) {
  const different = new Map()
  for (const icon of icons) {
    if (!(icon.naturalWidth > 0 && icon.naturalHeight > 0)) continue
    const key = iconKey(icon)
    const scale = iconScale(icon)
    if (scale <= (different.get(key)?.scale ?? 0)) continue
    different.set(key, {
      ...icon,
      scale,
      width: Math.max(1, Math.round(icon.naturalWidth * scale)),
      height: Math.max(1, Math.round(icon.naturalHeight * scale))
    })
  }
  return different
}

const KEPT_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

const imageUri = ({ type, base64 }) => `data:${type};base64,${base64}`

// The WebP, or the image as it was when that is lighter.
function iconUri(icon, image, webp) {
  const keep =
    !hasEffect(icon) &&
    icon.naturalWidth * icon.naturalHeight <= MAX_PIXELS &&
    KEPT_TYPES.includes(image?.type) &&
    (!webp || image.base64.length <= webp.length)
  if (keep) return imageUri(image)
  return webp ? `data:image/webp;base64,${webp}` : undefined
}

// The data URI of each icon, in the order of the card. An SVG is kept as it is,
// unless it has an effect.
async function embedIcons(encoder, icons, images) {
  const uris = new Map()
  const toEncode = []
  for (const [key, icon] of differentIcons(icons)) {
    const image = images.get(withoutHash(icon.src))
    const uri = icon.src.startsWith('data:')
      ? icon.src
      : image && imageUri(image)
    if (!uri) continue
    const isSvg = uri.startsWith('data:image/svg+xml')
    if (isSvg && !hasEffect(icon)) uris.set(key, uri)
    else toEncode.push({ key, icon, image, uri })
  }
  for (let start = 0; start < toEncode.length; start += BATCH_SIZE) {
    const batch = toEncode.slice(start, start + BATCH_SIZE)
    const encoded = await encoder.evaluate(
      encodeIcons,
      batch.map(({ uri, icon: { width, height, filter, opacity } }) => ({
        uri,
        width,
        height,
        filter,
        opacity
      })),
      ICON_QUALITY
    )
    batch.forEach(({ key, icon, image }, index) => {
      uris.set(key, iconUri(icon, image, encoded[index]))
    })
  }
  const missing = icons.filter(icon => icon.src && !uris.get(iconKey(icon)))
  const count = list => new Set(list.map(({ src }) => src)).size
  // An icon that shows on the page must be in the file: the last good card is
  // better than one without it. One that did not load is missing in a PNG too:
  // reloadBrokenIcons already gave the warning.
  const lost = missing.filter(({ naturalWidth }) => naturalWidth > 0)
  if (lost.length > 0) {
    throw new Error(`Card icons that could not be embedded: ${count(lost)}`)
  }
  return icons.map(icon => uris.get(iconKey(icon)))
}

// The image of each light, from the icons as they are in the file.
async function drawGlows(encoder, glows, uris) {
  const drawn = []
  for (const { index, ...glow } of glows) {
    const parts = glow.parts
      .map(({ icon, uri = uris[icon], ...part }) => ({ ...part, uri }))
      .filter(({ uri }) => uri)
    const background = await encoder.evaluate(
      encodeGlow,
      { ...glow, parts },
      {
        margin: GLOW_MARGIN,
        maxScale: GLOW_SCALE,
        maxPixels: MAX_PIXELS,
        quality: ICON_QUALITY
      }
    )
    drawn.push({ index, background })
  }
  return drawn
}

// Characters that XML does not allow, even escaped: one makes the whole card
// unreadable.
// eslint-disable-next-line no-control-regex -- it finds them to remove them
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g

// The SVG of a card that is loaded and laid out. The card page runs no script,
// so another page, which only gets the bytes of the icons, encodes them.
async function cardSvg(browser, card, images) {
  const encoder = await browser.newPage()
  try {
    const { icons, glows } = await card.evaluate(measureCard)
    const uris = await embedIcons(encoder, icons, images)
    const markup = await card.evaluate(
      serializeCard,
      uris,
      await drawGlows(encoder, glows, uris),
      GLOW_MARGIN
    )
    const svg = markup.toWellFormed().replace(INVALID_XML, '')
    if (!(await encoder.evaluate(isReadableSvg, svg))) {
      throw new Error('The SVG card is not a readable image')
    }
    return svg
  } finally {
    await encoder.close()
  }
}

export { cardSvg, collectImages, svgHtml }
