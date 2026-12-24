import type { UserSetListItem } from '@coin-collector/shared';
import { getStoredToken } from './auth-token';

/** R18: the sets a user opened lately, per account on this device: `{ [accountId]: setId[] }`. */
export const RECENT_SETS_STORAGE_KEY = 'ccc-quick-add-recent-sets';
/** Recent sets shown in the One coin tab. */
export const RECENT_SETS_LIMIT = 2;
// Kept per account, newest first, so deleted or completed sets can be skipped.
const RECENT_SETS_KEPT = 10;

type StoredRecentSets = Record<string, string[]>;

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function readAll(): StoredRecentSets {
  const store = storage();
  if (!store) return {};
  try {
    const parsed: unknown = JSON.parse(store.getItem(RECENT_SETS_STORAGE_KEY) ?? '{}');
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: StoredRecentSets = {};
    for (const [account, ids] of Object.entries(parsed as Record<string, unknown>)) {
      if (Array.isArray(ids))
        result[account] = ids.filter((id): id is string => typeof id === 'string');
    }
    return result;
  } catch {
    return {};
  }
}

function writeAll(value: StoredRecentSets): void {
  const store = storage();
  if (!store) return;
  try {
    if (Object.keys(value).length === 0) store.removeItem(RECENT_SETS_STORAGE_KEY);
    else store.setItem(RECENT_SETS_STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Storage full or blocked: recent sets are a convenience only.
  }
}

/** The signed-in account's id, read from the stored access token's `sub` (no request). */
export function currentAccountId(): string | null {
  const token = getStoredToken();
  if (!token) return null;
  const payload = token.split('.')[1];
  if (!payload) return null;
  try {
    const base64 = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const parsed: unknown = JSON.parse(atob(padded));
    if (parsed !== null && typeof parsed === 'object' && 'sub' in parsed) {
      const { sub } = parsed as { sub: unknown };
      return typeof sub === 'string' && sub !== '' ? sub : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function recordRecentSet(accountId: string | null, setId: string): void {
  if (!accountId) return;
  const all = readAll();
  const ids = [setId, ...(all[accountId] ?? []).filter((id) => id !== setId)].slice(
    0,
    RECENT_SETS_KEPT,
  );
  writeAll({ ...all, [accountId]: ids });
}

export function readRecentSets(accountId: string | null): string[] {
  if (!accountId) return [];
  return readAll()[accountId] ?? [];
}

/** Removes only this account's list (sign-out, account deletion). */
export function clearRecentSets(accountId: string | null): void {
  if (!accountId) return;
  const all = readAll();
  if (!(accountId in all)) return;
  writeAll(Object.fromEntries(Object.entries(all).filter(([account]) => account !== accountId)));
}

/**
 * At most RECENT_SETS_LIMIT of the caller's sets in the stored order, leaving out deleted, empty
 * and complete sets (minimum grade ignored).
 */
export function pickRecentSets(
  ids: readonly string[],
  sets: readonly UserSetListItem[] | undefined,
): UserSetListItem[] {
  if (!sets || ids.length === 0) return [];
  const byId = new Map(sets.map((set) => [set.id, set]));
  const picked: UserSetListItem[] = [];
  for (const id of ids) {
    const set = byId.get(id);
    if (!set || set.totalCount === 0 || set.ownedCount >= set.totalCount) continue;
    picked.push(set);
    if (picked.length === RECENT_SETS_LIMIT) break;
  }
  return picked;
}
