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
      maintenanceStatus(cert)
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
    'certification'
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

// The title of the latest certification that the card does not hide. Nothing when
// it hides them all.
function lastCertification(data, inputs) {
  const all = data.certificationsDetails ?? []
  const shown = all.filter(cert => isShown(cert, inputs))
  if (shown.length === all.length) return data.lastCertif
  return sortCertifications(shown, 'newest')[0]?.title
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
function maintenanceStatus(cert) {
  if (cert.status !== 'Maintenance Due') return null
  const time = dayTime(cert.maintenanceDueDate)
  if (time === null) return null
  const date = new Date(time).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  })
  // Non-breaking spaces keep the date on one line.
  return `Maintenance due by ${date.replaceAll(' ', '\u00a0')}`
}

// The UTC time of a Trailhead day, or null without a valid one. Trailhead does
// not pad its dates (2027-3-3), and Date.parse reads those as local time, which
// would shift the day with the time zone of the runner.
function dayTime(value) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/.exec(value ?? '')
  if (!match) return null
  const [year, month, day] = match.slice(1).map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  // Date.UTC turns February 31 into March 3.
  const valid = date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  return valid ? date.getTime() : null
}

export { certificationsSection, certificationList, lastCertification }
