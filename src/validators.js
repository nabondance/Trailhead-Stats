import { COUNTERS, parseCounters } from './card/counters.js'

function validateRequiredField(field, fieldName) {
  if (field === undefined || field === null || field === '') {
    throw new Error(`${fieldName} is required.`)
  }
}

function validateStringField(field, fieldName) {
  if (typeof field !== 'string') {
    throw new Error(
      `${fieldName} must be a string, got ${typeof field}: ${field}`
    )
  }
}

// For secrets: the error never contains the value.
function validateSecretStringField(field, fieldName) {
  if (typeof field !== 'string') {
    throw new Error(`${fieldName} must be a string`)
  }
}

// The addresses of a public profile. The name is the next part.
const PROFILE_ADDRESS =
  /^(?:https?:\/\/)?(?:www\.)?(?:salesforce\.com\/trailblazer|trailblazer\.me\/id|trailhead\.salesforce\.com(?:\/[a-z]{2,3}(?:[-_][a-z\d]{2,4})?)?\/me)\/([^/?#]+)/i

// Returns the username, taken out of the address of a profile when one is given.
// Only refuses what cannot be one: the exact rule of Trailhead is unknown.
function validateUsernameField(field, fieldName) {
  let value = field.trim()
  const address = value.match(PROFILE_ADDRESS)
  if (address) {
    value = address[1]
    try {
      value = decodeURIComponent(value)
    } catch {
      // A lone `%`: kept as it is.
    }
  }
  value = value.replace(/^@/, '')
  if (
    value === '' ||
    value === 'your_trailhead_username' ||
    /[/:@\s\p{Cc}]/u.test(value)
  ) {
    throw new Error(
      `${fieldName} must be the last part of https://www.salesforce.com/trailblazer/<username>, got: ${JSON.stringify(field)}`
    )
  }
  return value
}

function validateIntegerField(field, fieldName) {
  if (!Number.isInteger(field)) {
    throw new Error(
      `${fieldName} must be an integer, got ${typeof field}: ${field}`
    )
  }
}

// Returns the number, or '' when empty. Checks the whole text: parseInt would
// read '1.5' as 1.
// `none` and an empty value both mean no limit.
function validateLimitField(field, fieldName) {
  const value = String(field).trim()
  if (value === '' || value === 'none') return ''
  if (!/^\d+$/.test(value) || Number(value) === 0) {
    throw new Error(
      `${fieldName} must be a positive integer or none, got: ${field}`
    )
  }
  return Number(value)
}

// Returns the canonical BCP 47 tag, or '' when empty.
function validateOptionalLocaleField(field, fieldName) {
  const value = String(field ?? '').trim()
  if (value === '') return ''
  let locale
  try {
    ;[locale] = Intl.getCanonicalLocales(value)
  } catch {
    // Not a well-formed tag, such as en_US: reported below.
  }
  // A well-formed tag can still name no language, and Intl would then use the
  // locale of the runner.
  if (!locale || Intl.NumberFormat.supportedLocalesOf(locale).length === 0) {
    throw new Error(
      `${fieldName} must be a known locale such as en-US, de or pt-BR, or empty, got: ${JSON.stringify(value)}`
    )
  }
  return locale
}

// Returns the names separated by commas, the default ones for an empty input.
function validateCounterListField(field, fieldName) {
  const names = parseCounters(field)
  const unknown = names.find(name => !COUNTERS.has(name))
  if (unknown !== undefined) {
    throw new Error(
      `${fieldName} must be a comma-separated list of [${[...COUNTERS.keys()].join(', ')}], got: ${JSON.stringify(unknown)}`
    )
  }
  return names.join(',')
}

function validateStringInListField(field, fieldName, validValues) {
  if (!validValues.includes(field)) {
    throw new Error(
      `${fieldName} must be one of [${validValues.join(', ')}], got: ${field}`
    )
  }
}

// Returns the color with a leading # (CSS needs it), or '' when empty.
function validateHexadecimalField(field, fieldName) {
  // Ensure field is a string
  field = String(field)

  // Return if the field is empty
  if (field.trim() === '') {
    return ''
  }

  // Add # if doesn't start with it
  if (!field.startsWith('#')) {
    field = `#${field}`
  }
  if (!/^#([A-Fa-f0-9]{6}|[A-Fa-f0-9]{3})$/.test(field)) {
    throw new Error(
      `${fieldName} must be a valid hexadecimal color, got: ${field}`
    )
  }

  return field
}

// A branch name as `git check-ref-format --branch` accepts it, and never `@`,
// so it cannot be read as an option or a revision. Empty means no branch.
function validateBranchNameField(field, fieldName) {
  if (field === '') return field
  const invalid =
    field.startsWith('-') ||
    field === 'HEAD' ||
    field === '@' ||
    field.endsWith('.') ||
    field.includes('..') ||
    field.includes('@{') ||
    // Control characters, space, and the characters git reserves.
    // eslint-disable-next-line no-control-regex -- it refuses them
    /[\x00-\x20\x7f~^:?*[\\]/.test(field) ||
    field
      .split('/')
      .some(
        part => part === '' || part.startsWith('.') || part.endsWith('.lock')
      )
  if (invalid) {
    throw new Error(
      `${fieldName} must be a valid git branch name, got: ${JSON.stringify(field)}`
    )
  }
  return field
}

// A one-line text such as a commit message: returned trimmed. Line breaks and
// other control characters are rejected rather than collapsed, so the result
// is exactly what the user wrote.
function validateSingleLineField(field, fieldName, maxLength) {
  validateStringField(field, fieldName)
  const value = field.trim()
  if (value === '') {
    throw new Error(`${fieldName} must not be empty.`)
  }
  // eslint-disable-next-line no-control-regex -- it refuses them
  if (/[\u0000-\u001f\u007f]/.test(value)) {
    throw new Error(
      `${fieldName} must be a single line, without line breaks or control characters.`
    )
  }
  if (value.length > maxLength) {
    throw new Error(
      `${fieldName} must be at most ${maxLength} characters, got ${value.length}.`
    )
  }
  return value
}

export {
  validateRequiredField,
  validateSingleLineField,
  validateStringField,
  validateSecretStringField,
  validateIntegerField,
  validateLimitField,
  validateOptionalLocaleField,
  validateStringInListField,
  validateUsernameField,
  validateCounterListField,
  validateHexadecimalField,
  validateBranchNameField
}
