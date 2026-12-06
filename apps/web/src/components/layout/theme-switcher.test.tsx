/**
 * Tests for: ThemeSwitcher
 * Contract source: runs/run_20261206_215505/plan.md § Interface Contract → Component: ThemeSwitcher
 * Covers criteria: #13, #14, #16, #17, #19 (from prd.md)
 *
 * Only the three testid prefixes named in the contract are used: theme-switcher (toolbar),
 * site-nav-account-theme (menu) and site-footer-theme (label / className variations).
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeSwitcher, type ThemeSwitcherProps } from '@/components/layout/theme-switcher';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { ThemeProvider } from '@/lib/theme/theme-context';
import { readThemeCookie, type ThemePreference } from '@/lib/theme/theme-preference';

interface Options {
  locale?: 'en' | 'es';
  initialPreference?: ThemePreference;
}

function renderSwitcher(props: Partial<ThemeSwitcherProps> = {}, options: Options = {}) {
  return render(
    <I18nProvider initialLocale={options.locale ?? 'en'}>
      <ThemeProvider initialPreference={options.initialPreference}>
        <ThemeSwitcher testIdPrefix="theme-switcher" {...props} />
      </ThemeProvider>
    </I18nProvider>,
  );
}

function buttons(prefix = 'theme-switcher') {
  return {
    light: screen.getByTestId(`${prefix}-light`),
    dark: screen.getByTestId(`${prefix}-dark`),
    system: screen.getByTestId(`${prefix}-system`),
  };
}

afterEach(() => {
  cleanup();
  document.documentElement.removeAttribute('data-theme');
  document.documentElement.style.colorScheme = '';
  document.cookie = 'ccc-theme=; max-age=0; path=/';
  for (const meta of document.head.querySelectorAll('meta[name="theme-color"]')) {
    meta.remove();
  }
  localStorage.clear();
});

describe('ThemeSwitcher: structure', () => {
  it('is a group labelled "Theme" with the root testid', () => {
    renderSwitcher();

    const group = screen.getByTestId('theme-switcher');
    expect(group).toHaveAttribute('role', 'group');
    expect(group).toHaveAttribute('aria-label', 'Theme');
    expect(screen.getByRole('group', { name: 'Theme' })).toBe(group);
  });

  it('has three buttons in the order Light, Dark, Match device', () => {
    renderSwitcher();

    const group = screen.getByTestId('theme-switcher');
    const { light, dark, system } = buttons();
    expect(within(group).getAllByRole('button')).toEqual([light, dark, system]);
    for (const button of [light, dark, system]) {
      expect(button).toHaveAttribute('type', 'button');
    }
  });

  it('gives each button an aria-label and a title with its name', () => {
    renderSwitcher();

    const { light, dark, system } = buttons();
    expect(light).toHaveAttribute('aria-label', 'Light');
    expect(light).toHaveAttribute('title', 'Light');
    expect(dark).toHaveAttribute('aria-label', 'Dark');
    expect(dark).toHaveAttribute('title', 'Dark');
    expect(system).toHaveAttribute('aria-label', 'Match device');
    expect(system).toHaveAttribute('title', 'Match device');
  });

  it('holds only an aria-hidden 16px stroke icon in each button, three different icons', () => {
    renderSwitcher();

    const { light, dark, system } = buttons();
    const icons = [light, dark, system].map((button) => {
      expect(button).toHaveTextContent('');
      const svg = button.querySelector('svg');
      expect(svg).not.toBeNull();
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('viewBox', '0 0 16 16');
      expect(svg).toHaveAttribute('fill', 'none');
      expect(svg).toHaveAttribute('stroke', 'currentColor');
      return svg?.innerHTML ?? '';
    });
    expect(new Set(icons).size).toBe(3);
  });

  it('is icon-only without showLabel: the group has no text', () => {
    renderSwitcher();

    expect(screen.getByTestId('theme-switcher')).toHaveTextContent('');
  });

  it('shows an aria-hidden "Theme" label before the buttons with showLabel', () => {
    renderSwitcher({ testIdPrefix: 'site-footer-theme', showLabel: true });

    const group = screen.getByTestId('site-footer-theme');
    expect(group).toHaveTextContent('Theme');
    const label = within(group).getByText('Theme');
    expect(label).toHaveAttribute('aria-hidden', 'true');
    const first = within(group).getAllByRole('button')[0];
    expect(label.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('appends className to the group classes', () => {
    renderSwitcher({ testIdPrefix: 'site-footer-theme', className: 'px-3 min-[900px]:hidden' });

    const group = screen.getByTestId('site-footer-theme');
    expect(group).toHaveClass('px-3', 'min-[900px]:hidden');
  });

  it('prefixes the button testids with the given testIdPrefix', () => {
    renderSwitcher({ testIdPrefix: 'site-footer-theme' });

    expect(screen.getByTestId('site-footer-theme-light')).toBeInTheDocument();
    expect(screen.getByTestId('site-footer-theme-dark')).toBeInTheDocument();
    expect(screen.getByTestId('site-footer-theme-system')).toBeInTheDocument();
    expect(screen.queryByTestId('theme-switcher-light')).not.toBeInTheDocument();
  });
});

describe('ThemeSwitcher: toolbar variant (default)', () => {
  it('marks Match device pressed by default and the others not', () => {
    renderSwitcher();

    const { light, dark, system } = buttons();
    expect(system).toHaveAttribute('aria-pressed', 'true');
    expect(light).toHaveAttribute('aria-pressed', 'false');
    expect(dark).toHaveAttribute('aria-pressed', 'false');
  });

  it('shows the preference, not the resolved theme: Dark pressed for initialPreference "dark"', () => {
    renderSwitcher({}, { initialPreference: 'dark' });

    const { light, dark, system } = buttons();
    expect(dark).toHaveAttribute('aria-pressed', 'true');
    expect(light).toHaveAttribute('aria-pressed', 'false');
    expect(system).toHaveAttribute('aria-pressed', 'false');
  });

  it('is 32px wide per button and does not use the menu roles', () => {
    renderSwitcher();

    for (const button of Object.values(buttons())) {
      expect(button).toHaveClass('w-8');
      expect(button).not.toHaveAttribute('role');
      expect(button).not.toHaveAttribute('aria-checked');
    }
  });

  it('styles the pressed button with the text background and bg icon, the others transparent', () => {
    renderSwitcher({}, { initialPreference: 'light' });

    const { light, dark } = buttons();
    expect(light).toHaveClass('bg-[var(--color-text)]', 'text-[var(--color-bg)]');
    expect(dark).not.toHaveClass('bg-[var(--color-text)]');
    expect(dark).toHaveClass('bg-transparent');
  });

  it('click Dark: pressed moves, cookie is saved and <html> updates at once', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    const { light, dark, system } = buttons();

    await user.click(dark);

    expect(dark).toHaveAttribute('aria-pressed', 'true');
    expect(light).toHaveAttribute('aria-pressed', 'false');
    expect(system).toHaveAttribute('aria-pressed', 'false');
    expect(readThemeCookie()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');
  });

  it('click Light after Dark gives light values (the two clicks differ)', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    const { light, dark } = buttons();

    await user.click(dark);
    await user.click(light);

    expect(light).toHaveAttribute('aria-pressed', 'true');
    expect(dark).toHaveAttribute('aria-pressed', 'false');
    expect(readThemeCookie()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.documentElement.style.colorScheme).toBe('light');
  });

  it('click Match device removes data-theme and saves system', async () => {
    const user = userEvent.setup();
    renderSwitcher({}, { initialPreference: 'dark' });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    await user.click(buttons().system);

    expect(buttons().system).toHaveAttribute('aria-pressed', 'true');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    expect(document.documentElement.style.colorScheme).toBe('light dark');
    expect(readThemeCookie()).toBe('system');
  });

  it('updates the theme-color tags on click', async () => {
    const user = userEvent.setup();
    renderSwitcher();
    expect(document.head.querySelectorAll('meta[name="theme-color"]')).toHaveLength(2);

    await user.click(buttons().dark);

    const metas = document.head.querySelectorAll('meta[name="theme-color"]');
    expect(metas).toHaveLength(1);
    expect(metas[0]).toHaveAttribute('content', '#1a1815');
  });
});

describe('ThemeSwitcher: menu variant', () => {
  it('uses menuitemradio with aria-checked and no aria-pressed', () => {
    renderSwitcher({ testIdPrefix: 'site-nav-account-theme', variant: 'menu' });

    const { light, dark, system } = buttons('site-nav-account-theme');
    for (const button of [light, dark, system]) {
      expect(button).toHaveAttribute('role', 'menuitemradio');
      expect(button).not.toHaveAttribute('aria-pressed');
    }
    expect(system).toHaveAttribute('aria-checked', 'true');
    expect(light).toHaveAttribute('aria-checked', 'false');
    expect(dark).toHaveAttribute('aria-checked', 'false');
  });

  it('is 40px wide per button', () => {
    renderSwitcher({ testIdPrefix: 'site-nav-account-theme', variant: 'menu' });

    for (const button of Object.values(buttons('site-nav-account-theme'))) {
      expect(button).toHaveClass('w-10');
      expect(button).not.toHaveClass('w-8');
    }
  });

  it('moves aria-checked and saves the cookie on click', async () => {
    const user = userEvent.setup();
    renderSwitcher({ testIdPrefix: 'site-nav-account-theme', variant: 'menu', showLabel: true });
    const { light, dark, system } = buttons('site-nav-account-theme');

    await user.click(dark);

    expect(dark).toHaveAttribute('aria-checked', 'true');
    expect(system).toHaveAttribute('aria-checked', 'false');
    expect(light).toHaveAttribute('aria-checked', 'false');
    expect(readThemeCookie()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('shows the Theme label with showLabel', () => {
    renderSwitcher({ testIdPrefix: 'site-nav-account-theme', variant: 'menu', showLabel: true });

    expect(screen.getByTestId('site-nav-account-theme')).toHaveTextContent('Theme');
  });
});

describe('ThemeSwitcher: Spanish', () => {
  it('labels the group "Tema" and the buttons Claro / Oscuro / Igual que el dispositivo', () => {
    renderSwitcher({}, { locale: 'es' });

    expect(screen.getByTestId('theme-switcher')).toHaveAttribute('aria-label', 'Tema');
    const { light, dark, system } = buttons();
    expect(light).toHaveAttribute('aria-label', 'Claro');
    expect(light).toHaveAttribute('title', 'Claro');
    expect(dark).toHaveAttribute('aria-label', 'Oscuro');
    expect(dark).toHaveAttribute('title', 'Oscuro');
    expect(system).toHaveAttribute('aria-label', 'Igual que el dispositivo');
    expect(system).toHaveAttribute('title', 'Igual que el dispositivo');
  });

  it('shows "Tema" as the visible label with showLabel', () => {
    renderSwitcher({ testIdPrefix: 'site-footer-theme', showLabel: true }, { locale: 'es' });

    expect(screen.getByTestId('site-footer-theme')).toHaveTextContent('Tema');
    expect(screen.getByTestId('site-footer-theme')).not.toHaveTextContent('Theme');
  });
});

describe('ThemeSwitcher: without a ThemeProvider', () => {
  it('renders with Match device pressed and clicking changes nothing', async () => {
    const user = userEvent.setup();
    render(<ThemeSwitcher testIdPrefix="theme-switcher" />);

    await user.click(screen.getByTestId('theme-switcher-dark'));

    expect(screen.getByTestId('theme-switcher-system')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('theme-switcher-dark')).toHaveAttribute('aria-pressed', 'false');
    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });
});
