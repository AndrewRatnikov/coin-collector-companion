/**
 * Tests for: PrivacyPage
 * Contract source: runs/run_20261120_225014/plan.md § Interface Contract → Component: PrivacyPage
 *                   runs/run_20261202_211025/plan.md § Interface Contract → Privacy: privacy/page.tsx
 * Covers criteria: #14 (from prd.md), #23 of run_20261202_211025
 *
 * CONTRACT_GAP: none.
 *
 * run_20261202_211025: the page gains the privacy-google section (now four h2 sections), so the
 * "exactly three" assertion becomes four (an expected change); Google section tests are added.
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import PrivacyPage from '@/app/privacy/page';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

describe('PrivacyPage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  describe('rendering without a login', () => {
    it('renders the page root as main with no auth wait', () => {
      render(<PrivacyPage />);

      const root = screen.getByTestId('privacy-page');
      expect(root.tagName).toBe('MAIN');
      expect(within(root).getAllByRole('heading', { level: 1 })).toHaveLength(1);
    });

    it('has an h1 title and an intro paragraph', () => {
      render(<PrivacyPage />);

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Privacy');
      expect(screen.getByTestId('privacy-intro')).toHaveTextContent(en['privacy.intro']);
    });

    it('uses the glossary page width and a limited line length for body text', () => {
      render(<PrivacyPage />);

      expect(screen.getByTestId('privacy-page').className).toContain('max-w-[1080px]');
    });
  });

  describe('sections (English)', () => {
    it('says what the app stores: the account email', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-stored');
      expect(section.tagName).toBe('SECTION');
      expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(en['privacy.storedHeading']);
      expect(section.textContent?.toLowerCase()).toContain('email');
      expect(section).toHaveTextContent(en['privacy.storedBody']);
    });

    it('says the stored data includes the Google account id for Google sign-in', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-stored');
      expect(section).toHaveTextContent('Google account id');
      expect(section).toHaveTextContent('Nothing else.');
    });

    it('says Sentry receives error reports', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-errors');
      expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(en['privacy.errorsHeading']);
      expect(section).toHaveTextContent('Sentry');
      expect(section).toHaveTextContent(en['privacy.errorsBody']);
      expect(section).not.toHaveTextContent('PostHog');
    });

    it('says PostHog counts visits without cookies', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-analytics');
      expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent(en['privacy.analyticsHeading']);
      expect(section).toHaveTextContent('PostHog');
      expect(section).toHaveTextContent('cookies');
      expect(section).toHaveTextContent(en['privacy.analyticsBody']);
      expect(section).not.toHaveTextContent('Sentry');
    });

    it('has exactly four h2 sections inside the page', () => {
      render(<PrivacyPage />);

      const headings = within(screen.getByTestId('privacy-page')).getAllByRole('heading', { level: 2 });
      expect(headings).toHaveLength(4);
    });

    it('says what signing in with Google shares and what is stored', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-google');
      expect(section.tagName).toBe('SECTION');
      expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Signing in with Google');
      expect(section).toHaveTextContent(
        'Google shares your name, your email address and your Google account id with us. We store only the email and the account id.',
      );
      expect(section).toHaveTextContent(en['privacy.googleBody']);
      expect(section).not.toHaveTextContent('Sentry');
      expect(section).not.toHaveTextContent('PostHog');
    });

    it('places the Google section between "what the app stores" and "error reports"', () => {
      render(<PrivacyPage />);

      const stored = screen.getByTestId('privacy-stored');
      const google = screen.getByTestId('privacy-google');
      const errors = screen.getByTestId('privacy-errors');

      expect(stored.compareDocumentPosition(google) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(google.compareDocumentPosition(errors) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  describe('run_20261225_144813 criterion 34: saved want lists sentence', () => {
    const EN = 'Want lists you open are saved on your device and removed when you sign out.';
    const ES = 'Las listas de faltantes que abres se guardan en tu dispositivo y se eliminan al cerrar sesión.';

    it('adds its own paragraph inside "what the app stores" and keeps the existing text', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-stored');
      const paragraph = within(section).getByTestId('privacy-saved-lists');
      expect(paragraph.tagName).toBe('P');
      expect(paragraph.textContent).toBe(EN);
      expect(section).toHaveTextContent(en['privacy.storedBody']);
    });

    it('shows it in Spanish', () => {
      render(
        <I18nProvider initialLocale="es">
          <PrivacyPage />
        </I18nProvider>,
      );

      const section = screen.getByTestId('privacy-stored');
      expect(within(section).getByTestId('privacy-saved-lists').textContent).toBe(ES);
    });
  });

  describe('run_20261226_165951 criterion 34: marked coins kept on the device', () => {
    const EN =
      'Coins you mark as owned on a want list are kept on your device, under your account, until they are saved: the coin’s id, its label and the time you marked it. That record can stay for a while after the coin is saved, so older saved lists stay correct. It is removed when you sign out or delete your account. If the server ends your session, it stays on the device and unsaved coins are sent after you sign in again with the same account.';
    const ES =
      'Las monedas que marcas como en posesión en una lista de faltantes se guardan en tu dispositivo, con tu cuenta, hasta que se envían: el id de la moneda, su descripción y la hora en que la marcaste. Ese registro puede quedarse un tiempo después de enviarse, para que las listas guardadas antes sigan siendo correctas. Se elimina al cerrar sesión o al borrar tu cuenta. Si el servidor cierra tu sesión, se queda en el dispositivo y las monedas pendientes se envían cuando vuelvas a iniciar sesión con la misma cuenta.';

    it('adds a paragraph after the saved lists one, inside "what the app stores"', () => {
      render(<PrivacyPage />);

      const section = screen.getByTestId('privacy-stored');
      const paragraph = within(section).getByTestId('privacy-marked-coins');
      expect(paragraph.tagName).toBe('P');
      expect(paragraph.textContent).toBe(EN);
      expect(
        screen.getByTestId('privacy-saved-lists').compareDocumentPosition(paragraph) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('shows it in Spanish', () => {
      render(
        <I18nProvider initialLocale="es">
          <PrivacyPage />
        </I18nProvider>,
      );

      expect(screen.getByTestId('privacy-marked-coins').textContent).toBe(ES);
    });
  });

  describe('Spanish', () => {
    it('shows the Spanish title and section copy', () => {
      render(
        <I18nProvider initialLocale="es">
          <PrivacyPage />
        </I18nProvider>,
      );

      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Privacidad');
      expect(screen.getByTestId('privacy-intro')).toHaveTextContent(es['privacy.intro']);
      expect(screen.getByTestId('privacy-stored')).toHaveTextContent(es['privacy.storedBody']);
      expect(screen.getByTestId('privacy-errors')).toHaveTextContent('Sentry');
      expect(screen.getByTestId('privacy-analytics')).toHaveTextContent('PostHog');
      expect(screen.getByTestId('privacy-analytics')).not.toHaveTextContent(en['privacy.analyticsBody']);
    });

    it('shows the Spanish Google section, not the English one', () => {
      render(
        <I18nProvider initialLocale="es">
          <PrivacyPage />
        </I18nProvider>,
      );

      const section = screen.getByTestId('privacy-google');
      expect(within(section).getByRole('heading', { level: 2 })).toHaveTextContent('Iniciar sesión con Google');
      expect(section).toHaveTextContent(es['privacy.googleBody']);
      expect(section).toHaveTextContent('Solo guardamos el correo y el id de la cuenta.');
      expect(section).not.toHaveTextContent(en['privacy.googleBody']);
    });
  });
});
