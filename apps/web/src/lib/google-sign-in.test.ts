/**
 * Tests for: lib/google-sign-in
 * Contract source: plan.md § Approach 4a, Interface Contract → Module: google-sign-in.ts
 * Covers criteria: #18, #20
 *
 * CONTRACT_GAP: none.
 *
 * vitest sets NEXT_PUBLIC_API_URL=http://localhost:4000/api; the flag is toggled with vi.stubEnv.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { GOOGLE_SIGN_IN_ERROR_CODES } from '@coin-collector/shared';
import {
  GOOGLE_ERROR_MESSAGE_KEYS,
  googleErrorMessageKey,
  googleSignInUrl,
  isGoogleLoginEnabled,
} from '@/lib/google-sign-in';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('isGoogleLoginEnabled', () => {
  it('is true only for the exact value "1"', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    expect(isGoogleLoginEnabled()).toBe(true);
  });

  it.each(['', '0', 'true', 'yes', ' 1', '1 ', 'TRUE'])('is false for %j', (value) => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', value);
    expect(isGoogleLoginEnabled()).toBe(false);
  });

  it('is false when unset, and is read at call time', () => {
    vi.stubEnv('NEXT_PUBLIC_GOOGLE_LOGIN', '1');
    expect(isGoogleLoginEnabled()).toBe(true);
    vi.unstubAllEnvs();
    delete process.env.NEXT_PUBLIC_GOOGLE_LOGIN;
    expect(isGoogleLoginEnabled()).toBe(false);
  });
});

describe('googleSignInUrl', () => {
  it('defaults returnTo to /dashboard, encoded, on the API base URL', () => {
    expect(googleSignInUrl()).toBe('http://localhost:4000/api/auth/google?returnTo=%2Fdashboard');
  });

  it('encodes a given returnTo', () => {
    expect(googleSignInUrl('/sets/abc?view=album')).toBe(
      'http://localhost:4000/api/auth/google?returnTo=%2Fsets%2Fabc%3Fview%3Dalbum',
    );
    expect(googleSignInUrl('/catalog')).not.toBe(googleSignInUrl('/sets'));
  });

  it.each(['//evil.com', 'https://evil.com', 'javascript:alert(1)', '/\\evil.com'])(
    'replaces the unsafe returnTo %j with /dashboard',
    (raw) => {
      expect(googleSignInUrl(raw)).toBe('http://localhost:4000/api/auth/google?returnTo=%2Fdashboard');
    },
  );
});

describe('GOOGLE_ERROR_MESSAGE_KEYS', () => {
  it('maps each error code to its login.googleError* key', () => {
    expect(GOOGLE_ERROR_MESSAGE_KEYS).toEqual({
      cancelled: 'login.googleErrorCancelled',
      state: 'login.googleErrorState',
      unverified: 'login.googleErrorUnverified',
      failed: 'login.googleErrorFailed',
    });
  });

  it('has an entry for every code the API can send, and no others', () => {
    expect(Object.keys(GOOGLE_ERROR_MESSAGE_KEYS).sort()).toEqual([...GOOGLE_SIGN_IN_ERROR_CODES].sort());
  });
});

describe('googleErrorMessageKey', () => {
  it('returns null for null and the empty string', () => {
    expect(googleErrorMessageKey(null)).toBeNull();
    expect(googleErrorMessageKey('')).toBeNull();
  });

  it.each([
    ['cancelled', 'login.googleErrorCancelled'],
    ['state', 'login.googleErrorState'],
    ['unverified', 'login.googleErrorUnverified'],
    ['failed', 'login.googleErrorFailed'],
  ])('returns the key for the known code %s', (code, key) => {
    expect(googleErrorMessageKey(code)).toBe(key);
  });

  it.each(['nope', 'CANCELLED', 'access_denied', '<script>', 'constructor', '__proto__'])(
    'returns the unknown-error key for %j',
    (code) => {
      expect(googleErrorMessageKey(code)).toBe('login.googleErrorUnknown');
    },
  );
});
