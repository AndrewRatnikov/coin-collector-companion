'use client';

import { useId, useRef, useState } from 'react';
import Link from 'next/link';
import type { UserSetListItem, UserSetsSummaryResponse } from '@coin-collector/shared';
import { RequireAuth } from '@/components/auth/require-auth';
import { MySetsEmpty } from '@/components/dashboard/my-sets-empty';
import { MySetsSummary } from '@/components/dashboard/my-sets-summary';
import { NextSetSuggestion } from '@/components/dashboard/next-set-suggestion';
import { SetRow, SetRowSkeleton } from '@/components/dashboard/set-row';
import { SetDeletedNotice } from '@/components/sets/set-deleted-notice';
import { Skeleton } from '@/components/ui/skeleton';
import { useSetsSummary, useUserSets } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import {
  DEFAULT_MY_SETS_SORT,
  MY_SETS_FILTERS,
  MY_SETS_SORTS,
  countMySetsByStatus,
  filterMySets,
  getSetSourceKind,
  sortMySets,
  type MySetsFilter,
  type MySetsSort,
} from '@/lib/my-sets';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
// Secondary button (white with a neutral border); New set stays the primary action.
const SECONDARY_BUTTON_CLASS = `inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-[var(--radius-md)] border border-neutral-400 bg-white font-medium text-text hover:border-accent ${FOCUS_RING}`;
const LIST_BOX_CLASS =
  'm-0 list-none overflow-hidden rounded-[7px] border border-neutral-300 bg-white p-0 divide-y divide-neutral-200';

const FILTER_LABEL_KEYS: Record<MySetsFilter, MessageKey> = {
  all: 'dashboard.filterAll',
  'in-progress': 'dashboard.filterInProgress',
  complete: 'dashboard.filterComplete',
  empty: 'dashboard.filterEmpty',
};

// Literal ids (not built from the filter) so each one can be found in the source.
const FILTER_TESTIDS: Record<MySetsFilter, { chip: string; count: string }> = {
  all: { chip: 'dashboard-filter-all', count: 'dashboard-filter-all-count' },
  'in-progress': {
    chip: 'dashboard-filter-in-progress',
    count: 'dashboard-filter-in-progress-count',
  },
  complete: { chip: 'dashboard-filter-complete', count: 'dashboard-filter-complete-count' },
  empty: { chip: 'dashboard-filter-empty', count: 'dashboard-filter-empty-count' },
};

const SORT_LABEL_KEYS: Record<MySetsSort, MessageKey> = {
  closest: 'dashboard.sortClosest',
  recent: 'dashboard.sortRecent',
  name: 'dashboard.sortName',
  'most-missing': 'dashboard.sortMostMissing',
};

const SOURCE_LABEL_KEYS: Record<'curated' | 'collector', MessageKey> = {
  curated: 'dashboard.sourceCurated',
  collector: 'dashboard.sourceCollector',
};

function PlusIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M8 3v10M3 8h10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function AlertIcon() {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className="mt-px flex-none text-danger"
    >
      <circle cx="10" cy="10" r="8" stroke="currentColor" strokeWidth="1.6" />
      <path d="M10 6v5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <circle cx="10" cy="13.8" r="1.1" fill="currentColor" />
    </svg>
  );
}

export default function DashboardPage() {
  const { t, locale } = useTranslation();
  const setsQuery = useUserSets();
  const summaryQuery = useSetsSummary();
  const [sort, setSort] = useState<MySetsSort>(DEFAULT_MY_SETS_SORT);
  // Search and chip live only here: a remount (e.g. the redirect after a delete) resets them.
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<MySetsFilter>('all');
  // The live region stays silent until the user searches or picks a chip.
  const [announce, setAnnounce] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const allChipRef = useRef<HTMLButtonElement>(null);
  const searchId = useId();

  const isError = setsQuery.isError || summaryQuery.isError;
  const isLoading = !isError && (setsQuery.isLoading || summaryQuery.isLoading);
  const sets: UserSetListItem[] | undefined = setsQuery.data;
  const summary: UserSetsSummaryResponse | undefined = summaryQuery.data;
  const loaded = !isError && !isLoading && sets !== undefined && summary !== undefined;
  const isEmpty = loaded && sets.length === 0;
  const hasSets = loaded && sets.length > 0;

  function retry() {
    void setsQuery.refetch();
    void summaryQuery.refetch();
  }

  const nameOf = (set: UserSetListItem) => resolveLocalizedText(set.name, locale);
  const allSets = sets ?? [];
  const counts = countMySetsByStatus(allSets);
  // Chip, then search, then sort.
  const shown = sortMySets(filterMySets(allSets, filter, query, nameOf), sort);
  const trimmedQuery = query.trim();

  function changeQuery(value: string) {
    setQuery(value);
    setAnnounce(true);
  }

  function changeFilter(value: MySetsFilter) {
    setFilter(value);
    setAnnounce(true);
  }

  function clearSearchAndFilter() {
    setQuery('');
    setFilter('all');
    setAnnounce(true);
    searchRef.current?.focus();
  }

  function showAllSets() {
    setFilter('all');
    setAnnounce(true);
    allChipRef.current?.focus();
  }

  function renderList(list: UserSetListItem[]) {
    return (
      <ul data-testid="dashboard-list" className={LIST_BOX_CLASS}>
        {list.map((set) => {
          const sourceKind = getSetSourceKind(set);
          return (
            <li key={set.id} data-testid="dashboard-set-item" className="min-w-0">
              <SetRow
                href={`/sets/${set.id}`}
                name={nameOf(set)}
                source={sourceKind ? t(SOURCE_LABEL_KEYS[sourceKind]) : undefined}
                ownedCount={set.ownedCount}
                totalCount={set.totalCount}
                nextMissingTitle={set.firstMissing}
              />
            </li>
          );
        })}
      </ul>
    );
  }

  function renderNoMatch() {
    return (
      <div
        data-testid="dashboard-no-match"
        role="status"
        className="flex flex-col items-center gap-2 rounded-[7px] border border-neutral-300 bg-white px-6 py-10 text-center"
      >
        {trimmedQuery !== '' ? (
          <>
            <p data-testid="dashboard-no-match-title" className="font-heading text-[22px] font-semibold">
              {t('dashboard.noMatchTitle').split('{query}').join(trimmedQuery)}
            </p>
            <p data-testid="dashboard-no-match-body" className="text-sm text-neutral-700">
              {t('dashboard.noMatchBody').split('{n}').join(String(allSets.length))}
            </p>
            <button
              type="button"
              data-testid="dashboard-no-match-clear"
              onClick={clearSearchAndFilter}
              className={`mt-2 cursor-pointer px-4 text-sm ${SECONDARY_BUTTON_CLASS}`}
            >
              {t('dashboard.noMatchClear')}
            </button>
          </>
        ) : (
          <>
            <p data-testid="dashboard-no-match-title" className="font-heading text-[22px] font-semibold">
              {t('dashboard.noGroupTitle')}
            </p>
            <button
              type="button"
              data-testid="dashboard-no-match-show-all"
              onClick={showAllSets}
              className={`mt-2 cursor-pointer px-4 text-sm ${SECONDARY_BUTTON_CLASS}`}
            >
              {t('dashboard.noGroupShowAll')}
            </button>
          </>
        )}
      </div>
    );
  }

  return (
    <RequireAuth>
      <main
        data-testid="dashboard-page"
        className="mx-auto flex w-full max-w-[1080px] flex-1 flex-col gap-7 px-[clamp(20px,5vw,48px)] py-10 text-text max-[899px]:py-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex min-w-0 flex-col gap-1">
            <h1
              data-testid="dashboard-title"
              className="font-heading text-[30px] leading-[1.1] font-semibold lining-nums min-[721px]:text-[40px]"
            >
              {t('dashboard.title')}
            </h1>
            {hasSets && (
              <p data-testid="dashboard-set-count" className="text-neutral-700">
                {sets.length === 1
                  ? t('dashboard.setCountOne')
                  : t('dashboard.setCountMany').split('{n}').join(String(sets.length))}
              </p>
            )}
          </div>
          {!isEmpty && (
            <div className="flex flex-wrap items-center gap-4 max-[899px]:hidden">
              <Link
                data-testid="dashboard-want-list-button"
                href="/want-list"
                className={`px-[18px] text-sm ${SECONDARY_BUTTON_CLASS}`}
              >
                {t('dashboard.wantListButton')}
              </Link>
              <Link
                data-testid="dashboard-new-set"
                href="/sets/new"
                className={`inline-flex min-h-11 items-center justify-center gap-2 whitespace-nowrap rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-sm font-medium text-white hover:bg-accent-800 ${FOCUS_RING}`}
              >
                <PlusIcon />
                {t('dashboard.newSet')}
              </Link>
            </div>
          )}
          {hasSets && (
            <Link
              data-testid="dashboard-want-list-button-mobile"
              href="/want-list"
              className={`px-3 text-[13px] min-[900px]:hidden ${SECONDARY_BUTTON_CLASS}`}
            >
              {t('dashboard.wantListButton')}
            </Link>
          )}
        </div>

        <SetDeletedNotice />

        {isError && (
          <div
            data-testid="dashboard-error"
            role="alert"
            className="flex flex-wrap items-start gap-3 rounded-[var(--radius-lg)] border border-danger-line bg-danger-bg px-4 py-[14px] text-danger"
          >
            <AlertIcon />
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <b className="font-semibold">{t('dashboard.errorTitle')}</b>
              <span className="text-sm">{t('dashboard.errorBody')}</span>
            </div>
            <button
              type="button"
              data-testid="dashboard-retry"
              onClick={retry}
              className={`inline-flex min-h-9 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-white px-3 text-[13px] font-medium text-text hover:border-accent ${FOCUS_RING}`}
            >
              {t('dashboard.retry')}
            </button>
          </div>
        )}

        {isLoading && (
          <div
            data-testid="dashboard-loading"
            aria-busy="true"
            aria-label={t('dashboard.loadingLabel')}
            className="flex flex-col gap-7"
          >
            <div
              data-testid="dashboard-strip-skeleton"
              className="grid grid-cols-3 divide-x divide-neutral-300 rounded-[7px] bg-surface py-[14px] max-[899px]:grid-cols-1 max-[899px]:divide-x-0 max-[899px]:px-4 max-[899px]:py-[10px]"
            >
              {Array.from({ length: 3 }, (_, index) => (
                <div
                  key={index}
                  className={`flex min-w-0 flex-col gap-2 px-[18px] max-[899px]:px-0 ${index > 0 ? 'max-[899px]:hidden' : ''}`}
                >
                  <Skeleton className="h-[30px] w-[60px] max-[899px]:h-4 max-[899px]:w-[40%]" />
                  <Skeleton className="h-3 w-[70%]" />
                </div>
              ))}
            </div>
            <ul className={LIST_BOX_CLASS}>
              {Array.from({ length: 6 }, (_, index) => (
                <li key={index} className="min-w-0">
                  <SetRowSkeleton />
                </li>
              ))}
            </ul>
          </div>
        )}

        {isEmpty && (
          <div data-testid="dashboard-empty">
            <MySetsEmpty />
          </div>
        )}

        {hasSets && (
          <>
            <MySetsSummary sets={sets} summary={summary} />

            {sets.length === 1 ? (
              <div className="flex flex-col gap-4">
                {renderList(sets)}
                {summary.suggestedSet && <NextSetSuggestion suggestion={summary.suggestedSet} />}
              </div>
            ) : (
              <div className="flex flex-col gap-[14px]">
                <div data-testid="dashboard-toolbar" className="flex flex-wrap items-center gap-3">
                  <label htmlFor={searchId} className="sr-only">
                    {t('dashboard.searchLabel')}
                  </label>
                  <input
                    ref={searchRef}
                    id={searchId}
                    data-testid="dashboard-search"
                    type="search"
                    value={query}
                    placeholder={t('dashboard.searchPlaceholder')}
                    onChange={(event) => changeQuery(event.target.value)}
                    className="h-10 w-[300px] rounded-[var(--radius-md)] border border-neutral-400 bg-white px-3 text-sm text-text placeholder:text-neutral-600 focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-200 max-[899px]:w-full"
                  />
                  <div
                    data-testid="dashboard-filter"
                    role="group"
                    aria-label={t('dashboard.filterGroupLabel')}
                    className="flex flex-nowrap gap-2 max-[899px]:w-full max-[899px]:overflow-x-auto"
                  >
                    {MY_SETS_FILTERS.map((value) => {
                      const active = filter === value;
                      return (
                        <button
                          key={value}
                          ref={value === 'all' ? allChipRef : undefined}
                          type="button"
                          data-testid={FILTER_TESTIDS[value].chip}
                          aria-pressed={active}
                          onClick={() => changeFilter(value)}
                          className={`inline-flex min-h-10 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-[14px] text-[13px] font-medium ${FOCUS_RING} ${
                            active
                              ? 'border-accent-700 bg-accent-700 text-white'
                              : 'border-neutral-400 bg-white text-text hover:border-accent'
                          }`}
                        >
                          {t(FILTER_LABEL_KEYS[value])}
                          <span
                            data-testid={FILTER_TESTIDS[value].count}
                            className="font-mono lining-nums tabular-nums"
                          >
                            {counts[value]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <label className="ml-auto flex items-center gap-2 text-[13px] text-neutral-800 max-[899px]:w-full max-[899px]:justify-end">
                    {t('dashboard.sortLabel')}
                    <select
                      data-testid="dashboard-sort"
                      value={sort}
                      onChange={(event) => setSort(event.target.value as MySetsSort)}
                      className="h-9 rounded-[var(--radius-md)] border border-neutral-400 bg-white px-2 text-[13px] text-text focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent-200"
                    >
                      {MY_SETS_SORTS.map((value) => (
                        <option key={value} value={value}>
                          {t(SORT_LABEL_KEYS[value])}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <p data-testid="dashboard-results-status" aria-live="polite" className="sr-only">
                  {announce
                    ? t('dashboard.resultsStatus')
                        .split('{n}')
                        .join(String(shown.length))
                        .split('{total}')
                        .join(String(sets.length))
                    : ''}
                </p>

                {shown.length > 0 ? renderList(shown) : renderNoMatch()}
              </div>
            )}
          </>
        )}
      </main>
    </RequireAuth>
  );
}
