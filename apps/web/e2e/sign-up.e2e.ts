import type { Page } from '@playwright/test';
import { expect, newEmail, PASSWORD, test } from './support/fixtures';
import { logIn } from './support/pages';

const refreshCookie = async (page: Page) =>
  (await page.context().cookies()).find((cookie) => cookie.name === 'refreshToken');

test('sign up, sign out, sign in again, and the session survives a reload', async ({
  page,
}, testInfo) => {
  const email = newEmail(testInfo, 'sign-up');

  await page.goto('/signup');
  await page.getByRole('textbox', { name: 'Email' }).fill(email);
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(PASSWORD);
  await page.getByRole('textbox', { name: 'Confirm password' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();

  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My sets' })).toBeVisible();
  // The Secure, httpOnly refresh cookie is kept on http://localhost (Chromium only).
  expect(await refreshCookie(page)).toMatchObject({ secure: true, httpOnly: true });

  const accountMenu = page.getByRole('button', { name: /^Account menu for / });
  await accountMenu.click();
  await expect(page.getByRole('menu', { name: 'Account menu' })).toContainText(email);
  await page.getByRole('menuitem', { name: 'Log out' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('link', { name: 'Log in' })).toBeVisible();
  expect(await refreshCookie(page)).toBeUndefined();

  // Signed out, a private page leads to sign-in.
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/login$/);

  await logIn(page, email, PASSWORD);
  expect(await refreshCookie(page)).toMatchObject({ secure: true, httpOnly: true });

  await page.reload();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { level: 1, name: 'My sets' })).toBeVisible();
  await expect(accountMenu).toBeVisible();
});
