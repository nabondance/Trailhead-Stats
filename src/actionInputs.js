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
  validateSingleLineField
} from './validators.js'
import { GENERATIVE_BACKGROUNDS } from './card/backgrounds/index.js'

const COMMIT_MESSAGE_MAX_LENGTH = 256

const validDarkStyle = ['dimmed', 'dark', 'high-contrast']
const validCardBackground = ['theme', 'transparent', ...GENERATIVE_BACKGROUNDS]
const validCardFormat = ['png', 'svg']
const validCardResolution = ['standard', 'high', 'xhigh']
const validCounter = ['hidden', 'pill', 'stat', 'label']
const validCardLayout = ['full', 'compact']
const validCardStyle = ['classic', 'modern']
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

class ActionInputs {
  constructor() {
    checkRemovedInputs()
    this.trailheadUsername = core.getInput('trailhead-username', {
      required: true
    })
    this.displayFile = core.getInput('display-file', { required: false })
    this.displayType = core.getInput('display-type', { required: false })
    this.fileFormat = core.getInput('file-format', { required: false })
    this.locale = core.getInput('locale', { required: false })
    this.cardPath = core.getInput('card-path', { required: false })
    this.showSkillNumber = core.getInput('show-skill-number', {
      required: false
    })
    this.showSkillCustomColorHigh = core.getInput(
      'show-skill-custom-color-high',
      {
        required: false
      }
    )
    this.showSkillCustomColorMedium = core.getInput(
      'show-skill-custom-color-medium',
      {
        required: false
      }
    )
    this.showSkillCustomColorLow = core.getInput(
      'show-skill-custom-color-low',
      {
        required: false
      }
    )
    this.showSkillTheme = core.getInput('show-skill-theme', { required: false })
    this.commit = core.getBooleanInput('commit', { required: false })
    this.commitMessage = core.getInput('commit-message', { required: false })
    this.token = core.getInput('token', { required: false })
    // Mask it and keep it out of the environment child processes inherit.
    if (this.token) core.setSecret(this.token)
    delete process.env.INPUT_TOKEN
    this.branch = core.getInput('branch', { required: false })
    this.darkStyle = core.getInput('dark-style', { required: false })
    this.cardBackground = core.getInput('card-background', { required: false })
    this.cardGlow = core.getInput('card-glow', { required: false })
    this.cardFormat = core.getInput('card-format', { required: false })
    this.cardResolution = core.getInput('card-resolution', { required: false })
    this.cardLayout = core.getInput('card-layout', { required: false })
    this.showCounter = core.getInput('show-counter', { required: false })
    this.showCounterList = core.getInput('show-counter-list', {
      required: false
    })
    this.cardStyle = core.getInput('card-style', { required: false })
    this.showMvp = core.getInput('show-mvp', { required: false })
    this.showAgentblazer = core.getInput('show-agentblazer', {
      required: false
    })
    this.showSfdxHardis = core.getInput('show-sfdx-hardis', {
      required: false
    })
    this.showNextRank = core.getInput('show-next-rank', { required: false })
    this.showSkill = core.getInput('show-skill', { required: false })
    this.showCertification = core.getInput('show-certification', {
      required: false
    })
    this.showCertificationLatest = core.getInput('show-certification-latest', {
      required: false
    })
    this.showCertificationMaintenance = core.getInput(
      'show-certification-maintenance',
      {
        required: false
      }
    )
    this.certificationExpired = core.getInput('certification-expired', {
      required: false
    })
    this.certificationRetired = core.getInput('certification-retired', {
      required: false
    })
    this.certificationSort = core.getInput('certification-sort', {
      required: false
    })
    this.showCertificationLimit = core.getInput('show-certification-limit', {
      required: false
    })
    this.showBadge = core.getInput('show-badge', { required: false })
    this.showBadgeLatest = core.getInput('show-badge-latest', {
      required: false
    })
    this.showBadgeLimit = core.getInput('show-badge-limit', { required: false })
    this.showSuperBadge = core.getInput('show-superbadge', { required: false })
    this.showSuperBadgeLatest = core.getInput('show-superbadge-latest', {
      required: false
    })
    this.showSuperBadgeLimit = core.getInput('show-superbadge-limit', {
      required: false
    })
    this.showEventBadge = core.getInput('show-event-badge', { required: false })
    this.showEventBadgeLatest = core.getInput('show-event-badge-latest', {
      required: false
    })
    this.showEventBadgeLimit = core.getInput('show-event-badge-limit', {
      required: false
    })
    this.showStamp = core.getInput('show-stamp', { required: false })
    this.showStampLatest = core.getInput('show-stamp-latest', {
      required: false
    })
    this.showStampGroup = core.getInput('show-stamp-group', { required: false })
    this.showStampLimit = core.getInput('show-stamp-limit', { required: false })

    // Debug
    core.debug('Action inputs:', this)

    // Validate inputs
    this.validateInputs()
  }

  validateInputs() {
    try {
      // Validate inputs
      this.validateTrailheadUsername()
      this.validateDisplayFile()
      this.validateDisplayType()
      this.validateFileFormat()
      this.validateLocale()
      this.validateCardPath()
      this.validateShowSkillNumber()
      this.validateShowSkillTheme()
      this.validateShowSkillCustomColorHigh()
      this.validateShowSkillCustomColorMedium()
      this.validateShowSkillCustomColorLow()
      this.validateCommitMessage()
      this.validateToken()
      this.validateBranch()
      this.validateDarkStyle()
      this.validateCardBackground()
      this.validateCardGlow()
      this.validateCardFormat()
      this.validateCardResolution()
      this.validateCardLayout()
      this.validateShowCounter()
      this.validateShowCounterList()
      this.validateCardStyle()
      this.validateShowMvp()
      this.validateShowAgentblazer()
      this.validateShowSfdxHardis()
      this.validateShowNextRank()
      this.validateShowSkill()
      this.validateShowCertification()
      this.validateShowCertificationLatest()
      this.validateShowCertificationMaintenance()
      this.validateCertificationExpired()
      this.validateCertificationRetired()
      this.validateCertificationSort()
      this.validateShowCertificationLimit()
      this.validateShowBadge()
      this.validateShowBadgeLatest()
      this.validateShowBadgeLimit()
      this.validateShowSuperBadge()
      this.validateShowSuperBadgeLatest()
      this.validateShowSuperBadgeLimit()
      this.validateShowEventBadge()
      this.validateShowEventBadgeLatest()
      this.validateShowEventBadgeLimit()
      this.validateShowStamp()
      this.validateShowStampLatest()
      this.validateShowStampGroup()
      this.validateShowStampLimit()
    } catch (error) {
      throw new Error(`Error during inputs validation: ${error.message}`)
    }
  }

  validateTrailheadUsername() {
    validateRequiredField(this.trailheadUsername, 'trailhead-username')
    validateStringField(this.trailheadUsername, 'trailhead-username')
  }

  validateToken() {
    // Empty is allowed: the push then uses the credentials persisted by
    // actions/checkout.
    validateSecretStringField(this.token, 'token')
  }

  validateBranch() {
    // Empty keeps the branch that actions/checkout checked out.
    validateStringField(this.branch, 'branch')
    validateBranchNameField(this.branch, 'branch')
  }

  validateDisplayType() {
    validateRequiredField(this.displayType, 'display-type')
    validateStringField(this.displayType, 'display-type')

    const allowedTypes = ['text', 'card', 'output']
    if (!allowedTypes.includes(this.displayType)) {
      throw new Error(
        `Invalid display-type '${
          this.displayType
        }'. Allowed types are: ${allowedTypes.join(', ')}`
      )
    }
  }

  validateDisplayFile() {
    validateRequiredField(this.displayFile, 'display-file')
    validateStringField(this.displayFile, 'display-file')
  }

  validateFileFormat() {
    validateRequiredField(this.fileFormat, 'file-format')
    validateStringField(this.fileFormat, 'file-format')

    const allowedFormats = ['md', 'html']
    if (!allowedFormats.includes(this.fileFormat)) {
      throw new Error(
        `Invalid file-format '${
          this.fileFormat
        }'. Allowed types are: ${allowedFormats.join(', ')}`
      )
    }
  }

  validateLocale() {
    this.locale = validateOptionalLocaleField(this.locale, 'locale')
  }

  validateCardPath() {
    validateRequiredField(this.cardPath, 'card-path')
    validateStringField(this.cardPath, 'card-path')
  }

  validateShowSkillNumber() {
    const parsed = parseInt(this.showSkillNumber)
    if (!isNaN(parsed)) {
      this.showSkillNumber = parsed
    }
    validateIntegerField(this.showSkillNumber, 'show-skill-number')
  }

  validateShowSkillTheme() {
    validateStringField(this.showSkillTheme, 'show-skill-theme')
    validateStringInListField(
      this.showSkillTheme,
      'show-skill-theme',
      validSkillTheme
    )
  }

  validateShowSkillCustomColorHigh() {
    validateStringField(
      this.showSkillCustomColorHigh,
      'show-skill-custom-color-high'
    )
    this.showSkillCustomColorHigh = validateHexadecimalField(
      this.showSkillCustomColorHigh,
      'show-skill-custom-color-high'
    )
  }

  validateShowSkillCustomColorMedium() {
    validateStringField(
      this.showSkillCustomColorMedium,
      'show-skill-custom-color-medium'
    )
    this.showSkillCustomColorMedium = validateHexadecimalField(
      this.showSkillCustomColorMedium,
      'show-skill-custom-color-medium'
    )
  }

  validateShowSkillCustomColorLow() {
    validateStringField(
      this.showSkillCustomColorLow,
      'show-skill-custom-color-low'
    )
    this.showSkillCustomColorLow = validateHexadecimalField(
      this.showSkillCustomColorLow,
      'show-skill-custom-color-low'
    )
  }

  validateCommitMessage() {
    this.commitMessage = validateSingleLineField(
      this.commitMessage,
      'commit-message',
      COMMIT_MESSAGE_MAX_LENGTH
    )
  }

  validateDarkStyle() {
    validateStringField(this.darkStyle, 'dark-style')
    validateStringInListField(this.darkStyle, 'dark-style', validDarkStyle)
  }

  validateCardBackground() {
    validateStringField(this.cardBackground, 'card-background')
    validateStringInListField(
      this.cardBackground,
      'card-background',
      validCardBackground
    )
  }

  validateCardGlow() {
    validateStringField(this.cardGlow, 'card-glow')
    validateStringInListField(this.cardGlow, 'card-glow', validHiddenVisible)
  }

  validateCardFormat() {
    validateStringField(this.cardFormat, 'card-format')
    validateStringInListField(this.cardFormat, 'card-format', validCardFormat)
  }

  validateCardResolution() {
    validateStringField(this.cardResolution, 'card-resolution')
    validateStringInListField(
      this.cardResolution,
      'card-resolution',
      validCardResolution
    )
  }

  validateCardLayout() {
    validateStringField(this.cardLayout, 'card-layout')
    validateStringInListField(this.cardLayout, 'card-layout', validCardLayout)
  }

  validateShowCounter() {
    validateStringField(this.showCounter, 'show-counter')
    validateStringInListField(this.showCounter, 'show-counter', validCounter)
  }

  validateShowCounterList() {
    this.showCounterList = validateCounterListField(
      this.showCounterList,
      'show-counter-list'
    )
  }

  validateCardStyle() {
    validateStringField(this.cardStyle, 'card-style')
    validateStringInListField(this.cardStyle, 'card-style', validCardStyle)
  }

  validateShowMvp() {
    validateStringField(this.showMvp, 'show-mvp')
    validateStringInListField(this.showMvp, 'show-mvp', validHiddenVisible)
  }

  validateShowAgentblazer() {
    validateStringField(this.showAgentblazer, 'show-agentblazer')
    validateStringInListField(
      this.showAgentblazer,
      'show-agentblazer',
      validHiddenVisible
    )
  }

  validateShowSfdxHardis() {
    validateStringField(this.showSfdxHardis, 'show-sfdx-hardis')
    validateStringInListField(
      this.showSfdxHardis,
      'show-sfdx-hardis',
      validHiddenVisible
    )
  }

  validateShowNextRank() {
    validateStringField(this.showNextRank, 'show-next-rank')
    validateStringInListField(
      this.showNextRank,
      'show-next-rank',
      validHiddenVisible
    )
  }

  validateShowSkill() {
    validateStringField(this.showSkill, 'show-skill')
    validateStringInListField(this.showSkill, 'show-skill', validHiddenVisible)
  }

  validateShowCertification() {
    validateStringField(this.showCertification, 'show-certification')
    validateStringInListField(
      this.showCertification,
      'show-certification',
      validDisplayChoice
    )
  }

  validateShowCertificationLatest() {
    validateStringField(
      this.showCertificationLatest,
      'show-certification-latest'
    )
    validateStringInListField(
      this.showCertificationLatest,
      'show-certification-latest',
      validHiddenVisible
    )
  }

  validateShowCertificationMaintenance() {
    validateStringField(
      this.showCertificationMaintenance,
      'show-certification-maintenance'
    )
    validateStringInListField(
      this.showCertificationMaintenance,
      'show-certification-maintenance',
      validHiddenVisible
    )
  }

  validateCertificationExpired() {
    validateStringField(this.certificationExpired, 'certification-expired')
    validateStringInListField(
      this.certificationExpired,
      'certification-expired',
      validCertificationGroup
    )
  }

  validateCertificationRetired() {
    validateStringField(this.certificationRetired, 'certification-retired')
    validateStringInListField(
      this.certificationRetired,
      'certification-retired',
      validCertificationGroup
    )
  }

  validateCertificationSort() {
    validateStringField(this.certificationSort, 'certification-sort')
    validateStringInListField(
      this.certificationSort,
      'certification-sort',
      validCertificationSort
    )
  }

  validateShowCertificationLimit() {
    this.showCertificationLimit = validateOptionalPositiveIntegerField(
      this.showCertificationLimit,
      'show-certification-limit'
    )
  }

  validateShowBadge() {
    validateStringField(this.showBadge, 'show-badge')
    validateStringInListField(this.showBadge, 'show-badge', validDisplayChoice)
  }

  validateShowBadgeLatest() {
    validateStringField(this.showBadgeLatest, 'show-badge-latest')
    validateStringInListField(
      this.showBadgeLatest,
      'show-badge-latest',
      validHiddenVisible
    )
  }

  validateShowBadgeLimit() {
    this.showBadgeLimit = validateOptionalPositiveIntegerField(
      this.showBadgeLimit,
      'show-badge-limit'
    )
  }

  validateShowSuperBadge() {
    validateStringField(this.showSuperBadge, 'show-superbadge')
    validateStringInListField(
      this.showSuperBadge,
      'show-superbadge',
      validDisplayChoice
    )
  }

  validateShowSuperBadgeLatest() {
    validateStringField(this.showSuperBadgeLatest, 'show-superbadge-latest')
    validateStringInListField(
      this.showSuperBadgeLatest,
      'show-superbadge-latest',
      validHiddenVisible
    )
  }

  validateShowSuperBadgeLimit() {
    this.showSuperBadgeLimit = validateOptionalPositiveIntegerField(
      this.showSuperBadgeLimit,
      'show-superbadge-limit'
    )
  }

  validateShowEventBadge() {
    validateStringField(this.showEventBadge, 'show-event-badge')
    validateStringInListField(
      this.showEventBadge,
      'show-event-badge',
      validDisplayChoice
    )
  }

  validateShowEventBadgeLatest() {
    validateStringField(this.showEventBadgeLatest, 'show-event-badge-latest')
    validateStringInListField(
      this.showEventBadgeLatest,
      'show-event-badge-latest',
      validHiddenVisible
    )
  }

  validateShowEventBadgeLimit() {
    this.showEventBadgeLimit = validateOptionalPositiveIntegerField(
      this.showEventBadgeLimit,
      'show-event-badge-limit'
    )
  }

  validateShowStamp() {
    validateStringField(this.showStamp, 'show-stamp')
    validateStringInListField(this.showStamp, 'show-stamp', validDisplayChoice)
  }

  validateShowStampLatest() {
    validateStringField(this.showStampLatest, 'show-stamp-latest')
    validateStringInListField(
      this.showStampLatest,
      'show-stamp-latest',
      validHiddenVisible
    )
  }

  validateShowStampGroup() {
    validateStringField(this.showStampGroup, 'show-stamp-group')
    validateStringInListField(
      this.showStampGroup,
      'show-stamp-group',
      validStampGroup
    )
  }

  validateShowStampLimit() {
    this.showStampLimit = validateOptionalPositiveIntegerField(
      this.showStampLimit,
      'show-stamp-limit'
    )
  }
}

export { ActionInputs }
