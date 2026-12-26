import type { CanonicalSetSummary, UserSetListItem } from '@coin-collector/shared';
import { hasNoCountedCoins } from '@/lib/not-counted';

// Pure helpers for the My sets page (/dashboard): sorting, the closest-to-complete set,
// popular checklists for the empty state, and where a set was cloned from.

export type MySetsSort = 'closest' | 'recent' | 'name' | 'most-missing';

export const MY_SETS_SORTS: readonly MySetsSort[] = ['closest', 'recent', 'name', 'most-missing'];

export const DEFAULT_MY_SETS_SORT: MySetsSort = 'closest';

function compareIds(a: { id: string }, b: { id: string }): number {
  if (a.id === b.id) return 0;
  return a.id < b.id ? -1 : 1;
}

// Name, then id, so every sort is deterministic.
function compareNames(a: { id: string; name: string }, b: { id: string; name: string }): number {
  return a.name.localeCompare(b.name, 'en') || compareIds(a, b);
}

// 0: incomplete with coins, 1: complete, 2: no coins, or none that count.
function closestGroup(set: UserSetListItem): 0 | 1 | 2 {
  if (set.totalCount === 0) return 2;
  return set.ownedCount === set.totalCount ? 1 : 0;
}

function compareClosest(a: UserSetListItem, b: UserSetListItem): number {
  const groupA = closestGroup(a);
  const groupB = closestGroup(b);
  if (groupA !== groupB) return groupA - groupB;
  if (groupA === 0) {
    // Ratio descending without division: a.owned / a.total vs b.owned / b.total.
    const byRatio = b.ownedCount * a.totalCount - a.ownedCount * b.totalCount;
    if (byRatio !== 0) return byRatio;
  }
  return compareNames(a, b);
}

// The JSON response carries updatedAt as an ISO string at runtime, so read it through Date.
function updatedTime(set: UserSetListItem): number {
  return new Date(set.updatedAt).getTime();
}

function compareRecent(a: UserSetListItem, b: UserSetListItem): number {
  return updatedTime(b) - updatedTime(a) || compareNames(a, b);
}

function compareMostMissing(a: UserSetListItem, b: UserSetListItem): number {
  const missingA = a.totalCount - a.ownedCount;
  const missingB = b.totalCount - b.ownedCount;
  return missingB - missingA || compareNames(a, b);
}

const COMPARATORS: Record<MySetsSort, (a: UserSetListItem, b: UserSetListItem) => number> = {
  closest: compareClosest,
  recent: compareRecent,
  name: compareNames,
  'most-missing': compareMostMissing,
};

/** A new array of the sets in the given order; the input is left untouched. */
export function sortMySets(sets: readonly UserSetListItem[], sort: MySetsSort): UserSetListItem[] {
  return [...sets].sort(COMPARATORS[sort]);
}

/** The incomplete set (with at least one coin) nearest to complete, or null when there is none. */
export function getClosestToComplete(sets: readonly UserSetListItem[]): UserSetListItem | null {
  const [first] = sortMySets(sets, 'closest');
  return first && closestGroup(first) === 0 ? first : null;
}

/** The checklists with the most coins (ties by name, then id), at most `limit`. */
export function getPopularChecklists(
  checklists: readonly CanonicalSetSummary[],
  limit = 3,
): CanonicalSetSummary[] {
  return [...checklists]
    .sort((a, b) => b.coinCount - a.coinCount || compareNames(a, b))
    .slice(0, limit);
}

/** Where a set came from: a curated checklist, another collector's set, or neither. */
export function getSetSourceKind(
  set: Pick<UserSetListItem, 'clonedFromCanonicalId' | 'clonedFromUserSetId'>,
): 'curated' | 'collector' | null {
  if (set.clonedFromCanonicalId) return 'curated';
  if (set.clonedFromUserSetId) return 'collector';
  return null;
}

export type MySetStatus = 'in-progress' | 'complete' | 'empty' | 'not-counted';

/** 'not-counted' has no chip: such a set shows under `all` only. */
export type MySetsFilter = 'all' | Exclude<MySetStatus, 'not-counted'>;

/** The status chips, in display order. */
export const MY_SETS_FILTERS: readonly MySetsFilter[] = ['all', 'in-progress', 'complete', 'empty'];

/**
 * Empty when the set has no coins, not-counted when it has coins but none counts, complete when
 * every counted coin is owned, otherwise in progress.
 */
export function getMySetStatus(
  set: Pick<UserSetListItem, 'ownedCount' | 'totalCount' | 'notCountedCount'>,
): MySetStatus {
  if (hasNoCountedCoins(set)) return 'not-counted';
  if (set.totalCount === 0) return 'empty';
  return set.ownedCount >= set.totalCount ? 'complete' : 'in-progress';
}

/** How many sets each chip would show: `all` plus one count per status. */
export function countMySetsByStatus(sets: readonly UserSetListItem[]): Record<MySetsFilter, number> {
  const counts: Record<MySetsFilter, number> = { all: sets.length, 'in-progress': 0, complete: 0, empty: 0 };
  for (const set of sets) {
    const status = getMySetStatus(set);
    if (status !== 'not-counted') counts[status] += 1;
  }
  return counts;
}

// Case- and diacritic-insensitive form: "Colección" and "coleccion" both become "coleccion".
function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * The sets with the given status (`all` keeps every set) whose name contains the trimmed query,
 * ignoring case and diacritics. A blank query keeps all. A new array in input order.
 */
export function filterMySets(
  sets: readonly UserSetListItem[],
  filter: MySetsFilter,
  query: string,
  nameOf: (set: UserSetListItem) => string = (set) => set.name,
): UserSetListItem[] {
  const needle = normalizeForSearch(query.trim());
  return sets.filter(
    (set) =>
      (filter === 'all' || getMySetStatus(set) === filter) &&
      (needle === '' || normalizeForSearch(nameOf(set)).includes(needle)),
  );
}
