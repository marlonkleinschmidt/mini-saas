import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import importPlugin from 'eslint-plugin-import';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      'site/**',
      'secrets/**',
      'media/**',
      'design_system/**',
    ],
  },

  js.configs.recommended,

  {
    plugins: { import: importPlugin },
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: {
      'import/order': [
        'error',
        {
          groups: ['builtin', 'external', 'internal', 'parent', 'sibling', 'index', 'type'],
          'newlines-between': 'always',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  },

  // Arquivos JS de ferramenta (configs, scripts da raiz, migrations) rodam no Node.
  {
    files: ['**/*.{js,mjs,cjs}'],
    languageOptions: { globals: globals.node },
  },

  // Scripts clássicos servidos pelo frontend (ex.: theme-init.js, D-28): rodam no navegador.
  {
    files: ['frontend/public/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },

  // Healthcheck do Mongo: script do mongosh (CommonJS + globais Mongo/quit).
  {
    files: ['docker/mongo/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { ...globals.node, Mongo: 'readonly', quit: 'readonly' },
    },
  },

  // TypeScript com regras que dependem de tipos (no-floating-promises etc.).
  {
    files: ['**/*.{ts,tsx}'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  // Backend e shared: Node.
  {
    files: ['backend/**/*.{ts,js}', 'packages/**/*.ts'],
    languageOptions: { globals: globals.node },
  },

  // §9.1 — process.env só pode ser lido em backend/src/core/config.ts.
  // O frontend usa import.meta.env (VITE_*); vite.config.ts roda no Node e fica fora da regra.
  {
    files: ['backend/**/*.{ts,js}', 'packages/**/*.ts', 'frontend/src/**/*.{ts,tsx}'],
    ignores: ['backend/src/core/config.ts'],
    rules: {
      'no-restricted-properties': [
        'error',
        {
          object: 'process',
          property: 'env',
          message:
            'Leia variáveis de ambiente apenas em backend/src/core/config.ts (importe `config`).',
        },
      ],
    },
  },

  // §23.2 — controllers chamam services, nunca models.
  {
    files: ['backend/src/modules/**/*controller*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              regex: '(^|/)(models?/|[^/]*model(\\.js)?$)',
              message: 'Controllers não importam models; use o service do módulo.',
            },
          ],
        },
      ],
    },
  },

  // Frontend: React no navegador.
  {
    files: ['frontend/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: { globals: globals.browser },
    rules: reactHooks.configs.recommended.rules,
  },

  prettier,
);
