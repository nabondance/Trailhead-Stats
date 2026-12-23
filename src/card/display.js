import { escapeHtml } from '../escape.js'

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

// An inline SVG scales with the class of the icons it follows, and needs no
// CSS of its own.
function moreTile(hidden, className) {
  const text = moreText(hidden)
  const fontSize = Math.min(36, Math.floor(120 / text.length))
  return `<svg viewBox="0 0 100 100" role="img" aria-label="${text}" class="${className}">
              <rect x="7" y="7" width="86" height="86" rx="20" style="fill: var(--color-block); stroke: var(--color-line); stroke-opacity: 0.4; stroke-width: 2"/>
              <text x="50" y="50" dy="0.36em" text-anchor="middle" style="fill: var(--color-text); font-size: ${fontSize}px; font-weight: bold">${text}</text>
            </svg>`
}

function makeIconDisplay(details, name, limit) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    const { shown, hidden } = limitItems(details, limit)
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="icon-container">`
    iconDisplayHtml += shown
      .map(
        (detail, index) => `
          <div class="icon"${hidden > 0 && index === shown.length - 1 ? ' style="margin-right: 0"' : ''}>
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="icon-logo"${logoStyle(detail)}>
          </div>`
      )
      .join('')
    if (hidden > 0) {
      iconDisplayHtml += `
          <div class="icon">
            ${moreTile(hidden, 'icon-logo')}
          </div>`
    }
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
}

function makeTableDisplay(details, name, limit) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    const { shown, hidden } = limitItems(details, limit)
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="table-container">`
    iconDisplayHtml += shown
      .map(
        detail => `
          <div class="table">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="table-logo"${logoStyle(detail)}>
          </div>`
      )
      .join('')
    if (hidden > 0) {
      iconDisplayHtml += `
          <div class="table">
            ${moreTile(hidden, 'table-logo')}
          </div>`
    }
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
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

function selectHtmlDisplay(displayType, details, name, limit) {
  // Pluralize name if there are multiple
  if (details?.length > 1) {
    name = name + 's'
  }
  // Select correct display based on display type
  switch (displayType) {
    case 'icon':
      return makeIconDisplay(details, name, limit)
    case 'table':
      return makeTableDisplay(details, name, limit)
    case 'detail':
      return makeDetailDisplay(details, name, limit)
    case 'number':
      return makeNumberDisplay(details, name)
    default:
      return ''
  }
}

export { selectHtmlDisplay, limitItems, moreTile }
