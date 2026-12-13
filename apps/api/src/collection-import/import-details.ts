import {
  MAX_COPIES,
  NOTE_MAX_LENGTH,
  OWNERSHIP_CURRENCIES,
  cleanOwnershipNote,
  parseAmount,
  type ImportColumnMapping,
  type ImportPreviewWarning,
  type ImportRowDetails,
  type OwnershipCurrency,
} from '@coin-collector/shared';

// Pure reading of the copies, total paid, currency and note cells of the collection import
// (brief R33). No I/O. Values only ever come from the file; stored values never enter here.

const DETAIL_FIELDS = ['copies', 'totalPaid', 'currency', 'note'] as const;

const SYMBOLS: Readonly<Record<string, OwnershipCurrency>> = {
  $: 'USD',
  '€': 'EUR',
  '£': 'GBP',
  '₴': 'UAH',
};

const MARKER = `(\\$|€|£|₴|${OWNERSHIP_CURRENCIES.join('|')})`;
const MARKER_BEFORE = new RegExp(`^${MARKER}\\s*(.*)$`, 'is');
const MARKER_AFTER = new RegExp(`^(.*?)\\s*${MARKER}$`, 'is');

// The export writes a note starting with = + - @ behind an apostrophe (csvCell); drop that one.
const FORMULA_GUARD = /^'[=+\-@]/;

function currencyOfMarker(marker: string): OwnershipCurrency {
  return SYMBOLS[marker] ?? (marker.toUpperCase() as OwnershipCurrency);
}

function asCurrencyCode(text: string): OwnershipCurrency | null {
  const code = text.trim().toUpperCase();
  return (OWNERSHIP_CURRENCIES as readonly string[]).includes(code) ? (code as OwnershipCurrency) : null;
}

function mappedCell(values: readonly string[], column: number | undefined): string | null {
  if (column === undefined) return null;
  return values[column] ?? '';
}

export function hasDetailColumns(mapping: ImportColumnMapping): boolean {
  return DETAIL_FIELDS.some((field) => mapping[field] !== undefined);
}

/**
 * An amount (R13) with at most one currency marker before or after it: one of the codes in any
 * case, or $ (USD), € (EUR), £ (GBP), ₴ (UAH). Null when unreadable or too large.
 */
export function parseImportPrice(raw: string): { value: string; currency: OwnershipCurrency | null } | null {
  const text = raw.trim();
  let amount = text;
  let currency: OwnershipCurrency | null = null;
  const before = MARKER_BEFORE.exec(text);
  const after = before ? null : MARKER_AFTER.exec(text);
  if (before) {
    currency = currencyOfMarker(before[1]);
    amount = before[2];
  } else if (after) {
    currency = currencyOfMarker(after[2]);
    amount = after[1];
  }
  // A second marker is left in `amount`, which parseAmount then rejects.
  const parsed = parseAmount(amount);
  if (parsed.kind !== 'amount') return null;
  return { value: parsed.value, currency };
}

type CopiesRead = { quantity: number | null; invalid: string | null };
type PriceRead = {
  pricePaid: string | null;
  currency: OwnershipCurrency | null;
  invalidPrice: string | null;
  invalidCurrency: string | null;
};
type NoteRead = { note: string | null; tooLong: boolean };

function readCopies(values: readonly string[], mapping: ImportColumnMapping): CopiesRead {
  const cell = mappedCell(values, mapping.copies)?.trim() ?? '';
  if (cell === '') return { quantity: null, invalid: null };
  if (/^\d+$/.test(cell)) {
    const quantity = Number(cell);
    if (quantity >= 1 && quantity <= MAX_COPIES) return { quantity, invalid: null };
  }
  return { quantity: null, invalid: cell };
}

function readPrice(values: readonly string[], mapping: ImportColumnMapping): PriceRead {
  const none = { pricePaid: null, currency: null, invalidPrice: null, invalidCurrency: null };
  const cell = mappedCell(values, mapping.totalPaid)?.trim() ?? '';
  if (cell === '') return none;
  const price = parseImportPrice(cell);
  if (price === null) return { ...none, invalidPrice: cell };
  // Only with a valid price: a filled Currency cell decides, else the price's own marker.
  const currencyCell = mappedCell(values, mapping.currency)?.trim() ?? '';
  if (currencyCell === '') {
    return { ...none, pricePaid: price.value, currency: price.currency };
  }
  const code = asCurrencyCode(currencyCell);
  if (code === null) return { ...none, invalidCurrency: currencyCell };
  return { ...none, pricePaid: price.value, currency: code };
}

function readNote(values: readonly string[], mapping: ImportColumnMapping): NoteRead {
  const cell = mappedCell(values, mapping.note);
  if (cell === null) return { note: null, tooLong: false };
  const unguarded = FORMULA_GUARD.test(cell) ? cell.slice(1) : cell;
  const note = cleanOwnershipNote(unguarded);
  if (note === '') return { note: null, tooLong: false };
  // Not imported and not cut (R33).
  if (note.length > NOTE_MAX_LENGTH) return { note: null, tooLong: true };
  return { note, tooLong: false };
}

export function rowDetails(values: readonly string[], mapping: ImportColumnMapping): ImportRowDetails {
  const { quantity } = readCopies(values, mapping);
  const { pricePaid, currency } = readPrice(values, mapping);
  const { note } = readNote(values, mapping);
  return { quantity, pricePaid, currency, note };
}

// In row order; within a row: copies, then price or currency, then note.
export function collectDetailWarnings(
  rows: readonly { line: number; values: readonly string[] }[],
  mapping: ImportColumnMapping,
): ImportPreviewWarning[] {
  if (!hasDetailColumns(mapping)) return [];
  const warnings: ImportPreviewWarning[] = [];
  for (const { line, values } of rows) {
    const copies = readCopies(values, mapping);
    if (copies.invalid !== null) {
      warnings.push({ line, code: 'copies_not_recognised', value: copies.invalid });
    }
    const price = readPrice(values, mapping);
    if (price.invalidPrice !== null) {
      warnings.push({ line, code: 'price_not_recognised', value: price.invalidPrice });
    } else if (price.invalidCurrency !== null) {
      warnings.push({ line, code: 'currency_not_recognised', value: price.invalidCurrency });
    }
    if (readNote(values, mapping).tooLong) {
      // The note's text stays out of the response.
      warnings.push({ line, code: 'note_too_long', value: '' });
    }
  }
  return warnings;
}
