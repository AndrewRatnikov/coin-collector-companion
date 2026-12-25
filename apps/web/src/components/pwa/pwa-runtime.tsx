'use client';

import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { sendPendingLogout } from '@/lib/auth-api';
import { getStoredToken } from '@/lib/auth-token';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  OFFLINE_PATH,
  SERVICE_WORKER_ENABLED,
  saveShell,
  shellVariant,
  startServiceWorker,
} from '@/lib/pwa/service-worker';
import { savedListPaths } from '@/lib/saved-lists';
import { useThemePreference } from '@/lib/theme/theme-context';

let started = false;

function startOnce(): void {
  if (started) return;
  started = true;
  void startServiceWorker();
}

/** Someone has signed in on this browser: a token is stored, or the worker already runs. */
function usesWorker(): boolean {
  if (getStoredToken() !== null) return true;
  return 'serviceWorker' in navigator && Boolean(navigator.serviceWorker.controller);
}

/**
 * Starts the service worker, keeps the stored /offline page in the current language and theme, and
 * sends a sign-out the server hasn't heard about. Renders nothing.
 */
export function PwaRuntime() {
  const pathname = usePathname();
  const { locale } = useTranslation();
  const { preference } = useThemePreference();
  const savedVariant = useRef<string | null>(null);

  // Runs on each pathname because signing in is an in-app navigation, not a page load.
  useEffect(() => {
    // Switched off: this call removes the worker, also for a visitor who has signed out.
    if (!SERVICE_WORKER_ENABLED) startOnce();
    if (!usesWorker()) return;
    startOnce();

    const variant = shellVariant(locale, preference);
    if (savedVariant.current === variant) return;
    const changed = savedVariant.current !== null;
    savedVariant.current = variant;
    void saveShell(OFFLINE_PATH, variant);
    // The list pages store themselves when they load; only a change needs it here.
    if (changed && savedListPaths().includes(pathname)) void saveShell(pathname, variant);
  }, [pathname, locale, preference]);

  // Not on /auth/*: it would race the refresh of the Google callback.
  const onAuthPage = pathname.startsWith('/auth/');
  useEffect(() => {
    if (onAuthPage) return undefined;
    const send = () => void sendPendingLogout();
    send();
    window.addEventListener('online', send);
    return () => window.removeEventListener('online', send);
  }, [onAuthPage]);

  return null;
}
