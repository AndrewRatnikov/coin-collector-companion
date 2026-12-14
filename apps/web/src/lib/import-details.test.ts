/**
 * Tests for: lib/import-details (file values per coin, comparison with the collection)
 * Contract source: plan.md § Interface Contract → Web lib: import comparison
 * Covers criteria: #23 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import type {
  ImportCoinSummary,
  ImportPreviewRow,
  ImportRowDetails,
  OwnershipItem,
  OwnershipValues,
} from '@coin-collector/shared';
import {
  changedOwnedCoinIds,
  confirmDetails,
  countDetailsToSet,
  countGradesToSet,
  fileValuesByCoin,
  storedValuesOf,
  type CoinFileValues,
} from '@/lib/import-details';
import type { ImportDecisions } from '@/lib/import-selection';

function summary(id: string, owned = false): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
    owned,
    status: 'approved',
  };
}

const NO_DETAILS: ImportRowDetails = { quantity: null, pricePaid: null, currency: null, note: null };

function row(
  line: number,
  coinId: string | null,
  over: Omit<Partial<ImportPreviewRow>, 'details'> & { details?: Partial<ImportRowDetails> } = {},
): ImportPreviewRow {
  const { details, ...rest } = over;
  return {
    line,
    values: [],
    status: coinId === null ? 'unmatched' : 'matched',
    reason: null,
    coin: coinId === null ? null : summary(coinId),
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...(details === undefined ? {} : { details: { ...NO_DETAILS, ...details } }),
    ...rest,
  };
}

function fv(coinId: string, over: Partial<CoinFileValues> = {}): CoinFileValues {
  return { coinId, grade: null, quantity: null, pricePaid: null, currency: null, note: null, ...over };
}

function values(over: Partial<OwnershipValues> = {}): OwnershipValues {
  return { grade: null, quantity: 1, pricePaid: null, currency: null, note: null, ...over };
}

function stored(entries: Record<string, OwnershipValues>) {
  return new Map(Object.entries(entries));
}

describe('storedValuesOf', () => {
  it('is null for undefined (not loaded or failed)', () => {
    expect(storedValuesOf(undefined)).toBeNull();
  });

  it('maps coin ids to values with defaults', () => {
    const items: OwnershipItem[] = [
      {
        coinId: 'a',
        coin: {} as OwnershipItem['coin'],
        ownedAt: new Date(),
        grade: 'F',
        quantity: 3,
        pricePaid: '5.00',
        currency: 'EUR',
        note: 'n',
      },
      { coinId: 'b', coin: {} as OwnershipItem['coin'], ownedAt: new Date(), grade: null },
    ];
    const map = storedValuesOf(items);
    expect(map?.get('a')).toEqual({ grade: 'F', quantity: 3, pricePaid: '5.00', currency: 'EUR', note: 'n' });
    expect(map?.get('b')).toEqual(values());
    expect(map?.has('c')).toBe(false);
    expect(storedValuesOf([])?.size).toBe(0);
  });
});

describe('fileValuesByCoin', () => {
  it('gives one entry per effective coin in file order, first row with a valid value winning per field', () => {
    const rows = [
      row(2, 'a', { details: { quantity: 2, note: 'first' } }),
      row(3, 'b', { details: { quantity: 4 } }),
      row(4, 'a', { grade: 'VF', details: { quantity: 9, pricePaid: '10.00', currency: 'EUR', note: 'second' } }),
    ];

    const out = fileValuesByCoin(rows, {}, 'USD');

    expect(out.map((v) => v.coinId)).toEqual(['a', 'b']);
    expect(out[0]).toEqual({
      coinId: 'a',
      grade: 'VF',
      quantity: 2,
      pricePaid: '10.00',
      currency: 'EUR',
      note: 'first',
    });
    expect(out[1]).toMatchObject({ coinId: 'b', quantity: 4, pricePaid: null, note: null, grade: null });
  });

  it('takes price and currency from the same row, and gives a price without a currency the fallback', () => {
    const rows = [
      row(2, 'a', { details: { pricePaid: '5.00', currency: null } }),
      row(3, 'a', { details: { pricePaid: '9.00', currency: 'GBP' } }),
    ];

    expect(fileValuesByCoin(rows, {}, 'USD')[0]).toMatchObject({ pricePaid: '5.00', currency: 'USD' });
    expect(fileValuesByCoin(rows, {}, 'CHF')[0]).toMatchObject({ pricePaid: '5.00', currency: 'CHF' });
  });

  it('leaves price and currency null when no row has a price', () => {
    const out = fileValuesByCoin([row(2, 'a', { details: { quantity: 2 } })], {}, 'USD');
    expect(out[0]).toMatchObject({ pricePaid: null, currency: null });
  });

  it('follows the row decisions: skipped rows count for nothing, a picked coin replaces the match', () => {
    const rows = [row(2, 'a', { details: { quantity: 2 } }), row(3, 'b', { details: { quantity: 3 } })];
    const decisions: ImportDecisions = {
      2: { kind: 'skip' },
      3: { kind: 'pick', coin: summary('z') },
    };

    const out = fileValuesByCoin(rows, decisions, 'USD');

    expect(out).toHaveLength(1);
    expect(out[0]).toMatchObject({ coinId: 'z', quantity: 3 });
  });

  it('ignores unmatched rows without a decision, and rows without a details key', () => {
    const out = fileValuesByCoin([row(2, null, { details: { quantity: 5 } }), row(3, 'a')], {}, 'USD');
    expect(out).toEqual([fv('a')]);
  });
});

describe('confirmDetails', () => {
  it('sends only the keys with values, for coins with copies, price or note', () => {
    expect(
      confirmDetails([
        fv('a', { quantity: 3 }),
        fv('b', { pricePaid: '5.00', currency: 'EUR' }),
        fv('c', { note: 'hi' }),
        fv('d', { grade: 'F' }),
        fv('e'),
      ]),
    ).toEqual([
      { coinId: 'a', quantity: 3 },
      { coinId: 'b', pricePaid: '5.00', currency: 'EUR' },
      { coinId: 'c', note: 'hi' },
    ]);
  });

  it('sends one copy too, so it can overwrite a stored 3', () => {
    expect(confirmDetails([fv('a', { quantity: 1 })])).toEqual([{ coinId: 'a', quantity: 1 }]);
  });

  it('is empty for nothing to send', () => {
    expect(confirmDetails([])).toEqual([]);
  });
});

describe('countDetailsToSet', () => {
  it('with the collection: counts coins whose copies, price or note differ from the stored values', () => {
    const st = stored({
      a: values({ quantity: 3 }),
      b: values({ pricePaid: '5.00', currency: 'EUR' }),
      c: values({ note: 'same' }),
    });
    const vals = [
      fv('a', { quantity: 3 }), // equal
      fv('b', { pricePaid: '5.00', currency: 'GBP' }), // currency differs
      fv('c', { note: 'other' }), // note differs
    ];

    expect(countDetailsToSet(vals, st)).toBe(2);
    expect(countDetailsToSet([vals[0]], st)).toBe(0);
  });

  it('a blank file value never counts', () => {
    expect(countDetailsToSet([fv('a')], stored({ a: values({ quantity: 5, note: 'x' }) }))).toBe(0);
  });

  it('a new coin counts for a value other than the defaults, and 1 copy does not', () => {
    const st = stored({});
    expect(countDetailsToSet([fv('n', { quantity: 1 })], st)).toBe(0);
    expect(countDetailsToSet([fv('n', { quantity: 2 })], st)).toBe(1);
    expect(countDetailsToSet([fv('n', { note: 'x' })], st)).toBe(1);
    expect(countDetailsToSet([fv('n', { pricePaid: '0.00', currency: 'USD' })], st)).toBe(1);
  });

  it('1 copy on an owned coin with 3 counts', () => {
    expect(countDetailsToSet([fv('a', { quantity: 1 })], stored({ a: values({ quantity: 3 }) }))).toBe(1);
  });

  it('without the collection: counts a price, a note, or copies other than 1', () => {
    expect(countDetailsToSet([fv('a', { quantity: 1 })], null)).toBe(0);
    expect(countDetailsToSet([fv('a', { quantity: 2 })], null)).toBe(1);
    expect(countDetailsToSet([fv('a', { note: 'x' })], null)).toBe(1);
    expect(countDetailsToSet([fv('a', { pricePaid: '1.00', currency: 'USD' })], null)).toBe(1);
    expect(countDetailsToSet([fv('a', { grade: 'F' })], null)).toBe(0);
  });
});

describe('countGradesToSet', () => {
  it('with the collection: a grade equal to the stored one does not count', () => {
    const st = stored({ a: values({ grade: 'VF' }), b: values({ grade: 'F' }) });
    expect(countGradesToSet([fv('a', { grade: 'VF' }), fv('b', { grade: 'XF' })], st)).toBe(1);
  });

  it('counts a grade on a coin not owned, and ignores coins without a grade', () => {
    const st = stored({});
    expect(countGradesToSet([fv('n', { grade: 'G' }), fv('m')], st)).toBe(1);
  });

  it('without the collection: counts every valid grade', () => {
    expect(countGradesToSet([fv('a', { grade: 'G' }), fv('b', { grade: 'F' }), fv('c')], null)).toBe(2);
  });
});

describe('changedOwnedCoinIds', () => {
  it('is empty without the collection', () => {
    expect(changedOwnedCoinIds([fv('a', { quantity: 5 })], null).size).toBe(0);
  });

  it('holds owned coins whose grade, copies, price, currency or note differ from the file', () => {
    const st = stored({
      a: values({ quantity: 2 }),
      b: values({ grade: 'F' }),
      c: values({ note: 'n' }),
      d: values(),
    });
    const ids = changedOwnedCoinIds(
      [
        fv('a', { quantity: 3 }),
        fv('b', { grade: 'F' }),
        fv('c', { note: 'n' }),
        fv('d', { grade: 'G' }),
        fv('new', { quantity: 9 }),
      ],
      st,
    );
    expect([...ids].sort()).toEqual(['a', 'd']);
  });

  it('uses "in stored" as owned, not the preview flag', () => {
    const ids = changedOwnedCoinIds([fv('picked', { quantity: 2 })], stored({ picked: values() }));
    expect(ids.has('picked')).toBe(true);
  });
});
