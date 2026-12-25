/**
 * Tests for: lib/import-source (the remembered source per account)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §4 and § Interface Contract (Web lib: import-source.ts)
 * Covers criteria: #5
 *
 * CONTRACT_GAP: none.
 *
 * fetch is stubbed (no network) for the forced sign-out case.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { apiFetch } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import {
  IMPORT_SOURCE_LABEL_KEYS,
  IMPORT_SOURCE_STORAGE_KEY,
  clearImportSource,
  readImportSource,
  saveImportSource,
} from '@/lib/import-source';

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('remembered import source', () => {
  it('starts as spreadsheet', () => {
    expect(IMPORT_SOURCE_STORAGE_KEY).toBe('ccc-import-source');
    expect(readImportSource('user-1')).toBe('spreadsheet');
    expect(readImportSource(null)).toBe('spreadsheet');
  });

  it('keeps one source per account', () => {
    saveImportSource('user-1', 'colnect');
    saveImportSource('user-2', 'ucoin');

    expect(readImportSource('user-1')).toBe('colnect');
    expect(readImportSource('user-2')).toBe('ucoin');
    expect(readImportSource('user-3')).toBe('spreadsheet');
    expect(JSON.parse(localStorage.getItem(IMPORT_SOURCE_STORAGE_KEY) ?? '{}')).toEqual({
      'user-1': 'colnect',
      'user-2': 'ucoin',
    });
  });

  it('saves nothing without an account', () => {
    saveImportSource(null, 'colnect');
    expect(localStorage.getItem(IMPORT_SOURCE_STORAGE_KEY)).toBeNull();
  });

  it('clears only the given account, and removes the key when none is left', () => {
    saveImportSource('user-1', 'colnect');
    saveImportSource('user-2', 'openNumismat');

    clearImportSource('user-1');
    expect(readImportSource('user-1')).toBe('spreadsheet');
    expect(readImportSource('user-2')).toBe('openNumismat');

    clearImportSource('user-2');
    expect(localStorage.getItem(IMPORT_SOURCE_STORAGE_KEY)).toBeNull();
  });

  it.each(['not json', 'null', '[]', '"colnect"', '{"user-1":"numista"}', '{"user-1":7}'])(
    'falls back to spreadsheet for a stored %s',
    (stored) => {
      localStorage.setItem(IMPORT_SOURCE_STORAGE_KEY, stored);
      expect(readImportSource('user-1')).toBe('spreadsheet');
    },
  );

  it('never throws when storage is unavailable', () => {
    const fail = () => {
      throw new Error('denied');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(fail);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(fail);

    expect(readImportSource('user-1')).toBe('spreadsheet');
    expect(() => saveImportSource('user-1', 'colnect')).not.toThrow();
    expect(() => clearImportSource('user-1')).not.toThrow();
  });

  it('survives a forced sign-out', async () => {
    saveImportSource('user-1', 'colnect');
    setStoredToken('expired');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Unauthorized' }) }),
    );
    vi.spyOn(console, 'error').mockImplementation(() => undefined);

    await expect(apiFetch('/collection')).rejects.toThrow();

    expect(readImportSource('user-1')).toBe('colnect');
  });

  it('has a label key for each source', () => {
    expect(IMPORT_SOURCE_LABEL_KEYS).toEqual({
      spreadsheet: 'import.source.spreadsheet',
      openNumismat: 'import.source.openNumismat',
      colnect: 'import.source.colnect',
      ucoin: 'import.source.ucoin',
    });
  });
});
