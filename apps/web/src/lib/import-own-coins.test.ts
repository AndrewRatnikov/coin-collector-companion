/**
 * Tests for: lib/import-own-coins (grouping, prefill, value folding, year check, selection with the cap,
 *            submissions, rows not imported and their CSV, done counts, analytics payload, formatting)
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (Web: lib/import-own-coins.ts)
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Web lib: import comparison (import-own-coins.ts)
 * Covers criteria: #14, #15, #16, #17, #18, #19, #21, #22, #26 (from runs/run_20261211_063437/prd.md);
 *                  #23 (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Pure functions; the only DOM use is downloadNotImportedCsv, with URL.createObjectURL and the anchor
 * click stubbed.
 *
 * run_20261212_220243: `isAllAlreadyOwned(preview, decisions, changeCount)` takes the number of grades plus details to
 * set (null when the collection is unknown): not 0, null included, is false; the old `selectedGrades` check is gone,
 * so a graded row no longer blocks on its own. `buildSubmissions(..., fallbackCurrency = 'USD')` adds the row's non-null
 * quantity, price with currency, and note.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';
import { IMPORT_MAX_SUBMISSIONS } from '@coin-collector/shared';
import type {
  CoinGrade,
  ImportCoinSummary,
  ImportConfirmResponse,
  ImportConfirmSubmission,
  ImportParsedRow,
  ImportPreviewResponse,
  ImportPreviewRow,
  ImportRowDetails,
} from '@coin-collector/shared';
import {
  GROUPS_PAGE_SIZE,
  GROUP_ROWS_PAGE_SIZE,
  IMPORT_MIN_YEAR,
  NOT_IMPORTED_CSV_FILENAME,
  buildImportConfirmedEvent,
  buildNotImportedCsv,
  buildSubmissions,
  checkState,
  checkYear,
  choiceFor,
  collapseWhitespace,
  downloadNotImportedCsv,
  foldValue,
  formatImportCount,
  groupHint,
  groupKey,
  groupUnmatchedRows,
  importDoneCounts,
  importMaxYear,
  initialGroupChoice,
  initialRowEdit,
  isAllAlreadyOwned,
  newValuesFor,
  notImportedReasonKey,
  rowEditFor,
  rowsForStep2,
  rowsNotImported,
  selectableLines,
  toggleLines,
} from '@/lib/import-own-coins';

function parsed(overrides: Partial<ImportParsedRow> = {}): ImportParsedRow {
  return {
    country: null,
    countryRaw: 'Canada',
    denomination: null,
    denominationRaw: '1 Cent',
    year: 1967,
    mintMark: '',
    variety: '',
    ...overrides,
  };
}

function unmatched(
  line: number,
  facts: Partial<ImportParsedRow> = {},
  grade: CoinGrade | null = null,
  details?: Partial<ImportRowDetails>,
): ImportPreviewRow {
  const p = parsed(facts);
  return {
    line,
    values: [String(p.year), p.countryRaw, p.denominationRaw],
    status: 'unmatched',
    reason: 'country_not_recognised',
    coin: null,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade,
    parsed: p,
    ...(details === undefined
      ? {}
      : { details: { quantity: null, pricePaid: null, currency: null, note: null, ...details } }),
  };
}

function coinSummary(id: string, overrides: Partial<ImportCoinSummary> = {}): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1950,
    mintMark: '',
    variety: '',
    name: 'USA Cent',
    owned: false,
    status: 'approved',
    ...overrides,
  };
}

function other(
  line: number,
  status: 'matched' | 'ambiguous' | 'invalid',
  overrides: Partial<ImportPreviewRow> = {},
): ImportPreviewRow {
  return {
    line,
    values: ['1950', 'USA', 'Cent'],
    status,
    reason: status === 'matched' ? null : status === 'ambiguous' ? 'multiple_matches' : 'year_missing',
    coin: status === 'matched' ? coinSummary(`coin-${line}`) : null,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

function response(overrides: Partial<ImportConfirmResponse> = {}): ImportConfirmResponse {
  return { requested: 0, created: 0, alreadyOwned: 0, submitted: 0, ownedExisting: 0, skipped: [], ...overrides };
}

function submission(line: number, country: string): ImportConfirmSubmission {
  return { line, country, denomination: '1 Cent', year: 1967, mintMark: '', variety: '' };
}

describe('constants', () => {
  it('exposes the page sizes, the first accepted year and the file name', () => {
    expect(GROUPS_PAGE_SIZE).toBe(10);
    expect(GROUP_ROWS_PAGE_SIZE).toBe(4);
    expect(IMPORT_MIN_YEAR).toBe(1000);
    expect(NOT_IMPORTED_CSV_FILENAME).toBe('rows-not-imported.csv');
  });
});

describe('grouping', () => {
  it('rowsForStep2 keeps unmatched rows with parsed facts and no pick or skip, in file order', () => {
    const rows = [
      other(2, 'matched'),
      unmatched(3),
      unmatched(4),
      unmatched(5),
      other(6, 'ambiguous'),
      other(7, 'invalid'),
      { ...unmatched(8), parsed: null },
    ];
    const result = rowsForStep2(rows, {
      4: { kind: 'skip' },
      5: { kind: 'pick', coin: coinSummary('picked') },
    });
    expect(result.map((r) => r.line)).toEqual([3]);
    expect(rowsForStep2(rows, {}).map((r) => r.line)).toEqual([3, 4, 5]);
  });

  it('groupKey ignores case and outer spaces but keeps accents and the two parts apart', () => {
    expect(groupKey(' Canada ', '1 CENT')).toBe(groupKey('canada', '1 cent'));
    expect(groupKey('Peru', '1 Sol')).not.toBe(groupKey('Perú', '1 Sol'));
    expect(groupKey('a b', 'c')).not.toBe(groupKey('a', 'b c'));
  });

  it('groups by the raw country and denomination, largest first and ties in file order', () => {
    const groups = groupUnmatchedRows([
      unmatched(2, { countryRaw: 'Mexico', denominationRaw: 'Peso' }),
      unmatched(3, { countryRaw: 'France', denominationRaw: 'Franc' }),
      unmatched(4, { countryRaw: 'Canada', denominationRaw: '1 Cent' }),
      unmatched(5, { countryRaw: 'canada', denominationRaw: '1 cent' }),
    ]);

    expect(groups.map((g) => [g.label, g.rows.map((r) => r.line)])).toEqual([
      ['Canada · 1 Cent', [4, 5]],
      ['Mexico · Peso', [2]],
      ['France · Franc', [3]],
    ]);
    expect(groups[0]).toMatchObject({
      key: groupKey('Canada', '1 Cent'),
      countryRaw: 'Canada',
      denominationRaw: '1 Cent',
    });
    expect(groupUnmatchedRows([])).toEqual([]);
  });
});

describe('group choices', () => {
  const [prefilled] = groupUnmatchedRows([unmatched(2, { country: 'USA', denomination: 'Cent' })]);
  const [blank] = groupUnmatchedRows([unmatched(3)]);

  it('prefills from the parsed catalog values of the first row, else empty', () => {
    expect(initialGroupChoice(prefilled)).toEqual({ country: 'USA', denomination: 'Cent' });
    expect(initialGroupChoice(blank)).toEqual({ country: '', denomination: '' });
  });

  it('choiceFor prefers the stored choice', () => {
    expect(choiceFor(blank, {})).toEqual({ country: '', denomination: '' });
    expect(choiceFor(blank, { [blank.key]: { country: 'Canada', denomination: '1 Cent' } })).toEqual({
      country: 'Canada',
      denomination: '1 Cent',
    });
  });

  it.each([
    ['', '', 'needsBoth'],
    ['', '1 Cent', 'needsCountry'],
    ['Canada', '', 'needsDenomination'],
    ['Canada', '1 Cent', null],
  ])('groupHint(%j, %j) is %j', (country, denomination, expected) => {
    expect(groupHint({ country, denomination })).toBe(expected);
  });

  it('collapses outer and inner whitespace', () => {
    expect(collapseWhitespace('  New    Zealand ')).toBe('New Zealand');
    expect(collapseWhitespace('   ')).toBe('');
  });

  it('folds typed text onto a catalog value first, then onto a value new in this import', () => {
    expect(foldValue(' usa ', ['USA'], ['Usa'])).toBe('USA');
    expect(foldValue('new   zealand', ['USA'], ['New Zealand'])).toBe('New Zealand');
    expect(foldValue('  Costa   Rica ', ['USA'], [])).toBe('Costa Rica');
    expect(foldValue('   ', ['USA'], ['Canada'])).toBe('');
  });

  it('lists values new in this import with their group counts, A-Z, without catalog values', () => {
    const groups = groupUnmatchedRows([
      unmatched(2, { countryRaw: 'a', denominationRaw: '1' }),
      unmatched(3, { countryRaw: 'b', denominationRaw: '2' }),
      unmatched(4, { countryRaw: 'c', denominationRaw: '3' }),
      unmatched(5, { countryRaw: 'd', denominationRaw: '4', country: 'USA' }),
    ]);
    const choices = {
      [groups[0].key]: { country: 'Peru', denomination: '' },
      [groups[1].key]: { country: 'Canada', denomination: '' },
      [groups[2].key]: { country: 'Canada', denomination: '' },
    };

    expect(newValuesFor('country', groups, choices, ['usa'])).toEqual([
      { value: 'Canada', groupCount: 2 },
      { value: 'Peru', groupCount: 1 },
    ]);
    expect(newValuesFor('country', groups, choices, ['usa'], groups[0].key)).toEqual([
      { value: 'Canada', groupCount: 2 },
    ]);
    expect(newValuesFor('denomination', groups, choices, [])).toEqual([]);
  });
});

describe('row edits and the year check', () => {
  const row = unmatched(2, { year: 1967, mintMark: 'D', variety: 'Proof' });

  it('starts from the parsed facts and prefers a stored edit', () => {
    expect(initialRowEdit(row)).toEqual({ year: '1967', mintMark: 'D', variety: 'Proof' });
    expect(rowEditFor(row, {})).toEqual({ year: '1967', mintMark: 'D', variety: 'Proof' });
    expect(rowEditFor(row, { 2: { year: '1970', mintMark: '', variety: '' } })).toEqual({
      year: '1970',
      mintMark: '',
      variety: '',
    });
  });

  it('allows up to next year', () => {
    expect(importMaxYear(new Date(2026, 5, 1))).toBe(2027);
    expect(importMaxYear(new Date(2031, 0, 15))).toBe(2032);
  });

  it.each([
    ['', 'required'],
    ['   ', 'required'],
    ['999', 'range'],
    ['2028', 'range'],
    ['19a7', 'range'],
    ['1967.5', 'range'],
    ['-1967', 'range'],
    ['1000', null],
    [' 1967 ', null],
    ['2027', null],
  ])('checkYear(%j) is %j', (text, expected) => {
    expect(checkYear(text, 2027)).toBe(expected);
  });
});

describe('selection', () => {
  const [group] = groupUnmatchedRows([unmatched(2), unmatched(3), unmatched(4)]);
  const ready = { country: 'Canada', denomination: '1 Cent' };

  it('offers the lines of a ready group that have no year error', () => {
    expect(selectableLines(group, ready, {})).toEqual([2, 3, 4]);
    expect(selectableLines(group, ready, { 3: 'range' })).toEqual([2, 4]);
    expect(selectableLines(group, { country: 'Canada', denomination: '' }, {})).toEqual([]);
  });

  it.each<[number[], number[], string]>([
    [[2, 3], [2, 3, 9], 'checked'],
    [[2, 3], [3], 'mixed'],
    [[2, 3], [9], 'unchecked'],
    [[], [2], 'unchecked'],
  ])('checkState(%j) with %j selected is %s', (lines, selected, expected) => {
    expect(checkState(lines, new Set(selected))).toBe(expected);
  });

  it('adds the missing lines in order, removes them all when checked, and never mutates the input', () => {
    const selected = new Set([3, 9]);

    expect([...toggleLines([2, 3, 4], selected)].sort((a, b) => a - b)).toEqual([2, 3, 4, 9]);
    expect([...toggleLines([3], selected)]).toEqual([9]);
    expect([...selected]).toEqual([3, 9]);
  });

  it('stops at the cap', () => {
    expect([...toggleLines([2, 3, 4], new Set([9]), 3)].sort((a, b) => a - b)).toEqual([2, 3, 9]);

    const lines = Array.from({ length: IMPORT_MAX_SUBMISSIONS + 25 }, (_, i) => i + 2);
    const capped = toggleLines(lines, new Set());
    expect(capped.size).toBe(IMPORT_MAX_SUBMISSIONS);
    expect(capped.has(IMPORT_MAX_SUBMISSIONS + 1)).toBe(true);
    expect(capped.has(IMPORT_MAX_SUBMISSIONS + 2)).toBe(false);
  });
});

describe('buildSubmissions', () => {
  const groups = groupUnmatchedRows([
    unmatched(2, { countryRaw: 'Mex', denominationRaw: 'Peso', year: 1970 }),
    unmatched(3, { countryRaw: 'Can', denominationRaw: '1c', year: 1967, mintMark: 'D' }, 'VF'),
    unmatched(4, { countryRaw: 'Can', denominationRaw: '1c', year: 1968 }),
  ]);
  const choices = {
    [groupKey('Can', '1c')]: { country: 'Canada', denomination: '1 Cent' },
    [groupKey('Mex', 'Peso')]: { country: 'Mexico', denomination: '1 Peso' },
  };

  it('sends one entry per selected line in ascending order, with the group values and the row edits', () => {
    const result = buildSubmissions(
      groups,
      choices,
      { 4: { year: ' 1972 ', mintMark: ' P ', variety: ' Proof ' } },
      new Set([4, 3, 2]),
    );

    expect(result).toStrictEqual([
      { line: 2, country: 'Mexico', denomination: '1 Peso', year: 1970, mintMark: '', variety: '' },
      { line: 3, country: 'Canada', denomination: '1 Cent', year: 1967, mintMark: 'D', variety: '', grade: 'VF' },
      { line: 4, country: 'Canada', denomination: '1 Cent', year: 1972, mintMark: 'P', variety: 'Proof' },
    ]);
  });

  it('leaves out unselected lines and selected lines that are no longer in the groups', () => {
    expect(buildSubmissions(groups, choices, {}, new Set([2, 99])).map((s) => s.line)).toEqual([2]);
    expect(buildSubmissions(groups, choices, {}, new Set())).toEqual([]);
  });

  describe('details (run_20261212_220243)', () => {
    const detailGroups = groupUnmatchedRows([
      unmatched(2, { countryRaw: 'Mex', denominationRaw: 'Peso' }, null, {
        quantity: 3,
        pricePaid: '12.50',
        currency: 'EUR',
        note: 'fair',
      }),
      unmatched(3, { countryRaw: 'Mex', denominationRaw: 'Peso', year: 1971 }, null, {
        quantity: 1,
        pricePaid: '5.00',
        currency: null,
      }),
      unmatched(4, { countryRaw: 'Mex', denominationRaw: 'Peso', year: 1972 }),
    ]);
    const detailChoices = { [groupKey('Mex', 'Peso')]: { country: 'Mexico', denomination: '1 Peso' } };

    it('adds the non-null quantity, price with currency, and note of the row', () => {
      const [first] = buildSubmissions(detailGroups, detailChoices, {}, new Set([2]));

      expect(first).toMatchObject({ quantity: 3, pricePaid: '12.50', currency: 'EUR', note: 'fair' });
    });

    it('gives a price without a currency the fallback currency, USD by default', () => {
      const byDefault = buildSubmissions(detailGroups, detailChoices, {}, new Set([3]));
      const withFallback = buildSubmissions(detailGroups, detailChoices, {}, new Set([3]), 'GBP');

      expect(byDefault[0]).toMatchObject({ pricePaid: '5.00', currency: 'USD' });
      expect(withFallback[0]).toMatchObject({ pricePaid: '5.00', currency: 'GBP' });
    });

    it('sends one copy too, and leaves out null values and rows without details', () => {
      const [withOne, plain] = buildSubmissions(detailGroups, detailChoices, {}, new Set([3, 4]));

      expect(withOne.quantity).toBe(1);
      expect(withOne).not.toHaveProperty('note');
      expect(plain).not.toHaveProperty('quantity');
      expect(plain).not.toHaveProperty('pricePaid');
      expect(plain).not.toHaveProperty('currency');
      expect(plain).not.toHaveProperty('note');
    });
  });
});

describe('rows not imported', () => {
  const rows = [
    other(2, 'matched'),
    other(3, 'matched'),
    other(4, 'ambiguous'),
    other(5, 'invalid'),
    unmatched(6),
    unmatched(7),
    unmatched(8),
    unmatched(9),
    other(10, 'ambiguous'),
  ];

  it('lists skipped, unresolved, invalid, unselected and already submitted rows in file order', () => {
    const result = rowsNotImported({
      rows,
      decisions: {
        3: { kind: 'skip' },
        9: { kind: 'pick', coin: coinSummary('p9') },
        10: { kind: 'pick', coin: coinSummary('p10') },
      },
      submittedLines: new Set([6, 7]),
      skippedLines: new Set([7]),
    });

    expect(result.map((r) => [r.line, r.reason])).toEqual([
      [3, { kind: 'skipped' }],
      [4, { kind: 'reason', code: 'multiple_matches' }],
      [5, { kind: 'reason', code: 'year_missing' }],
      [7, { kind: 'alreadySubmitted' }],
      [8, { kind: 'notSelected' }],
    ]);
    expect(result[0].values).toEqual(['1950', 'USA', 'Cent']);
  });

  it('counts every unmatched row as not selected before anything is submitted', () => {
    const result = rowsNotImported({ rows: [unmatched(2), unmatched(3)], decisions: {}, submittedLines: new Set() });
    expect(result.map((r) => r.reason)).toEqual([{ kind: 'notSelected' }, { kind: 'notSelected' }]);
  });

  it('maps each reason to its message key', () => {
    expect(notImportedReasonKey({ kind: 'notSelected' })).toBe('import.download.notSelected');
    expect(notImportedReasonKey({ kind: 'skipped' })).toBe('import.status.skipped');
    expect(notImportedReasonKey({ kind: 'alreadySubmitted' })).toBe('import.download.alreadySubmitted');
    expect(notImportedReasonKey({ kind: 'reason', code: 'year_missing' })).toBe('import.reason.year_missing');
    expect(notImportedReasonKey({ kind: 'reason', code: 'multiple_matches' })).toBe('import.reason.multiple_matches');
  });

  it('builds a CSV with the original columns plus the reason, a BOM and CRLF line ends', () => {
    const csv = buildNotImportedCsv(
      ['Year', 'Notes'],
      [
        { line: 2, values: ['1967', 'a, "b"'], reason: { kind: 'skipped' } },
        { line: 3, values: ['1968', 'plain'], reason: { kind: 'notSelected' } },
      ],
      (reason) => `why-${reason.kind}`,
      'Reason',
    );

    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain('Year,Notes,Reason\r\n');
    expect(csv).toContain('1967,"a, ""b""",why-skipped\r\n');
    expect(csv).toContain('1968,plain,why-notSelected');
    expect(csv.replace(/\r\n/g, '')).not.toContain('\n');
  });

  describe('downloadNotImportedCsv', () => {
    afterEach(() => {
      vi.restoreAllMocks();
      vi.unstubAllGlobals();
    });

    it('clicks an anchor that downloads rows-not-imported.csv', () => {
      const createObjectURL = vi.fn<(blob: Blob) => string>(() => 'blob:rows');
      const revokeObjectURL = vi.fn();
      vi.stubGlobal('URL', Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL }));
      const clicked: Array<{ download: string; href: string }> = [];
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
        clicked.push({ download: this.download, href: this.href });
      });

      downloadNotImportedCsv('a,b\r\n');

      expect(createObjectURL).toHaveBeenCalledTimes(1);
      expect(createObjectURL.mock.calls[0][0]).toBeInstanceOf(Blob);
      expect(clicked).toEqual([{ download: 'rows-not-imported.csv', href: 'blob:rows' }]);
    });
  });
});

describe('importDoneCounts', () => {
  it('adds owned existing coins to the imported count and counts skipped lines', () => {
    expect(
      importDoneCounts(
        response({
          created: 5,
          ownedExisting: 2,
          submitted: 3,
          alreadyOwned: 4,
          skipped: [
            { line: 2, reason: 'already_submitted' },
            { line: 3, reason: 'already_submitted' },
          ],
        }),
      ),
    ).toEqual({ imported: 7, submitted: 3, alreadyOwned: 4, skipped: 2 });
    expect(importDoneCounts(response({ created: 1 }))).toEqual({
      imported: 1,
      submitted: 0,
      alreadyOwned: 0,
      skipped: 0,
    });
  });
});

describe('buildImportConfirmedEvent', () => {
  it('counts matched ids, submitted coins, rows left unmatched, skipped lines and countries by size', () => {
    const rows = [unmatched(2), unmatched(3), unmatched(4), unmatched(5), unmatched(6), unmatched(7), unmatched(8)];
    const event = buildImportConfirmedEvent({
      rows,
      decisions: { 7: { kind: 'pick', coin: coinSummary('p7') } },
      coinIds: ['p7', 'x'],
      submissions: [
        submission(2, 'Peru'),
        submission(3, 'Mexico'),
        submission(4, 'Mexico'),
        submission(5, 'Canada'),
        submission(6, 'Chile'),
      ],
      response: response({ submitted: 4, skipped: [{ line: 6, reason: 'already_submitted' }] }),
    });

    expect(event).toEqual({
      matched: 2,
      submitted: 4,
      unmatched: 1,
      skipped: 1,
      countries: ['Mexico', 'Canada', 'Peru'],
    });
  });

  it('sends at most ten countries and none without submissions', () => {
    const names = ['K', 'J', 'I', 'H', 'G', 'F', 'E', 'D', 'C', 'B', 'A'];
    const many = buildImportConfirmedEvent({
      rows: [],
      decisions: {},
      coinIds: [],
      submissions: names.map((name, i) => submission(i + 2, name)),
      response: response({ submitted: 11 }),
    });
    expect(many.countries).toEqual(['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J']);

    const none = buildImportConfirmedEvent({
      rows: [unmatched(2)],
      decisions: {},
      coinIds: ['x'],
      submissions: [],
      response: response({ created: 1 }),
    });
    expect(none).toEqual({ matched: 1, submitted: 0, unmatched: 1, skipped: 0, countries: [] });
  });

  it('never carries copies, prices or notes into the event (criterion 6: no new analytics properties)', () => {
    const event = buildImportConfirmedEvent({
      rows: [unmatched(2)],
      decisions: {},
      coinIds: ['x'],
      submissions: [{ ...submission(2, 'Peru'), quantity: 3, pricePaid: '9.00', currency: 'EUR', note: 'secret' }],
      response: response({ submitted: 1 }),
    });

    expect(Object.keys(event).sort()).toEqual(['countries', 'matched', 'skipped', 'submitted', 'unmatched']);
    expect(JSON.stringify(event)).not.toContain('secret');
  });
});

describe('formatImportCount', () => {
  it('groups thousands in the reader locale', () => {
    expect(formatImportCount(1000, 'en')).toBe('1,000');
    expect(formatImportCount(1000, 'es')).toBe('1.000');
    expect(formatImportCount(12, 'en')).toBe('12');
  });
});

describe('isAllAlreadyOwned', () => {
  const owned = other(2, 'matched', { coin: coinSummary('o', { owned: true }), alreadyOwned: true });

  function preview(rows: ImportPreviewRow[], alreadyOwned: number): ImportPreviewResponse {
    return {
      headers: ['Year', 'Country', 'Denomination'],
      delimiter: ',',
      mapping: { year: 0, country: 1, denomination: 2 },
      rows,
      summary: {
        total: rows.length,
        matched: alreadyOwned,
        alreadyOwned,
        duplicateInFile: 0,
        ambiguous: 0,
        unmatched: 0,
        invalid: 0,
        toImport: 0,
      },
      warnings: [],
    };
  }

  it('is true when every usable row is already owned and nothing would change, invalid rows aside', () => {
    expect(isAllAlreadyOwned(preview([owned], 1), {}, 0)).toBe(true);
    expect(isAllAlreadyOwned(preview([owned, other(3, 'invalid')], 1), {}, 0)).toBe(true);
  });

  it('a grade equal to the stored one no longer blocks: the change count decides', () => {
    expect(isAllAlreadyOwned(preview([{ ...owned, grade: 'VF' }], 1), {}, 0)).toBe(true);
    expect(isAllAlreadyOwned(preview([{ ...owned, grade: 'VF' }], 1), {}, 1)).toBe(false);
  });

  it('is false for any change count other than 0, and for null (nothing to compare with)', () => {
    expect(isAllAlreadyOwned(preview([owned], 1), {}, 1)).toBe(false);
    expect(isAllAlreadyOwned(preview([owned], 1), {}, 12)).toBe(false);
    expect(isAllAlreadyOwned(preview([owned], 1), {}, null)).toBe(false);
  });

  it('is false while anything can still be done', () => {
    expect(isAllAlreadyOwned(preview([owned, other(3, 'matched')], 1), {}, 0)).toBe(false);
    expect(isAllAlreadyOwned(preview([owned, unmatched(3)], 1), {}, 0)).toBe(false);
    expect(isAllAlreadyOwned(preview([owned, other(3, 'ambiguous')], 1), {}, 0)).toBe(false);
    expect(isAllAlreadyOwned(preview([other(3, 'invalid')], 0), {}, 0)).toBe(false);
  });
});
