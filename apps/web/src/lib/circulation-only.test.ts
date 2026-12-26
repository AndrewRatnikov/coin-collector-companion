/**
 * Tests for: the pure web helpers behind "Circulation coins only"
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract
 *                  (lib/not-counted.ts and the changed set-page, ownership-cache, missing-list,
 *                  album-layout, my-sets and coin-page helpers)
 * Covers criteria: #18, #19, #20, #21, #23, #24, #25, #32, #34
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { csvDocument, NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinGrade, GapSlot, GapViewResponse, UserSetListItem } from '@coin-collector/shared';
import { buildAlbumLayout } from '@/lib/album-layout';
import { getCoinSetRows } from '@/lib/coin-page';
import { buildMissingCsv, getMissingSlots, getUpgradeSlots, MISSING_CSV_HEADER } from '@/lib/missing-list';
import {
  countMySetsByStatus,
  filterMySets,
  getClosestToComplete,
  getMySetStatus,
  sortMySets,
} from '@/lib/my-sets';
import { canUseCirculationSwitch, hasNoCountedCoins, isCounted, withEverySlotCounted } from '@/lib/not-counted';
import { applyOwnershipToGaps, applyValuesToGaps } from '@/lib/ownership-cache';
import { buildYearGroups, removeCoinsFromGaps } from '@/lib/set-page';

interface Row {
  id: string;
  year: number;
  collectorOnly: boolean;
  owned?: boolean;
  grade?: CoinGrade | null;
}

// k1 unowned collector-only, c1 owned F, c2 unowned, c3 owned XF, k2 owned ungraded collector-only.
const ROWS: Row[] = [
  { id: 'k1', year: 2000, collectorOnly: true },
  { id: 'c1', year: 2000, collectorOnly: false, owned: true, grade: 'F' },
  { id: 'c2', year: 2000, collectorOnly: false },
  { id: 'c3', year: 2001, collectorOnly: false, owned: true, grade: 'XF' },
  { id: 'k2', year: 2002, collectorOnly: true, owned: true },
];

function coin(row: Row): CatalogCoin {
  return {
    id: row.id,
    country: 'USA',
    denomination: 'Dollar',
    year: row.year,
    mintMark: '',
    variety: '',
    name: `Piece ${row.id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    collectorOnly: row.collectorOnly,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
  };
}

/** The gap view as the API sends it to the owner, minimum grade VF, switch on or off. */
function view(on: boolean, rows: Row[] = ROWS): GapViewResponse {
  const slots: GapSlot[] = rows.map((row, index) => {
    const owned = row.owned === true;
    const grade = row.grade ?? null;
    const notCounted = on && row.collectorOnly;
    return {
      id: `slot-${row.id}`,
      position: index + 1,
      coin: coin(row),
      owned,
      grade,
      needsUpgrade: !notCounted && owned && (grade === null || grade === 'F'),
      ...(notCounted ? { notCounted: true as const } : {}),
    };
  });
  const counted = slots.filter((s) => s.notCounted !== true);
  const ownedCount = counted.filter((s) => s.owned).length;
  return {
    setId: 'set-1',
    ownedCount,
    totalCount: counted.length,
    completionPercent: counted.length === 0 ? 0 : Math.round((ownedCount / counted.length) * 100),
    minGrade: 'VF',
    upgradeCount: counted.filter((s) => s.needsUpgrade === true).length,
    circulationOnly: on,
    ...(on ? { notCountedCount: slots.length - counted.length } : {}),
    slots,
  };
}

const ids = (slots: GapSlot[]) => slots.map((s) => s.coin.id);
const owned = (rows: Row[], id: string, value: boolean): Row[] =>
  rows.map((r) => (r.id === id ? { ...r, owned: value, grade: null } : r));

describe('not-counted helpers', () => {
  it('isCounted reads the slot mark', () => {
    expect(view(true).slots.map(isCounted)).toEqual([false, true, true, true, false]);
    expect(view(false).slots.map(isCounted)).toEqual([true, true, true, true, true]);
  });

  it('hasNoCountedCoins needs both a zero total and a not-counted coin', () => {
    expect(hasNoCountedCoins({ totalCount: 0, notCountedCount: 2 })).toBe(true);
    expect(hasNoCountedCoins({ totalCount: 0, notCountedCount: 0 })).toBe(false);
    expect(hasNoCountedCoins({ totalCount: 0 })).toBe(false);
    expect(hasNoCountedCoins({ totalCount: 1, notCountedCount: 2 })).toBe(false);
  });

  it('withEverySlotCounted counts every slot again', () => {
    expect(view(true)).toMatchObject({ ownedCount: 2, totalCount: 3, completionPercent: 67 });

    expect(withEverySlotCounted(view(true))).toMatchObject({ ownedCount: 3, totalCount: 5, completionPercent: 60 });
  });

  it('withEverySlotCounted returns the same object when nothing is left out', () => {
    const off = view(false);
    const noneLeftOut = view(true, [ROWS[1], ROWS[2]]);

    expect(withEverySlotCounted(off)).toBe(off);
    expect(withEverySlotCounted(noneLeftOut)).toBe(noneLeftOut);
  });

  it('offers the switch when it is on or the set holds a collector-only coin', () => {
    expect(canUseCirculationSwitch(view(false))).toBe(true);
    expect(canUseCirculationSwitch(view(true))).toBe(true);
    expect(canUseCirculationSwitch(view(true, [ROWS[1]]))).toBe(true);
    expect(canUseCirculationSwitch(view(false, [ROWS[1], ROWS[2]]))).toBe(false);
  });
});

describe('buildYearGroups', () => {
  it('counts only counted slots but keeps every slot visible without a filter', () => {
    const groups = buildYearGroups(view(true).slots);

    expect(groups.map((g) => [g.year, g.ownedCount, g.totalCount])).toEqual([
      [2000, 1, 2],
      [2001, 1, 1],
      [2002, 0, 0],
    ]);
    expect(groups.map((g) => ids(g.slots))).toEqual([['k1', 'c1', 'c2'], ['c3'], ['k2']]);
    expect(groups.map((g) => g.markableCoinIds)).toEqual([['c2'], [], []]);
  });

  it('marks an unowned collector-only coin with the year when the switch is off', () => {
    expect(buildYearGroups(view(false).slots)[0]).toMatchObject({
      ownedCount: 1,
      totalCount: 3,
      markableCoinIds: ['k1', 'c2'],
    });
  });

  it('shows only counted coins under Missing and Needs upgrade', () => {
    const missing = buildYearGroups(view(true).slots, { missingOnly: true });
    const upgrade = buildYearGroups(view(true).slots, { needsUpgradeOnly: true });

    expect(missing.flatMap((g) => ids(g.slots))).toEqual(['c2']);
    expect(upgrade.flatMap((g) => ids(g.slots))).toEqual(['c1']);
  });

  it('never shows a not-counted coin under Missing or Needs upgrade, even while it saves', () => {
    const busyCoinIds = new Set(['k1']);
    const missing = buildYearGroups(view(true).slots, { missingOnly: true, busyCoinIds });
    const upgrade = buildYearGroups(view(true).slots, { needsUpgradeOnly: true, busyCoinIds });

    expect(missing.flatMap((g) => ids(g.slots))).toEqual(['c2']);
    expect(upgrade.flatMap((g) => ids(g.slots))).toEqual(['c1']);
  });

  it('keeps a busy counted owned coin visible under Missing while it saves', () => {
    const missing = buildYearGroups(view(true).slots, { missingOnly: true, busyCoinIds: new Set(['c3']) });

    expect(missing.flatMap((g) => ids(g.slots))).toEqual(['c2', 'c3']);
  });
});

describe('optimistic numbers match the API', () => {
  it.each([
    ['k1', true],
    ['k2', false],
    ['c2', true],
    ['c3', false],
  ])('after setting %s owned=%s', (id, value) => {
    const patched = applyOwnershipToGaps(view(true), id, value);
    const fromApi = view(true, owned(ROWS, id, value));

    expect(patched).toMatchObject({
      ownedCount: fromApi.ownedCount,
      totalCount: fromApi.totalCount,
      completionPercent: fromApi.completionPercent,
      upgradeCount: fromApi.upgradeCount,
      notCountedCount: 2,
    });
    const slot = patched.slots.find((s) => s.coin.id === id);
    const expected = fromApi.slots.find((s) => s.coin.id === id);
    expect(slot?.owned).toBe(value);
    expect(slot?.needsUpgrade).toBe(expected?.needsUpgrade);
    expect(slot?.notCounted).toBe(expected?.notCounted);
  });

  it('keeps a not-counted coin from needing an upgrade when a low grade is saved', () => {
    const patched = applyValuesToGaps(view(true), 'k2', {
      grade: 'G',
      quantity: 2,
      pricePaid: null,
      currency: null,
      note: null,
    });

    expect(patched.slots[4]).toMatchObject({ grade: 'G', quantity: 2, hasDetails: true, needsUpgrade: false });
    expect(patched.upgradeCount).toBe(1);
  });

  it.each([['c2'], ['k1'], ['c1']])('after removing %s from the set', (id) => {
    const patched = removeCoinsFromGaps(view(true), [id]);
    const fromApi = view(
      true,
      ROWS.filter((r) => r.id !== id),
    );

    expect(patched).toMatchObject({
      ownedCount: fromApi.ownedCount,
      totalCount: fromApi.totalCount,
      completionPercent: fromApi.completionPercent,
      upgradeCount: fromApi.upgradeCount,
      notCountedCount: fromApi.notCountedCount,
    });
    expect(ids(patched.slots)).toEqual(ids(fromApi.slots));
  });

  it('adds no notCountedCount when the view had none', () => {
    expect(removeCoinsFromGaps(view(false), ['k1'])).not.toHaveProperty('notCountedCount');
  });
});

describe('album page counts', () => {
  it('counts only counted slots and keeps a cell for every coin', () => {
    const pages = buildAlbumLayout(view(true, [ROWS[0], { ...ROWS[0], id: 'k3' }]).slots);

    expect(pages.map((p) => [p.ownedCount, p.totalCount])).toEqual([
      [0, 0],
      [0, 0],
    ]);
    expect(pages.flatMap((p) => p.rows.flatMap((r) => r.cells.flatMap((c) => ids(c.slots))))).toEqual(['k1', 'k3']);
  });

  it('differs between switch on and off', () => {
    const slots = (on: boolean) =>
      view(on).slots.map((s) => ({ ...s, coin: { ...s.coin, name: 'One series' } }));

    const [on] = buildAlbumLayout(slots(true));
    const [off] = buildAlbumLayout(slots(false));

    expect(on).toMatchObject({ ownedCount: 2, totalCount: 3 });
    expect(on.columns[0]).toMatchObject({ ownedCount: 2, totalCount: 3 });
    expect(off).toMatchObject({ ownedCount: 3, totalCount: 5 });
    expect(off.columns[0]).toMatchObject({ ownedCount: 3, totalCount: 5 });
  });
});

describe('missing list and CSV', () => {
  it('leaves collector-only coins out when the switch is on', () => {
    expect(ids(getMissingSlots(view(true)))).toEqual(['c2']);
    expect(ids(getUpgradeSlots(view(true)))).toEqual(['c1']);
    expect(buildMissingCsv(view(true), 'Set')).toBe(
      csvDocument([
        MISSING_CSV_HEADER,
        'Piece c2,USA,Dollar,2000,,,no,,missing,,',
        'Piece c1,USA,Dollar,2000,,,no,,upgrade,F,VF',
      ]),
    );
  });

  it('lists them when the switch is off', () => {
    expect(ids(getMissingSlots(view(false)))).toEqual(['k1', 'c2']);
    expect(ids(getUpgradeSlots(view(false)))).toEqual(['c1', 'k2']);
  });

  it('skips a not-counted slot even if it were flagged for upgrade', () => {
    const slots = view(true).slots.map((s) => (s.coin.id === 'k2' ? { ...s, needsUpgrade: true } : s));

    expect(ids(getUpgradeSlots({ slots }))).toEqual(['c1']);
  });
});

describe('My sets status', () => {
  const item = (id: string, ownedCount: number, totalCount: number, notCountedCount?: number): UserSetListItem => ({
    id,
    userId: 'u',
    name: id,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
    ownedCount,
    totalCount,
    firstMissing: null,
    ...(notCountedCount === undefined ? {} : { notCountedCount }),
  });
  const sets = [item('a-none', 0, 0, 3), item('b-empty', 0, 0, 0), item('c-progress', 1, 2), item('d-done', 2, 2, 1)];

  it('tells a set with nothing counted from an empty one', () => {
    expect(sets.map(getMySetStatus)).toEqual(['not-counted', 'empty', 'in-progress', 'complete']);
  });

  it('counts a set with nothing counted under All only', () => {
    expect(countMySetsByStatus(sets)).toMatchObject({ all: 4, 'in-progress': 1, complete: 1, empty: 1 });
    expect(filterMySets(sets, 'all', '').map((s) => s.id)).toEqual(['a-none', 'b-empty', 'c-progress', 'd-done']);
    expect(filterMySets(sets, 'empty', '').map((s) => s.id)).toEqual(['b-empty']);
    expect(filterMySets(sets, 'complete', '').map((s) => s.id)).toEqual(['d-done']);
  });

  it('sorts it last and never offers it as closest to complete', () => {
    expect(sortMySets(sets, 'closest').map((s) => s.id)).toEqual(['c-progress', 'd-done', 'a-none', 'b-empty']);
    expect(getClosestToComplete([sets[0], sets[1]])).toBeNull();
  });
});

describe('coin page set rows', () => {
  const sets = [
    { id: 'none', name: 'None' },
    { id: 'some', name: 'Some' },
    { id: 'loading', name: 'Loading' },
  ];

  it('flags only a loaded set in which no coin counts', () => {
    const rows = getCoinSetRows(sets, [view(true, [ROWS[0]]), view(true), undefined], 'k1');

    expect(rows.map((r) => r.noCounted)).toEqual([true, undefined, undefined]);
    expect(rows[0]).toMatchObject({ containsCoin: true, totalCount: 0 });
    expect(rows[1]).toMatchObject({ containsCoin: true, ownedCount: 2, totalCount: 3 });
  });
});
