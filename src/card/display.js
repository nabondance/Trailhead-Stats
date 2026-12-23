import { escapeHtml } from '../escape.js'

// Optional CSS a section sets on the logo of one item.
function logoStyle(detail) {
  return detail.logoStyle ? ` style="${escapeHtml(detail.logoStyle)}"` : ''
}

function makeIconDisplay(details, name) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="icon-container">`
    iconDisplayHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
          <div class="icon">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="icon-logo"${logoStyle(detail)}>
          </div>`
      )
      .join('')
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
}

function makeTableDisplay(details, name) {
  let iconDisplayHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    iconDisplayHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    iconDisplayHtml += `<div class="table-container">`
    iconDisplayHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
          <div class="table">
            <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="table-logo"${logoStyle(detail)}>
          </div>`
      )
      .join('')
    iconDisplayHtml += '</div>'
  }

  return iconDisplayHtml
}

// The title and the rest are two columns of the row. A section sets longStatus
// to wrap them together, as one sentence.
function detailText(detail) {
  return `<b>${escapeHtml(detail?.title)}</b>${detail?.status ? `&nbsp;-&nbsp;` + escapeHtml(detail.status) : ''}${detail?.kind ? `&nbsp;-&nbsp;` + escapeHtml(detail.kind) : ''}`
}

function makeDetailDisplay(details, name) {
  let detailHtml = ''
  const detailsLength = details?.length
  if (detailsLength > 0) {
    detailHtml = `<h2>${detailsLength?.toLocaleString('fr')} ${name}:</h2>`
    detailHtml += details
      .filter(detail => detail.iconUrl !== undefined)
      .map(
        detail => `
      <div class="detail">
        <img src="${escapeHtml(detail.iconUrl)}" alt="${escapeHtml(detail.title)}" class="detail-logo"${logoStyle(detail)}>
        ${detail.longStatus ? `<span>${detailText(detail)}</span>` : detailText(detail)}
      </div>`
      )
      .join('')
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

function selectHtmlDisplay(displayType, details, name) {
  // Pluralize name if there are multiple
  if (details?.length > 1) {
    name = name + 's'
  }
  // Select correct display based on display type
  switch (displayType) {
    case 'icon':
      return makeIconDisplay(details, name)
    case 'table':
      return makeTableDisplay(details, name)
    case 'detail':
      return makeDetailDisplay(details, name)
    case 'number':
      return makeNumberDisplay(details, name)
    default:
      return ''
  }
}

export { selectHtmlDisplay }
