import { expect, newEmail, PASSWORD, test } from './support/fixtures';
import { apiRequest, expectSetProgress, HRYVNIAS, logIn } from './support/pages';

test('build a set from a catalog filter, check its coins, mark one', async ({
  page,
  api,
}, testInfo) => {
  const email = newEmail(testInfo, 'own-set');
  const setName = `Hryvnias ${testInfo.workerIndex}-${Date.now()}`;
  await api.register(email, PASSWORD);
  await logIn(page, email, PASSWORD);

  await page.getByRole('link', { name: 'Start an empty set' }).click();
  await page.getByRole('radio', { name: /^Start empty/ }).check();
  await page.getByRole('button', { name: 'Continue' }).click();
  await page.getByRole('textbox', { name: 'Set name' }).fill(setName);
  await page.getByRole('button', { name: 'Create set' }).click();
  await expect(page).toHaveURL(/\/sets\/[0-9a-f-]{36}$/);
  await expect(page.getByRole('heading', { level: 1, name: setName })).toBeVisible();
  await expectSetProgress(page, 0, 0);

  // Filter the catalog in the Add coins sheet, then add every coin it shows.
  await page.getByRole('button', { name: 'Add coins' }).click();
  const sheet = page.getByRole('dialog', { name: 'Add coins' });
  await sheet.getByRole('button', { name: 'Any country' }).click();
  await sheet.getByRole('menuitemradio', { name: HRYVNIAS.country }).click();
  await sheet.getByRole('button', { name: 'Any denomination' }).click();
  await sheet.getByRole('menuitemradio', { name: HRYVNIAS.denomination }).click();
  await expect(sheet.getByText(`${HRYVNIAS.size} results`, { exact: true })).toBeVisible();
  const addButtons = sheet.getByRole('button', {
    name: /^Add 10 Hryvnias \(Ukraine · \d{4}\) to this set$/,
  });
  await expect(addButtons).toHaveCount(HRYVNIAS.size);
  for (let index = 0; index < HRYVNIAS.size; index++) {
    const added = apiRequest(page, 'PATCH', /^\/sets\/[0-9a-f-]{36}\/coins$/);
    await addButtons.first().click();
    expect((await added).ok()).toBe(true);
    await expect(addButtons).toHaveCount(HRYVNIAS.size - index - 1);
  }
  await expect(sheet.getByText(`${HRYVNIAS.size} coins added`)).toBeVisible();
  await sheet.getByRole('button', { name: 'Done' }).first().click();
  await expect(sheet).toBeHidden();

  // The set holds exactly the filtered coins.
  const expectCoins = async (owned: number) => {
    await expectSetProgress(page, owned, HRYVNIAS.size);
    const coins = page
      .getByRole('main')
      .getByRole('link', { name: HRYVNIAS.denomination, exact: true });
    await expect(coins).toHaveCount(HRYVNIAS.size);
    for (const year of [2020, 2021, 2022, 2023, 2024, 2025]) {
      await expect(page.getByRole('region', { name: String(year) })).toBeVisible();
    }
  };
  await expectCoins(0);

  const coin2020 = page.getByRole('region', { name: '2020' });
  const saved = apiRequest(page, 'PATCH', /^\/collection\/[0-9a-f-]{36}$/);
  await coin2020.getByRole('button', { name: 'Mark 10 Hryvnias as owned' }).click();
  expect((await saved).ok()).toBe(true);
  await expectCoins(1);

  await page.reload();
  await expectCoins(1);
  await expect(
    coin2020.getByRole('button', { name: 'Mark 10 Hryvnias as missing' }),
  ).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('region', { name: '2021' })).toContainText('Missing');
});
