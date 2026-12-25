/**
 * Tests for: InstallAppSection
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → InstallAppSection, Approach 9 (copy)
 * Covers criteria: #8, #9, #34 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { renderToString } from 'react-dom/server';
import { InstallAppSection } from '@/components/settings/install-app-section';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { isAppleMobile, isStandalone, useInstallPrompt } from '@/lib/pwa/install-prompt';

vi.mock('@/lib/pwa/install-prompt', () => ({
  useInstallPrompt: vi.fn(),
  isStandalone: vi.fn(),
  isAppleMobile: vi.fn(),
}));

const useInstallPromptMock = vi.mocked(useInstallPrompt);
const isStandaloneMock = vi.mocked(isStandalone);
const isAppleMobileMock = vi.mocked(isAppleMobile);
const promptMock = vi.fn(() => Promise.resolve());

function setup({ canPrompt = false, standalone = false, apple = false }) {
  useInstallPromptMock.mockReturnValue({ canPrompt, prompt: promptMock });
  isStandaloneMock.mockReturnValue(standalone);
  isAppleMobileMock.mockReturnValue(apple);
}

beforeEach(() => {
  promptMock.mockClear();
});

describe('InstallAppSection', () => {
  it('offers a button that opens the browser prompt', () => {
    setup({ canPrompt: true });
    render(<InstallAppSection />);

    const section = screen.getByTestId('settings-install');
    expect(section.tagName).toBe('SECTION');
    expect(section).toHaveTextContent('Install the app');
    expect(section).toHaveTextContent(
      'Open Coin Companion from your home screen and read your saved want lists without a connection.',
    );
    const button = screen.getByTestId('settings-install-button');
    expect(button).toHaveTextContent('Install');
    expect(promptMock).not.toHaveBeenCalled();
    fireEvent.click(button);
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('settings-install-steps')).not.toBeInTheDocument();
  });

  it('shows the two steps and the storage note on iPhone and iPad', () => {
    setup({ apple: true });
    render(<InstallAppSection />);

    const steps = screen.getByTestId('settings-install-steps');
    expect(steps.tagName).toBe('OL');
    expect(within(steps).getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'Tap Share in your browser.',
      'Choose “Add to Home Screen”.',
    ]);
    expect(screen.getByTestId('settings-install')).toHaveTextContent(
      'The installed app has its own storage: sign in there and open each list once while you’re online.',
    );
    expect(screen.queryByTestId('settings-install-button')).not.toBeInTheDocument();
  });

  it('prefers a captured prompt over the steps', () => {
    setup({ canPrompt: true, apple: true });
    render(<InstallAppSection />);

    expect(screen.getByTestId('settings-install-button')).toBeInTheDocument();
    expect(screen.queryByTestId('settings-install-steps')).not.toBeInTheDocument();
  });

  it.each([
    ['installed, with a prompt', { canPrompt: true, standalone: true }],
    ['installed on an iPhone', { apple: true, standalone: true }],
    ['with neither a prompt nor an Apple device', {}],
  ])('renders nothing when %s', (_label, state) => {
    setup(state);

    const { container } = render(<InstallAppSection />);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders nothing on the server', () => {
    setup({ canPrompt: true, apple: true });

    expect(renderToString(<InstallAppSection />)).toBe('');
  });

  it('is in Spanish', () => {
    setup({ apple: true });
    render(
      <I18nProvider initialLocale="es">
        <InstallAppSection />
      </I18nProvider>,
    );

    const section = screen.getByTestId('settings-install');
    expect(section).toHaveTextContent('Instalar la app');
    expect(section).toHaveTextContent(
      'Abre Coin Companion desde tu pantalla de inicio y lee tus listas de faltantes guardadas sin conexión.',
    );
    expect(section).toHaveTextContent('Toca Compartir en tu navegador.');
    expect(section).toHaveTextContent('Elige «Añadir a pantalla de inicio».');
    expect(section).toHaveTextContent(
      'La app instalada tiene su propio almacenamiento: inicia sesión en ella y abre cada lista una vez con conexión.',
    );
  });

  it('is mounted in Settings between the password form and account deletion', () => {
    const here = path.dirname(fileURLToPath(import.meta.url));
    const source = readFileSync(path.resolve(here, '../../app/settings/page.tsx'), 'utf8');
    const install = source.indexOf('<InstallAppSection');

    expect(install).toBeGreaterThan(-1);
    expect(install).toBeLessThan(source.indexOf('<DeleteAccountSection'));
  });
});
