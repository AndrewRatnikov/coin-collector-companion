import {
  GOOGLE_SIGN_IN_ERROR_CODES,
  sanitizeReturnTo,
  type GoogleSignInErrorCode,
} from '@coin-collector/shared';
import type { MessageKey } from '@/lib/i18n/locales/en';

/**
 * True only when NEXT_PUBLIC_GOOGLE_LOGIN === '1'. Read at call time and written out literally
 * so Next inlines it into the client bundle.
 */
export function isGoogleLoginEnabled(): boolean {
  return process.env.NEXT_PUBLIC_GOOGLE_LOGIN === '1';
}

/** The API route that starts "Continue with Google", with a validated returnTo. */
export function googleSignInUrl(returnTo?: string): string {
  const base = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');
  return `${base}/auth/google?returnTo=${encodeURIComponent(sanitizeReturnTo(returnTo))}`;
}

/** The message shown on /login for each `?error=` code GET /auth/google/callback can send. */
export const GOOGLE_ERROR_MESSAGE_KEYS: Record<GoogleSignInErrorCode, MessageKey> = {
  cancelled: 'login.googleErrorCancelled',
  state: 'login.googleErrorState',
  unverified: 'login.googleErrorUnverified',
  failed: 'login.googleErrorFailed',
};

function isGoogleSignInErrorCode(code: string): code is GoogleSignInErrorCode {
  return (GOOGLE_SIGN_IN_ERROR_CODES as readonly string[]).includes(code);
}

/** null for no code; the code's key for a known code; 'login.googleErrorUnknown' for anything else. */
export function googleErrorMessageKey(code: string | null): MessageKey | null {
  if (code === null || code === '') {
    return null;
  }
  return isGoogleSignInErrorCode(code) ? GOOGLE_ERROR_MESSAGE_KEYS[code] : 'login.googleErrorUnknown';
}
