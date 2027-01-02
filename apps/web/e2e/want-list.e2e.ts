import type { Request } from '@playwright/test';
import { API_URL, expect, newEmail, PASSWORD, test } from './support/fixtures';
import { apiRequest, CHECKLIST, logIn, mainNav } from './support/pages';

test('mark a coin from the want list: Undo keeps it missing, a sent mark reaches the collection', async ({
  page,
  api,
}, testInfo) => {
  const email = newEmail(testInfo, 'want-list');
  const account = await api.signUp(email, PASSWORD);
  await api.createSet(account, CHECKLIST.name, {
    type: 'canonical',
    id: await api.canonicalSetId(CHECKLIST.name),
  });
  const cents = await api.catalog({
    country: 'USA',
    denomination: 'Cent',
    yearMin: '2009',
    yearMax: '2009',
  });
  const coinId = (variety: string, mintMark: string) => {
    const coin = cents.find(
      (item) => item.year === 2009 && item.variety === variety && item.mintMark === mintMark,
    );
    if (!coin)
      throw new Error(`No 2009${mintMark && `-${mintMark}`} ${variety} cent in the catalog`);
    return coin.id;
  };
  const undone = coinId('Birthplace', '');
  const marked = coinId('Presidency', 'D');

  const ownershipRequests: Request[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().startsWith(`${API_URL}/collection`))
      ownershipRequests.push(request);
  });
  const waitingMarks = () =>
    page.evaluate(
      () => Object.keys(localStorage).filter((key) => key.startsWith('ccc-pending-owned:')).length,
    );

  await logIn(page, email, PASSWORD);
  await page.goto('/want-list');
  const missing = page.getByRole('region', { name: /^Missing \d+$/ });
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size}`);
  await page.getByRole('button', { name: 'Mark coins' }).click();
  const toast = page.getByTestId('undo-toast');

  // Undo: the coin stays missing and nothing is sent, also once the app reloads.
  const undoneButton = page.getByRole('button', {
    name: 'Mark USA · Cent · 2009 · Birthplace as owned',
  });
  await undoneButton.click();
  await expect(toast).toContainText('Marked USA · Cent · 2009 · Birthplace as owned.');
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size - 1}`);
  await toast.getByRole('button', { name: 'Undo' }).click();
  await expect(toast).toBeHidden();
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size}`);
  await expect(undoneButton).toBeVisible();
  expect(await waitingMarks()).toBe(0);
  await page.reload();
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size}`);
  expect(ownershipRequests).toHaveLength(0);
  expect(await api.ownedCoinIds(account)).not.toContain(undone);

  // A mark is held while its toast is open; closing the toast sends it.
  await page.getByRole('button', { name: 'Mark coins' }).click();
  const markedButton = page.getByRole('button', {
    name: 'Mark USA · Cent · 2009-D · Presidency as owned',
  });
  await markedButton.click();
  await expect(toast).toBeVisible();
  await expect(markedButton).toBeHidden();
  await expect(page.getByText('1 coin waiting to be saved')).toBeVisible();
  expect(ownershipRequests).toHaveLength(0);
  const sent = apiRequest(page, 'PATCH', /^\/collection$/);
  await toast.getByRole('button', { name: 'Dismiss' }).click();
  const answer = await sent;
  expect(answer.ok()).toBe(true);
  expect(answer.request().postDataJSON()).toEqual({ coinIds: [marked], owned: true });
  await expect(page.getByText('1 coin waiting to be saved')).toBeHidden();
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size - 1}`);

  await page.reload();
  await expect(missing).toHaveAccessibleName(`Missing ${CHECKLIST.size - 1}`);
  await expect(missing).not.toContainText('D Presidency');

  // The coin is in the collection after a reload.
  await mainNav(page).getByRole('link', { name: 'Collection' }).click();
  await expect(page).toHaveURL(/\/collection$/);
  await page.reload();
  const owned = page.getByRole('region', { name: 'USA' }).getByRole('listitem');
  await expect(owned).toHaveCount(1);
  await expect(owned).toContainText('Presidency');
  await expect(owned).toContainText('USA · Cent · 2009-D');
  await expect(owned).toContainText('In collection');
  expect(ownershipRequests).toHaveLength(1);
  expect(await api.ownedCoinIds(account)).toEqual([marked]);
});
