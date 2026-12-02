/**
 * Tests for: GoogleSignInLink
 * Contract source: plan.md § Interface Contract → Component: GoogleSignInLink
 * Covers criteria: #18
 *
 * CONTRACT_GAP: none.
 *
 * vitest sets NEXT_PUBLIC_API_URL=http://localhost:4000/api. The flag is toggled with vi.stubEnv.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { GoogleSignInLink } from '@/components/auth/google-sign-in-link';
import { I18nProvider } from '@/lib/i18n/i18n-context';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('GoogleSignInLink', () => {
  describe('visibility by NEXT_PUBLIC_GOOGLE_LOGIN', () => {
    it('renders nothing when the variable is unset', () => {
      delete process.env.NEXT_PUBLIC_GOOGLE_LOGIN;
      const { container } = render(<GoogleSignInLink />);

      expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
      expect(screen.queryByTestId('google-sign-in-link')).not.toBeInTheDocument();
      expect(container).toBeEmptyDOMElement();
    });

    it.each(['', '0', 'true', 'yes'])('renders nothing when the variable is %j', (value) => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', value);
      render(<GoogleSignInLink />);

      expect(screen.queryByTestId('google-sign-in')).not.toBeInTheDocument();
      expect(screen.queryByTestId('google-sign-in-link')).not.toBeInTheDocument();
    });

    it('renders the wrapper and the link when the variable is "1"', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(<GoogleSignInLink />);

      expect(screen.getByTestId('google-sign-in')).toBeInTheDocument();
      expect(within(screen.getByTestId('google-sign-in')).getByTestId('google-sign-in-link')).toBeInTheDocument();
    });
  });

  describe('when enabled', () => {
    it('is a plain anchor to the API with the default returnTo /dashboard', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(<GoogleSignInLink />);

      const link = screen.getByTestId('google-sign-in-link');
      expect(link.tagName).toBe('A');
      expect(link).toHaveAttribute('href', 'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard');
    });

    it('encodes the returnTo it is given, and a different returnTo gives a different href', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      const first = render(<GoogleSignInLink returnTo="/sets/abc?view=album" />);
      expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
        'href',
        'http://localhost:4000/api/auth/google?returnTo=%2Fsets%2Fabc%3Fview%3Dalbum',
      );
      first.unmount();

      render(<GoogleSignInLink returnTo="/catalog" />);
      expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
        'href',
        'http://localhost:4000/api/auth/google?returnTo=%2Fcatalog',
      );
    });

    it('never links to an unsafe returnTo', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(<GoogleSignInLink returnTo="//evil.com" />);

      expect(screen.getByTestId('google-sign-in-link')).toHaveAttribute(
        'href',
        'http://localhost:4000/api/auth/google?returnTo=%2Fdashboard',
      );
    });

    it('says "Continue with Google" and has a decorative G mark', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(<GoogleSignInLink />);

      const link = screen.getByTestId('google-sign-in-link');
      expect(link).toHaveTextContent('Continue with Google');
      const svg = link.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(screen.getByRole('link', { name: 'Continue with Google' })).toBe(link);
    });

    it('shows the "or" divider in the wrapper', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(<GoogleSignInLink />);

      expect(screen.getByTestId('google-sign-in')).toHaveTextContent('or');
    });

    it('shows the Spanish wording in the es locale', () => {
      vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
      render(
        <I18nProvider initialLocale="es">
          <GoogleSignInLink />
        </I18nProvider>,
      );

      expect(screen.getByTestId('google-sign-in-link')).toHaveTextContent('Continuar con Google');
      expect(screen.getByTestId('google-sign-in-link')).not.toHaveTextContent('Continue with Google');
    });
  });
});
