/**
 * Tests for: sanitizeReturnTo and the Google sign-in constants of @coin-collector/shared
 * Contract source: plan.md § Interface Contract → Shared: packages/shared/src/index.ts
 * Covers criteria: #8, #16, #20
 *
 * CONTRACT_GAP: none.
 *
 * packages/shared has no test runner (.claude/rules/monorepo.md), so its exports are tested here.
 */

import { describe, expect, it } from 'vitest';
import {
  AUTH_PROVIDERS,
  DEFAULT_RETURN_TO,
  GOOGLE_SIGN_IN_ERROR_CODES,
  RETURN_TO_MAX_LENGTH,
  sanitizeReturnTo,
} from '@coin-collector/shared';

describe('constants', () => {
  it('exports the default path, the length cap, the providers and the error codes', () => {
    expect(DEFAULT_RETURN_TO).toBe('/dashboard');
    expect(RETURN_TO_MAX_LENGTH).toBe(512);
    expect([...AUTH_PROVIDERS]).toEqual(['google']);
    expect([...GOOGLE_SIGN_IN_ERROR_CODES]).toEqual(['cancelled', 'state', 'unverified', 'failed']);
  });
});

describe('sanitizeReturnTo', () => {
  it.each(['/sets/abc?view=album', '/', '/dashboard', '/catalog?q=lincoln&page=2', '/sets#top', '/%2F%2Fevil.com'])(
    'accepts the in-app path %j unchanged',
    (path) => {
      expect(sanitizeReturnTo(path)).toBe(path);
    },
  );

  it.each([
    '//evil.com',
    '//',
    '/\\evil.com',
    '/a\\b',
    'https://evil.com',
    'http://evil.com/x',
    'javascript:alert(1)',
    'data:text/html,hi',
    'evil.com',
    'dashboard',
    '',
    ' /sets',
    '/a b',
    '/a\tb',
    '/a\nb',
    '/a\rb',
    '/a\u0000b',
    '/a\u007fb',
    '/a b',
  ])('falls back to /dashboard for %j', (raw) => {
    expect(sanitizeReturnTo(raw)).toBe('/dashboard');
  });

  it.each([undefined, null, 42, true, {}, ['/x'], () => '/x'])('falls back to /dashboard for non-string %j', (raw) => {
    expect(sanitizeReturnTo(raw)).toBe('/dashboard');
  });

  it('accepts a path of exactly 512 characters and rejects 513', () => {
    const atLimit = '/' + 'a'.repeat(511);
    const overLimit = '/' + 'a'.repeat(512);

    expect(atLimit).toHaveLength(512);
    expect(sanitizeReturnTo(atLimit)).toBe(atLimit);
    expect(sanitizeReturnTo(overLimit)).toBe('/dashboard');
  });

  it.each(['/.//evil.com', '/..//evil.com', '/%2e//evil.com', '/././/evil.com', '/a/..//evil.com'])(
    'rejects %j, which a browser normalizes to a path starting with "//"',
    (raw) => {
      expect(sanitizeReturnTo(raw)).toBe('/dashboard');
    },
  );

  it.each(['/sets/new?cloneFrom=canonical&cloneFromId=x#top', '/a/../b', '/./sets'])(
    'returns %j exactly as passed, with its query, hash and dot segments',
    (path) => {
      expect(sanitizeReturnTo(path)).toBe(path);
    },
  );

  it('does not decode percent-encoded sequences, so an encoded double slash stays a normal path', () => {
    expect(sanitizeReturnTo('/%2F%2Fevil.com')).toBe('/%2F%2Fevil.com');
    expect(sanitizeReturnTo('/%5Cevil.com')).toBe('/%5Cevil.com');
  });
});
