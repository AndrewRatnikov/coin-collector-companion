import type { CanonicalSetSummary } from '@coin-collector/shared';
import type { Locale } from '@/lib/i18n/types';

// Pure helpers for the checklists page (/sets/canonical): size bands, chip counts, the name
// search and the sorts. All of it runs in the browser over the server-rendered list.

export type CanonicalSizeBand = 'small' | 'medium' | 'large';

export type CanonicalSetsFilter = 'all' | CanonicalSizeBand;

export const CANONICAL_SETS_FILTERS: readonly CanonicalSetsFilter[] = ['all', 'small', 'medium', 'large'];

export type CanonicalSetsSort = 'name' | 'most-coins' | 'fewest-coins';

export const CANONICAL_SETS_SORTS: readonly CanonicalSetsSort[] = ['name', 'most-coins', 'fewest-coins'];

export const DEFAULT_CANONICAL_SETS_SORT: CanonicalSetsSort = 'name';

const SMALL_MAX = 25;
const MEDIUM_MAX = 100;

/** small: coinCount <= 25; medium: 26..100; large: > 100. */
export function getCanonicalSizeBand(coinCount: number): CanonicalSizeBand {
  if (coinCount <= SMALL_MAX) return 'small';
  if (coinCount <= MEDIUM_MAX) return 'medium';
  return 'large';
}

// Older payloads may lack coinCount: such a set belongs to no band (and is never thrown on).
function bandOf(set: CanonicalSetSummary): CanonicalSizeBand | null {
  const count = (set as Partial<CanonicalSetSummary>).coinCount;
  return typeof count === 'number' && Number.isFinite(count) ? getCanonicalSizeBand(count) : null;
}

/** all = sets.length, plus one count per band, over the given (unfiltered) sets. */
export function countCanonicalSetsBySize(
  sets: readonly CanonicalSetSummary[],
): Record<CanonicalSetsFilter, number> {
  const counts: Record<CanonicalSetsFilter, number> = { all: sets.length, small: 0, medium: 0, large: 0 };
  for (const set of sets) {
    const band = bandOf(set);
    if (band) counts[band] += 1;
  }
  return counts;
}

function normalizeForSearch(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/**
 * Chip first, then name search: trimmed query, substring match, case- and diacritic-insensitive.
 * A blank query keeps all. A new array in input order.
 */
export function filterCanonicalSets(
  sets: readonly CanonicalSetSummary[],
  filter: CanonicalSetsFilter,
  query: string,
  nameOf: (set: CanonicalSetSummary) => string = (set) => set.name,
): CanonicalSetSummary[] {
  const needle = normalizeForSearch(query.trim());
  return sets.filter(
    (set) =>
      (filter === 'all' || bandOf(set) === filter) &&
      (needle === '' || normalizeForSearch(nameOf(set)).includes(needle)),
  );
}

function coinCountOf(set: CanonicalSetSummary): number {
  const count = (set as Partial<CanonicalSetSummary>).coinCount;
  return typeof count === 'number' && Number.isFinite(count) ? count : 0;
}

function compareIds(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * A new array; the input is untouched.
 * name: name A–Z in the locale, then id. most-coins: coinCount descending, then name, then id.
 * fewest-coins: coinCount ascending, then name, then id.
 */
export function sortCanonicalSets(
  sets: readonly CanonicalSetSummary[],
  sort: CanonicalSetsSort,
  locale: Locale,
  nameOf: (set: CanonicalSetSummary) => string = (set) => set.name,
): CanonicalSetSummary[] {
  const byName = (a: CanonicalSetSummary, b: CanonicalSetSummary) =>
    nameOf(a).localeCompare(nameOf(b), locale) || compareIds(a.id, b.id);
  return [...sets].sort((a, b) => {
    if (sort === 'most-coins') return coinCountOf(b) - coinCountOf(a) || byName(a, b);
    if (sort === 'fewest-coins') return coinCountOf(a) - coinCountOf(b) || byName(a, b);
    return byName(a, b);
  });
}
