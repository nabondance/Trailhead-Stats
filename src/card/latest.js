import { escapeHtml } from '../escape.js'
import { dayTime, formatDay, newestFirst } from '../format.js'
import {
  CROPPED_LOGOS,
  latestCertification,
  lastCertification
} from './certifications.js'
import { heading, shortTitle } from './display.js'
import { isModern } from './modern.js'

// The `modern` rows: the same achievements as the classic lines, with their icon
// and, for certifications and stamps, their date.
function latestRows(data, inputs) {
  const achievements = [
    {
      show: inputs.showCertificationLatest,
      kind: 'Certification',
      item: latestCertification(data, inputs),
      dateKey: 'dateCompleted',
      isCropped: true
    },
    {
      show: inputs.showBadgeLatest,
      kind: 'Badge',
      item: data.badgeDetails?.[0]
    },
    {
      show: inputs.showSuperBadgeLatest,
      kind: 'Superbadge',
      item: data.superBadgeDetails?.[0]
    },
    {
      show: inputs.showEventBadgeLatest,
      kind: 'Event badge',
      item: data.eventBadgeDetails?.[0]
    },
    {
      show: inputs.showStampLatest,
      kind: 'Stamp',
      item: newestFirst(data.earnedStampsDetails ?? [], 'eventDate')[0],
      dateKey: 'eventDate'
    }
  ]
  const rows = achievements
    .filter(
      ({ show, item }) =>
        show === 'visible' && item?.title !== null && item?.title !== undefined
    )
    .map((achievement, index, { length }) =>
      // An odd number of rows would leave a hole: the first one takes two places.
      latestRow(achievement, inputs, index === 0 && length % 2 === 1)
    )
  if (rows.length === 0) return ''
  return `${heading('Latest achievements', inputs)}
                        <div class="latest">${rows.join('')}
                        </div>`
}

function latestRow({ kind, item, dateKey, isCropped }, inputs, isFirst) {
  const time = dateKey ? dayTime(item[dateKey]) : null
  const date = time === null ? '' : ` · ${formatDay(time, inputs.locale)}`
  // An empty box keeps the text in line with the other rows.
  const icon = item.iconUrl
    ? `<img src="${escapeHtml(item.iconUrl)}" alt="" class="latest-icon"${isCropped ? ` style="${CROPPED_LOGOS[isFirst ? 'latestFirst' : 'latest']}"` : ''}>`
    : '<span class="latest-icon"></span>'
  return `
                          <div class="latest-row${isFirst ? ' latest-first' : ''}">${icon}<div><span class="latest-kind">${kind}${escapeHtml(date)}</span><span class="latest-title">${escapeHtml(shortTitle(item.title))}</span></div></div>`
}

function latestSection(data, inputs) {
  if (isModern(inputs)) return latestRows(data, inputs)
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
