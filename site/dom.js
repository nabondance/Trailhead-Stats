// Small helpers for the page. Text only ever goes through textContent.
const $ = id => document.getElementById(id)

function setAttributes(element, attributes) {
  for (const [name, value] of Object.entries(attributes)) {
    // A false, empty or missing value means no attribute.
    if (value === true) element.setAttribute(name, '')
    else if (value || value === 0) element.setAttribute(name, value)
  }
  return element
}

function el(tag, attributes = {}, ...children) {
  const element = setAttributes(document.createElement(tag), attributes)
  element.append(...children.filter(child => child !== undefined))
  return element
}

function svg(tag, attributes = {}, ...children) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag)
  setAttributes(element, attributes).append(...children)
  return element
}

function announce(message) {
  const status = $('status')
  status.textContent = message
  status.classList.add('is-shown')
  clearTimeout(announce.timer)
  announce.timer = setTimeout(() => {
    status.classList.remove('is-shown')
    status.textContent = ''
  }, 4000)
}

export { $, announce, el, svg }
