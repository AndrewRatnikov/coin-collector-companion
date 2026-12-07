/**
 * Tests for: SiteFooter
 * Contract source: runs/run_20261018_085900/plan.md § Interface Contract → Component: SiteFooter
 *                   runs/run_20261120_225014/plan.md § Interface Contract → Component: SiteFooter (modified)
 *                   runs/run_20261206_215505/plan.md § Interface Contract → Component: SiteFooter (modified)
 * Covers criteria: #8 (from prd.md; Help omitted per plan D1), and #14 of run_20261120_225014 (Privacy link);
 *                  #14, #18 of run_20261206_215505 (signed-out phone theme switch)
 *
 * run_20261120_225014: a third footer link (site-footer-privacy-link, /privacy) is added, so the
 * "exactly the two footer nav links" test becomes "exactly the three". Every other test is unchanged.
 *
 * run_20261206_215505: next/navigation's usePathname is mocked (the footer now re-checks the stored
 * token when the pathname changes); the existing tests are unchanged and a theme switch block is added.
 *
 * CONTRACT_GAP: none.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { SiteFooter } from '@/components/layout/site-footer';
import { clearStoredToken, setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { ThemeProvider } from '@/lib/theme/theme-context';
import { readThemeCookie } from '@/lib/theme/theme-preference';

const usePathnameMock = vi.fn(() => '/');

vi.mock('next/navigation', () => ({
  usePathname: () => usePathnameMock(),
}));

describe('SiteFooter', () => {
  beforeEach(() => {
    localStorage.clear();
    usePathnameMock.mockReturnValue('/');
  });

  it('renders a footer nav named "Footer" inside the footer', () => {
    render(<SiteFooter />);

    const footer = screen.getByTestId('site-footer');
    const nav = screen.getByTestId('site-footer-nav');
    expect(footer).toContainElement(nav);
    expect(screen.getByRole('navigation', { name: 'Footer' })).toBe(nav);
  });

  it('links Glossary to /glossary', () => {
    render(<SiteFooter />);

    const link = screen.getByTestId('site-footer-glossary-link');
    expect(link).toHaveTextContent('Glossary');
    expect(link.getAttribute('href')).toBe('/glossary');
  });

  it('links Send feedback to /settings/feedback', () => {
    render(<SiteFooter />);

    const link = screen.getByTestId('site-footer-feedback-link');
    expect(link).toHaveTextContent('Send feedback');
    expect(link.getAttribute('href')).toBe('/settings/feedback');
  });

  it('links Privacy to /privacy, inside the footer nav', () => {
    render(<SiteFooter />);

    const link = screen.getByTestId('site-footer-privacy-link');
    expect(link).toHaveTextContent('Privacy');
    expect(link.getAttribute('href')).toBe('/privacy');
    expect(screen.getByTestId('site-footer-nav')).toContainElement(link);
  });

  it('shows Privacidad in Spanish', () => {
    render(
      <I18nProvider initialLocale="es">
        <SiteFooter />
      </I18nProvider>,
    );

    expect(screen.getByTestId('site-footer-privacy-link')).toHaveTextContent('Privacidad');
    expect(screen.getByTestId('site-footer-privacy-link').getAttribute('href')).toBe('/privacy');
  });

  it('contains exactly the three footer nav links, privacy last', () => {
    render(<SiteFooter />);

    const hrefs = within(screen.getByTestId('site-footer-nav'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/glossary', '/settings/feedback', '/privacy']);
  });

  it('keeps the Wikipedia attribution', () => {
    render(<SiteFooter />);

    const footer = screen.getByTestId('site-footer');
    expect(footer.textContent).toContain('Wikipedia');
    expect(footer.textContent).toContain('CC BY-SA 4.0');
  });
});

describe('SiteFooter: signed-out phone theme switch (run_20261206_215505, criteria 14, 18)', () => {
  beforeEach(() => {
    localStorage.clear();
    usePathnameMock.mockReturnValue('/');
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

  it('renders no switch in the server HTML (the stored-token check has not run)', () => {
    const html = renderToString(<SiteFooter />);

    expect(html).toContain('site-footer');
    expect(html).not.toContain('site-footer-theme');
  });

  it('shows the switch after mount when there is no stored token', async () => {
    render(<SiteFooter />);

    const group = await screen.findByTestId('site-footer-theme');
    expect(group).toHaveAttribute('role', 'group');
    expect(group).toHaveAttribute('aria-label', 'Theme');
    expect(screen.getByTestId('site-footer')).toContainElement(group);
    expect(screen.getByTestId('site-footer-theme-light')).toBeInTheDocument();
    expect(screen.getByTestId('site-footer-theme-dark')).toBeInTheDocument();
    expect(screen.getByTestId('site-footer-theme-system')).toBeInTheDocument();
  });

  it('shows the visible "Theme" label and keeps the switch outside the footer nav links', async () => {
    render(<SiteFooter />);

    const group = await screen.findByTestId('site-footer-theme');
    expect(group).toHaveTextContent('Theme');
    expect(screen.getByTestId('site-footer-nav')).not.toContainElement(group);
    const hrefs = within(screen.getByTestId('site-footer-nav'))
      .getAllByRole('link')
      .map((a) => a.getAttribute('href'));
    expect(hrefs).toEqual(['/glossary', '/settings/feedback', '/privacy']);
  });

  it('wraps the switch so it is hidden at 900px and wider', async () => {
    render(<SiteFooter />);

    const group = await screen.findByTestId('site-footer-theme');
    expect(group.parentElement).toHaveClass('min-[900px]:hidden');
  });

  it('uses the toolbar variant: aria-pressed, with Match device pressed by default', async () => {
    render(<SiteFooter />);

    await screen.findByTestId('site-footer-theme');
    expect(screen.getByTestId('site-footer-theme-system')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('site-footer-theme-light')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('site-footer-theme-dark')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('site-footer-theme-dark')).not.toHaveAttribute('role');
  });

  it('never shows the switch when a token is stored', async () => {
    setStoredToken('tok-abc');
    render(<SiteFooter />);

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(screen.getByTestId('site-footer')).toBeInTheDocument();
    expect(screen.queryByTestId('site-footer-theme')).not.toBeInTheDocument();
    expect(screen.queryByTestId('site-footer-theme-dark')).not.toBeInTheDocument();
  });

  it('re-checks the token when the pathname changes: log out shows it, log in hides it', async () => {
    setStoredToken('tok-abc');
    usePathnameMock.mockReturnValue('/dashboard');
    const view = render(<SiteFooter />);
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByTestId('site-footer-theme')).not.toBeInTheDocument();

    clearStoredToken();
    usePathnameMock.mockReturnValue('/login');
    view.rerender(<SiteFooter />);
    expect(await screen.findByTestId('site-footer-theme')).toBeInTheDocument();

    setStoredToken('tok-def');
    usePathnameMock.mockReturnValue('/dashboard');
    view.rerender(<SiteFooter />);
    await waitFor(() => {
      expect(screen.queryByTestId('site-footer-theme')).not.toBeInTheDocument();
    });
  });

  it('clicking Dark under a ThemeProvider saves the cookie, updates <html> and presses Dark', async () => {
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <SiteFooter />
      </ThemeProvider>,
    );

    await user.click(await screen.findByTestId('site-footer-theme-dark'));

    expect(screen.getByTestId('site-footer-theme-dark')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('site-footer-theme-system')).toHaveAttribute('aria-pressed', 'false');
    expect(readThemeCookie()).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  it('shows the label and button names in Spanish', async () => {
    render(
      <I18nProvider initialLocale="es">
        <SiteFooter />
      </I18nProvider>,
    );

    const group = await screen.findByTestId('site-footer-theme');
    expect(group).toHaveTextContent('Tema');
    expect(screen.getByTestId('site-footer-theme-light')).toHaveAttribute('aria-label', 'Claro');
    expect(screen.getByTestId('site-footer-theme-dark')).toHaveAttribute('aria-label', 'Oscuro');
    expect(screen.getByTestId('site-footer-theme-system')).toHaveAttribute('aria-label', 'Igual que el dispositivo');
  });
});
