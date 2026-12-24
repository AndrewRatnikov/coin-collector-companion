import {
  MAX_COPIES,
  compareMintMarks,
  type CollectionAdditionItemRequest,
  type QuickAddCoin,
} from '@coin-collector/shared';

/** One grid row: a year (with or without a variety) or, in design mode, one design. */
export interface RollRow {
  key: string;
  year: number;
  variety: string;
  label: string;
  cells: Record<string, QuickAddCoin | null>; // keyed by mint mark ('' = no mark); null = not in the catalog
}

export interface RollGridModel {
  mode: 'year' | 'design';
  columns: string[]; // mint marks in compareMintMarks order
  rows: RollRow[];
}

/** Copies typed per coin id; a missing key is 0. */
export type RollCounts = Readonly<Record<string, number>>;

function compareVariety(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/**
 * R22, R23: columns are the type's mint marks; rows are years (oldest first) with each variety
 * in its own row right after its year, or one row per design when every coin has a variety.
 */
export function buildRollGrid(coins: readonly QuickAddCoin[]): RollGridModel {
  const columns = [...new Set(coins.map((coin) => coin.mintMark))].sort(compareMintMarks);
  const mode: RollGridModel['mode'] =
    coins.length > 0 && coins.every((coin) => coin.variety !== '') ? 'design' : 'year';

  const rowsByKey = new Map<string, RollRow>();
  for (const coin of coins) {
    const key = mode === 'design' ? `design:${coin.variety}` : `year:${coin.year}:${coin.variety}`;
    let row = rowsByKey.get(key);
    if (!row) {
      const label =
        mode === 'design'
          ? coin.variety
          : coin.variety === ''
            ? String(coin.year)
            : `${coin.year}, ${coin.variety}`;
      row = {
        key,
        year: coin.year,
        variety: coin.variety,
        label,
        cells: Object.fromEntries(columns.map((mark) => [mark, null])),
      };
      rowsByKey.set(key, row);
    } else if (coin.year < row.year) {
      // A design struck over several years sits at its first year.
      row.year = coin.year;
    }
    row.cells[coin.mintMark] = coin;
  }

  const rows = [...rowsByKey.values()].sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.variety === '' || b.variety === '') return a.variety === '' ? -1 : 1;
    return compareVariety(a.variety, b.variety);
  });
  return { mode, columns, rows };
}

/** Copies that may still be added to a coin owned `have` times. */
export function cellLimit(have: number): number {
  return Math.max(0, MAX_COPIES - have);
}

/** New counts with `n` clamped to 0..cellLimit(coin.quantity); 0 removes the key. */
export function setCellCount(counts: RollCounts, coin: QuickAddCoin, n: number): RollCounts {
  const clamped = Math.min(
    Math.max(0, Math.trunc(Number.isFinite(n) ? n : 0)),
    cellLimit(coin.quantity),
  );
  const next: Record<string, number> = { ...counts };
  if (clamped === 0) delete next[coin.id];
  else next[coin.id] = clamped;
  return next;
}

function* filledCells(grid: RollGridModel, counts: RollCounts): Generator<[QuickAddCoin, number]> {
  for (const row of grid.rows) {
    for (const mark of grid.columns) {
      const coin = row.cells[mark];
      if (!coin) continue;
      const n = counts[coin.id] ?? 0;
      if (n > 0) yield [coin, n];
    }
  }
}

/** Coins typed, cells above zero, and those cells whose coin isn't owned yet. */
export function rollTotals(
  grid: RollGridModel,
  counts: RollCounts,
): { coins: number; cells: number; newToYou: number } {
  let coins = 0;
  let cells = 0;
  let newToYou = 0;
  for (const [coin, n] of filledCells(grid, counts)) {
    coins += n;
    cells += 1;
    if (coin.quantity === 0) newToYou += 1;
  }
  return { coins, cells, newToYou };
}

/** The save request's items, in grid order. */
export function rollAdditionItems(
  grid: RollGridModel,
  counts: RollCounts,
): CollectionAdditionItemRequest[] {
  return [...filledCells(grid, counts)].map(([coin, copies]) => ({
    coinId: coin.id,
    copies,
  }));
}

/** Key of the first row of a year ("Go to year"), or null. */
export function firstRowOfYear(grid: RollGridModel, year: number): string | null {
  return grid.rows.find((row) => row.year === year)?.key ?? null;
}
