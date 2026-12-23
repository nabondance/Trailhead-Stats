import { escapeHtml } from '../escape.js'
import { moreTile } from './moreTile.js'

// Optional CSS a section sets on the logo of one item.
function logoStyle(detail) {
  return detail.logoStyle ? ` style="${escapeHtml(detail.logoStyle)}"` : ''
}

// The items to draw, and the number the "+X" tile shows: 0 without a tile. The
// title counts every item, even one that has no icon to draw, so X does too and
// both add up. The tile needs an item with an icon that the limit leaves out.
function limitItems(details, limit) {
  if (!(limit > 0)) {
    const shown = details.filter(detail => detail.iconUrl !== undefined)
    return { shown, hidden: 0 }
  }
  const drawable = details.filter(detail => detail.iconUrl)
  if (drawable.length <= limit) return { shown: drawable, hidden: 0 }
  return { shown: drawable.slice(0, limit), hidden: details.length - limit }
}

const moreText = hidden => `+${hidden.toLocaleString('fr')}`

// The logos of the `icon` and `table` displays. The icons overlap, except the
// last one before the "+X" tile.
function makeLogoDisplay(display, details, name, limit, shape) {
  if (!(details?.length > 0)) return ''
  const { shown, hidden } = limitItems(details, limit)
  const lastStyle =
    display === 'icon' && hidden > 0 ? ' style="margin-right: 0"' : ''
  const logos = shown.map(
    (detail, index) => `
          <div class="${display}"${index === shown.length - 1 ? lastStyle : ''}>
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="${display}-logo"${logoStyle(detail)}>
          </div>`
  )
  if (hidden > 0) {
    logos.push(`
          <div class="${display}">
            ${moreTile(moreText(hidden), shape, `${display}-logo`)}
          </div>`)
  }
  return `<h2>${details.length.toLocaleString('fr')} ${name}:</h2><div class="${display}-container">${logos.join('')}</div>`
}

// The title and the rest are two columns of the row. A section sets longStatus
// to wrap them together, as one sentence.
function detailText(detail) {
  return `<b>${escapeHtml(detail?.title)}</b>${detail?.status ? `&nbsp;-&nbsp;` + escapeHtml(detail.status) : ''}${detail?.kind ? `&nbsp;-&nbsp;` + escapeHtml(detail.kind) : ''}`
}

function makeDetailDisplay(details, name, limit) {
  let detailHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    const { shown, hidden } = limitItems(details, limit)
    detailHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    detailHtml += shown
      .map(
        detail => `
      <div class="detail">
        <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="detail-logo"${logoStyle(detail)}>
        ${detail.longStatus ? `<span>${detailText(detail)}</span>` : detailText(detail)}
      </div>`
      )
      .join('')
    if (hidden > 0) {
      detailHtml += `
      <div class="detail" style="justify-content: center; padding: 15px 5px">
        <b>${moreText(hidden)}</b>
      </div>`
    }
  }

  return detailHtml
}

function makeNumberDisplay(details, name) {
  let numberHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    numberHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}</h2>`
  }

  return numberHtml
}

// `shape` is the one of the icons, for the "+X" tile: see moreTile.js.
function selectHtmlDisplay(displayType, details, name, limit, shape) {
  // Pluralize name if there are multiple
  if (details?.length > 1) {
    name = name + 's'
  }
  // Select correct display based on display type
  switch (displayType) {
    case 'icon':
    case 'table':
      return makeLogoDisplay(displayType, details, name, limit, shape)
    case 'detail':
      return makeDetailDisplay(details, name, limit)
    case 'number':
      return makeNumberDisplay(details, name)
    default:
      return ''
  }
}

export { selectHtmlDisplay, limitItems, moreText }
