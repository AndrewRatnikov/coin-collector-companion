import type { OwnershipCurrency } from '@coin-collector/shared';
import type { Locale } from '@/lib/i18n/types';

// Display formatting for prices and copies. `value` is always a wire price ('1450.00'), never
// the user's typed text: amounts are read with parseAmount from @coin-collector/shared.
// Spanish output holds a no-break space before the symbol ("1450,00 €").

const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** Intl currency style in the page language, always 2 decimals: '$1,450.00' / '1450,00 €'. */
export function formatMoney(value: string, currency: OwnershipCurrency, locale: Locale): string {
  return new Intl.NumberFormat(locale, { style: 'currency', currency, ...TWO_DECIMALS }).format(Number(value));
}

/** The amount as the form shows it after reading it: 2 decimals, no symbol ('1,450.00' / '1450,00'). */
export function formatAmountInput(value: string, locale: Locale): string {
  return new Intl.NumberFormat(locale, TWO_DECIMALS).format(Number(value));
}

/** A number of copies with the language's grouping ('9,999' / '9999'). */
export function formatCopies(count: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(count);
}
