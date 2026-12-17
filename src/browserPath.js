// Finds the Chrome or Chromium binary that renders the card. puppeteer-core
// ships no browser, so the path comes from the environment or from the usual
// install locations, the GitHub ubuntu runner's one first.
const fs = require('fs')

const BROWSER_ENV_VARS = ['PUPPETEER_EXECUTABLE_PATH', 'CHROME_PATH']

const BROWSER_CANDIDATES = [
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/opt/homebrew/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe'
]

// Every path to try, in order: the env vars that are set, then the candidates.
function browserCandidates(env = process.env) {
  const fromEnv = BROWSER_ENV_VARS.map(name => env[name]).filter(Boolean)
  return [...fromEnv, ...BROWSER_CANDIDATES]
}

// The first path that exists, or undefined.
function findBrowser(env = process.env, exists = fs.existsSync) {
  return browserCandidates(env).find(file => exists(file))
}

// The first path that exists, or an error naming what was tried and the fix.
function resolveBrowserPath(env = process.env, exists = fs.existsSync) {
  const found = findBrowser(env, exists)
  if (found) return found

  const fromEnv = BROWSER_ENV_VARS.filter(name => env[name]).map(
    name => `${name}=${env[name]}`
  )
  const tried = [...fromEnv, ...BROWSER_CANDIDATES].join(', ')
  throw new Error(
    `No Chrome or Chromium found to render the card. Tried: ${tried}. ` +
      'Install one (for example with browser-actions/setup-chrome) and set ' +
      'CHROME_PATH or PUPPETEER_EXECUTABLE_PATH to its binary.'
  )
}

module.exports = {
  BROWSER_ENV_VARS,
  BROWSER_CANDIDATES,
  findBrowser,
  resolveBrowserPath
}
