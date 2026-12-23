import { selectHtmlDisplay } from './display.js'

function badgesSection(data, inputs) {
  return selectHtmlDisplay(inputs.showBadge, data.badgeDetails, 'Badge')
}

export { badgesSection }
