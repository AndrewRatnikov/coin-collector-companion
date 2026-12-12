import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_PUBLIC_SET_SORT,
  type PublicSetOriginCounts,
  type PublicSetSort,
  type PublicSetsResponse,
} from '@coin-collector/shared';
import { usePublicSets } from '@/lib/hooks/use-public-sets';
import {
  PUBLIC_SETS_PAGE_SIZE,
  PUBLIC_SETS_SEARCH_DEBOUNCE_MS,
  getPublicSetsTotalPages,
  type PublicSetsFilter,
} from '@/lib/public-sets-view';

export interface PublicSetsList {
  status: 'loading' | 'error' | 'ready';
  /** A request failed after the counts were known: keep the toolbar, show the error line. */
  requestFailed: boolean;
  /** The previous rows are shown while the new ones load. */
  isUpdating: boolean;
  data: PublicSetsResponse | undefined;
  counts: PublicSetOriginCounts | null;
  /** The text in the search field. */
  searchText: string;
  /** The applied query, trimmed. */
  query: string;
  filter: PublicSetsFilter;
  sort: PublicSetSort;
  changeSearch: (text: string) => void;
  changeFilter: (value: PublicSetsFilter) => void;
  changeSort: (value: PublicSetSort) => void;
  changePage: (page: number) => void;
  clearSearchAndFilter: () => void;
  showAll: () => void;
}

/**
 * State of the collectors' sets list on /sets/new step 1. Search, origin, sort and paging run on
 * the server, with the behaviour of /sets/public. Call it from the route component so the state
 * survives option switches and step 2. Nothing goes in the URL or in storage.
 */
export function usePublicSetsList(): PublicSetsList {
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PublicSetsFilter>('all');
  const [sort, setSort] = useState<PublicSetSort>(DEFAULT_PUBLIC_SET_SORT);
  const [page, setPage] = useState(1);
  const queryRef = useRef('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { data, isLoading, isError, isPlaceholderData } = usePublicSets({
    page,
    limit: PUBLIC_SETS_PAGE_SIZE,
    q: query || undefined,
    origin: filter === 'all' ? undefined : filter,
    sort,
  });

  // Last-known counts from the latest settled response ("adjust state during render", not an
  // effect). They keep the toolbar up when a later request fails and its data is gone.
  const [knownCounts, setKnownCounts] = useState<PublicSetOriginCounts | null>(null);
  const settledCounts = data && !isPlaceholderData ? (data.counts ?? null) : null;
  if (settledCounts && settledCounts !== knownCounts) {
    setKnownCounts(settledCounts);
  }
  const counts = settledCounts ?? knownCounts ?? data?.counts ?? null;

  // A page past the end (sets were removed meanwhile): go to the last page that exists.
  useEffect(() => {
    if (data && !isPlaceholderData && data.items.length === 0 && data.total > 0 && page > 1) {
      setPage(getPublicSetsTotalPages(data.total, data.limit));
    }
  }, [data, isPlaceholderData, page]);

  useEffect(
    () => () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    },
    [],
  );

  function cancelDebounce() {
    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
      debounceRef.current = null;
    }
  }

  function applyQuery(next: string) {
    if (next === queryRef.current) return;
    queryRef.current = next;
    setQuery(next);
    setPage(1);
  }

  function changeSearch(text: string) {
    setSearchText(text);
    cancelDebounce();
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null;
      applyQuery(text.trim());
    }, PUBLIC_SETS_SEARCH_DEBOUNCE_MS);
  }

  function changeFilter(value: PublicSetsFilter) {
    setFilter(value);
    setPage(1);
  }

  function changeSort(value: PublicSetSort) {
    setSort(value);
    setPage(1);
  }

  function clearSearchAndFilter() {
    cancelDebounce();
    setSearchText('');
    applyQuery('');
    changeFilter('all');
  }

  function showAll() {
    changeFilter('all');
  }

  let status: PublicSetsList['status'] = 'ready';
  if (counts === null && isLoading) status = 'loading';
  else if (counts === null && isError) status = 'error';

  return {
    status,
    requestFailed: status === 'ready' && isError,
    isUpdating: isPlaceholderData === true,
    data,
    counts,
    searchText,
    query,
    filter,
    sort,
    changeSearch,
    changeFilter,
    changeSort,
    changePage: setPage,
    clearSearchAndFilter,
    showAll,
  };
}
