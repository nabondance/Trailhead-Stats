const core = require('@actions/core')
const puppeteer = require('puppeteer-core')
const path = require('path')
const crypto = require('crypto')
const {
  generateCss,
  getSkillColorMap,
  getSkillBackgroundColor
} = require('./cardCss')
const { escapeHtml } = require('./escape')
const { resolveBrowserPath } = require('./browserPath')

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
function cardFilePath(cardPath, styleTheme) {
  return path.join(cardPath, `TScard-${styleTheme}.png`)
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

// The card only loads images from Trailhead. A redirect is a new request, so
// it goes through the same check.
async function restrictRequests(page) {
  const warned = new Set()
  await page.setRequestInterception(true)
  page.on('request', request => {
    const allowed =
      request.resourceType() === 'image' && isAllowedImageUrl(request.url())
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

function cardFiles(cardPath) {
  return CARD_THEMES.map(theme => cardFilePath(cardPath, theme))
}

async function generateCard(dataToFormat, inputs, styleTheme) {
  const cardFullPath = cardFilePath(inputs.cardPath, styleTheme)
  const htmlContent = generateHtmlContent(dataToFormat, inputs, styleTheme)

  // Debugs
  core.debug('Data to format:', dataToFormat)
  core.debug('Inputs:', inputs)
  core.debug('Style theme:', styleTheme)
  core.debug('Card full path:', cardFullPath)

  // Create the card as a PNG image
  await createCardAsPng(htmlContent, cardFullPath)

  // Return the full path of the generated PNG file
  return cardFullPath
}

async function createCardAsPng(htmlContent, outputPath) {
  // Debug
  core.debug('HTML content:', htmlContent)
  core.debug('Output path:', outputPath)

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
    core.warning(`Chromium launch failed, retrying once: ${error.message}`)
    browser = await puppeteer.launch(launchOptions)
  }
  // Always close the browser: a live Chromium keeps Node running, so a failed
  // or timed-out render would hang the step instead of failing it.
  try {
    const page = await browser.newPage()

    // The card needs no script, so none can run from its content
    await page.setJavaScriptEnabled(false)
    await restrictRequests(page)

    // Load the card and wait until every image request has settled, so the
    // screenshot never misses an icon. Big profiles fetch hundreds of icons
    // from the Trailhead CDNs, which can exceed puppeteer's 30 s default on a
    // shared runner, so allow longer and retry a timeout once on the same page.
    const contentOptions = { waitUntil: 'networkidle0', timeout: 90000 }
    try {
      await page.setContent(htmlContent, contentOptions)
    } catch (error) {
      if (error?.name !== 'TimeoutError') throw error
      core.warning(`Card render timed out, retrying once: ${error.message}`)
      await page.setContent(htmlContent, contentOptions)
    }

    // Set viewport size if needed
    await page.setViewport({ width: 1000, height: 10000 })

    // Take a screenshot of the card element
    const cardSelector = '.card'
    const card = await page.$(cardSelector)
    if (!card) throw new Error(`${cardSelector} not found in the card HTML`)
    // Scrolling into view waits on a page script, and scripts are disabled.
    // The page background is transparent and omitted, so the card's rounded
    // corners stay transparent in the PNG.
    await card.screenshot({
      path: outputPath,
      type: 'png',
      omitBackground: true,
      scrollIntoView: false
    })
  } finally {
    await browser.close()
  }
}

function generateHtmlContent(data, inputs, styleTheme) {
  // Define the HTML structure with inline CSS for styling
  const style = generateCss(styleTheme, inputs.darkStyle)
  const numberTopSkills = inputs.showSkillNumber

  // Generate the skills bar chart HTML
  let skillsBarChartHtml = ``
  if (inputs.showSkill == 'visible' && data.skillPointsDetails) {
    // Sort a copy by points, descending: the stats output reads the same data
    const sortedSkills = [...data.skillPointsDetails].sort(
      (a, b) => b.points - a.points
    )

    // Slice to get top N skills
    const topSkills = sortedSkills.slice(0, numberTopSkills)

    // Find the maximum and minimum skill points in the selected top skills
    const maxSkillPoints = Math.max(...topSkills.map(skill => skill.points))
    const minSkillPoints = Math.min(...topSkills.map(skill => skill.points))

    // Dynamically calculate thresholds
    const thresholds = calculateThresholds(topSkills)

    // Calculate logarithmic values and normalize them
    const logMin = logPoints(minSkillPoints)
    const logMax = logPoints(maxSkillPoints)
    const logRange = logMax - logMin
    const minWidth = 200
    const maxWidth = 800

    // Get the skill color map
    const skillColorsMap = getSkillColorMap(styleTheme, inputs)

    // Generate the HTML for the skills bar chart
    skillsBarChartHtml = `<h2>Top ${numberTopSkills?.toLocaleString('fr')} Skill${numberTopSkills > 1 ? 's' : ''}:</h2>`
    skillsBarChartHtml += '<div class="skills-bar-chart">'
    skillsBarChartHtml += topSkills
      .map(skill => {
        // With no range (one skill shown, or equal points) every bar is a
        // top skill, so it gets the full width.
        const normalizedWidth =
          logRange > 0
            ? minWidth +
              ((logPoints(skill.points) - logMin) / logRange) *
                (maxWidth - minWidth)
            : maxWidth

        // Use dynamic color based on thresholds
        const skillColor = getSkillBackgroundColor(
          skill.points,
          thresholds,
          skillColorsMap
        )
        return `
      <div class="skill-container">
        <div class="skill-bar" style="width: ${normalizedWidth}px; background-color: ${skillColor};">
          <span class="skill-name">${escapeHtml(skill.name)}</span>
          <span class="skill-points">${escapeHtml(skill.points.toLocaleString('fr'))}</span>
        </div>
      </div>`
      })
      .join('')

    skillsBarChartHtml += '</div>'
  }

  // Generate the HTML for latest achievements
  let latestAchievementsHtml = ''
  if (
    inputs.showBadgeLatest == 'visible' ||
    inputs.showCertificationLatest == 'visible' ||
    inputs.showSuperBadgeLatest == 'visible' ||
    inputs.showEventBadgeLatest == 'visible' ||
    inputs.showStampLatest == 'visible'
  ) {
    latestAchievementsHtml = `<h2>Latest Achievements:</h2>`
  }

  // Generate the certifications HTML
  let certificationsHtml = selectHtmlDisplay(
    inputs.showCertification,
    data.certificationsDetails,
    'Certification'
  )

  // Generate the badge HTML
  let badgesHtml = selectHtmlDisplay(
    inputs.showBadge,
    data.badgeDetails,
    'Badge'
  )

  // Generate the superbadge HTML
  let superBadgesHtml = selectHtmlDisplay(
    inputs.showSuperBadge,
    data.superBadgeDetails,
    'Superbadge'
  )

  // Generate the event badge HTML
  let eventBadgesHtml = selectHtmlDisplay(
    inputs.showEventBadge,
    data.eventBadgeDetails,
    'Event Badge'
  )

  // Generate the earned stamps HTML
  let earnedStampsHtml = selectHtmlDisplay(
    inputs.showStamp,
    data.earnedStampsDetails,
    'Stamp'
  )

  const htmlContent = `
        <html>
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Trailhead Stats Card</title>
                ${style}
            </head>
            <body>
                <div class="card">
                    <div class="card-header">
                        <img src="${escapeHtml(data.rankIcon)}" alt="Rank Logo" class="rank-logo">
                        <div>
                            <h1>${escapeHtml(data.rank)}</h1>
                            <p><b>${escapeHtml(data.nbBadges?.toLocaleString('fr'))}</b> Badge${data.nbBadges > 1 ? 's' : ''},
                            <b>${escapeHtml(data.points?.toLocaleString('fr'))}</b> Points,
                            <b>${escapeHtml(data.trails?.toLocaleString('fr'))}</b> Trail${data.trails > 1 ? 's' : ''}</p>
                        </div>
                    </div>
                    <div class="card-content">
                        ${latestAchievementsHtml}
                        ${makeLatestHtml('Last Certification', data.lastCertif, inputs.showCertificationLatest)}
                        ${makeLatestHtml('Last Badge', data.lastBadge, inputs.showBadgeLatest)}
                        ${makeLatestHtml('Last Superbadge', data.lastSuperBadge, inputs.showSuperBadgeLatest)}
                        ${makeLatestHtml('Last Event Badge', data.lastEventBadge, inputs.showEventBadgeLatest)}
                        ${makeLatestHtml('Last Stamp', data.lastEarnedStamp, inputs.showStampLatest)}

                        ${skillsBarChartHtml}
                        ${certificationsHtml}
                        ${badgesHtml}
                        ${superBadgesHtml}
                        ${eventBadgesHtml}
                        ${earnedStampsHtml}
                    </div>
                </div>
            </body>
        </html>
    `
  core.debug(htmlContent)
  const hash = hashHtml(htmlContent)
  core.debug('SHA-256 Hash:', hash)
  return htmlContent
}

// Log of skill points for the bar scale. A skill with 0 points counts as 1, so
// its log stays finite and it is drawn as the smallest bar.
function logPoints(points) {
  return Math.log(Math.max(points, 1))
}

function calculateThresholds(topSkills) {
  const logs = topSkills.map(skill => logPoints(skill.points))
  const maxLogPoints = Math.max(...logs)
  const minLogPoints = Math.min(...logs)
  const logRange = maxLogPoints - minLogPoints
  // With no range every shown skill is a top skill, so all get the high color
  // (exp(log(x)) is not always exactly x, which made the color unpredictable).
  if (!(logRange > 0)) {
    return { threshold1: -Infinity, threshold2: -Infinity }
  }
  const threshold1 = Math.exp(minLogPoints + logRange / 3)
  const threshold2 = Math.exp(minLogPoints + (2 * logRange) / 3)
  return { threshold1, threshold2 }
}

function makeIconDisplay(details, name) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="icon-container">`
    iconDisplayHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
          <div class="icon">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="icon-logo">
          </div>`
      )
      .join('')
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
}

function makeTableDisplay(details, name) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="table-container">`
    iconDisplayHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
          <div class="table">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="table-logo">
          </div>`
      )
      .join('')
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
}

function makeDetailDisplay(details, name) {
  let detailHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    detailHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    detailHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
      <div class="detail">
        <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="detail-logo">
        <b>${escapeHtml(detail?.title)}</b>${detail?.status ? `&nbsp;-&nbsp;` + escapeHtml(detail.status) : ''}${detail?.kind ? `&nbsp;-&nbsp;` + escapeHtml(detail.kind) : ''}
      </div>`
      )
      .join('')
  }

  return detailHtml
}

function makeNumberDisplay(details, name) {
  let numberHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    numberHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}</h2>`
  }

  return numberHtml
}

function selectHtmlDisplay(displayType, details, name) {
  // Pluralize name if there are multiple
  if (details?.length > 1) {
    name = name + 's'
  }
  // Select correct display based on display type
  switch (displayType) {
    case 'icon':
      return makeIconDisplay(details, name)
    case 'table':
      return makeTableDisplay(details, name)
    case 'detail':
      return makeDetailDisplay(details, name)
    case 'number':
      return makeNumberDisplay(details, name)
    default:
      return ''
  }
}

function makeLatestHtml(propertyLabel, propertyValue, propertyShow) {
  if (
    propertyShow == 'visible' &&
    propertyValue !== null &&
    propertyValue !== undefined
  ) {
    return `<p>${propertyLabel}: ${escapeHtml(propertyValue)}</p>`
  }
  return ''
}

function hashHtml(htmlContent) {
  return crypto.createHash('sha256').update(htmlContent).digest('hex')
}

module.exports = {
  CARD_THEMES,
  cardFilePath,
  cardFiles,
  generateCard,
  generateHtmlContent,
  isAllowedImageUrl,
  selectHtmlDisplay,
  makeLatestHtml,
  hashHtml
}
