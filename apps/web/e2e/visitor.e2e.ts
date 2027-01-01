import { expect, newEmail, PASSWORD, test } from './support/fixtures';
import { apiRequest, CHECKLIST, HRYVNIAS, mainNav } from './support/pages';

test('a signed-out visitor browses the catalog, a coin, a checklist and a public set', async ({
  page,
  api,
}, testInfo) => {
  // Another collector's public set, made through the API.
  const owner = await api.signUp(newEmail(testInfo, 'set-owner'), PASSWORD);
  const setName = `Shared hryvnias ${testInfo.workerIndex}-${Date.now()}`;
  const set = await api.createSet(owner, setName);
  const hryvnias = await api.catalog({
    country: HRYVNIAS.country,
    denomination: HRYVNIAS.denomination,
  });
  const shared = hryvnias.filter((coin) => coin.year === 2021 || coin.year === 2022);
  expect(shared).toHaveLength(2);
  await api.addCoins(
    owner,
    set.id,
    shared.map((coin) => coin.id),
  );

  // The catalog, filtered.
  await page.goto('/catalog');
  await expect(page.getByRole('heading', { level: 1, name: 'Catalog' })).toBeVisible();
  const filters = page.getByRole('complementary', { name: 'Filters' });
  const results = page.getByRole('region', { name: 'Results' }).getByRole('listitem');
  await filters
    .getByRole('group', { name: 'Country' })
    .getByRole('radio', { name: HRYVNIAS.country })
    .check();
  await expect(page).toHaveURL(/[?&]country=Ukraine(&|$)/);
  await expect(results).toHaveCount(HRYVNIAS.countryTotal);
  await expect(results.filter({ hasText: /Cent$/ })).toHaveCount(0);
  await filters
    .getByRole('group', { name: 'Denomination' })
    .getByRole('checkbox', { name: HRYVNIAS.denomination })
    .check();
  await expect(page).toHaveURL(/[?&]denomination=10(\+|%20)Hryvnias(&|$)/);
  await expect(results).toHaveCount(HRYVNIAS.size);
  for (const result of await results.all())
    await expect(result).toContainText(HRYVNIAS.denomination);
  await expect(page.getByRole('region', { name: 'Results' })).toContainText(
    `${HRYVNIAS.size} coins`,
  );

  // A coin page.
  await results
    .filter({ hasText: '2021' })
    .getByRole('link', { name: HRYVNIAS.denomination })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/catalog/${shared.find((coin) => coin.year === 2021)?.id}$`),
  );
  await expect(page.getByRole('heading', { level: 1, name: HRYVNIAS.denomination })).toBeVisible();
  await expect(page.getByText('Ukraine · 2021', { exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Specifications' })).toBeVisible();
  await expect(page.getByTestId('coin-detail-signup-cta')).toHaveText('Add to my collection, free');
  await expect(page.getByTestId('coin-detail-signup-cta')).toHaveAttribute(
    'href',
    `/signup?returnTo=${encodeURIComponent(`/catalog/${shared.find((coin) => coin.year === 2021)?.id}`)}`,
  );

  // A curated checklist.
  await mainNav(page).getByRole('link', { name: 'Checklists' }).click();
  await expect(page).toHaveURL(/\/sets(\/canonical)?$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Checklists' })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(`^${CHECKLIST.name}`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: CHECKLIST.name })).toBeVisible();
  // One album card per coin. A card's link carries only the title, so count the cards.
  await expect(page.getByRole('main').getByRole('listitem')).toHaveCount(CHECKLIST.size);

  // Another collector's public set.
  await page.goto(`/sets/public/${set.id}`);
  await expect(page.getByRole('heading', { level: 1, name: setName })).toBeVisible();
  const setCoins = page.getByRole('main').getByRole('listitem');
  await expect(setCoins).toHaveCount(2);
  await expect(setCoins.filter({ hasText: '2021' })).toHaveCount(1);
  await expect(setCoins.filter({ hasText: '2022' })).toHaveCount(1);
  await expect(page.getByTestId('public-set-signup-cta')).toHaveText('Start this set, free');

  // A private page leads to sign-in.
  await page.goto('/collection');
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Log in' })).toBeVisible();
});

test('a visitor starts a checklist, signs up, creates the set and sees it under My sets', async ({
  page,
}, testInfo) => {
  await page.goto('/sets/canonical');
  await page.getByRole('link', { name: new RegExp(`^${CHECKLIST.name}`) }).click();
  await expect(page.getByRole('heading', { level: 1, name: CHECKLIST.name })).toBeVisible();

  await page.getByRole('link', { name: 'Start this checklist, free', exact: true }).click();
  await expect(page).toHaveURL(
    /\/signup\?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3D[0-9a-f-]{36}$/,
  );

  await page.getByRole('textbox', { name: 'Email' }).fill(newEmail(testInfo, 'visitor-start'));
  await page.getByRole('textbox', { name: 'Password', exact: true }).fill(PASSWORD);
  await page.getByRole('textbox', { name: 'Confirm password' }).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign up' }).click();

  // Back on the step that names and creates the copy.
  await expect(page).toHaveURL(/\/sets\/new\?cloneFrom=canonical&cloneFromId=[0-9a-f-]{36}$/);
  const created = apiRequest(page, 'POST', /^\/sets$/);
  await page.getByRole('button', { name: `Create set with ${CHECKLIST.size} coins` }).click();
  expect((await created).status()).toBe(201);
  await expect(page).toHaveURL(/\/sets\/[0-9a-f-]{36}$/);
  const setPath = new URL(page.url()).pathname;

  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { level: 1, name: 'My sets' })).toBeVisible();
  const row = page
    .getByRole('main')
    .getByRole('listitem')
    .filter({ has: page.locator(`a[href="${setPath}"]`) });
  await expect(row).toContainText(CHECKLIST.name);
});
