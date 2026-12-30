import { describe, expect, it } from 'vitest'
import { execFileSync } from 'child_process'
import os from 'os'
import * as validators from '../src/validators.js'

describe('Validators', () => {
  describe('validateRequiredField', () => {
    it('should not throw an error for valid input', () => {
      expect(() =>
        validators.validateRequiredField('test', 'Test Field')
      ).not.toThrow()
    })

    it('should throw an error for undefined input', () => {
      expect(() =>
        validators.validateRequiredField(undefined, 'Test Field')
      ).toThrow('Test Field is required.')
    })

    it('should throw an error for null input', () => {
      expect(() =>
        validators.validateRequiredField(null, 'Test Field')
      ).toThrow('Test Field is required.')
    })

    it('should throw an error for empty string input', () => {
      expect(() => validators.validateRequiredField('', 'Test Field')).toThrow(
        'Test Field is required.'
      )
    })
  })

  describe('validateStringField', () => {
    it('should not throw an error for valid string input', () => {
      expect(() =>
        validators.validateStringField('test', 'Test Field')
      ).not.toThrow()
    })

    it('should throw an error for non-string input (number)', () => {
      expect(() => validators.validateStringField(123, 'Test Field')).toThrow(
        'Test Field must be a string, got number: 123'
      )
    })

    it('should throw an error for non-string input (boolean)', () => {
      expect(() => validators.validateStringField(true, 'Test Field')).toThrow(
        'Test Field must be a string, got boolean: true'
      )
    })

    it('should throw an error for non-string input (object)', () => {
      expect(() => validators.validateStringField({}, 'Test Field')).toThrow(
        'Test Field must be a string, got object: [object Object]'
      )
    })
  })

  describe('validateIntegerField', () => {
    it('should not throw an error for valid integer input', () => {
      expect(() =>
        validators.validateIntegerField(123, 'Test Field')
      ).not.toThrow()
    })

    it('should throw an error for non-integer input (string)', () => {
      expect(() =>
        validators.validateIntegerField('notAnInteger', 'Test Field')
      ).toThrow('Test Field must be an integer, got string: notAnInteger')
    })

    it('should throw an error for non-integer input (boolean)', () => {
      expect(() => validators.validateIntegerField(true, 'Test Field')).toThrow(
        'Test Field must be an integer, got boolean: true'
      )
    })

    it('should throw an error for non-integer input (object)', () => {
      expect(() => validators.validateIntegerField({}, 'Test Field')).toThrow(
        'Test Field must be an integer, got object: [object Object]'
      )
    })
  })

  describe('validateStringInListField', () => {
    const validValues = ['valid1', 'valid2']
    it('should not throw an error for valid string input', () => {
      expect(() =>
        validators.validateStringInListField(
          'valid1',
          'Test Field',
          validValues
        )
      ).not.toThrow()
    })

    it('should throw an error for invalid string "invalidValue"', () => {
      expect(() =>
        validators.validateStringInListField(
          'invalidValue',
          'Test Field',
          validValues
        )
      ).toThrow('Test Field must be one of [valid1, valid2], got: invalidValue')
    })

    it('should throw an error for invalid string "id1"', () => {
      expect(() =>
        validators.validateStringInListField('id1', 'Test Field', validValues)
      ).toThrow('Test Field must be one of [valid1, valid2], got: id1')
    })

    it('should throw an error for non-string input (number)', () => {
      expect(() =>
        validators.validateStringInListField(123, 'Test Field', validValues)
      ).toThrow('Test Field must be one of [valid1, valid2], got: 123')
    })

    it('should throw an error for non-string input (boolean)', () => {
      expect(() =>
        validators.validateStringInListField(true, 'Test Field', validValues)
      ).toThrow('Test Field must be one of [valid1, valid2], got: true')
    })

    it('should throw an error for non-string input (object)', () => {
      expect(() =>
        validators.validateStringInListField({}, 'Test Field', validValues)
      ).toThrow(
        'Test Field must be one of [valid1, valid2], got: [object Object]'
      )
    })
  })

  describe('validateHexadecimalField', () => {
    it('should not throw an error for valid hexadecimal input', () => {
      expect(() =>
        validators.validateHexadecimalField('#FFFFFF', 'Test Field')
      ).not.toThrow()
    })

    it('should not throw an error for valid shorthand hexadecimal input', () => {
      expect(() =>
        validators.validateHexadecimalField('#FFF', 'Test Field')
      ).not.toThrow()
    })

    it('should not throw an error if the input is empty', () => {
      expect(() =>
        validators.validateHexadecimalField('', 'Test Field')
      ).not.toThrow()
    })

    it('should add # if the input does not start with it', () => {
      expect(validators.validateHexadecimalField('FFFFFF', 'Test Field')).toBe(
        '#FFFFFF'
      )
    })

    it('should add # to a shorthand input without it', () => {
      expect(validators.validateHexadecimalField('abc', 'Test Field')).toBe(
        '#abc'
      )
    })

    it('should return the input unchanged if it starts with #', () => {
      expect(validators.validateHexadecimalField('#FF0000', 'Test Field')).toBe(
        '#FF0000'
      )
    })

    it('should return an empty string for an empty input', () => {
      expect(validators.validateHexadecimalField('', 'Test Field')).toBe('')
    })

    it('should throw an error for invalid hexadecimal input (too long)', () => {
      expect(() =>
        validators.validateHexadecimalField('#FFFFFFF', 'Test Field')
      ).toThrow('Test Field must be a valid hexadecimal color, got: #FFFFFFF')
    })

    it('should throw an error for invalid hexadecimal input (too short)', () => {
      expect(() =>
        validators.validateHexadecimalField('#FF', 'Test Field')
      ).toThrow('Test Field must be a valid hexadecimal color, got: #FF')
    })

    it('should throw an error for invalid hexadecimal input (invalid characters)', () => {
      expect(() =>
        validators.validateHexadecimalField('#FFFGGG', 'Test Field')
      ).toThrow('Test Field must be a valid hexadecimal color, got: #FFFGGG')
    })

    it('should throw an error for non-string input (number)', () => {
      expect(() =>
        validators.validateHexadecimalField(7, 'Test Field')
      ).toThrow('Test Field must be a valid hexadecimal color, got: #7')
    })

    it('should throw an error for non-string input (boolean)', () => {
      expect(() =>
        validators.validateHexadecimalField(true, 'Test Field')
      ).toThrow('Test Field must be a valid hexadecimal color, got: #true')
    })

    it('should throw an error for non-string input (object)', () => {
      expect(() =>
        validators.validateHexadecimalField({}, 'Test Field')
      ).toThrow(
        'Test Field must be a valid hexadecimal color, got: #[object Object]'
      )
    })
  })

  describe('validateBranchNameField', () => {
    const valid = [
      'gh-pages',
      'profile',
      'feature/stats',
      'a/-b',
      'a@b',
      'a{b',
      'v3.0',
      'é'
    ]
    const invalid = [
      '-x',
      '--force',
      'HEAD',
      'a b',
      ' a',
      'a..b',
      'a@{b',
      '@{-1}',
      'a/',
      '/a',
      'a//b',
      '.a',
      'a/.b',
      'a.lock',
      'a/b.lock/c',
      'a.',
      'a\\b',
      'a~b',
      'a^b',
      'a:b',
      'a?b',
      'a*b',
      'a[b',
      'a\tb',
      'a\nb',
      'a\u007fb'
    ]

    it('accepts an empty value, meaning no branch', () => {
      expect(validators.validateBranchNameField('', 'branch')).toBe('')
    })

    it.each(valid)('accepts %j', name => {
      expect(validators.validateBranchNameField(name, 'branch')).toBe(name)
    })

    it.each([...invalid, '@'])('rejects %j', name => {
      expect(() => validators.validateBranchNameField(name, 'branch')).toThrow(
        `branch must be a valid git branch name, got: ${JSON.stringify(name)}`
      )
    })

    // Same verdict as git itself, which also accepts `@`: it is rejected here
    // because git reads it as HEAD in a revision.
    it.each([...valid, ...invalid])('agrees with git on %j', name => {
      let gitAccepts = true
      try {
        execFileSync('git', ['check-ref-format', '--branch', name], {
          cwd: os.tmpdir(),
          stdio: 'ignore'
        })
      } catch {
        gitAccepts = false
      }
      expect(gitAccepts).toBe(valid.includes(name))
    })
  })

  describe('validateSingleLineField', () => {
    it('returns the trimmed value', () => {
      expect(
        validators.validateSingleLineField(' msg ', 'Test Field', 10)
      ).toBe('msg')
    })

    it('rejects a non-string value', () => {
      expect(() =>
        validators.validateSingleLineField(1, 'Test Field', 10)
      ).toThrow('Test Field must be a string')
    })

    it('rejects an empty value after trim', () => {
      expect(() =>
        validators.validateSingleLineField(' \n ', 'Test Field', 10)
      ).toThrow('Test Field must not be empty.')
    })

    it('rejects a line break inside the value', () => {
      expect(() =>
        validators.validateSingleLineField('a\nb', 'Test Field', 10)
      ).toThrow('Test Field must be a single line')
    })

    it('rejects a value over the max length', () => {
      expect(() =>
        validators.validateSingleLineField('abcd', 'Test Field', 3)
      ).toThrow('Test Field must be at most 3 characters, got 4.')
    })
  })

  describe('validateUsernameField', () => {
    const read = value =>
      validators.validateUsernameField(value, 'trailhead-username')

    it.each([
      'https://www.salesforce.com/trailblazer/jane',
      'http://salesforce.com/trailblazer/jane/',
      'www.salesforce.com/trailblazer/jane?lang=fr',
      'trailblazer.me/id/jane#skills',
      'HTTPS://WWW.TRAILBLAZER.ME/id/jane',
      'https://trailhead.salesforce.com/me/jane',
      'trailhead.salesforce.com/fr/me/jane/',
      'https://trailhead.salesforce.com/pt-BR/me/jane?x=1',
      ' jane ',
      '@jane'
    ])('reads jane from %j', value => {
      expect(read(value)).toBe('jane')
    })

    it.each([
      ['jane.doe_2-x', 'jane.doe_2-x'],
      ['rené', 'rené'],
      ['trailblazer.me/id/ren%C3%A9', 'rené'],
      ['trailblazer.me/id/100%', '100%']
    ])('keeps %j', (value, name) => {
      expect(read(value)).toBe(name)
    })

    it.each([
      '',
      '@',
      'jane/',
      'jane:doe',
      'jane@example.com',
      'jane doe',
      'jane\u0007',
      'jane\u00a0doe',
      'your_trailhead_username',
      'https://www.salesforce.com/trailblazer/your_trailhead_username',
      'trailblazer.me/id/a%2Fb',
      'https://example.com/trailblazer/jane',
      'https://www.salesforce.com/trailblazer/'
    ])('refuses %j and says what to type', value => {
      expect(() => read(value)).toThrow(
        'trailhead-username must be the last part of https://www.salesforce.com/trailblazer/<username>'
      )
    })
  })
})
