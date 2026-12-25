/**
 * Tests for: AccountMenu
 * Contract source: runs/run_20261018_085900/plan.md § Interface Contract → Component: AccountMenu
 *                   runs/run_20261206_215505/plan.md § Interface Contract → Component: AccountMenu (modified)
 * Covers criteria: #2, #3, #4, #5, #12 (from prd.md); #15, #17 (from run_20261206_215505's prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * run_20261202_211025: CurrentUser now requires hasPassword and providers, so the makeUser fixture
 * gains `hasPassword: true, providers: []` (type-only change; no test logic changed).
 *
 * run_20261206_215505: the Theme row sits after the Language row, so the keyboard ORDER gains the three
 * theme radios and ArrowUp from the first item now lands on theme-system after logout (the only two
 * edits to existing tests); a Theme row describe block is added at the end.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AccountMenu } from '@/components/layout/account-menu';
import type { CurrentUser } from '@/lib/auth-api';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';
import { ThemeProvider } from '@/lib/theme/theme-context';
import { readThemeCookie } from '@/lib/theme/theme-preference';

const usePathnameMock = vi.fn(() => '/dashboard');

vi.mock('next/navigation', () => ({
  usePathname: () => usePathnameMock(),
}));

function makeUser(overrides: Partial<CurrentUser> = {}): CurrentUser {
  return {
    id: 'user-1',
    email: 'collector@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    role: 'user',
    hasPassword: true,
    providers: [],
    ...overrides,
  };
}

const onLogout = vi.fn();

function renderMenu(user: CurrentUser | null = makeUser()) {
  return render(
    <I18nProvider>
      <AccountMenu user={user} onLogout={onLogout} />
    </I18nProvider>,
  );
}

function renderMenuWithTheme(initialLocale: 'en' | 'es' = 'en') {
  return render(
    <I18nProvider initialLocale={initialLocale}>
      <ThemeProvider>
        <AccountMenu user={makeUser()} onLogout={onLogout} />
      </ThemeProvider>
    </I18nProvider>,
  );
}

async function openMenu() {
  const user = userEvent.setup();
  renderMenu();
  await user.click(screen.getByTestId('site-nav-account-trigger'));
  return { user, menu: screen.getByTestId('site-nav-account-menu') };
}

async function openMenuWithTheme(initialLocale: 'en' | 'es' = 'en') {
  const user = userEvent.setup();
  renderMenuWithTheme(initialLocale);
  await user.click(screen.getByTestId('site-nav-account-trigger'));
  return { user, menu: screen.getByTestId('site-nav-account-menu') };
}

const ORDER = [
  'site-nav-settings-link',
  'site-nav-my-submissions-link',
  'site-nav-import-link',
  'site-nav-account-language-en',
  'site-nav-account-language-es',
  'site-nav-account-theme-light',
  'site-nav-account-theme-dark',
  'site-nav-account-theme-system',
  'site-nav-logout',
];

describe('AccountMenu', () => {
  beforeEach(() => {
    localStorage.clear();
    onLogout.mockClear();
    usePathnameMock.mockReset();
    usePathnameMock.mockReturnValue('/dashboard');
  });

  afterEach(() => {
    cleanup();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
    document.cookie = 'ccc-theme=; max-age=0; path=/';
    for (const meta of document.head.querySelectorAll('meta[name="theme-color"]')) {
      meta.remove();
    }
  });

  describe('trigger', () => {
    it('shows the avatar initial from the email local part', () => {
      renderMenu();
      expect(screen.getByTestId('site-nav-account-avatar')).toHaveTextContent('C');
    });

    it('shows a different initial for a different user', () => {
      renderMenu(makeUser({ email: 'zed@example.com' }));
      expect(screen.getByTestId('site-nav-account-avatar')).toHaveTextContent('Z');
    });

    it('derives the accessible name, header name and email from the given user', async () => {
      const user = userEvent.setup();
      renderMenu(makeUser({ email: 'zed@example.com' }));
      const trigger = screen.getByTestId('site-nav-account-trigger');
      expect(trigger).toHaveAttribute('aria-label', 'Account menu for zed');

      await user.click(trigger);
      const name = screen.getByTestId('site-nav-account-name');
      const email = screen.getByTestId('site-nav-account-email');
      expect(name).toHaveTextContent('zed');
      expect(email).toHaveTextContent('zed@example.com');
      expect(name).not.toHaveTextContent('collector');
      expect(email).not.toHaveTextContent('collector');
    });

    it('has aria-haspopup=menu and a collapsed state when closed', () => {
      renderMenu();
      const trigger = screen.getByTestId('site-nav-account-trigger');
      expect(trigger).toHaveAttribute('aria-haspopup', 'menu');
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('site-nav-account-menu')).not.toBeInTheDocument();
    });

    it('includes the user name in the accessible name', () => {
      renderMenu();
      const trigger = screen.getByTestId('site-nav-account-trigger');
      expect(trigger).toHaveAttribute('aria-label', 'Account menu for collector');
      expect(screen.getByRole('button', { name: /collector/ })).toBe(trigger);
    });

    it('falls back to a generic name and empty avatar when user is null', () => {
      renderMenu(null);
      expect(screen.getByTestId('site-nav-account-trigger')).toHaveAttribute('aria-label', 'Account menu');
      expect(screen.getByTestId('site-nav-account-avatar')).toHaveTextContent('');
    });

    it('toggles aria-expanded on click', async () => {
      const user = userEvent.setup();
      renderMenu();
      const trigger = screen.getByTestId('site-nav-account-trigger');

      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'true');
      expect(screen.getByTestId('site-nav-account-menu')).toHaveAttribute('role', 'menu');

      await user.click(trigger);
      expect(trigger).toHaveAttribute('aria-expanded', 'false');
      expect(screen.queryByTestId('site-nav-account-menu')).not.toBeInTheDocument();
    });
  });

  describe('menu content', () => {
    it('shows the name and email in a header', async () => {
      const { menu } = await openMenu();
      const header = within(menu).getByTestId('site-nav-account-header');
      expect(within(header).getByTestId('site-nav-account-name')).toHaveTextContent('collector');
      expect(within(header).getByTestId('site-nav-account-email')).toHaveTextContent('collector@example.com');
    });

    it('does not render the header when user is null', async () => {
      const user = userEvent.setup();
      renderMenu(null);
      await user.click(screen.getByTestId('site-nav-account-trigger'));
      expect(screen.queryByTestId('site-nav-account-header')).not.toBeInTheDocument();
    });

    it('lists Settings, My submissions, Import your collection, Log out as menuitems in order for non-admins', async () => {
      const { menu } = await openMenu();
      const items = within(menu).getAllByRole('menuitem');

      expect(items.map((el) => el.getAttribute('data-testid'))).toEqual([
        'site-nav-settings-link',
        'site-nav-my-submissions-link',
        'site-nav-import-link',
        'site-nav-logout',
      ]);
      expect(items[0]).toHaveTextContent('Settings');
      expect(items[0].getAttribute('href')).toBe('/settings');
      expect(items[1]).toHaveTextContent('My submissions');
      expect(items[1].getAttribute('href')).toBe('/catalog/mine');
      expect(items[2]).toHaveTextContent('Import your collection');
      expect(items[2].getAttribute('href')).toBe('/collection/import');
      expect(items[3]).toHaveTextContent('Log out');
    });

    it('does not show an Admin item to non-admins', async () => {
      await openMenu();
      expect(screen.queryByTestId('site-nav-admin-link')).not.toBeInTheDocument();
    });

    it('shows Admin as the first menuitem for admins', async () => {
      const user = userEvent.setup();
      renderMenu(makeUser({ role: 'admin' }));
      await user.click(screen.getByTestId('site-nav-account-trigger'));

      const items = within(screen.getByTestId('site-nav-account-menu')).getAllByRole('menuitem');
      expect(items).toHaveLength(5);
      expect(items[0]).toBe(screen.getByTestId('site-nav-admin-link'));
      expect(items[0].getAttribute('href')).toBe('/admin/submissions');
      expect(items[0]).toHaveTextContent('Admin');
      expect(items[1]).toBe(screen.getByTestId('site-nav-settings-link'));
    });

    it('has a divider before Log out', async () => {
      const { menu } = await openMenu();
      expect(within(menu).getByRole('separator')).toBeInTheDocument();
    });

    it('has a Language group with EN/ES radios, EN checked by default', async () => {
      const { menu } = await openMenu();
      const group = within(menu).getByTestId('site-nav-account-language');
      expect(group).toHaveAttribute('role', 'group');
      expect(screen.getByRole('group', { name: 'Language' })).toBe(group);

      const en = within(group).getByTestId('site-nav-account-language-en');
      const es = within(group).getByTestId('site-nav-account-language-es');
      expect(en).toHaveAttribute('role', 'menuitemradio');
      expect(en).toHaveTextContent('EN');
      expect(en).toHaveAttribute('aria-checked', 'true');
      expect(es).toHaveAttribute('role', 'menuitemradio');
      expect(es).toHaveTextContent('ES');
      expect(es).toHaveAttribute('aria-checked', 'false');
    });

    it('does not include the removed Dashboard or Collection entries', async () => {
      const { menu } = await openMenu();
      const hrefs = within(menu)
        .getAllByRole('menuitem')
        .map((el) => el.getAttribute('href'))
        .filter(Boolean);
      expect(hrefs).not.toContain('/dashboard');
      expect(hrefs).not.toContain('/collection');
    });
  });

  describe('actions', () => {
    it('calls onLogout when Log out is clicked', async () => {
      const { user } = await openMenu();
      await user.click(screen.getByTestId('site-nav-logout'));
      expect(onLogout).toHaveBeenCalledTimes(1);
    });

    it('switches language via the radios, keeps the menu open and persists the choice', async () => {
      const { user } = await openMenu();
      await user.click(screen.getByTestId('site-nav-account-language-es'));

      await waitFor(() => {
        expect(screen.getByTestId('site-nav-account-language-es')).toHaveAttribute('aria-checked', 'true');
      });
      expect(screen.getByTestId('site-nav-account-language-en')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByTestId('site-nav-account-menu')).toBeInTheDocument();
      expect(screen.getByTestId('site-nav-logout')).toHaveTextContent('Cerrar sesión');
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
    });
  });

  describe('closing', () => {
    it('closes on Escape and returns focus to the trigger', async () => {
      const { user } = await openMenu();
      await user.keyboard('{Escape}');
      expect(screen.queryByTestId('site-nav-account-menu')).not.toBeInTheDocument();
      expect(screen.getByTestId('site-nav-account-trigger')).toHaveFocus();
    });

    it('closes on an outside click', async () => {
      const { user } = await openMenu();
      await user.click(document.body);
      expect(screen.queryByTestId('site-nav-account-menu')).not.toBeInTheDocument();
    });

    it('closes when the pathname changes', async () => {
      const user = userEvent.setup();
      const view = renderMenu();
      await user.click(screen.getByTestId('site-nav-account-trigger'));
      expect(screen.getByTestId('site-nav-account-menu')).toBeInTheDocument();

      usePathnameMock.mockReturnValue('/collection');
      view.rerender(
        <I18nProvider>
          <AccountMenu user={makeUser()} onLogout={onLogout} />
        </I18nProvider>,
      );

      await waitFor(() => {
        expect(screen.queryByTestId('site-nav-account-menu')).not.toBeInTheDocument();
      });
    });
  });

  describe('keyboard navigation', () => {
    it('moves focus to the first item when opened', async () => {
      await openMenu();
      expect(screen.getByTestId('site-nav-settings-link')).toHaveFocus();
    });

    it('focuses Admin first for admins', async () => {
      const user = userEvent.setup();
      renderMenu(makeUser({ role: 'admin' }));
      await user.click(screen.getByTestId('site-nav-account-trigger'));
      expect(screen.getByTestId('site-nav-admin-link')).toHaveFocus();
    });

    it('opens from the closed trigger with ArrowDown', async () => {
      const user = userEvent.setup();
      renderMenu();
      screen.getByTestId('site-nav-account-trigger').focus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByTestId('site-nav-account-menu')).toBeInTheDocument();
    });

    it('ArrowDown walks the items in order', async () => {
      const { user } = await openMenu();
      for (let i = 1; i < ORDER.length; i += 1) {
        await user.keyboard('{ArrowDown}');
        expect(screen.getByTestId(ORDER[i])).toHaveFocus();
      }
    });

    it('ArrowDown wraps from the last item to the first', async () => {
      const { user } = await openMenu();
      screen.getByTestId('site-nav-logout').focus();
      await user.keyboard('{ArrowDown}');
      expect(screen.getByTestId('site-nav-settings-link')).toHaveFocus();
    });

    it('ArrowUp moves back and wraps from the first item to the last', async () => {
      const { user } = await openMenu();
      await user.keyboard('{ArrowUp}');
      expect(screen.getByTestId('site-nav-logout')).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(screen.getByTestId('site-nav-account-theme-system')).toHaveFocus();
    });

    it('End and Home jump to the last and first item', async () => {
      const { user } = await openMenu();
      await user.keyboard('{End}');
      expect(screen.getByTestId('site-nav-logout')).toHaveFocus();
      await user.keyboard('{Home}');
      expect(screen.getByTestId('site-nav-settings-link')).toHaveFocus();
    });
  });

  describe('run_20261206_215505 criteria 15, 17: Theme row', () => {
    it('has a Theme group with label "Theme" and the three radios in order', async () => {
      const { menu } = await openMenu();
      const group = within(menu).getByTestId('site-nav-account-theme');

      expect(group).toHaveAttribute('role', 'group');
      expect(screen.getByRole('group', { name: 'Theme' })).toBe(group);
      expect(group).toHaveTextContent('Theme');
      expect(
        within(group)
          .getAllByRole('menuitemradio')
          .map((el) => el.getAttribute('data-testid')),
      ).toEqual(['site-nav-account-theme-light', 'site-nav-account-theme-dark', 'site-nav-account-theme-system']);
    });

    it('is hidden at 900px and wider via its class list', async () => {
      const { menu } = await openMenu();

      expect(within(menu).getByTestId('site-nav-account-theme')).toHaveClass('min-[900px]:hidden');
    });

    it('sits after the Language row and before Log out', async () => {
      const { menu } = await openMenu();
      const language = within(menu).getByTestId('site-nav-account-language-es');
      const light = within(menu).getByTestId('site-nav-account-theme-light');
      const system = within(menu).getByTestId('site-nav-account-theme-system');
      const logout = within(menu).getByTestId('site-nav-logout');

      expect(language.compareDocumentPosition(light) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(system.compareDocumentPosition(logout) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('gives the radios aria-checked (no aria-pressed), 40px wide, with Match device checked by default', async () => {
      const { menu } = await openMenu();
      const light = within(menu).getByTestId('site-nav-account-theme-light');
      const dark = within(menu).getByTestId('site-nav-account-theme-dark');
      const system = within(menu).getByTestId('site-nav-account-theme-system');

      expect(system).toHaveAttribute('aria-checked', 'true');
      expect(light).toHaveAttribute('aria-checked', 'false');
      expect(dark).toHaveAttribute('aria-checked', 'false');
      for (const radio of [light, dark, system]) {
        expect(radio).toHaveAttribute('role', 'menuitemradio');
        expect(radio).not.toHaveAttribute('aria-pressed');
        expect(radio).toHaveClass('w-10');
      }
    });

    it('does not add theme buttons to the plain menuitems', async () => {
      const { menu } = await openMenu();

      expect(within(menu).getAllByRole('menuitem')).toHaveLength(4);
    });

    it('choosing Dark saves the cookie, updates <html>, checks Dark and keeps the menu open', async () => {
      const { user } = await openMenuWithTheme();

      await user.click(screen.getByTestId('site-nav-account-theme-dark'));

      expect(screen.getByTestId('site-nav-account-theme-dark')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('site-nav-account-theme-system')).toHaveAttribute('aria-checked', 'false');
      expect(screen.getByTestId('site-nav-account-menu')).toBeInTheDocument();
      expect(readThemeCookie()).toBe('dark');
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(onLogout).not.toHaveBeenCalled();
    });

    it('choosing Match device after Dark removes data-theme', async () => {
      const { user } = await openMenuWithTheme();

      await user.click(screen.getByTestId('site-nav-account-theme-dark'));
      await user.click(screen.getByTestId('site-nav-account-theme-system'));

      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      expect(screen.getByTestId('site-nav-account-theme-system')).toHaveAttribute('aria-checked', 'true');
      expect(readThemeCookie()).toBe('system');
    });

    it('switching language keeps the theme', async () => {
      const { user } = await openMenuWithTheme();
      await user.click(screen.getByTestId('site-nav-account-theme-dark'));

      await user.click(screen.getByTestId('site-nav-account-language-es'));

      await waitFor(() => {
        expect(screen.getByTestId('site-nav-account-language-es')).toHaveAttribute('aria-checked', 'true');
      });
      expect(screen.getByTestId('site-nav-account-theme-dark')).toHaveAttribute('aria-checked', 'true');
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(readThemeCookie()).toBe('dark');
    });

    it('switching theme keeps the language', async () => {
      const { user } = await openMenuWithTheme();
      await user.click(screen.getByTestId('site-nav-account-language-es'));
      await waitFor(() => {
        expect(screen.getByTestId('site-nav-account-language-es')).toHaveAttribute('aria-checked', 'true');
      });

      await user.click(screen.getByTestId('site-nav-account-theme-light'));

      expect(screen.getByTestId('site-nav-account-theme-light')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('site-nav-account-language-es')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('site-nav-account-language-en')).toHaveAttribute('aria-checked', 'false');
      expect(localStorage.getItem(LOCALE_STORAGE_KEY)).toBe('es');
    });

    it('labels the row in Spanish', async () => {
      await openMenuWithTheme('es');

      const group = screen.getByTestId('site-nav-account-theme');
      expect(group).toHaveAttribute('aria-label', 'Tema');
      expect(group).toHaveTextContent('Tema');
      expect(screen.getByTestId('site-nav-account-theme-light')).toHaveAttribute('aria-label', 'Claro');
      expect(screen.getByTestId('site-nav-account-theme-dark')).toHaveAttribute('aria-label', 'Oscuro');
      expect(screen.getByTestId('site-nav-account-theme-system')).toHaveAttribute(
        'aria-label',
        'Igual que el dispositivo',
      );
    });
  });
});
