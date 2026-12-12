import { useState } from 'react';
import type { CanonicalSetSummary } from '@coin-collector/shared';
import {
  DEFAULT_CANONICAL_SETS_SORT,
  countCanonicalSetsBySize,
  filterCanonicalSets,
  sortCanonicalSets,
  type CanonicalSetsFilter,
  type CanonicalSetsSort,
} from '@/lib/canonical-sets-view';
import { useCanonicalSets } from '@/lib/hooks/use-canonical-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { getPublicSetsRange, getPublicSetsTotalPages } from '@/lib/public-sets-view';

export const CHECKLISTS_PAGE_SIZE = 8;

export interface ChecklistList {
  status: 'loading' | 'error' | 'ready';
  /** Every checklist, unfiltered. */
  all: CanonicalSetSummary[];
  /** The current page. */
  items: CanonicalSetSummary[];
  counts: Record<CanonicalSetsFilter, number>;
  filteredTotal: number;
  page: number;
  totalPages: number;
  from: number;
  to: number;
  query: string;
  filter: CanonicalSetsFilter;
  sort: CanonicalSetsSort;
  setQuery: (value: string) => void;
  setFilter: (value: CanonicalSetsFilter) => void;
  setSort: (value: CanonicalSetsSort) => void;
  setPage: (page: number) => void;
  clearSearchAndFilter: () => void;
  showAll: () => void;
}

/**
 * State of the checklist list on /sets/new step 1: search, size chip, sort and paging, all in the
 * browser. Call it from the route component so the state survives option switches and step 2.
 * Nothing goes in the URL or in storage.
 */
export function useChecklistList(): ChecklistList {
  const { locale } = useTranslation();
  const { data, isError } = useCanonicalSets();
  const [query, setQueryValue] = useState('');
  const [filter, setFilterValue] = useState<CanonicalSetsFilter>('all');
  const [sort, setSortValue] = useState<CanonicalSetsSort>(DEFAULT_CANONICAL_SETS_SORT);
  const [requestedPage, setPage] = useState(1);

  const nameOf = (set: CanonicalSetSummary) => resolveLocalizedText(set.name, locale);
  const all = data ?? [];
  const shown = sortCanonicalSets(filterCanonicalSets(all, filter, query, nameOf), sort, locale, nameOf);

  // Clamped when read: a refetch can return fewer checklists than the requested page needs.
  const totalPages = getPublicSetsTotalPages(shown.length, CHECKLISTS_PAGE_SIZE);
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * CHECKLISTS_PAGE_SIZE;
  const items = shown.slice(start, start + CHECKLISTS_PAGE_SIZE);
  const { from, to } = getPublicSetsRange(page, CHECKLISTS_PAGE_SIZE, items.length);

  function setQuery(value: string) {
    setQueryValue(value);
    setPage(1);
  }

  function setFilter(value: CanonicalSetsFilter) {
    setFilterValue(value);
    setPage(1);
  }

  function setSort(value: CanonicalSetsSort) {
    setSortValue(value);
    setPage(1);
  }

  function clearSearchAndFilter() {
    setQuery('');
    setFilter('all');
  }

  function showAll() {
    setFilter('all');
  }

  return {
    // Data wins over an error: a failed background refetch keeps the list.
    status: data ? 'ready' : isError ? 'error' : 'loading',
    all,
    items,
    counts: countCanonicalSetsBySize(all),
    filteredTotal: shown.length,
    page,
    totalPages,
    from,
    to,
    query,
    filter,
    sort,
    setQuery,
    setFilter,
    setSort,
    setPage,
    clearSearchAndFilter,
    showAll,
  };
}
