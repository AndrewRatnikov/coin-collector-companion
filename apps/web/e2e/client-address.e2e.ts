import { expect, test } from './support/fixtures';
import { apiRequest } from './support/pages';

// Each test sends its own X-Forwarded-For address, so the 5-a-minute login limit is counted per
// test (the API runs with TRUST_PROXY_HOPS=1). This checks the harness itself: direct API calls and
// the browser share this test's address, and another address has its own count.
test('the rate limit is counted per client address, for direct calls and in the browser', async ({
  page,
  api,
  newVisitor,
}) => {
  const login = { email: 'nobody-here@example.com', password: 'not-the-password-1' };

  for (let attempt = 1; attempt <= 5; attempt++) {
    expect((await api.rawPost('/auth/login', login)).status()).toBe(401);
  }
  expect((await api.rawPost('/auth/login', login)).status()).toBe(429);

  const tryInBrowser = async (target: typeof page) => {
    await target.goto('/login');
    await target.getByRole('textbox', { name: 'Email' }).fill(login.email);
    await target.getByRole('textbox', { name: 'Password' }).fill(login.password);
    const answer = apiRequest(target, 'POST', /^\/auth\/login$/);
    await target.getByRole('button', { name: 'Log in' }).click();
    return (await answer).status();
  };

  // The browser has this test's address, which has used up its logins.
  expect(await tryInBrowser(page)).toBe(429);

  // A browser with another address still gets a normal answer.
  const other = await (await newVisitor()).newPage();
  expect(await tryInBrowser(other)).toBe(401);
  await expect(other.getByTestId('login-form-error')).toBeVisible();
});
