// Pure helpers for data reports (no React): drafts and their validation, the words and number
// formats of report values, and the admin filters in the URL. Words come only from `t`
// (the i18n dictionaries); the language-free rules live in @coin-collector/shared.
import {
  DATA_REPORT_CATEGORIES,
  DATA_REPORT_FIELD_CATEGORIES,
  DATA_REPORT_LIMITS,
  DATA_REPORT_STATUS_FILTERS,
  isDataReportSourceUrl,
} from '@coin-collector/shared';
import type {
  AdminDataReportCoin,
  CreateDataReportRequest,
  DataReportCategory,
  DataReportCategoryFilter,
  DataReportStatus,
  DataReportStatusFilter,
  DataReportValue,
  MyDataReport,
} from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import type { MessageKey } from '@/lib/i18n/locales/en';
import type { Locale } from '@/lib/i18n/types';

type Translate = (key: MessageKey) => string;

export type ReportDraftField = 'category' | 'value' | 'sourceUrl' | 'note';
export type ReportErrorCode =
  | 'categoryRequired'
  | 'mintage'
  | 'year'
  | 'textTooLong'
  | 'link'
  | 'noteRequired'
  | 'noteTooLong';
export interface ReportDraft {
  category: DataReportCategory | null;
  value: string;
  sourceUrl: string;
  note: string;
}
export type ReportDraftErrors = Partial<Record<ReportDraftField, ReportErrorCode>>;

/** The drawer's labels (specs → the short "Specs"). */
export const REPORT_CATEGORY_LABEL_KEYS: Record<DataReportCategory, MessageKey> = {
  photo: 'report.category.photo',
  photo_licence: 'report.category.photo_licence',
  mintage: 'report.category.mintage',
  key_date: 'report.category.key_date',
  year: 'report.category.year',
  mint_mark: 'report.category.mint_mark',
  specs: 'report.category.specs',
  duplicate: 'report.category.duplicate',
  other: 'report.category.other',
};

/** Labels where the category stands alone (lists, admin rows): specs spells out its four fields. */
export const REPORT_CATEGORY_LONG_LABEL_KEYS: Record<DataReportCategory, MessageKey> = {
  ...REPORT_CATEGORY_LABEL_KEYS,
  specs: 'report.category.specsLong',
};

export const REPORT_STATUS_LABEL_KEYS: Record<DataReportStatus, MessageKey> = {
  open: 'report.status.open',
  fixed: 'report.status.fixed',
  wont_fix: 'report.status.wont_fix',
  duplicate: 'report.status.duplicate',
};

const VALUE_SEPARATOR = ' · ';

export function emptyReportDraft(category: DataReportCategory | null): ReportDraft {
  return { category, value: '', sourceUrl: '', note: '' };
}

export function isReportDraftDirty(draft: ReportDraft, initial: ReportDraft): boolean {
  return (
    draft.category !== initial.category ||
    draft.value !== initial.value ||
    draft.sourceUrl !== initial.sourceUrl ||
    draft.note !== initial.note
  );
}

const PLAIN_DIGITS = /^\d+$/;
// Groups of three with ONE separator kind throughout: space, no-break space, narrow no-break
// space, comma or dot.
const GROUPED_DIGITS = /^\d{1,3}(?:([ ,.\u00A0\u202F])\d{3})(?:\1\d{3})*$/;

/** R4: a mintage as typed ("484,000", "484.000", "484 000", "484000") → plain digits, or null. */
export function parseMintageInput(text: string): string | null {
  const trimmed = text.trim();
  let digits: string;
  if (PLAIN_DIGITS.test(trimmed)) {
    digits = trimmed;
  } else if (GROUPED_DIGITS.test(trimmed)) {
    digits = trimmed.replace(/\D/g, '');
  } else {
    return null;
  }
  const value = Number(digits);
  return value <= DATA_REPORT_LIMITS.mintageMax ? String(value) : null;
}

function hasValueField(category: DataReportCategory): boolean {
  return (DATA_REPORT_FIELD_CATEGORIES as readonly DataReportCategory[]).includes(category);
}

function valueError(category: DataReportCategory, value: string, maxYear: number): ReportErrorCode | null {
  switch (category) {
    case 'mintage':
      return parseMintageInput(value) === null ? 'mintage' : null;
    case 'year': {
      if (!PLAIN_DIGITS.test(value)) return 'year';
      const year = Number(value);
      return year < DATA_REPORT_LIMITS.yearMin || year > maxYear ? 'year' : null;
    }
    case 'mint_mark':
      return value.length > DATA_REPORT_LIMITS.mintMarkMaxLength ? 'textTooLong' : null;
    case 'specs':
      return value.length > DATA_REPORT_LIMITS.specsMaxLength ? 'textTooLong' : null;
    case 'duplicate':
      return value.length > DATA_REPORT_LIMITS.duplicateMaxLength ? 'textTooLong' : null;
    default:
      // key_date is a yes/no choice; the other categories have no value field.
      return null;
  }
}

/** Error codes per field (R8, R13); an empty object when the draft can be sent. */
export function validateReportDraft(draft: ReportDraft, maxYear: number): ReportDraftErrors {
  const errors: ReportDraftErrors = {};
  if (draft.category === null) {
    errors.category = 'categoryRequired';
  } else {
    const value = draft.value.trim();
    if (value !== '' && hasValueField(draft.category)) {
      const code = valueError(draft.category, value, maxYear);
      if (code !== null) errors.value = code;
    }
  }

  const sourceUrl = draft.sourceUrl.trim();
  if (sourceUrl !== '') {
    if (sourceUrl.length > DATA_REPORT_LIMITS.sourceUrlMaxLength) {
      errors.sourceUrl = 'textTooLong';
    } else if (!isDataReportSourceUrl(sourceUrl)) {
      errors.sourceUrl = 'link';
    }
  }

  const note = draft.note.trim();
  if (note.length > DATA_REPORT_LIMITS.noteMaxLength) {
    errors.note = 'noteTooLong';
  } else if (draft.category === 'other' && note === '') {
    errors.note = 'noteRequired';
  }
  return errors;
}

/** The POST body: the category plus only the non-empty, trimmed parts. Requires a category. */
export function toCreateDataReportRequest(draft: ReportDraft): CreateDataReportRequest {
  const { category } = draft;
  if (category === null) {
    throw new Error('A report needs a category');
  }
  const request: CreateDataReportRequest = { category };

  const value = draft.value.trim();
  if (value !== '' && hasValueField(category)) {
    request.suggestedValue = category === 'mintage' ? (parseMintageInput(value) ?? value) : value;
  }
  const sourceUrl = draft.sourceUrl.trim();
  if (sourceUrl !== '') request.sourceUrl = sourceUrl;
  const note = draft.note.trim();
  if (note !== '') request.note = note;
  return request;
}

function joinParts(parts: Array<string | null>): string | null {
  const present = parts.filter((part): part is string => part !== null && part !== '');
  return present.length === 0 ? null : present.join(VALUE_SEPARATOR);
}

function yesNo(value: boolean, t: Translate): string {
  return t(value ? 'report.yes' : 'report.no');
}

/** R3 text of a current or shown value, in the page language and number format. */
export function formatReportValue(value: DataReportValue, t: Translate, locale: Locale): string {
  const nf = new Intl.NumberFormat(locale);
  const notRecorded = t('report.notRecorded');
  switch (value.category) {
    case 'mintage':
      return value.mintage === null ? notRecorded : nf.format(value.mintage);
    case 'key_date':
      return value.isKeyDate === null ? notRecorded : yesNo(value.isKeyDate, t);
    case 'year':
      return value.year === null ? notRecorded : String(value.year);
    case 'mint_mark':
      return joinParts([value.mintMark, value.variety]) ?? t('report.none');
    case 'specs': {
      const withUnit = (n: number | null, unit: string) => (n === null ? null : `${nf.format(n)} ${unit}`);
      return (
        joinParts([
          withUnit(value.diameterMm, 'mm'),
          withUnit(value.weightG, 'g'),
          withUnit(value.thicknessMm, 'mm'),
          value.material,
        ]) ?? notRecorded
      );
    }
  }
}

/** A stored suggested value for display: a mintage in the page number format, yes/no as words. */
export function formatSuggestedValue(
  category: DataReportCategory,
  suggestedValue: string,
  t: Translate,
  locale: Locale,
): string {
  if (category === 'mintage' && PLAIN_DIGITS.test(suggestedValue)) {
    return new Intl.NumberFormat(locale).format(Number(suggestedValue));
  }
  if (category === 'key_date' && (suggestedValue === 'yes' || suggestedValue === 'no')) {
    return yesNo(suggestedValue === 'yes', t);
  }
  return suggestedValue;
}

/** R23: the coin's current values and photos on one line, in the page language. */
export function formatAdminCoinValues(coin: AdminDataReportCoin, t: Translate, locale: Locale): string {
  const nf = new Intl.NumberFormat(locale);
  const notRecorded = t('report.notRecorded');
  const text = (value: string | null) => {
    const trimmed = (value ?? '').trim();
    return trimmed === '' ? notRecorded : trimmed;
  };
  const number = (value: number | null, unit: string) =>
    value === null ? notRecorded : `${nf.format(value)}${unit ? ` ${unit}` : ''}`;

  let photos: string;
  if (coin.photos.obverse || coin.photos.reverse) {
    const kinds = [
      coin.photos.obverse ? t('adminReports.photoObverse') : null,
      coin.photos.reverse ? t('adminReports.photoReverse') : null,
    ].filter((kind): kind is string => kind !== null);
    photos = fill(t('adminReports.photos'), { kinds: kinds.join(', ') });
  } else if (coin.photos.combined) {
    photos = fill(t('adminReports.photos'), { kinds: t('adminReports.photoTwoSided') });
  } else {
    photos = t('adminReports.photosNone');
  }

  return [
    `${t('coinDetail.mintage')} ${number(coin.mintage, '')}`,
    `${t('coinDetail.keyDateBadge')} ${yesNo(coin.isKeyDate, t)}`,
    `${t('common.mintMark')} ${text(coin.mintMark)}`,
    `${t('common.variety')} ${text(coin.variety)}`,
    `${t('coinDetail.diameter')} ${number(coin.diameterMm, 'mm')}`,
    `${t('coinDetail.weight')} ${number(coin.weightG, 'g')}`,
    `${t('coinDetail.thickness')} ${number(coin.thicknessMm, 'mm')}`,
    `${t('coinDetail.material')} ${text(coin.material)}`,
    photos,
  ].join(VALUE_SEPARATOR);
}

/** "0 / 1,000" (EN), "0 / 1.000" (ES). Always grouped, so a 4-digit max reads the same in every language. */
export function formatReportCounter(n: number, max: number, t: Translate, locale: Locale): string {
  const nf = new Intl.NumberFormat(locale, { useGrouping: 'always' });
  return fill(t('report.counter'), { n: nf.format(n), max: nf.format(max) });
}

/** A medium date in the page language. */
export function formatReportDate(value: Date | string, locale: Locale): string {
  return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(value));
}

function timeOf(value: Date | string): number {
  return new Date(value).getTime();
}

function newestFirst(a: MyDataReport, b: MyDataReport): number {
  const byTime = timeOf(b.createdAt) - timeOf(a.createdAt);
  if (byTime !== 0) return byTime;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** R18: open reports, and reports resolved within the last 30 days; newest first. */
export function reportsForCoinCard(reports: MyDataReport[], now: Date): MyDataReport[] {
  const windowMs = DATA_REPORT_LIMITS.cardResolvedDays * 24 * 60 * 60 * 1000;
  return reports
    .filter(
      (report) =>
        report.status === 'open' ||
        (report.resolvedAt !== null && now.getTime() - timeOf(report.resolvedAt) <= windowMs),
    )
    .sort(newestFirst);
}

export function newestOpenReport(reports: MyDataReport[]): MyDataReport | null {
  const open = reports.filter((report) => report.status === 'open').sort(newestFirst);
  return open[0] ?? null;
}

export function openReportCategories(reports: MyDataReport[]): Set<DataReportCategory> {
  return new Set(reports.filter((report) => report.status === 'open').map((report) => report.category));
}

/** R6: the link text, without http:// or https://. */
export function sourceUrlLabel(url: string): string {
  return url.replace(/^https?:\/\//i, '');
}

/** ?status= → a known filter, else 'open'. */
export function statusFilterFromParam(raw: string | null): DataReportStatusFilter {
  return (DATA_REPORT_STATUS_FILTERS as readonly string[]).includes(raw ?? '') ? (raw as DataReportStatusFilter) : 'open';
}

/** ?category= → a known category or 'all', else 'all'. */
export function categoryFilterFromParam(raw: string | null): DataReportCategoryFilter {
  return (DATA_REPORT_CATEGORIES as readonly string[]).includes(raw ?? '') ? (raw as DataReportCategory) : 'all';
}

/** The admin Reports URL with only the non-default filters. */
export function adminReportsHref(status: DataReportStatusFilter, category: DataReportCategoryFilter): string {
  const params: string[] = [];
  if (status !== 'open') params.push(`status=${status}`);
  if (category !== 'all') params.push(`category=${category}`);
  return params.length === 0 ? '/admin/reports' : `/admin/reports?${params.join('&')}`;
}
