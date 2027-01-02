import { expect, test } from './support/fixtures';

// The phone project (playwright.config.ts): 390 x 844, touch. The front page shows the 12-coin sample.
test('tapping a sample coin picture marks it and leads to sign-up', async ({ page }) => {
  await page.goto('/');

  const demo = page.getByTestId('gap-demo');
  const owned = demo.getByTestId('gap-demo-owned');
  // The 12-coin slice appears only once the page is interactive, so taps after this are handled.
  await expect(owned).toHaveText('8 of 12 owned');
  await expect(page.getByTestId('gap-demo-save-note')).toHaveCount(0);

  const card = demo.locator('[data-testid="coin-card"][data-coin-id="sample-1909-S"]');
  const toggle = card.getByTestId('coin-card-toggle');
  await expect(toggle).toHaveAttribute('aria-pressed', 'false');

  // A touch at the middle of the picture itself, not of the button.
  const pair = card.getByTestId('coin-pair');
  await pair.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  const box = await pair.boundingBox();
  if (!box) throw new Error('the coin picture is not visible');
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);

  await expect(owned).toHaveText('9 of 12 owned');
  await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('gap-demo-save-note')).toBeVisible();

  await page.getByTestId('gap-demo-save-link').tap();

  await expect(page).toHaveURL(
    /\/signup\?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3D[0-9a-f-]{36}$/,
  );
  await expect(page.getByRole('heading', { name: 'Sign up' })).toBeVisible();
});
