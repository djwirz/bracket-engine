import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['dist/', '_site/', 'node_modules/', 'coverage/'] },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: {
        projectService: { allowDefaultProject: ['eslint.config.js'] },
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // The engine is pure (ADR 0002): no clock, no randomness, no dependencies.
    // Time, seeds and ids come in as arguments.
    files: ['src/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "MemberExpression[object.name='Date'][property.name='now']",
          message: 'Pass the time in.',
        },
        { selector: "NewExpression[callee.name='Date']", message: 'Pass the time in.' },
        {
          selector: "MemberExpression[object.name='Math'][property.name='random']",
          message: 'Pass seeds and ids in.',
        },
      ],
      'no-restricted-imports': [
        'error',
        { patterns: [{ regex: '^[^.]', message: 'The engine has no dependencies (ADR 0002).' }] },
      ],
    },
  },
  {
    // The demo page runs in a browser; it is not part of the package.
    files: ['demo/**/*.ts'],
    languageOptions: { globals: { ...globals.browser } },
  },
  { files: ['**/*.js'], ...tseslint.configs.disableTypeChecked },
);
