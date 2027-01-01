/**
 * Tests for: apps/web/src/lib/auth-flow.ts
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Module: auth-flow
 * Covers criteria: #2, #9, #10, #11 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import { PASSWORD_MIN_LENGTH, loginHref, readReturnTo, signupHref, startSetPath } from '@/lib/auth-flow';

const HOSTILE = ['//evil.com', '/\\evil.com', 'https://evil.com'];

describe('readReturnTo', () => {
  it('is /dashboard when there is no returnTo', () => {
    expect(readReturnTo('')).toBe('/dashboard');
    expect(readReturnTo('?reset=success')).toBe('/dashboard');
    expect(readReturnTo('?returnTo=')).toBe('/dashboard');
  });

  it('decodes an in-app path, query included', () => {
    expect(readReturnTo('?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dabc')).toBe(
      '/sets/new?cloneFrom=canonical&cloneFromId=abc',
    );
    expect(readReturnTo('?reset=success&returnTo=%2Fcatalog%2Fcoin-9')).toBe('/catalog/coin-9');
  });

  it.each(HOSTILE)('rejects %s, encoded or not', (value) => {
    expect(readReturnTo(`?returnTo=${encodeURIComponent(value)}`)).toBe('/dashboard');
    expect(readReturnTo(`?returnTo=${value}`)).toBe('/dashboard');
  });
});

describe.each([
  ['signupHref', signupHref, '/signup'],
  ['loginHref', loginHref, '/login'],
] as const)('%s', (_name, href, base) => {
  it('is the bare path without a target or for the default target', () => {
    expect(href()).toBe(base);
    expect(href(undefined)).toBe(base);
    expect(href('/dashboard')).toBe(base);
  });

  it.each(HOSTILE)('never carries %s', (value) => {
    expect(href(value)).toBe(base);
  });

  it('URL-encodes a safe target', () => {
    expect(href('/sets/new?cloneFrom=canonical&cloneFromId=abc')).toBe(
      `${base}?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dabc`,
    );
    expect(href('/catalog/coin-9')).toBe(`${base}?returnTo=%2Fcatalog%2Fcoin-9`);
  });
});

describe('startSetPath', () => {
  it('builds the create-step link for a checklist and for a collector’s set', () => {
    expect(startSetPath('canonical', 'abc')).toBe('/sets/new?cloneFrom=canonical&cloneFromId=abc');
    expect(startSetPath('user', 'xyz')).toBe('/sets/new?cloneFrom=user&cloneFromId=xyz');
  });
});

describe('PASSWORD_MIN_LENGTH', () => {
  it('is 8, like the API', () => {
    expect(PASSWORD_MIN_LENGTH).toBe(8);
  });
});
