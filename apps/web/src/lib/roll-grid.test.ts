/**
 * Tests for: lib/roll-grid
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → Web lib: roll-grid
 * Covers criteria: #17, #18, #19, #23
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS, type QuickAddCoin } from '@coin-collector/shared';
import {
  buildRollGrid,
  cellLimit,
  firstRowOfYear,
  rollAdditionItems,
  rollTotals,
  setCellCount,
  type RollCounts,
} from '@/lib/roll-grid';

function coin(id: string, year: number, mintMark: string, variety = '', quantity = 0): QuickAddCoin {
  return {
    ...NO_COIN_PHOTOS,
    id,
    country: 'USA',
    denomination: 'Cent',
    name: 'Lincoln Wheat Cent',
    year,
    mintMark,
    variety,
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
    quantity,
  };
}

const S1909 = coin('1909s', 1909, 'S');
const P1909 = coin('1909', 1909, '', '', 2);
const VDB = coin('1909vdb', 1909, 'S', 'VDB');
const D1911 = coin('1911d', 1911, 'D');
const P1910 = coin('1910', 1910, '');
const STEEL = coin('1943', 1943, '', 'Steel');
const COINS = [STEEL, D1911, VDB, P1910, S1909, P1909];

describe('buildRollGrid: year rows', () => {
  const grid = buildRollGrid(COINS);

  it('uses year mode with the mint marks of the type, none first', () => {
    expect(grid.mode).toBe('year');
    expect(grid.columns).toEqual(['', 'D', 'S']);
  });

  it('lists years oldest first with a variety in its own row under its year', () => {
    expect(grid.rows.map((r) => [r.year, r.variety])).toEqual([
      [1909, ''],
      [1909, 'VDB'],
      [1910, ''],
      [1911, ''],
      [1943, 'Steel'],
    ]);
    expect(grid.rows[1].label).toBe('1909, VDB');
    expect(grid.rows[4].label).toBe('1943, Steel');
  });

  it('puts each coin in its cell and null where the catalog has none', () => {
    expect(grid.rows[0].cells['']).toBe(P1909);
    expect(grid.rows[0].cells['S']).toBe(S1909);
    expect(grid.rows[0].cells['D']).toBeNull();
    expect(grid.rows[1].cells['S']).toBe(VDB);
    expect(grid.rows[3].cells['D']).toBe(D1911);
  });

  it('gives every row its own key and finds the first row of a year', () => {
    expect(new Set(grid.rows.map((r) => r.key)).size).toBe(grid.rows.length);
    expect(firstRowOfYear(grid, 1909)).toBe(grid.rows[0].key);
    expect(firstRowOfYear(grid, 1943)).toBe(grid.rows[4].key);
    expect(firstRowOfYear(grid, 2000)).toBeNull();
  });
});

describe('buildRollGrid: design rows', () => {
  it('uses one row per variety, sorted by year then variety, when every coin has one', () => {
    const grid = buildRollGrid([
      coin('ohio-d', 2002, 'D', 'Ohio'),
      coin('nc-p', 2001, 'P', 'North Carolina'),
      coin('ny-p', 2001, 'P', 'New York'),
      coin('ny-d', 2001, 'D', 'New York'),
      coin('de-p', 1999, 'P', 'Delaware'),
    ]);

    expect(grid.mode).toBe('design');
    expect(grid.columns).toEqual(['P', 'D']);
    expect(grid.rows.map((r) => [r.label, r.year])).toEqual([
      ['Delaware', 1999],
      ['New York', 2001],
      ['North Carolina', 2001],
      ['Ohio', 2002],
    ]);
  });
});

describe('counts', () => {
  const grid = buildRollGrid(COINS);

  it('stops a cell where owned plus added reaches 9999', () => {
    expect(cellLimit(0)).toBe(9999);
    expect(cellLimit(9990)).toBe(9);
    expect(cellLimit(9999)).toBe(0);
    const nearly = coin('near', 1909, '', '', 9998);
    expect(setCellCount({}, nearly, 5)).toEqual({ near: 1 });
  });

  it('clamps below zero and removes a zero cell without mutating the input', () => {
    const before: RollCounts = { '1909s': 3, '1909': 1 };
    expect(setCellCount(before, S1909, 0)).toEqual({ '1909': 1 });
    expect(setCellCount(before, S1909, -2)).toEqual({ '1909': 1 });
    expect(setCellCount(before, S1909, 7)).toEqual({ '1909s': 7, '1909': 1 });
    expect(before).toEqual({ '1909s': 3, '1909': 1 });
  });

  it('totals coins, cells and cells that are new to you', () => {
    expect(rollTotals(grid, {})).toEqual({ coins: 0, cells: 0, newToYou: 0 });
    expect(rollTotals(grid, { '1909': 4, '1909s': 2, '1943': 1 })).toEqual({ coins: 7, cells: 3, newToYou: 2 });
    expect(rollTotals(grid, { '1909': 1 })).toEqual({ coins: 1, cells: 1, newToYou: 0 });
  });

  it('builds the request items in grid order with the typed quantities', () => {
    expect(rollAdditionItems(grid, { '1943': 1, '1909s': 2, '1909': 4 })).toEqual([
      { coinId: '1909', copies: 4 },
      { coinId: '1909s', copies: 2 },
      { coinId: '1943', copies: 1 },
    ]);
    expect(rollAdditionItems(grid, {})).toEqual([]);
  });
});
