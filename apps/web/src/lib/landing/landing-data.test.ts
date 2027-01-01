/**
 * Tests for: @/lib/landing/landing-data
 * Contract source: runs/run_20261117_063301/plan.md § Interface Contract → Module: landing-data
 * Covers criteria: #13, #17 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import {
  COVERAGE_FALLBACKS,
  getCoverageCounts,
  getFullChecklistHref,
  getLincolnChecklistId,
  getSampleSignupHref,
  getUsCoverage,
  US_COVERAGE,
} from '@/lib/landing/landing-data';

const LINCOLN = 'Lincoln Wheat Cents';
const KEY_DATES = 'Lincoln Wheat Cent Key Dates';
const UKRAINE_CIRC = 'Ukraine Circulation Coins';
const UKRAINE_COMM = 'Ukrainian Circulating Commemoratives';

describe('COVERAGE_FALLBACKS', () => {
  it('is 142 / 7 / 187 / 31', () => {
    expect(COVERAGE_FALLBACKS).toEqual({ coins: 142, keyDates: 7, circulation: 187, commemoratives: 31 });
  });
});

describe('getFullChecklistHref', () => {
  it('links to the Lincoln Wheat Cents set by id', () => {
    expect(
      getFullChecklistHref([
        { id: 's1', name: KEY_DATES },
        { id: 's2', name: LINCOLN },
      ]),
    ).toBe('/sets/canonical/s2');
  });

  it('follows the id of the matching set', () => {
    expect(getFullChecklistHref([{ id: 'other-id', name: LINCOLN }])).toBe('/sets/canonical/other-id');
  });

  it('falls back to the list while the data is missing', () => {
    expect(getFullChecklistHref(undefined)).toBe('/sets/canonical');
  });

  it('falls back to the list when nothing matches, including near-miss names', () => {
    expect(getFullChecklistHref([])).toBe('/sets/canonical');
    expect(getFullChecklistHref([{ id: 's1', name: KEY_DATES }])).toBe('/sets/canonical');
    expect(getFullChecklistHref([{ id: 's3', name: 'lincoln wheat cents' }])).toBe('/sets/canonical');
  });
});

describe('getLincolnChecklistId and getSampleSignupHref', () => {
  it.each(['abc', 'def'])('find the Lincoln Wheat Cents checklist (%s) and start it after sign-up', (id) => {
    const sets = [
      { id: 'kd', name: KEY_DATES },
      { id, name: LINCOLN },
    ];

    expect(getLincolnChecklistId(sets)).toBe(id);
    expect(getSampleSignupHref(sets)).toBe(
      `/signup?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3D${id}`,
    );
  });

  it.each([
    ['the data is missing', undefined],
    ['the list is empty', []],
    ['only near-miss names match', [{ id: 'a', name: 'Lincoln Wheat Cents 1941-1945' }, { id: 'b', name: KEY_DATES }]],
  ])('fall back to a plain sign-up when %s', (_label, sets) => {
    expect(getLincolnChecklistId(sets)).toBeNull();
    expect(getSampleSignupHref(sets)).toBe('/signup');
  });
});

describe('getCoverageCounts', () => {
  it('returns the fallbacks while the data is missing', () => {
    expect(getCoverageCounts(undefined)).toEqual(COVERAGE_FALLBACKS);
  });

  it('returns the fallbacks when no template matches', () => {
    expect(getCoverageCounts([])).toEqual(COVERAGE_FALLBACKS);
    expect(getCoverageCounts([{ name: 'Buffalo Nickels', coinCount: 99 }])).toEqual(COVERAGE_FALLBACKS);
  });

  it('maps the four template names to their coin counts', () => {
    expect(
      getCoverageCounts([
        { name: LINCOLN, coinCount: 150 },
        { name: KEY_DATES, coinCount: 9 },
        { name: UKRAINE_CIRC, coinCount: 200 },
        { name: UKRAINE_COMM, coinCount: 40 },
      ]),
    ).toEqual({ coins: 150, keyDates: 9, circulation: 200, commemoratives: 40 });
  });

  it('follows different counts (not constants)', () => {
    const a = getCoverageCounts([{ name: LINCOLN, coinCount: 10 }]);
    const b = getCoverageCounts([{ name: LINCOLN, coinCount: 20 }]);

    expect(a.coins).toBe(10);
    expect(b.coins).toBe(20);
  });

  it('falls back per field when only some templates are present', () => {
    expect(getCoverageCounts([{ name: UKRAINE_COMM, coinCount: 35 }])).toEqual({
      coins: 142,
      keyDates: 7,
      circulation: 187,
      commemoratives: 35,
    });
    expect(getCoverageCounts([{ name: LINCOLN, coinCount: 150 }, { name: KEY_DATES, coinCount: 8 }])).toEqual({
      coins: 150,
      keyDates: 8,
      circulation: 187,
      commemoratives: 31,
    });
  });
});

const US_SETS = [
  { id: 'lc', name: 'Lincoln Cents 1909-2025', coinCount: 10 },
  { id: 'jn', name: 'Jefferson Nickels 1938-2025', coinCount: 20 },
  { id: 'rd', name: 'Roosevelt Dimes 1946-2025', coinCount: 30 },
  { id: 'wq', name: 'Washington Quarters 1932-1998', coinCount: 40 },
  { id: 'sq', name: '50 State Quarters', coinCount: 1 },
  { id: 'md', name: 'Morgan Dollars 1878-1921', coinCount: 50 },
  { id: 'pd', name: 'Peace Dollars 1921-1935', coinCount: 2 },
  { id: 'ei', name: 'Eisenhower Dollars', coinCount: 100 },
  { id: 'sb', name: 'Susan B. Anthony Dollars', coinCount: 200 },
  { id: 'sa', name: 'Sacagawea and Native American Dollars', coinCount: 300 },
  { id: 'pr', name: 'Presidential Dollars 2007-2020', coinCount: 400 },
  { id: 'ai', name: 'American Innovation Dollars', coinCount: 500 },
  // Key-date and silver subsets: never counted.
  { id: 'wk', name: 'Lincoln Wheat Cent Key Dates', coinCount: 7000 },
  { id: 'ws', name: 'Washington Quarters Silver 1932-1964', coinCount: 8000 },
];

const FALLBACKS_BY_ID = [
  ['lincoln', 288],
  ['jefferson', 194],
  ['roosevelt', 168],
  ['quarters', 246],
  ['morganPeace', 119],
  ['modernDollars', 227],
];

describe('US_COVERAGE', () => {
  it('lists the six entries in order with their fallback counts and label keys', () => {
    expect(US_COVERAGE.map((entry) => [entry.id, entry.fallback])).toEqual(FALLBACKS_BY_ID);
    expect(US_COVERAGE.map((entry) => entry.labelKey)).toEqual([
      'landing.coverageUsLincoln',
      'landing.coverageUsJefferson',
      'landing.coverageUsRoosevelt',
      'landing.coverageUsQuarters',
      'landing.coverageUsMorganPeace',
      'landing.coverageUsModernDollars',
    ]);
    expect(US_COVERAGE.map((entry) => entry.linkToChecklist)).toEqual([true, true, true, false, false, false]);
  });
});

describe('getUsCoverage', () => {
  it('gives every entry its fallback and the list link while the data is missing or empty', () => {
    for (const sets of [undefined, []]) {
      const entries = getUsCoverage(sets);
      expect(entries.map((entry) => [entry.id, entry.count])).toEqual(FALLBACKS_BY_ID);
      expect(entries.every((entry) => entry.href === '/sets/canonical')).toBe(true);
    }
  });

  it('sums the listed checklists only and links single-checklist entries to their checklist', () => {
    expect(getUsCoverage(US_SETS).map(({ id, count, href }) => [id, count, href])).toEqual([
      ['lincoln', 10, '/sets/canonical/lc'],
      ['jefferson', 20, '/sets/canonical/jn'],
      ['roosevelt', 30, '/sets/canonical/rd'],
      ['quarters', 41, '/sets/canonical'],
      ['morganPeace', 52, '/sets/canonical'],
      ['modernDollars', 1500, '/sets/canonical'],
    ]);
  });

  it('falls back for the whole entry when one of its checklists is missing, and for that entry only', () => {
    const without = US_SETS.filter((set) => set.id !== 'sq' && set.id !== 'jn');
    expect(getUsCoverage(without).map(({ id, count, href }) => [id, count, href])).toEqual([
      ['lincoln', 10, '/sets/canonical/lc'],
      ['jefferson', 194, '/sets/canonical'],
      ['roosevelt', 30, '/sets/canonical/rd'],
      ['quarters', 246, '/sets/canonical'],
      ['morganPeace', 52, '/sets/canonical'],
      ['modernDollars', 1500, '/sets/canonical'],
    ]);
  });

  it('matches names exactly, case included', () => {
    const [lincoln] = getUsCoverage([{ id: 'x', name: 'lincoln cents 1909-2025', coinCount: 5 }]);
    expect(lincoln).toMatchObject({ count: 288, href: '/sets/canonical' });
  });
});
