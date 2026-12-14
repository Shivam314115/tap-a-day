const expo = require('eslint-config-expo/flat');

module.exports = [
  ...expo,
  {
    files: ['**/__tests__/**/*', 'jest.setup.js', 'jest.config.js'],
    languageOptions: {
      globals: {
        jest: 'readonly',
        describe: 'readonly',
        it: 'readonly',
        expect: 'readonly',
        beforeEach: 'readonly',
        afterEach: 'readonly',
        beforeAll: 'readonly',
        afterAll: 'readonly',
        global: 'readonly',
        module: 'readonly',
        require: 'readonly',
      },
    },
  },
  {
    ignores: [
      'node_modules/**',
      '.expo/**',
      'dist/**',
      'coverage/**',
      'docs/**',
      'scrapbook-service/**',
      '.agents/**',
      'supabase/**',
    ],
  },
];
