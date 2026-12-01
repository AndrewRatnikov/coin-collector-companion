/**
 * Tests for: canonical-sets-view helpers
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract → Helper: apps/web/src/lib/canonical-sets-view.ts
 * Covers criteria: #9, #10, #11, #15 (from prd.md)
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import type { CanonicalSetSummary } from '@coin-collector/shared';
import {
  CANONICAL_SETS_FILTERS,
  CANONICAL_SETS_SORTS,
  DEFAULT_CANONICAL_SETS_SORT,
  countCanonicalSetsBySize,
  filterCanonicalSets,
  getCanonicalSizeBand,
  sortCanonicalSets,
} from '@/lib/canonical-sets-view';

function set(id: string, name: string, coinCount: number): CanonicalSetSummary {
  return { id, name, description: null, source: 'seed-template', templateVersion: 'v1', coinCount };
}

const MORGAN = set('s1', 'Morgan Dollars', 98);
const PEACE = set('s2', 'Peace Dollars', 24);
const LINCOLN = set('s3', 'Lincoln Cents 1909-2025', 187);
const KEYS = set('s4', 'Lincoln Wheat Key Dates', 25);
const SPANISH = set('s5', 'Colección Océano', 26);
const ALL = [MORGAN, PEACE, LINCOLN, KEYS, SPANISH];

describe('constants', () => {
  it('lists the chips and sorts in display order with name as the default sort', () => {
    expect([...CANONICAL_SETS_FILTERS]).toEqual(['all', 'small', 'medium', 'large']);
    expect([...CANONICAL_SETS_SORTS]).toEqual(['name', 'most-coins', 'fewest-coins']);
    expect(DEFAULT_CANONICAL_SETS_SORT).toBe('name');
  });
});

describe('getCanonicalSizeBand', () => {
  it.each([
    [0, 'small'],
    [1, 'small'],
    [25, 'small'],
    [26, 'medium'],
    [100, 'medium'],
    [101, 'large'],
    [500, 'large'],
  ])('puts %i coins in %s', (coinCount, band) => {
    expect(getCanonicalSizeBand(coinCount)).toBe(band);
  });
});

describe('countCanonicalSetsBySize', () => {
  it('counts all plus one count per band', () => {
    expect(countCanonicalSetsBySize(ALL)).toEqual({ all: 5, small: 2, medium: 2, large: 1 });
  });

  it('gives different counts for different input', () => {
    expect(countCanonicalSetsBySize([LINCOLN])).toEqual({ all: 1, small: 0, medium: 0, large: 1 });
    expect(countCanonicalSetsBySize([])).toEqual({ all: 0, small: 0, medium: 0, large: 0 });
  });

  it('does not throw on a set without coinCount; it counts in all but in no band', () => {
    const legacy = { id: 'old', name: 'Old', description: null, source: 'x', templateVersion: 'v1' } as unknown as CanonicalSetSummary;
    expect(countCanonicalSetsBySize([legacy, MORGAN])).toEqual({ all: 2, small: 0, medium: 1, large: 0 });
  });
});

describe('filterCanonicalSets', () => {
  it('keeps everything for the all chip and a blank query, as a new array in input order', () => {
    const result = filterCanonicalSets(ALL, 'all', '');
    expect(result).toEqual(ALL);
    expect(result).not.toBe(ALL);
  });

  it.each([
    ['small', ['s2', 's4']],
    ['medium', ['s1', 's5']],
    ['large', ['s3']],
  ] as const)('keeps only the %s band', (filter, ids) => {
    expect(filterCanonicalSets(ALL, filter, '').map((s) => s.id)).toEqual(ids);
  });

  it('matches a substring of the name, ignoring case', () => {
    expect(filterCanonicalSets(ALL, 'all', 'DOLLARS').map((s) => s.id)).toEqual(['s1', 's2']);
    expect(filterCanonicalSets(ALL, 'all', 'lincoln').map((s) => s.id)).toEqual(['s3', 's4']);
  });

  it('trims the query and treats whitespace only as blank', () => {
    expect(filterCanonicalSets(ALL, 'all', '  morgan  ').map((s) => s.id)).toEqual(['s1']);
    expect(filterCanonicalSets(ALL, 'all', '   ')).toHaveLength(5);
  });

  it('ignores diacritics in both directions', () => {
    expect(filterCanonicalSets(ALL, 'all', 'coleccion oceano').map((s) => s.id)).toEqual(['s5']);
    expect(filterCanonicalSets(ALL, 'all', 'Colección').map((s) => s.id)).toEqual(['s5']);
  });

  it('applies the chip first, then the search', () => {
    expect(filterCanonicalSets(ALL, 'small', 'lincoln').map((s) => s.id)).toEqual(['s4']);
    expect(filterCanonicalSets(ALL, 'large', 'morgan')).toEqual([]);
  });

  it('searches the name given by nameOf instead of set.name', () => {
    const nameOf = (s: CanonicalSetSummary) => (s.id === 's1' ? 'Moneda de plata' : s.name);
    expect(filterCanonicalSets(ALL, 'all', 'plata', nameOf).map((s) => s.id)).toEqual(['s1']);
    expect(filterCanonicalSets(ALL, 'all', 'morgan', nameOf)).toEqual([]);
  });

  it('does not change the input', () => {
    const copy = [...ALL];
    filterCanonicalSets(ALL, 'small', 'peace');
    expect(ALL).toEqual(copy);
  });
});

describe('sortCanonicalSets', () => {
  const ids = (sets: CanonicalSetSummary[]) => sets.map((s) => s.id);

  it('sorts by name A-Z', () => {
    expect(ids(sortCanonicalSets(ALL, 'name', 'en'))).toEqual(['s5', 's3', 's4', 's1', 's2']);
  });

  it('sorts by most coins first and fewest coins first (different outputs)', () => {
    const most = ids(sortCanonicalSets(ALL, 'most-coins', 'en'));
    const fewest = ids(sortCanonicalSets(ALL, 'fewest-coins', 'en'));
    expect(most).toEqual(['s3', 's1', 's5', 's4', 's2']);
    expect(fewest).toEqual(['s2', 's4', 's5', 's1', 's3']);
    expect(most).not.toEqual(fewest);
  });

  it('breaks a coin-count tie by name, then by id', () => {
    const a = set('b-id', 'Alpha', 40);
    const b = set('a-id', 'Beta', 40);
    const c = set('c-id', 'Beta', 40);
    expect(ids(sortCanonicalSets([c, b, a], 'most-coins', 'en'))).toEqual(['b-id', 'a-id', 'c-id']);
    expect(ids(sortCanonicalSets([c, b, a], 'fewest-coins', 'en'))).toEqual(['b-id', 'a-id', 'c-id']);
  });

  it('breaks a name tie by id', () => {
    const x2 = set('2', 'Same', 1);
    const x1 = set('1', 'Same', 9);
    expect(ids(sortCanonicalSets([x2, x1], 'name', 'en'))).toEqual(['1', '2']);
  });

  it('compares names in the given locale', () => {
    const enye = set('n', 'Ñandú', 1);
    const nu = set('o', 'Oro', 1);
    const nn = set('m', 'Nube', 1);
    expect(ids(sortCanonicalSets([nu, enye, nn], 'name', 'es'))).toEqual(['m', 'n', 'o']);
  });

  it('sorts by the name given by nameOf', () => {
    const nameOf = (s: CanonicalSetSummary) => (s.id === 's2' ? 'AAA' : s.name);
    expect(ids(sortCanonicalSets(ALL, 'name', 'en', nameOf))[0]).toBe('s2');
  });

  it('returns a new array and leaves the input untouched', () => {
    const copy = [...ALL];
    const result = sortCanonicalSets(ALL, 'name', 'en');
    expect(result).not.toBe(ALL);
    expect(ALL).toEqual(copy);
  });
});
