import { test as base, expect } from '@playwright/test';
import type { APIRequestContext, BrowserContext, TestInfo } from '@playwright/test';
import { Api } from './api';

export const WEB_URL = process.env.BROWSER_TEST_WEB_URL ?? 'http://localhost:3000';
export const API_URL = process.env.BROWSER_TEST_API_URL ?? 'http://localhost:4000/api/v1';

const LOCAL_ORIGINS = new Set([new URL(WEB_URL).origin, new URL(API_URL).origin]);

let addressesInThisWorker = 0;

/**
 * A client address no other test uses: the API runs with TRUST_PROXY_HOPS=1, so this
 * X-Forwarded-For value is the address it counts rate limits against (register and login allow 5
 * a minute per address). 10.<run>.<worker>.<n>: the run number is set once per run in
 * playwright.config.ts, so a second run against the same API doesn't inherit the first one's counts,
 * and a retry runs in a new worker, so it gets a new address too.
 */
export function newClientAddress(testInfo: Pick<TestInfo, 'workerIndex'>): string {
  addressesInThisWorker += 1;
  if (addressesInThisWorker > 254) throw new Error('More than 254 client addresses in one worker');
  if (testInfo.workerIndex > 255) throw new Error('More than 256 workers in one run');
  const run = Number(process.env.BROWSER_TEST_RUN ?? 0) % 256;
  return `10.${run}.${testInfo.workerIndex}.${addressesInThisWorker}`;
}

/** A unique email for a new test account. */
export function newEmail(testInfo: Pick<TestInfo, 'workerIndex'>, label: string): string {
  const unique = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return `browser-test+${label}-w${testInfo.workerIndex}-${unique}@example.com`;
}

export const PASSWORD = 'browser-test-password-1';

/**
 * Fails the test on an uncaught page error or a 5xx answer from the API, and stops every request
 * to another site (coin photos on Wikimedia, analytics): the tests use only this machine.
 */
async function watch(context: BrowserContext, problems: string[]): Promise<void> {
  context.on('weberror', (error) =>
    problems.push(`Uncaught error on ${error.page()?.url()}: ${error.error().message}`),
  );
  context.on('response', (response) => {
    if (response.url().startsWith(API_URL) && response.status() >= 500) {
      problems.push(`${response.status()} from ${response.request().method()} ${response.url()}`);
    }
  });
  await context.route(
    (url) => !LOCAL_ORIGINS.has(url.origin) && url.protocol.startsWith('http'),
    (route) => route.abort('blockedbyclient'),
  );
}

interface Fixtures {
  /** This test's X-Forwarded-For address, sent by the browser and by `request`. */
  clientAddress: string;
  /** Direct API calls, for the steps a test isn't about. */
  api: Api;
  /** Opens another browser context (another visitor) with its own client address. */
  newVisitor: () => Promise<BrowserContext>;
  /** Collected problems; checked after each test. */
  problems: string[];
}

export const test = base.extend<Fixtures & { checkProblems: void }>({
  // eslint-disable-next-line no-empty-pattern
  clientAddress: async ({}, use, testInfo) => {
    await use(newClientAddress(testInfo));
  },
  extraHTTPHeaders: async ({ clientAddress }, use) => {
    await use({ 'X-Forwarded-For': clientAddress });
  },
  // eslint-disable-next-line no-empty-pattern
  problems: async ({}, use) => {
    await use([]);
  },
  context: async ({ context, problems }, use) => {
    await watch(context, problems);
    await use(context);
  },
  api: async ({ request, problems }, use) => {
    await use(new Api(request as APIRequestContext, API_URL, problems));
  },
  newVisitor: async ({ browser, problems }, use, testInfo) => {
    const opened: BrowserContext[] = [];
    await use(async () => {
      const context = await browser.newContext({
        ...testInfo.project.use,
        serviceWorkers: 'block',
        extraHTTPHeaders: { 'X-Forwarded-For': newClientAddress(testInfo) },
      });
      await watch(context, problems);
      opened.push(context);
      return context;
    });
    await Promise.all(opened.map((context) => context.close()));
  },
  checkProblems: [
    async ({ problems }, use) => {
      await use();
      expect(problems, 'uncaught page errors and 5xx answers from the API').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
