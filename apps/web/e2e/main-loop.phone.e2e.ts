import { test } from './support/fixtures';
import { runMainLoop } from './support/main-loop';

// The phone project (playwright.config.ts): 390 x 844, touch, mobile layout.
test('main loop on a phone', async ({ page, api }, testInfo) => {
  await runMainLoop(page, api, testInfo, true);
});
