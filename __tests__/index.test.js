/**
 * Unit tests for the action's entrypoint, src/index.js
 */

import { describe, expect, it, vi } from 'vitest'
import { run } from '../src/main.js'

// Mock the action's entrypoint
vi.mock('../src/main.js', () => ({
  run: vi.fn()
}))

describe('index', () => {
  it('calls run when imported', async () => {
    await import('../src/index.js')

    expect(run).toHaveBeenCalled()
  })
})
