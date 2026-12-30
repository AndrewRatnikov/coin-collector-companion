import { expect } from '@playwright/test';
import type { Locator, Page, Response } from '@playwright/test';
import { API_URL } from './fixtures';

/** Seeded by `pnpm test:browser` (FIXTURES and TEMPLATES in e2e/run.mjs). */
export const CHECKLIST = {
  name: 'Lincoln Bicentennial Cents',
  size: 8,
  coinLabel: 'Lincoln Bicentennial Cent',
} as const;
/** Ukraine has 10 and 5 hryvnias seeded, so a country filter alone isn't enough. */
export const HRYVNIAS = {
  country: 'Ukraine',
  countryTotal: 13,
  denomination: '10 Hryvnias',
  size: 6,
} as const;

/** Taps on a touch screen, clicks otherwise. */
export async function press(target: Locator, touch = false): Promise<void> {
  if (touch) await target.tap();
  else await target.click();
}

/** The main navigation: the header on a wide screen, the bottom tab bar on a phone. */
export function mainNav(page: Page): Locator {
  return page.getByRole('navigation', { name: 'Main' });
}

export async function logIn(
  page: Page,
  email: string,
  password: string,
  touch = false,
): Promise<void> {
  await page.goto('/login');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password' }).fill(password);
  await press(page.getByRole('button', { name: 'Log in' }), touch);
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My sets' })).toBeVisible();
}

/** Resolves with the answer to the next request the page makes to the API that matches. */
export function apiRequest(page: Page, method: string, path: RegExp): Promise<Response> {
  return page.waitForResponse(
    (response) =>
      response.request().method() === method &&
      response.url().startsWith(API_URL) &&
      path.test(response.url().slice(API_URL.length)),
  );
}

/**
 * One coin on a set page (album view), found by its design and mint mark, e.g. "Birthplace" and
 * "D", or "" for no mark. The checklist has every design twice, once per mint.
 */
export function setCoin(page: Page, design: string, mintMark: '' | 'D'): Locator {
  return page
    .getByRole('listitem')
    .filter({ has: page.getByRole('link', { name: design, exact: true }) })
    .filter({ hasText: mintMark ? `· 2009-${mintMark}` : /· 2009(?!-)/ });
}

/** The set page's "X of Y owned", completion % and progress bar. */
export async function expectSetProgress(page: Page, owned: number, total: number): Promise<void> {
  const percent = total === 0 ? 0 : Math.round((owned / total) * 100);
  await expect(page.getByTestId('set-editor-owned-count')).toHaveText(`${owned} of ${total} owned`);
  await expect(page.getByTestId('set-editor-completion')).toHaveText(`${percent}%`);
  await expect(page.getByRole('progressbar', { name: 'Set completion' })).toHaveAttribute(
    'aria-valuenow',
    String(percent),
  );
  const filters = page.getByRole('group', { name: 'Show' });
  await expect(filters.getByRole('button', { name: /^All / })).toHaveAccessibleName(`All ${total}`);
  await expect(filters.getByRole('button', { name: /^Missing / })).toHaveAccessibleName(
    `Missing ${total - owned}`,
  );
}
