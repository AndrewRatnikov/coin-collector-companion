/**
 * Tests for: components/stats/stats-format (numbers, dates and period labels for the stats page)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Module: stats-format.ts
 * Covers criteria: #7 (formats of R7 to R9), #10 (period labels) (from prd.md)
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: Spanish month and quarter tick text is not specified, so Spanish tests compare against
 *   Intl output only where the contract says "through Intl".
 *
 * Dates use local constructors so the suite passes in any time zone.
 */

import { describe, expect, it } from 'vitest';
import en from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { formatMoney } from '@/lib/money';
import {
  formatAverage,
  formatCents,
  formatCentsWhole,
  formatCount,
  formatDay,
  formatMonthYear,
  formatPeriod,
  formatPeriodTick,
  formatRecentDay,
  formatWeight,
} from '@/components/stats/stats-format';
import type { StatsPeriod } from '@/components/stats/stats-math';

const tEn = (key: MessageKey) => en[key];
const tEs = (key: MessageKey) => es[key];

function d(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12);
}

const SEP_2026: StatsPeriod = { unit: 'month', year: 2026, index: 8, key: '2026-09' };
const Q3_2026: StatsPeriod = { unit: 'quarter', year: 2026, index: 3, key: '2026-Q3' };
const Y_2027: StatsPeriod = { unit: 'year', year: 2027, index: 0, key: '2027' };
const NBSP = '\u00A0';

describe('formatCount', () => {
  it('uses the language default grouping', () => {
    expect(formatCount(1234, 'en')).toBe('1,234');
    expect(formatCount(1234, 'es')).toBe('1234');
    expect(formatCount(12345, 'es')).toBe('12.345');
    expect(formatCount(12345, 'en')).toBe('12,345');
  });

  it('leaves small numbers alone', () => {
    expect(formatCount(0, 'en')).toBe('0');
    expect(formatCount(999, 'es')).toBe('999');
  });
});

describe('formatAverage', () => {
  it('always has one decimal', () => {
    expect(formatAverage(3, 'en')).toBe('3.0');
    expect(formatAverage(2.34, 'en')).toBe('2.3');
    expect(formatAverage(2.36, 'en')).toBe('2.4');
  });

  it('uses the language decimal separator', () => {
    expect(formatAverage(2.36, 'es')).toBe('2,4');
  });
});

describe('formatWeight', () => {
  it('writes grams with one decimal under 1,000 g', () => {
    expect(formatWeight(538.6, 'en')).toBe(`538.6${NBSP}g`);
    expect(formatWeight(12, 'en')).toBe(`12.0${NBSP}g`);
  });

  it('writes kilograms with two decimals from 1,000 g', () => {
    expect(formatWeight(21840, 'en')).toBe(`21.84${NBSP}kg`);
    expect(formatWeight(1000, 'en')).toBe(`1.00${NBSP}kg`);
  });

  it('picks the unit after rounding to one decimal', () => {
    expect(formatWeight(999.94, 'en')).toBe(`999.9${NBSP}g`);
    expect(formatWeight(999.96, 'en')).toBe(`1.00${NBSP}kg`);
  });

  it('uses the language separators', () => {
    expect(formatWeight(538.6, 'es')).toBe(`538,6${NBSP}g`);
  });
});

describe('formatDay, formatRecentDay and formatMonthYear', () => {
  it('writes a medium date', () => {
    expect(formatDay(d(2026, 9, 14), 'en')).toBe('Sep 14, 2026');
    expect(formatDay(d(2026, 9, 14), 'es')).toBe(new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(d(2026, 9, 14)));
  });

  it('leaves the year out for a day in the current year', () => {
    expect(formatRecentDay(d(2026, 5, 21), d(2026, 9, 14), 'en')).toBe('May 21');
  });

  it('keeps the year for another year', () => {
    expect(formatRecentDay(d(2025, 5, 21), d(2026, 9, 14), 'en')).toBe('May 21, 2025');
    expect(formatRecentDay(d(2026, 5, 21), d(2027, 1, 2), 'en')).toBe('May 21, 2026');
  });

  it('writes a month with its year', () => {
    expect(formatMonthYear(d(2026, 9, 3), 'en')).toBe('September 2026');
    expect(formatMonthYear(d(2027, 1, 30), 'en')).toBe('January 2027');
  });
});

describe('formatPeriod', () => {
  it('writes a month with its year, a quarter from the copy, and a year', () => {
    expect(formatPeriod(tEn, SEP_2026, 'en')).toBe('September 2026');
    expect(formatPeriod(tEn, Q3_2026, 'en')).toBe('Q3 2026');
    expect(formatPeriod(tEn, Y_2027, 'en')).toBe('2027');
  });

  it('uses the page language for the quarter', () => {
    expect(formatPeriod(tEs, Q3_2026, 'es')).toBe('T3 2026');
  });
});

describe('formatPeriodTick', () => {
  it('writes a short month, and its first letter when compact', () => {
    expect(formatPeriodTick(tEn, SEP_2026, 'en', false)).toBe('Sep');
    expect(formatPeriodTick(tEn, SEP_2026, 'en', true)).toBe('S');
    expect(formatPeriodTick(tEn, { ...SEP_2026, index: 0, key: '2026-01' }, 'en', false)).toBe('Jan');
  });

  it('writes a quarter as Q3 26 and a year in full', () => {
    expect(formatPeriodTick(tEn, Q3_2026, 'en', false)).toBe('Q3 26');
    expect(formatPeriodTick(tEn, { ...Q3_2026, index: 1, key: '2026-Q1' }, 'en', false)).toBe('Q1 26');
    expect(formatPeriodTick(tEn, Y_2027, 'en', false)).toBe('2027');
  });
});

describe('formatCents and formatCentsWhole', () => {
  it('goes through formatMoney with two decimals', () => {
    expect(formatCents(145050, 'USD', 'en')).toBe('$1,450.50');
    expect(formatCents(9500, 'EUR', 'es')).toBe(formatMoney('95.00', 'EUR', 'es'));
    expect(formatCents(5, 'USD', 'en')).toBe('$0.05');
  });

  it('writes whole units for chart ticks and labels', () => {
    expect(formatCentsWhole(61300, 'USD', 'en')).toBe('$613');
    expect(formatCentsWhole(9500, 'EUR', 'en')).toBe('€95');
    expect(formatCentsWhole(0, 'USD', 'en')).toBe('$0');
  });
});
