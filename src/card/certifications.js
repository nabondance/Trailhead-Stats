import { dayTime, formatDay, newestFirst } from '../format.js'
import { selectHtmlDisplay } from './display.js'

const DIMMED_STYLES = {
  expired: 'filter: grayscale(1)',
  retired: 'opacity: 0.5'
}
// Icons overlap, so the previous logo would show through a retired one. The
// shadows fill its shape with the card background: the same look, but opaque.
const RETIRED_ICON_STYLE = `filter: opacity(0.5)${' drop-shadow(0 0 0 var(--color-background))'.repeat(3)}`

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
    const dueStatus =
      inputs.showCertificationMaintenance === 'visible' &&
      maintenanceStatus(cert, inputs.locale)
    return {
      ...cert,
      ...(dueStatus && { status: dueStatus, longStatus: true }),
      logoStyle:
        modes[group] === 'dimmed' ? dimmedStyle(group, displayType) : undefined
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
  certificationsSection,
  certificationList,
  lastCertification,
  latestCertification
}
