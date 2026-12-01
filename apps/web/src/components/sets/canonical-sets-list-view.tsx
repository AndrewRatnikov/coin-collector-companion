'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import type { CanonicalSetSummary } from '@coin-collector/shared';
import { useCanonicalSets } from '@/lib/hooks/use-canonical-sets';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { FilterChip, FilterChipGroup, SearchField, SortSelect } from '@/components/ui/list-toolbar';
import { SetsTabs } from '@/components/layout/sets-tabs';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import {
  CANONICAL_SETS_FILTERS,
  CANONICAL_SETS_SORTS,
  DEFAULT_CANONICAL_SETS_SORT,
  countCanonicalSetsBySize,
  filterCanonicalSets,
  sortCanonicalSets,
  type CanonicalSetsFilter,
  type CanonicalSetsSort,
} from '@/lib/canonical-sets-view';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

const FILTER_LABEL_KEYS: Record<CanonicalSetsFilter, MessageKey> = {
  all: 'canonicalSets.filterAll',
  small: 'canonicalSets.filterSmall',
  medium: 'canonicalSets.filterMedium',
  large: 'canonicalSets.filterLarge',
};

// Literal ids (not built from the filter) so each one can be found in the source.
const FILTER_TESTIDS: Record<CanonicalSetsFilter, { chip: string; count: string }> = {
  all: { chip: 'canonical-sets-filter-all', count: 'canonical-sets-filter-all-count' },
  small: { chip: 'canonical-sets-filter-small', count: 'canonical-sets-filter-small-count' },
  medium: { chip: 'canonical-sets-filter-medium', count: 'canonical-sets-filter-medium-count' },
  large: { chip: 'canonical-sets-filter-large', count: 'canonical-sets-filter-large-count' },
};

const SORT_LABEL_KEYS: Record<CanonicalSetsSort, MessageKey> = {
  name: 'canonicalSets.sortName',
  'most-coins': 'canonicalSets.sortMostCoins',
  'fewest-coins': 'canonicalSets.sortFewestCoins',
};

function fill(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.split(`{${key}}`).join(String(value)),
    template,
  );
}

/** Client view of the checklist list. The server page passes the list as initialSets (no browser refetch). */
export function CanonicalSetsListView({ initialSets }: { initialSets?: CanonicalSetSummary[] }) {
  const { t, locale } = useTranslation();
  const { data, isLoading, isError } = useCanonicalSets(
    initialSets ? { initialData: initialSets } : undefined,
  );
  const slow = useSlowLoading(isLoading);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<CanonicalSetsFilter>('all');
  const [sort, setSort] = useState<CanonicalSetsSort>(DEFAULT_CANONICAL_SETS_SORT);
  const searchRef = useRef<HTMLInputElement>(null);
  const allChipRef = useRef<HTMLButtonElement>(null);

  const nameOf = (set: CanonicalSetSummary) => resolveLocalizedText(set.name, locale);
  const allSets = data ?? [];
  const counts = countCanonicalSetsBySize(allSets);
  // Chip, then search, then sort.
  const shown = sortCanonicalSets(filterCanonicalSets(allSets, filter, query, nameOf), sort, locale, nameOf);
  const trimmedQuery = query.trim();

  function clearSearchAndFilter() {
    setQuery('');
    setFilter('all');
    searchRef.current?.focus();
  }

  function showAll() {
    setFilter('all');
    allChipRef.current?.focus();
  }

  return (
    <main
      data-testid="canonical-sets-page"
      className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-6 px-[clamp(20px,5vw,48px)] py-10"
    >
      <SetsTabs />

      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h1 className="font-[family-name:var(--font-heading)] text-[36px] font-semibold leading-[1.1] text-text max-[899px]:text-[30px]">
          {t('canonicalSets.title')}
        </h1>
        {data && data.length >= 1 && (
          <span
            data-testid="canonical-sets-count"
            className="font-mono text-sm text-neutral-700 lining-nums tabular-nums"
          >
            {data.length === 1
              ? t('canonicalSets.countOne')
              : fill(t('canonicalSets.countMany'), { n: data.length })}
          </span>
        )}
      </div>

      {isLoading && (
        <div data-testid="canonical-sets-loading">
          <ListSkeleton />
          <ServerWakingNotice show={slow} className="mt-3" />
        </div>
      )}

      {isError && (
        <p data-testid="canonical-sets-error" className="text-sm text-[color:var(--color-accent-800)]">
          {t('canonicalSets.errorLoading')}
        </p>
      )}

      {data && data.length === 0 && (
        <p data-testid="canonical-sets-empty" className="text-sm text-[color:var(--color-neutral-600)]">
          {t('canonicalSets.emptyMessage')}
        </p>
      )}

      {data && data.length > 0 && (
        <div className="flex flex-col gap-4">
          {data.length >= 2 && (
            <div data-testid="canonical-sets-toolbar" className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-3">
                <SearchField
                  size="lg"
                  label={t('canonicalSets.searchLabel')}
                  placeholder={t('canonicalSets.searchPlaceholder')}
                  value={query}
                  onChange={setQuery}
                  testId="canonical-sets-search"
                  inputRef={searchRef}
                  className="min-w-0 flex-1 max-[899px]:w-full max-[899px]:flex-none"
                />
                <SortSelect
                  size="lg"
                  label={t('canonicalSets.sortLabel')}
                  value={sort}
                  options={CANONICAL_SETS_SORTS.map((value) => ({ value, label: t(SORT_LABEL_KEYS[value]) }))}
                  onChange={setSort}
                  testId="canonical-sets-sort"
                  className="ml-auto max-[899px]:w-full max-[899px]:justify-end"
                />
              </div>
              <FilterChipGroup wrap label={t('canonicalSets.filterGroupLabel')} testId="canonical-sets-filter">
                {CANONICAL_SETS_FILTERS.map((value) => (
                  <FilterChip
                    key={value}
                    buttonRef={value === 'all' ? allChipRef : undefined}
                    label={t(FILTER_LABEL_KEYS[value])}
                    count={counts[value]}
                    active={filter === value}
                    onClick={() => setFilter(value)}
                    testId={FILTER_TESTIDS[value].chip}
                    countTestId={FILTER_TESTIDS[value].count}
                  />
                ))}
              </FilterChipGroup>
            </div>
          )}

          {shown.length > 0 ? (
            <>
              <ul
                data-testid="canonical-sets-list"
                className="m-0 list-none divide-y divide-neutral-200 overflow-hidden rounded-[7px] border border-neutral-300 bg-neutral-100 p-0"
              >
                {shown.map((set) => {
                  const description = set.description ? resolveLocalizedText(set.description, locale) : '';
                  const coinCount = typeof set.coinCount === 'number' ? set.coinCount : null;
                  return (
                    <li key={set.id} data-testid="canonical-set-item">
                      <Link
                        href={`/sets/canonical/${set.id}`}
                        className={`grid min-h-11 grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-4 px-4 py-3 text-text hover:bg-surface min-[900px]:grid-cols-[minmax(0,1fr)_90px_16px] ${FOCUS_RING}`}
                      >
                        <span className="flex min-w-0 flex-col gap-0.5">
                          <span
                            data-testid="canonical-set-item-name"
                            className="font-[family-name:var(--font-heading)] text-[21px] font-semibold leading-[1.2]"
                          >
                            {nameOf(set)}
                          </span>
                          {description && (
                            <span
                              data-testid="canonical-set-item-description"
                              className="text-sm text-neutral-700 min-[900px]:truncate max-[899px]:line-clamp-2 max-[899px]:text-xs"
                            >
                              {description}
                            </span>
                          )}
                        </span>
                        <span className="text-right font-mono text-sm text-neutral-700 lining-nums tabular-nums">
                          {coinCount !== null && (
                            <>
                              <span data-testid="canonical-set-item-count" className="max-[899px]:hidden">
                                {coinCount === 1
                                  ? t('canonicalSets.coinCountOne')
                                  : fill(t('canonicalSets.coinCountMany'), { n: coinCount })}
                              </span>
                              <span data-testid="canonical-set-item-count-short" className="min-[900px]:hidden">
                                {coinCount}
                              </span>
                            </>
                          )}
                        </span>
                        <span aria-hidden="true" className="text-lg text-neutral-600">
                          ›
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
              <p
                data-testid="canonical-sets-showing"
                aria-live="polite"
                className="font-mono text-[13px] text-neutral-700 lining-nums tabular-nums"
              >
                {fill(t('canonicalSets.showing'), { n: shown.length, total: data.length })}
              </p>
            </>
          ) : (
            <div
              data-testid="canonical-sets-no-match"
              role="status"
              className="flex flex-col items-start gap-3 rounded-[7px] border border-neutral-300 bg-neutral-100 px-5 py-6"
            >
              {trimmedQuery ? (
                <>
                  <p
                    data-testid="canonical-sets-no-match-title"
                    className="font-[family-name:var(--font-heading)] text-[21px] font-semibold text-text"
                  >
                    {fill(t('canonicalSets.noMatchTitle'), { query: trimmedQuery })}
                  </p>
                  <p data-testid="canonical-sets-no-match-body" className="text-sm text-neutral-700">
                    {fill(t('canonicalSets.noMatchBody'), { n: data.length })}
                  </p>
                  <button
                    type="button"
                    data-testid="canonical-sets-no-match-clear"
                    onClick={clearSearchAndFilter}
                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-white px-4 text-sm font-medium text-text hover:border-accent ${FOCUS_RING}`}
                  >
                    {t('canonicalSets.noMatchClear')}
                  </button>
                </>
              ) : (
                <>
                  <p
                    data-testid="canonical-sets-no-match-title"
                    className="font-[family-name:var(--font-heading)] text-[21px] font-semibold text-text"
                  >
                    {t('canonicalSets.noGroupTitle')}
                  </p>
                  <button
                    type="button"
                    data-testid="canonical-sets-no-match-show-all"
                    onClick={showAll}
                    className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-white px-4 text-sm font-medium text-text hover:border-accent ${FOCUS_RING}`}
                  >
                    {t('canonicalSets.noGroupShowAll')}
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </main>
  );
}
