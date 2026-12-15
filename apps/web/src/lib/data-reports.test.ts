/**
 * Tests for: the shared data-report helpers (packages/shared) and apps/web/src/lib/data-reports.ts
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Shared contract, § Web: shared pieces and § Interface Contract
 * Covers criteria: #2, #10, #11, #13, #15, #18, #22 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * packages/shared has no test runner (repo rule), so its new exports are tested here, next to their main consumer.
 * Words always come from the real dictionaries through a `t` built the way the app builds it, so a Spanish run
 * proves the text is language-bound only in the web layer. Dates use local-time constructors where the plan says
 * "local time".
 */

import { describe, expect, it } from 'vitest';
import {
  DATA_REPORT_CATEGORIES,
  DATA_REPORT_FIELD_CATEGORIES,
  DATA_REPORT_LIMITS,
  DATA_REPORT_STATUSES,
  DATA_REPORT_STATUS_FILTERS,
  DATA_REPORT_VALUE_CATEGORIES,
  dataReportCurrentValue,
  dataReportMaxYear,
  dataReportShownValue,
  isDataReportSourceUrl,
  parseDataReportShownValue,
} from '@coin-collector/shared';
import type {
  AdminDataReportCoin,
  DataReportCategory,
  DataReportValueSource,
  MyDataReport,
} from '@coin-collector/shared';
import {
  REPORT_CATEGORY_LABEL_KEYS,
  REPORT_CATEGORY_LONG_LABEL_KEYS,
  REPORT_STATUS_LABEL_KEYS,
  adminReportsHref,
  categoryFilterFromParam,
  emptyReportDraft,
  formatAdminCoinValues,
  formatReportCounter,
  formatReportDate,
  formatReportValue,
  formatSuggestedValue,
  isReportDraftDirty,
  newestOpenReport,
  openReportCategories,
  parseMintageInput,
  reportsForCoinCard,
  sourceUrlLabel,
  statusFilterFromParam,
  toCreateDataReportRequest,
  validateReportDraft,
} from '@/lib/data-reports';
import type { ReportDraft } from '@/lib/data-reports';
import en from '@/lib/i18n/locales/en';
import type { MessageKey } from '@/lib/i18n/locales/en';
import es from '@/lib/i18n/locales/es';

const tEn = (key: MessageKey): string => en[key];
const tEs = (key: MessageKey): string => es[key];

function coinSource(overrides: Partial<DataReportValueSource> = {}): DataReportValueSource {
  return {
    mintage: 4840000,
    isKeyDate: true,
    year: 1943,
    mintMark: 'D',
    variety: 'Doubled Die',
    diameterMm: 19.05,
    weightG: 3.11,
    thicknessMm: null,
    material: 'Bronze',
    ...overrides,
  };
}

const NOTHING_RECORDED = coinSource({
  mintage: null,
  mintMark: '',
  variety: '',
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
});

function draft(overrides: Partial<ReportDraft> = {}): ReportDraft {
  return { category: 'mintage', value: '', sourceUrl: '', note: '', ...overrides };
}

describe('shared: constants', () => {
  it('lists the nine categories in the brief order', () => {
    expect([...DATA_REPORT_CATEGORIES]).toEqual([
      'photo',
      'photo_licence',
      'mintage',
      'key_date',
      'year',
      'mint_mark',
      'specs',
      'duplicate',
      'other',
    ]);
  });

  it('lists the statuses, the status filters and the two derived category lists', () => {
    expect([...DATA_REPORT_STATUSES]).toEqual(['open', 'fixed', 'wont_fix', 'duplicate']);
    expect([...DATA_REPORT_STATUS_FILTERS]).toEqual(['open', 'fixed', 'wont_fix', 'duplicate', 'all']);
    expect([...DATA_REPORT_VALUE_CATEGORIES]).toEqual(['mintage', 'key_date', 'year', 'mint_mark', 'specs']);
    expect([...DATA_REPORT_FIELD_CATEGORIES]).toEqual(['mintage', 'key_date', 'year', 'mint_mark', 'specs', 'duplicate']);
  });

  it('pins the limits', () => {
    expect(DATA_REPORT_LIMITS).toEqual({
      mintageMax: 10_000_000_000,
      yearMin: 1700,
      mintMarkMaxLength: 60,
      specsMaxLength: 120,
      duplicateMaxLength: 500,
      sourceUrlMaxLength: 500,
      noteMaxLength: 1000,
      replyMaxLength: 1000,
      adminListCap: 200,
      cardResolvedDays: 30,
    });
  });
});

describe('shared: dataReportMaxYear', () => {
  it('is the local year plus one, and follows the given date', () => {
    expect(dataReportMaxYear(new Date(2026, 5, 15))).toBe(2027);
    expect(dataReportMaxYear(new Date(2030, 0, 1))).toBe(2031);
  });

  it('uses local time at the turn of the year', () => {
    expect(dataReportMaxYear(new Date(2026, 11, 31, 23, 59))).toBe(2027);
    expect(dataReportMaxYear(new Date(2027, 0, 1, 0, 1))).toBe(2028);
  });

  it('defaults to now', () => {
    expect(dataReportMaxYear()).toBe(new Date().getFullYear() + 1);
  });
});

describe('shared: isDataReportSourceUrl (R6 shape)', () => {
  it.each(['https://example.com', 'http://example.org/a?b=c#d', 'https://sub.example.co.uk/x', '  https://example.com/x  '])(
    'accepts "%s"',
    (value) => {
      expect(isDataReportSourceUrl(value)).toBe(true);
    },
  );

  it.each(['ftp://example.com/x', 'https://localhost', 'example.com', 'javascript:alert(1)', '', 'https://', 'not a url'])(
    'rejects "%s"',
    (value) => {
      expect(isDataReportSourceUrl(value)).toBe(false);
    },
  );
});

describe('shared: dataReportShownValue (R5 stored forms)', () => {
  it('stores mintage as plain digits, and null when it is not recorded', () => {
    expect(dataReportShownValue('mintage', coinSource())).toBe('4840000');
    expect(dataReportShownValue('mintage', coinSource({ mintage: 484000 }))).toBe('484000');
    expect(dataReportShownValue('mintage', NOTHING_RECORDED)).toBeNull();
  });

  it('stores key_date as yes or no, never null', () => {
    expect(dataReportShownValue('key_date', coinSource({ isKeyDate: true }))).toBe('yes');
    expect(dataReportShownValue('key_date', coinSource({ isKeyDate: false }))).toBe('no');
  });

  it('stores the year as digits', () => {
    expect(dataReportShownValue('year', coinSource())).toBe('1943');
    expect(dataReportShownValue('year', coinSource({ year: 1909 }))).toBe('1909');
  });

  it('stores mint_mark as JSON in key order, trimmed, leaving out an empty part, and null when both are empty', () => {
    expect(dataReportShownValue('mint_mark', coinSource())).toBe('{"mintMark":"D","variety":"Doubled Die"}');
    expect(dataReportShownValue('mint_mark', coinSource({ variety: '' }))).toBe('{"mintMark":"D"}');
    expect(dataReportShownValue('mint_mark', coinSource({ mintMark: '', variety: 'Doubled Die' }))).toBe(
      '{"variety":"Doubled Die"}',
    );
    expect(dataReportShownValue('mint_mark', coinSource({ mintMark: '  D ', variety: '  ' }))).toBe('{"mintMark":"D"}');
    expect(dataReportShownValue('mint_mark', NOTHING_RECORDED)).toBeNull();
  });

  it('stores specs as JSON in key order with raw numbers, leaving out what is missing, and null when all four are missing', () => {
    expect(dataReportShownValue('specs', coinSource({ thicknessMm: null }))).toBe(
      '{"diameterMm":19.05,"weightG":3.11,"material":"Bronze"}',
    );
    expect(dataReportShownValue('specs', coinSource({ thicknessMm: 1.55 }))).toBe(
      '{"diameterMm":19.05,"weightG":3.11,"thicknessMm":1.55,"material":"Bronze"}',
    );
    expect(dataReportShownValue('specs', coinSource({ diameterMm: null, weightG: null, thicknessMm: null, material: ' ' }))).toBeNull();
    expect(dataReportShownValue('specs', NOTHING_RECORDED)).toBeNull();
  });

  it.each(['photo', 'photo_licence', 'duplicate', 'other'] as DataReportCategory[])('is null for %s', (category) => {
    expect(dataReportShownValue(category, coinSource())).toBeNull();
  });
});

describe('shared: parseDataReportShownValue and dataReportCurrentValue', () => {
  it('parses each stored form back into parts', () => {
    expect(parseDataReportShownValue('mintage', '4840000')).toEqual({ category: 'mintage', mintage: 4840000 });
    expect(parseDataReportShownValue('key_date', 'yes')).toEqual({ category: 'key_date', isKeyDate: true });
    expect(parseDataReportShownValue('key_date', 'no')).toEqual({ category: 'key_date', isKeyDate: false });
    expect(parseDataReportShownValue('year', '1943')).toEqual({ category: 'year', year: 1943 });
    expect(parseDataReportShownValue('mint_mark', '{"mintMark":"D"}')).toEqual({
      category: 'mint_mark',
      mintMark: 'D',
      variety: null,
    });
    expect(parseDataReportShownValue('specs', '{"diameterMm":19.05,"weightG":3.11,"material":"Bronze"}')).toEqual({
      category: 'specs',
      diameterMm: 19.05,
      weightG: 3.11,
      thicknessMm: null,
      material: 'Bronze',
    });
  });

  it('is null for a category without an R3 value, whatever the text', () => {
    for (const category of ['photo', 'photo_licence', 'duplicate', 'other'] as DataReportCategory[]) {
      expect(parseDataReportShownValue(category, 'anything')).toBeNull();
      expect(parseDataReportShownValue(category, null)).toBeNull();
    }
  });

  it('returns an all-null object for a value category when nothing is stored or the text is malformed', () => {
    expect(parseDataReportShownValue('mintage', null)).toEqual({ category: 'mintage', mintage: null });
    expect(parseDataReportShownValue('mintage', 'abc')).toEqual({ category: 'mintage', mintage: null });
    expect(parseDataReportShownValue('key_date', null)).toEqual({ category: 'key_date', isKeyDate: null });
    expect(parseDataReportShownValue('year', null)).toEqual({ category: 'year', year: null });
    expect(parseDataReportShownValue('mint_mark', 'not json')).toEqual({
      category: 'mint_mark',
      mintMark: null,
      variety: null,
    });
    expect(parseDataReportShownValue('specs', '{broken')).toEqual({
      category: 'specs',
      diameterMm: null,
      weightG: null,
      thicknessMm: null,
      material: null,
    });
  });

  it('dataReportCurrentValue equals parsing the stored form of the same coin', () => {
    for (const category of DATA_REPORT_CATEGORIES) {
      for (const coin of [coinSource(), NOTHING_RECORDED]) {
        expect(dataReportCurrentValue(category, coin)).toEqual(
          parseDataReportShownValue(category, dataReportShownValue(category, coin)),
        );
      }
    }
    expect(dataReportCurrentValue('mintage', coinSource())).toEqual({ category: 'mintage', mintage: 4840000 });
    expect(dataReportCurrentValue('mintage', NOTHING_RECORDED)).toEqual({ category: 'mintage', mintage: null });
  });
});

describe('label keys', () => {
  it('maps every category to a drawer label and a long label, with specs as the only difference', () => {
    for (const category of DATA_REPORT_CATEGORIES) {
      const short = REPORT_CATEGORY_LABEL_KEYS[category];
      const long = REPORT_CATEGORY_LONG_LABEL_KEYS[category];
      expect(short).toBe(`report.category.${category}`);
      expect(long).toBe(category === 'specs' ? 'report.category.specsLong' : `report.category.${category}`);
    }
    expect(tEn(REPORT_CATEGORY_LABEL_KEYS.specs)).toBe('Specs');
    expect(tEn(REPORT_CATEGORY_LONG_LABEL_KEYS.specs)).toBe('Specs (diameter, weight, thickness, material)');
  });

  it('maps every status to its pill label in both languages', () => {
    expect(DATA_REPORT_STATUSES.map((s) => tEn(REPORT_STATUS_LABEL_KEYS[s]))).toEqual([
      'Open',
      'Fixed',
      "Won't fix",
      'Duplicate',
    ]);
    expect(DATA_REPORT_STATUSES.map((s) => tEs(REPORT_STATUS_LABEL_KEYS[s]))).toEqual([
      'Abierto',
      'Corregido',
      'No se corregirá',
      'Duplicado',
    ]);
  });
});

describe('emptyReportDraft and isReportDraftDirty', () => {
  it('starts with the given category and empty text fields', () => {
    expect(emptyReportDraft('photo')).toEqual({ category: 'photo', value: '', sourceUrl: '', note: '' });
    expect(emptyReportDraft(null)).toEqual({ category: null, value: '', sourceUrl: '', note: '' });
  });

  it('is clean when nothing differs from the initial draft, also for a preselected category', () => {
    expect(isReportDraftDirty(emptyReportDraft(null), emptyReportDraft(null))).toBe(false);
    expect(isReportDraftDirty(emptyReportDraft('photo'), emptyReportDraft('photo'))).toBe(false);
  });

  it('is dirty when any field differs', () => {
    const initial = emptyReportDraft(null);
    expect(isReportDraftDirty({ ...initial, category: 'year' }, initial)).toBe(true);
    expect(isReportDraftDirty({ ...initial, value: '1' }, initial)).toBe(true);
    expect(isReportDraftDirty({ ...initial, sourceUrl: 'x' }, initial)).toBe(true);
    expect(isReportDraftDirty({ ...initial, note: 'x' }, initial)).toBe(true);
    expect(isReportDraftDirty(emptyReportDraft(null), emptyReportDraft('photo'))).toBe(true);
  });
});

describe('parseMintageInput (R4)', () => {
  it.each([
    ['484000', '484000'],
    ['  484000  ', '484000'],
    ['484,000', '484000'],
    ['484.000', '484000'],
    ['484 000', '484000'],
    ['484 000', '484000'],
    ['484 000', '484000'],
    ['1,000,000', '1000000'],
    ['1.000.000', '1000000'],
    ['1 000 000', '1000000'],
    ['1000', '1000'],
    ['0', '0'],
    ['007', '7'],
    ['10,000,000,000', '10000000000'],
  ])('reads "%s" as %s', (text, expected) => {
    expect(parseMintageInput(text)).toBe(expected);
  });

  it.each(['1,000.000', '1.000,000', '1 000,000', '48,40', '1.5', 'abc', '', '   ', '10,000,000,001', '12345678901', '-5', '1,00', ',000', '1,0000'])(
    'rejects "%s"',
    (text) => {
      expect(parseMintageInput(text)).toBeNull();
    },
  );
});

describe('validateReportDraft (R8, R13)', () => {
  it('has no error for a valid draft, and for a draft with only a category', () => {
    expect(validateReportDraft(draft({ category: 'mintage', value: '484,000', sourceUrl: 'https://example.com/a', note: 'ok' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category: 'photo' }), 2027)).toEqual({});
  });

  it('asks for a category when none is chosen, and for nothing else', () => {
    expect(validateReportDraft(draft({ category: null }), 2027)).toEqual({ category: 'categoryRequired' });
  });

  it('flags a mintage that does not parse, and lets an empty value through (the field is optional)', () => {
    expect(validateReportDraft(draft({ category: 'mintage', value: 'abc' }), 2027)).toEqual({ value: 'mintage' });
    expect(validateReportDraft(draft({ category: 'mintage', value: '1.5' }), 2027)).toEqual({ value: 'mintage' });
    expect(validateReportDraft(draft({ category: 'mintage', value: '   ' }), 2027)).toEqual({});
  });

  it('checks the year against 1700 and the given ceiling', () => {
    expect(validateReportDraft(draft({ category: 'year', value: '1700' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category: 'year', value: '1699' }), 2027)).toEqual({ value: 'year' });
    expect(validateReportDraft(draft({ category: 'year', value: '2027' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category: 'year', value: '2028' }), 2027)).toEqual({ value: 'year' });
    expect(validateReportDraft(draft({ category: 'year', value: '2028' }), 2028)).toEqual({});
    expect(validateReportDraft(draft({ category: 'year', value: '19.43' }), 2027)).toEqual({ value: 'year' });
  });

  it.each([
    ['mint_mark', 60],
    ['specs', 120],
    ['duplicate', 500],
  ] as const)('limits %s to %d characters, after trimming', (category, limit) => {
    expect(validateReportDraft(draft({ category, value: `  ${'a'.repeat(limit)}  ` }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category, value: 'a'.repeat(limit + 1) }), 2027)).toEqual({ value: 'textTooLong' });
  });

  it('does not check a value for a category with no field', () => {
    expect(validateReportDraft(draft({ category: 'photo', value: 'left over' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category: 'key_date', value: 'anything' }), 2027)).toEqual({});
  });

  it('checks the source link: shape first matters not, length wins when too long', () => {
    expect(validateReportDraft(draft({ sourceUrl: 'https://example.com/x' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ sourceUrl: '   ' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ sourceUrl: 'example.com' }), 2027)).toEqual({ sourceUrl: 'link' });
    expect(validateReportDraft(draft({ sourceUrl: 'ftp://example.com/x' }), 2027)).toEqual({ sourceUrl: 'link' });
    expect(validateReportDraft(draft({ sourceUrl: `https://example.com/${'a'.repeat(481)}` }), 2027)).toEqual({
      sourceUrl: 'textTooLong',
    });
    expect(validateReportDraft(draft({ sourceUrl: `https://example.com/${'a'.repeat(480)}` }), 2027)).toEqual({});
  });

  it('requires a note for other, and limits every note to 1,000 characters after trimming', () => {
    expect(validateReportDraft(draft({ category: 'other', note: '' }), 2027)).toEqual({ note: 'noteRequired' });
    expect(validateReportDraft(draft({ category: 'other', note: '   ' }), 2027)).toEqual({ note: 'noteRequired' });
    expect(validateReportDraft(draft({ category: 'other', note: 'Tell' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ category: 'mintage', note: '' }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ note: ` ${'a'.repeat(1000)} ` }), 2027)).toEqual({});
    expect(validateReportDraft(draft({ note: 'a'.repeat(1001) }), 2027)).toEqual({ note: 'noteTooLong' });
    expect(validateReportDraft(draft({ category: 'other', note: 'a'.repeat(1001) }), 2027)).toEqual({ note: 'noteTooLong' });
  });

  it('reports every failing field at once', () => {
    expect(
      validateReportDraft(
        draft({ category: 'mintage', value: 'abc', sourceUrl: 'nope', note: 'a'.repeat(1001) }),
        2027,
      ),
    ).toEqual({ value: 'mintage', sourceUrl: 'link', note: 'noteTooLong' });
  });
});

describe('toCreateDataReportRequest (R4, R6, R7)', () => {
  it('sends only the category when the rest is empty', () => {
    expect(toCreateDataReportRequest(draft({ category: 'photo' }))).toEqual({ category: 'photo' });
  });

  it('sends a mintage as the parsed plain digits', () => {
    expect(toCreateDataReportRequest(draft({ category: 'mintage', value: '484 000' }))).toEqual({
      category: 'mintage',
      suggestedValue: '484000',
    });
    expect(toCreateDataReportRequest(draft({ category: 'mintage', value: '1.000.000' }))).toEqual({
      category: 'mintage',
      suggestedValue: '1000000',
    });
  });

  it('sends the other values trimmed, and a key date as yes or no', () => {
    expect(toCreateDataReportRequest(draft({ category: 'mint_mark', value: '  D  ' }))).toEqual({
      category: 'mint_mark',
      suggestedValue: 'D',
    });
    expect(toCreateDataReportRequest(draft({ category: 'year', value: ' 1943 ' }))).toEqual({
      category: 'year',
      suggestedValue: '1943',
    });
    expect(toCreateDataReportRequest(draft({ category: 'key_date', value: 'yes' }))).toEqual({
      category: 'key_date',
      suggestedValue: 'yes',
    });
    expect(toCreateDataReportRequest(draft({ category: 'key_date', value: 'no' }))).toEqual({
      category: 'key_date',
      suggestedValue: 'no',
    });
  });

  it('leaves out an empty value, and any value for a category with no field', () => {
    expect(toCreateDataReportRequest(draft({ category: 'year', value: '   ' }))).not.toHaveProperty('suggestedValue');
    expect(toCreateDataReportRequest(draft({ category: 'other', value: 'left over', note: 'x' }))).not.toHaveProperty(
      'suggestedValue',
    );
  });

  it('trims the link and the note, and leaves them out when empty', () => {
    expect(
      toCreateDataReportRequest(draft({ category: 'photo', sourceUrl: '  https://example.com/x ', note: '  A note\nline two  ' })),
    ).toEqual({ category: 'photo', sourceUrl: 'https://example.com/x', note: 'A note\nline two' });
    const bare = toCreateDataReportRequest(draft({ category: 'photo', sourceUrl: '  ', note: '  ' }));
    expect(bare).not.toHaveProperty('sourceUrl');
    expect(bare).not.toHaveProperty('note');
  });

  it('throws when no category is chosen', () => {
    expect(() => toCreateDataReportRequest(draft({ category: null }))).toThrow();
  });
});

describe('formatReportValue (R3)', () => {
  it('formats a mintage in the page number format, or says it is not recorded', () => {
    expect(formatReportValue({ category: 'mintage', mintage: 4840000 }, tEn, 'en')).toBe('4,840,000');
    expect(formatReportValue({ category: 'mintage', mintage: 4840000 }, tEs, 'es')).toBe('4.840.000');
    expect(formatReportValue({ category: 'mintage', mintage: null }, tEn, 'en')).toBe('not recorded');
    expect(formatReportValue({ category: 'mintage', mintage: null }, tEs, 'es')).toBe('sin registrar');
  });

  it('formats a key date as Yes or No, and null as not recorded', () => {
    expect(formatReportValue({ category: 'key_date', isKeyDate: true }, tEn, 'en')).toBe('Yes');
    expect(formatReportValue({ category: 'key_date', isKeyDate: false }, tEn, 'en')).toBe('No');
    expect(formatReportValue({ category: 'key_date', isKeyDate: true }, tEs, 'es')).toBe('Sí');
    expect(formatReportValue({ category: 'key_date', isKeyDate: null }, tEn, 'en')).toBe('not recorded');
  });

  it('writes the year without grouping', () => {
    expect(formatReportValue({ category: 'year', year: 1943 }, tEn, 'en')).toBe('1943');
    expect(formatReportValue({ category: 'year', year: 12345 }, tEn, 'en')).toBe('12345');
    expect(formatReportValue({ category: 'year', year: null }, tEn, 'en')).toBe('not recorded');
  });

  it('joins the mint mark and the variety, leaves out an empty one, and says none when both are empty', () => {
    expect(formatReportValue({ category: 'mint_mark', mintMark: 'D', variety: 'Doubled Die' }, tEn, 'en')).toBe('D · Doubled Die');
    expect(formatReportValue({ category: 'mint_mark', mintMark: 'D', variety: null }, tEn, 'en')).toBe('D');
    expect(formatReportValue({ category: 'mint_mark', mintMark: null, variety: 'Doubled Die' }, tEn, 'en')).toBe('Doubled Die');
    expect(formatReportValue({ category: 'mint_mark', mintMark: null, variety: null }, tEn, 'en')).toBe('none');
    expect(formatReportValue({ category: 'mint_mark', mintMark: null, variety: null }, tEs, 'es')).toBe('ninguna');
  });

  it('formats specs with their units like the Specifications table, leaving out the missing ones', () => {
    const specs = { category: 'specs' as const, diameterMm: 19.05, weightG: 3.11, thicknessMm: null, material: 'Bronze' };
    expect(formatReportValue(specs, tEn, 'en')).toBe('19.05 mm · 3.11 g · Bronze');
    expect(formatReportValue(specs, tEs, 'es')).toBe('19,05 mm · 3,11 g · Bronze');
    expect(formatReportValue({ ...specs, thicknessMm: 1.55 }, tEn, 'en')).toBe('19.05 mm · 3.11 g · 1.55 mm · Bronze');
    expect(
      formatReportValue({ category: 'specs', diameterMm: null, weightG: null, thicknessMm: null, material: null }, tEn, 'en'),
    ).toBe('not recorded');
  });
});

describe('formatSuggestedValue', () => {
  it('formats a mintage in the page number format and keeps a year as stored', () => {
    expect(formatSuggestedValue('mintage', '484000', tEn, 'en')).toBe('484,000');
    expect(formatSuggestedValue('mintage', '484000', tEs, 'es')).toBe('484.000');
    expect(formatSuggestedValue('year', '1943', tEn, 'en')).toBe('1943');
  });

  it('turns yes and no into the page words', () => {
    expect(formatSuggestedValue('key_date', 'yes', tEn, 'en')).toBe('Yes');
    expect(formatSuggestedValue('key_date', 'no', tEn, 'en')).toBe('No');
    expect(formatSuggestedValue('key_date', 'yes', tEs, 'es')).toBe('Sí');
  });

  it('shows the other categories as stored', () => {
    expect(formatSuggestedValue('mint_mark', 'D · Doubled', tEn, 'en')).toBe('D · Doubled');
    expect(formatSuggestedValue('specs', '19.00 mm, 3.11 g', tEn, 'en')).toBe('19.00 mm, 3.11 g');
    expect(formatSuggestedValue('duplicate', 'https://example.com/coin', tEn, 'en')).toBe('https://example.com/coin');
  });
});

describe('formatAdminCoinValues (R23)', () => {
  function adminCoin(overrides: Partial<AdminDataReportCoin> = {}): AdminDataReportCoin {
    return {
      id: 'coin-1',
      country: 'USA',
      denomination: '1 Cent',
      year: 1943,
      mintMark: 'D',
      variety: 'VDB',
      name: 'Lincoln Wheat Cent',
      mintage: 484000,
      isKeyDate: true,
      diameterMm: 19.05,
      weightG: 3.11,
      thicknessMm: 1.55,
      material: 'Bronze',
      photos: { obverse: true, reverse: true, combined: false },
      userSubmitted: false,
      ...overrides,
    };
  }

  it('lists the values, joined with a dot, in the page language, then the photos', () => {
    expect(formatAdminCoinValues(adminCoin(), tEn, 'en')).toBe(
      [
        `${en['coinDetail.mintage']} 484,000`,
        `${en['coinDetail.keyDateBadge']} Yes`,
        `${en['common.mintMark']} D`,
        `${en['common.variety']} VDB`,
        `${en['coinDetail.diameter']} 19.05 mm`,
        `${en['coinDetail.weight']} 3.11 g`,
        `${en['coinDetail.thickness']} 1.55 mm`,
        `${en['coinDetail.material']} Bronze`,
        'Photos: obverse, reverse',
      ].join(' · '),
    );
  });

  it('follows the page language in labels and numbers', () => {
    const text = formatAdminCoinValues(adminCoin(), tEs, 'es');

    expect(text).toContain(`${es['coinDetail.mintage']} 484.000`);
    expect(text).toContain(`${es['coinDetail.keyDateBadge']} Sí`);
    expect(text).toContain(`${es['coinDetail.diameter']} 19,05 mm`);
    expect(text).toContain('Fotos: anverso, reverso');
  });

  it('says not recorded for each missing value', () => {
    const text = formatAdminCoinValues(
      adminCoin({
        mintage: null,
        isKeyDate: false,
        mintMark: '',
        variety: '',
        diameterMm: null,
        weightG: null,
        thicknessMm: null,
        material: null,
      }),
      tEn,
      'en',
    );

    expect(text).toContain(`${en['coinDetail.mintage']} not recorded`);
    expect(text).toContain(`${en['coinDetail.keyDateBadge']} No`);
    expect(text).toContain(`${en['common.mintMark']} not recorded`);
    expect(text).toContain(`${en['common.variety']} not recorded`);
    expect(text).toContain(`${en['coinDetail.diameter']} not recorded`);
    expect(text).toContain(`${en['coinDetail.material']} not recorded`);
  });

  it('names the photos: per-side first, then two-sided, then none', () => {
    const obverseOnly = formatAdminCoinValues(adminCoin({ photos: { obverse: true, reverse: false, combined: false } }), tEn, 'en');
    const reverseOnly = formatAdminCoinValues(adminCoin({ photos: { obverse: false, reverse: true, combined: false } }), tEn, 'en');
    const combinedOnly = formatAdminCoinValues(adminCoin({ photos: { obverse: false, reverse: false, combined: true } }), tEn, 'en');
    const perSideWins = formatAdminCoinValues(adminCoin({ photos: { obverse: true, reverse: false, combined: true } }), tEn, 'en');
    const none = formatAdminCoinValues(adminCoin({ photos: { obverse: false, reverse: false, combined: false } }), tEn, 'en');

    expect(obverseOnly.endsWith('Photos: obverse')).toBe(true);
    expect(reverseOnly.endsWith('Photos: reverse')).toBe(true);
    expect(combinedOnly.endsWith('Photos: two-sided')).toBe(true);
    expect(perSideWins.endsWith('Photos: obverse')).toBe(true);
    expect(none.endsWith('No photos')).toBe(true);
  });
});

describe('formatReportCounter and formatReportDate', () => {
  it('formats both numbers in the page number format (criterion #10)', () => {
    expect(formatReportCounter(0, 1000, tEn, 'en')).toBe('0 / 1,000');
    expect(formatReportCounter(0, 1000, tEs, 'es')).toBe('0 / 1.000');
    expect(formatReportCounter(1001, 1000, tEn, 'en')).toBe('1,001 / 1,000');
    expect(formatReportCounter(1001, 1000, tEs, 'es')).toBe('1.001 / 1.000');
    expect(formatReportCounter(12, 1000, tEn, 'en')).toBe('12 / 1,000');
  });

  it('formats a date as a medium date, from a Date or an ISO string', () => {
    const iso = '2026-12-15T12:00:00.000Z';
    expect(formatReportDate(iso, 'en')).toBe('Dec 15, 2026');
    expect(formatReportDate(new Date(iso), 'en')).toBe('Dec 15, 2026');
    expect(formatReportDate(iso, 'es')).toBe(new Intl.DateTimeFormat('es', { dateStyle: 'medium' }).format(new Date(iso)));
    expect(formatReportDate(iso, 'es')).not.toBe(formatReportDate(iso, 'en'));
  });
});

function report(overrides: Partial<MyDataReport> = {}): MyDataReport {
  return {
    id: 'r1',
    coinId: 'coin-1',
    coin: { id: 'coin-1', country: 'USA', denomination: '1 Cent', year: 1943, mintMark: 'D', variety: '', name: 'Lincoln' },
    category: 'mintage',
    suggestedValue: null,
    shownValue: null,
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    ...overrides,
  };
}

describe('reportsForCoinCard (R18)', () => {
  const now = new Date('2026-12-15T12:00:00Z');
  const daysAgo = (days: number, extraMs = 0) => new Date(now.getTime() - days * 86_400_000 - extraMs);

  it('keeps open reports, whatever their age', () => {
    const old = report({ id: 'old', createdAt: new Date('2020-01-01T00:00:00Z') });

    expect(reportsForCoinCard([old], now).map((r) => r.id)).toEqual(['old']);
  });

  it('keeps a report resolved within 30 days and drops one resolved earlier', () => {
    const recent = report({ id: 'recent', status: 'fixed', resolvedAt: daysAgo(29) });
    const exactly = report({ id: 'exactly', status: 'wont_fix', resolvedAt: daysAgo(30) });
    const stale = report({ id: 'stale', status: 'duplicate', resolvedAt: daysAgo(30, 1) });
    const staler = report({ id: 'staler', status: 'fixed', resolvedAt: daysAgo(45) });

    expect(reportsForCoinCard([recent, exactly, stale, staler], now).map((r) => r.id).sort()).toEqual(['exactly', 'recent']);
  });

  it('judges a resolved report by resolvedAt, not createdAt', () => {
    const oldButJustResolved = report({
      id: 'x',
      status: 'fixed',
      createdAt: new Date('2025-01-01T00:00:00Z'),
      resolvedAt: daysAgo(1),
    });

    expect(reportsForCoinCard([oldButJustResolved], now)).toHaveLength(1);
  });

  it('orders newest first by createdAt, ties by id ascending', () => {
    const a = report({ id: 'a', createdAt: new Date('2026-12-01T00:00:00Z') });
    const b = report({ id: 'b', createdAt: new Date('2026-12-03T00:00:00Z') });
    const c = report({ id: 'c', createdAt: new Date('2026-12-03T00:00:00Z') });

    expect(reportsForCoinCard([a, c, b], now).map((r) => r.id)).toEqual(['b', 'c', 'a']);
  });

  it('returns an empty list for no reports', () => {
    expect(reportsForCoinCard([], now)).toEqual([]);
  });
});

describe('newestOpenReport and openReportCategories (R9)', () => {
  it('picks the newest open report, ignoring resolved ones', () => {
    const older = report({ id: 'older', createdAt: new Date('2026-12-01T00:00:00Z') });
    const newer = report({ id: 'newer', category: 'year', createdAt: new Date('2026-12-05T00:00:00Z') });
    const newestButFixed = report({ id: 'fixed', status: 'fixed', createdAt: new Date('2026-12-09T00:00:00Z') });

    expect(newestOpenReport([older, newestButFixed, newer])?.id).toBe('newer');
  });

  it('is null when no report is open, or there are none', () => {
    expect(newestOpenReport([])).toBeNull();
    expect(newestOpenReport([report({ status: 'fixed' }), report({ id: 'r2', status: 'duplicate' })])).toBeNull();
  });

  it('collects the categories of open reports only', () => {
    const categories = openReportCategories([
      report({ id: 'a', category: 'mintage' }),
      report({ id: 'b', category: 'year', status: 'open' }),
      report({ id: 'c', category: 'photo', status: 'fixed' }),
    ]);

    expect([...categories].sort()).toEqual(['mintage', 'year']);
    expect(openReportCategories([]).size).toBe(0);
  });
});

describe('sourceUrlLabel (R6)', () => {
  it('drops the scheme only', () => {
    expect(sourceUrlLabel('https://example.com/path?x=1')).toBe('example.com/path?x=1');
    expect(sourceUrlLabel('http://a.org')).toBe('a.org');
    expect(sourceUrlLabel('https://www.example.com/a/b')).toBe('www.example.com/a/b');
  });
});

describe('admin filters in the URL (R21)', () => {
  it.each([
    [null, 'open'],
    ['', 'open'],
    ['open', 'open'],
    ['fixed', 'fixed'],
    ['wont_fix', 'wont_fix'],
    ['duplicate', 'duplicate'],
    ['all', 'all'],
    ['bogus', 'open'],
    ['Fixed', 'open'],
  ])('reads status %j as %s', (raw, expected) => {
    expect(statusFilterFromParam(raw)).toBe(expected);
  });

  it.each([
    [null, 'all'],
    ['', 'all'],
    ['all', 'all'],
    ['mintage', 'mintage'],
    ['photo_licence', 'photo_licence'],
    ['other', 'other'],
    ['bogus', 'all'],
    ['Mintage', 'all'],
  ])('reads category %j as %s', (raw, expected) => {
    expect(categoryFilterFromParam(raw)).toBe(expected);
  });

  it('builds the href with only the non-default filters', () => {
    expect(adminReportsHref('open', 'all')).toBe('/admin/reports');
    expect(adminReportsHref('fixed', 'all')).toBe('/admin/reports?status=fixed');
    expect(adminReportsHref('open', 'mintage')).toBe('/admin/reports?category=mintage');
    expect(adminReportsHref('all', 'specs')).toBe('/admin/reports?status=all&category=specs');
    expect(adminReportsHref('wont_fix', 'year')).toBe('/admin/reports?status=wont_fix&category=year');
  });
});
