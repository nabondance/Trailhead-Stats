// eslint.config.js
export default [
  {
    rules: {
      camelcase: 'off',
      'eslint-comments/no-use': 'off',
      'eslint-comments/no-unused-disable': 'off',
      'i18n-text/no-en': 'off',
      'import/no-namespace': 'off',
      'no-console': 'off',
      'no-unused-vars': 'off',
      semi: 'off'
    },
    languageOptions: {
      sourceType: 'module'
    }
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
