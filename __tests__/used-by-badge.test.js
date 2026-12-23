import { describe, expect, it } from 'vitest'
import {
  buildBadge,
  parseRepositoryCount
} from '../scripts/ci/used-by-badge.js'

const page = (repositories, packages = '0 Packages') => `
  <a class="btn-link selected" href="/o/r/network/dependents?dependent_type=REPOSITORY">
    <svg height="16" viewBox="0 0 16 16"><path d="M5.97 5.72"></path></svg>
    ${repositories}
  </a>
  <a class="btn-link" href="/o/r/network/dependents?dependent_type=PACKAGE">
    <svg height="16" viewBox="0 0 16 16"><path d="M5.97 5.72"></path></svg>
    ${packages}
  </a>`

describe('used-by badge', () => {
  it.each([
    ['23\n              Repositories', 23],
    ['1 Repository', 1],
    ['1,234,567 Repositories', 1234567]
  ])('reads the count from %j', (text, expected) => {
    expect(parseRepositoryCount(page(text, '7 Packages'))).toBe(expected)
  })

  it('ignores header links that repeat the page URL', () => {
    const header =
      '<a href="/login" data-url="https://github.com/o/r/network/dependents?dependent_type=REPOSITORY">Sign in</a>'
    expect(parseRepositoryCount(header + page('23 Repositories'))).toBe(23)
  })

  it.each([
    ['an empty page', ''],
    ['a page without the link', '<p>23 Repositories</p>'],
    ['a link without a count', page('Repositories')],
    ['a count of zero', page('0 Repositories')]
  ])('throws on %s', (_, html) => {
    expect(() => parseRepositoryCount(html)).toThrow('No repository count')
  })

  it('builds the shields.io endpoint payload', () => {
    expect(buildBadge(23)).toEqual({
      schemaVersion: 1,
      label: 'used by',
      message: '23 repositories',
      color: 'blue'
    })
    expect(buildBadge(1).message).toBe('1 repository')
  })
})
