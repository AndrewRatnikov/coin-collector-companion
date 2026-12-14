/**
 * Tests for: import-details (hasDetailColumns, parseImportPrice, rowDetails, collectDetailWarnings)
 * Contract source: plan.md § Interface Contract → API: import cells
 * Covers criteria: #21, #22 (from prd.md)
 *
 * CONTRACT_GAPS: none
 */

import type { ImportColumnMapping } from '@coin-collector/shared';
import {
  collectDetailWarnings,
  hasDetailColumns,
  parseImportPrice,
  rowDetails,
} from './import-details';

const ALL: ImportColumnMapping = { copies: 0, totalPaid: 1, currency: 2, note: 3 };

function details(values: string[], mapping: ImportColumnMapping = ALL) {
  return rowDetails(values, mapping);
}

describe('hasDetailColumns', () => {
  it('is false when none of the four columns is mapped', () => {
    expect(hasDetailColumns({ year: 0, country: 1, denomination: 2, grade: 3 })).toBe(false);
    expect(hasDetailColumns({})).toBe(false);
  });

  it.each(['copies', 'totalPaid', 'currency', 'note'] as const)('is true when only %s is mapped', (field) => {
    expect(hasDetailColumns({ year: 0, [field]: 1 })).toBe(true);
  });
});

describe('parseImportPrice', () => {
  it('reads a plain amount without a marker', () => {
    expect(parseImportPrice('1450')).toEqual({ value: '1450.00', currency: null });
    expect(parseImportPrice('1,450.50')).toEqual({ value: '1450.50', currency: null });
    expect(parseImportPrice('0')).toEqual({ value: '0.00', currency: null });
  });

  it('reads a marker before or after the number, with optional white space', () => {
    expect(parseImportPrice('$5')).toEqual({ value: '5.00', currency: 'USD' });
    expect(parseImportPrice('€ 95,50')).toEqual({ value: '95.50', currency: 'EUR' });
    expect(parseImportPrice('£12.5')).toEqual({ value: '12.50', currency: 'GBP' });
    expect(parseImportPrice('₴1.200')).toEqual({ value: '1200.00', currency: 'UAH' });
    expect(parseImportPrice('50 EUR')).toEqual({ value: '50.00', currency: 'EUR' });
    expect(parseImportPrice('50eur')).toEqual({ value: '50.00', currency: 'EUR' });
    expect(parseImportPrice('chf 10')).toEqual({ value: '10.00', currency: 'CHF' });
    expect(parseImportPrice('99 pln')).toEqual({ value: '99.00', currency: 'PLN' });
  });

  it('returns null for an unreadable price', () => {
    for (const raw of ['zł 5', '5 zł', 'CA$5', 'C$5', 'A$5', 'MX$5', 'Fr. 5', '5 kr', 'abc', '', '$', '-5', '$ $5', '$5 EUR']) {
      expect(parseImportPrice(raw)).toBeNull();
    }
  });

  it('returns null for a too large price', () => {
    expect(parseImportPrice('100000000')).toBeNull();
    expect(parseImportPrice('$99999999.99')).toEqual({ value: '99999999.99', currency: 'USD' });
  });
});

describe('rowDetails', () => {
  it('reads copies, price, currency and note', () => {
    expect(details(['3', '1450.00', 'eur', 'from a fair'])).toEqual({
      quantity: 3,
      pricePaid: '1450.00',
      currency: 'EUR',
      note: 'from a fair',
    });
  });

  it('gives nulls for blank cells', () => {
    expect(details(['', '', '', ''])).toEqual({ quantity: null, pricePaid: null, currency: null, note: null });
  });

  it('only accepts whole numbers 1 to 9999 for copies', () => {
    expect(details(['9999', '', '', '']).quantity).toBe(9999);
    expect(details(['1', '', '', '']).quantity).toBe(1);
    for (const bad of ['0', '10000', '2.5', '-1', 'two', '1,000', '+3']) {
      expect(details([bad, '', '', '']).quantity).toBeNull();
    }
  });

  it('decides the currency: filled Currency cell wins over a marker in the price', () => {
    expect(details(['', '$50', 'EUR', '']).currency).toBe('EUR');
    expect(details(['', '$50', ' gbp ', '']).currency).toBe('GBP');
  });

  it('falls back to the marker in the price when the Currency cell is blank or unmapped', () => {
    expect(details(['', '$50', '', '']).currency).toBe('USD');
    expect(details(['', '€50', '', '']).currency).toBe('EUR');
    expect(details(['', '€50'], { totalPaid: 1 }).currency).toBe('EUR');
  });

  it('gives a null currency with a price when the file names none', () => {
    expect(details(['', '50', '', '']).pricePaid).toBe('50.00');
    expect(details(['', '50', '', '']).currency).toBeNull();
  });

  it('drops the price and the currency when the Currency cell is not a listed code', () => {
    expect(details(['', '€50', 'euro', ''])).toMatchObject({ pricePaid: null, currency: null });
    expect(details(['', '50', '$', ''])).toMatchObject({ pricePaid: null, currency: null });
  });

  it('ignores a Currency cell when there is no valid price', () => {
    expect(details(['', '', 'EUR', ''])).toMatchObject({ pricePaid: null, currency: null });
    expect(details(['', 'abc', 'EUR', ''])).toMatchObject({ pricePaid: null, currency: null });
  });

  it('strips one leading apostrophe only before = + - @', () => {
    expect(details(['', '', '', "'=SUM(A1)"]).note).toBe('=SUM(A1)');
    expect(details(['', '', '', "'+1"]).note).toBe('+1');
    expect(details(['', '', '', "'-1"]).note).toBe('-1');
    expect(details(['', '', '', "'@home"]).note).toBe('@home');
    expect(details(['', '', '', "'43 steel cent"]).note).toBe("'43 steel cent");
    expect(details(['', '', '', "''=x"]).note).toBe("''=x");
  });

  it('cleans the note and maps an empty one to null', () => {
    expect(details(['', '', '', '  a\r\nb  ']).note).toBe('a\nb');
    expect(details(['', '', '', '   ']).note).toBeNull();
  });

  it('drops a note over 1000 characters and keeps one of exactly 1000', () => {
    expect(details(['', '', '', 'x'.repeat(1001)]).note).toBeNull();
    expect(details(['', '', '', 'x'.repeat(1000)]).note).toBe('x'.repeat(1000));
  });

  it('reads only the mapped columns', () => {
    expect(details(['9', '10', 'EUR', 'n'], { note: 3 })).toEqual({
      quantity: null,
      pricePaid: null,
      currency: null,
      note: 'n',
    });
  });
});

describe('collectDetailWarnings', () => {
  it('returns nothing for clean or blank rows', () => {
    expect(
      collectDetailWarnings(
        [
          { line: 2, values: ['2', '10', 'USD', 'ok'] },
          { line: 3, values: ['', '', '', ''] },
        ],
        ALL,
      ),
    ).toEqual([]);
  });

  it('returns nothing when no detail column is mapped', () => {
    expect(collectDetailWarnings([{ line: 2, values: ['abc', 'abc', 'abc', 'abc'] }], { year: 0 })).toEqual([]);
  });

  it('warns about copies, price, currency and note with the cell text', () => {
    expect(collectDetailWarnings([{ line: 2, values: ['two', '', '', ''] }], ALL)).toEqual([
      { line: 2, code: 'copies_not_recognised', value: 'two' },
    ]);
    expect(collectDetailWarnings([{ line: 4, values: ['', 'zł 5', '', ''] }], ALL)).toEqual([
      { line: 4, code: 'price_not_recognised', value: 'zł 5' },
    ]);
    expect(collectDetailWarnings([{ line: 5, values: ['', '€50', 'euro', ''] }], ALL)).toEqual([
      { line: 5, code: 'currency_not_recognised', value: 'euro' },
    ]);
    expect(collectDetailWarnings([{ line: 6, values: ['', '', '', 'x'.repeat(1001)] }], ALL)).toEqual([
      { line: 6, code: 'note_too_long', value: '' },
    ]);
  });

  it('gives no currency warning for a Currency cell next to an invalid or missing price', () => {
    expect(collectDetailWarnings([{ line: 2, values: ['', '', 'euro', ''] }], ALL)).toEqual([]);
    expect(collectDetailWarnings([{ line: 2, values: ['', 'abc', 'euro', ''] }], ALL)).toEqual([
      { line: 2, code: 'price_not_recognised', value: 'abc' },
    ]);
  });

  it('keeps row order, and within a row copies, price, then note', () => {
    const out = collectDetailWarnings(
      [
        { line: 2, values: ['x', 'y', '', 'z'.repeat(1001)] },
        { line: 3, values: ['q', '', '', ''] },
      ],
      ALL,
    );
    expect(out.map((w) => `${w.line}:${w.code}`)).toEqual([
      '2:copies_not_recognised',
      '2:price_not_recognised',
      '2:note_too_long',
      '3:copies_not_recognised',
    ]);
  });
});
