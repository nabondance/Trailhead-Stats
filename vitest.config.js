import { configDefaults, defineConfig } from 'vitest/config'

export default defineConfig({
  test: {
    reporters: ['verbose'],
    clearMocks: true,
    environment: 'node',
    include: ['**/*.test.js'],
    exclude: [
      ...configDefaults.exclude,
      '**/dist/**',
      '.claude/worktrees/**',
      '.worktrees/**'
    ],
    coverage: {
      enabled: true,
      provider: 'v8',
      include: ['src/**'],
      reporter: ['text', 'lcov']
    }
  }
})
