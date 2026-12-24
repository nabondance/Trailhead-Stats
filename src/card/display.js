import { escapeHtml } from '../escape.js'
import { formatNumber } from '../format.js'
import { isModern } from './modern.js'
import { moreTile } from './moreTile.js'

// Optional CSS a section sets on the logo of one item.
function logoStyle(detail) {
  return detail.logoStyle ? ` style="${escapeHtml(detail.logoStyle)}"` : ''
}

const hasIconField = detail => detail.iconUrl !== undefined

// The items to draw, and the number the "+X" tile shows: 0 without a tile. The
// title counts every item, even one that has no icon to draw, so X does too and
// both add up. The tile needs a drawable item that the limit leaves out.
function limitItems(details, limit, isDrawable = detail => detail.iconUrl) {
  if (!(limit > 0)) return { shown: details.filter(hasIconField), hidden: 0 }
  const drawable = details.filter(isDrawable)
  if (drawable.length <= limit) return { shown: drawable, hidden: 0 }
  return { shown: drawable.slice(0, limit), hidden: details.length - limit }
}

const moreText = (hidden, locale) => `+${formatNumber(hidden, locale)}`

// The modern card drops the colon.
const heading = (text, inputs) =>
  `<h2>${text}${isModern(inputs) ? '' : ':'}</h2>`

// The logos of the `icon` and `table` displays. The "+X" tile is placed like one
// more logo, so it overlaps the last one with `icon`.
function makeLogoDisplay(display, details, name, limit, shape, inputs) {
  if (!(details?.length > 0)) return ''
  const { shown, hidden } = limitItems(details, limit)
  const logos = shown.map(
    detail => `
          <div class="${display}">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="${display}-logo"${logoStyle(detail)}>
          </div>`
  )
  if (hidden > 0) {
    logos.push(`
          <div class="${display}">
            ${moreTile(moreText(hidden, inputs.locale), shape, `${display}-logo`)}
          </div>`)
  }
  return `${heading(`${formatNumber(details.length, inputs.locale)} ${name}`, inputs)}<div class="${display}-container">${logos.join('')}</div>`
}

// The title and the rest are two columns of the row. A section sets longStatus
// to wrap them together, as one sentence.
function detailText(detail) {
  return `<b>${escapeHtml(detail?.title)}</b>${detail?.status ? `&nbsp;-&nbsp;` + escapeHtml(detail.status) : ''}${detail?.kind ? `&nbsp;-&nbsp;` + escapeHtml(detail.kind) : ''}`
}

// With `modern`, the title has its own line and the rest goes under it.
function stackedText(detail) {
  const rest = [detail?.status, detail?.kind]
    .filter(Boolean)
    .map(value => escapeHtml(value))
    .join(' · ')
  return `<div class="detail-text"><b>${escapeHtml(detail?.title)}</b>${rest ? `<span class="detail-status">${rest}</span>` : ''}</div>`
}

function rowText(detail, inputs) {
  if (isModern(inputs)) return stackedText(detail)
  return detail.longStatus
    ? `<span>${detailText(detail)}</span>`
    : detailText(detail)
}

function makeDetailDisplay(details, name, limit, inputs) {
  let detailHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    // A row has a text, so it is drawn even when its icon is empty.
    const { shown, hidden } = limitItems(details, limit, hasIconField)
    detailHtml = heading(
      `${formatNumber(detailsLength, inputs.locale)} ${name}`,
      inputs
    )
    detailHtml += shown
      .map(
        detail => `
      <div class="detail">
        <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="detail-logo"${logoStyle(detail)}>
        ${rowText(detail, inputs)}
      </div>`
      )
      .join('')
    if (hidden > 0) {
      detailHtml += `
      <div class="detail" style="justify-content: center; padding: 15px 5px">
        <b>${moreText(hidden, inputs.locale)}</b>
      </div>`
    }
  }

  return detailHtml
}

function makeNumberDisplay(details, name, inputs) {
  let numberHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    numberHtml = `<h2>${formatNumber(detailsLength, inputs.locale)} ${name}</h2>`
  }

  return numberHtml
}

// `shape` is the one of the icons, for the "+X" tile: see moreTile.js.
function selectHtmlDisplay(
  displayType,
  details,
  name,
  limit,
  shape,
  inputs = {}
) {
  // Pluralize name if there are multiple
  if (details?.length > 1) {
    name = name + 's'
  }
  // Select correct display based on display type
  switch (displayType) {
    case 'icon':
    case 'table':
      return makeLogoDisplay(displayType, details, name, limit, shape, inputs)
    case 'detail':
      return makeDetailDisplay(details, name, limit, inputs)
    case 'number':
      return makeNumberDisplay(details, name, inputs)
    default:
      return ''
  }
}

export { selectHtmlDisplay, heading, limitItems, moreText }
