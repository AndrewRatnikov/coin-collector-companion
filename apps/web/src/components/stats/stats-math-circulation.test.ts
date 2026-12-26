/**
 * Tests for: stats over sets with "Circulation coins only" on
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (countedCoinIds, stats-math.ts)
 * Covers criteria: #27, #32
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS, type CatalogCoin, type OwnershipItem, type SetMembership } from '@coin-collector/shared';
import { getGradeStats, getPickableSets, getSetProgress, getSpending } from '@/components/stats/stats-math';
import { countedCoinIds } from '@/lib/not-counted';

const NOW = new Date(2026, 8, 14, 12);

function coin(id: string): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: 'Dollar',
    year: 2000,
    mintMark: '',
    variety: '',
    name: `Piece ${id}`,
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(2026, 0, 1),
    updatedAt: new Date(2026, 0, 1),
  };
}

function own(id: string, extra: Partial<OwnershipItem> = {}): OwnershipItem {
  return { coinId: id, coin: coin(id), ownedAt: new Date(2026, 5, 10, 12), grade: null, ...extra };
}

// k1 and k2 are collector only; c1 and c2 are circulation coins.
const ON: SetMembership = {
  id: 'on',
  name: 'On',
  minGrade: 'VF',
  coinIds: ['k1', 'c1', 'c2', 'k2'],
  notCountedCoinIds: ['k1', 'k2'],
};
const OFF: SetMembership = { id: 'off', name: 'Off', minGrade: 'VF', coinIds: ['k1', 'c1', 'c2', 'k2'] };
const ONLY: SetMembership = {
  id: 'only',
  name: 'Only',
  minGrade: null,
  coinIds: ['k1', 'k2'],
  notCountedCoinIds: ['k1', 'k2'],
};

describe('countedCoinIds', () => {
  it('drops the not-counted ids and keeps the order of the rest', () => {
    expect(countedCoinIds(ON)).toEqual(['c1', 'c2']);
    expect(countedCoinIds(OFF)).toEqual(['k1', 'c1', 'c2', 'k2']);
    expect(countedCoinIds(ONLY)).toEqual([]);
    expect(countedCoinIds({ coinIds: ['a', 'b'], notCountedCoinIds: [] })).toEqual(['a', 'b']);
  });
});

describe('getPickableSets', () => {
  it('leaves out a set in which no coin counts', () => {
    expect(getPickableSets([ON, ONLY, OFF]).map((s) => s.id)).toEqual(['on', 'off']);
  });
});

describe('getSetProgress', () => {
  const items = [own('k1'), own('c1'), own('k2')];

  it('counts only the counted coins when the switch is on', () => {
    expect(getSetProgress(items, ON, NOW)).toMatchObject({ owned: 1, total: 2, percent: 50 });
  });

  it('counts every coin when the switch is off', () => {
    expect(getSetProgress(items, OFF, NOW)).toMatchObject({ owned: 3, total: 4, percent: 75 });
  });
});

describe('getGradeStats below the minimum', () => {
  const items = [own('k1', { grade: 'G' }), own('c1', { grade: 'F' }), own('c2', { grade: 'UNC' }), own('k2')];

  it('ignores not-counted coins', () => {
    expect(getGradeStats(items, [ON])).toMatchObject({ belowMin: 1, belowMinHasUngraded: false, total: 4 });
  });

  it('includes them when the switch is off', () => {
    expect(getGradeStats(items, [OFF])).toMatchObject({ belowMin: 3, belowMinHasUngraded: true });
  });
});

describe('getSpending by set', () => {
  it('still adds up what was paid for every coin in the set', () => {
    const items = [
      own('k1', { pricePaid: '10.00', currency: 'USD' }),
      own('c1', { pricePaid: '2.50', currency: 'USD' }),
    ];

    const stats = getSpending(items, [ON, ONLY], 'USD', NOW);

    expect(stats.bySet?.rows).toEqual([
      { id: 'on', name: 'On', cents: 1250 },
      { id: 'only', name: 'Only', cents: 1000 },
    ]);
  });
});
