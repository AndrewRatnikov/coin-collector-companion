// @ts-check
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import eslintConfigPrettier from 'eslint-config-prettier';

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/build/**',
      '**/.next/**',
      '**/.turbo/**',
      '**/.wrangler/**',
      '**/coverage/**',
      '**/node_modules/**',
      '**/*.tsbuildinfo',
      '**/next-env.d.ts',
      'apps/api/src/generated/**',
    ],
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Jest transformer, loaded via CommonJS `require()` by Jest itself — not part of the
    // TS project, so the usual no-require-imports/no-undef rules don't apply here.
    files: ['**/test/support/**/*.js'],
    languageOptions: {
      sourceType: 'commonjs',
      globals: { require: 'readonly', module: 'writable', process: 'readonly' },
    },
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
    },
  },
  {
    // Plain Node ESM script for the render-review harness. It runs under Node (URL, fetch,
    // process, ...) and passes callbacks to Playwright's page.evaluate(), which run in the
    // browser (window), so it needs both sets of globals.
    files: ['.claude/render/**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        AbortSignal: 'readonly',
        window: 'readonly',
      },
    },
  },
  {
    // The service worker: a plain script that the browser runs as is.
    files: ['apps/web/public/sw.js'],
    languageOptions: {
      sourceType: 'script',
      globals: {
        self: 'readonly',
        caches: 'readonly',
        fetch: 'readonly',
        Headers: 'readonly',
        Response: 'readonly',
        URL: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
      },
    },
  },
  {
    // Node script that also passes callbacks to Playwright, which run in the browser.
    files: ['apps/web/scripts/offline-check.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
        caches: 'readonly',
        document: 'readonly',
        localStorage: 'readonly',
        location: 'readonly',
        window: 'readonly',
      },
    },
  },
  {
    // The browser-test runner and its database check: plain Node ESM.
    files: ['apps/web/e2e/**/*.mjs'],
    languageOptions: {
      globals: {
        URL: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
      },
    },
  },
  {
    // handleRequest overrides Passport's AuthGuard signature positionally (err, user, info,
    // context, status) — the trailing params after the last used one (`user`) must stay
    // present to match the base signature/call sites, but are otherwise unused.
    files: ['apps/api/src/auth/guards/optional-jwt-auth.guard.ts'],
    rules: {
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  eslintConfigPrettier,
);
