/**
 * Tests for: LoginPage returnTo and the link to sign-up
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Pages: /login and /signup
 * Covers criteria: #9, #10, #11, #13 (log-in gets no length check) (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import LoginPage from '@/app/login/page';
import { login } from '@/lib/auth-api';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  login: vi.fn(),
}));

const loginMock = vi.mocked(login);

beforeEach(() => {
  pushMock.mockReset();
  loginMock.mockReset();
  loginMock.mockResolvedValue({ accessToken: 'tok-abc' });
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState({}, '', '/');
});

async function submit(password = 'password123') {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'user@example.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByTestId('login-submit'));
}

function renderAt(query: string) {
  window.history.replaceState({}, '', `/login${query}`);
  return render(<LoginPage />);
}

const TARGET = '/sets/new?cloneFrom=canonical&cloneFromId=abc';
const ENCODED = '%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dabc';

describe('LoginPage returnTo', () => {
  it('redirects to the returnTo after log-in', async () => {
    renderAt(`?returnTo=${ENCODED}`);

    await submit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith(TARGET);
  });

  it('carries the returnTo to sign-up and Google', async () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    renderAt(`?returnTo=${ENCODED}`);

    await waitFor(() =>
      expect(screen.getByTestId('login-signup-link')).toHaveAttribute('href', `/signup?returnTo=${ENCODED}`),
    );
    expect(screen.getByTestId('login-signup-link')).toHaveTextContent('New here? Create an account');
    expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
      'href',
      `http://localhost:4000/api/auth/google?returnTo=${ENCODED}`,
    );
  });

  it.each([
    ['no returnTo', ''],
    ['//evil.com', `?returnTo=${encodeURIComponent('//evil.com')}`],
    ['/\\evil.com', `?returnTo=${encodeURIComponent('/\\evil.com')}`],
    ['https://evil.com', `?returnTo=${encodeURIComponent('https://evil.com')}`],
  ])('uses the dashboard and bare links for %s', async (_label, query) => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    renderAt(query);

    expect(screen.getByTestId('login-signup-link')).toHaveAttribute('href', '/signup');
    expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
      'href',
      'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard',
    );

    await submit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith('/dashboard');
  });

  it('sends a short password to the API: there is no length check on log-in', async () => {
    renderAt('');

    await submit('abc');

    await waitFor(() => expect(loginMock).toHaveBeenCalledWith({ email: 'user@example.com', password: 'abc' }));
    expect(document.getElementById('password-hint')).toBeNull();
  });
});
