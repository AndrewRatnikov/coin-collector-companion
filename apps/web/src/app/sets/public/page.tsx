'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  DEFAULT_PUBLIC_SET_SORT,
  PUBLIC_SET_SORTS,
  type PublicSetOrigin,
  type PublicSetOriginCounts,
  type PublicSetSort,
} from '@coin-collector/shared';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { FilterChip, FilterChipGroup, SearchField, SortSelect } from '@/components/ui/list-toolbar';
import { SetsTabs } from '@/components/layout/sets-tabs';
import { PublicSetsPager } from '@/components/sets/public-sets-pager';
import { usePublicSets } from '@/lib/hooks/use-public-sets';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import {
  PUBLIC_SETS_FILTERS,
  PUBLIC_SETS_PAGE_SIZE,
  PUBLIC_SETS_SEARCH_DEBOUNCE_MS,
  formatPublicSetDate,
  getPublicSetOrigin,
  getPublicSetsRange,
  getPublicSetsTotalPages,
  type PublicSetsFilter,
} from '@/lib/public-sets-view';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const PANEL_BUTTON_CLASS = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-white px-4 text-sm font-medium text-text hover:border-accent ${FOCUS_RING}`;
const LIST_BOX_CLASS =
  'm-0 list-none divide-y divide-neutral-200 overflow-hidden rounded-[7px] border border-neutral-300 bg-neutral-100 p-0';

const FILTER_LABEL_KEYS: Record<PublicSetsFilter, MessageKey> = {
  all: 'publicSets.filterAll',
  checklist: 'publicSets.filterChecklist',
  collector: 'publicSets.filterCollector',
  blank: 'publicSets.filterBlank',
};

// The row's origin label reuses the chip labels.
const ORIGIN_LABEL_KEYS: Record<PublicSetOrigin, MessageKey> = {
  checklist: 'publicSets.filterChecklist',
  collector: 'publicSets.filterCollector',
  blank: 'publicSets.filterBlank',
};

// Literal ids (not built from the filter) so each one can be found in the source.
const FILTER_TESTIDS: Record<PublicSetsFilter, { chip: string; count: string }> = {
  all: { chip: 'public-sets-filter-all', count: 'public-sets-filter-all-count' },
  checklist: { chip: 'public-sets-filter-checklist', count: 'public-sets-filter-checklist-count' },
  collector: { chip: 'public-sets-filter-collector', count: 'public-sets-filter-collector-count' },
  blank: { chip: 'public-sets-filter-blank', count: 'public-sets-filter-blank-count' },
};

const SORT_LABEL_KEYS: Record<PublicSetSort, MessageKey> = {
  newest: 'publicSets.sortNewest',
  coins_desc: 'publicSets.sortMostCoins',
  name_asc: 'publicSets.sortName',
};

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.split(`{${key}}`).join(String(value)),
    template,
  );
}

export default function PublicSetsPage() {
  const { t, locale } = useTranslation();
  // All list state is local: nothing goes in the URL or in storage.
  const [searchText, setSearchText] = useState('');
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<PublicSetsFilter>('all');
  const [sort, setSort] = useState<PublicSetSort>(DEFAULT_PUBLIC_SET_SORT);
  const [page, setPage] = useState(1);
  const queryRef = useRef('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const allChipRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  const { data, isLoading, isError, isPlaceholderData } = usePublicSets({
    page,
    limit: PUBLIC_SETS_PAGE_SIZE,
    q: query || undefined,
    origin: filter === 'all' ? undefined : filter,
    sort,
  });
  const slow = useSlowLoading(isLoading);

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

  function changePage(next: number) {
    setPage(next);
    resultsRef.current?.scrollIntoView?.({ block: 'start' });
  }

  function clearSearchAndFilter() {
    cancelDebounce();
    setSearchText('');
    queryRef.current = '';
    setQuery('');
    setFilter('all');
    setPage(1);
    searchRef.current?.focus();
  }

  function showAll() {
    setFilter('all');
    setPage(1);
    allChipRef.current?.focus();
  }

  const isEmpty = !isLoading && !isError && data !== undefined && counts !== null && counts.all === 0;
  const showCount = !isLoading && !isEmpty && counts !== null && counts.all >= 1;
  const showToolbar = !isLoading && !isEmpty && counts !== null && counts.all >= 2;
  const showResults = !isLoading && !isError && !isEmpty && data !== undefined;

  function renderResults() {
    if (!data) return null;
    if (data.total === 0) {
      if (!counts || counts.all === 0) return null;
      return (
        <div
          data-testid="public-sets-no-match"
          role="status"
          className="flex flex-col items-start gap-3 rounded-[7px] border border-neutral-300 bg-neutral-100 px-5 py-6"
        >
          {query ? (
            <>
              <p
                data-testid="public-sets-no-match-title"
                className="font-[family-name:var(--font-heading)] text-[21px] font-semibold text-text"
              >
                {fill(t('publicSets.noMatchTitle'), { query })}
              </p>
              <p data-testid="public-sets-no-match-body" className="text-sm text-neutral-700">
                {fill(t('publicSets.noMatchBody'), { n: counts.all })}
              </p>
              <button
                type="button"
                data-testid="public-sets-no-match-clear"
                onClick={clearSearchAndFilter}
                className={PANEL_BUTTON_CLASS}
              >
                {t('publicSets.noMatchClear')}
              </button>
            </>
          ) : (
            <>
              <p
                data-testid="public-sets-no-match-title"
                className="font-[family-name:var(--font-heading)] text-[21px] font-semibold text-text"
              >
                {t('publicSets.noGroupTitle')}
              </p>
              <button
                type="button"
                data-testid="public-sets-no-match-show-all"
                onClick={showAll}
                className={PANEL_BUTTON_CLASS}
              >
                {t('publicSets.noGroupShowAll')}
              </button>
            </>
          )}
        </div>
      );
    }

    // total > 0 with no rows: a page past the end, about to be clamped. Busy box, no panel.
    if (data.items.length === 0) {
      return <ul data-testid="public-sets-list" aria-busy="true" className={`${LIST_BOX_CLASS} min-h-11 opacity-60`} />;
    }

    const totalPages = getPublicSetsTotalPages(data.total, data.limit);
    const { from, to } = getPublicSetsRange(data.page, data.limit, data.items.length);
    return (
      <>
        <ul
          data-testid="public-sets-list"
          aria-busy={isPlaceholderData ? 'true' : 'false'}
          className={`${LIST_BOX_CLASS} transition-opacity ${isPlaceholderData ? 'opacity-60' : ''}`}
        >
          {data.items.map((set) => {
            const coinCount = set.coinCount;
            return (
              <li key={set.id} data-testid="public-set-item">
                <Link
                  href={`/sets/public/${set.id}`}
                  className={`grid min-h-11 grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-4 px-4 py-3 text-text hover:bg-surface min-[900px]:grid-cols-[minmax(0,1fr)_110px_16px] ${FOCUS_RING}`}
                >
                  <span className="flex min-w-0 flex-col gap-0.5">
                    <span
                      data-testid="public-set-item-name"
                      className="truncate font-[family-name:var(--font-heading)] text-[21px] font-semibold leading-[1.2]"
                    >
                      {resolveLocalizedText(set.name, locale)}
                    </span>
                    <span className="text-[13px] text-neutral-700">
                      <span data-testid="public-set-item-origin" className="max-[899px]:hidden">
                        {t(ORIGIN_LABEL_KEYS[getPublicSetOrigin(set)])}
                      </span>
                      <span aria-hidden="true" className="max-[899px]:hidden">
                        {' · '}
                      </span>
                      <span data-testid="public-set-item-date">{formatPublicSetDate(set.createdAt, locale)}</span>
                    </span>
                  </span>
                  <span className="text-right font-mono text-sm text-neutral-700 lining-nums tabular-nums">
                    <span data-testid="public-set-item-count" className="max-[899px]:hidden">
                      {coinCount === 1
                        ? t('publicSets.coinCountOne')
                        : fill(t('publicSets.coinCountMany'), { n: coinCount })}
                    </span>
                    <span data-testid="public-set-item-count-short" className="min-[900px]:hidden">
                      {coinCount}
                    </span>
                  </span>
                  <span aria-hidden="true" className="text-lg text-neutral-600">
                    ›
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
        <PublicSetsPager
          page={data.page}
          totalPages={totalPages}
          from={from}
          to={to}
          total={data.total}
          onPageChange={changePage}
        />
      </>
    );
  }

  return (
    <main
      data-testid="public-sets-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10"
    >
      <SetsTabs />

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-semibold leading-[1.1] text-text max-[899px]:text-[30px]">
          {t('publicSets.title')}
        </h1>
        {showCount && counts && (
          <span data-testid="public-sets-count" className="font-mono text-sm text-neutral-700 lining-nums tabular-nums">
            {counts.all === 1 ? t('publicSets.countOne') : fill(t('publicSets.countMany'), { n: counts.all })}
          </span>
        )}
      </div>

      {showToolbar && counts && (
        <div data-testid="public-sets-toolbar" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <SearchField
              size="lg"
              label={t('publicSets.searchLabel')}
              placeholder={t('publicSets.searchPlaceholder')}
              value={searchText}
              onChange={changeSearch}
              testId="public-sets-search"
              inputRef={searchRef}
              className="min-w-0 flex-1 max-[899px]:w-full max-[899px]:flex-none"
            />
            <SortSelect
              size="lg"
              label={t('publicSets.sortLabel')}
              value={sort}
              options={PUBLIC_SET_SORTS.map((value) => ({ value, label: t(SORT_LABEL_KEYS[value]) }))}
              onChange={changeSort}
              testId="public-sets-sort"
              className="ml-auto max-[899px]:w-full max-[899px]:justify-end"
            />
          </div>
          <FilterChipGroup wrap label={t('publicSets.filterGroupLabel')} testId="public-sets-filter">
            {PUBLIC_SETS_FILTERS.map((value) => (
              <FilterChip
                key={value}
                buttonRef={value === 'all' ? allChipRef : undefined}
                label={t(FILTER_LABEL_KEYS[value])}
                count={counts[value]}
                active={filter === value}
                onClick={() => changeFilter(value)}
                testId={FILTER_TESTIDS[value].chip}
                countTestId={FILTER_TESTIDS[value].count}
              />
            ))}
          </FilterChipGroup>
        </div>
      )}

      {isLoading && (
        <div data-testid="public-sets-loading">
          <ListSkeleton />
          <ServerWakingNotice show={slow} className="mt-3" />
        </div>
      )}

      {isError && (
        <p data-testid="public-sets-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('publicSets.errorLoading')}
        </p>
      )}

      {isEmpty && (
        <p data-testid="public-sets-empty" className="text-sm text-[color:var(--color-neutral-600)]">
          {t('publicSets.emptyMessage')}
        </p>
      )}

      {showResults && (
        <div data-testid="public-sets-results" ref={resultsRef} className="flex flex-col">
          {renderResults()}
        </div>
      )}
    </main>
  );
}
