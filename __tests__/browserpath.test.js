/**
 * Unit tests for src/browserPath.js. The filesystem is injected, so these
 * do not depend on which browser the host has.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import fs from 'fs'
import os from 'os'
import path from 'path'
import {
  BROWSER_CANDIDATES,
  isExecutableFile,
  findBrowser,
  resolveBrowserPath
} from '../src/browserPath.js'

const only =
  (...files) =>
  file =>
    files.includes(file)

describe('findBrowser', () => {
  it('prefers Chrome, which starts faster on the ubuntu runners', () => {
    expect(BROWSER_CANDIDATES[0]).toBe('/usr/bin/google-chrome')
    expect(
      findBrowser(
        {},
        only('/usr/bin/chromium-browser', '/usr/bin/google-chrome')
      )
    ).toBe('/usr/bin/google-chrome')
  })

  it('prefers PUPPETEER_EXECUTABLE_PATH, then CHROME_PATH', () => {
    const env = {
      PUPPETEER_EXECUTABLE_PATH: '/p/chrome',
      CHROME_PATH: '/c/chrome'
    }
    expect(findBrowser(env, () => true)).toBe('/p/chrome')
    expect(findBrowser(env, only('/c/chrome', '/usr/bin/chromium'))).toBe(
      '/c/chrome'
    )
    expect(findBrowser({ CHROME_PATH: '/c/chrome' }, () => true)).toBe(
      '/c/chrome'
    )
  })

  it('skips env vars that are empty or point at a missing file', () => {
    const env = { PUPPETEER_EXECUTABLE_PATH: '', CHROME_PATH: '/missing' }
    const exists = vi.fn(only('/usr/bin/chromium-browser'))
    expect(findBrowser(env, exists)).toBe('/usr/bin/chromium-browser')
    expect(exists).not.toHaveBeenCalledWith('')
  })

  it('returns the first existing candidate in order', () => {
    expect(findBrowser({}, only('/usr/bin/chromium-browser'))).toBe(
      '/usr/bin/chromium-browser'
    )
    expect(
      findBrowser(
        {},
        only('/usr/bin/google-chrome-stable', '/usr/bin/chromium')
      )
    ).toBe('/usr/bin/google-chrome-stable')
    expect(findBrowser({}, () => false)).toBeUndefined()
  })
})

describe('isExecutableFile', () => {
  let dir
  beforeAll(() => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'browser-path-'))
  })
  afterAll(() => fs.rmSync(dir, { recursive: true, force: true }))

  it('accepts an executable regular file', () => {
    const file = path.join(dir, 'chrome')
    fs.writeFileSync(file, '')
    fs.chmodSync(file, 0o755)
    expect(isExecutableFile(file)).toBe(true)
  })

  it('rejects a directory, a missing path and a non-executable file', () => {
    const file = path.join(dir, 'not-executable')
    fs.writeFileSync(file, '')
    fs.chmodSync(file, 0o644)
    expect(isExecutableFile(dir)).toBe(false)
    expect(isExecutableFile(path.join(dir, 'missing'))).toBe(false)
    if (process.platform !== 'win32') {
      expect(isExecutableFile(file)).toBe(false)
    }
  })

  it('makes findBrowser skip an env var pointing at a directory', () => {
    const file = path.join(dir, 'chrome')
    fs.writeFileSync(file, '')
    fs.chmodSync(file, 0o755)
    expect(
      findBrowser({ PUPPETEER_EXECUTABLE_PATH: dir, CHROME_PATH: file })
    ).toBe(file)
  })
})

describe('resolveBrowserPath', () => {
  it('returns the path found', () => {
    expect(resolveBrowserPath({}, only('/usr/bin/google-chrome'))).toBe(
      '/usr/bin/google-chrome'
    )
  })

  it('throws an error naming what was tried and how to fix it', () => {
    const env = { CHROME_PATH: '/missing/chrome' }
    let message
    try {
      resolveBrowserPath(env, () => false)
    } catch (error) {
      message = error.message
    }
    expect(message).toContain('No Chrome or Chromium found')
    expect(message).toContain('display-type to text')
    expect(message).toContain('CHROME_PATH=/missing/chrome')
    for (const candidate of BROWSER_CANDIDATES) {
      expect(message).toContain(candidate)
    }
    expect(message).not.toContain('PUPPETEER_EXECUTABLE_PATH=')
    expect(message).toContain('browser-actions/setup-chrome')
    expect(message).toContain('CHROME_PATH or PUPPETEER_EXECUTABLE_PATH')
  })
})
