import { OWNERSHIP_CURRENCIES, type OwnershipCurrency, type OwnershipItem } from '@coin-collector/shared';

// The currency of the last price saved in this browser (R6). Read it only in the browser, after
// mount or when the form opens, never during server rendering.
export const LAST_CURRENCY_STORAGE_KEY = 'ccc-last-currency';

function isCurrency(value: unknown): value is OwnershipCurrency {
  return typeof value === 'string' && (OWNERSHIP_CURRENCIES as readonly string[]).includes(value);
}

/** Null when absent, unknown, outside the browser, or when storage throws. */
export function readLastCurrency(): OwnershipCurrency | null {
  if (typeof window === 'undefined') return null;
  try {
    const stored = window.localStorage.getItem(LAST_CURRENCY_STORAGE_KEY);
    return isCurrency(stored) ? stored : null;
  } catch {
    return null;
  }
}

/** Never throws (private mode, full quota). */
export function writeLastCurrency(currency: OwnershipCurrency): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_CURRENCY_STORAGE_KEY, currency);
  } catch {
    // Remembering the currency is a convenience; losing it is fine.
  }
}

/**
 * R6: the last currency saved in this browser; else the one used by most of the user's priced
 * coins (a tie goes to the one earlier in OWNERSHIP_CURRENCIES); else USD.
 */
export function defaultCurrency(
  items: readonly OwnershipItem[] | undefined,
  last: OwnershipCurrency | null,
): OwnershipCurrency {
  if (last !== null) return last;
  const counts = new Map<OwnershipCurrency, number>();
  for (const item of items ?? []) {
    const { pricePaid, currency } = item;
    if (pricePaid !== null && pricePaid !== undefined && isCurrency(currency)) {
      counts.set(currency, (counts.get(currency) ?? 0) + 1);
    }
  }
  let best: OwnershipCurrency = 'USD';
  let bestCount = 0;
  for (const currency of OWNERSHIP_CURRENCIES) {
    const count = counts.get(currency) ?? 0;
    if (count > bestCount) {
      best = currency;
      bestCount = count;
    }
  }
  return best;
}
