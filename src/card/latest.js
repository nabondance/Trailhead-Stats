import { escapeHtml } from '../escape.js'
import { lastCertification } from './certifications.js'

function latestSection(data, inputs) {
  let headingHtml = ''
  if (
    inputs.showBadgeLatest == 'visible' ||
    inputs.showCertificationLatest == 'visible' ||
    inputs.showSuperBadgeLatest == 'visible' ||
    inputs.showEventBadgeLatest == 'visible' ||
    inputs.showStampLatest == 'visible'
  ) {
    headingHtml = `<h2>Latest Achievements:</h2>`
  }

  const lines = `${makeLatestHtml('Last Certification', lastCertification(data, inputs), inputs.showCertificationLatest)}
                        ${makeLatestHtml('Last Badge', data.lastBadge, inputs.showBadgeLatest)}
                        ${makeLatestHtml('Last Superbadge', data.lastSuperBadge, inputs.showSuperBadgeLatest)}
                        ${makeLatestHtml('Last Event Badge', data.lastEventBadge, inputs.showEventBadgeLatest)}
                        ${makeLatestHtml('Last Stamp', data.lastEarnedStamp, inputs.showStampLatest)}`
  // The card hides the only line there was: no heading then. A profile without
  // any achievement keeps it.
  if (
    inputs.showCertificationLatest == 'visible' &&
    data.lastCertif &&
    !lines.includes('<p>')
  ) {
    headingHtml = ''
  }

  return `${headingHtml}
                        ${lines}`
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

export { latestSection, makeLatestHtml }
