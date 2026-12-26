import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'public'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  { files: ['page/**/*.js'], languageOptions: { globals: globals.browser, sourceType: 'script' } },
  { files: ['*.mjs', 'scripts/**/*.mjs'], languageOptions: { globals: globals.node } },
  { files: ['tests/engine-probes.mjs'], languageOptions: { globals: globals.browser } },
  {
    files: ['**/*.ts'],
    languageOptions: { globals: { ...globals.browser, ...globals.node } },
    rules: { '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] },
  },
  {
    // the page's large interface: plain JavaScript, denser than today's rules like it. Only what would be a mistake is reported
    files: ['src/ui/split/**/*.js'],
    languageOptions: { globals: { ...globals.browser, GG_SKYTEX: 'readonly' } },
    rules: {
      'no-control-regex': 'off',
      'no-misleading-character-class': 'off',
      'no-empty': 'off',
      'no-useless-escape': 'off',
      'no-useless-assignment': 'off',
      'preserve-caught-error': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      '@typescript-eslint/no-unused-expressions': 'off',
    },
  },
);
