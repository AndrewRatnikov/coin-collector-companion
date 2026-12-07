// Shared by the server root layout (which reads the cookie with `cookies()`)
// and the client ThemeProvider (which writes it). No 'use client' and no
// module-level `window`/`document` access, so the server can import it.

export const THEME_PREFERENCES = ['light', 'dark', 'system'] as const;
export type ThemePreference = (typeof THEME_PREFERENCES)[number];
export type ColorScheme = 'light' | 'dark' | 'light dark';
export interface ThemeColorTag {
  color: string;
  media?: string;
}

export const THEME_COOKIE_NAME = 'ccc-theme';

/** One year, in seconds. */
export const THEME_COOKIE_MAX_AGE = 31536000;

export const THEME_COLOR_LIGHT = '#f3f2f2';
export const THEME_COLOR_DARK = '#1a1815';

export function isThemePreference(value: unknown): value is ThemePreference {
  return typeof value === 'string' && (THEME_PREFERENCES as readonly string[]).includes(value);
}

/** 'system' for undefined, null, '' or any unknown value. */
export function parseThemePreference(value: string | null | undefined): ThemePreference {
  return isThemePreference(value) ? value : 'system';
}

/** The preference stored in the cookie, or null when the cookie is absent or invalid. */
export function readThemeCookie(cookieString: string = document.cookie): ThemePreference | null {
  for (const part of cookieString.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    if (part.slice(0, eq).trim() !== THEME_COOKIE_NAME) continue;
    const value = part.slice(eq + 1).trim();
    return isThemePreference(value) ? value : null;
  }
  return null;
}

export function writeThemeCookie(preference: ThemePreference): void {
  document.cookie = `${THEME_COOKIE_NAME}=${preference}; path=/; max-age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`;
}

/** 'light' and 'dark' map to themselves; 'system' has no data-theme attribute. */
export function themeAttributeFor(preference: ThemePreference): 'light' | 'dark' | undefined {
  return preference === 'system' ? undefined : preference;
}

export function colorSchemeFor(preference: ThemePreference): ColorScheme {
  return preference === 'system' ? 'light dark' : preference;
}

export function themeColorTagsFor(preference: ThemePreference): ThemeColorTag[] {
  if (preference === 'light') return [{ color: THEME_COLOR_LIGHT }];
  if (preference === 'dark') return [{ color: THEME_COLOR_DARK }];
  return [
    { color: THEME_COLOR_LIGHT, media: '(prefers-color-scheme: light)' },
    { color: THEME_COLOR_DARK, media: '(prefers-color-scheme: dark)' },
  ];
}

/**
 * Sets root's data-theme (removed for 'system') and its color-scheme style.
 * Touches nothing else on the element.
 */
export function applyThemePreference(
  preference: ThemePreference,
  root: HTMLElement = document.documentElement,
): void {
  const attribute = themeAttributeFor(preference);
  if (attribute) {
    root.setAttribute('data-theme', attribute);
  } else {
    root.removeAttribute('data-theme');
  }
  root.style.colorScheme = colorSchemeFor(preference);
}
