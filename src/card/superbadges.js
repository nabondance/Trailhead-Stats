import { selectHtmlDisplay } from './display.js'

function superBadgesSection(data, inputs) {
  return selectHtmlDisplay(
    inputs.showSuperBadge,
    data.superBadgeDetails,
    'Superbadge',
    inputs.showSuperBadgeLimit,
    'superbadge',
    inputs
  )
}

export { superBadgesSection }
