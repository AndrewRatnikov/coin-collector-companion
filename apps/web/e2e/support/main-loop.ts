import type { Page, TestInfo } from '@playwright/test';
import type { Api } from './api';
import { expect, newEmail, PASSWORD } from './fixtures';
import { apiRequest, CHECKLIST, expectSetProgress, logIn, mainNav, press, setCoin } from './pages';

/**
 * The core loop, run on a wide screen and on a phone: start a curated checklist, see 0 owned,
 * mark two coins, see the count, percent and missing coins (also after a reload), unmark one and
 * see it come back.
 */
export async function runMainLoop(
  page: Page,
  api: Api,
  testInfo: TestInfo,
  touch: boolean,
): Promise<void> {
  const email = newEmail(testInfo, touch ? 'phone-loop' : 'main-loop');
  await api.register(email, PASSWORD);
  await logIn(page, email, PASSWORD, touch);

  // Start the checklist from the Checklists page.
  await press(mainNav(page).getByRole('link', { name: 'Checklists' }), touch);
  await expect(page).toHaveURL(/\/sets\/canonical$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Checklists' })).toBeVisible();
  await press(page.getByRole('link', { name: new RegExp(`^${CHECKLIST.name}`) }), touch);
  await expect(page.getByRole('heading', { level: 1, name: CHECKLIST.name })).toBeVisible();
  await press(page.getByRole('link', { name: 'Start this checklist', exact: true }), touch);
  const created = apiRequest(page, 'POST', /^\/sets$/);
  await press(page.getByRole('button', { name: `Create set with ${CHECKLIST.size} coins` }), touch);
  expect((await created).status()).toBe(201);
  await expect(page).toHaveURL(/\/sets\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: CHECKLIST.name })).toBeVisible();
  await expectSetProgress(page, 0, CHECKLIST.size);

  // Mark two coins, waiting for the server to accept each.
  for (const [design, mint] of [
    ['Birthplace', ''],
    ['Presidency', 'D'],
  ] as const) {
    const saved = apiRequest(page, 'PATCH', /^\/collection\/[0-9a-f-]{36}$/);
    await press(
      setCoin(page, design, mint).getByRole('button', { name: `Mark ${design} as owned` }),
      touch,
    );
    expect((await saved).ok()).toBe(true);
    await expect(
      setCoin(page, design, mint).getByRole('button', { name: `Mark ${design} as missing` }),
    ).toHaveAttribute('aria-pressed', 'true');
  }

  const expectTwoOwned = async () => {
    await expectSetProgress(page, 2, CHECKLIST.size);
    await press(
      page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^Missing / }),
      touch,
    );
    const missing = page.getByRole('region', { name: '2009' }).getByRole('listitem');
    await expect(missing).toHaveCount(CHECKLIST.size - 2);
    await expect(setCoin(page, 'Birthplace', '')).toHaveCount(0);
    await expect(setCoin(page, 'Presidency', 'D')).toHaveCount(0);
    await expect(setCoin(page, 'Birthplace', 'D')).toContainText('Missing');
    await expect(setCoin(page, 'Presidency', '')).toContainText('Missing');
    await press(
      page.getByRole('group', { name: 'Show' }).getByRole('button', { name: /^All / }),
      touch,
    );
    await expect(page.getByRole('region', { name: '2009' }).getByRole('listitem')).toHaveCount(
      CHECKLIST.size,
    );
  };
  await expectTwoOwned();
  await page.reload();
  await expectTwoOwned();
  await expect(setCoin(page, 'Birthplace', '')).toContainText('In collection');

  // Unmark one: it is missing again, also after a reload.
  const removed = apiRequest(page, 'PATCH', /^\/collection\/[0-9a-f-]{36}$/);
  await press(
    setCoin(page, 'Birthplace', '').getByRole('button', { name: 'Mark Birthplace as missing' }),
    touch,
  );
  expect((await removed).ok()).toBe(true);
  const expectOneOwned = async () => {
    await expectSetProgress(page, 1, CHECKLIST.size);
    await expect(setCoin(page, 'Birthplace', '')).toContainText('Missing');
    await expect(
      setCoin(page, 'Birthplace', '').getByRole('button', { name: 'Mark Birthplace as owned' }),
    ).toHaveAttribute('aria-pressed', 'false');
    await expect(setCoin(page, 'Presidency', 'D')).toContainText('In collection');
  };
  await expectOneOwned();
  await page.reload();
  await expectOneOwned();
}
