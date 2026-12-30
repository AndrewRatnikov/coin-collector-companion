import { defineConfig, devices } from '@playwright/test';

// Run through `pnpm test:browser` (e2e/run.mjs), which prepares the database and starts both
// servers first. Chromium only: the refresh cookie is Secure, which Chromium accepts on
// http://localhost and WebKit may not.
const CI = Boolean(process.env.CI);
// One number per run, inherited by every worker: part of each test's client address
// (support/fixtures.ts newClientAddress).
process.env.BROWSER_TEST_RUN ??= String(Math.floor(Math.random() * 256));
const OUTPUT = 'e2e-output';

export default defineConfig({
  testDir: '.',
  testMatch: '**/*.e2e.ts',
  outputDir: `../${OUTPUT}/results`,
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [
    ['list'],
    ['html', { outputFolder: `../${OUTPUT}/report`, open: 'never' }],
    ['./support/retry-reporter.ts'],
  ],
  use: {
    baseURL: process.env.BROWSER_TEST_WEB_URL ?? 'http://localhost:3000',
    locale: 'en-US',
    timezoneId: 'UTC',
    // The offline check (scripts/offline-check.mjs) covers the service worker.
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    actionTimeout: 10_000,
    navigationTimeout: 20_000,
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: '**/*.phone.e2e.ts',
      use: { ...devices['Desktop Chrome'] },
    },
    {
      name: 'phone',
      testMatch: '**/*.phone.e2e.ts',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 3,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
});
