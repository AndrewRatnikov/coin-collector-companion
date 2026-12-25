import {
  IMPORT_FIELDS,
  isImportSource,
  type ImportColumnMapping,
  type ImportField,
  type ImportSource,
} from '@coin-collector/shared';
import { CsvImportError } from './csv-parser';

// Pure header -> field mapping for the collection import.

export const HEADER_SYNONYMS: Record<ImportField, readonly string[]> = {
  year: ['year', 'yr', 'date', 'year minted'],
  country: ['country', 'nation', 'issuer', 'issuing country'],
  denomination: ['denomination', 'denom', 'face value', 'value', 'nominal'],
  mintMark: ['mint mark', 'mintmark', 'mint', 'mm'],
  variety: ['variety', 'variant', 'var'],
  combined: ['coin', 'description', 'title', 'name', 'item'],
  grade: ['grade', 'condition', 'estado', 'conservacion'],
  // R32. "Price" and "Moneda" alone stay unmapped ("moneda" also means coin).
  copies: ['quantity', 'qty', 'copies', 'count', 'cantidad', 'ejemplares'],
  totalPaid: [
    'price paid',
    'total paid',
    'paid',
    'cost',
    'purchase price',
    'precio pagado',
    'total pagado',
    'coste',
  ],
  currency: ['currency', 'moneda de pago', 'divisa'],
  note: ['notes', 'note', 'comments', 'notas', 'nota', 'comentarios'],
};

// Case- and accent-insensitive: "Conservación" and "CONSERVACION" both become "conservacion".
function normalizeHeader(header: string): string {
  return header
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_\-.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type SourceHeaderPresets = Record<ImportSource, Partial<Record<ImportField, readonly string[]>>>;

// Header names another app writes in its export, tried before the synonyms for that source only.
// Every list stays empty until a real export file from that app is checked into the repo
// (growth backlog 7.1, 7.5): never write another app's column names from memory.
export const SOURCE_HEADER_PRESETS: SourceHeaderPresets = {
  spreadsheet: {},
  openNumismat: {},
  colnect: {},
  ucoin: {},
};

// The preview's optional `source`: missing, empty, unknown or wrong-case values become 'spreadsheet'.
export function importSourceOf(raw: string | undefined): ImportSource {
  return isImportSource(raw) ? raw : 'spreadsheet';
}

export function suggestMapping(
  headers: string[],
  source: ImportSource = 'spreadsheet',
  presets: SourceHeaderPresets = SOURCE_HEADER_PRESETS,
): ImportColumnMapping {
  const mapping: ImportColumnMapping = {};
  const usedColumns = new Set<number>();
  const normalized = headers.map(normalizeHeader);

  // First pass: the source's own header names.
  const preset = presets[source] ?? {};
  normalized.forEach((header, index) => {
    const field = IMPORT_FIELDS.find(
      (candidate) =>
        mapping[candidate] === undefined &&
        (preset[candidate] ?? []).some((name) => normalizeHeader(name) === header),
    );
    if (field !== undefined) {
      mapping[field] = index;
      usedColumns.add(index);
    }
  });

  // Second pass: the synonyms, over the columns and fields still free.
  normalized.forEach((header, index) => {
    if (usedColumns.has(index)) {
      return;
    }
    const field = IMPORT_FIELDS.find(
      (candidate) =>
        mapping[candidate] === undefined && HEADER_SYNONYMS[candidate].includes(header),
    );
    if (field !== undefined) {
      mapping[field] = index;
      usedColumns.add(index);
    }
  });
  return mapping;
}

function isImportField(key: string): key is ImportField {
  return (IMPORT_FIELDS as readonly string[]).includes(key);
}

export function parseMappingField(
  raw: string | undefined,
  columnCount: number,
): ImportColumnMapping | null {
  if (raw === undefined || raw === '') {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new CsvImportError('IMPORT_INVALID_MAPPING');
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new CsvImportError('IMPORT_INVALID_MAPPING');
  }

  const mapping: ImportColumnMapping = {};
  const used = new Set<number>();
  for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
    if (!isImportField(key)) {
      throw new CsvImportError('IMPORT_INVALID_MAPPING');
    }
    if (value === null) {
      continue;
    }
    if (
      typeof value !== 'number' ||
      !Number.isInteger(value) ||
      value < 0 ||
      value >= columnCount
    ) {
      throw new CsvImportError('IMPORT_INVALID_MAPPING');
    }
    if (used.has(value)) {
      throw new CsvImportError('IMPORT_INVALID_MAPPING');
    }
    used.add(value);
    mapping[key] = value;
  }
  return mapping;
}
