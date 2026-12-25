/**
 * Tests for: apps/web/src/app/layout.tsx (source-text checks for the theme cookie)
 * Contract source: runs/run_20261206_215505/plan.md § Interface Contract → Root layout (modified)
 * Covers criteria: #10, #11, #12 (from prd.md)
 *
 * Nothing renders RootLayout under vitest (it is an async server component reading next/headers), so
 * these checks read the source text, the same way layout-locale.test.ts does.
 *
 * CONTRACT_GAPs: none
 */

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const here = path.dirname(fileURLToPath(import.meta.url));
const layoutSource = readFileSync(path.join(here, 'layout.tsx'), 'utf-8');

describe('layout.tsx: theme cookie on first paint', () => {
  it('imports the theme helpers from @/lib/theme/theme-preference', () => {
    const match = /import\s*\{([^}]+)\}\s*from\s*'@\/lib\/theme\/theme-preference';/.exec(layoutSource);
    expect(match).not.toBeNull();
    const names = (match?.[1] ?? '').split(',').map((s) => s.trim());
    for (const name of ['THEME_COOKIE_NAME', 'colorSchemeFor', 'parseThemePreference', 'themeAttributeFor']) {
      expect(names).toContain(name);
    }
  });

  it('imports ThemeProvider from @/lib/theme/theme-context', () => {
    expect(layoutSource).toContain("import { ThemeProvider } from '@/lib/theme/theme-context';");
  });

  it('reads the ccc-theme cookie by its exported name and parses it', () => {
    expect(layoutSource).toContain(
      'const themePreference = parseThemePreference(cookieStore.get(THEME_COOKIE_NAME)?.value);',
    );
  });

  it('puts data-theme and color-scheme on <html>, after lang and className', () => {
    expect(layoutSource).toMatch(/<html\s+lang=\{locale\}\s+className=\{/);
    expect(layoutSource).toContain('data-theme={themeAttributeFor(themePreference)}');
    expect(layoutSource).toContain('style={{ colorScheme: colorSchemeFor(themePreference) }}');

    const lang = layoutSource.indexOf('lang={locale}');
    const className = layoutSource.indexOf('className={', lang);
    const dataTheme = layoutSource.indexOf('data-theme={themeAttributeFor(themePreference)}');
    const style = layoutSource.indexOf('style={{ colorScheme:');
    expect(lang).toBeGreaterThan(-1);
    expect(className).toBeGreaterThan(lang);
    expect(dataTheme).toBeGreaterThan(className);
    expect(style).toBeGreaterThan(className);
  });

  it('never hard-codes a data-theme value on <html>', () => {
    expect(layoutSource).not.toContain('data-theme="');
    expect(layoutSource).not.toContain("data-theme='");
  });

  it('wraps the tree in ThemeProvider with the parsed preference, inside I18nProvider', () => {
    const i18nOpen = layoutSource.indexOf('<I18nProvider initialLocale={locale}>');
    const themeOpen = layoutSource.indexOf('<ThemeProvider initialPreference={themePreference}>');
    const themeClose = layoutSource.indexOf('</ThemeProvider>');
    const i18nClose = layoutSource.indexOf('</I18nProvider>');

    expect(i18nOpen).toBeGreaterThan(-1);
    expect(themeOpen).toBeGreaterThan(i18nOpen);
    expect(themeClose).toBeGreaterThan(themeOpen);
    expect(i18nClose).toBeGreaterThan(themeClose);
  });

  it('keeps QueryProvider (and so SiteNav and the page) and SiteFooter inside ThemeProvider', () => {
    const themeOpen = layoutSource.indexOf('<ThemeProvider initialPreference={themePreference}>');
    const themeClose = layoutSource.indexOf('</ThemeProvider>');
    const query = layoutSource.indexOf('<QueryProvider>');
    const footer = layoutSource.indexOf('<SiteFooter />');

    expect(query).toBeGreaterThan(themeOpen);
    expect(query).toBeLessThan(themeClose);
    expect(footer).toBeGreaterThan(themeOpen);
    expect(footer).toBeLessThan(themeClose);
  });

  it('does not use Next viewport / themeColor (ThemeProvider renders the theme-color tags)', () => {
    // run_20261225_144813: a viewport export is allowed, but it may set only viewportFit (safe areas).
    expect(layoutSource).toMatch(
      /export const viewport(?:\s*:\s*Viewport)?\s*=\s*\{\s*viewportFit:\s*'cover',?\s*\}(?:\s+satisfies\s+Viewport)?;/,
    );
    expect(layoutSource).not.toContain('generateViewport');
    expect(layoutSource).not.toContain('themeColor');
  });

  it('leaves the locale handling as it was', () => {
    expect(layoutSource).toContain('parseLocale(cookieStore.get(LOCALE_COOKIE_NAME)?.value)');
    expect(layoutSource).toContain('<I18nProvider initialLocale={locale}>');
    expect(layoutSource).not.toContain('lang="en"');
  });
});
