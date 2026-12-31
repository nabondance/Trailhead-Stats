import { dayTime, formatDay, newestFirst } from '../format.js'
import { selectHtmlDisplay } from './display.js'
import { isModern } from './modern.js'

const DIMMED_STYLES = {
  expired: 'filter: grayscale(1)',
  retired: 'opacity: 0.5'
}
// Icons overlap, so the previous logo would show through a retired one. The
// shadows fill its shape with the card background: the same look, but opaque.
const RETIRED_ICON_STYLE = `filter: opacity(0.5)${' drop-shadow(0 0 0 var(--color-background))'.repeat(3)}`

// Certification logos fill an image of about 500 by 490, but some old ones have
// empty margins on both sides, in an image of 355 by 203. Cropped to the first
// shape, they all have the same size, and the usual ones look the same.
function croppedLogo(boxSize) {
  return `object-fit: cover; height: calc(${boxSize} * 0.98); margin-block: calc(${boxSize} * 0.01)`
}
const CROPPED_LOGOS = {
  icon: croppedLogo('100px'),
  table: croppedLogo('100px'),
  compact: croppedLogo('var(--icon-size)'),
  latest: croppedLogo('64px'),
  latestFirst: croppedLogo('104px')
}

// The box of a `detail` logo follows its image, up to the maximum width of the
// card style. Just under the height of a usual logo, the minimum only changes
// the old ones.
function logoCrop(displayType, inputs) {
  if (displayType !== 'detail') return CROPPED_LOGOS[displayType]
  return `object-fit: cover; min-height: ${isModern(inputs) ? 73.5 : 97}px`
}

// The certifications in display order, with the style of their logo.
function certificationList(data, inputs, displayType) {
  const modes = {
    expired: inputs.certificationExpired,
    retired: inputs.certificationRetired
  }
  const shown = (data.certificationsDetails ?? []).filter(cert =>
    isShown(cert, inputs)
  )
  return sortCertifications(shown, inputs.certificationSort).map(cert => {
    const group = certificationGroup(cert)
    const showsMaintenance = inputs.showCertificationMaintenance === 'visible'
    const dueStatus = showsMaintenance && maintenanceStatus(cert, inputs.locale)
    return {
      ...cert,
      // It stays active until its due date, and only its owner has to know that
      // there is something to do.
      ...(!showsMaintenance &&
        !group &&
        cert.status === 'Maintenance Due' && { status: 'Active' }),
      ...(dueStatus && {
        status: dueStatus,
        longStatus: true,
        dotStatus: cert.status
      }),
      logoStyle: [
        // Without a logo, there is no room to keep for it.
        cert.iconUrl && logoCrop(displayType, inputs),
        modes[group] === 'dimmed' && dimmedStyle(group, displayType)
      ]
        .filter(Boolean)
        .join('; ')
    }
  })
}

function certificationsSection(data, inputs) {
  return selectHtmlDisplay(
    inputs.showCertification,
    certificationList(data, inputs, inputs.showCertification),
    'Certification',
    inputs.showCertificationLimit,
    'certification',
    inputs
  )
}

function dimmedStyle(group, displayType) {
  return group === 'retired' && displayType === 'icon'
    ? RETIRED_ICON_STYLE
    : DIMMED_STYLES[group]
}

// A certification is in one group at most. Trailhead also sets an expiry date
// on some active and retired ones, so that date says nothing here.
function certificationGroup(cert) {
  if (cert.status === 'Retired') return 'retired'
  if (cert.expired || cert.status === 'Expired') return 'expired'
  return undefined
}

function isShown(cert, inputs) {
  const group = certificationGroup(cert)
  if (group === 'expired') return inputs.certificationExpired !== 'hidden'
  if (group === 'retired') return inputs.certificationRetired !== 'hidden'
  return true
}

// The latest certification that the card does not hide. Nothing when it hides
// them all.
function latestCertification(data, inputs) {
  const all = data.certificationsDetails ?? []
  const shown = all.filter(cert => isShown(cert, inputs))
  return shown.length === all.length
    ? newestFirst(all, 'dateCompleted')[0]
    : sortCertifications(shown, 'newest')[0]
}

// Its title, from the data when the card hides none.
function lastCertification(data, inputs) {
  const all = data.certificationsDetails ?? []
  if (all.every(cert => isShown(cert, inputs))) return data.lastCertif
  return latestCertification(data, inputs)?.title
}

function sortCertifications(certifications, order) {
  if (order !== 'newest' && order !== 'oldest') return certifications
  const direction = order === 'newest' ? -1 : 1
  return [...certifications].sort((a, b) => {
    const timeA = dayTime(a.dateCompleted)
    const timeB = dayTime(b.dateCompleted)
    // A missing date is last in both directions.
    if (timeA === null || timeB === null) {
      return (timeA === null) - (timeB === null)
    }
    return direction * (timeA - timeB)
  })
}

// Active and retired certifications have a maintenance date too, so only the
// status tells that it is due. Null when there is no due date to show.
function maintenanceStatus(cert, locale) {
  if (cert.status !== 'Maintenance Due') return null
  const time = dayTime(cert.maintenanceDueDate)
  if (time === null) return null
  const date = formatDay(time, locale)
  // Non-breaking spaces keep the date on one line.
  return `Maintenance due by ${date.replace(/\s/g, '\u00a0')}`
}

export {
  CROPPED_LOGOS,
  certificationsSection,
  certificationList,
  lastCertification,
  latestCertification
}
