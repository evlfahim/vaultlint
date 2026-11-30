import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'coverage', 'plugin/main.js'] },
  {
    files: ['public/**/*.js'],
    languageOptions: { globals: { document: 'readonly', fetch: 'readonly', alert: 'readonly', window: 'readonly' } },
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
);
