// The only place that knows the default formats. Also runs in a browser.

// `fr` groups the thousands with a space. A missing value throws, so the run fails
// instead of drawing `undefined`.
const formatNumber = (value, locale) => value.toLocaleString(locale || 'fr')

// A UTC time as a day, such as `March 3, 2027`.
const formatDay = (time, locale) =>
  new Date(time).toLocaleDateString(locale || 'en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC'
  })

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

// A missing or unparseable date sorts as the oldest.
function timeOf(date) {
  const time = Date.parse(date)
  return Number.isNaN(time) ? 0 : time
}

// A sorted copy, by the date in `key`.
const newestFirst = (items, key) =>
  [...items].sort((a, b) => timeOf(b[key]) - timeOf(a[key]))

export { formatNumber, formatDay, dayTime, newestFirst }
