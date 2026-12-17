// Renders text and card variants from fixtures, with no network access.
const fs = require('fs')
const path = require('path')
const { ROOT } = require('./lib/action-yml')
require('./lib/inputs')
const {
  fixtureInputs,
  fullProfile,
  emptyProfile
} = require('../../__tests__/fixtures/trailhead')
const { displayStats } = require('../../src/displayStats')
const { generateHtmlContent } = require('../../src/cardGenerator')
const { launchBrowser, renderCardPng } = require('./lib/card-render')

const DARK_STYLES = ['dimmed', 'dark', 'high-contrast']

function parseOutDir(args) {
  const index = args.indexOf('--out')
  if (index === -1) return path.join(ROOT, '.agent-output', 'card-preview')
  if (!args[index + 1]) throw new Error('--out needs a folder')
  return path.resolve(args[index + 1])
}

async function screenshot(browser, html, file) {
  const { warnings } = await renderCardPng(browser, html, file)
  for (const warning of warnings)
    console.warn(`${path.basename(file)}: ${warning}`)
}

async function main() {
  const outDir = parseOutDir(process.argv.slice(2))
  fs.mkdirSync(outDir, { recursive: true })

  const profiles = { full: fullProfile, empty: emptyProfile }
  for (const [name, build] of Object.entries(profiles)) {
    for (const fileFormat of ['md', 'html']) {
      const text = await displayStats(
        { ...fixtureInputs, displayType: 'text', fileFormat },
        ...build()
      )
      fs.writeFileSync(path.join(outDir, `${name}-text.${fileFormat}`), text)
    }
  }

  const browser = await launchBrowser()
  try {
    for (const [name, build] of Object.entries(profiles)) {
      const data = await displayStats(
        { ...fixtureInputs, displayType: 'output' },
        ...build()
      )
      await screenshot(
        browser,
        generateHtmlContent(data, fixtureInputs, 'light'),
        path.join(outDir, `${name}-card-light.png`)
      )
      for (const darkStyle of DARK_STYLES) {
        await screenshot(
          browser,
          generateHtmlContent(data, { ...fixtureInputs, darkStyle }, 'dark'),
          path.join(outDir, `${name}-card-${darkStyle}.png`)
        )
      }
    }
  } finally {
    await browser.close()
  }
  console.log(`Card preview: ${outDir}`)
}

main().catch(error => {
  console.error(`Card preview: FAIL - ${error.message}`)
  process.exit(1)
})
