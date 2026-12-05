/**
 * Tests for: LoginPage Google sign-in (button visibility, error messages)
 * Contract source: plan.md § Interface Contract → Pages: /login, /signup (MODIFY)
 * Covers criteria: #18, #20
 *
 * CONTRACT_GAP: none.
 *
 * The page reads ?error= from window.location on mount (like ?reset=success), so each test
 * sets the URL with window.history.pushState before rendering.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import LoginPage from '@/app/login/page';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/auth-api', () => ({
  login: vi.fn(),
}));

beforeEach(() => {
  window.history.pushState({}, '', '/login');
});

afterEach(() => {
  vi.unstubAllEnvs();
  window.history.pushState({}, '', '/');
});

describe('LoginPage: Continue with Google button', () => {
  it('is hidden when NEXT_PUBLIC_GOOGLE_LOGIN is unset or not "1"', () => {
    delete process.env.NEXT_PUBLIC_GOOGLE_LOGIN;
    const unset = render(<LoginPage />);
    expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
    unset.unmount();

    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', 'true');
    render(<LoginPage />);
    expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
    expect(screen.queryByTestId('google-sign-in-link')).not.toBeInTheDocument();
  });

  it('is shown after the form, inside the page, when the variable is "1"', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    render(<LoginPage />);

    const page = screen.getByTestId('login-page');
    const wrapper = within(page).getByTestId('google-sign-in');
    expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
      'href',
      'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard',
    );
    expect(screen.getByTestId('login-form').compareDocumentPosition(wrapper) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('LoginPage: Google error messages', () => {
  it('shows no Google error without ?error=', () => {
    render(<LoginPage />);

    expect(screen.queryByTestId('login-google-error')).not.toBeInTheDocument();
  });

  it('shows no Google error for an empty ?error=', () => {
    window.history.pushState({}, '', '/login?error=');
    render(<LoginPage />);

    expect(screen.queryByTestId('login-google-error')).not.toBeInTheDocument();
  });

  it.each([
    ['cancelled', 'login.googleErrorCancelled'],
    ['state', 'login.googleErrorState'],
    ['unverified', 'login.googleErrorUnverified'],
    ['failed', 'login.googleErrorFailed'],
  ] as const)('shows the %s message as an alert', async (code, key) => {
    window.history.pushState({}, '', `/login?error=${code}`);
    render(<LoginPage />);

    const alert = await screen.findByTestId('login-google-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent(en[key]);
    expect(within(screen.getByTestId('login-page')).getByTestId('login-google-error')).toBe(alert);
  });

  it('shows a different message for each code', async () => {
    const seen = new Set<string>();
    for (const code of ['cancelled', 'state', 'unverified', 'failed']) {
      window.history.pushState({}, '', `/login?error=${code}`);
      const view = render(<LoginPage />);
      seen.add((await screen.findByTestId('login-google-error')).textContent ?? '');
      view.unmount();
    }
    expect(seen.size).toBe(4);
  });

  it('shows the unknown-error message for an unrecognised code, never echoing it', async () => {
    window.history.pushState({}, '', '/login?error=<b>boom</b>');
    render(<LoginPage />);

    const alert = await screen.findByTestId('login-google-error');
    expect(alert).toHaveTextContent(en['login.googleErrorUnknown']);
    expect(alert).not.toHaveTextContent('boom');
  });

  it('shows the Spanish message in the es locale', async () => {
    window.history.pushState({}, '', '/login?error=unverified');
    render(
      <I18nProvider initialLocale="es">
        <LoginPage />
      </I18nProvider>,
    );

    const alert = await screen.findByTestId('login-google-error');
    expect(alert).toHaveTextContent(es['login.googleErrorUnverified']);
    expect(alert).not.toHaveTextContent(en['login.googleErrorUnverified']);
  });

  it('does not show the password-reset notice on an error URL', async () => {
    window.history.pushState({}, '', '/login?error=failed');
    render(<LoginPage />);

    await screen.findByTestId('login-google-error');
    expect(screen.queryByTestId('login-reset-notice')).not.toBeInTheDocument();
  });
});
