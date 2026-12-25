import {
  IMPORT_MAX_SUBMISSIONS,
  csvDocument,
  csvRow,
  type ImportConfirmResponse,
  type ImportConfirmSubmission,
  type ImportPreviewResponse,
  type ImportPreviewRow,
  type ImportReasonCode,
  type OwnershipCurrency,
} from '@coin-collector/shared';
import type { AnalyticsEvents } from '@/lib/analytics';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { countToImport, type ImportDecisions } from '@/lib/import-selection';

// Pure helpers for the import's step 2 ("add as own coins"): grouping the unmatched rows, the
// group choices and row edits, selection with the per-confirm cap, the submissions sent to
// confirm, the rows-not-imported CSV, the done-screen counts and the analytics payload.
// Everything is computed in the browser from the preview; nothing is persisted.

export const GROUPS_PAGE_SIZE = 10;
export const GROUP_ROWS_PAGE_SIZE = 4;
export const IMPORT_MIN_YEAR = 1000;
export const NOT_IMPORTED_CSV_FILENAME = 'rows-not-imported.csv';

const MAX_EVENT_COUNTRIES = 10;

// ---------------------------------------------------------------------------------------------
// Grouping
// ---------------------------------------------------------------------------------------------

export interface UnmatchedGroup {
  key: string; // groupKey(first row's countryRaw, denominationRaw)
  countryRaw: string; // first row's spelling (file order)
  denominationRaw: string;
  label: string; // `${countryRaw} · ${denominationRaw}`
  rows: ImportPreviewRow[]; // file order; every row has parsed !== null
}

/** Unmatched rows with parsed facts and no pick or skip decision, in file order. */
export function rowsForStep2(
  rows: readonly ImportPreviewRow[],
  decisions: ImportDecisions,
): ImportPreviewRow[] {
  return rows.filter((row) => {
    if (row.status !== 'unmatched' || row.parsed === null) return false;
    const decision = decisions[row.line];
    return decision === undefined || decision.kind === 'auto';
  });
}

/** Case-insensitive, outer spaces ignored, accents kept. */
export function groupKey(countryRaw: string, denominationRaw: string): string {
  return `${countryRaw.trim().toLowerCase()}\u0000${denominationRaw.trim().toLowerCase()}`;
}

/** Groups by raw country and denomination: largest first, ties by the first row's line. */
export function groupUnmatchedRows(rows: readonly ImportPreviewRow[]): UnmatchedGroup[] {
  const byKey = new Map<string, UnmatchedGroup>();
  for (const row of rows) {
    if (row.parsed === null) continue;
    const key = groupKey(row.parsed.countryRaw, row.parsed.denominationRaw);
    const group = byKey.get(key);
    if (group === undefined) {
      const { countryRaw, denominationRaw } = row.parsed;
      byKey.set(key, {
        key,
        countryRaw,
        denominationRaw,
        label: `${countryRaw} · ${denominationRaw}`,
        rows: [row],
      });
    } else {
      group.rows.push(row);
    }
  }
  return [...byKey.values()].sort(
    (a, b) => b.rows.length - a.rows.length || a.rows[0].line - b.rows[0].line,
  );
}

// ---------------------------------------------------------------------------------------------
// Group choices (country and denomination per group)
// ---------------------------------------------------------------------------------------------

export interface GroupChoice {
  country: string; // '' = not chosen
  denomination: string;
}
export type GroupChoices = Record<string, GroupChoice>; // by UnmatchedGroup.key

/** Prefill from the first row's catalog values, else empty. */
export function initialGroupChoice(group: UnmatchedGroup): GroupChoice {
  const parsed = group.rows[0]?.parsed;
  return { country: parsed?.country ?? '', denomination: parsed?.denomination ?? '' };
}

export function choiceFor(group: UnmatchedGroup, choices: GroupChoices): GroupChoice {
  return choices[group.key] ?? initialGroupChoice(group);
}

export type GroupHint = 'needsCountry' | 'needsDenomination' | 'needsBoth';

/** null when the group is ready (both values set). */
export function groupHint(choice: GroupChoice): GroupHint | null {
  const hasCountry = choice.country !== '';
  const hasDenomination = choice.denomination !== '';
  if (hasCountry && hasDenomination) return null;
  if (!hasCountry && !hasDenomination) return 'needsBoth';
  return hasCountry ? 'needsDenomination' : 'needsCountry';
}

export function collapseWhitespace(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

/** Typed text folded onto a catalog value first, then onto a value new in this import. */
export function foldValue(
  typed: string,
  catalogValues: readonly string[],
  newValues: readonly string[],
): string {
  const text = collapseWhitespace(typed);
  if (text === '') return '';
  const lower = text.toLowerCase();
  return (
    catalogValues.find((value) => value.toLowerCase() === lower) ??
    newValues.find((value) => value.toLowerCase() === lower) ??
    text
  );
}

export interface NewValue {
  value: string;
  groupCount: number;
}

/** Values chosen for `field` that aren't catalog values, with their group counts, A-Z. */
export function newValuesFor(
  field: 'country' | 'denomination',
  groups: readonly UnmatchedGroup[],
  choices: GroupChoices,
  catalogValues: readonly string[],
  exceptKey?: string,
): NewValue[] {
  const catalog = new Set(catalogValues.map((value) => value.toLowerCase()));
  const counts = new Map<string, number>();
  for (const group of groups) {
    if (group.key === exceptKey) continue;
    const value = choiceFor(group, choices)[field];
    if (value === '' || catalog.has(value.toLowerCase())) continue;
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts]
    .map(([value, groupCount]) => ({ value, groupCount }))
    .sort((a, b) => a.value.localeCompare(b.value, 'en'));
}

// ---------------------------------------------------------------------------------------------
// Row edits and the year check
// ---------------------------------------------------------------------------------------------

export interface RowEdit {
  year: string;
  mintMark: string;
  variety: string;
}
export type RowEdits = Record<number, RowEdit>; // by line

export function initialRowEdit(row: ImportPreviewRow): RowEdit {
  return {
    year: row.parsed === null ? '' : String(row.parsed.year),
    mintMark: row.parsed?.mintMark ?? '',
    variety: row.parsed?.variety ?? '',
  };
}

export function rowEditFor(row: ImportPreviewRow, edits: RowEdits): RowEdit {
  return edits[row.line] ?? initialRowEdit(row);
}

export function importMaxYear(now: Date = new Date()): number {
  return now.getFullYear() + 1;
}

export type YearError = 'required' | 'range';

export function checkYear(text: string, maxYear: number): YearError | null {
  const trimmed = text.trim();
  if (trimmed === '') return 'required';
  if (!/^\d+$/.test(trimmed)) return 'range';
  const year = Number(trimmed);
  return year < IMPORT_MIN_YEAR || year > maxYear ? 'range' : null;
}

// ---------------------------------------------------------------------------------------------
// Selection
// ---------------------------------------------------------------------------------------------

/** Lines of a ready group without a year error, in file order; [] when the group isn't ready. */
export function selectableLines(
  group: UnmatchedGroup,
  choice: GroupChoice,
  yearErrors: Readonly<Record<number, YearError>>,
): number[] {
  if (groupHint(choice) !== null) return [];
  return group.rows.map((row) => row.line).filter((line) => yearErrors[line] === undefined);
}

export type CheckState = 'checked' | 'mixed' | 'unchecked';

export function checkState(lines: readonly number[], selected: ReadonlySet<number>): CheckState {
  const count = lines.filter((line) => selected.has(line)).length;
  if (count === 0) return 'unchecked';
  return count === lines.length ? 'checked' : 'mixed';
}

/** Checked → removes the lines; otherwise adds the missing ones in order up to `max`. */
export function toggleLines(
  lines: readonly number[],
  selected: ReadonlySet<number>,
  max: number = IMPORT_MAX_SUBMISSIONS,
): Set<number> {
  const next = new Set(selected);
  if (checkState(lines, selected) === 'checked') {
    for (const line of lines) next.delete(line);
    return next;
  }
  for (const line of lines) {
    if (next.size >= max) break;
    next.add(line);
  }
  return next;
}

/** One submission per selected line that is in `groups`, ascending line. */
export function buildSubmissions(
  groups: readonly UnmatchedGroup[],
  choices: GroupChoices,
  edits: RowEdits,
  selected: ReadonlySet<number>,
  fallbackCurrency: OwnershipCurrency = 'USD',
): ImportConfirmSubmission[] {
  const submissions: ImportConfirmSubmission[] = [];
  for (const group of groups) {
    const choice = choiceFor(group, choices);
    for (const row of group.rows) {
      if (!selected.has(row.line)) continue;
      const edit = rowEditFor(row, edits);
      const submission: ImportConfirmSubmission = {
        line: row.line,
        country: choice.country,
        denomination: choice.denomination,
        year: Number(edit.year.trim()),
        mintMark: edit.mintMark.trim(),
        variety: edit.variety.trim(),
      };
      if (row.grade !== null) submission.grade = row.grade;
      const details = row.details;
      if (details !== undefined) {
        if (details.quantity !== null) submission.quantity = details.quantity;
        if (details.pricePaid !== null) {
          // A price whose cell named no currency takes the page's "Prices with no currency are in".
          submission.pricePaid = details.pricePaid;
          submission.currency = details.currency ?? fallbackCurrency;
        }
        if (details.note !== null) submission.note = details.note;
      }
      submissions.push(submission);
    }
  }
  return submissions.sort((a, b) => a.line - b.line);
}

// ---------------------------------------------------------------------------------------------
// Rows not imported (download)
// ---------------------------------------------------------------------------------------------

export type NotImportedReason =
  | { kind: 'notSelected' }
  | { kind: 'skipped' }
  | { kind: 'alreadySubmitted' }
  | { kind: 'reason'; code: ImportReasonCode };

export interface NotImportedRow {
  line: number;
  values: string[];
  reason: NotImportedReason;
}

function notImportedReason(
  row: ImportPreviewRow,
  decisions: ImportDecisions,
  submittedLines: ReadonlySet<number>,
  skippedLines: ReadonlySet<number>,
): NotImportedReason | null {
  const decision = decisions[row.line];
  if (decision?.kind === 'skip') return { kind: 'skipped' };
  if (decision?.kind === 'pick') return null;
  switch (row.status) {
    case 'matched':
      return null;
    case 'unmatched':
      if (skippedLines.has(row.line)) return { kind: 'alreadySubmitted' };
      if (submittedLines.has(row.line)) return null;
      return { kind: 'notSelected' };
    default:
      return row.reason === null ? null : { kind: 'reason', code: row.reason };
  }
}

/** Rows that end up nowhere, in file order. */
export function rowsNotImported(input: {
  rows: readonly ImportPreviewRow[];
  decisions: ImportDecisions;
  submittedLines: ReadonlySet<number>;
  skippedLines?: ReadonlySet<number>;
}): NotImportedRow[] {
  const skippedLines = input.skippedLines ?? new Set<number>();
  const result: NotImportedRow[] = [];
  for (const row of input.rows) {
    const reason = notImportedReason(row, input.decisions, input.submittedLines, skippedLines);
    if (reason !== null) result.push({ line: row.line, values: [...row.values], reason });
  }
  return result;
}

export function notImportedReasonKey(reason: NotImportedReason): MessageKey {
  switch (reason.kind) {
    case 'notSelected':
      return 'import.download.notSelected';
    case 'skipped':
      return 'import.status.skipped';
    case 'alreadySubmitted':
      return 'import.download.alreadySubmitted';
    case 'reason':
      return `import.reason.${reason.code}` as MessageKey;
  }
}

/** The original columns plus a Reason column; BOM, CRLF, every cell escaped (header too). */
export function buildNotImportedCsv(
  headers: readonly string[],
  rows: readonly NotImportedRow[],
  reasonText: (reason: NotImportedReason) => string,
  reasonHeader: string,
): string {
  return csvDocument([
    csvRow([...headers, reasonHeader]),
    ...rows.map((row) => csvRow([...row.values, reasonText(row.reason)])),
  ]);
}

export function downloadNotImportedCsv(csv: string): void {
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const revoke = URL.revokeObjectURL.bind(URL);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = NOT_IMPORTED_CSV_FILENAME;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  // Revoking synchronously can cancel the download in some browsers.
  setTimeout(() => revoke(url), 0);
}

// ---------------------------------------------------------------------------------------------
// Done screen, analytics, formatting
// ---------------------------------------------------------------------------------------------

export interface ImportDoneCounts {
  imported: number;
  submitted: number;
  alreadyOwned: number;
  skipped: number;
}

export function importDoneCounts(response: ImportConfirmResponse): ImportDoneCounts {
  return {
    imported: response.created + response.ownedExisting,
    submitted: response.submitted,
    alreadyOwned: response.alreadyOwned,
    skipped: response.skipped.length,
  };
}

/** Counts and chosen country names only (never file content or ids). The page adds `source`. */
export function buildImportConfirmedEvent(input: {
  rows: readonly ImportPreviewRow[];
  decisions: ImportDecisions;
  coinIds: readonly string[];
  submissions: readonly ImportConfirmSubmission[];
  response: ImportConfirmResponse;
}): Omit<AnalyticsEvents['collection_import_confirmed'], 'source'> {
  const submittedLines = new Set(input.submissions.map((s) => s.line));
  const skippedLines = new Set(input.response.skipped.map((s) => s.line));

  const unmatched = input.rows.filter(
    (row) =>
      row.status === 'unmatched' &&
      input.decisions[row.line]?.kind !== 'pick' &&
      !submittedLines.has(row.line),
  ).length;

  const rowsByCountry = new Map<string, number>();
  for (const submission of input.submissions) {
    if (skippedLines.has(submission.line)) continue;
    rowsByCountry.set(submission.country, (rowsByCountry.get(submission.country) ?? 0) + 1);
  }
  const countries = [...rowsByCountry]
    .sort(([a, countA], [b, countB]) => countB - countA || a.localeCompare(b, 'en'))
    .slice(0, MAX_EVENT_COUNTRIES)
    .map(([country]) => country);

  return {
    matched: input.coinIds.length,
    submitted: input.response.submitted,
    unmatched,
    skipped: input.response.skipped.length,
    countries,
  };
}

export function formatImportCount(value: number, locale: string): string {
  return new Intl.NumberFormat(locale, { useGrouping: true }).format(value);
}

/** Nothing left to do: every usable row is already owned (invalid rows aside). */
export function isAllAlreadyOwned(
  preview: ImportPreviewResponse,
  decisions: ImportDecisions,
  changeCount: number | null,
): boolean {
  const rows = [...preview.rows];
  if (countToImport(rows, decisions) > 0) return false;
  if (rowsForStep2(rows, decisions).length > 0) return false;
  const unresolved = rows.some((row) => {
    const kind = decisions[row.line]?.kind ?? 'auto';
    return row.status === 'ambiguous' && kind === 'auto';
  });
  if (unresolved) return false;
  // Grades plus details to set; null (the collection isn't known) can't rule out a change.
  if (changeCount !== 0) return false;
  return preview.summary.alreadyOwned > 0;
}
