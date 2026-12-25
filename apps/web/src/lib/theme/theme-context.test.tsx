/**
 * Tests for: ThemeProvider, useThemePreference
 * Contract source: runs/run_20261206_215505/plan.md § Interface Contract → Component: ThemeProvider / useThemePreference
 * Covers criteria: #9, #11, #13, #14 (from prd.md)
 *
 * The contract declares no testids for the provider, so a tiny consumer renders buttons that call
 * setPreference; they are found by role and name. Assertions read document.documentElement,
 * document.head and document.cookie.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { ThemeProvider, useThemePreference } from '@/lib/theme/theme-context';
import { readThemeCookie } from '@/lib/theme/theme-preference';

function Consumer() {
  const { preference, setPreference } = useThemePreference();
  return (
    <div>
      <p>Current: {preference}</p>
      <button type="button" onClick={() => setPreference('light')}>
        Choose light
      </button>
      <button type="button" onClick={() => setPreference('dark')}>
        Choose dark
      </button>
      <button type="button" onClick={() => setPreference('system')}>
        Choose system
      </button>
    </div>
  );
}

function resetDocument() {
  const root = document.documentElement;
  root.removeAttribute('data-theme');
  root.style.colorScheme = '';
  document.cookie = 'ccc-theme=; max-age=0; path=/';
  for (const meta of document.head.querySelectorAll('meta[name="theme-color"]')) {
    meta.remove();
  }
}

function themeColorMetas() {
  return Array.from(document.head.querySelectorAll('meta[name="theme-color"]')).map((meta) => ({
    content: meta.getAttribute('content'),
    media: meta.getAttribute('media'),
  }));
}

describe('ThemeProvider', () => {
  beforeEach(() => {
    localStorage.clear();
    resetDocument();
  });

  afterEach(() => {
    cleanup();
    resetDocument();
  });

  describe('initial preference', () => {
    it('defaults to system: no data-theme, color-scheme "light dark"', () => {
      render(
        <ThemeProvider>
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getByText('Current: system')).toBeInTheDocument();
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      expect(document.documentElement.style.colorScheme).toBe('light dark');
    });

    it('mounting with initialPreference="dark" leaves data-theme="dark" and color-scheme: dark on <html>', () => {
      render(
        <ThemeProvider initialPreference="dark">
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getByText('Current: dark')).toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(document.documentElement.getAttribute('style')).toContain('color-scheme: dark');
    });

    it('mounting with initialPreference="light" overrides a stale data-theme', () => {
      document.documentElement.setAttribute('data-theme', 'dark');

      render(
        <ThemeProvider initialPreference="light">
          <Consumer />
        </ThemeProvider>,
      );

      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
      expect(document.documentElement.style.colorScheme).toBe('light');
    });

    it('renders its children', () => {
      render(
        <ThemeProvider>
          <p>Child content</p>
        </ThemeProvider>,
      );

      expect(screen.getByText('Child content')).toBeInTheDocument();
    });
  });

  describe('run_20261225_144813 criterion 26: the stored theme wins over an older saved page', () => {
    it.each([
      ['dark', 'light', 'dark'],
      ['light', 'dark', 'light'],
    ] as const)('applies the %s cookie over initialPreference="%s"', (cookie, initial, expected) => {
      document.cookie = `ccc-theme=${cookie}; path=/`;

      render(
        <ThemeProvider initialPreference={initial}>
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getByText(`Current: ${expected}`)).toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-theme')).toBe(expected);
      expect(themeColorMetas()).toHaveLength(1);
    });

    it('applies a system cookie over an older dark page', () => {
      document.cookie = 'ccc-theme=system; path=/';

      render(
        <ThemeProvider initialPreference="dark">
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getByText('Current: system')).toBeInTheDocument();
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      expect(themeColorMetas()).toHaveLength(2);
    });

    it('ignores a cookie that is not a valid preference', () => {
      document.cookie = 'ccc-theme=purple; path=/';

      render(
        <ThemeProvider initialPreference="dark">
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getByText('Current: dark')).toBeInTheDocument();
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    });
  });

  describe('theme-color meta tags', () => {
    it('renders one tag with no media attribute for dark', () => {
      render(
        <ThemeProvider initialPreference="dark">
          <Consumer />
        </ThemeProvider>,
      );

      expect(themeColorMetas()).toEqual([{ content: '#1a1815', media: null }]);
    });

    it('renders one tag with no media attribute for light', () => {
      render(
        <ThemeProvider initialPreference="light">
          <Consumer />
        </ThemeProvider>,
      );

      expect(themeColorMetas()).toEqual([{ content: '#f3f2f2', media: null }]);
    });

    it('renders two media-scoped tags for system', () => {
      render(
        <ThemeProvider initialPreference="system">
          <Consumer />
        </ThemeProvider>,
      );

      expect(themeColorMetas()).toEqual([
        { content: '#f3f2f2', media: '(prefers-color-scheme: light)' },
        { content: '#1a1815', media: '(prefers-color-scheme: dark)' },
      ]);
    });

    it('replaces the tags immediately when the preference changes', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider initialPreference="system">
          <Consumer />
        </ThemeProvider>,
      );
      expect(themeColorMetas()).toHaveLength(2);

      await user.click(screen.getByRole('button', { name: 'Choose dark' }));
      expect(themeColorMetas()).toEqual([{ content: '#1a1815', media: null }]);

      await user.click(screen.getByRole('button', { name: 'Choose light' }));
      expect(themeColorMetas()).toEqual([{ content: '#f3f2f2', media: null }]);

      await user.click(screen.getByRole('button', { name: 'Choose system' }));
      expect(themeColorMetas()).toHaveLength(2);
    });
  });

  describe('setPreference', () => {
    it('saves the cookie, updates data-theme and color-scheme, and the consumer state', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider>
          <Consumer />
        </ThemeProvider>,
      );
      expect(readThemeCookie()).toBeNull();

      await user.click(screen.getByRole('button', { name: 'Choose dark' }));

      expect(screen.getByText('Current: dark')).toBeInTheDocument();
      expect(readThemeCookie()).toBe('dark');
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
      expect(document.documentElement.style.colorScheme).toBe('dark');

      await user.click(screen.getByRole('button', { name: 'Choose light' }));

      expect(screen.getByText('Current: light')).toBeInTheDocument();
      expect(readThemeCookie()).toBe('light');
      expect(document.documentElement.getAttribute('data-theme')).toBe('light');
      expect(document.documentElement.style.colorScheme).toBe('light');
    });

    it('Match device removes data-theme, restores "light dark" and saves system', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider initialPreference="dark">
          <Consumer />
        </ThemeProvider>,
      );
      expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

      await user.click(screen.getByRole('button', { name: 'Choose system' }));

      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
      expect(document.documentElement.style.colorScheme).toBe('light dark');
      expect(readThemeCookie()).toBe('system');
      expect(screen.getByText('Current: system')).toBeInTheDocument();
    });

    it('never touches localStorage or the locale cookie', async () => {
      document.cookie = 'ccc-locale=es; path=/';
      const user = userEvent.setup();
      render(
        <ThemeProvider>
          <Consumer />
        </ThemeProvider>,
      );

      await user.click(screen.getByRole('button', { name: 'Choose dark' }));

      expect(localStorage.length).toBe(0);
      expect(document.cookie).toContain('ccc-locale=es');
      expect(document.cookie).toContain('ccc-theme=dark');
      document.cookie = 'ccc-locale=; max-age=0; path=/';
    });
  });

  describe('shared state', () => {
    it('gives every consumer under one provider the same preference', async () => {
      const user = userEvent.setup();
      render(
        <ThemeProvider>
          <Consumer />
          <Consumer />
        </ThemeProvider>,
      );

      expect(screen.getAllByText('Current: system')).toHaveLength(2);

      await user.click(screen.getAllByRole('button', { name: 'Choose dark' })[1]);

      expect(screen.getAllByText('Current: dark')).toHaveLength(2);
      expect(screen.queryByText('Current: system')).not.toBeInTheDocument();
    });
  });

  describe('without a provider', () => {
    it('returns a working default: system preference and a no-op setPreference', async () => {
      const user = userEvent.setup();
      render(<Consumer />);

      expect(screen.getByText('Current: system')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'Choose dark' }));

      expect(screen.getByText('Current: system')).toBeInTheDocument();
      expect(readThemeCookie()).toBeNull();
      expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
    });
  });
});
