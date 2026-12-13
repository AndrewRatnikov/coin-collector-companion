/**
 * Tests for: lib/last-currency
 * Contract source: plan.md § Interface Contract → Web lib: last currency
 * Covers criteria: #2 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { OwnershipCurrency, OwnershipItem } from '@coin-collector/shared';
import {
  LAST_CURRENCY_STORAGE_KEY,
  defaultCurrency,
  readLastCurrency,
  writeLastCurrency,
} from '@/lib/last-currency';

function owned(currency: OwnershipCurrency | null): OwnershipItem {
  return {
    coinId: `c-${Math.random()}`,
    coin: {} as OwnershipItem['coin'],
    ownedAt: new Date('2026-01-01'),
    grade: null,
    quantity: 1,
    pricePaid: currency ? '1.00' : null,
    currency,
    note: null,
  };
}

beforeEach(() => {
  window.localStorage.clear();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('storage key', () => {
  it('is ccc-last-currency', () => {
    expect(LAST_CURRENCY_STORAGE_KEY).toBe('ccc-last-currency');
  });
});

describe('readLastCurrency / writeLastCurrency', () => {
  it('returns null when nothing is stored', () => {
    expect(readLastCurrency()).toBeNull();
  });

  it('round-trips a currency', () => {
    writeLastCurrency('EUR');
    expect(window.localStorage.getItem('ccc-last-currency')).toBe('EUR');
    expect(readLastCurrency()).toBe('EUR');
    writeLastCurrency('PLN');
    expect(readLastCurrency()).toBe('PLN');
  });

  it('returns null for an unknown stored value', () => {
    window.localStorage.setItem('ccc-last-currency', 'XYZ');
    expect(readLastCurrency()).toBeNull();
  });

  it('returns null when storage throws on read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(readLastCurrency()).toBeNull();
  });

  it('never throws on write', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeLastCurrency('USD')).not.toThrow();
  });
});

describe('defaultCurrency', () => {
  it('prefers the last used currency', () => {
    expect(defaultCurrency([owned('EUR'), owned('EUR')], 'GBP')).toBe('GBP');
  });

  it('else the most used among priced coins', () => {
    expect(defaultCurrency([owned('EUR'), owned('GBP'), owned('GBP'), owned(null)], null)).toBe('GBP');
    expect(defaultCurrency([owned('EUR'), owned('EUR'), owned('GBP')], null)).toBe('EUR');
  });

  it('breaks a tie towards the earlier currency in the list', () => {
    expect(defaultCurrency([owned('GBP'), owned('EUR')], null)).toBe('EUR');
    expect(defaultCurrency([owned('SEK'), owned('UAH')], null)).toBe('UAH');
  });

  it('else USD', () => {
    expect(defaultCurrency([owned(null)], null)).toBe('USD');
    expect(defaultCurrency([], null)).toBe('USD');
    expect(defaultCurrency(undefined, null)).toBe('USD');
  });
});
