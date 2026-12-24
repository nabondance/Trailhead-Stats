import { selectHtmlDisplay } from './display.js'

function eventBadgesSection(data, inputs) {
  return selectHtmlDisplay(
    inputs.showEventBadge,
    data.eventBadgeDetails,
    'Event Badge',
    inputs.showEventBadgeLimit,
    'badge',
    inputs
  )
}

export { eventBadgesSection }
