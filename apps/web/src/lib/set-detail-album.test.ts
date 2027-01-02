/**
 * Tests for: @/lib/set-detail-album (pure slot and print-group builders for the two set pages)
 * Contract source: runs/run_20270101_192626/plan.md § Interface Contract → Pure module: set-detail-album
 * Covers criteria: #2, #3, #4, #5, #11 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS, type CatalogCoin, type GapSlot } from '@coin-collector/shared';
import { albumCardName, buildDetailSlots, buildPrintGroups, type SetDetailCoin } from '@/lib/set-detail-album';

function coin(id: string, year: number, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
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
    ...over,
  };
}

const C1958 = coin('c-1958', 1958);
const C1909S = coin('c-1909s', 1909, { mintMark: 'S', variety: 'VDB', isKeyDate: true });
const C1909 = coin('c-1909', 1909);

const COINS: SetDetailCoin[] = [
  { id: 'usc-1958', position: 0, coin: C1958 },
  { id: 'usc-1909s', position: 2, coin: C1909S },
  { id: 'usc-1909', position: 1, coin: C1909 },
];

function bySlotId(slots: GapSlot[], id: string): GapSlot {
  const found = slots.find((slot) => slot.id === id);
  if (!found) throw new Error(`no slot ${id}`);
  return found;
}

// The viewer's progress: other slot ids and other coin objects, so matching can only be by coin id.
const VIEWER: GapSlot[] = [
  {
    id: 'viewer-1',
    position: 7,
    coin: { ...C1958, name: 'From the gaps response' },
    owned: true,
    grade: 'VF',
    quantity: 3,
    hasDetails: true,
    needsUpgrade: true,
    notCounted: true,
  },
  { id: 'viewer-2', position: 8, coin: C1909S, owned: false, grade: 'XF' },
];

describe('buildDetailSlots', () => {
  it('gives the visitor look when there is no viewer progress', () => {
    const slots = buildDetailSlots(COINS, null);

    expect(slots).toHaveLength(3);
    for (const slot of slots) {
      expect(Object.keys(slot).sort()).toEqual(['coin', 'grade', 'id', 'owned', 'position']);
      expect(slot.owned).toBe(false);
      expect(slot.grade).toBeNull();
    }
    expect(bySlotId(slots, 'usc-1909s').coin).toBe(C1909S);
    expect(bySlotId(slots, 'usc-1909s').position).toBe(2);
    expect(bySlotId(slots, 'usc-1958').position).toBe(0);
  });

  it('overlays only owned and grade, matched by coin id, and strips every other viewer field', () => {
    const slots = buildDetailSlots(COINS, VIEWER);

    const owned = bySlotId(slots, 'usc-1958');
    expect(Object.keys(owned).sort()).toEqual(['coin', 'grade', 'id', 'owned', 'position']);
    expect(owned).toMatchObject({ owned: true, grade: 'VF', position: 0 });
    expect(owned.coin).toBe(C1958);
  });

  it('keeps grade null on a missing coin, and counts a coin with no viewer slot as missing', () => {
    const slots = buildDetailSlots(COINS, VIEWER);

    expect(bySlotId(slots, 'usc-1909s')).toMatchObject({ owned: false, grade: null });
    expect(bySlotId(slots, 'usc-1909')).toMatchObject({ owned: false, grade: null });
  });

  it('follows the viewer data (another response, another result)', () => {
    const slots = buildDetailSlots(COINS, [
      { id: 'v', position: 0, coin: C1909, owned: true, grade: null },
    ]);

    expect(bySlotId(slots, 'usc-1909')).toMatchObject({ owned: true, grade: null });
    expect(bySlotId(slots, 'usc-1958')).toMatchObject({ owned: false });
  });

  it('does not mutate its input', () => {
    const coins = structuredClone(COINS);
    const viewer = structuredClone(VIEWER);

    buildDetailSlots(coins, viewer);

    expect(coins).toEqual(COINS);
    expect(viewer).toEqual(VIEWER);
  });
});

describe('albumCardName (run_20270102_091853)', () => {
  it.each([
    [{ year: 1910 }, '1910'],
    [{ year: 1910, mintMark: 'S' }, '1910-S'],
    [{ year: 1909, mintMark: 'S', variety: 'VDB' }, '1909-S VDB'],
    [{ year: 1922, variety: 'No D' }, '1922 No D'],
  ])('titles %j as "%s" with the coin name as the series', (over, title) => {
    const { year, ...rest } = over as Partial<CatalogCoin> & { year: number };

    expect(albumCardName(coin('c', year, rest))).toEqual({ title, series: 'Lincoln Wheat Cent' });
  });

  it('uses the denomination as the series when the name is blank', () => {
    expect(albumCardName(coin('c', 1910, { name: '  ' }))).toEqual({ title: '1910', series: '1 Cent' });
  });

  it('is null for a design series coin, which is told apart by its design', () => {
    const quarter = coin('c', 1999, {
      name: '50 State Quarters',
      denomination: 'Quarter',
      variety: 'Delaware',
      defaultSide: 'reverse',
    });

    expect(albumCardName(quarter)).toBeNull();
  });

  it('treats a coin with no defaultSide (older data) as obverse', () => {
    const old: Partial<CatalogCoin> = coin('c', 1910);
    delete old.defaultSide;

    expect(albumCardName(old as CatalogCoin)).toEqual({ title: '1910', series: 'Lincoln Wheat Cent' });
  });
});

describe('buildPrintGroups', () => {
  it('lists every coin sorted by year, then position, with mint and design labels and key dates', () => {
    const groups = buildPrintGroups(COINS);

    expect(groups).toHaveLength(1);
    expect(groups[0]).toMatchObject({ country: 'USA', denomination: '1 Cent' });
    expect(groups[0].years).toEqual([
      {
        year: 1909,
        mints: [
          { coinId: 'c-1909', label: '', isKeyDate: false },
          { coinId: 'c-1909s', label: 'S VDB', isKeyDate: true },
        ],
      },
      { year: 1958, mints: [{ coinId: 'c-1958', label: '', isKeyDate: false }] },
    ]);
  });

  it('orders mints inside a year by position, not by array order', () => {
    const groups = buildPrintGroups([
      { id: 'a', position: 5, coin: C1909 },
      { id: 'b', position: 4, coin: C1909S },
    ]);

    expect(groups[0].years[0].mints.map((mint) => mint.coinId)).toEqual(['c-1909s', 'c-1909']);
  });

  it('keeps one group per country and denomination', () => {
    const dime = coin('c-dime', 1946, { denomination: '10 Cents' });

    const groups = buildPrintGroups([...COINS, { id: 'usc-dime', position: 3, coin: dime }]);

    expect(groups.map((group) => group.denomination)).toEqual(['1 Cent', '10 Cents']);
  });

  it('returns nothing for no coins and does not mutate its input', () => {
    expect(buildPrintGroups([])).toEqual([]);

    const coins = structuredClone(COINS);
    buildPrintGroups(coins);

    expect(coins).toEqual(COINS);
  });
});
