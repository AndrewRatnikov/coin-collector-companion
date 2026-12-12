/**
 * Tests for: new-set-preview helpers (PREVIEW_LIMIT, buildCoinPreview, summarizeSourceCoins, formatYearRange,
 *            pickPreviewCoins, countMints, formatCoinYearMint, getCoinFullName)
 * Contract source: runs/run_20261013_062900/plan.md § Interface Contract → Module: apps/web/src/lib/new-set-preview.ts
 *                   runs/run_20261212_092734/plan.md § Interface Contract → Module: new-set-preview
 * Covers criteria: #10, #11 (from run_20261013_062900's prd.md);
 *                  #8 (from run_20261212_092734's prd.md)
 * Fixture-only change (run_20261203_215929): makeCoin spreads NO_COIN_PHOTOS.
 *
 * run_20261212_092734: four helpers are added at the end (pickPreviewCoins, countMints, formatCoinYearMint,
 * getCoinFullName). The existing tests are unchanged.
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin } from '@coin-collector/shared';
import {
  PREVIEW_LIMIT,
  buildCoinPreview,
  countMints,
  formatCoinYearMint,
  formatYearRange,
  getCoinFullName,
  pickPreviewCoins,
  summarizeSourceCoins,
  type SourceCoinItem,
} from '@/lib/new-set-preview';

function makeCoin(id: string, year: number, country = 'Ukraine'): CatalogCoin {
  return {
    id,
    country,
    denomination: '1 Hryvnia',
    year,
    mintMark: '',
    variety: '',
    name: `Coin ${id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function makeItem(position: number, year: number, country?: string): SourceCoinItem {
  return { position, coin: makeCoin(`coin-${position}`, year, country) };
}

function makeMintItem(position: number, year: number, mintMark: string): SourceCoinItem {
  return { position, coin: { ...makeCoin(`coin-${position}`, year), mintMark } };
}

describe('PREVIEW_LIMIT', () => {
  it('is 60', () => {
    expect(PREVIEW_LIMIT).toBe(60);
  });
});

describe('buildCoinPreview', () => {
  it('returns no groups and rest 0 for empty input', () => {
    expect(buildCoinPreview([])).toEqual({ groups: [], rest: 0 });
  });

  it('groups coins by year with groups ordered by year ascending, whatever the position order', () => {
    const items = [makeItem(1, 2005), makeItem(2, 1999), makeItem(3, 2005), makeItem(4, 2010)];

    const preview = buildCoinPreview(items);

    expect(preview.groups.map((g) => g.year)).toEqual([1999, 2005, 2010]);
    expect(preview.rest).toBe(0);
  });

  it('keeps coins inside a year group in position order, even when the input is unsorted', () => {
    const items = [makeItem(30, 2001), makeItem(10, 2001), makeItem(20, 2001)];

    const preview = buildCoinPreview(items);

    expect(preview.groups).toHaveLength(1);
    expect(preview.groups[0].coins.map((c) => c.id)).toEqual(['coin-10', 'coin-20', 'coin-30']);
  });

  it('caps at the default limit of 60 and reports the remainder (187 items give 60 coins and rest 127)', () => {
    const items = Array.from({ length: 187 }, (_, i) => makeItem(i + 1, 1992 + (i % 35)));

    const preview = buildCoinPreview(items);

    const total = preview.groups.reduce((sum, g) => sum + g.coins.length, 0);
    expect(total).toBe(60);
    expect(preview.rest).toBe(127);
  });

  it('takes the first N coins by position, not the first N by year', () => {
    // Position 1 is the newest year; a year-first cut would pick 1990/1991 instead.
    const items = [makeItem(1, 2020), makeItem(2, 2021), makeItem(3, 1990), makeItem(4, 1991)];

    const preview = buildCoinPreview(items, 2);

    expect(preview.groups.map((g) => g.year)).toEqual([2020, 2021]);
    expect(preview.rest).toBe(2);
  });

  it('respects a custom limit, and a different limit gives a different cut', () => {
    const items = Array.from({ length: 10 }, (_, i) => makeItem(i + 1, 2000 + i));

    const small = buildCoinPreview(items, 3);
    const large = buildCoinPreview(items, 7);

    expect(small.groups.reduce((n, g) => n + g.coins.length, 0)).toBe(3);
    expect(small.rest).toBe(7);
    expect(large.groups.reduce((n, g) => n + g.coins.length, 0)).toBe(7);
    expect(large.rest).toBe(3);
  });

  it('has rest 0 when the item count equals the limit, and never goes negative below it', () => {
    const exact = Array.from({ length: 60 }, (_, i) => makeItem(i + 1, 2000));
    const fewer = Array.from({ length: 5 }, (_, i) => makeItem(i + 1, 2000));

    expect(buildCoinPreview(exact).rest).toBe(0);
    expect(buildCoinPreview(fewer).rest).toBe(0);
  });

  it('does not mutate the input array', () => {
    const items = [makeItem(3, 2003), makeItem(1, 2001), makeItem(2, 2002)];
    const snapshot = items.map((i) => i.position);

    buildCoinPreview(items);

    expect(items.map((i) => i.position)).toEqual(snapshot);
  });
});

describe('summarizeSourceCoins', () => {
  it('returns zero count, null years and no countries for empty input', () => {
    expect(summarizeSourceCoins([])).toEqual({
      count: 0,
      minYear: null,
      maxYear: null,
      countries: [],
    });
  });

  it('counts all items and finds min/max year over all of them (not only the first 60)', () => {
    const items = Array.from({ length: 100 }, (_, i) => makeItem(i + 1, 2000));
    items.push(makeItem(101, 1943), makeItem(102, 2026));

    const summary = summarizeSourceCoins(items);

    expect(summary.count).toBe(102);
    expect(summary.minYear).toBe(1943);
    expect(summary.maxYear).toBe(2026);
  });

  it('gives equal min and max for a single-year set, and different values for a different set', () => {
    const one = summarizeSourceCoins([makeItem(1, 1943), makeItem(2, 1943)]);
    const two = summarizeSourceCoins([makeItem(1, 1909), makeItem(2, 1958)]);

    expect([one.minYear, one.maxYear]).toEqual([1943, 1943]);
    expect([two.minYear, two.maxYear]).toEqual([1909, 1958]);
  });

  it('returns distinct countries sorted alphabetically', () => {
    const items = [
      makeItem(1, 2000, 'Ukraine'),
      makeItem(2, 2001, 'Canada'),
      makeItem(3, 2002, 'Ukraine'),
      makeItem(4, 2003, 'Austria'),
    ];

    expect(summarizeSourceCoins(items).countries).toEqual(['Austria', 'Canada', 'Ukraine']);
  });

  it('returns a single country for a one-country set', () => {
    const items = [makeItem(1, 2000, 'USA'), makeItem(2, 2001, 'USA')];

    expect(summarizeSourceCoins(items).countries).toEqual(['USA']);
  });
});

describe('formatYearRange', () => {
  it('formats a span with an en dash and no spaces', () => {
    expect(formatYearRange(2025, 2026)).toBe('2025–2026');
    expect(formatYearRange(1909, 1958)).toBe('1909–1958');
  });

  it('returns a single year when min equals max', () => {
    expect(formatYearRange(1943, 1943)).toBe('1943');
  });

  it('returns an empty string when either value is null', () => {
    expect(formatYearRange(null, null)).toBe('');
    expect(formatYearRange(1943, null)).toBe('');
    expect(formatYearRange(null, 1943)).toBe('');
  });
});

// ---------------------------------------------------------------------------------------------
// run_20261212_092734
// ---------------------------------------------------------------------------------------------

describe('pickPreviewCoins', () => {
  it('returns no coins and rest 0 for empty input', () => {
    expect(pickPreviewCoins([], 8)).toEqual({ coins: [], rest: 0 });
  });

  it('takes the first `limit` coins by position, whatever the input order', () => {
    const items = [makeItem(30, 2001), makeItem(10, 2003), makeItem(20, 2002), makeItem(40, 2000)];

    const picked = pickPreviewCoins(items, 2);

    expect(picked.coins.map((c) => c.id)).toEqual(['coin-10', 'coin-20']);
    expect(picked.rest).toBe(2);
  });

  it('cuts by position, not by year', () => {
    // Position 1 is the newest year; a year-first cut would pick 1990 and 1991.
    const items = [makeItem(1, 2020), makeItem(2, 2021), makeItem(3, 1990), makeItem(4, 1991)];

    expect(pickPreviewCoins(items, 2).coins.map((c) => c.year)).toEqual([2020, 2021]);
  });

  it('returns CatalogCoin objects, not items', () => {
    const items = [makeItem(1, 1943)];

    const [coin] = pickPreviewCoins(items, 8).coins;

    expect(coin).toBe(items[0].coin);
  });

  it('reports the remainder for the panel (8) and the sheet (6) of a 95-coin checklist', () => {
    const items = Array.from({ length: 95 }, (_, i) => makeItem(i + 1, 1878 + (i % 44)));

    const panel = pickPreviewCoins(items, 8);
    const sheet = pickPreviewCoins(items, 6);

    expect(panel.coins).toHaveLength(8);
    expect(panel.rest).toBe(87);
    expect(sheet.coins).toHaveLength(6);
    expect(sheet.rest).toBe(89);
  });

  it('has rest 0 when the item count equals the limit or is below it', () => {
    const exact = Array.from({ length: 8 }, (_, i) => makeItem(i + 1, 2000 + i));
    const one = [makeItem(1, 1943)];

    expect(pickPreviewCoins(exact, 8)).toMatchObject({ rest: 0 });
    expect(pickPreviewCoins(exact, 8).coins).toHaveLength(8);
    expect(pickPreviewCoins(one, 8)).toMatchObject({ rest: 0 });
    expect(pickPreviewCoins(one, 8).coins).toHaveLength(1);
  });

  it('does not mutate the input array', () => {
    const items = [makeItem(3, 2003), makeItem(1, 2001), makeItem(2, 2002)];
    const snapshot = items.map((i) => i.position);

    pickPreviewCoins(items, 2);

    expect(items.map((i) => i.position)).toEqual(snapshot);
  });
});

describe('countMints', () => {
  it('is 0 for no items', () => {
    expect(countMints([])).toBe(0);
  });

  it('counts the empty mint mark as one mint', () => {
    expect(countMints([makeMintItem(1, 1943, ''), makeMintItem(2, 1944, '')])).toBe(1);
  });

  it('counts distinct mint marks, the empty one included', () => {
    const items = [
      makeMintItem(1, 1878, ''),
      makeMintItem(2, 1878, 'S'),
      makeMintItem(3, 1879, 'S'),
      makeMintItem(4, 1879, ''),
    ];

    expect(countMints(items)).toBe(2);
  });

  it('gives different counts for different sets of marks', () => {
    const five = ['', 'S', 'CC', 'O', 'D'].map((mark, i) => makeMintItem(i + 1, 1878 + i, mark));
    const three = ['S', 'S', 'D', 'P'].map((mark, i) => makeMintItem(i + 1, 1878 + i, mark));

    expect(countMints(five)).toBe(5);
    expect(countMints(three)).toBe(3);
  });

  it('looks at every item, not only the first few', () => {
    const items = Array.from({ length: 100 }, (_, i) => makeMintItem(i + 1, 2000, ''));
    items.push(makeMintItem(101, 2001, 'CC'));

    expect(countMints(items)).toBe(2);
  });
});

describe('formatCoinYearMint', () => {
  it('is the year alone when there is no mint mark', () => {
    expect(formatCoinYearMint({ year: 1878, mintMark: '' })).toBe('1878');
  });

  it('adds a dash and the mint mark when there is one', () => {
    expect(formatCoinYearMint({ year: 1878, mintMark: 'CC' })).toBe('1878-CC');
    expect(formatCoinYearMint({ year: 1921, mintMark: 'S' })).toBe('1921-S');
  });
});

describe('getCoinFullName', () => {
  it('joins the title and the subtitle of getCoinName with " · "', () => {
    const coin: CatalogCoin = {
      ...makeCoin('coin-a', 1909),
      country: 'USA',
      denomination: '1 Cent',
      mintMark: 'S',
      name: 'Lincoln Wheat Cent',
    };

    expect(getCoinFullName(coin)).toBe('Lincoln Wheat Cent · USA · 1 Cent · 1909-S');
  });

  it('follows the coin: another year and mint mark give another name', () => {
    const coin: CatalogCoin = {
      ...makeCoin('coin-b', 1943),
      country: 'USA',
      denomination: '1 Cent',
      name: 'Lincoln Wheat Cent',
    };

    expect(getCoinFullName(coin)).toBe('Lincoln Wheat Cent · USA · 1 Cent · 1943');
  });

  it('drops an empty title instead of leaving a leading separator', () => {
    const coin: CatalogCoin = {
      ...makeCoin('coin-c', 1900),
      country: '',
      denomination: '',
      mintMark: 'S',
      name: '',
    };

    expect(getCoinFullName(coin)).toBe('1900-S');
  });
});
