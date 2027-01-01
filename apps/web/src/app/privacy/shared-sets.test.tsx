/**
 * Tests for: the shared sets paragraph on PrivacyPage
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → Privacy page
 * Covers criteria: #28
 *
 * CONTRACT_GAPs: none
 */

import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import PrivacyPage from '@/app/privacy/page';
import { I18nProvider } from '@/lib/i18n/i18n-context';

const EN =
  'Anyone can open a set you build and see its list of coins. Which of those coins you own and which are missing becomes public only if you turn on “Show my progress” for that set. You can turn it off at any time.';
const ES =
  'Cualquiera puede abrir una colección que crees y ver su lista de monedas. Cuáles tienes y cuáles te faltan solo se hace público si activas «Mostrar mi progreso» en esa colección. Puedes desactivarlo cuando quieras.';

describe('PrivacyPage: shared sets', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('adds a paragraph after the marked coins one, inside "what the app stores", with no new heading', () => {
    render(<PrivacyPage />);

    const section = screen.getByTestId('privacy-stored');
    const paragraph = within(section).getByTestId('privacy-shared-sets');
    expect(paragraph.tagName).toBe('P');
    expect(paragraph.textContent).toBe(EN);
    expect(
      screen.getByTestId('privacy-marked-coins').compareDocumentPosition(paragraph) &
        Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(within(section).getAllByRole('heading', { level: 2 })).toHaveLength(1);
  });

  it('shows it in Spanish', () => {
    render(
      <I18nProvider initialLocale="es">
        <PrivacyPage />
      </I18nProvider>,
    );

    expect(screen.getByTestId('privacy-shared-sets').textContent).toBe(ES);
  });
});
