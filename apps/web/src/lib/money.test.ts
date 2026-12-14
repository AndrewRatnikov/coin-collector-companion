/**
 * Tests for: lib/money (formatMoney, formatAmountInput, formatCopies)
 * Contract source: plan.md § Interface Contract → Web lib: money
 * Covers criteria: #8, #12 (from prd.md)
 *
 * Spanish output holds a no-break space before the symbol, so white space is normalised.
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { formatAmountInput, formatCopies, formatMoney } from '@/lib/money';

const norm = (s: string) => s.replace(/\s/g, ' ');

describe('formatMoney', () => {
  it('formats English dollars with two decimals', () => {
    expect(formatMoney('1450.00', 'USD', 'en')).toBe('$1,450.00');
    expect(formatMoney('0.00', 'USD', 'en')).toBe('$0.00');
    expect(formatMoney('12.50', 'USD', 'en')).toBe('$12.50');
  });

  it('formats Spanish euros with the symbol after', () => {
    expect(norm(formatMoney('1450.00', 'EUR', 'es'))).toBe('1450,00 €');
  });

  it('uses the coin currency', () => {
    expect(formatMoney('95.00', 'EUR', 'en')).toBe('€95.00');
    expect(formatMoney('95.00', 'GBP', 'en')).toBe('£95.00');
  });
});

describe('formatAmountInput', () => {
  it('has two decimals and no symbol', () => {
    expect(formatAmountInput('1450.00', 'en')).toBe('1,450.00');
    expect(formatAmountInput('1450.00', 'es')).toBe('1450,00');
    expect(formatAmountInput('0.50', 'en')).toBe('0.50');
    expect(formatAmountInput('0.50', 'es')).toBe('0,50');
  });
});

describe('formatCopies', () => {
  it('uses the thousands separator of the language', () => {
    expect(formatCopies(9999, 'en')).toBe('9,999');
    expect(formatCopies(9999, 'es')).toBe('9999');
    expect(formatCopies(2, 'en')).toBe('2');
  });
});
