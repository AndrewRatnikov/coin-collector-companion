/**
 * Tests for: submissionKey, collapseSubmissions, resolveSubmission (pure helpers)
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (import-submissions.ts)
 * Covers criteria: #10, #11 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 */

import type { ImportConfirmSubmission } from '@coin-collector/shared';
import {
  collapseSubmissions,
  resolveSubmission,
  submissionKey,
  type ExistingKeyCoin,
} from './import-submissions';

const sub = (overrides: Partial<ImportConfirmSubmission> = {}): ImportConfirmSubmission => ({
  line: 2,
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: 'A',
  variety: '',
  ...overrides,
});

const coin = (overrides: Partial<ExistingKeyCoin> = {}): ExistingKeyCoin => ({
  id: 'coin-1',
  country: 'France',
  denomination: '1 Franc',
  year: 1960,
  mintMark: 'A',
  variety: '',
  status: 'approved',
  submittedByUserId: null,
  ...overrides,
});

describe('submissionKey', () => {
  it('ignores the letter case of country and denomination', () => {
    expect(submissionKey(sub({ country: 'FRANCE', denomination: '1 franc' }))).toBe(submissionKey(sub()));
  });

  it.each([
    ['country', { country: 'Franc' }],
    ['denomination', { denomination: '2 Francs' }],
    ['year', { year: 1961 }],
    ['mint mark case', { mintMark: 'a' }],
    ['variety case', { variety: 'proof' }],
  ] as Array<[string, Partial<ImportConfirmSubmission>]>)('differs when the %s differs', (_label, change) => {
    expect(submissionKey(sub(change))).not.toBe(submissionKey(sub({ variety: change.variety ? 'Proof' : '' })));
  });
});

describe('collapseSubmissions', () => {
  it('keeps the lowest line of each key, with its grade, and returns line order', () => {
    const result = collapseSubmissions([
      sub({ line: 9, country: 'france', grade: 'UNC' }),
      sub({ line: 7, year: 1970 }),
      sub({ line: 3, grade: 'F' }),
    ]);

    expect(result.map((s) => [s.line, s.country, s.year, s.grade])).toEqual([
      [3, 'France', 1960, 'F'],
      [7, 'France', 1970, undefined],
    ]);
  });

  it('keeps submissions that differ in mint mark or variety, and does not mutate the input', () => {
    const input = [sub({ line: 5, mintMark: 'B' }), sub({ line: 4 }), sub({ line: 6, variety: 'Proof' })];

    expect(collapseSubmissions(input).map((s) => s.line)).toEqual([4, 5, 6]);
    expect(input.map((s) => s.line)).toEqual([5, 4, 6]);
  });
});

describe('resolveSubmission', () => {
  const ME = 'user-1';
  const OTHER = 'user-2';

  it('creates when no coin has the key', () => {
    expect(resolveSubmission(sub(), [], ME)).toEqual({ kind: 'create' });
    expect(resolveSubmission(sub(), [coin({ year: 1961 }), coin({ mintMark: '' })], ME)).toEqual({ kind: 'create' });
  });

  it('reuses an approved coin, preferring it over the own pending coin', () => {
    const existing = [
      coin({ id: 'mine', country: 'FRANCE', status: 'pending', submittedByUserId: ME }),
      coin({ id: 'approved', denomination: '1 franc' }),
    ];

    expect(resolveSubmission(sub(), existing, ME)).toEqual({ kind: 'reuse', coinId: 'approved', status: 'approved' });
  });

  it("reuses the caller's own pending coin", () => {
    const existing = [coin({ id: 'mine', status: 'pending', submittedByUserId: ME })];

    expect(resolveSubmission(sub({ country: 'france' }), existing, ME)).toEqual({
      kind: 'reuse',
      coinId: 'mine',
      status: 'pending',
    });
  });

  it.each([
    ["another user's pending coin", { status: 'pending' as const, submittedByUserId: OTHER }],
    ['a pending coin with no submitter', { status: 'pending' as const, submittedByUserId: null }],
    ["another user's rejected coin", { status: 'rejected' as const, submittedByUserId: OTHER }],
    ["the caller's own rejected coin", { status: 'rejected' as const, submittedByUserId: ME }],
  ])('skips for %s', (_label, existing) => {
    expect(resolveSubmission(sub(), [coin(existing)], ME)).toEqual({ kind: 'skip' });
  });
});
