import { isImportSource, type ImportSource } from '@coin-collector/shared';
import type { MessageKey } from '@/lib/i18n/locales/en';

/** R2: the import source each account used last on this device: `{ [accountId]: ImportSource }`.
 *  Holds nothing private, so only an explicit Log out clears it (a forced sign-out leaves it). */
export const IMPORT_SOURCE_STORAGE_KEY = 'ccc-import-source';

export const IMPORT_SOURCE_LABEL_KEYS: Record<ImportSource, MessageKey> = {
  spreadsheet: 'import.source.spreadsheet',
  openNumismat: 'import.source.openNumismat',
  colnect: 'import.source.colnect',
  ucoin: 'import.source.ucoin',
};

const DEFAULT_SOURCE: ImportSource = 'spreadsheet';

type StoredImportSources = Record<string, ImportSource>;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readAll(): StoredImportSources {
  const store = storage();
  if (!store) return {};
  try {
    const parsed: unknown = JSON.parse(store.getItem(IMPORT_SOURCE_STORAGE_KEY) ?? '{}');
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: StoredImportSources = {};
    for (const [account, source] of Object.entries(parsed as Record<string, unknown>)) {
      if (isImportSource(source)) result[account] = source;
    }
    return result;
  } catch {
    return {};
  }
}

function writeAll(value: StoredImportSources): void {
  const store = storage();
  if (!store) return;
  try {
    if (Object.keys(value).length === 0) store.removeItem(IMPORT_SOURCE_STORAGE_KEY);
    else store.setItem(IMPORT_SOURCE_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: the remembered source is a convenience only.
  }
}

/** The account's last source; 'spreadsheet' when there is none or it can't be read. Never throws. */
export function readImportSource(accountId: string | null): ImportSource {
  if (!accountId) return DEFAULT_SOURCE;
  return readAll()[accountId] ?? DEFAULT_SOURCE;
}

export function saveImportSource(accountId: string | null, source: ImportSource): void {
  if (!accountId) return;
  writeAll({ ...readAll(), [accountId]: source });
}

/** Removes only this account's entry (the key goes when no account is left). */
export function clearImportSource(accountId: string | null): void {
  if (!accountId) return;
  const all = readAll();
  if (!(accountId in all)) return;
  writeAll(Object.fromEntries(Object.entries(all).filter(([account]) => account !== accountId)));
}
