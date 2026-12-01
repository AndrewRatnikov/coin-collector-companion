/**
 * Tests for: public-sets-view helpers
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract → Helper: apps/web/src/lib/public-sets-view.ts
 * Covers criteria: #18, #20, #21 (from prd.md)
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import {
  PUBLIC_SETS_FILTERS,
  PUBLIC_SETS_PAGE_SIZE,
  PUBLIC_SETS_SEARCH_DEBOUNCE_MS,
  formatPublicSetDate,
  getPublicSetOrigin,
  getPublicSetsRange,
  getPublicSetsTotalPages,
} from '@/lib/public-sets-view';

describe('constants', () => {
  it('has page size 20, a 300 ms debounce and the chips in display order', () => {
    expect(PUBLIC_SETS_PAGE_SIZE).toBe(20);
    expect(PUBLIC_SETS_SEARCH_DEBOUNCE_MS).toBe(300);
    expect([...PUBLIC_SETS_FILTERS]).toEqual(['all', 'checklist', 'collector', 'blank']);
  });
});

describe('getPublicSetOrigin', () => {
  it('is checklist when cloned from a canonical set', () => {
    expect(getPublicSetOrigin({ clonedFromCanonicalId: 'c1', clonedFromUserSetId: null })).toBe('checklist');
  });

  it('is collector when cloned from a user set only', () => {
    expect(getPublicSetOrigin({ clonedFromCanonicalId: null, clonedFromUserSetId: 'u1' })).toBe('collector');
  });

  it('is blank when neither is set', () => {
    expect(getPublicSetOrigin({ clonedFromCanonicalId: null, clonedFromUserSetId: null })).toBe('blank');
  });

  it('prefers checklist when both are set', () => {
    expect(getPublicSetOrigin({ clonedFromCanonicalId: 'c1', clonedFromUserSetId: 'u1' })).toBe('checklist');
  });
});

describe('getPublicSetsTotalPages', () => {
  it.each([
    [0, 20, 1],
    [1, 20, 1],
    [20, 20, 1],
    [21, 20, 2],
    [183, 20, 10],
    [3, 1, 3],
  ])('total %i with limit %i gives %i pages', (total, limit, pages) => {
    expect(getPublicSetsTotalPages(total, limit)).toBe(pages);
  });
});

describe('getPublicSetsRange', () => {
  it('gives the 1-based from and to of a full page', () => {
    expect(getPublicSetsRange(1, 20, 20)).toEqual({ from: 1, to: 20 });
    expect(getPublicSetsRange(2, 20, 20)).toEqual({ from: 21, to: 40 });
  });

  it('ends at the last item of a short page', () => {
    expect(getPublicSetsRange(10, 20, 3)).toEqual({ from: 181, to: 183 });
  });

  it('is 0 to 0 for an empty page', () => {
    expect(getPublicSetsRange(1, 20, 0)).toEqual({ from: 0, to: 0 });
    expect(getPublicSetsRange(4, 20, 0)).toEqual({ from: 0, to: 0 });
  });
});

describe('formatPublicSetDate', () => {
  it('formats a medium date in the locale, from a Date or an ISO string', () => {
    expect(formatPublicSetDate('2026-10-01T12:00:00.000Z', 'en')).toBe('Oct 1, 2026');
    expect(formatPublicSetDate(new Date('2026-10-01T12:00:00.000Z'), 'en')).toBe('Oct 1, 2026');
  });

  it('differs between locales and dates', () => {
    const en = formatPublicSetDate('2026-10-01T12:00:00.000Z', 'en');
    const es = formatPublicSetDate('2026-10-01T12:00:00.000Z', 'es');
    expect(es).not.toBe(en);
    expect(es).toContain('2026');
    expect(formatPublicSetDate('2026-11-15T12:00:00.000Z', 'en')).not.toBe(en);
  });
});
