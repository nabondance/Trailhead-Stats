// Finds the Chrome or Chromium binary that renders the card. puppeteer-core
// ships no browser, so the path comes from the environment or from the usual
// install locations.
import fs from 'fs'

const BROWSER_ENV_VARS = ['PUPPETEER_EXECUTABLE_PATH', 'CHROME_PATH']

// Chrome before Chromium: the GitHub ubuntu runners have both, they render the
// same card, but the first start of Chromium takes about 10 s there, and the one
// of Chrome 1 s.
const BROWSER_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium-browser',
  '/usr/bin/chromium',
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

// A launchable browser is a regular file, executable outside Windows. A folder
// (a .app bundle, an install directory) would only fail later at spawn.
function isExecutableFile(file) {
  try {
    if (!fs.statSync(file).isFile()) return false
    if (process.platform !== 'win32') fs.accessSync(file, fs.constants.X_OK)
    return true
  } catch {
    return false
  }
}

// The first path that is a launchable file, or undefined.
function findBrowser(env = process.env, exists = isExecutableFile) {
  return browserCandidates(env).find(file => exists(file))
}

// The first launchable path, or an error naming what was tried and the fix.
function resolveBrowserPath(env = process.env, exists = isExecutableFile) {
  const found = findBrowser(env, exists)
  if (found) return found

  const fromEnv = BROWSER_ENV_VARS.filter(name => env[name]).map(
    name => `${name}=${env[name]}`
  )
  const tried = [...fromEnv, ...BROWSER_CANDIDATES].join(', ')
  throw new Error(
    `No Chrome or Chromium found to render the card. Tried: ${tried}. ` +
      'Install one (for example with browser-actions/setup-chrome) and set ' +
      'CHROME_PATH or PUPPETEER_EXECUTABLE_PATH to its binary, or set ' +
      'display-type to text.'
  )
}

export { BROWSER_CANDIDATES, isExecutableFile, findBrowser, resolveBrowserPath }
