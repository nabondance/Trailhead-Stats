// Renders card HTML to PNG the way src/cardGenerator.js createCardAsPng does
// (scripts off, only Trailhead and data: images load), but with one browser
// for many cards and a record of anything the page complained about.
import puppeteer from 'puppeteer-core'
import {
  addArt,
  applyResolution,
  isAllowedImageUrl
} from '../../../src/cardGenerator.js'
import { findBrowser, resolveBrowserPath } from '../../../src/browserPath.js'

async function launchBrowser() {
  const executablePath = resolveBrowserPath()
  return puppeteer.launch({
    executablePath,
    args:
      process.platform === 'linux'
        ? ['--no-sandbox', '--disable-setuid-sandbox']
        : [],
    timeout: 90000
  })
}

function requestHost(requestUrl) {
  try {
    const url = new URL(requestUrl)
    return url.protocol === 'data:' ? 'data: URL' : url.host || url.protocol
  } catch {
    return 'invalid URL'
  }
}

// `drawArt` gives the generative background, see addArt. Returns the card size in
// CSS pixels and the warnings seen while rendering.
async function renderCardPng(
  browser,
  html,
  file,
  { timeout = 60000, drawArt, cardResolution } = {}
) {
  const page = await browser.newPage()
  const warnings = new Set()
  try {
    await page.setJavaScriptEnabled(false)
    // Blocked requests are already reported below, so skip their echo here.
    page.on('console', message => {
      if (!message.text().startsWith('Failed to load resource')) {
        warnings.add(`console ${message.type()}: ${message.text()}`)
      }
    })
    page.on('pageerror', error => warnings.add(`page error: ${error.message}`))
    await page.setRequestInterception(true)
    page.on('request', request => {
      const allowed =
        request.resourceType() === 'image' && isAllowedImageUrl(request.url())
      if (!allowed) {
        warnings.add(
          `blocked ${request.resourceType()} request: ${requestHost(request.url())}`
        )
      }
      const resolved = allowed ? request.continue() : request.abort()
      resolved.catch(() => {})
    })
    page.on('requestfailed', request => {
      const reason = request.failure()?.errorText
      if (reason !== 'net::ERR_FAILED') {
        warnings.add(
          `failed request: ${requestHost(request.url())} (${reason})`
        )
      }
    })

    await page.setContent(html, { waitUntil: 'networkidle0', timeout })
    await page.setViewport({ width: 1000, height: 10000 })
    const card = await page.$('.card')
    if (!card) throw new Error('.card not found in the card HTML')
    await applyResolution(page, card, cardResolution)
    await addArt(page, card, drawArt)
    const box = await card.boundingBox()
    await card.screenshot({
      path: file,
      type: 'png',
      omitBackground: true,
      scrollIntoView: false
    })
    return {
      width: Math.round(box.width),
      height: Math.round(box.height),
      warnings: [...warnings]
    }
  } finally {
    await page.close()
  }
}

export { findBrowser, launchBrowser, renderCardPng }
