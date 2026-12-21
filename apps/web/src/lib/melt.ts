import type { CoinMelt } from '@coin-collector/shared';
import type { Locale } from '@/lib/i18n/types';
import { formatMoney } from '@/lib/money';

/** 24 hours. A coin page cached with an older price loads the coin again in the browser. */
export const MELT_REFRESH_AFTER_MS = 86_400_000;

/** A dollar amount with 2 decimals ('$1,234.50'). */
export function formatUsd(value: number, locale: Locale): string {
  return formatMoney(value.toFixed(2), 'USD', locale);
}

/** The price's day in UTC, so the server and every browser print the same date. */
export function formatSpotDate(fetchedAt: string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(fetchedAt));
}

/** true for null, or when the price is more than 24 h old. */
export function shouldRefreshMelt(melt: CoinMelt | null, now: Date): boolean {
  if (melt === null) return true;
  return now.getTime() - Date.parse(melt.spot.fetchedAt) > MELT_REFRESH_AFTER_MS;
}
