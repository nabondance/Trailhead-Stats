// eslint.config.js
import js from '@eslint/js'
import globals from 'globals'

export default [
  js.configs.recommended,
  {
    rules: {
      camelcase: 'off',
      'no-console': 'off',
      // The new message already quotes the caught error, and users see only
      // the message.
      'preserve-caught-error': 'off',
      // `const { a, ...rest }` is how a key is left out.
      'no-unused-vars': ['error', { ignoreRestSiblings: true }],
      semi: 'off'
    },
    languageOptions: {
      sourceType: 'module'
    }
  },
  {
    files: ['**/*.js'],
    ignores: [
      'site/**',
      'src/card/**',
      'src/cardCss.js',
      'src/escape.js',
      'src/format.js',
      'src/rankStatus.js',
      'src/validators.js'
    ],
    languageOptions: { globals: globals.node }
  },
  // These also run in the configurator, so only what Node and browsers share.
  {
    files: [
      'src/card/**',
      'src/cardCss.js',
      'src/escape.js',
      'src/format.js',
      'src/rankStatus.js',
      'src/validators.js'
    ],
    languageOptions: { globals: globals['shared-node-browser'] }
  },
  // The page, and the files with functions that Puppeteer runs in a page.
  {
    files: [
      'site/**',
      'src/cardGenerator.js',
      'src/cardSvg.js',
      'scripts/agent/lib/card-render.js',
      'scripts/ci/site-check.js'
    ],
    languageOptions: { globals: globals.browser }
  },
  {
    ignores: [
      '.*',
      'node_modules/**',
      'dist/**',
      'dist/index.js',
      'coverage/**',
      '_site/**',
      '*.json'
    ]
  }
]
