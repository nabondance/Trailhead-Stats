import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest'
vi.mock('@actions/core')
import * as core from '@actions/core'

import { ActionInputs } from '../src/actionInputs.js'
import { readActionInputs } from '../scripts/agent/lib/action-yml.js'

// Do not care about console.error()
vi.spyOn(console, 'error').mockImplementation(() => {})

describe('Input Validation Tests', () => {
  let inputs
  beforeEach(() => {
    // The mocked core returns no inputs, so skip the constructor's validation
    // and set valid values below.
    vi.spyOn(ActionInputs.prototype, 'validateInputs').mockImplementationOnce(
      () => {}
    )
    inputs = new ActionInputs()
    inputs.trailheadUsername = 'validUsername'
    inputs.displayFile = 'README.md'
    inputs.displayType = 'text'
    inputs.fileFormat = 'md'
    inputs.cardPath = './images'
    inputs.showSkillNumber = 123
    inputs.showSkillTheme = 'winter'
    inputs.showSkillCustomColorHigh = '#FFFFFF'
    inputs.showSkillCustomColorMedium = '#FFFFFF'
    inputs.showSkillCustomColorLow = '#FFFFFF'
    inputs.commit = true
    inputs.token = ''
    inputs.branch = ''
    inputs.cardBranch = ''
    inputs.commitMessage = 'Update Trailhead Stats in {file}'
    inputs.darkStyle = 'dimmed'
    inputs.cardBackground = 'theme'
    inputs.cardGlow = 'hidden'
    inputs.cardFormat = 'png'
    inputs.cardResolution = 'standard'
    inputs.cardLink = 'profile'
    inputs.cardLayout = 'full'
    inputs.showCounter = 'hidden'
    inputs.showCounterList = 'badges'
    inputs.cardStyle = 'classic'
    inputs.locale = ''
    inputs.showMvp = 'visible'
    inputs.showAgentblazer = 'hidden'
    inputs.showSfdxHardis = 'hidden'
    inputs.showNextRank = 'hidden'
    inputs.showSkill = 'visible'
    inputs.showCertification = 'detail'
    inputs.showCertificationLatest = 'visible'
    inputs.showCertificationMaintenance = 'hidden'
    inputs.certificationExpired = 'visible'
    inputs.certificationRetired = 'visible'
    inputs.certificationSort = 'default'
    inputs.showCertificationLimit = ''
    inputs.showBadge = 'hidden'
    inputs.showBadgeLatest = 'visible'
    inputs.showBadgeLimit = ''
    inputs.showSuperBadge = 'icon'
    inputs.showSuperBadgeLatest = 'visible'
    inputs.showSuperBadgeLimit = ''
    inputs.showEventBadge = 'icon'
    inputs.showEventBadgeLatest = 'visible'
    inputs.showEventBadgeLimit = ''
    inputs.showStamp = 'icon'
    inputs.showStampLatest = 'visible'
    inputs.showStampGroup = 'none'
    inputs.showStampLimit = ''
  })

  // Tests for validateTrailheadUsername
  describe('validateTrailheadUsername', () => {
    it('should throw an error if username is empty', () => {
      inputs.trailheadUsername = ''

      expect(() => {
        inputs.validateInputs()
      }).toThrow('trailhead-username is required.')
    })

    it('should throw an error if username is not a string', () => {
      inputs.trailheadUsername = 123

      expect(() => {
        inputs.validateInputs()
      }).toThrow('trailhead-username must be a string, got number: 123')
    })

    it('should not throw an error for a valid username', () => {
      inputs.trailheadUsername = 'validUsername'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateDisplayType
  describe('validateDisplayType', () => {
    it('should throw an error if displayType is empty', () => {
      inputs.displayType = ''

      expect(() => {
        inputs.validateInputs()
      }).toThrow('display-type is required.')
    })

    it('should throw an error if displayType is not a string', () => {
      inputs.displayType = 123

      expect(() => {
        inputs.validateInputs()
      }).toThrow('display-type must be a string, got number: 123')
    })

    it('should throw an error if displayType is invalid', () => {
      inputs.displayType = 'invalidType'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        "Invalid display-type 'invalidType'. Allowed types are: text, card, output"
      )
    })

    it('should not throw an error for a valid displayType', () => {
      inputs.displayType = 'text'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateDisplayFile
  describe('validateDisplayFile', () => {
    it('should throw an error if displayFile is empty', () => {
      inputs.displayFile = ''

      expect(() => {
        inputs.validateInputs()
      }).toThrow('display-file is required.')
    })

    it('should throw an error if displayFile is not a string', () => {
      inputs.displayFile = 123

      expect(() => {
        inputs.validateInputs()
      }).toThrow('display-file must be a string, got number: 123')
    })

    it('should not throw an error for a valid displayFile', () => {
      inputs.displayFile = 'README.md'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateFileFormat
  describe('validateFileFormat', () => {
    it('should throw an error if fileFormat is empty', () => {
      inputs.fileFormat = ''

      expect(() => {
        inputs.validateInputs()
      }).toThrow('file-format is required.')
    })

    it('should throw an error if fileFormat is not a string', () => {
      inputs.fileFormat = 123

      expect(() => {
        inputs.validateInputs()
      }).toThrow('file-format must be a string, got number: 123')
    })

    it('should throw an error if fileFormat is invalid', () => {
      inputs.fileFormat = 'invalidFormat'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        "Invalid file-format 'invalidFormat'. Allowed types are: md, html"
      )
    })

    it('should not throw an error for a valid fileFormat', () => {
      inputs.fileFormat = 'md'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateCardPath
  describe('locale', () => {
    it.each([
      ['', ''],
      [undefined, ''],
      ['  ', ''],
      ['de', 'de'],
      [' en-us ', 'en-US'],
      ['PT-br', 'pt-BR']
    ])('stores %j as %j', (value, stored) => {
      inputs.locale = value
      inputs.validateInputs()
      expect(inputs.locale).toBe(stored)
    })

    it.each(['en_US', 'english (US)', 'x', 'zz', 'und', 'de,fr'])(
      'rejects %j',
      value => {
        inputs.locale = value
        expect(() => inputs.validateInputs()).toThrow(
          `locale must be a known locale such as en-US, de or pt-BR, or empty, got: ${JSON.stringify(value)}`
        )
      }
    )
  })

  describe('show-counter-list', () => {
    it.each([
      ['', 'badges,superbadges,certifications'],
      [undefined, 'badges,superbadges,certifications'],
      [' , ', 'badges,superbadges,certifications'],
      ['points', 'points'],
      [' FDE-Level,badges,, Badges ,points', 'fde-level,badges,points']
    ])('stores %j as %j', (value, stored) => {
      inputs.showCounterList = value
      inputs.validateInputs()
      expect(inputs.showCounterList).toBe(stored)
    })

    it('rejects an unknown name and lists the allowed ones', () => {
      inputs.showCounterList = 'badges,rank'
      expect(() => inputs.validateInputs()).toThrow(
        'show-counter-list must be a comma-separated list of [badges, superbadges, certifications, trails, points, stamps, fde-level, implementation-ready], got: "rank"'
      )
    })
  })

  describe('validateCardPath', () => {
    it('should throw an error if cardPath is empty', () => {
      inputs.cardPath = ''

      expect(() => {
        inputs.validateInputs()
      }).toThrow('card-path is required.')
    })

    it('should throw an error if cardPath is not a string', () => {
      inputs.cardPath = 123

      expect(() => {
        inputs.validateInputs()
      }).toThrow('card-path must be a string, got number: 123')
    })

    it('should not throw an error for a valid cardPath', () => {
      inputs.cardPath = './images'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowSkillNumber
  describe('validateShowSkillNumber', () => {
    it('should throw an error if showSkillNumber is not an integer', () => {
      inputs.showSkillNumber = 'notAnInteger'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill-number must be an integer, got string: notAnInteger'
      )
    })

    it('should not throw an error for a valid showSkillNumber', () => {
      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowSkillTheme
  describe('validateShowSkillTheme', () => {
    it('should throw an error if showSkillTheme is not a valid value', () => {
      inputs.showSkillTheme = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill-theme must be one of [default, olympic, halloween, winter, spring, summer, rank], got: invalidValue'
      )
    })

    it('should accept the rank theme', () => {
      inputs.showSkillTheme = 'rank'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })

    it('should not throw an error for a valid showSkillTheme', () => {
      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowSkillCustomColorLow
  describe('validateShowSkillCustomColorHigh', () => {
    it('should throw an error if showSkillCustomColorHigh is not a valid hexadecimal color', () => {
      inputs.showSkillCustomColorHigh = '#invalidColor'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill-custom-color-high must be a valid hexadecimal color, got: #invalidColor'
      )
    })

    it('should not throw an error for a valid showSkillCustomColorHigh', () => {
      inputs.showSkillCustomColorHigh = '#FFFFFF'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })

    it('should store showSkillCustomColorHigh with a leading # when given without it', () => {
      inputs.showSkillCustomColorHigh = 'FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorHigh).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorHigh unchanged when given with #', () => {
      inputs.showSkillCustomColorHigh = '#FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorHigh).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorHigh empty when not set', () => {
      inputs.showSkillCustomColorHigh = ''

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorHigh).toBe('')
    })
  })

  // Test for validateShowSkillCustomColorMedium
  describe('validateShowSkillCustomColorMedium', () => {
    it('should throw an error if showSkillCustomColorMedium is not a valid hexadecimal color', () => {
      inputs.showSkillCustomColorMedium = '#invalidColor'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill-custom-color-medium must be a valid hexadecimal color, got: #invalidColor'
      )
    })

    it('should not throw an error for a valid showSkillCustomColorMedium', () => {
      inputs.showSkillCustomColorMedium = '#FFFFFF'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })

    it('should store showSkillCustomColorMedium with a leading # when given without it', () => {
      inputs.showSkillCustomColorMedium = 'FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorMedium).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorMedium unchanged when given with #', () => {
      inputs.showSkillCustomColorMedium = '#FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorMedium).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorMedium empty when not set', () => {
      inputs.showSkillCustomColorMedium = ''

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorMedium).toBe('')
    })
  })

  // Tests for validateShowSkillCustomColorLow
  describe('validateShowSkillCustomColorLow', () => {
    it('should throw an error if showSkillCustomColorLow is not a valid hexadecimal color', () => {
      inputs.showSkillCustomColorLow = '#invalidColor'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill-custom-color-low must be a valid hexadecimal color, got: #invalidColor'
      )
    })

    it('should not throw an error for a valid showSkillCustomColorLow', () => {
      inputs.showSkillCustomColorLow = '#FFFFFF'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })

    it('should store showSkillCustomColorLow with a leading # when given without it', () => {
      inputs.showSkillCustomColorLow = 'FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorLow).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorLow unchanged when given with #', () => {
      inputs.showSkillCustomColorLow = '#FF0000'

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorLow).toBe('#FF0000')
    })

    it('should keep showSkillCustomColorLow empty when not set', () => {
      inputs.showSkillCustomColorLow = ''

      inputs.validateInputs()

      expect(inputs.showSkillCustomColorLow).toBe('')
    })
  })

  describe('validateCommitMessage', () => {
    it('keeps the default message', () => {
      inputs.validateInputs()
      expect(inputs.commitMessage).toBe('Update Trailhead Stats in {file}')
    })

    it('trims the message', () => {
      inputs.commitMessage = '  chore: stats  '
      inputs.validateInputs()
      expect(inputs.commitMessage).toBe('chore: stats')
    })

    it.each(['', '   '])('rejects an empty message (%j)', message => {
      inputs.commitMessage = message
      expect(() => inputs.validateInputs()).toThrow(
        'commit-message must not be empty.'
      )
    })

    it.each(['one\ntwo', 'one\r\ntwo', 'one\rtwo', 'tab\there', 'nul\u0000'])(
      'rejects a multi-line or control character message (%j)',
      message => {
        inputs.commitMessage = message
        expect(() => inputs.validateInputs()).toThrow(
          'commit-message must be a single line'
        )
      }
    )

    it('accepts 256 characters and rejects 257', () => {
      inputs.commitMessage = 'a'.repeat(256)
      expect(() => inputs.validateInputs()).not.toThrow()
      inputs.commitMessage = 'a'.repeat(257)
      expect(() => inputs.validateInputs()).toThrow(
        'commit-message must be at most 256 characters, got 257.'
      )
    })

    it.each([
      '--amend',
      '-m x',
      `it's "quoted"`,
      '$(touch pwned)',
      '`touch pwned`',
      '; rm -rf / #'
    ])('accepts an injection-shaped message as plain text (%s)', message => {
      inputs.commitMessage = message
      inputs.validateInputs()
      expect(inputs.commitMessage).toBe(message)
    })
  })

  // Tests for darkStyle
  describe('validateDarkStyle', () => {
    it('should throw an error if darkStyle is not a valid value', () => {
      inputs.darkStyle = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'dark-style must be one of [dimmed, dark, high-contrast], got: invalidValue'
      )
    })

    it('should not throw an error for a valid darkStyle', () => {
      inputs.darkStyle = 'dimmed'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for cardBackground
  describe('validateCardBackground', () => {
    it.each(['', 'none', 'Transparent', 'red;} body {display: none'])(
      'should throw an error for %j',
      value => {
        inputs.cardBackground = value

        expect(() => {
          inputs.validateInputs()
        }).toThrow(
          `card-background must be one of [theme, transparent, topographic, mountains, night-sky], got: ${value}`
        )
      }
    )

    it('should throw an error if cardBackground is not a string', () => {
      inputs.cardBackground = undefined

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'card-background must be one of [theme, transparent, topographic, mountains, night-sky], got: undefined'
      )
    })

    it.each(['theme', 'transparent', 'topographic', 'mountains', 'night-sky'])(
      'should accept %s',
      value => {
        inputs.cardBackground = value

        expect(() => {
          inputs.validateInputs()
        }).not.toThrow()
      }
    )

    it('should be checked with the other inputs', () => {
      inputs.cardBackground = 'none'

      expect(() => {
        inputs.validateInputs()
      }).toThrow('card-background must be one of')
    })
  })

  // Tests for the optional parts of the header
  describe.each([
    ['show-mvp', 'showMvp', 'visible'],
    ['show-agentblazer', 'showAgentblazer'],
    ['show-sfdx-hardis', 'showSfdxHardis'],
    ['show-next-rank', 'showNextRank']
  ])('%s', (name, field, byDefault = 'hidden') => {
    it.each(['hidden', 'visible'])('accepts %s', value => {
      inputs[field] = value

      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it.each(['invalidValue', '', 'icon'])('rejects "%s"', value => {
      inputs[field] = value
      const message = `${name} must be one of [hidden, visible], got: ${value}`

      expect(() => inputs.validateInputs()).toThrow(message)
      expect(() => inputs.validateInputs()).toThrow(
        `Error during inputs validation: ${message}`
      )
    })

    it(`is ${byDefault} by default`, () => {
      expect(readActionInputs().get(name).default).toBe(byDefault)
    })
  })

  // Tests for validateShowSkill
  describe('validateShowSkill', () => {
    it('should throw an error if show-skill is not a valid value', () => {
      inputs.showSkill = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-skill must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-skill', () => {
      inputs.showSkill = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowCertification
  describe('validateShowCertification', () => {
    it('should throw an error if show-certification is not a valid value', () => {
      inputs.showCertification = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-certification must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-certification', () => {
      inputs.showCertification = 'detail'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowCertificationLatest
  describe('validateShowCertificationLatest', () => {
    it('should throw an error if show-certification-latest is not a valid value', () => {
      inputs.showCertificationLatest = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-certification-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-certification-latest', () => {
      inputs.showCertificationLatest = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  describe.each([
    [
      'show-certification-maintenance',
      'showCertificationMaintenance',
      ['hidden', 'visible']
    ],
    [
      'certification-expired',
      'certificationExpired',
      ['visible', 'dimmed', 'hidden']
    ],
    [
      'certification-retired',
      'certificationRetired',
      ['visible', 'dimmed', 'hidden']
    ],
    [
      'certification-sort',
      'certificationSort',
      ['default', 'newest', 'oldest']
    ],
    ['card-glow', 'cardGlow', ['hidden', 'visible']],
    ['card-format', 'cardFormat', ['png', 'svg']],
    [
      'card-resolution',
      'cardResolution',
      ['standard', 'high', 'xhigh'],
      'high'
    ],
    ['card-link', 'cardLink', ['none', 'profile'], 'profile'],
    ['show-counter', 'showCounter', ['hidden', 'pill', 'stat', 'label']],
    ['card-style', 'cardStyle', ['modern', 'classic']],
    ['card-layout', 'cardLayout', ['full', 'compact']]
  ])('%s', (name, field, values, byDefault = values[0]) => {
    it.each(values)('accepts %s', value => {
      inputs[field] = value
      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it.each(['', 'invalidValue', values[1].toUpperCase()])(
      'rejects "%s"',
      value => {
        inputs[field] = value
        expect(() => inputs.validateInputs()).toThrow(
          `Error during inputs validation: ${name} must be one of [${values.join(', ')}], got: ${value}`
        )
      }
    )

    it('is read from its input and has the expected default', () => {
      const spec = readActionInputs().get(name)
      expect(spec.default).toBe(byDefault)
      core.getInput.mockImplementation(input =>
        input === name ? values[1] : ''
      )
      vi.spyOn(ActionInputs.prototype, 'validateInputs').mockImplementationOnce(
        () => {}
      )
      expect(new ActionInputs()[field]).toBe(values[1])
      core.getInput.mockReset()
    })
  })

  // Tests for validateShowBadge
  describe('validateShowBadge', () => {
    it('should throw an error if show-badge is not a valid value', () => {
      inputs.showBadge = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-badge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-badge', () => {
      inputs.showBadge = 'number'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowBadgeLatest
  describe('validateShowBadgeLatest', () => {
    it('should throw an error if show-badge-latest is not a valid value', () => {
      inputs.showBadgeLatest = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-badge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-badge-latest', () => {
      inputs.showBadgeLatest = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowSuperBadge
  describe('validateShowSuperBadge', () => {
    it('should throw an error if show-superbadge is not a valid value', () => {
      inputs.showSuperBadge = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-superbadge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-superbadge', () => {
      inputs.showSuperBadge = 'icon'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowSuperBadgeLatest
  describe('validateShowSuperBadgeLatest', () => {
    it('should throw an error if show-superbadge-latest is not a valid value', () => {
      inputs.showSuperBadgeLatest = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-superbadge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-superbadge-latest', () => {
      inputs.showSuperBadgeLatest = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowEventBadge
  describe('validateShowEventBadge', () => {
    it('should throw an error if show-event-badge is not a valid value', () => {
      inputs.showEventBadge = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-event-badge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-event-badge', () => {
      inputs.showEventBadge = 'icon'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowEventBadgeLatest
  describe('validateShowEventBadgeLatest', () => {
    it('should throw an error if show-event-badge-latest is not a valid value', () => {
      inputs.showEventBadgeLatest = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-event-badge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-event-badge-latest', () => {
      inputs.showEventBadgeLatest = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowStamp
  describe('validateShowStamp', () => {
    it('should throw an error if show-stamp is not a valid value', () => {
      inputs.showStamp = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-stamp must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-stamp', () => {
      inputs.showStamp = 'icon'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowStampLatest
  describe('validateShowStampLatest', () => {
    it('should throw an error if show-stamp-latest is not a valid value', () => {
      inputs.showStampLatest = 'invalidValue'

      expect(() => {
        inputs.validateInputs()
      }).toThrow(
        'show-stamp-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should not throw an error for a valid show-stamp-latest', () => {
      inputs.showStampLatest = 'visible'

      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Tests for validateShowStampGroup
  describe('validateShowStampGroup', () => {
    it.each(['invalidValue', 'Category', ''])(
      'should throw an error for show-stamp-group: "%s"',
      value => {
        inputs.showStampGroup = value

        expect(() => inputs.validateInputs()).toThrow(
          `Error during inputs validation: show-stamp-group must be one of [none, category], got: ${value}`
        )
      }
    )

    it.each(['none', 'category'])(
      'should not throw an error for show-stamp-group: %s',
      value => {
        inputs.showStampGroup = value

        expect(() => inputs.validateInputs()).not.toThrow()
      }
    )
  })

  describe.each([
    ['show-certification-limit', 'showCertificationLimit', 'none'],
    ['show-badge-limit', 'showBadgeLimit', '11'],
    ['show-superbadge-limit', 'showSuperBadgeLimit', '11'],
    ['show-event-badge-limit', 'showEventBadgeLimit', '11'],
    ['show-stamp-limit', 'showStampLimit', '7']
  ])('%s', (name, field, initial) => {
    it.each([
      ['', ''],
      ['none', ''],
      ['1', 1],
      ['12', 12]
    ])('reads "%s"', (value, expected) => {
      inputs[field] = value
      inputs.validateInputs()
      expect(inputs[field]).toBe(expected)
    })

    it.each(['0', '-1', '1.5', '1O', 'ten', '<b>2</b>'])(
      'rejects "%s"',
      value => {
        inputs[field] = value
        expect(() => inputs.validateInputs()).toThrow(
          `Error during inputs validation: ${name} must be a positive integer or none, got: ${value}`
        )
      }
    )

    it(`is read from its input, ${initial} by default`, () => {
      expect(readActionInputs().get(name).default).toBe(initial)
      core.getInput.mockImplementation(input => (input === name ? '3' : ''))
      vi.spyOn(ActionInputs.prototype, 'validateInputs').mockImplementationOnce(
        () => {}
      )
      expect(new ActionInputs()[field]).toBe('3')
      core.getInput.mockReset()
    })
  })

  describe('validateToken', () => {
    it('accepts an empty token', () => {
      inputs.token = ''
      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it('masks the token and removes it from the environment', () => {
      process.env.INPUT_TOKEN = 'ghs_input'
      core.getInput.mockImplementation(name =>
        name === 'token' ? 'ghs_input' : ''
      )
      vi.spyOn(ActionInputs.prototype, 'validateInputs').mockImplementationOnce(
        () => {}
      )

      const read = new ActionInputs()

      expect(read.token).toBe('ghs_input')
      expect(core.setSecret).toHaveBeenCalledWith('ghs_input')
      expect(process.env.INPUT_TOKEN).toBeUndefined()
      core.getInput.mockReset()
    })

    it('rejects a non-string token', () => {
      inputs.token = 123
      expect(() => inputs.validateInputs()).toThrow('token must be a string')
      expect(() => inputs.validateInputs()).not.toThrow('123')
    })
  })

  describe('validateBranch', () => {
    it('accepts an empty branch, meaning the checked out one', () => {
      inputs.branch = ''
      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it('accepts a branch name', () => {
      inputs.branch = 'gh-pages'
      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it.each(['--force', 'a b', 'a..b', '@{-1}', 'HEAD'])(
      'rejects %j',
      branch => {
        inputs.branch = branch
        expect(() => inputs.validateInputs()).toThrow(
          'branch must be a valid git branch name'
        )
      }
    )
  })

  describe('validateCardBranch', () => {
    it.each(['', 'trailhead-stats', 'cards/trailhead'])('accepts %j', name => {
      inputs.cardBranch = name
      expect(() => inputs.validateInputs()).not.toThrow()
    })

    it.each(['--force', 'a b', 'HEAD'])('rejects %j', name => {
      inputs.cardBranch = name
      expect(() => inputs.validateInputs()).toThrow(
        'card-branch must be a valid git branch name'
      )
    })

    it('rejects the branch that gets the display file', () => {
      inputs.branch = 'stats'
      inputs.cardBranch = 'stats'
      inputs.displayType = 'card'
      expect(() => inputs.validateInputs()).toThrow(
        'card-branch and branch must be different'
      )
      // Without a commit, or without a card, card-branch does nothing.
      inputs.commit = false
      expect(() => inputs.validateInputs()).not.toThrow()
      inputs.commit = true
      inputs.displayType = 'text'
      expect(() => inputs.validateInputs()).not.toThrow()
    })
  })

  // Test for validateAllInputs with valid inputs
  describe('validateAllInputs with valid inputs', () => {
    it('should not throw an error for valid inputs', () => {
      expect(() => {
        inputs.validateInputs()
      }).not.toThrow()
    })
  })

  // Test for validateAllInputs with invalid inputs
  describe('validateAllInputs error handling', () => {
    it('should throw from the constructor so the run stops', () => {
      core.getInput.mockImplementation(() => '')
      expect(() => new ActionInputs()).toThrow(
        'Error during inputs validation: trailhead-username is required.'
      )
    })

    it('should throw for invalid username', () => {
      inputs.trailheadUsername = ''

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: trailhead-username is required.'
      )
    })

    it('should throw for invalid displayType', () => {
      inputs.displayType = 'invalidType'

      expect(() => inputs.validateInputs()).toThrow(
        "Error during inputs validation: Invalid display-type 'invalidType'. Allowed types are: text, card, output"
      )
    })

    it('should throw for invalid displayFile', () => {
      inputs.displayFile = 123

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: display-file must be a string, got number: 123'
      )
    })

    it('should throw for invalid fileFormat', () => {
      inputs.fileFormat = 'invalidFormat'

      expect(() => inputs.validateInputs()).toThrow(
        "Error during inputs validation: Invalid file-format 'invalidFormat'. Allowed types are: md, html"
      )
    })

    it('should throw for invalid cardPath', () => {
      inputs.cardPath = 123

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: card-path must be a string, got number: 123'
      )
    })

    it('should throw for a multi-line commit-message', () => {
      inputs.commitMessage = 'one\ntwo'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: commit-message must be a single line'
      )
    })

    it('should throw for invalid show-skill', () => {
      inputs.showSkill = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-skill must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should throw for invalid show-certification', () => {
      inputs.showCertification = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-certification must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should throw for invalid show-certification-latest', () => {
      inputs.showCertificationLatest = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-certification-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should throw for invalid show-badge', () => {
      inputs.showBadge = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-badge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should throw for invalid show-badge-latest', () => {
      inputs.showBadgeLatest = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-badge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should throw for invalid show-superbadge', () => {
      inputs.showSuperBadge = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-superbadge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should throw for invalid show-superbadge-latest', () => {
      inputs.showSuperBadgeLatest = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-superbadge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should throw for invalid show-event-badge', () => {
      inputs.showEventBadge = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-event-badge must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should throw for invalid show-event-badge-latest', () => {
      inputs.showEventBadgeLatest = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-event-badge-latest must be one of [hidden, visible], got: invalidValue'
      )
    })

    it('should throw for invalid show-stamp', () => {
      inputs.showStamp = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-stamp must be one of [hidden, icon, table, detail, number], got: invalidValue'
      )
    })

    it('should throw for invalid show-stamp-latest', () => {
      inputs.showStampLatest = 'invalidValue'

      expect(() => inputs.validateInputs()).toThrow(
        'Error during inputs validation: show-stamp-latest must be one of [hidden, visible], got: invalidValue'
      )
    })
  })
})

const actual = await vi.importActual('@actions/core')

describe('commit and removed inputs', () => {
  const REMOVED = ['INPUT_NO-COMMIT', 'INPUT_OUTPUT-ONLY']
  const NAMES = ['INPUT_TRAILHEAD-USERNAME', 'INPUT_COMMIT', ...REMOVED]
  const saved = Object.fromEntries(NAMES.map(name => [name, process.env[name]]))
  const defaults = Object.fromEntries(
    [...readActionInputs()].map(([name, spec]) => [name, spec.default])
  )
  const values = { ...defaults, 'trailhead-username': 'thUsername' }

  beforeEach(() => {
    vi.clearAllMocks()
    for (const name of NAMES) delete process.env[name]
    core.getInput.mockImplementation(name => values[name] ?? '')
    core.getBooleanInput.mockImplementation(actual.getBooleanInput)
    process.env.INPUT_COMMIT = defaults.commit
  })

  afterAll(() => {
    for (const name of NAMES) {
      if (saved[name] === undefined) delete process.env[name]
      else process.env[name] = saved[name]
    }
  })

  it.each([
    ['true', true],
    ['TRUE', true],
    ['false', false],
    ['False', false]
  ])('reads commit: %s as a boolean', (value, expected) => {
    process.env.INPUT_COMMIT = value
    expect(new ActionInputs().commit).toBe(expected)
  })

  it.each(['yes', '0', ''])('rejects commit: "%s"', value => {
    process.env.INPUT_COMMIT = value
    expect(() => new ActionInputs()).toThrow('commit')
  })

  it('fails clearly without a username', () => {
    core.getInput.mockImplementation(actual.getInput)
    expect(() => new ActionInputs()).toThrow(
      'Input required and not supplied: trailhead-username'
    )
  })

  it.each([
    ['INPUT_NO-COMMIT', 'true', 'Use `commit: false` instead.'],
    ['INPUT_NO-COMMIT', ' TRUE ', 'Use `commit: false` instead.'],
    ['INPUT_NO-COMMIT', 'yes', 'Use `commit: false` instead.'],
    ['INPUT_OUTPUT-ONLY', 'true', 'Use `display-type: output`']
  ])('refuses the removed %s: "%s"', (name, value, replacement) => {
    process.env[name] = value
    expect(() => new ActionInputs()).toThrow(replacement)
    expect(core.getInput).not.toHaveBeenCalled()
  })

  it.each(REMOVED)('only warns about %s: false', name => {
    process.env[name] = ' False '
    expect(() => new ActionInputs()).not.toThrow()
    expect(core.warning).toHaveBeenCalledWith(
      expect.stringContaining('was removed in v3 and can be deleted')
    )
  })

  it('says nothing when the removed inputs are unset or empty', () => {
    process.env['INPUT_NO-COMMIT'] = ''
    new ActionInputs()
    expect(core.warning).not.toHaveBeenCalled()
  })
})

describe('values that do nothing', () => {
  const run = values => {
    vi.mocked(core.getInput).mockImplementation(name => {
      return values[name] ?? readActionInputs().get(name).default
    })
    vi.mocked(core.getBooleanInput).mockReturnValue(true)
    return new ActionInputs()
  }
  const card = values =>
    run({ 'trailhead-username': 'jane', 'display-type': 'card', ...values })

  beforeEach(() => vi.clearAllMocks())
  afterAll(() => vi.mocked(core.getInput).mockReset())

  it('says nothing with the defaults', () => {
    card({})
    expect(core.warning).not.toHaveBeenCalled()
  })

  it('keeps the username of a profile address', () => {
    const inputs = card({ 'trailhead-username': 'trailblazer.me/id/jane' })
    expect(inputs.trailheadUsername).toBe('jane')
  })

  it.each([
    ['0', 0],
    ['-1', -1],
    ['1e3', 1],
    ['5abc', 5],
    ['1.9', 1]
  ])('reads show-skill-number %s as %i and says so', (value, number) => {
    expect(card({ 'show-skill-number': value }).showSkillNumber).toBe(number)
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(
        `show-skill-number '${value}' is read as ${number}.`
      )
    )
  })

  it.each([
    { 'display-type': 'text' },
    { 'display-type': 'output' },
    { 'show-skill': 'hidden' },
    { 'card-layout': 'compact' }
  ])('does not warn about the skill number with %j', values => {
    card({ 'show-skill-number': '0', ...values })
    expect(core.warning).not.toHaveBeenCalled()
  })

  const HIGH = { 'show-skill-custom-color-high': '#c23934' }
  const MEDIUM = { 'show-skill-custom-color-medium': '#c23934' }
  const LOW = { 'show-skill-custom-color-low': '#c23934' }

  it.each([HIGH, { ...MEDIUM, ...LOW }])(
    'warns about the colors %j',
    values => {
      card(values)
      expect(core.warning).toHaveBeenCalledExactlyOnceWith(
        expect.stringContaining('set all three show-skill-custom-color-*')
      )
    }
  )

  it('warns about the colors on the compact card', () => {
    card({ ...HIGH, 'card-layout': 'compact' })
    expect(core.warning).toHaveBeenCalledOnce()
  })

  it.each([
    { ...HIGH, ...MEDIUM, ...LOW },
    { ...HIGH, 'display-type': 'text' },
    { ...HIGH, 'display-type': 'output' },
    { ...HIGH, 'show-skill': 'hidden' }
  ])('does not warn about the colors with %j', values => {
    card(values)
    expect(core.warning).not.toHaveBeenCalled()
  })

  it.each([
    ['index.html', 'card'],
    ['docs/PROFILE.HTM', 'text']
  ])('warns about Markdown in %s with %s', (file, type) => {
    card({ 'display-file': file, 'display-type': type })
    expect(core.warning).toHaveBeenCalledExactlyOnceWith(
      expect.stringContaining(`set file-format: html for ${file}.`)
    )
  })

  it.each([
    { 'display-file': 'index.html', 'file-format': 'html' },
    { 'display-file': 'index.html', 'display-type': 'output' },
    { 'display-file': 'html.md' }
  ])('does not warn about the file format with %j', values => {
    card(values)
    expect(core.warning).not.toHaveBeenCalled()
  })
})
