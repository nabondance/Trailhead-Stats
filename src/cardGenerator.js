import * as core from '@actions/core'
import puppeteer from 'puppeteer-core'
import path from 'path'
import { writeFile } from 'fs/promises'
import { setTimeout as sleep } from 'timers/promises'
import { resolveBrowserPath } from './browserPath.js'
import { cardSvg, collectImages, svgHtml } from './cardSvg.js'
import { generateHtmlContent } from './card/html.js'
import {
  ART_STYLE_ID,
  MAX_PNG_HEIGHT,
  artDrawer
} from './card/backgrounds/index.js'

const CARD_THEMES = ['light', 'dark']

// Where Trailhead serves badge, rank, certification and stamp images. Some
// event stamp icons come from the Webflow CDN of Salesforce event sites.
const IMAGE_HOSTS = [
  'res.cloudinary.com',
  'dfc-static-production.s3.amazonaws.com',
  'dfc-static-production.s3.us-east-1.amazonaws.com',
  'cdn.prod.website-files.com'
]
const IMAGE_HOST_SUFFIXES = ['.salesforce.com', '.force.com']

// Where a card is written, and what gets committed.
function cardFilePath(cardPath, styleTheme, cardFormat = 'png') {
  return path.join(cardPath, `TScard-${styleTheme}.${cardFormat}`)
}

// Whether a path is one that cardFilePath gives, whatever the folder.
function isCardFile(file) {
  return /(^|\/)TScard-(light|dark)\.(png|svg)$/.test(file)
}

function isAllowedImageUrl(imageUrl) {
  let url
  try {
    url = new URL(imageUrl)
  } catch {
    return false
  }
  if (url.protocol === 'data:') return url.pathname.startsWith('image/')
  if (url.protocol !== 'https:' || url.port !== '') return false
  return (
    IMAGE_HOSTS.includes(url.hostname) ||
    IMAGE_HOST_SUFFIXES.some(suffix => url.hostname.endsWith(suffix))
  )
}

function requestHost(requestUrl) {
  try {
    return new URL(requestUrl).host || 'unknown host'
  } catch {
    return 'invalid URL'
  }
}

// Images from Trailhead, and the font that the HTML embeds. Never a remote font.
function isAllowedRequest(request) {
  const type = request.resourceType()
  if (type === 'image') return isAllowedImageUrl(request.url())
  return type === 'font' && request.url().startsWith('data:font/woff2;base64,')
}

// A redirect is a new request, so it goes through the same check.
async function restrictRequests(page) {
  const warned = new Set()
  await page.setRequestInterception(true)
  page.on('request', request => {
    const allowed = isAllowedRequest(request)
    if (!allowed) {
      const host = requestHost(request.url())
      if (!warned.has(host)) {
        warned.add(host)
        core.warning(`Card request blocked: ${host}`)
      }
    }
    const resolved = allowed ? request.continue() : request.abort()
    resolved.catch(error => core.debug(`Card request: ${error.message}`))
  })
}

function cardFiles(cardPath, cardFormat) {
  return CARD_THEMES.map(theme => cardFilePath(cardPath, theme, cardFormat))
}

// How long to wait before each new request of the icons that failed.
const ICON_RETRY_DELAYS = [1000, 3000]
// How long an icon asked for again has to load, and how often to look.
const ICON_WAIT = 30000
const ICON_POLL = 250

/* v8 ignore start -- these run in the browser */

// One stopped halfway can have a size, but it is not complete.
const brokenIcons = icons =>
  icons
    .filter(
      icon => icon.src && (icon.complete === false || icon.naturalWidth === 0)
    )
    .map(({ src }) => src)

// An inline image is not fetched, so it says nothing about the image host.
const fetchedIcons = icons =>
  icons
    .filter(icon => icon.src && !icon.src.startsWith('data:'))
    .map(({ src }) => src)

function requestAgain(icons, addresses) {
  for (const icon of icons) {
    // Setting the same address starts a new request.
    if (addresses.includes(icon.src)) icon.src = String(icon.src)
  }
}

const loadingIcons = (icons, addresses) =>
  icons.filter(icon => icon.complete === false && addresses.includes(icon.src))
    .length

const stopLoading = () => window.stop()

// Half of an icon must not show on the card.
function dropPartialIcons(icons) {
  for (const icon of icons) {
    if (icon.complete === false) icon.removeAttribute('src')
  }
}

/* v8 ignore stop */

// Waits until these icons are loaded or in error. Not for an idle network:
// puppeteer counts a request as done when its response starts, so a slow icon
// would be asked for again halfway.
async function waitForIcons(page, card, addresses) {
  for (let waited = 0; waited < ICON_WAIT; waited += ICON_POLL) {
    await sleep(ICON_POLL)
    if ((await card.$$eval('img', loadingIcons, addresses)) === 0) return
  }
  // A request left open would hold the next try.
  await page.evaluate(stopLoading)
}

// A server can fail for one icon out of hundreds, and the page then shows a
// broken image. Asks for these icons again. One that is really gone stays
// broken, with a warning: it must not stop every later update of the card. Most
// of them missing is an outage, which must not replace the last good card.
async function reloadBrokenIcons(page, card) {
  for (const delay of ICON_RETRY_DELAYS) {
    const broken = await card.$$eval('img', brokenIcons)
    // Another host is blocked, so it would only fail again.
    const addresses = [...new Set(broken)].filter(isAllowedImageUrl)
    if (addresses.length === 0) break
    core.info(`Card icons to load again: ${addresses.length}`)
    await sleep(delay)
    await card.$$eval('img', requestAgain, addresses)
    await waitForIcons(page, card, addresses)
  }
  const broken = new Set(await card.$$eval('img', brokenIcons))
  if (broken.size === 0) return
  // A blocked address is not an outage: running again would not help.
  const fetched = new Set(
    (await card.$$eval('img', fetchedIcons)).filter(isAllowedImageUrl)
  )
  const lost = [...fetched].filter(src => broken.has(src)).length
  if (lost >= 2 && lost > fetched.size / 2) {
    throw new Error(
      `Card icons that did not load: ${lost} of ${fetched.size}. The card was not updated, run the workflow again later`
    )
  }
  core.warning(`Card icons that did not load: ${broken.size}`)
  await card.$$eval('img', dropPartialIcons)
}

// The window the card is drawn in, in CSS pixels.
const VIEWPORT = { width: 1000, height: 10000 }

// The card is centered in the window, so the top of a taller one would be cut.
async function fitTallCard(page, card) {
  const height = Math.ceil((await card.boundingBox()).height)
  if (height <= VIEWPORT.height) return
  await page.setViewport({ ...VIEWPORT, height })
  if (height > MAX_PNG_HEIGHT) {
    core.warning(
      `The card is ${height} px high, and its image is wrong above ${MAX_PNG_HEIGHT} px. The show-*-limit inputs make it shorter, and card-format: svg has no such limit`
    )
  }
}

// Pixels per CSS pixel.
const SCALES = { standard: 1, high: 2, xhigh: 3 }
// The images are committed when they change, and a very tall one can weigh tens
// of MB.
const MAX_SCALED_HEIGHT = 12000

// The highest scale, up to the one asked for, at which the image is not too tall.
function cardScale(height, cardResolution) {
  let scale = SCALES[cardResolution] ?? 1
  while (scale > 1 && height * scale > MAX_SCALED_HEIGHT) scale--
  return scale
}

// `standard` touches nothing, so the PNG stays as it was before this input.
async function applyResolution(page, card, cardResolution = 'standard') {
  if (cardResolution === 'standard') return
  const height = Math.ceil((await card.boundingBox()).height)
  const scale = cardScale(height, cardResolution)
  if (scale < SCALES[cardResolution]) {
    core.warning(
      `card-resolution: ${cardResolution} is lowered to ${scale}x, because the card is ${height} px high. The show-*-limit inputs make it shorter`
    )
  }
  if (scale === 1) return
  await page.setViewport({
    width: 1000,
    height: height + 100,
    deviceScaleFactor: scale
  })
}

// Draws a generative background at the exact height of the card, once the card is
// laid out. `drawArt` comes from artDrawer: without it, nothing changes.
async function addArt(page, card, drawArt) {
  if (!drawArt) return
  const { height } = await card.boundingBox()
  await page.$eval(
    `#${ART_STYLE_ID}`,
    (style, content) => {
      style.textContent = content
      // Reading the layout starts loading the image, so the wait below sees it.
      style.ownerDocument.body.getBoundingClientRect()
    },
    drawArt(height)
  )
  await page.waitForNetworkIdle({ idleTime: 500, timeout: 90000 })
}

async function generateCard(dataToFormat, inputs, styleTheme) {
  const cardFullPath = cardFilePath(
    inputs.cardPath,
    styleTheme,
    inputs.cardFormat
  )
  const htmlContent = generateHtmlContent(dataToFormat, inputs, styleTheme)

  core.debug(htmlContent)

  // Create the card as an image
  await createCard(
    htmlContent,
    cardFullPath,
    artDrawer(dataToFormat, inputs, styleTheme),
    inputs
  )

  // Return the full path of the generated file
  return cardFullPath
}

// Draws `htmlContent` in a new page of `browser` and writes its file. The card
// previews of the CI draw with it too, so they show what the action writes.
// `watch` takes the requests of the page, `timeout` is for each try to load the
// card. Returns the card element.
async function drawCard(
  browser,
  page,
  htmlContent,
  outputPath,
  {
    drawArt,
    cardFormat,
    cardResolution,
    watch = restrictRequests,
    timeout = 90000
  } = {}
) {
  const isSvg = cardFormat === 'svg'
  const cardHtml = isSvg ? svgHtml(htmlContent) : htmlContent

  // The card needs no script, so none can run from its content
  await page.setJavaScriptEnabled(false)
  await watch(page)
  const cardImages = isSvg ? collectImages(page) : undefined

  // Load the card and wait until every image request has settled, so the
  // screenshot never misses an icon. Big profiles fetch hundreds of icons
  // from the Trailhead CDNs, which can exceed puppeteer's 30 s default on a
  // shared runner, so allow longer and retry a timeout once on the same page.
  const contentOptions = { waitUntil: 'networkidle0', timeout }
  try {
    await page.setContent(cardHtml, contentOptions)
  } catch (error) {
    if (error?.name !== 'TimeoutError') throw error
    core.warning(`Card render timed out, retrying once: ${error.message}`)
    try {
      await page.setContent(cardHtml, contentOptions)
    } catch (retryError) {
      if (retryError?.name !== 'TimeoutError') throw retryError
      // An icon that never answers is a missing one: reloadBrokenIcons tells
      // whether the card can do without it.
      core.warning(
        `Card render timed out again, going on without what did not load: ${retryError.message}`
      )
      await page.evaluate(stopLoading)
    }
  }

  // Set viewport size if needed
  await page.setViewport(VIEWPORT)

  // Take a screenshot of the card element
  const cardSelector = '.card'
  const card = await page.$(cardSelector)
  if (!card) throw new Error(`${cardSelector} not found in the card HTML`)
  await reloadBrokenIcons(page, card)
  // An SVG is not captured, so it has no window to fit in and no resolution.
  if (!isSvg) {
    await fitTallCard(page, card)
    await applyResolution(page, card, cardResolution)
  }
  await addArt(page, card, drawArt)
  if (isSvg) {
    await writeFile(
      outputPath,
      await cardSvg(browser, card, await cardImages())
    )
    return card
  }
  // Scrolling into view waits on a page script, and scripts are disabled.
  // The page background is transparent and omitted, so the card's rounded
  // corners stay transparent in the PNG.
  await card.screenshot({
    path: outputPath,
    type: 'png',
    omitBackground: true,
    scrollIntoView: false
  })
  return card
}

async function createCard(
  htmlContent,
  outputPath,
  drawArt,
  { cardFormat, cardResolution }
) {
  // Launch a headless browser. Cold Chromium starts on shared runners can
  // exceed puppeteer's 30 s default, so allow longer and retry once.
  const executablePath = resolveBrowserPath()
  core.debug(`Browser: ${executablePath}`)
  const launchOptions = {
    executablePath,
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
    timeout: 90000
  }
  let browser
  try {
    browser = await puppeteer.launch(launchOptions)
  } catch (error) {
    core.warning(`Browser launch failed, retrying once: ${error.message}`)
    browser = await puppeteer.launch(launchOptions)
  }
  // Always close the browser: a live Chromium keeps Node running, so a failed
  // or timed-out render would hang the step instead of failing it.
  try {
    const page = await browser.newPage()
    await drawCard(browser, page, htmlContent, outputPath, {
      drawArt,
      cardFormat,
      cardResolution
    })
  } finally {
    await browser.close()
  }
}

export {
  CARD_THEMES,
  IMAGE_HOSTS,
  IMAGE_HOST_SUFFIXES,
  reloadBrokenIcons,
  cardFilePath,
  cardFiles,
  drawCard,
  generateCard,
  isAllowedImageUrl,
  isAllowedRequest,
  isCardFile
}
