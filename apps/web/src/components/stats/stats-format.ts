import type { OwnershipCurrency } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import type { MessageKey } from '@/lib/i18n/locales/en';
import type { Locale } from '@/lib/i18n/types';
import { formatMoney } from '@/lib/money';
import { centsToPrice, type StatsPeriod } from './stats-math';

// Numbers, dates and period labels of the stats page, in the page language.

type Translate = (key: MessageKey) => string;

const NBSP = '\u00A0';

function formatDecimals(n: number, digits: number, locale: Locale): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(n);
}

/** '1,234' / '1234': the language's default grouping. */
export function formatCount(n: number, locale: Locale): string {
  return new Intl.NumberFormat(locale).format(n);
}

/** Always 1 decimal. */
export function formatAverage(n: number, locale: Locale): string {
  return formatDecimals(n, 1, locale);
}

/** '538.6 g', or '21.84 kg' from 1,000 g. The unit is picked after rounding to 1 decimal. */
export function formatWeight(grams: number, locale: Locale): string {
  return Math.round(grams * 10) / 10 < 1000
    ? `${formatDecimals(grams, 1, locale)}${NBSP}g`
    : `${formatDecimals(grams / 1000, 2, locale)}${NBSP}kg`;
}

/** 'Sep 14, 2026' */
export function formatDay(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(date);
}

/** 'May 21' in the year of `now`, else with the year. */
export function formatRecentDay(date: Date, now: Date, locale: Locale): string {
  if (date.getFullYear() !== now.getFullYear()) return formatDay(date, locale);
  return new Intl.DateTimeFormat(locale, { month: 'short', day: 'numeric' }).format(date);
}

/** 'September 2026' */
export function formatMonthYear(date: Date, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { month: 'long', year: 'numeric' }).format(date);
}

/** 'September 2026', 'Q3 2026' or '2026' */
export function formatPeriod(t: Translate, period: StatsPeriod, locale: Locale): string {
  if (period.unit === 'month') return formatMonthYear(new Date(period.year, period.index, 1), locale);
  if (period.unit === 'quarter') {
    return fill(t('stats.quarter'), { q: period.index, year: period.year });
  }
  return String(period.year);
}

/** The axis label: 'Sep' ('S' when compact), 'Q3 26' or '2027'. */
export function formatPeriodTick(
  t: Translate,
  period: StatsPeriod,
  locale: Locale,
  compact: boolean,
): string {
  if (period.unit === 'month') {
    return new Intl.DateTimeFormat(locale, { month: compact ? 'narrow' : 'short' }).format(
      new Date(period.year, period.index, 1),
    );
  }
  if (period.unit === 'quarter') {
    const year = String(period.year % 100).padStart(2, '0');
    return fill(t('stats.quarter'), { q: period.index, year });
  }
  return String(period.year);
}

export function formatCents(cents: number, currency: OwnershipCurrency, locale: Locale): string {
  return formatMoney(centsToPrice(cents), currency, locale);
}

/** '$613': chart ticks and labels. */
export function formatCentsWhole(
  cents: number,
  currency: OwnershipCurrency,
  locale: Locale,
): string {
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(cents / 100);
}
