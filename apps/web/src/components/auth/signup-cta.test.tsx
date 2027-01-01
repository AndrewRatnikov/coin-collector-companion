/**
 * Tests for: SignupCta
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Component: SignupCta
 * Covers criteria: #1, #4, #7 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SignupCta } from '@/components/auth/signup-cta';
import { ACCENT_BUTTON_CLASS } from '@/components/ui/button-styles';
import { track } from '@/lib/analytics';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
}));

const trackMock = vi.mocked(track);

beforeEach(() => {
  trackMock.mockReset();
});

describe('SignupCta', () => {
  it('renders the button and the log-in link with the same returnTo', () => {
    render(<SignupCta page="coin" testIdPrefix="coin-detail" label="Add it" returnTo="/catalog/coin-9" />);

    const wrapper = screen.getByTestId('coin-detail-visitor-cta');
    const button = screen.getByTestId('coin-detail-signup-cta');
    const login = screen.getByTestId('coin-detail-login-link');
    expect(wrapper).toContainElement(button);
    expect(wrapper).toContainElement(login);
    expect(button).toHaveTextContent('Add it');
    expect(button).toHaveAttribute('href', '/signup?returnTo=%2Fcatalog%2Fcoin-9');
    expect(button).toHaveClass(...ACCENT_BUTTON_CLASS.split(/\s+/));
    expect(login).toHaveTextContent('Already have an account? Log in');
    expect(login).toHaveAttribute('href', '/login?returnTo=%2Fcatalog%2Fcoin-9');
    expect(button.compareDocumentPosition(login) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('follows its props', () => {
    render(
      <SignupCta
        page="public_set"
        testIdPrefix="public-set"
        label="Start it"
        returnTo="/sets/new?cloneFrom=user&cloneFromId=u1"
      />,
    );

    expect(screen.getByTestId('public-set-signup-cta')).toHaveTextContent('Start it');
    expect(screen.getByTestId('public-set-signup-cta')).toHaveAttribute(
      'href',
      '/signup?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Duser%26cloneFromId%3Du1',
    );
    expect(screen.getByTestId('public-set-login-link')).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Duser%26cloneFromId%3Du1',
    );
  });

  it.each(['checklist', 'public_set', 'coin'] as const)(
    'sends signup_cta_clicked once with only the page kind (%s)',
    async (page) => {
      const user = userEvent.setup();
      render(<SignupCta page={page} testIdPrefix="canonical-set" label="Start" returnTo="/catalog/c1" />);
      expect(trackMock).not.toHaveBeenCalled();

      await user.click(screen.getByTestId('canonical-set-signup-cta'));

      expect(trackMock).toHaveBeenCalledTimes(1);
      expect(trackMock.mock.calls[0]).toStrictEqual(['signup_cta_clicked', { page }]);
    },
  );

  it('sends nothing from the log-in link', async () => {
    const user = userEvent.setup();
    render(<SignupCta page="checklist" testIdPrefix="canonical-set" label="Start" returnTo="/catalog/c1" />);

    await user.click(screen.getByTestId('canonical-set-login-link'));

    expect(trackMock).not.toHaveBeenCalled();
  });

  it('shows the log-in link in Spanish', () => {
    render(
      <I18nProvider initialLocale="es">
        <SignupCta page="coin" testIdPrefix="coin-detail" label="Añadir" returnTo="/catalog/c1" />
      </I18nProvider>,
    );

    expect(screen.getByTestId('coin-detail-login-link')).toHaveTextContent('¿Ya tienes una cuenta? Inicia sesión');
  });
});
