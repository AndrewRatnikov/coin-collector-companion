/**
 * Tests for: theme-preference
 * Contract source: runs/run_20261206_215505/plan.md § Interface Contract → Module: theme preference
 * Covers criteria: #8, #9, #10, #11, #13 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  THEME_COLOR_DARK,
  THEME_COLOR_LIGHT,
  THEME_COOKIE_MAX_AGE,
  THEME_COOKIE_NAME,
  THEME_PREFERENCES,
  applyThemePreference,
  colorSchemeFor,
  isThemePreference,
  parseThemePreference,
  readThemeCookie,
  themeAttributeFor,
  themeColorTagsFor,
  writeThemeCookie,
} from '@/lib/theme/theme-preference';

function clearCookie() {
  document.cookie = 'ccc-theme=; max-age=0; path=/';
}

describe('constants', () => {
  it('lists light, dark and system', () => {
    expect([...THEME_PREFERENCES]).toEqual(['light', 'dark', 'system']);
  });

  it('uses the ccc-theme cookie with a one-year max age', () => {
    expect(THEME_COOKIE_NAME).toBe('ccc-theme');
    expect(THEME_COOKIE_MAX_AGE).toBe(31536000);
  });

  it('has the light and dark theme-color values', () => {
    expect(THEME_COLOR_LIGHT).toBe('#f3f2f2');
    expect(THEME_COLOR_DARK).toBe('#1a1815');
  });
});

describe('isThemePreference', () => {
  it('accepts exactly the three preferences', () => {
    expect(isThemePreference('light')).toBe(true);
    expect(isThemePreference('dark')).toBe(true);
    expect(isThemePreference('system')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isThemePreference('blue')).toBe(false);
    expect(isThemePreference('Dark')).toBe(false);
    expect(isThemePreference('')).toBe(false);
    expect(isThemePreference(undefined)).toBe(false);
    expect(isThemePreference(null)).toBe(false);
    expect(isThemePreference(1)).toBe(false);
  });
});

describe('parseThemePreference', () => {
  it('returns the preference for a valid value', () => {
    expect(parseThemePreference('light')).toBe('light');
    expect(parseThemePreference('dark')).toBe('dark');
    expect(parseThemePreference('system')).toBe('system');
  });

  it('falls back to system for undefined, null, empty or unknown values', () => {
    expect(parseThemePreference(undefined)).toBe('system');
    expect(parseThemePreference(null)).toBe('system');
    expect(parseThemePreference('')).toBe('system');
    expect(parseThemePreference('blue')).toBe('system');
    expect(parseThemePreference('DARK')).toBe('system');
  });
});

describe('readThemeCookie', () => {
  beforeEach(clearCookie);
  afterEach(clearCookie);

  it('reads the preference out of a cookie string with other cookies around it', () => {
    expect(readThemeCookie('a=b; ccc-theme=dark; c=d')).toBe('dark');
    expect(readThemeCookie('ccc-theme=light')).toBe('light');
    expect(readThemeCookie('ccc-locale=es; ccc-theme=system')).toBe('system');
  });

  it('returns null when the cookie is absent', () => {
    expect(readThemeCookie('')).toBeNull();
    expect(readThemeCookie('a=b; c=d')).toBeNull();
    expect(readThemeCookie('ccc-locale=es')).toBeNull();
  });

  it('returns null for an invalid or empty value', () => {
    expect(readThemeCookie('ccc-theme=blue')).toBeNull();
    expect(readThemeCookie('ccc-theme=')).toBeNull();
  });

  it('does not match a cookie whose name only ends with ccc-theme', () => {
    expect(readThemeCookie('xccc-theme=dark')).toBeNull();
  });

  it('defaults to document.cookie', () => {
    expect(readThemeCookie()).toBeNull();

    document.cookie = 'ccc-theme=dark; path=/';
    expect(readThemeCookie()).toBe('dark');

    document.cookie = 'ccc-theme=light; path=/';
    expect(readThemeCookie()).toBe('light');
  });
});

describe('writeThemeCookie', () => {
  beforeEach(clearCookie);
  afterEach(() => {
    vi.restoreAllMocks();
    clearCookie();
  });

  it('assigns exactly the documented cookie string for dark', () => {
    const setter = vi.spyOn(Document.prototype, 'cookie', 'set');

    writeThemeCookie('dark');

    expect(setter).toHaveBeenCalledTimes(1);
    expect(setter.mock.calls[0][0]).toBe('ccc-theme=dark; path=/; max-age=31536000; SameSite=Lax');
  });

  it('writes the preference it was given (light and system differ from dark)', () => {
    const setter = vi.spyOn(Document.prototype, 'cookie', 'set');

    writeThemeCookie('light');
    writeThemeCookie('system');

    expect(setter.mock.calls[0][0]).toBe('ccc-theme=light; path=/; max-age=31536000; SameSite=Lax');
    expect(setter.mock.calls[1][0]).toBe('ccc-theme=system; path=/; max-age=31536000; SameSite=Lax');
  });

  it('is not HttpOnly and not Secure', () => {
    const setter = vi.spyOn(Document.prototype, 'cookie', 'set');

    writeThemeCookie('dark');

    const written = String(setter.mock.calls[0][0]);
    expect(written).not.toMatch(/HttpOnly/i);
    expect(written).not.toMatch(/Secure/i);
  });

  it('round-trips through readThemeCookie', () => {
    writeThemeCookie('dark');
    expect(readThemeCookie()).toBe('dark');

    writeThemeCookie('system');
    expect(readThemeCookie()).toBe('system');

    writeThemeCookie('light');
    expect(readThemeCookie()).toBe('light');
  });

  it('does not touch the ccc-locale cookie', () => {
    document.cookie = 'ccc-locale=es; path=/';

    writeThemeCookie('dark');

    expect(document.cookie).toContain('ccc-locale=es');
    document.cookie = 'ccc-locale=; max-age=0; path=/';
  });
});

describe('themeAttributeFor', () => {
  it('maps light and dark to themselves and system to no attribute', () => {
    expect(themeAttributeFor('light')).toBe('light');
    expect(themeAttributeFor('dark')).toBe('dark');
    expect(themeAttributeFor('system')).toBeUndefined();
  });
});

describe('colorSchemeFor', () => {
  it('maps light and dark to themselves and system to "light dark"', () => {
    expect(colorSchemeFor('light')).toBe('light');
    expect(colorSchemeFor('dark')).toBe('dark');
    expect(colorSchemeFor('system')).toBe('light dark');
  });
});

describe('themeColorTagsFor', () => {
  it('gives one light tag for light', () => {
    expect(themeColorTagsFor('light')).toEqual([{ color: '#f3f2f2' }]);
    expect(themeColorTagsFor('light')[0].media).toBeUndefined();
  });

  it('gives one dark tag for dark', () => {
    expect(themeColorTagsFor('dark')).toEqual([{ color: '#1a1815' }]);
    expect(themeColorTagsFor('dark')[0].media).toBeUndefined();
  });

  it('gives two media-scoped tags for system, light first', () => {
    expect(themeColorTagsFor('system')).toEqual([
      { color: '#f3f2f2', media: '(prefers-color-scheme: light)' },
      { color: '#1a1815', media: '(prefers-color-scheme: dark)' },
    ]);
  });

  it('builds the tags from the exported colour constants', () => {
    expect(themeColorTagsFor('light')[0].color).toBe(THEME_COLOR_LIGHT);
    expect(themeColorTagsFor('dark')[0].color).toBe(THEME_COLOR_DARK);
  });
});

describe('applyThemePreference', () => {
  let root: HTMLElement;

  beforeEach(() => {
    root = document.createElement('div');
  });

  afterEach(() => {
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.style.colorScheme = '';
  });

  it('sets data-theme and color-scheme for dark', () => {
    applyThemePreference('dark', root);

    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
    expect(root.getAttribute('style')).toContain('color-scheme: dark');
  });

  it('sets data-theme and color-scheme for light (different from dark)', () => {
    applyThemePreference('light', root);

    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.style.colorScheme).toBe('light');
  });

  it('removes data-theme for system and sets color-scheme to "light dark"', () => {
    applyThemePreference('dark', root);
    expect(root.hasAttribute('data-theme')).toBe(true);

    applyThemePreference('system', root);

    expect(root.hasAttribute('data-theme')).toBe(false);
    expect(root.style.colorScheme).toBe('light dark');
  });

  it('switches back and forth without leaving the previous value behind', () => {
    applyThemePreference('dark', root);
    applyThemePreference('light', root);
    expect(root.getAttribute('data-theme')).toBe('light');
    expect(root.style.colorScheme).toBe('light');

    applyThemePreference('dark', root);
    expect(root.getAttribute('data-theme')).toBe('dark');
    expect(root.style.colorScheme).toBe('dark');
  });

  it('touches nothing else on the element', () => {
    root.setAttribute('lang', 'es');
    root.className = 'h-full antialiased';
    root.style.backgroundColor = 'red';

    applyThemePreference('dark', root);

    expect(root.getAttribute('lang')).toBe('es');
    expect(root.className).toBe('h-full antialiased');
    expect(root.style.backgroundColor).toBe('red');
  });

  it('defaults to document.documentElement', () => {
    applyThemePreference('dark');

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.documentElement.style.colorScheme).toBe('dark');

    applyThemePreference('system');

    expect(document.documentElement.hasAttribute('data-theme')).toBe(false);
  });
});
