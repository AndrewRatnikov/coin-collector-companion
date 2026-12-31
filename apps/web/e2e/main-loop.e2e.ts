import { test } from './support/fixtures';
import { runMainLoop } from './support/main-loop';

test('main loop: start a curated checklist, mark coins, see the gaps, unmark one', async ({
  page,
  api,
}, testInfo) => {
  await runMainLoop(page, api, testInfo, false);
});
