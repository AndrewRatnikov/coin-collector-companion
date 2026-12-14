/**
 * Tests for: column-mapping (HEADER_SYNONYMS, suggestMapping, parseMappingField)
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (Module: column-mapping.ts)
 *                   and § Column mapping (binding); runs/run_20261104_064643/plan.md § Approach 3
 *                   runs/run_20261212_220243/plan.md § API: import cells (HEADER_SYNONYMS, R32)
 * Covers criteria: #13 (from runs/run_20261005_212015/prd.md); #1, #2 (from runs/run_20261104_064643/prd.md);
 *                   #21 (from runs/run_20261212_220243/prd.md)
 *
 * run_20261212_220243: the "Notes" header is now mapped to the note field, so two old expectations
 * change (the unknown-header test and the "unrelated headers" test); a block for the four new fields is added.
 *
 * CONTRACT_GAP: none.
 */

import { IMPORT_FIELDS, isImportMappingComplete } from '@coin-collector/shared';
import { CsvImportError } from './csv-parser';
import { HEADER_SYNONYMS, parseMappingField, suggestMapping } from './column-mapping';

function codeOf(fn: () => unknown): string | undefined {
  try {
    fn();
  } catch (err) {
    return err instanceof CsvImportError ? err.code : `not-a-CsvImportError:${String(err)}`;
  }
  return undefined;
}

describe('HEADER_SYNONYMS', () => {
  it('has the documented synonym lists for every field', () => {
    expect(Object.keys(HEADER_SYNONYMS).sort()).toEqual([...IMPORT_FIELDS].sort());
    expect(HEADER_SYNONYMS.year).toEqual(expect.arrayContaining(['year', 'yr', 'date', 'year minted']));
    expect(HEADER_SYNONYMS.country).toEqual(
      expect.arrayContaining(['country', 'nation', 'issuer', 'issuing country']),
    );
    expect(HEADER_SYNONYMS.denomination).toEqual(
      expect.arrayContaining(['denomination', 'denom', 'face value', 'value', 'nominal']),
    );
    expect(HEADER_SYNONYMS.mintMark).toEqual(expect.arrayContaining(['mint mark', 'mintmark', 'mint', 'mm']));
    expect(HEADER_SYNONYMS.variety).toEqual(expect.arrayContaining(['variety', 'variant', 'var']));
    expect(HEADER_SYNONYMS.combined).toEqual(
      expect.arrayContaining(['coin', 'description', 'title', 'name', 'item']),
    );
    expect(HEADER_SYNONYMS.grade).toEqual(expect.arrayContaining(['grade', 'condition', 'estado', 'conservacion']));
  });

  it('includes grade as an import field', () => {
    expect(IMPORT_FIELDS).toContain('grade');
  });

  it('appends copies, totalPaid, currency and note after grade, in that order', () => {
    const tail = IMPORT_FIELDS.slice(IMPORT_FIELDS.indexOf('grade'));
    expect(tail).toEqual(['grade', 'copies', 'totalPaid', 'currency', 'note']);
  });

  it('has exactly the R32 lists for the new fields', () => {
    expect([...HEADER_SYNONYMS.copies].sort()).toEqual(
      ['quantity', 'qty', 'copies', 'count', 'cantidad', 'ejemplares'].sort(),
    );
    expect([...HEADER_SYNONYMS.totalPaid].sort()).toEqual(
      [
        'price paid',
        'total paid',
        'paid',
        'cost',
        'purchase price',
        'precio pagado',
        'total pagado',
        'coste',
      ].sort(),
    );
    expect([...HEADER_SYNONYMS.currency].sort()).toEqual(['currency', 'moneda de pago', 'divisa'].sort());
    expect([...HEADER_SYNONYMS.note].sort()).toEqual(
      ['notes', 'note', 'comments', 'notas', 'nota', 'comentarios'].sort(),
    );
    expect(HEADER_SYNONYMS.totalPaid).not.toContain('price');
    expect(HEADER_SYNONYMS.currency).not.toContain('moneda');
  });
});

describe('suggestMapping', () => {
  it('maps the standard English headers to their column indexes', () => {
    expect(suggestMapping(['Year', 'Country', 'Denomination', 'Mint Mark', 'Variety'])).toEqual({
      year: 0,
      country: 1,
      denomination: 2,
      mintMark: 3,
      variety: 4,
    });
  });

  it('follows the column order of the file, not the field order', () => {
    expect(suggestMapping(['Variety', 'Denomination', 'Country', 'Year'])).toEqual({
      variety: 0,
      denomination: 1,
      country: 2,
      year: 3,
    });
  });

  it('ignores case, surrounding whitespace and collapses inner whitespace', () => {
    expect(suggestMapping(['  YEAR  ', 'cOuNtRy', 'Mint    Mark'])).toEqual({
      year: 0,
      country: 1,
      mintMark: 2,
    });
  });

  it('treats underscore, hyphen and dot as spaces', () => {
    expect(suggestMapping(['mint_mark', 'face-value', 'year.minted', 'issuing_country'])).toEqual({
      mintMark: 0,
      denomination: 1,
      year: 2,
      country: 3,
    });
  });

  it('recognises the other documented synonyms', () => {
    expect(suggestMapping(['Yr', 'Nation', 'Denom', 'MM', 'Variant'])).toEqual({
      year: 0,
      country: 1,
      denomination: 2,
      mintMark: 3,
      variety: 4,
    });
    expect(suggestMapping(['Coin', 'Issuer', 'Nominal'])).toEqual({ combined: 0, country: 1, denomination: 2 });
  });

  it('ignores unknown headers, which keep their column index free, and maps the Grade and Notes headers', () => {
    expect(suggestMapping(['Price', 'Year', 'Grade', 'Country', 'Notes', 'Denomination'])).toEqual({
      year: 1,
      grade: 2,
      country: 3,
      note: 4,
      denomination: 5,
    });
  });

  it('assigns each field only once: the first matching header wins, a later synonym is ignored', () => {
    expect(suggestMapping(['Year', 'Date', 'Country', 'Denomination'])).toEqual({
      year: 0,
      country: 2,
      denomination: 3,
    });
    expect(suggestMapping(['Mint', 'Mint Mark', 'Year'])).toEqual({ mintMark: 0, year: 2 });
  });

  it('returns an empty mapping when nothing matches', () => {
    expect(suggestMapping(['foo', 'bar'])).toEqual({});
    expect(suggestMapping([])).toEqual({});
  });

  it('produces a mapping that isImportMappingComplete accepts for a typical file and rejects otherwise', () => {
    expect(isImportMappingComplete(suggestMapping(['Year', 'Country', 'Denomination']))).toBe(true);
    expect(isImportMappingComplete(suggestMapping(['Coin', 'Country', 'Denomination']))).toBe(true);
    expect(isImportMappingComplete(suggestMapping(['Year', 'Country']))).toBe(false);
  });

  describe('grade column', () => {
    it.each([['Grade'], ['Condition'], ['Estado'], ['Conservación'], ['Conservacion']])(
      'maps the header %s to grade',
      (header) => {
        expect(suggestMapping(['Year', header])).toEqual({ year: 0, grade: 1 });
      },
    );

    it('is accent- and case-insensitive and ignores surrounding whitespace', () => {
      expect(suggestMapping(['CONSERVACIÓN'])).toEqual({ grade: 0 });
      expect(suggestMapping([' Estado '])).toEqual({ grade: 0 });
      expect(suggestMapping(['conservación'])).toEqual({ grade: 0 });
      expect(suggestMapping(['CONDITION'])).toEqual({ grade: 0 });
    });

    it('maps only the first grade-like header', () => {
      expect(suggestMapping(['Condition', 'Grade', 'Year'])).toEqual({ grade: 0, year: 2 });
    });

    it('does not map unrelated headers to grade', () => {
      expect(suggestMapping(['Price', 'Gradient'])).toEqual({});
      expect(suggestMapping(['Notes', 'Price', 'Gradient'])).toEqual({ note: 0 });
    });

    it('never makes the mapping complete on its own (grade is optional)', () => {
      expect(isImportMappingComplete(suggestMapping(['Year', 'Country', 'Grade']))).toBe(false);
      expect(isImportMappingComplete(suggestMapping(['Year', 'Country', 'Denomination', 'Grade']))).toBe(true);
      expect(isImportMappingComplete(suggestMapping(['Year', 'Country', 'Denomination']))).toBe(true);
    });

    it('accent stripping does not break the existing headers', () => {
      expect(suggestMapping(['Year', 'Country'])).toEqual({ year: 0, country: 1 });
    });
  });

  describe('detail columns (R32)', () => {
    it('maps the app\'s own export header without manual help', () => {
      const header = [
        'Country',
        'Denomination',
        'Year',
        'Mint mark',
        'Variety',
        'Grade',
        'Series',
        'Key date',
        'Mintage',
        'Owned since',
        'Quantity',
        'Price paid',
        'Currency',
        'Notes',
      ];
      expect(suggestMapping(header)).toEqual({
        country: 0,
        denomination: 1,
        year: 2,
        mintMark: 3,
        variety: 4,
        grade: 5,
        copies: 10,
        totalPaid: 11,
        currency: 12,
        note: 13,
      });
    });

    it.each([
      ['Quantity', 'copies'],
      ['QTY', 'copies'],
      ['Copies', 'copies'],
      ['Count', 'copies'],
      ['Cantidad', 'copies'],
      ['Ejemplares', 'copies'],
      ['Price paid', 'totalPaid'],
      ['Total paid', 'totalPaid'],
      ['Paid', 'totalPaid'],
      ['Cost', 'totalPaid'],
      ['Purchase price', 'totalPaid'],
      ['Precio pagado', 'totalPaid'],
      ['Total pagado', 'totalPaid'],
      ['Coste', 'totalPaid'],
      ['Currency', 'currency'],
      ['Moneda de pago', 'currency'],
      ['Divisa', 'currency'],
      ['Notes', 'note'],
      ['Note', 'note'],
      ['Comments', 'note'],
      ['Notas', 'note'],
      ['Nota', 'note'],
      ['Comentarios', 'note'],
    ])('maps the header %s to %s', (header, field) => {
      expect(suggestMapping(['Year', header])).toEqual({ year: 0, [field]: 1 });
    });

    it('is case- and accent-insensitive', () => {
      expect(suggestMapping(['PRECIO PAGADO'])).toEqual({ totalPaid: 0 });
      expect(suggestMapping(['COMENTARIOS'])).toEqual({ note: 0 });
    });

    it('leaves "Price" and "Moneda" alone unmapped', () => {
      expect(suggestMapping(['Price'])).toEqual({});
      expect(suggestMapping(['Moneda'])).toEqual({});
    });

    it('does not make a mapping complete', () => {
      expect(isImportMappingComplete(suggestMapping(['Year', 'Country', 'Quantity', 'Notes']))).toBe(false);
    });
  });
});

describe('parseMappingField', () => {
  it('returns null for undefined and the empty string (caller falls back to suggestMapping)', () => {
    expect(parseMappingField(undefined, 5)).toBeNull();
    expect(parseMappingField('', 5)).toBeNull();
  });

  it('parses a valid JSON object of field -> column index', () => {
    expect(parseMappingField('{"year":0,"country":1,"denomination":2}', 3)).toEqual({
      year: 0,
      country: 1,
      denomination: 2,
    });
    expect(parseMappingField('{"year":2,"country":0,"denomination":1,"mintMark":4}', 5)).toEqual({
      year: 2,
      country: 0,
      denomination: 1,
      mintMark: 4,
    });
  });

  it('omits null values from the result (null = unmapped)', () => {
    const result = parseMappingField('{"year":0,"country":1,"denomination":2,"mintMark":null}', 3);
    expect(result).toEqual({ year: 0, country: 1, denomination: 2 });
    expect(result).not.toHaveProperty('mintMark');
  });

  it('accepts the combined field', () => {
    expect(parseMappingField('{"combined":0,"country":1,"denomination":2}', 3)).toEqual({
      combined: 0,
      country: 1,
      denomination: 2,
    });
  });

  it('accepts the grade field and omits it when null', () => {
    expect(parseMappingField('{"year":0,"country":1,"denomination":2,"grade":3}', 4)).toEqual({
      year: 0,
      country: 1,
      denomination: 2,
      grade: 3,
    });
    const unmapped = parseMappingField('{"year":0,"country":1,"denomination":2,"grade":null}', 4);
    expect(unmapped).toEqual({ year: 0, country: 1, denomination: 2 });
    expect(unmapped).not.toHaveProperty('grade');
  });

  it('applies the column-uniqueness and bounds rules to grade', () => {
    expect(codeOf(() => parseMappingField('{"year":0,"grade":0}', 3))).toBe('IMPORT_INVALID_MAPPING');
    expect(codeOf(() => parseMappingField('{"grade":3}', 3))).toBe('IMPORT_INVALID_MAPPING');
    expect(codeOf(() => parseMappingField('{"grade":"1"}', 3))).toBe('IMPORT_INVALID_MAPPING');
    expect(parseMappingField('{"grade":2}', 3)).toEqual({ grade: 2 });
  });

  it('accepts the four detail fields and applies the same rules to them', () => {
    expect(parseMappingField('{"copies":0,"totalPaid":1,"currency":2,"note":3}', 4)).toEqual({
      copies: 0,
      totalPaid: 1,
      currency: 2,
      note: 3,
    });
    expect(parseMappingField('{"copies":null,"note":1}', 2)).toEqual({ note: 1 });
    expect(codeOf(() => parseMappingField('{"copies":0,"note":0}', 2))).toBe('IMPORT_INVALID_MAPPING');
    expect(codeOf(() => parseMappingField('{"totalPaid":5}', 2))).toBe('IMPORT_INVALID_MAPPING');
  });

  it('accepts an empty object', () => {
    expect(parseMappingField('{}', 3)).toEqual({});
  });

  it.each([
    ['not JSON', 'year=0'],
    ['truncated JSON', '{"year":'],
    ['a JSON array', '[0,1]'],
    ['a JSON string', '"year"'],
    ['a JSON number', '5'],
    ['JSON null', 'null'],
    ['an unknown field key', '{"price":0}'],
    ['a string index', '{"year":"0"}'],
    ['a fractional index', '{"year":0.5}'],
    ['a negative index', '{"year":-1}'],
    ['an index equal to columnCount', '{"year":3}'],
    ['an index above columnCount', '{"year":99}'],
    ['a boolean value', '{"year":true}'],
    ['the same column used twice', '{"year":0,"country":0}'],
  ])('rejects %s with IMPORT_INVALID_MAPPING', (_label, raw) => {
    expect(codeOf(() => parseMappingField(raw, 3))).toBe('IMPORT_INVALID_MAPPING');
  });

  it('checks the index bound against columnCount (boundary)', () => {
    expect(parseMappingField('{"year":2}', 3)).toEqual({ year: 2 });
    expect(codeOf(() => parseMappingField('{"year":2}', 2))).toBe('IMPORT_INVALID_MAPPING');
  });

  it('allows several unmapped (null) fields even though they share the value null', () => {
    expect(parseMappingField('{"year":0,"mintMark":null,"variety":null}', 1)).toEqual({ year: 0 });
  });
});
