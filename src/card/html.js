// The HTML of the card. Everything under src/card/, and what it imports, must
// also run in a browser: no Node module, no package.
import { generateCss } from '../cardCss.js'
import { backgroundStyles } from './backgrounds/index.js'
import { glowStyles } from './glow.js'
import { headerSection } from './header.js'
import { agentblazerSection } from './agentblazer.js'
import { sfdxHardisSection } from './sfdxHardis.js'
import { nextRankSection } from './nextRank.js'
import { latestSection } from './latest.js'
import { skillsSection } from './skills.js'
import { certificationsSection } from './certifications.js'
import { badgesSection } from './badges.js'
import { superBadgesSection } from './superbadges.js'
import { eventBadgesSection } from './eventBadges.js'
import { stampsSection } from './stamps.js'
import { compactCard } from './compact.js'
import { isModern, modernStyles, modernText } from './modern.js'

// The modern card has the medals in its header.
const medalSections = (data, inputs) =>
  isModern(inputs)
    ? ''
    : agentblazerSection(data, inputs) + sfdxHardisSection(data, inputs)

function generateHtmlContent(data, inputs, styleTheme) {
  const html = `
        <html>
            <head>
                <meta charset="UTF-8">
                <meta name="viewport" content="width=device-width, initial-scale=1.0">
                <title>Trailhead Stats Card</title>
                ${generateCss(styleTheme, inputs.darkStyle, inputs.cardBackground)}${backgroundStyles(inputs)}${modernStyles(data, inputs, styleTheme)}${glowStyles(data, inputs, styleTheme)}
            </head>
            <body>
                ${
                  inputs.cardLayout === 'compact'
                    ? compactCard(data, inputs, styleTheme)
                    : `<div class="card${isModern(inputs) ? ' modern' : ''}">
                    ${headerSection(data, inputs)}${nextRankSection(data, inputs, styleTheme)}${medalSections(data, inputs)}
                    <div class="card-content">
                        ${latestSection(data, inputs)}

                        ${skillsSection(data, inputs, styleTheme)}
                        ${certificationsSection(data, inputs)}
                        ${badgesSection(data, inputs)}
                        ${superBadgesSection(data, inputs)}
                        ${eventBadgesSection(data, inputs)}
                        ${stampsSection(data, inputs)}
                    </div>
                </div>`
                }
            </body>
        </html>
    `
  return modernText(html, inputs)
}

export { generateHtmlContent }
