// Renders text and card variants from fixtures, with no network access.
import fs from 'fs'
import path from 'path'
import { ROOT } from './lib/action-yml.js'
import './lib/inputs.js'
import {
  fixtureInputs,
  fullProfile,
  emptyProfile
} from '../../__tests__/fixtures/trailhead.js'
import { displayStats, prepareData } from '../../src/displayStats.js'
import { generateHtmlContent } from '../../src/card/html.js'
import { launchBrowser, renderCardPng } from './lib/card-render.js'

// The default look of the action. The CI previews also cover `classic`.
const cardInputs = { ...fixtureInputs, cardStyle: 'modern' }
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
        prepareData(...build())
      )
      fs.writeFileSync(path.join(outDir, `${name}-text.${fileFormat}`), text)
    }
  }

  const browser = await launchBrowser()
  try {
    for (const [name, build] of Object.entries(profiles)) {
      const data = prepareData(...build())
      await screenshot(
        browser,
        generateHtmlContent(data, cardInputs, 'light'),
        path.join(outDir, `${name}-card-light.png`)
      )
      for (const darkStyle of DARK_STYLES) {
        await screenshot(
          browser,
          generateHtmlContent(data, { ...cardInputs, darkStyle }, 'dark'),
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
