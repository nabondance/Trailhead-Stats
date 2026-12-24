// The `card-format: svg` card: the HTML of the PNG card in a foreignObject.
// A README shows it as an image, which loads nothing: every icon and font is
// embedded, and the icons are made smaller first, or the file would be huge.
import * as core from '@actions/core'

// Pixels per CSS pixel of the icons, for sharp screens. Text is always sharp.
const ICON_SCALE = 2
const ICON_QUALITY = 0.85
// Icons sent to the browser at once.
const BATCH_SIZE = 50

// An SVG is laid out in standards mode, while the HTML of the card has no
// doctype. With one, the page measures what the SVG shows. The style undoes the
// only difference: some space under each icon of a list.
const SVG_STYLE = `<style>
                  body { display: block; height: auto; }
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
  const collect = async response => {
    const request = response.request()
    if (request.resourceType() !== 'image' || !response.ok()) return
    if (request.url().startsWith('data:')) return
    const [first = request] = request.redirectChain()
    const type = (response.headers()['content-type'] ?? '').split(';')[0].trim()
    images.set(withoutHash(first.url()), {
      type,
      base64: (await response.buffer()).toString('base64')
    })
  }
  page.on('response', response => {
    pending.push(
      collect(response).catch(error =>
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

// The size of each icon on the card.
function measureIcons(icons) {
  return icons.map(icon => ({
    src: icon.src,
    width: icon.clientWidth,
    height: icon.clientHeight,
    naturalWidth: icon.naturalWidth,
    naturalHeight: icon.naturalHeight,
    cover: getComputedStyle(icon).objectFit === 'cover'
  }))
}

// Each icon as a WebP of the given size, or null when it cannot be decoded.
function encodeIcons(icons, quality) {
  const encode = async ({ base64, width, height }) => {
    const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
    const image = await createImageBitmap(new Blob([bytes]))
    const canvas = new OffscreenCanvas(width, height)
    // Drawn without the GPU, so the same icon always gives the same file.
    const context = canvas.getContext('2d', { willReadFrequently: true })
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, 0, 0, width, height)
    image.close()
    const blob = await canvas.convertToBlob({ type: 'image/webp', quality })
    let binary = ''
    for (const byte of new Uint8Array(await blob.arrayBuffer())) {
      binary += String.fromCharCode(byte)
    }
    return btoa(binary)
  }
  return Promise.all(icons.map(icon => encode(icon).catch(() => null)))
}

// Runs with the scripts of the page disabled, so it cannot wait for anything.
function serializeCard(card, uris) {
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
  const blocks = copy.querySelectorAll('*')
  card.querySelectorAll('*').forEach((block, index) => {
    if (!(block instanceof HTMLElement) || !hasText(block)) return
    const { height: blockHeight } = getComputedStyle(block)
    if (blockHeight !== 'auto') blocks[index].style.height = blockHeight
  })
  copy.style.boxSizing = 'border-box'
  copy.style.width = `${width}px`
  copy.style.height = `${height}px`
  const sources = card.querySelectorAll('img')
  copy.querySelectorAll('img').forEach((icon, index) => {
    const uri = uris[sources[index].src]
    if (uri) icon.setAttribute('src', uri)
    else icon.removeAttribute('src')
  })
  const serializer = new XMLSerializer()
  // Some styles are next to the card, not in the head.
  const styles = [...document.querySelectorAll('style')].filter(
    style => !card.contains(style)
  )
  const content = [...styles, copy]
    .map(node => serializer.serializeToString(node))
    .join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><foreignObject width="100%" height="100%"><body xmlns="http://www.w3.org/1999/xhtml">${content}</body></foreignObject></svg>`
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

// The size an icon is encoded at: never more pixels than it has. The same icon
// can be on the card at two sizes, so the largest one wins.
function iconScale({ width, height, naturalWidth, naturalHeight, cover }) {
  const fit = Math[cover ? 'max' : 'min']
  const shown = fit(width / naturalWidth, height / naturalHeight)
  return Math.min(1, shown * ICON_SCALE)
}

function iconSizes(icons) {
  const sizes = new Map()
  for (const icon of icons) {
    if (!(icon.naturalWidth > 0 && icon.naturalHeight > 0)) continue
    const scale = iconScale(icon)
    if (scale <= (sizes.get(icon.src)?.scale ?? 0)) continue
    sizes.set(icon.src, {
      scale,
      width: Math.max(1, Math.round(icon.naturalWidth * scale)),
      height: Math.max(1, Math.round(icon.naturalHeight * scale))
    })
  }
  return sizes
}

const KEPT_TYPES = ['image/png', 'image/jpeg', 'image/gif', 'image/webp']

// The WebP, or the image as it was when that is lighter.
function iconUri({ type, base64 }, webp) {
  const keep =
    KEPT_TYPES.includes(type) && (!webp || base64.length <= webp.length)
  if (keep) return `data:${type};base64,${base64}`
  return webp ? `data:image/webp;base64,${webp}` : undefined
}

// The data URI of each icon address. An image already embedded, or an SVG, is
// kept as it is.
async function embedIcons(encoder, icons, images) {
  const uris = {}
  const toEncode = []
  for (const [src, size] of iconSizes(icons)) {
    const image = images.get(withoutHash(src))
    if (src.startsWith('data:')) uris[src] = src
    else if (image?.type === 'image/svg+xml') {
      uris[src] = `data:${image.type};base64,${image.base64}`
    } else if (image) toEncode.push({ src, image, size })
  }
  for (let start = 0; start < toEncode.length; start += BATCH_SIZE) {
    const batch = toEncode.slice(start, start + BATCH_SIZE)
    const encoded = await encoder.evaluate(
      encodeIcons,
      batch.map(({ image, size }) => ({
        base64: image.base64,
        width: size.width,
        height: size.height
      })),
      ICON_QUALITY
    )
    batch.forEach(({ src, image }, index) => {
      uris[src] = iconUri(image, encoded[index])
    })
  }
  const missing = icons.filter(({ src }) => src && !uris[src])
  const count = list => new Set(list.map(({ src }) => src)).size
  // An icon that shows on the page must be in the file: the last good card is
  // better than one without it. One that did not load is missing in a PNG too.
  const lost = missing.filter(({ naturalWidth }) => naturalWidth > 0)
  if (lost.length > 0) {
    throw new Error(`Card icons that could not be embedded: ${count(lost)}`)
  }
  if (missing.length > 0) {
    core.warning(`Card icons that did not load: ${count(missing)}`)
  }
  return uris
}

// Characters that XML does not allow, even escaped: one makes the whole card
// unreadable.
const INVALID_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g

// The SVG of a card that is loaded and laid out. The card page runs no script,
// so another page, which only gets the bytes of the icons, encodes them.
async function cardSvg(browser, card, images) {
  const encoder = await browser.newPage()
  try {
    const icons = await card.$$eval('img', measureIcons)
    const uris = await embedIcons(encoder, icons, images)
    const markup = await card.evaluate(serializeCard, uris)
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
