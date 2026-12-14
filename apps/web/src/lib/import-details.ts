import type {
  CoinGrade,
  ImportConfirmDetails,
  ImportPreviewRow,
  OwnershipCurrency,
  OwnershipItem,
  OwnershipValues,
} from '@coin-collector/shared';
import { DEFAULT_OWNERSHIP_VALUES, ownershipValuesOf } from '@/lib/coin-details';
import { effectiveCoin, type ImportDecisions } from '@/lib/import-selection';

// The import page's comparison of the file's values with the collection (R35, R36). The preview
// returns only the values read from the file; the stored ones come from GET /collection, which
// the app already loads. `stored === null` means "not loaded or failed".

export type StoredValues = ReadonlyMap<string, OwnershipValues>;

/** Coin id -> stored values with defaults; null for undefined (not loaded or failed). */
export function storedValuesOf(items: readonly OwnershipItem[] | undefined): StoredValues | null {
  if (items === undefined) return null;
  return new Map(items.map((item) => [item.coinId, ownershipValuesOf(item)]));
}

export interface CoinFileValues {
  coinId: string;
  grade: CoinGrade | null;
  quantity: number | null;
  pricePaid: string | null;
  currency: OwnershipCurrency | null;
  note: string | null;
}

/**
 * One entry per effective coin, in file order. Per field, the first row with a valid value wins;
 * the price and its currency come from the same row, and a price without a currency gets
 * `fallbackCurrency` (the "Prices with no currency are in" select).
 */
export function fileValuesByCoin(
  rows: readonly ImportPreviewRow[],
  decisions: ImportDecisions,
  fallbackCurrency: OwnershipCurrency,
): CoinFileValues[] {
  const byCoin = new Map<string, CoinFileValues>();
  for (const row of rows) {
    const coin = effectiveCoin(row, decisions[row.line]);
    if (coin === null) continue;
    let entry = byCoin.get(coin.id);
    if (entry === undefined) {
      entry = { coinId: coin.id, grade: null, quantity: null, pricePaid: null, currency: null, note: null };
      byCoin.set(coin.id, entry);
    }
    if (entry.grade === null && row.grade !== null) entry.grade = row.grade;
    const details = row.details;
    if (details === undefined) continue;
    if (entry.quantity === null && details.quantity !== null) entry.quantity = details.quantity;
    if (entry.pricePaid === null && details.pricePaid !== null) {
      entry.pricePaid = details.pricePaid;
      entry.currency = details.currency ?? fallbackCurrency;
    }
    if (entry.note === null && details.note !== null) entry.note = details.note;
  }
  return [...byCoin.values()];
}

/**
 * The confirm request's `details`: coins with a copies, price or note value, with only those
 * keys. Every valid value is sent, including 1 copy, which must overwrite a stored 3.
 */
export function confirmDetails(values: readonly CoinFileValues[]): ImportConfirmDetails[] {
  const out: ImportConfirmDetails[] = [];
  for (const v of values) {
    const entry: ImportConfirmDetails = { coinId: v.coinId };
    if (v.quantity !== null) entry.quantity = v.quantity;
    if (v.pricePaid !== null && v.currency !== null) {
      entry.pricePaid = v.pricePaid;
      entry.currency = v.currency;
    }
    if (v.note !== null) entry.note = v.note;
    if (Object.keys(entry).length > 1) out.push(entry);
  }
  return out;
}

// Whether the file changes copies, price with its currency, or note, compared with `base`.
function detailsDiffer(v: CoinFileValues, base: OwnershipValues): boolean {
  if (v.quantity !== null && v.quantity !== base.quantity) return true;
  if (v.pricePaid !== null && (v.pricePaid !== base.pricePaid || v.currency !== base.currency)) return true;
  return v.note !== null && v.note !== base.note;
}

function gradeDiffers(v: CoinFileValues, base: OwnershipValues): boolean {
  return v.grade !== null && v.grade !== base.grade;
}

// A coin not in the collection is compared with the defaults (1 copy, nothing else).
function baseOf(coinId: string, stored: StoredValues): OwnershipValues {
  return stored.get(coinId) ?? DEFAULT_OWNERSHIP_VALUES;
}

/** "Grades to set": with the collection, grades that differ; without it, every grade. */
export function countGradesToSet(values: readonly CoinFileValues[], stored: StoredValues | null): number {
  if (stored === null) return values.filter((v) => v.grade !== null).length;
  return values.filter((v) => gradeDiffers(v, baseOf(v.coinId, stored))).length;
}

/**
 * "Details to set": with the collection, coins whose copies, price or note differ from the stored
 * values (or the defaults); without it, coins with a price, a note, or copies other than 1.
 */
export function countDetailsToSet(values: readonly CoinFileValues[], stored: StoredValues | null): number {
  if (stored === null) {
    return values.filter((v) => detailsDiffer(v, DEFAULT_OWNERSHIP_VALUES)).length;
  }
  return values.filter((v) => detailsDiffer(v, baseOf(v.coinId, stored))).length;
}

/** Owned coins ("in stored", not the preview's flag) whose values the file changes; empty for null. */
export function changedOwnedCoinIds(
  values: readonly CoinFileValues[],
  stored: StoredValues | null,
): ReadonlySet<string> {
  const ids = new Set<string>();
  if (stored === null) return ids;
  for (const v of values) {
    const base = stored.get(v.coinId);
    if (base !== undefined && (detailsDiffer(v, base) || gradeDiffers(v, base))) ids.add(v.coinId);
  }
  return ids;
}
