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

function validateIntegerField(field, fieldName) {
  if (!Number.isInteger(field)) {
    throw new Error(
      `${fieldName} must be an integer, got ${typeof field}: ${field}`
    )
  }
}

function validateBooleanField(field, fieldName) {
  if (field === 'true') {
    field = true
  } else if (field === 'false') {
    field = false
  }

  if (typeof field !== 'boolean') {
    throw new Error(
      `${fieldName} must be a boolean, got ${typeof field}: ${field}`
    )
  }

  return field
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

module.exports = {
  validateRequiredField,
  validateStringField,
  validateSecretStringField,
  validateIntegerField,
  validateBooleanField,
  validateStringInListField,
  validateHexadecimalField,
  validateBranchNameField
}
