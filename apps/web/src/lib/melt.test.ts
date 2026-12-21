/**
 * Tests for: apps/web/src/lib/melt.ts (formatting and the refresh rule)
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Web: apps/web/src/lib/melt.ts
 * Covers criteria: #9 (price older than the limit is refreshed or marked), #13 (dollar formatting and date)
 *
 * CONTRACT_GAPs: none
 */

import { describe, expect, it } from 'vitest';
import type { CoinMelt } from '@coin-collector/shared';
import { MELT_REFRESH_AFTER_MS, formatSpotDate, formatUsd, shouldRefreshMelt } from '@/lib/melt';
import { formatMoney } from '@/lib/money';

const NOW = new Date('2026-12-21T12:00:00.000Z');
const HOUR = 3_600_000;

function meltFetchedAt(fetchedAt: Date): CoinMelt {
  return {
    metal: 'silver',
    valueUsd: 23.2,
    spot: { pricePerOztUsd: 30, fetchedAt: fetchedAt.toISOString(), stale: false },
  };
}

describe('MELT_REFRESH_AFTER_MS', () => {
  it('is 24 hours', () => {
    expect(MELT_REFRESH_AFTER_MS).toBe(86_400_000);
  });
});

describe('formatUsd', () => {
  it('formats dollars with two decimals and grouping in English', () => {
    expect(formatUsd(23.2, 'en')).toBe('$23.20');
    expect(formatUsd(1234.5, 'en')).toBe('$1,234.50');
    expect(formatUsd(0, 'en')).toBe('$0.00');
  });

  it('gives the same text as formatMoney of the two-decimal string, in both languages', () => {
    for (const locale of ['en', 'es'] as const) {
      expect(formatUsd(969.5, locale)).toBe(formatMoney('969.50', 'USD', locale));
      expect(formatUsd(23.2, locale)).toBe(formatMoney('23.20', 'USD', locale));
    }
  });

  it('uses the Spanish decimal comma', () => {
    expect(formatUsd(23.2, 'es')).toContain('23,20');
    expect(formatUsd(23.2, 'es')).not.toBe(formatUsd(23.2, 'en'));
  });
});

describe('formatSpotDate', () => {
  it('formats a medium date in English', () => {
    expect(formatSpotDate('2026-12-21T06:00:01.000Z', 'en')).toBe('Dec 21, 2026');
    expect(formatSpotDate('2026-03-05T06:00:01.000Z', 'en')).toBe('Mar 5, 2026');
  });

  it('uses UTC, so the date does not depend on the time zone of the reader', () => {
    expect(formatSpotDate('2026-12-21T00:00:01.000Z', 'en')).toBe('Dec 21, 2026');
    expect(formatSpotDate('2026-12-21T23:59:59.000Z', 'en')).toBe('Dec 21, 2026');
    expect(formatSpotDate('2026-12-22T00:00:00.000Z', 'en')).toBe('Dec 22, 2026');
  });

  it('formats in Spanish with the same rule', () => {
    const expected = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeZone: 'UTC' }).format(
      new Date('2026-12-21T23:59:59.000Z'),
    );
    expect(formatSpotDate('2026-12-21T23:59:59.000Z', 'es')).toBe(expected);
    expect(formatSpotDate('2026-12-21T23:59:59.000Z', 'es')).not.toBe(
      formatSpotDate('2026-12-21T23:59:59.000Z', 'en'),
    );
  });
});

describe('shouldRefreshMelt', () => {
  it('is true when there is no melt value yet', () => {
    expect(shouldRefreshMelt(null, NOW)).toBe(true);
  });

  it('is false for a price a few hours old', () => {
    expect(shouldRefreshMelt(meltFetchedAt(new Date(NOW.getTime() - 6 * HOUR)), NOW)).toBe(false);
    expect(shouldRefreshMelt(meltFetchedAt(NOW), NOW)).toBe(false);
  });

  it('is false at exactly 24 hours and true 1 ms later', () => {
    expect(shouldRefreshMelt(meltFetchedAt(new Date(NOW.getTime() - 24 * HOUR)), NOW)).toBe(false);
    expect(shouldRefreshMelt(meltFetchedAt(new Date(NOW.getTime() - 24 * HOUR - 1)), NOW)).toBe(true);
  });

  it('is true for a price several days old', () => {
    expect(shouldRefreshMelt(meltFetchedAt(new Date(NOW.getTime() - 96 * HOUR)), NOW)).toBe(true);
  });
});
