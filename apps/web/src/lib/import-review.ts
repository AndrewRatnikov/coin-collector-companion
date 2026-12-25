import {
  IMPORT_FIELDS,
  IMPORT_MAX_FILE_BYTES,
  type ChecklistProgressItem,
  type ImportColumnMapping,
  type ImportField,
  type ImportPreviewRow,
} from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { countToImport, type ImportDecisions, type RowDecision } from '@/lib/import-selection';

// Pure helpers for the import's Start, Review and Done steps. Everything on Review is computed
// here from the unchanged preview response and the user's decisions.

// ---------------------------------------------------------------- Columns card (R10–R15)

export const IMPORT_VALUE_MAX_LENGTH = 24;

export function truncateImportValue(value: string): string {
  return value.length > IMPORT_VALUE_MAX_LENGTH ? `${value.slice(0, IMPORT_VALUE_MAX_LENGTH)}…` : value;
}

/** R11: the first `limit` distinct non-empty trimmed cells of a column, in file order, each cut. */
export function columnValues(
  rows: readonly ImportPreviewRow[],
  column: number | undefined,
  limit: number,
): string[] {
  if (column === undefined || limit <= 0) return [];
  const seen = new Set<string>();
  const values: string[] = [];
  for (const row of rows) {
    const cell = (row.values[column] ?? '').trim();
    if (cell === '' || seen.has(cell)) continue;
    seen.add(cell);
    values.push(truncateImportValue(cell));
    if (values.length === limit) break;
  }
  return values;
}

export type MissingField = 'country' | 'denomination' | 'yearOrCoin';

/** R10, R13: what the mapping still needs, in this order; empty exactly when it is complete. */
export function missingFields(mapping: ImportColumnMapping): MissingField[] {
  const missing: MissingField[] = [];
  if (mapping.country === undefined) missing.push('country');
  if (mapping.denomination === undefined) missing.push('denomination');
  if (mapping.year === undefined && mapping.combined === undefined) missing.push('yearOrCoin');
  return missing;
}

export type ColumnFieldStatus = 'found' | 'needed' | 'optional';

export function columnFieldStatus(field: ImportField, mapping: ImportColumnMapping): ColumnFieldStatus {
  if (mapping[field] !== undefined) return 'found';
  if (field === 'country' || field === 'denomination') return 'needed';
  if (field === 'year' || field === 'combined') {
    return mapping.year === undefined && mapping.combined === undefined ? 'needed' : 'optional';
  }
  return 'optional';
}

/** R13, R14: fields found or needed are listed; unmapped optional ones are behind "Show {n} more". */
export function columnFieldRows(mapping: ImportColumnMapping): {
  listed: ImportField[];
  hidden: ImportField[];
} {
  const listed: ImportField[] = [];
  const hidden: ImportField[] = [];
  for (const field of IMPORT_FIELDS) {
    if (columnFieldStatus(field, mapping) === 'optional') hidden.push(field);
    else listed.push(field);
  }
  return { listed, hidden };
}

/** Column indexes no field maps to, in order. */
export function unusedColumns(headers: readonly string[], mapping: ImportColumnMapping): number[] {
  const used = new Set(Object.values(mapping).filter((column): column is number => column !== undefined));
  return headers.map((_, index) => index).filter((index) => !used.has(index));
}

// ---------------------------------------------------------------- Row sections (R16–R22)

export type ReviewSectionId = 'decisions' | 'unreadable' | 'notInCatalog' | 'ready' | 'owned';

export const REVIEW_SECTION_ORDER: readonly ReviewSectionId[] = [
  'decisions',
  'unreadable',
  'notInCatalog',
  'ready',
  'owned',
];

export interface ReviewSection {
  id: ReviewSectionId;
  rows: ImportPreviewRow[];
  count: number;
}

function isAuto(decision: RowDecision | undefined): boolean {
  return decision === undefined || decision.kind === 'auto';
}

function sectionOf(row: ImportPreviewRow): ReviewSectionId {
  switch (row.status) {
    case 'ambiguous':
      return 'decisions';
    case 'invalid':
      return 'unreadable';
    case 'unmatched':
      return 'notInCatalog';
    default:
      return row.alreadyOwned ? 'owned' : 'ready';
  }
}

/**
 * R16–R18: each row in exactly one section by its preview status (a decision never moves it),
 * sections in REVIEW_SECTION_ORDER, rows in file order, empty sections left out. Counts: rows still
 * undecided for Decisions and Not in the catalog; the bar's {ready} for Ready; rows otherwise.
 */
export function reviewSections(
  rows: readonly ImportPreviewRow[],
  decisions: ImportDecisions,
): ReviewSection[] {
  const grouped = new Map<ReviewSectionId, ImportPreviewRow[]>();
  for (const row of rows) {
    const id = sectionOf(row);
    const list = grouped.get(id);
    if (list) list.push(row);
    else grouped.set(id, [row]);
  }

  const sections: ReviewSection[] = [];
  for (const id of REVIEW_SECTION_ORDER) {
    const sectionRows = grouped.get(id);
    if (!sectionRows || sectionRows.length === 0) continue;
    let count: number;
    if (id === 'decisions' || id === 'notInCatalog') {
      count = sectionRows.filter((row) => isAuto(decisions[row.line])).length;
    } else if (id === 'ready') {
      count = countToImport([...rows], decisions);
    } else {
      count = sectionRows.length;
    }
    sections.push({ id, rows: sectionRows, count });
  }
  return sections;
}

const IDENTITY_FIELDS: readonly ImportField[] = [
  'country',
  'denomination',
  'year',
  'mintMark',
  'variety',
  'combined',
];

function identityKey(row: ImportPreviewRow, mapping: ImportColumnMapping): string[] {
  return IDENTITY_FIELDS.flatMap((field) => {
    const column = mapping[field];
    return column === undefined ? [] : [(row.values[column] ?? '').trim().toLowerCase()];
  });
}

function candidateIds(row: ImportPreviewRow): Set<string> {
  return new Set(row.candidates.map((candidate) => candidate.id));
}

function sameSet(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const value of a) if (!b.has(value)) return false;
  return true;
}

/**
 * R20: lines of the other undecided ambiguous rows with the same identity cells (trimmed, case
 * ignored, accents kept) in every mapped identity column, and the same candidates.
 */
export function rowsLikeThis(
  rows: readonly ImportPreviewRow[],
  decisions: ImportDecisions,
  mapping: ImportColumnMapping,
  line: number,
): number[] {
  const target = rows.find((row) => row.line === line);
  if (!target) return [];
  const key = identityKey(target, mapping);
  const ids = candidateIds(target);
  return rows
    .filter(
      (row) =>
        row.line !== line &&
        row.status === 'ambiguous' &&
        isAuto(decisions[row.line]) &&
        identityKey(row, mapping).every((cell, index) => cell === key[index]) &&
        sameSet(candidateIds(row), ids),
    )
    .map((row) => row.line);
}

function foldText(text: string): string {
  return text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

/** R22: rows whose cells (joined by spaces) contain the text, case and accents ignored; an
 *  all-digit text also finds the row with exactly that line number. File order kept. */
export function findRows(rows: readonly ImportPreviewRow[], query: string): ImportPreviewRow[] {
  const trimmed = query.trim();
  if (trimmed === '') return [...rows];
  const needle = foldText(trimmed);
  const line = /^\d+$/.test(trimmed) ? Number(trimmed) : null;
  return rows.filter((row) => row.line === line || foldText(row.values.join(' ')).includes(needle));
}

// ---------------------------------------------------------------- Paging (R21, R26)

export const REVIEW_PAGE_SIZE = 50;
export const DECISIONS_INITIAL_DESKTOP = 10;
export const DECISIONS_INITIAL_PHONE = 3;

export function showMoreCount(shown: number, total: number): number {
  return Math.max(0, Math.min(REVIEW_PAGE_SIZE, total - shown));
}

export const CHECKLISTS_INITIAL_DESKTOP = 6;
export const CHECKLISTS_INITIAL_PHONE = 3;

/** R26: most owned first, then name (English collation), then id. Returns a new array. */
export function sortChecklistProgress(items: readonly ChecklistProgressItem[]): ChecklistProgressItem[] {
  return [...items].sort((a, b) => {
    if (a.ownedCount !== b.ownedCount) return b.ownedCount - a.ownedCount;
    const byName = a.name.localeCompare(b.name, 'en');
    if (byName !== 0) return byName;
    if (a.id === b.id) return 0;
    return a.id < b.id ? -1 : 1;
  });
}

// ---------------------------------------------------------------- Start (R5, R6)

export interface ImportFileError {
  key: MessageKey;
  hint: MessageKey | null;
}

/** R5: checks the browser can make before any request. The name is checked first. */
export function checkFileBeforeRead(file: { name: string; size: number }): ImportFileError | null {
  if (!file.name.toLowerCase().endsWith('.csv')) {
    return { key: 'import.error.notCsv', hint: 'import.error.notCsvHint' };
  }
  if (file.size > IMPORT_MAX_FILE_BYTES) {
    return { key: 'import.error.fileTooLarge', hint: 'import.error.fileTooLargeHint' };
  }
  return null;
}

const ERROR_HINTS: Partial<Record<MessageKey, MessageKey>> = {
  'import.error.tooManyRows': 'import.error.tooManyRowsHint',
  'import.error.fileTooLarge': 'import.error.fileTooLargeHint',
  'import.error.notCsv': 'import.error.notCsvHint',
};

/** R5, R6: the hint under an error, the same for every source; null when there is none. */
export function importErrorHint(key: MessageKey): MessageKey | null {
  return ERROR_HINTS[key] ?? null;
}

// ---------------------------------------------------------------- Review note and bar

/** At least one row not in the catalog, and none matched or waiting for a decision. */
export function showNoneMatched(rows: readonly ImportPreviewRow[]): boolean {
  return (
    rows.some((row) => row.status === 'unmatched') &&
    !rows.some((row) => row.status === 'matched' || row.status === 'ambiguous')
  );
}

/** R24: "{ready} · {not in catalog} · {still need a decision}", zero parts left out. */
export function reviewBarStatus(
  input: { ready: number; notInCatalog: number; undecided: number; isDesktop: boolean },
  t: (key: MessageKey) => string,
  formatCount: (value: number) => string,
): string {
  const { ready, notInCatalog, undecided, isDesktop } = input;
  const text = (count: number, one: MessageKey, other: MessageKey) =>
    fill(t(count === 1 ? one : other), { count: formatCount(count) });

  const readyPart = text(ready, 'import.bar.readyOne', 'import.bar.readyOther');
  // The two later parts start with "· ".
  const rest: string[] = [];
  if (notInCatalog > 0) {
    rest.push(text(notInCatalog, 'import.bar.notInCatalogOne', 'import.bar.notInCatalogOther'));
  }
  if (undecided > 0) {
    rest.push(
      isDesktop
        ? text(undecided, 'import.bar.decisionsOne', 'import.bar.decisionsOther')
        : `· ${fill(t('import.bar.decisionsShort'), { count: formatCount(undecided) })}`,
    );
  }

  if (ready > 0 || rest.length === 0) return [readyPart, ...rest].join(' ');
  const [first, ...others] = rest;
  return [first.replace(/^·\s*/, ''), ...others].join(' ');
}
