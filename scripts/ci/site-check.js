// Opens the configurator in Chrome and uses it: the unit tests cover the logic of
// site/, not the page. Fails on a page or console error, on a local file that
// does not load, and on a choice that does not reach the YAML. Needs no network.
// Without --dir, it builds the site first.
// Usage: node scripts/ci/site-check.js [--dir <built site>]
import fs from 'fs'
import http from 'http'
import os from 'os'
import path from 'path'
import { isDeepStrictEqual, parseArgs } from 'util'
import puppeteer from 'puppeteer-core'
import { findBrowser, resolveBrowserPath } from '../../src/browserPath.js'
import { PROFILE_API } from '../../site/profile.js'
import { PROFILES } from '../site/profiles.js'
import { buildSite } from '../site/build.js'
import { apiProfile } from './lib/api-profile.js'

// For verify.sh: not a failure, but nothing was checked.
const SKIPPED = 75
const TIMEOUT_MS = 10000
const TYPES = {
  '.css': 'text/css',
  '.html': 'text/html; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.svg': 'image/svg+xml'
}
// Given instead of every image of another site, so the check works offline.
const BLANK = '<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>'
const USER = 'site-check'
// The service that reads the profiles, so the check never asks the real one.
const CORS = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'content-type'
}
const API_PROFILE = {
  ...apiProfile(PROFILES[0].responses),
  // Not in the examples: it tells the card of the user from theirs.
  skills: [{ name: 'Site check skill', points: 10 }]
}
// Refused by the action: the folder leaves the repository.
const REFUSED = '../outside'
// What the step must have after the choices below, and nothing else.
const EXPECTED = [
  `trailhead-username: '${USER}'`,
  "display-type: 'card'",
  "dark-style: 'high-contrast'",
  "show-next-rank: 'visible'",
  "show-skill-number: '10'"
]

function serve(dir) {
  const server = http.createServer((request, response) => {
    const { pathname } = new URL(request.url, 'http://localhost')
    // A URL has no "..", so this stays in the folder.
    const file = path.join(dir, pathname === '/' ? 'index.html' : pathname)
    fs.readFile(file, (error, content) => {
      if (error) {
        response.writeHead(404).end()
        return
      }
      const type = TYPES[path.extname(file)] ?? 'application/octet-stream'
      response.writeHead(200, { 'content-type': type }).end(content)
    })
  })
  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => resolve(server))
  })
}

async function watch(page, origin, errors) {
  page.on('pageerror', error => errors.push(`page error: ${error.message}`))
  page.on('console', message => {
    if (message.type() !== 'error') return
    errors.push(`console error: ${message.text()}`)
  })
  page.on('requestfailed', request => {
    errors.push(`not loaded: ${request.url()} ${request.failure()?.errorText}`)
  })
  page.on('response', response => {
    if (response.status() >= 400) {
      errors.push(`not loaded: ${response.url()} ${response.status()}`)
    }
  })
  await page.setRequestInterception(true)
  page.on('request', request => {
    const url = request.url()
    if (url.startsWith(origin) || url.startsWith('data:')) request.continue()
    else if (url === PROFILE_API) answerProfile(request)
    else request.respond({ contentType: 'image/svg+xml', body: BLANK })
  })
}

// Any other name than USER gets an answer that is not one of the service.
function answerProfile(request) {
  if (request.method() === 'OPTIONS') {
    request.respond({ status: 204, headers: CORS })
    return
  }
  const { username } = JSON.parse(request.postData())
  request.respond({
    headers: CORS,
    contentType: 'application/json',
    body: username === USER ? JSON.stringify(API_PROFILE) : '<html>'
  })
}

// In the middle of the window, so no bar of the page covers it.
async function click(page, selector) {
  const element = await page.waitForSelector(selector)
  await element.evaluate(node => node.scrollIntoView({ block: 'center' }))
  await element.click()
}

async function type(page, selector, text) {
  const input = await page.waitForSelector(selector, { visible: true })
  await input.click({ count: 3 })
  await page.keyboard.type(text)
  // Leaving the field is when it says what is wrong.
  await page.keyboard.press('Tab')
}

// The lines of the step, without their indent.
async function stepLines(page) {
  await click(page, '#tab-step')
  const text = await page.$eval('#yaml', node => node.textContent)
  return text
    .split('\n')
    .map(line => line.trim())
    .filter(Boolean)
}

function checkStep(lines, when) {
  const [uses, withLine, ...values] = lines
  if (
    !/^- uses: nabondance\/trailhead-stats@v\d+$/.test(uses) ||
    withLine !== 'with:' ||
    !isDeepStrictEqual(values.toSorted(), EXPECTED.toSorted())
  ) {
    throw new Error(
      `${when}, the step is not the expected one.\nExpected: ${EXPECTED.join(', ')}\nShown: ${lines.join(' | ')}`
    )
  }
}

async function waitFor(page, message, condition, ...args) {
  await page.waitForFunction(condition, {}, ...args).catch(() => {
    throw new Error(message)
  })
}

const started = page =>
  waitFor(
    page,
    'The page did not start: no version or no example card',
    () =>
      !document.getElementById('unstarted') &&
      document.querySelector('#stage iframe:not(.is-loading)')
  )

// The YAML on screen, before another tab makes it again.
const shows = (page, line) =>
  waitFor(
    page,
    `The YAML shown did not get ${line}`,
    text => document.getElementById('yaml').textContent.includes(text),
    line
  )

// The frame of the newest card comes first.
const darkCard = page =>
  page.$eval('#stage figure[data-theme="dark"] iframe', node => node.srcdoc)

async function use(page, origin) {
  await page.goto(origin)
  await started(page)
  const before = await darkCard(page)

  const [username, , darkStyle, nextRank, skillNumber] = EXPECTED
  await type(page, '#option-trailhead-username', USER)
  await shows(page, username)

  // A choice.
  await click(page, '#group-card summary')
  await click(
    page,
    'label:has(> input[name="dark-style"][value="high-contrast"])'
  )
  await shows(page, darkStyle)

  // An on/off.
  await click(page, '#group-rank summary')
  await click(page, '#option-show-next-rank')
  await shows(page, nextRank)

  // A quick number: its buttons are only told apart by their text.
  await click(page, '#group-skills summary')
  const quick = await page.evaluateHandle(() =>
    [...document.querySelectorAll('input[name="show-skill-number"]')].find(
      input => input.closest('label').textContent === '10'
    )
  )
  await quick.evaluate(input => input.scrollIntoView({ block: 'center' }))
  await quick.click()
  await shows(page, skillNumber)

  // A value the action refuses.
  await click(page, '#group-file summary')
  await type(page, '#option-card-path', REFUSED)
  const message = await page.$eval(
    '#option-card-path-error',
    node => node.textContent
  )
  if (!message) {
    throw new Error(`card-path "${REFUSED}" is accepted: no error message`)
  }

  const lines = await stepLines(page)
  checkStep(lines, 'After the choices')
  await waitFor(
    page,
    'The example card did not change with the choices',
    html =>
      document.querySelector('#stage figure[data-theme="dark"] iframe')
        .srcdoc !== html,
    before
  )

  // The address is the link to share. It is written a moment after a change.
  await waitFor(page, 'The address of the page did not get the choices', () =>
    location.search.includes('show-skill-number=10')
  )
  await page.reload()
  await started(page)
  checkStep(await stepLines(page), 'After a reload of the shared link')
}

// The card of the user takes the place of the example, until another choice.
async function useOwnCard(page, origin) {
  const hasOwnCard = (message, expected) =>
    waitFor(
      page,
      message,
      (text, isOwn) =>
        document
          .querySelector('#stage figure[data-theme="dark"] iframe')
          .srcdoc.includes(text) === isOwn,
      API_PROFILE.skills[0].name,
      expected
    )
  await page.goto(origin)
  await started(page)
  if (await page.$eval('#own-load', button => !button.disabled)) {
    throw new Error('A card can be asked for without a username')
  }
  await type(page, '#option-trailhead-username', 'no-answer')
  await click(page, '#own-load')
  await waitFor(page, 'No message when the profile is not loaded', () =>
    document.getElementById('own-error').textContent.includes('Try again')
  )
  await hasOwnCard('The example is gone without a profile', false)
  await type(page, '#option-trailhead-username', USER)
  await click(page, '#own-load')
  await hasOwnCard('The card of the user is not shown', true)
  if (await page.$eval('#own-error', node => node.textContent)) {
    throw new Error('The message of the failed load is still there')
  }
  // Another profile that is not loaded: this card is not theirs.
  await type(page, '#option-trailhead-username', 'no-answer')
  await click(page, '#own-load')
  await hasOwnCard('The card of another user is still shown', false)
  await type(page, '#option-trailhead-username', USER)
  await click(page, '#own-load')
  await hasOwnCard('The card of the user does not come back', true)
  await page.select('#example', PROFILES[0].id)
  await hasOwnCard('The example does not come back', false)
}

// The buttons for a user without a profile repository. Nothing opens: the
// address is kept instead.
async function createRepository(page, origin) {
  await page
    .browserContext()
    .overridePermissions(origin, [
      'clipboard-read',
      'clipboard-sanitized-write'
    ])
  await page.evaluate(() => {
    window.open = url => {
      window.opened = url
    }
  })
  await type(page, '#repository', USER)
  for (const [action, start] of [
    ['create', 'https://github.com/new?template_owner='],
    ['replace', `https://github.com/${USER}/${USER}/edit/main/`]
  ]) {
    await click(page, `button[form="github"][value="${action}"]`)
    await waitFor(
      page,
      `The "${action}" button did not open ${start}`,
      text => window.opened?.startsWith(text),
      start
    )
  }
  const copied = await page.evaluate(() => navigator.clipboard.readText())
  if (!copied.startsWith('name:') || !copied.includes(EXPECTED[0])) {
    throw new Error(`The workflow was not copied. In the clipboard: ${copied}`)
  }

  // Another repository, in a browser that refuses the copy.
  await page.evaluate(() => {
    window.opened = undefined
    navigator.clipboard.writeText = () => Promise.reject(new Error('refused'))
  })
  await type(page, '#repository', `${USER}/other`)
  if (await page.$eval('#workflow-file', node => node.checkVisibility())) {
    throw new Error('The link to the workflow file is for the old repository')
  }
  await click(page, 'button[form="github"][value="replace"]')
  await waitFor(
    page,
    'No link to the workflow file when the copy is refused',
    start => {
      const link = document.querySelector('#workflow-file a')
      return link.checkVisibility() && link.href.startsWith(start)
    },
    `https://github.com/${USER}/other/edit/main/`
  )
  await waitFor(page, 'The page does not say that the copy is refused', () =>
    document.getElementById('status').textContent.includes('blocked the copy')
  )
  if (await page.evaluate(() => window.opened)) {
    throw new Error('GitHub opened without a copy of the workflow')
  }
}

// The compact card has no display to choose, only a box, which must not lose the
// one of the full card. Opening a part of the form closes the others.
async function useCompact(page, origin) {
  await page.goto(`${origin}?card-layout=compact&show-certification=table`)
  await started(page)
  const box = '#option-show-certification-shown'
  const expectBox = (message, isBox) =>
    waitFor(
      page,
      message,
      (selector, expected) => {
        const isShown = id => document.querySelector(id).offsetParent !== null
        return (
          isShown(selector) === expected &&
          isShown('#option-show-certification') !== expected
        )
      },
      box,
      isBox
    )
  await click(page, '#group-certifications summary')
  await expectBox('The compact card offers the displays it does not have', true)
  await click(page, box)
  await shows(page, "show-certification: 'hidden'")
  await click(page, box)
  await shows(page, "show-certification: 'table'")
  await click(page, '#group-card summary')
  await click(page, 'label:has(> input[name="card-layout"][value="full"])')
  await expectBox('The full card does not offer the displays', false)
  const isKept = await page.$eval(
    'input[name="show-certification"][value="table"]',
    input => input.checked
  )
  if (!isKept) throw new Error('The full card lost the chosen display')
  // The box does not bring back what a reset has undone.
  await click(page, '#reset')
  await click(page, '#group-certifications summary')
  await click(
    page,
    'label:has(> input[name="show-certification"][value="hidden"])'
  )
  await click(page, '#group-card summary')
  await click(page, 'label:has(> input[name="card-layout"][value="compact"])')
  await click(page, '#group-certifications summary')
  await click(page, box)
  await waitFor(
    page,
    'The box gave back a display from before the reset',
    () => !document.getElementById('yaml').textContent.includes('certification')
  )
}

// What does nothing with the other choices is not offered.
async function useWithoutEffect(page, origin) {
  await page.goto(
    `${origin}?show-certification=number&certification-expired=dimmed`
  )
  await started(page)
  await waitFor(
    page,
    'A count of the certifications can still be faded',
    () => {
      const input = value =>
        document.querySelector(
          `input[name="certification-expired"][value="${value}"]`
        )
      return (
        input('dimmed').closest('label').hidden &&
        input('visible').checked &&
        !input('hidden').closest('label').hidden
      )
    }
  )
  await page.goto(`${origin}?display-type=text`)
  await started(page)
  await waitFor(page, 'The text still has the choices of the card', () => {
    const isHidden = id => document.getElementById(`group-${id}`).hidden
    return isHidden('skills') && isHidden('certifications') && !isHidden('rank')
  })
}

// A choice stays under the pointer when it hides others above it.
async function useInPlace(page, origin, width, height) {
  const topOf = selector =>
    page.$eval(selector, node => node.getBoundingClientRect().top)
  async function expectInPlace(selector, action) {
    const before = await topOf(selector)
    await action()
    const moved = Math.round((await topOf(selector)) - before)
    if (moved !== 0) throw new Error(`${selector} moved by ${moved}px`)
  }
  const pick = selector => () => page.click(selector)

  await page.setViewport({ width, height })
  await page.goto(origin)
  await started(page)
  await click(page, '#group-file summary')
  for (const type of ['text', 'output', 'card']) {
    const choice = `label:has(> input[name="display-type"][value="${type}"])`
    await page.$eval(choice, node => node.scrollIntoView({ block: 'nearest' }))
    await expectInPlace(choice, pick(choice))
  }

  const gap = () =>
    page.$eval('#groups', node => parseFloat(node.style.paddingTop) || 0)
  if ((await gap()) !== 0) throw new Error('The card has a gap in its choices')

  await click(page, '#group-skills summary')
  const own = '#group-skills fieldset .check'
  await page.$eval(own, node => node.scrollIntoView({ block: 'center' }))
  await expectInPlace(own, pick(own))
  const high = '#option-show-skill-custom-color-high'
  await page.click(high, { count: 3 })
  for (const key of '#c23934') {
    await expectInPlace(high, () => page.keyboard.type(key))
  }
}

async function check(dir) {
  const server = await serve(dir)
  const errors = []
  let browser
  try {
    browser = await puppeteer.launch({
      executablePath: resolveBrowserPath(),
      args:
        process.platform === 'linux'
          ? ['--no-sandbox', '--disable-setuid-sandbox']
          : [],
      timeout: 90000
    })
    const page = await browser.newPage()
    page.setDefaultTimeout(TIMEOUT_MS)
    await page.setViewport({ width: 1400, height: 1000 })
    // No smooth scroll under a click.
    await page.emulateMediaFeatures([
      { name: 'prefers-reduced-motion', value: 'reduce' }
    ])
    const origin = `http://127.0.0.1:${server.address().port}/`
    await watch(page, origin, errors)
    try {
      await use(page, origin)
      await createRepository(page, origin)
      await useOwnCard(page, origin)
      await useCompact(page, origin)
      await useWithoutEffect(page, origin)
      await useInPlace(page, origin, 1400, 1000)
      // All the choices fit, so there is nothing to scroll.
      await useInPlace(page, origin, 1400, 2400)
      await useInPlace(page, origin, 390, 844)
    } catch (error) {
      errors.push(error.message)
    }
  } finally {
    await browser?.close()
    server.closeAllConnections()
    server.close()
  }
  return errors
}

async function main() {
  const { values } = parseArgs({ options: { dir: { type: 'string' } } })
  // CI has Chrome, so its absence there is a failure.
  if (!process.env.CI && !findBrowser()) {
    console.log('Site check: SKIPPED, no Chrome or Chromium on this computer')
    process.exitCode = SKIPPED
    return
  }
  const temp = values.dir
    ? undefined
    : fs.mkdtempSync(path.join(os.tmpdir(), 'ths-site-'))
  try {
    if (temp) await buildSite(temp)
    const errors = await check(path.resolve(values.dir ?? temp))
    for (const error of errors) console.error(`! ${error}`)
    console.log(`Site check: ${errors.length > 0 ? 'FAIL' : 'PASS'}`)
    if (errors.length > 0) process.exitCode = 1
  } finally {
    if (temp) fs.rmSync(temp, { recursive: true, force: true })
  }
}

main().catch(error => {
  console.error(`Site check: FAIL - ${error.stack || error.message}`)
  process.exit(1)
})
