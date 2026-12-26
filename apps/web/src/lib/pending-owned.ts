import { AUTH_TOKEN_STORAGE_KEY } from './auth-token';
import { currentAccountId } from './quick-add-recent-sets';
import { savedMissingCoins } from './saved-lists';

/**
 * Coins marked as owned on a want list, kept on this device until the server has them: one
 * localStorage entry per account and coin, so two tabs can't overwrite each other. An entry only
 * ever says "owned". It is held while its undo toast is open, then waiting, then sent; a sent one
 * stays to hide its coin on lists requested before the send. Nothing here throws or rejects.
 */

/** Bump when the stored shape changes; entries in another format are ignored. */
export const PENDING_OWNED_FORMAT = 1;
/** Followed by `${accountId}:${coinId}`. */
export const PENDING_OWNED_KEY_PREFIX = 'ccc-pending-owned:';
/** Coins the server no longer knows, until the user dismisses the notice. Same key ending. */
export const DROPPED_OWNED_KEY_PREFIX = 'ccc-dropped-owned:';
/** Followed by the tab id in `heldBy`. The browser frees the lock when the page goes. */
export const TAB_LOCK_PREFIX = 'ccc-pending-owned-tab:';
/** How long another tab's mark counts as held where the browser has no Web Locks. */
export const HOLD_LIMIT_WITHOUT_LOCKS_MS = 60_000;
export const SENT_MARK_KEEP_MS = 7 * 24 * 60 * 60 * 1000;

export interface OwnedMark {
  coinId: string;
  label: string;
  markedAt: number;
  /** The tab whose undo toast is open for this mark. */
  heldBy: string | null;
  /** When the server's confirmation arrived. */
  sentAt: number | null;
}

export interface DroppedCoin {
  coinId: string;
  label: string;
}

export type MarkResult = 'marked' | 'already' | 'failed';

// ---- Storage

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

function account(): string | null {
  try {
    return currentAccountId();
  } catch {
    return null;
  }
}

function keysWith(prefix: string): string[] {
  const store = storage();
  if (!store) return [];
  try {
    return Array.from({ length: store.length }, (_, index) => store.key(index)).filter(
      (key): key is string => key !== null && key.startsWith(prefix),
    );
  } catch {
    return [];
  }
}

function removeKey(key: string): void {
  try {
    storage()?.removeItem(key);
  } catch {
    // Storage blocked: there is nothing to remove.
  }
}

function write(key: string, entry: OwnedMark | DroppedCoin): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify({ v: PENDING_OWNED_FORMAT, ...entry }));
    return true;
  } catch {
    // Full or blocked. setItem changes nothing when it fails.
    return false;
  }
}

/** The entry's fields when it is in the current format and belongs to the coin in its key. */
function readFields(key: string, coinId: string): Record<string, unknown> | null {
  try {
    const raw = storage()?.getItem(key);
    if (!raw) return null;
    const entry: unknown = JSON.parse(raw);
    if (entry === null || typeof entry !== 'object') return null;
    const fields = entry as Record<string, unknown>;
    return fields.v === PENDING_OWNED_FORMAT && fields.coinId === coinId ? fields : null;
  } catch {
    return null;
  }
}

function markKey(accountId: string, coinId: string): string {
  return `${PENDING_OWNED_KEY_PREFIX}${accountId}:${coinId}`;
}

function droppedKey(accountId: string, coinId: string): string {
  return `${DROPPED_OWNED_KEY_PREFIX}${accountId}:${coinId}`;
}

function readMark(accountId: string, coinId: string): OwnedMark | null {
  const fields = readFields(markKey(accountId, coinId), coinId);
  if (!fields) return null;
  const { label, markedAt, heldBy = null, sentAt = null } = fields;
  if (typeof label !== 'string') return null;
  if (typeof markedAt !== 'number' || !Number.isFinite(markedAt)) return null;
  if (heldBy !== null && typeof heldBy !== 'string') return null;
  if (sentAt !== null && (typeof sentAt !== 'number' || !Number.isFinite(sentAt))) return null;
  return { coinId, label, markedAt, heldBy, sentAt };
}

// ---- Changes

const listeners = new Set<() => void>();
let version = 0;

function run(all: ReadonlySet<() => void>): void {
  for (const listener of [...all]) {
    try {
      listener();
    } catch {
      // One listener must not stop the others.
    }
  }
}

function changed(): void {
  version += 1;
  run(listeners);
}

function onStorage(event: StorageEvent): void {
  const { key } = event;
  if (
    key === null ||
    key === AUTH_TOKEN_STORAGE_KEY ||
    key.startsWith(PENDING_OWNED_KEY_PREFIX) ||
    key.startsWith(DROPPED_OWNED_KEY_PREFIX)
  ) {
    changed();
  }
}

export function subscribeMarks(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  holdTabLock();
  if (listeners.size === 0) {
    window.addEventListener('storage', onStorage);
    // Changes from other tabs went unnoticed while nobody was listening.
    version += 1;
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) window.removeEventListener('storage', onStorage);
  };
}

/** Changes whenever the stored marks may have changed. */
export function marksVersion(): number {
  return version;
}

// ---- Holds

let tabId: string | null = null;
let tabLockRequested = false;
/** The marks this tab holds, by key. Decides for its own marks, whatever their entries say. */
const held = new Map<string, { accountId: string; coinId: string }>();

function ownTabId(): string {
  // Not crypto.randomUUID(): it is missing on plain http.
  tabId ??= `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  return tabId;
}

/** undefined on plain http and in old browsers. */
function webLocks(): LockManager | undefined {
  try {
    return typeof navigator === 'undefined'
      ? undefined
      : (navigator.locks as LockManager | undefined);
  } catch {
    return undefined;
  }
}

/** Takes this page's lock and never gives it back: it tells other tabs that the page is alive. */
function holdTabLock(): void {
  const locks = webLocks();
  if (!locks || tabLockRequested) return;
  tabLockRequested = true;
  try {
    locks.request(TAB_LOCK_PREFIX + ownTabId(), () => new Promise<void>(() => {})).catch(() => {});
  } catch {
    // Without the lock, other tabs may send a held mark early.
  }
}

/** The names of the locks taken now; null where the browser can't tell. */
async function lockNames(): Promise<ReadonlySet<string> | null> {
  try {
    const locks = webLocks();
    if (!locks) return null;
    const { held: taken = [], pending = [] } = await locks.query();
    return new Set([...taken, ...pending].flatMap(({ name }) => (name ? [name] : [])));
  } catch {
    return null;
  }
}

// ---- Marks

/**
 * Writes a mark held by this tab. 'already': a waiting mark exists and is left as it is.
 * 'failed': not the signed-in account, or the entry couldn't be written.
 */
export function markOwned(accountId: string | null, coinId: string, label: string): MarkResult {
  if (accountId === null || account() !== accountId) return 'failed';
  if (readMark(accountId, coinId)?.sentAt === null) return 'already';
  holdTabLock();
  const key = markKey(accountId, coinId);
  const mark = { coinId, label, markedAt: Date.now(), heldBy: ownTabId(), sentAt: null };
  if (!write(key, mark)) return 'failed';
  held.set(key, { accountId, coinId });
  changed();
  return 'marked';
}

/** Deletes the entry if this tab holds it. */
export function undoMark(accountId: string, coinId: string): void {
  const key = markKey(accountId, coinId);
  if (!held.delete(key)) return;
  // Another tab may have sent it: without Web Locks a hold has a time limit.
  if (readMark(accountId, coinId)?.heldBy === ownTabId()) removeKey(key);
  changed();
}

/** The toast closed: the mark may be sent. */
export function releaseMark(accountId: string, coinId: string): void {
  const key = markKey(accountId, coinId);
  if (!held.delete(key)) return;
  const mark = readMark(accountId, coinId);
  if (mark?.heldBy === ownTabId()) write(key, { ...mark, heldBy: null });
  changed();
}

/** Waiting (also held) and sent marks, oldest first. */
export function readMarks(accountId: string | null): OwnedMark[] {
  if (!accountId) return [];
  const prefix = markKey(accountId, '');
  return keysWith(prefix)
    .flatMap((key) => readMark(accountId, key.slice(prefix.length)) ?? [])
    .sort((a, b) => a.markedAt - b.markedAt || (a.coinId < b.coinId ? -1 : 1));
}

/** Marks the server doesn't have yet, also held ones, oldest first. */
export function waitingMarks(accountId: string | null): OwnedMark[] {
  return readMarks(accountId).filter((mark) => mark.sentAt === null);
}

/** Waiting marks no open page holds, oldest first. */
export async function sendableMarks(accountId: string): Promise<OwnedMark[]> {
  const foreign = new Map(
    waitingMarks(accountId)
      .filter((mark) => mark.heldBy !== null && mark.heldBy !== tabId)
      .map((mark) => [mark.coinId, mark.heldBy]),
  );
  const locks = foreign.size > 0 ? await lockNames() : null;
  // Read again: marks may have changed during the wait.
  return waitingMarks(accountId).filter(({ coinId, heldBy, markedAt }) => {
    if (heldBy === null) return true;
    if (heldBy === tabId) return !held.has(markKey(accountId, coinId));
    // Held since the locks were read, so they say nothing about it.
    if (foreign.get(coinId) !== heldBy) return false;
    if (locks) return !locks.has(TAB_LOCK_PREFIX + heldBy);
    const age = Date.now() - markedAt;
    return age < 0 || age >= HOLD_LIMIT_WITHOUT_LOCKS_MS;
  });
}

/** Records that the server has the coins. */
export function confirmMarks(accountId: string, coinIds: readonly string[], sentAt: number): void {
  for (const coinId of coinIds) {
    const mark = readMark(accountId, coinId);
    if (!mark) continue;
    const key = markKey(accountId, coinId);
    held.delete(key);
    const sent = { ...mark, heldBy: null, sentAt };
    if (write(key, sent)) continue;
    // Without room the entry goes: better a coin that shows again for a moment than one that is
    // sent forever.
    removeKey(key);
    write(key, sent);
  }
  changed();
}

/** Removes the mark and adds the coin to the dropped notice. */
export function dropMark(accountId: string, coinId: string): void {
  const mark = readMark(accountId, coinId);
  if (!mark) return;
  const key = markKey(accountId, coinId);
  const dropped = { coinId, label: mark.label };
  const noted = write(droppedKey(accountId, coinId), dropped);
  held.delete(key);
  removeKey(key);
  if (!noted) write(droppedKey(accountId, coinId), dropped);
  changed();
}

export function readDropped(accountId: string | null): DroppedCoin[] {
  if (!accountId) return [];
  const prefix = droppedKey(accountId, '');
  return keysWith(prefix)
    .flatMap((key) => {
      const coinId = key.slice(prefix.length);
      const label = readFields(key, coinId)?.label;
      return typeof label === 'string' ? [{ coinId, label }] : [];
    })
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function dismissDropped(accountId: string, coinIds: readonly string[]): void {
  for (const coinId of coinIds) removeKey(droppedKey(accountId, coinId));
  changed();
}

/** Removes every mark and dropped coin of the account, in any format. */
export function clearMarks(accountId: string | null): void {
  if (!accountId) return;
  for (const prefix of [markKey(accountId, ''), droppedKey(accountId, '')]) {
    for (const key of keysWith(prefix)) {
      held.delete(key);
      removeKey(key);
    }
  }
  changed();
}

/** Removes old sent marks, unless a saved list from before the send still needs one. */
export function pruneSentMarks(accountId: string | null): void {
  if (!accountId) return;
  const now = Date.now();
  const old = readMarks(accountId).flatMap(({ coinId, sentAt }) =>
    sentAt !== null && now - sentAt > SENT_MARK_KEEP_MS ? [{ coinId, sentAt }] : [],
  );
  if (old.length === 0) return;
  const copies = savedMissingCoins(accountId);
  for (const { coinId, sentAt } of old) {
    const needed = copies.some((copy) => copy.requestedAt <= sentAt && copy.coinIds.has(coinId));
    if (!needed) removeKey(markKey(accountId, coinId));
  }
  changed();
}

// ---- Closing open toasts (sign-out)

const closeListeners = new Set<() => void>();

/** Runs the onCloseMarks listeners, then releases anything this tab still holds. */
export function closeOpenMarks(): void {
  run(closeListeners);
  for (const { accountId, coinId } of [...held.values()]) releaseMark(accountId, coinId);
}

export function onCloseMarks(listener: () => void): () => void {
  closeListeners.add(listener);
  return () => {
    closeListeners.delete(listener);
  };
}
