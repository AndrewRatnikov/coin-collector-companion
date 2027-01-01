/**
 * Tests for: SignupPage returnTo, the link to log-in, the password hint and length check
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Pages: /login and /signup,
 *                  Component: FormField
 * Covers criteria: #9, #10, #11, #12, #13 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import SignupPage from '@/app/signup/page';
import { register } from '@/lib/auth-api';
import { I18nProvider } from '@/lib/i18n/i18n-context';

const pushMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  register: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
}));

const registerMock = vi.mocked(register);

beforeEach(() => {
  pushMock.mockReset();
  registerMock.mockReset();
  registerMock.mockResolvedValue({ accessToken: 'tok-abc' });
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.replaceState({}, '', '/');
});

async function submit(password = 'password123', confirm = password) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), 'new-user@example.com');
  await user.type(screen.getByLabelText('Password'), password);
  await user.type(screen.getByLabelText('Confirm password'), confirm);
  await user.click(screen.getByTestId('signup-submit'));
}

function renderAt(query: string) {
  window.history.replaceState({}, '', `/signup${query}`);
  return render(<SignupPage />);
}

const TARGET = '/sets/new?cloneFrom=user&cloneFromId=u1';
const ENCODED = '%2Fsets%2Fnew%3FcloneFrom%3Duser%26cloneFromId%3Du1';

describe('SignupPage returnTo', () => {
  it('redirects to the returnTo after registration', async () => {
    renderAt(`?returnTo=${ENCODED}`);

    await submit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith(TARGET);
  });

  it('carries the returnTo to log-in and Google', async () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    renderAt(`?returnTo=${ENCODED}`);

    await waitFor(() =>
      expect(screen.getByTestId('signup-login-link')).toHaveAttribute('href', `/login?returnTo=${ENCODED}`),
    );
    expect(screen.getByTestId('signup-login-link')).toHaveTextContent('Already have an account? Log in');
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

    expect(screen.getByTestId('signup-login-link')).toHaveAttribute('href', '/login');
    expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
      'href',
      'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard',
    );

    await submit();

    await waitFor(() => expect(pushMock).toHaveBeenCalledTimes(1));
    expect(pushMock).toHaveBeenCalledWith('/dashboard');
  });
});

describe('SignupPage password rule', () => {
  it('shows the hint before submitting, tied to the password field', () => {
    renderAt('');

    const input = screen.getByLabelText('Password');
    expect(document.getElementById('password-hint')).toHaveTextContent('At least 8 characters');
    expect(input).toHaveAttribute('aria-describedby', 'password-hint');
    expect(screen.getByLabelText('Confirm password')).not.toHaveAttribute('aria-describedby');
  });

  it('shows the hint in Spanish', () => {
    render(
      <I18nProvider initialLocale="es">
        <SignupPage />
      </I18nProvider>,
    );

    expect(document.getElementById('password-hint')).toHaveTextContent('Al menos 8 caracteres');
  });

  it('stops a 7-character password with no request, even when the confirmation differs', async () => {
    renderAt('');

    await submit('abcdefg', 'different1');

    await waitFor(() =>
      expect(document.getElementById('password-error')).toHaveTextContent('Use at least 8 characters.'),
    );
    expect(screen.getByLabelText('Password')).toHaveAttribute('aria-describedby', 'password-hint password-error');
    expect(document.getElementById('confirmPassword-error')).toBeNull();
    expect(registerMock).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('accepts a password of exactly 8 characters', async () => {
    renderAt('');

    await submit('abcdefgh');

    await waitFor(() =>
      expect(registerMock).toHaveBeenCalledWith({ email: 'new-user@example.com', password: 'abcdefgh' }),
    );
    expect(document.getElementById('password-error')).toBeNull();
  });

  it('still checks that long enough passwords match', async () => {
    renderAt('');

    await submit('abcdefgh', 'abcdefgi');

    await waitFor(() =>
      expect(document.getElementById('confirmPassword-error')).toHaveTextContent('Passwords do not match'),
    );
    expect(registerMock).not.toHaveBeenCalled();
  });
});
