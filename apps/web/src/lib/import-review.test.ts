/**
 * Tests for: lib/import-review (the pure Review, Start and Done helpers)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §5 and § Interface Contract (Web lib: import-review.ts)
 * Covers criteria: #8, #9, #15, #16, #17, #19, #20, #21, #22, #23, #26, #27, #32, #39
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import {
  IMPORT_MAX_FILE_BYTES,
  type ChecklistProgressItem,
  type ImportCoinSummary,
  type ImportColumnMapping,
  type ImportPreviewRow,
} from '@coin-collector/shared';
import en from '@/lib/i18n/locales/en';
import type { MessageKey } from '@/lib/i18n/locales/en';
import {
  CHECKLISTS_INITIAL_DESKTOP,
  CHECKLISTS_INITIAL_PHONE,
  DECISIONS_INITIAL_DESKTOP,
  DECISIONS_INITIAL_PHONE,
  IMPORT_VALUE_MAX_LENGTH,
  REVIEW_PAGE_SIZE,
  REVIEW_SECTION_ORDER,
  checkFileBeforeRead,
  columnFieldRows,
  columnFieldStatus,
  columnValues,
  findRows,
  importErrorHint,
  missingFields,
  reviewBarStatus,
  reviewSections,
  rowsLikeThis,
  showMoreCount,
  showNoneMatched,
  sortChecklistProgress,
  truncateImportValue,
  unusedColumns,
} from '@/lib/import-review';
import type { ImportDecisions } from '@/lib/import-selection';

function coin(id: string, overrides: Partial<ImportCoinSummary> = {}): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1922,
    mintMark: '',
    variety: '',
    name: id,
    owned: false,
    status: 'approved',
    ...overrides,
  };
}

function row(line: number, overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return {
    line,
    values: ['USA', 'Cent', '1922'],
    status: 'matched',
    reason: null,
    coin: coin(`coin-${line}`),
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

const ambiguous = (line: number, values = ['USA', 'Cent', '1922'], ids = ['a', 'b']) =>
  row(line, {
    status: 'ambiguous',
    reason: 'multiple_matches',
    coin: null,
    values,
    candidates: ids.map((id) => coin(id)),
  });

describe('values of a column', () => {
  it('cuts only values longer than 24 characters, adding "…"', () => {
    expect(IMPORT_VALUE_MAX_LENGTH).toBe(24);
    expect(truncateImportValue('a'.repeat(24))).toBe('a'.repeat(24));
    expect(truncateImportValue('a'.repeat(25))).toBe(`${'a'.repeat(24)}…`);
  });

  const rows = [
    row(2, { values: ['', ' Cent '] }),
    row(3, { values: ['USA', 'Cent'] }),
    row(4, { values: [' ', 'Dime'] }),
    row(5, { values: ['Peru', 'Sol'] }),
    row(6, { values: ['Chile', 'Peso'] }),
  ];

  it('takes the first distinct non-empty trimmed cells in file order, up to the limit', () => {
    expect(columnValues(rows, 1, 3)).toEqual(['Cent', 'Dime', 'Sol']);
    expect(columnValues(rows, 1, 2)).toEqual(['Cent', 'Dime']);
    expect(columnValues(rows, 0, 3)).toEqual(['USA', 'Peru', 'Chile']);
  });

  it('is empty for an unmapped column or one with no filled cell', () => {
    expect(columnValues(rows, undefined, 3)).toEqual([]);
    expect(columnValues([row(2, { values: ['', '  '] })], 1, 3)).toEqual([]);
  });

  it('tells values apart on the full text, then cuts each', () => {
    const long = 'x'.repeat(24);
    const two = [row(2, { values: [`${long}1`] }), row(3, { values: [`${long}2`] })];
    expect(columnValues(two, 0, 3)).toEqual([`${long}…`, `${long}…`]);
  });
});

describe('missing and optional fields', () => {
  it.each<[ImportColumnMapping, string[]]>([
    [{}, ['country', 'denomination', 'yearOrCoin']],
    [{ country: 0 }, ['denomination', 'yearOrCoin']],
    [{ denomination: 0, year: 1 }, ['country']],
    [{ country: 0, denomination: 1 }, ['yearOrCoin']],
    [{ country: 0, denomination: 1, year: 2 }, []],
    [{ country: 0, denomination: 1, combined: 2 }, []],
  ])('lists what %j is missing, in order', (mapping, expected) => {
    expect(missingFields(mapping)).toEqual(expected);
  });

  it('marks fields found, needed or optional', () => {
    expect(columnFieldStatus('country', { country: 0 })).toBe('found');
    expect(columnFieldStatus('country', {})).toBe('needed');
    expect(columnFieldStatus('denomination', {})).toBe('needed');
    expect(columnFieldStatus('year', {})).toBe('needed');
    expect(columnFieldStatus('combined', {})).toBe('needed');
    expect(columnFieldStatus('year', { combined: 1 })).toBe('optional');
    expect(columnFieldStatus('combined', { year: 1 })).toBe('optional');
    expect(columnFieldStatus('grade', {})).toBe('optional');
    expect(columnFieldStatus('grade', { grade: 3 })).toBe('found');
  });

  it('lists found and needed fields and hides unmapped optional ones, both in field order', () => {
    expect(columnFieldRows({ country: 0, grade: 1 })).toEqual({
      listed: ['year', 'country', 'denomination', 'combined', 'grade'],
      hidden: ['mintMark', 'variety', 'copies', 'totalPaid', 'currency', 'note'],
    });
    expect(columnFieldRows({ country: 0, denomination: 1, year: 2 })).toEqual({
      listed: ['year', 'country', 'denomination'],
      hidden: ['mintMark', 'variety', 'combined', 'grade', 'copies', 'totalPaid', 'currency', 'note'],
    });
  });

  it('lists the columns no field uses', () => {
    expect(unusedColumns(['a', 'b', 'c', 'd'], { country: 2, year: 0 })).toEqual([1, 3]);
    expect(unusedColumns(['a'], { country: 0 })).toEqual([]);
  });
});

describe('reviewSections', () => {
  const ROWS = [
    row(2),
    row(3, { alreadyOwned: true, coin: coin('owned', { owned: true }) }),
    row(4, { coin: coin('coin-2'), duplicateOfLine: 2 }),
    ambiguous(5),
    row(6, { status: 'unmatched', reason: 'no_such_coin', coin: null }),
    row(7, { status: 'invalid', reason: 'year_missing', coin: null }),
    ambiguous(8),
    row(9, { status: 'unmatched', reason: 'no_such_coin', coin: null }),
  ];
  const summary = (rows: ImportPreviewRow[], decisions: ImportDecisions) =>
    reviewSections(rows, decisions).map((s) => [s.id, s.rows.map((r) => r.line), s.count]);

  it('puts each row in exactly one section, in section order and file order', () => {
    expect(REVIEW_SECTION_ORDER).toEqual(['decisions', 'unreadable', 'notInCatalog', 'ready', 'owned']);
    expect(summary(ROWS, {})).toEqual([
      ['decisions', [5, 8], 2],
      ['unreadable', [7], 1],
      ['notInCatalog', [6, 9], 2],
      ['ready', [2, 4], 1],
      ['owned', [3], 1],
    ]);
  });

  it('keeps decided rows where they are and counts per the rules', () => {
    const decisions: ImportDecisions = {
      5: { kind: 'pick', coin: coin('a') },
      8: { kind: 'skip' },
      6: { kind: 'pick', coin: coin('found') },
      9: { kind: 'skip' },
      7: { kind: 'pick', coin: coin('read') },
    };

    expect(summary(ROWS, decisions)).toEqual([
      ['decisions', [5, 8], 0],
      ['unreadable', [7], 1],
      ['notInCatalog', [6, 9], 0],
      ['ready', [2, 4], 4],
      ['owned', [3], 1],
    ]);
  });

  it('leaves out sections that list no row', () => {
    expect(summary([row(2)], {})).toEqual([['ready', [2], 1]]);
  });
});

describe('rowsLikeThis', () => {
  const MAPPING: ImportColumnMapping = { country: 0, denomination: 1, year: 2 };

  it('lists the other undecided ambiguous rows with the same identity cells (case-insensitive) and candidates', () => {
    const rows = [
      ambiguous(2),
      ambiguous(3, ['usa', ' CENT ', '1922'], ['b', 'a']),
      ambiguous(4, ['USA', 'Cent', '1923']),
      ambiguous(5, ['USA', 'Cent', '1922'], ['a', 'c']),
      ambiguous(6, ['USA', 'Cent', '1922'], ['a', 'b', 'c']),
      ambiguous(7),
    ];

    expect(rowsLikeThis(rows, {}, MAPPING, 2)).toEqual([3, 7]);
    expect(rowsLikeThis(rows, {}, MAPPING, 4)).toEqual([]);
  });

  it('ignores unmapped columns and keeps accents apart', () => {
    const rows = [
      ambiguous(2, ['Perú', 'Cent', '1922', 'first']),
      ambiguous(3, ['Perú', 'Cent', '1922', 'second']),
      ambiguous(4, ['Peru', 'Cent', '1922', 'first']),
    ];

    expect(rowsLikeThis(rows, {}, MAPPING, 2)).toEqual([3]);
  });

  it('compares every mapped identity column', () => {
    const rows = [ambiguous(2, ['USA', 'Cent', '1922', 'D']), ambiguous(3, ['USA', 'Cent', '1922', 'S'])];

    expect(rowsLikeThis(rows, {}, { ...MAPPING, mintMark: 3 }, 2)).toEqual([]);
    expect(rowsLikeThis(rows, {}, { ...MAPPING, variety: 3 }, 2)).toEqual([]);
    expect(rowsLikeThis(rows, {}, MAPPING, 2)).toEqual([3]);
  });

  it('leaves out skipped and picked rows, whatever the given row\'s own decision', () => {
    const rows = [ambiguous(2), ambiguous(3), ambiguous(4), ambiguous(5)];
    const decisions: ImportDecisions = {
      2: { kind: 'pick', coin: coin('a') },
      3: { kind: 'skip' },
      4: { kind: 'pick', coin: coin('b') },
    };

    expect(rowsLikeThis(rows, decisions, MAPPING, 2)).toEqual([5]);
  });
});

describe('findRows', () => {
  const ROWS = [
    row(2, { values: ['México', 'Peso', '1943'] }),
    row(19, { values: ['USA', 'Morgan Dollar', '1881'] }),
    row(43, { values: ['USA', 'Cent', '1900'] }),
    row(190, { values: ['USA', 'Cent', '1955'] }),
  ];
  const lines = (query: string) => findRows(ROWS, query).map((r) => r.line);

  it('returns every row for blank text', () => {
    expect(lines('')).toEqual([2, 19, 43, 190]);
    expect(lines('   ')).toEqual([2, 19, 43, 190]);
  });

  it('matches a substring of the cells joined by spaces, ignoring case and accents', () => {
    expect(lines('MEXICO')).toEqual([2]);
    expect(lines('méxico peso')).toEqual([2]);
    expect(lines('morgan')).toEqual([19]);
    expect(lines('cent 19')).toEqual([43, 190]);
    expect(lines('nothing')).toEqual([]);
  });

  it('matches all-digit text against the cells and the exact line number', () => {
    expect(lines('43')).toEqual([2, 43]);
    expect(lines('19')).toEqual([2, 19, 43, 190]);
    expect(lines('190')).toEqual([43, 190]);
    expect(lines('2')).toEqual([2]);
  });
});

describe('paging constants', () => {
  it('uses the brief numbers', () => {
    expect([REVIEW_PAGE_SIZE, DECISIONS_INITIAL_DESKTOP, DECISIONS_INITIAL_PHONE]).toEqual([50, 10, 3]);
    expect([CHECKLISTS_INITIAL_DESKTOP, CHECKLISTS_INITIAL_PHONE]).toEqual([6, 3]);
  });

  it.each([
    [3, 12, 9],
    [10, 200, 50],
    [50, 101, 50],
    [100, 101, 1],
  ])('adds %i shown of %i: %i more', (shown, total, expected) => {
    expect(showMoreCount(shown, total)).toBe(expected);
  });
});

describe('sortChecklistProgress', () => {
  const item = (id: string, name: string, ownedCount: number): ChecklistProgressItem => ({
    id,
    name,
    ownedCount,
    coinCount: 100,
    yourSetId: null,
  });

  it('sorts by owned count, then name (en), then id, without changing the input', () => {
    const input = [item('3', 'beta', 2), item('2', 'Alpha', 2), item('1', 'Alpha', 2), item('4', 'Zulu', 9)];

    expect(sortChecklistProgress(input).map((i) => i.id)).toEqual(['4', '1', '2', '3']);
    expect(input.map((i) => i.id)).toEqual(['3', '2', '1', '4']);
  });
});

describe('checks before reading', () => {
  it.each(['list.xlsx', 'list.csv.txt', 'csv', 'list'])('rejects %s as not CSV', (name) => {
    expect(checkFileBeforeRead({ name, size: 10 })).toEqual({
      key: 'import.error.notCsv',
      hint: 'import.error.notCsvHint',
    });
  });

  it('accepts .csv in any case up to the size limit', () => {
    expect(checkFileBeforeRead({ name: 'List.CSV', size: IMPORT_MAX_FILE_BYTES })).toBeNull();
  });

  it('rejects a CSV over the limit, and checks the name first', () => {
    expect(checkFileBeforeRead({ name: 'a.csv', size: IMPORT_MAX_FILE_BYTES + 1 })).toEqual({
      key: 'import.error.fileTooLarge',
      hint: 'import.error.fileTooLargeHint',
    });
    expect(checkFileBeforeRead({ name: 'a.xlsx', size: IMPORT_MAX_FILE_BYTES + 1 })?.key).toBe('import.error.notCsv');
  });

  it.each<[MessageKey, string | null]>([
    ['import.error.tooManyRows', 'import.error.tooManyRowsHint'],
    ['import.error.fileTooLarge', 'import.error.fileTooLargeHint'],
    ['import.error.notCsv', 'import.error.notCsvHint'],
    ['import.error.notUtf8', null],
    ['import.error.empty', null],
    ['import.error.noDataRows', null],
    ['import.error.rateLimited', null],
    ['import.error.invalidMapping', null],
  ])('gives the hint of %s', (key, hint) => {
    expect(importErrorHint(key)).toBe(hint);
  });
});

describe('showNoneMatched', () => {
  const unmatched = row(2, { status: 'unmatched', coin: null });
  const invalid = row(3, { status: 'invalid', coin: null });

  it('is true with unmatched rows and nothing matched or ambiguous', () => {
    expect(showNoneMatched([unmatched])).toBe(true);
    expect(showNoneMatched([unmatched, invalid])).toBe(true);
  });

  it('is false when anything matched (owned or duplicate too), is ambiguous, or nothing is unmatched', () => {
    expect(showNoneMatched([unmatched, row(4)])).toBe(false);
    expect(showNoneMatched([unmatched, row(4, { alreadyOwned: true })])).toBe(false);
    expect(showNoneMatched([unmatched, row(4, { duplicateOfLine: 2 })])).toBe(false);
    expect(showNoneMatched([unmatched, ambiguous(4)])).toBe(false);
    expect(showNoneMatched([invalid])).toBe(false);
  });
});

describe('reviewBarStatus', () => {
  const t = (key: MessageKey) => en[key];
  const status = (ready: number, notInCatalog: number, undecided: number, isDesktop = true) =>
    reviewBarStatus({ ready, notInCatalog, undecided, isDesktop }, t, (n) => n.toLocaleString('en'));

  it('joins the non-zero parts, with the long form on desktop and the short one on a phone', () => {
    expect(status(1840, 3, 4)).toBe(
      '1,840 coins ready to import · 3 rows not in the catalog · 4 still need a decision',
    );
    expect(status(1, 1, 1)).toBe('1 coin ready to import · 1 row not in the catalog · 1 still needs a decision');
    expect(status(2, 0, 4, false)).toBe('2 coins ready to import · 4 need a decision');
  });

  it('leaves out zero parts and the leading dot when the ready part is left out', () => {
    expect(status(5, 0, 0)).toBe('5 coins ready to import');
    expect(status(0, 2, 0)).toBe('2 rows not in the catalog');
    expect(status(0, 2, 3)).toBe('2 rows not in the catalog · 3 still need a decision');
    expect(status(0, 0, 3)).toBe('3 still need a decision');
    expect(status(0, 0, 3, false)).toBe('3 need a decision');
  });

  it('shows the ready part with 0 when all are zero', () => {
    expect(status(0, 0, 0)).toBe('0 coins ready to import');
  });
});
