// Renders card HTML to PNG the way src/cardGenerator.js createCard does
// (scripts off, same request filter), but with one browser
// for many cards and a record of anything the page complained about.
import fs from 'fs'
import puppeteer from 'puppeteer-core'
import {
  VIEWPORT,
  addArt,
  applyResolution,
  fitTallCard,
  isAllowedRequest,
  reloadBrokenIcons
} from '../../../src/cardGenerator.js'
import { cardSvg, collectImages, svgHtml } from '../../../src/cardSvg.js'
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

// The elements that Safari draws at the wrong place and size in a scaled SVG
// (WebKit bug 23113). The previews only run Chromium, so look for the cause.
function misplacedInSafari() {
  const harmless = {
    position: 'static',
    filter: 'none',
    opacity: '1',
    clipPath: 'none',
    maskImage: 'none',
    transform: 'none',
    mixBlendMode: 'normal'
  }
  return [...document.querySelectorAll('foreignObject *')].flatMap(element => {
    const style = getComputedStyle(element)
    return Object.entries(harmless)
      .filter(([name, value]) => style[name] !== value)
      .map(
        ([name]) => `.${element.getAttribute('class')} ${name}: ${style[name]}`
      )
  })
}

async function checkSafari(browser, svg) {
  const page = await browser.newPage()
  try {
    await page.setContent(`<!DOCTYPE html>${svg}`)
    const misplaced = await page.evaluate(misplacedInSafari)
    if (misplaced.length > 0) {
      throw new Error(
        `Safari would misplace, in the SVG card: ${[...new Set(misplaced)].join(', ')}`
      )
    }
  } finally {
    await page.close()
  }
}

// A picture of the SVG file as a README shows it: in an image, at twice the size.
async function screenshotSvg(browser, svg, file, { width, height }) {
  const page = await browser.newPage()
  try {
    await page.setViewport({
      width,
      height,
      deviceScaleFactor: height * 2 > 16384 ? 1 : 2
    })
    const base64 = Buffer.from(svg).toString('base64')
    await page.setContent(
      `<body style="margin: 0"><img style="display: block" src="data:image/svg+xml;base64,${base64}">`
    )
    await page.screenshot({ path: file, type: 'png', omitBackground: true })
  } finally {
    await page.close()
  }
}

// `drawArt` gives the generative background, see addArt. Returns the card size in
// CSS pixels and the warnings seen while rendering. With `cardFormat: 'svg'`, the
// SVG is written next to the PNG, which is then a picture of it.
async function renderCardPng(
  browser,
  html,
  file,
  { timeout = 60000, drawArt, cardFormat, cardResolution } = {}
) {
  const page = await browser.newPage()
  const warnings = new Set()
  const isSvg = cardFormat === 'svg'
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
      const allowed = isAllowedRequest(request)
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

    const cardImages = isSvg ? collectImages(page) : undefined
    await page.setContent(isSvg ? svgHtml(html) : html, {
      waitUntil: 'networkidle0',
      timeout
    })
    await page.setViewport(VIEWPORT)
    const card = await page.$('.card')
    if (!card) throw new Error('.card not found in the card HTML')
    await reloadBrokenIcons(page, card)
    if (!isSvg) {
      await fitTallCard(page, card)
      await applyResolution(page, card, cardResolution)
    }
    await addArt(page, card, drawArt)
    const box = await card.boundingBox()
    const size = {
      width: Math.round(box.width),
      height: Math.round(box.height)
    }
    if (isSvg) {
      const svg = await cardSvg(browser, card, await cardImages())
      fs.writeFileSync(file.replace(/\.png$/, '.svg'), svg)
      await checkSafari(browser, svg)
      await screenshotSvg(browser, svg, file, {
        width: size.width,
        height: Math.ceil(box.height)
      })
    } else {
      await card.screenshot({
        path: file,
        type: 'png',
        omitBackground: true,
        scrollIntoView: false
      })
    }
    return { ...size, warnings: [...warnings] }
  } finally {
    await page.close()
  }
}

export { findBrowser, launchBrowser, renderCardPng }
