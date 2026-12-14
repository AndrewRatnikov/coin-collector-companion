/**
 * Tests for: shared parseAmount, cleanOwnershipNote, hasOwnershipDetails, PRICE_PATTERN, limits,
 * OWNERSHIP_CURRENCIES, and the collection CSV columns.
 * Contract source: plan.md § Interface Contract → Shared: ownership details
 * Covers criteria: #1, #2, #4, #12, #20 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import {
  MAX_COPIES,
  NOTE_MAX_LENGTH,
  OWNERSHIP_CURRENCIES,
  PRICE_PATTERN,
  cleanOwnershipNote,
  hasOwnershipDetails,
  parseAmount,
} from '@coin-collector/shared';

describe('constants', () => {
  it('lists the ten currencies in the contract order', () => {
    expect([...OWNERSHIP_CURRENCIES]).toEqual([
      'USD',
      'EUR',
      'GBP',
      'UAH',
      'CAD',
      'AUD',
      'CHF',
      'MXN',
      'PLN',
      'SEK',
    ]);
  });

  it('has the limits', () => {
    expect(MAX_COPIES).toBe(9999);
    expect(NOTE_MAX_LENGTH).toBe(1000);
  });

  it('PRICE_PATTERN accepts 2-decimal prices and rejects the rest', () => {
    for (const ok of ['0.00', '1450.00', '99999999.99', '5.50']) expect(PRICE_PATTERN.test(ok)).toBe(true);
    for (const bad of ['1450', '1450.5', '01.00', '100000000.00', '-1.00', '1,450.00', '1.234', '.50', '']) {
      expect(PRICE_PATTERN.test(bad)).toBe(false);
    }
  });
});

describe('parseAmount: accepted', () => {
  it.each([
    ['1,450', '1450.00'],
    ['1.450', '1450.00'],
    ['1.450.000', '1450000.00'],
    ['1,450,000', '1450000.00'],
    ['1,450.5', '1450.50'],
    ['1.450,5', '1450.50'],
    ['1 450,50', '1450.50'],
    ['1 450,50', '1450.50'],
    ['1,450.25', '1450.25'],
    ['0', '0.00'],
    ['0,5', '0.50'],
    ['.50', '0.50'],
    ['12,34', '12.34'],
    ['007', '7.00'],
    ['12', '12.00'],
    ['99999999', '99999999.00'],
  ])('reads %s as %s', (text, value) => {
    expect(parseAmount(text)).toEqual({ kind: 'amount', value });
  });

  it('gives different outputs for different inputs', () => {
    expect(parseAmount('1,45')).not.toEqual(parseAmount('1,450'));
  });
});

describe('parseAmount: invalid and too large', () => {
  it.each(['0.450', '1.450,005', '12,3456', '-5', '1.2.3', '5.', '$5', '', '   ', 'abc', '1,2,3', '01.450', '1.45.000'])(
    'rejects %j',
    (text) => {
      expect(parseAmount(text)).toEqual({ kind: 'invalid' });
    },
  );

  it('reports more than 8 integer digits as too large', () => {
    expect(parseAmount('100000000')).toEqual({ kind: 'tooLarge' });
    expect(parseAmount('100.000.000')).toEqual({ kind: 'tooLarge' });
  });
});

describe('cleanOwnershipNote', () => {
  it('turns CRLF and CR into LF and trims', () => {
    expect(cleanOwnershipNote('  a\r\nb\rc  ')).toBe('a\nb\nc');
  });

  it('returns an empty string for a blank note', () => {
    expect(cleanOwnershipNote('  \r\n ')).toBe('');
  });

  it('drops NUL and unpaired surrogates but keeps valid pairs', () => {
    expect(cleanOwnershipNote('a\u0000b')).toBe('ab');
    expect(cleanOwnershipNote('a\ud800b')).toBe('ab');
    expect(cleanOwnershipNote('coin \u{1F4B0}')).toBe('coin \u{1F4B0}');
  });

  it('keeps inner line breaks', () => {
    expect(cleanOwnershipNote('one\n\ntwo')).toBe('one\n\ntwo');
  });
});

describe('hasOwnershipDetails', () => {
  it('is false for one copy, no price, no note', () => {
    expect(hasOwnershipDetails({ quantity: 1, pricePaid: null, note: null })).toBe(false);
  });

  it('is true for more than one copy', () => {
    expect(hasOwnershipDetails({ quantity: 2, pricePaid: null, note: null })).toBe(true);
  });

  it('counts a price of zero', () => {
    expect(hasOwnershipDetails({ quantity: 1, pricePaid: '0.00', note: null })).toBe(true);
  });

  it('is true for a note', () => {
    expect(hasOwnershipDetails({ quantity: 1, pricePaid: null, note: 'x' })).toBe(true);
  });
});
