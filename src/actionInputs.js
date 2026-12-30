import * as core from '@actions/core'
import {
  validateRequiredField,
  validateStringField,
  validateSecretStringField,
  validateIntegerField,
  validateOptionalPositiveIntegerField,
  validateOptionalLocaleField,
  validateStringInListField,
  validateCounterListField,
  validateHexadecimalField,
  validateBranchNameField,
  validateSingleLineField,
  validateUsernameField
} from './validators.js'
import { GENERATIVE_BACKGROUNDS } from './card/backgrounds/index.js'

const COMMIT_MESSAGE_MAX_LENGTH = 256

const validDisplayType = ['text', 'card', 'output']
const validFileFormat = ['md', 'html']
const validDarkStyle = ['dimmed', 'dark', 'high-contrast']
const validCardBackground = ['theme', 'transparent', ...GENERATIVE_BACKGROUNDS]
const validCardFormat = ['png', 'svg']
const validCardResolution = ['standard', 'high', 'xhigh']
const validCardLink = ['none', 'profile']
const validCounter = ['hidden', 'pill', 'stat', 'label']
const validCardLayout = ['full', 'compact']
const validCardStyle = ['modern', 'classic']
const validSkillTheme = [
  'default',
  'olympic',
  'halloween',
  'winter',
  'spring',
  'summer',
  'rank'
]
const validHiddenVisible = ['hidden', 'visible']
const validDisplayChoice = ['hidden', 'icon', 'table', 'detail', 'number']
const validStampGroup = ['none', 'category']
const validCertificationGroup = ['visible', 'dimmed', 'hidden']
const validCertificationSort = ['default', 'newest', 'oldest']

// Inputs removed in v3. The runner only warns about an unknown input and still
// passes it, so a v2 `no-commit: true` would otherwise start committing.
const REMOVED_INPUTS = {
  'no-commit': 'Use `commit: false` instead.',
  'output-only':
    'Use `display-type: output` to only set the output, or `commit: false` to update the file without committing.'
}

// Reads process.env directly: these are no longer inputs of action.yml.
function checkRemovedInputs() {
  for (const [name, replacement] of Object.entries(REMOVED_INPUTS)) {
    const value = (process.env[`INPUT_${name.toUpperCase()}`] ?? '')
      .trim()
      .toLowerCase()
    if (value === '') continue
    if (value !== 'false') {
      throw new Error(`The ${name} input was removed in v3. ${replacement}`)
    }
    core.warning(`The ${name} input was removed in v3 and can be deleted.`)
  }
}

// Values that are accepted but do not do what they look like they do. Only said
// when the input has an effect with the other values.
function warnAboutIgnoredValues(inputs, skillNumber) {
  const skills = inputs.displayType === 'card' && inputs.showSkill === 'visible'
  // The compact card has its own number of skills.
  if (
    skills &&
    inputs.cardLayout === 'full' &&
    !(/^\d+$/.test(skillNumber) && Number(skillNumber) > 0)
  ) {
    core.warning(
      `show-skill-number '${skillNumber}' is read as ${inputs.showSkillNumber}. Write a positive whole number, such as 5, or set show-skill: hidden to show no skill.`
    )
  }
  const colors = [
    inputs.showSkillCustomColorHigh,
    inputs.showSkillCustomColorMedium,
    inputs.showSkillCustomColorLow
  ].filter(Boolean).length
  if (skills && colors > 0 && colors < 3) {
    core.warning(
      "The show-skill-theme colors are used: set all three show-skill-custom-color-* inputs. In YAML an unquoted # starts a comment, so quote each color, such as '#c23934'."
    )
  }
  if (
    inputs.displayType !== 'output' &&
    inputs.fileFormat === 'md' &&
    /\.html?$/i.test(inputs.displayFile)
  ) {
    core.warning(
      `file-format md writes Markdown, which an HTML page does not read: set file-format: html for ${inputs.displayFile}.`
    )
  }
}

class ActionInputs {
  constructor() {
    checkRemovedInputs()
    this.trailheadUsername = core.getInput('trailhead-username', {
      required: true
    })
    this.displayFile = core.getInput('display-file')
    this.displayType = core.getInput('display-type')
    this.fileFormat = core.getInput('file-format')
    this.locale = core.getInput('locale')
    this.cardPath = core.getInput('card-path')
    this.showSkillNumber = core.getInput('show-skill-number')
    this.showSkillCustomColorHigh = core.getInput(
      'show-skill-custom-color-high'
    )
    this.showSkillCustomColorMedium = core.getInput(
      'show-skill-custom-color-medium'
    )
    this.showSkillCustomColorLow = core.getInput('show-skill-custom-color-low')
    this.showSkillTheme = core.getInput('show-skill-theme')
    this.commit = core.getBooleanInput('commit')
    this.commitMessage = core.getInput('commit-message')
    this.token = core.getInput('token')
    // Mask it and keep it out of the environment child processes inherit.
    if (this.token) core.setSecret(this.token)
    delete process.env.INPUT_TOKEN
    this.branch = core.getInput('branch')
    this.cardBranch = core.getInput('card-branch')
    this.darkStyle = core.getInput('dark-style')
    this.cardBackground = core.getInput('card-background')
    this.cardGlow = core.getInput('card-glow')
    this.cardFormat = core.getInput('card-format')
    this.cardResolution = core.getInput('card-resolution')
    this.cardLink = core.getInput('card-link')
    this.cardLayout = core.getInput('card-layout')
    this.showCounter = core.getInput('show-counter')
    this.showCounterList = core.getInput('show-counter-list')
    this.cardStyle = core.getInput('card-style')
    this.showMvp = core.getInput('show-mvp')
    this.showAgentblazer = core.getInput('show-agentblazer')
    this.showSfdxHardis = core.getInput('show-sfdx-hardis')
    this.showNextRank = core.getInput('show-next-rank')
    this.showSkill = core.getInput('show-skill')
    this.showCertification = core.getInput('show-certification')
    this.showCertificationLatest = core.getInput('show-certification-latest')
    this.showCertificationMaintenance = core.getInput(
      'show-certification-maintenance'
    )
    this.certificationExpired = core.getInput('certification-expired')
    this.certificationRetired = core.getInput('certification-retired')
    this.certificationSort = core.getInput('certification-sort')
    this.showCertificationLimit = core.getInput('show-certification-limit')
    this.showBadge = core.getInput('show-badge')
    this.showBadgeLatest = core.getInput('show-badge-latest')
    this.showBadgeLimit = core.getInput('show-badge-limit')
    this.showSuperBadge = core.getInput('show-superbadge')
    this.showSuperBadgeLatest = core.getInput('show-superbadge-latest')
    this.showSuperBadgeLimit = core.getInput('show-superbadge-limit')
    this.showEventBadge = core.getInput('show-event-badge')
    this.showEventBadgeLatest = core.getInput('show-event-badge-latest')
    this.showEventBadgeLimit = core.getInput('show-event-badge-limit')
    this.showStamp = core.getInput('show-stamp')
    this.showStampLatest = core.getInput('show-stamp-latest')
    this.showStampGroup = core.getInput('show-stamp-group')
    this.showStampLimit = core.getInput('show-stamp-limit')

    this.validateInputs()
  }

  // Also normalizes some values, such as the numbers and the colors.
  validateInputs() {
    try {
      validateRequiredField(this.trailheadUsername, 'trailhead-username')
      validateStringField(this.trailheadUsername, 'trailhead-username')
      this.trailheadUsername = validateUsernameField(
        this.trailheadUsername,
        'trailhead-username'
      )
      validateRequiredField(this.displayFile, 'display-file')
      validateStringField(this.displayFile, 'display-file')

      validateRequiredField(this.displayType, 'display-type')
      validateStringField(this.displayType, 'display-type')
      if (!validDisplayType.includes(this.displayType)) {
        throw new Error(
          `Invalid display-type '${this.displayType}'. Allowed types are: ${validDisplayType.join(', ')}`
        )
      }

      validateRequiredField(this.fileFormat, 'file-format')
      validateStringField(this.fileFormat, 'file-format')
      if (!validFileFormat.includes(this.fileFormat)) {
        throw new Error(
          `Invalid file-format '${this.fileFormat}'. Allowed types are: ${validFileFormat.join(', ')}`
        )
      }

      this.locale = validateOptionalLocaleField(this.locale, 'locale')
      validateRequiredField(this.cardPath, 'card-path')
      validateStringField(this.cardPath, 'card-path')

      const skillNumber = this.showSkillNumber
      const parsed = parseInt(this.showSkillNumber)
      if (!isNaN(parsed)) {
        this.showSkillNumber = parsed
      }
      validateIntegerField(this.showSkillNumber, 'show-skill-number')

      validateStringInListField(
        this.showSkillTheme,
        'show-skill-theme',
        validSkillTheme
      )
      this.showSkillCustomColorHigh = validateHexadecimalField(
        this.showSkillCustomColorHigh,
        'show-skill-custom-color-high'
      )
      this.showSkillCustomColorMedium = validateHexadecimalField(
        this.showSkillCustomColorMedium,
        'show-skill-custom-color-medium'
      )
      this.showSkillCustomColorLow = validateHexadecimalField(
        this.showSkillCustomColorLow,
        'show-skill-custom-color-low'
      )

      this.commitMessage = validateSingleLineField(
        this.commitMessage,
        'commit-message',
        COMMIT_MESSAGE_MAX_LENGTH
      )
      // Empty is allowed: the push then uses the credentials persisted by
      // actions/checkout.
      validateSecretStringField(this.token, 'token')
      // Empty keeps the branch that actions/checkout checked out.
      validateStringField(this.branch, 'branch')
      validateBranchNameField(this.branch, 'branch')
      // Empty commits the cards with the display file.
      validateStringField(this.cardBranch, 'card-branch')
      validateBranchNameField(this.cardBranch, 'card-branch')
      // It has no effect without a card or without a commit.
      if (
        this.displayType === 'card' &&
        this.commit &&
        this.cardBranch !== '' &&
        this.cardBranch === this.branch
      ) {
        throw new Error(
          'card-branch and branch must be different: the content of card-branch is replaced at each update'
        )
      }

      validateStringInListField(this.darkStyle, 'dark-style', validDarkStyle)
      validateStringInListField(
        this.cardBackground,
        'card-background',
        validCardBackground
      )
      validateStringInListField(this.cardGlow, 'card-glow', validHiddenVisible)
      validateStringInListField(this.cardFormat, 'card-format', validCardFormat)
      validateStringInListField(
        this.cardResolution,
        'card-resolution',
        validCardResolution
      )
      validateStringInListField(this.cardLink, 'card-link', validCardLink)
      validateStringInListField(this.cardLayout, 'card-layout', validCardLayout)
      validateStringInListField(this.showCounter, 'show-counter', validCounter)
      this.showCounterList = validateCounterListField(
        this.showCounterList,
        'show-counter-list'
      )
      validateStringInListField(this.cardStyle, 'card-style', validCardStyle)

      validateStringInListField(this.showMvp, 'show-mvp', validHiddenVisible)
      validateStringInListField(
        this.showAgentblazer,
        'show-agentblazer',
        validHiddenVisible
      )
      validateStringInListField(
        this.showSfdxHardis,
        'show-sfdx-hardis',
        validHiddenVisible
      )
      validateStringInListField(
        this.showNextRank,
        'show-next-rank',
        validHiddenVisible
      )
      validateStringInListField(
        this.showSkill,
        'show-skill',
        validHiddenVisible
      )

      validateStringInListField(
        this.showCertification,
        'show-certification',
        validDisplayChoice
      )
      validateStringInListField(
        this.showCertificationLatest,
        'show-certification-latest',
        validHiddenVisible
      )
      validateStringInListField(
        this.showCertificationMaintenance,
        'show-certification-maintenance',
        validHiddenVisible
      )
      validateStringInListField(
        this.certificationExpired,
        'certification-expired',
        validCertificationGroup
      )
      validateStringInListField(
        this.certificationRetired,
        'certification-retired',
        validCertificationGroup
      )
      validateStringInListField(
        this.certificationSort,
        'certification-sort',
        validCertificationSort
      )
      this.showCertificationLimit = validateOptionalPositiveIntegerField(
        this.showCertificationLimit,
        'show-certification-limit'
      )

      validateStringInListField(
        this.showBadge,
        'show-badge',
        validDisplayChoice
      )
      validateStringInListField(
        this.showBadgeLatest,
        'show-badge-latest',
        validHiddenVisible
      )
      this.showBadgeLimit = validateOptionalPositiveIntegerField(
        this.showBadgeLimit,
        'show-badge-limit'
      )

      validateStringInListField(
        this.showSuperBadge,
        'show-superbadge',
        validDisplayChoice
      )
      validateStringInListField(
        this.showSuperBadgeLatest,
        'show-superbadge-latest',
        validHiddenVisible
      )
      this.showSuperBadgeLimit = validateOptionalPositiveIntegerField(
        this.showSuperBadgeLimit,
        'show-superbadge-limit'
      )

      validateStringInListField(
        this.showEventBadge,
        'show-event-badge',
        validDisplayChoice
      )
      validateStringInListField(
        this.showEventBadgeLatest,
        'show-event-badge-latest',
        validHiddenVisible
      )
      this.showEventBadgeLimit = validateOptionalPositiveIntegerField(
        this.showEventBadgeLimit,
        'show-event-badge-limit'
      )

      validateStringInListField(
        this.showStamp,
        'show-stamp',
        validDisplayChoice
      )
      validateStringInListField(
        this.showStampLatest,
        'show-stamp-latest',
        validHiddenVisible
      )
      validateStringInListField(
        this.showStampGroup,
        'show-stamp-group',
        validStampGroup
      )
      this.showStampLimit = validateOptionalPositiveIntegerField(
        this.showStampLimit,
        'show-stamp-limit'
      )
      warnAboutIgnoredValues(this, skillNumber)
    } catch (error) {
      throw new Error(`Error during inputs validation: ${error.message}`)
    }
  }
}

export { ActionInputs }
