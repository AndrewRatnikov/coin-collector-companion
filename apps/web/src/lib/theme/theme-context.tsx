'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import {
  applyThemePreference,
  readThemeCookie,
  themeColorTagsFor,
  writeThemeCookie,
  type ThemePreference,
} from './theme-preference';

export interface ThemeContextValue {
  preference: ThemePreference;
  setPreference: (preference: ThemePreference) => void;
}

// A working default (not `createContext(undefined)`) so components that use the
// switch still render with no `<ThemeProvider>` ancestor, as in existing tests.
const defaultContextValue: ThemeContextValue = {
  preference: 'system',
  setPreference: () => {},
};

const ThemeContext = createContext<ThemeContextValue>(defaultContextValue);

export function useThemePreference(): ThemeContextValue {
  return useContext(ThemeContext);
}

export function ThemeProvider({
  children,
  initialPreference = 'system',
}: {
  children: ReactNode;
  initialPreference?: ThemePreference;
}) {
  const [preference, setPreferenceState] = useState<ThemePreference>(initialPreference);

  // A page opened offline is an older saved one, so it may carry the previous choice: the cookie
  // wins. On a live page the two are equal.
  useEffect(() => {
    const stored = readThemeCookie();
    if (stored) setPreferenceState(stored);
  }, []);

  // Keeps <html> in line with the state (idempotent with setPreference's direct apply).
  useEffect(() => {
    applyThemePreference(preference);
  }, [preference]);

  const setPreference = useCallback((next: ThemePreference) => {
    setPreferenceState(next);
    writeThemeCookie(next);
    applyThemePreference(next);
  }, []);

  const value = useMemo(() => ({ preference, setPreference }), [preference, setPreference]);

  // React 19 hoists these <meta> elements into <head>, on the server and the client.
  return (
    <ThemeContext.Provider value={value}>
      {themeColorTagsFor(preference).map((tag) => (
        <meta
          key={tag.media ?? 'all'}
          name="theme-color"
          content={tag.color}
          media={tag.media}
        />
      ))}
      {children}
    </ThemeContext.Provider>
  );
}
