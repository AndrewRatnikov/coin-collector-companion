'use client';

import { useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { sanitizeReturnTo } from '@coin-collector/shared';
import { refreshAccessToken } from '@/lib/auth-api';
import { getFirstTouchChannel, track } from '@/lib/analytics';
import { useTranslation } from '@/lib/i18n/i18n-context';

// Where GET /auth/google/callback lands after a successful Google sign-in. The API has already
// set the refresh cookie; this page trades it for an access token through the existing refresh
// flow, then routes to the (re-validated) returnTo. No token ever travels in the URL.
export default function AuthCallbackPage() {
  const router = useRouter();
  const { t } = useTranslation();
  // StrictMode runs mount effects twice. Two concurrent refreshes with the same cookie would
  // trip refresh-token reuse detection and revoke the session family, so run exactly once.
  // No cleanup-based cancellation: the first run must be allowed to finish.
  const started = useRef(false);

  useEffect(() => {
    if (started.current) {
      return;
    }
    started.current = true;

    const params = new URLSearchParams(window.location.search);
    const returnTo = sanitizeReturnTo(params.get('returnTo') ?? undefined);
    const isNewUser = params.get('new') === '1';

    void (async () => {
      try {
        await refreshAccessToken();
      } catch {
        router.replace('/login?error=failed');
        return;
      }
      if (isNewUser) {
        track('user_signed_up', { channel: getFirstTouchChannel(), method: 'google' });
      }
      router.replace(returnTo);
    })();
  }, [router]);

  return (
    <main
      data-testid="auth-callback-page"
      className="mx-auto flex w-full max-w-[420px] flex-1 flex-col items-stretch justify-center gap-8 px-6 py-16 text-[var(--color-text)]"
    >
      <p role="status" className="text-center text-sm">
        {t('authCallback.signingIn')}
      </p>
    </main>
  );
}
