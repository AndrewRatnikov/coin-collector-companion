import { COIN_GRADES, NO_COIN_PHOTOS } from '@coin-collector/shared';
import type {
  CatalogCoin,
  CoinGrade,
  GapSlot,
  GapViewResponse,
  UpgradeWant,
  WantCoin,
  WantListResponse,
} from '@coin-collector/shared';
import { isCounted } from './not-counted';
import { currentAccountId } from './quick-add-recent-sets';

/**
 * The want lists kept on this device for reading offline: one localStorage entry per account and
 * list, so a damaged entry can't take the others with it. Nothing here throws: storage that is
 * full, blocked or damaged only means there is no saved copy.
 */

/** Bump when the stored shape changes; copies in another format are ignored. */
export const SAVED_LIST_FORMAT = 2;
/** Followed by `${accountId}:all` or `${accountId}:${setId}`. */
export const SAVED_LIST_KEY_PREFIX = 'ccc-saved-list:';
/** Sets kept per account, by last opened. The combined list isn't counted. */
export const SAVED_SETS_LIMIT = 20;
export const WANT_LIST_PATH = '/want-list';

const ALL_SETS = 'all';

export interface SaveResult {
  saved: boolean;
  /** Ids of the sets removed to stay within SAVED_SETS_LIMIT. */
  evicted: string[];
}

export interface SavedCopy<T> {
  data: T;
  savedAt: number;
  openedAt: number;
  /** When the request for it started; 0 for a copy saved without it. */
  requestedAt: number;
}

export interface SetListData {
  name: string;
  gaps: GapViewResponse;
}

export interface SavedListEntry {
  path: string;
  setId: string | null;
  name: string | null;
  savedAt: number;
}

export function setListPath(setId: string): string {
  return `/sets/${setId}/missing`;
}

// ---- What is stored: only the fields the list pages and their CSV use (localStorage is ~5 MB).

type SavedCoin = Pick<
  CatalogCoin,
  | 'id'
  | 'country'
  | 'denomination'
  | 'year'
  | 'mintMark'
  | 'variety'
  | 'name'
  | 'mintage'
  | 'isKeyDate'
>;

function slimCoin(coin: CatalogCoin): SavedCoin {
  const { id, country, denomination, year, mintMark, variety, name, mintage, isKeyDate } = coin;
  return { id, country, denomination, year, mintMark, variety, name, mintage, isKeyDate };
}

function slimWant({ coin, sets }: WantCoin) {
  return { coin: slimCoin(coin), sets: sets.map(({ id, name }) => ({ id, name })) };
}

function slimWantList({ setCount, missing, upgrades }: WantListResponse) {
  return {
    setCount,
    missing: missing.map(slimWant),
    upgrades: upgrades.map((want) => ({
      ...slimWant(want),
      grade: want.grade,
      targetGrade: want.targetGrade,
    })),
  };
}

function slimSetList({ name, gaps }: SetListData) {
  const { setId, ownedCount, totalCount, completionPercent, minGrade, upgradeCount, notCountedCount } = gaps;
  return {
    name,
    gaps: {
      setId,
      ownedCount,
      totalCount,
      completionPercent,
      minGrade,
      upgradeCount,
      // Tells a set in which no coin counts from a complete one; those slots aren't stored.
      notCountedCount,
      slots: gaps.slots
        .filter((slot) => isCounted(slot) && (!slot.owned || slot.needsUpgrade))
        .map(({ id, position, coin, owned, grade, needsUpgrade }) => ({
          id,
          position,
          coin: slimCoin(coin),
          owned,
          grade,
          needsUpgrade,
        })),
    },
  };
}

// ---- Reading back. Every field is checked; a wrong one throws, which readEntry turns into null.

type Fields = Record<string, unknown>;

function damaged(): never {
  throw new Error('Damaged saved list');
}

function fields(value: unknown): Fields {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) damaged();
  return value as Fields;
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : damaged();
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : damaged();
}

function num(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : damaged();
}

function flag(value: unknown): boolean {
  return typeof value === 'boolean' ? value : damaged();
}

function gradeOf(value: unknown): CoinGrade {
  return COIN_GRADES.find((grade) => grade === value) ?? damaged();
}

function gradeOrNull(value: unknown): CoinGrade | null {
  return value === null ? null : gradeOf(value);
}

function parseCoin(value: unknown): CatalogCoin {
  const coin = fields(value);
  return {
    ...NO_COIN_PHOTOS,
    id: text(coin.id),
    country: text(coin.country),
    denomination: text(coin.denomination),
    year: num(coin.year),
    mintMark: text(coin.mintMark),
    variety: text(coin.variety),
    name: text(coin.name),
    mintage: coin.mintage === null ? null : num(coin.mintage),
    isKeyDate: flag(coin.isKeyDate),
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

function parseWant(value: unknown): WantCoin {
  const want = fields(value);
  return {
    coin: parseCoin(want.coin),
    sets: list(want.sets).map((item) => {
      const set = fields(item);
      return { id: text(set.id), name: text(set.name) };
    }),
  };
}

function parseUpgrade(value: unknown): UpgradeWant {
  const want = fields(value);
  return {
    ...parseWant(want),
    grade: gradeOrNull(want.grade),
    targetGrade: gradeOf(want.targetGrade),
  };
}

function parseWantList(value: unknown): WantListResponse {
  const data = fields(value);
  return {
    setCount: num(data.setCount),
    missing: list(data.missing).map(parseWant),
    upgrades: list(data.upgrades).map(parseUpgrade),
  };
}

function parseSlot(value: unknown): GapSlot {
  const slot = fields(value);
  return {
    id: text(slot.id),
    position: num(slot.position),
    coin: parseCoin(slot.coin),
    owned: flag(slot.owned),
    grade: gradeOrNull(slot.grade),
    ...(slot.needsUpgrade === undefined ? {} : { needsUpgrade: flag(slot.needsUpgrade) }),
  };
}

function parseSetList(value: unknown): SetListData {
  const data = fields(value);
  const gaps = fields(data.gaps);
  return {
    name: text(data.name),
    gaps: {
      setId: text(gaps.setId),
      ownedCount: num(gaps.ownedCount),
      totalCount: num(gaps.totalCount),
      completionPercent: num(gaps.completionPercent),
      minGrade: gradeOrNull(gaps.minGrade),
      ...(gaps.upgradeCount === undefined ? {} : { upgradeCount: num(gaps.upgradeCount) }),
      ...(gaps.notCountedCount === undefined ? {} : { notCountedCount: num(gaps.notCountedCount) }),
      slots: list(gaps.slots).map(parseSlot),
    },
  };
}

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

function accountPrefix(accountId: string): string {
  return `${SAVED_LIST_KEY_PREFIX}${accountId}:`;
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

function writeEntry(key: string, entry: Fields): boolean {
  const store = storage();
  if (!store) return false;
  try {
    store.setItem(key, JSON.stringify(entry));
    return true;
  } catch {
    // Full or blocked. setItem changes nothing when it fails, so the previous copy stays.
    return false;
  }
}

/** The entry in the current format, with its `data` not checked yet. */
function readRaw(key: string): SavedCopy<unknown> | null {
  try {
    const raw = storage()?.getItem(key);
    if (!raw) return null;
    const entry = fields(JSON.parse(raw));
    if (entry.v !== SAVED_LIST_FORMAT) return null;
    return {
      savedAt: num(entry.savedAt),
      openedAt: num(entry.openedAt),
      // Added without a new format, which would have deleted everyone's saved lists.
      requestedAt: entry.requestedAt === undefined ? 0 : num(entry.requestedAt),
      data: entry.data,
    };
  } catch {
    return null;
  }
}

function readEntry<T>(key: string, parse: (value: unknown) => T): SavedCopy<T> | null {
  const entry = readRaw(key);
  if (!entry) return null;
  try {
    return { ...entry, data: parse(entry.data) };
  } catch {
    return null;
  }
}

/** Removes the sets of one account beyond the limit, never the one just written. */
function evictSets(prefix: string, writtenSetId: string): string[] {
  const others = keysWith(prefix)
    .map((key) => ({ key, setId: key.slice(prefix.length) }))
    .filter(({ setId }) => setId !== ALL_SETS && setId !== writtenSetId);
  if (others.length < SAVED_SETS_LIMIT) return [];
  // An unreadable entry counts as never opened, so it goes first.
  const evicted = others
    .map((entry) => ({ ...entry, openedAt: readRaw(entry.key)?.openedAt ?? 0 }))
    .sort((a, b) => b.openedAt - a.openedAt)
    .slice(SAVED_SETS_LIMIT - 1);
  for (const { key } of evicted) removeKey(key);
  return evicted.map(({ setId }) => setId);
}

export function saveWantList(
  data: WantListResponse,
  savedAt: number,
  requestedAt = 0,
): SaveResult {
  const accountId = account();
  if (!accountId) return { saved: false, evicted: [] };
  const saved = writeEntry(accountPrefix(accountId) + ALL_SETS, {
    v: SAVED_LIST_FORMAT,
    savedAt,
    openedAt: Date.now(),
    requestedAt,
    data: slimWantList(data),
  });
  return { saved, evicted: [] };
}

export function readWantList(): SavedCopy<WantListResponse> | null {
  const accountId = account();
  return accountId ? readEntry(accountPrefix(accountId) + ALL_SETS, parseWantList) : null;
}

export function saveSetList(
  setId: string,
  data: SetListData,
  savedAt: number,
  requestedAt = 0,
): SaveResult {
  const accountId = account();
  if (!accountId) return { saved: false, evicted: [] };
  const prefix = accountPrefix(accountId);
  const saved = writeEntry(prefix + setId, {
    v: SAVED_LIST_FORMAT,
    savedAt,
    openedAt: Date.now(),
    requestedAt,
    data: slimSetList(data),
  });
  return { saved, evicted: saved ? evictSets(prefix, setId) : [] };
}

export function readSetList(setId: string): SavedCopy<SetListData> | null {
  const accountId = account();
  return accountId ? readEntry(accountPrefix(accountId) + setId, parseSetList) : null;
}

/** Records that a saved list was opened now; null is the combined list. */
export function markListOpened(setId: string | null): void {
  const accountId = account();
  if (!accountId) return;
  const key = accountPrefix(accountId) + (setId ?? ALL_SETS);
  const entry = readRaw(key);
  if (entry) writeEntry(key, { v: SAVED_LIST_FORMAT, ...entry, openedAt: Date.now() });
}

/** Removes the current account's copy of one set. */
export function removeSetList(setId: string): void {
  const accountId = account();
  if (accountId) removeKey(accountPrefix(accountId) + setId);
}

/** The current account's readable copies: the combined list, then sets by last opened. */
export function listSavedLists(): SavedListEntry[] {
  const accountId = account();
  if (!accountId) return [];
  const prefix = accountPrefix(accountId);
  const all = readWantList();
  const sets = keysWith(prefix)
    .map((key) => key.slice(prefix.length))
    .filter((setId) => setId !== ALL_SETS)
    .flatMap((setId) => {
      const copy = readSetList(setId);
      return copy ? [{ setId, copy }] : [];
    })
    .sort((a, b) => b.copy.openedAt - a.copy.openedAt);
  return [
    ...(all ? [{ path: WANT_LIST_PATH, setId: null, name: null, savedAt: all.savedAt }] : []),
    ...sets.map(({ setId, copy }) => ({
      path: setListPath(setId),
      setId,
      name: copy.data.name,
      savedAt: copy.savedAt,
    })),
  ];
}

/** The coins each readable copy of the account lists as missing, and when that copy was requested. */
export function savedMissingCoins(
  accountId: string,
): { requestedAt: number; coinIds: ReadonlySet<string> }[] {
  const prefix = accountPrefix(accountId);
  return keysWith(prefix).flatMap((key) => {
    if (key === prefix + ALL_SETS) {
      const copy = readEntry(key, parseWantList);
      if (!copy) return [];
      const coinIds = new Set(copy.data.missing.map((want) => want.coin.id));
      return [{ requestedAt: copy.requestedAt, coinIds }];
    }
    const copy = readEntry(key, parseSetList);
    if (!copy) return [];
    const missing = copy.data.gaps.slots.filter((slot) => !slot.owned);
    return [{ requestedAt: copy.requestedAt, coinIds: new Set(missing.map((slot) => slot.coin.id)) }];
  });
}

/** Page paths of every account's readable copies: the pages worth keeping for offline use. */
export function savedListPaths(): string[] {
  const paths = keysWith(SAVED_LIST_KEY_PREFIX).flatMap((key) => {
    const scope = key.slice(key.indexOf(':', SAVED_LIST_KEY_PREFIX.length) + 1);
    if (scope === ALL_SETS) return readEntry(key, parseWantList) ? [WANT_LIST_PATH] : [];
    return readEntry(key, parseSetList) ? [setListPath(scope)] : [];
  });
  return [...new Set(paths)];
}

/** Removes every copy of one account (sign-out, deletion, rejected session). */
export function clearSavedLists(accountId: string | null): void {
  if (!accountId) return;
  for (const key of keysWith(accountPrefix(accountId))) removeKey(key);
}

export function formatSavedAt(savedAt: number, locale: string): string {
  return new Date(savedAt).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' });
}
