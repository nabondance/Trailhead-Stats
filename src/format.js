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

export { formatNumber, formatDay }
