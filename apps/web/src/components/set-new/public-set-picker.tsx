'use client';

import { useRef } from 'react';
import {
  PUBLIC_SET_SORTS,
  type PublicSetOrigin,
  type PublicSetOriginCounts,
  type PublicSetSort,
  type PublicSetSummary,
} from '@coin-collector/shared';
import { HEADING_FONT, SUBHEADING_CLASS } from '@/components/set-new/set-new-shared';
import { SourceListError, SourceListLoading } from '@/components/set-new/source-list-states';
import { PublicSetsPager, type PagerTestIds } from '@/components/sets/public-sets-pager';
import { FilterChip, FilterChipGroup, SearchField, SortSelect } from '@/components/ui/list-toolbar';
import { fill } from '@/lib/fill-template';
import type { PublicSetsList } from '@/lib/hooks/use-public-sets-list';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import {
  PUBLIC_SETS_FILTERS,
  formatPublicSetDate,
  getPublicSetOrigin,
  getPublicSetsRange,
  getPublicSetsTotalPages,
  type PublicSetsFilter,
} from '@/lib/public-sets-view';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const PANEL_BUTTON_CLASS = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-4 text-sm font-medium text-text hover:border-accent ${FOCUS_RING}`;
const LIST_BOX_CLASS =
  'm-0 list-none divide-y divide-neutral-200 overflow-hidden rounded-[7px] border border-neutral-300 bg-neutral-100 p-0';
// The focus outline is inset because the list box clips its overflow.
const ROW_CLASS =
  'grid min-h-11 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-4 px-4 py-3 text-left text-text hover:bg-surface min-[900px]:grid-cols-[minmax(0,1fr)_110px_16px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700';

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
  all: { chip: 'set-new-public-filter-all', count: 'set-new-public-filter-all-count' },
  checklist: { chip: 'set-new-public-filter-checklist', count: 'set-new-public-filter-checklist-count' },
  collector: { chip: 'set-new-public-filter-collector', count: 'set-new-public-filter-collector-count' },
  blank: { chip: 'set-new-public-filter-blank', count: 'set-new-public-filter-blank-count' },
};

const SORT_LABEL_KEYS: Record<PublicSetSort, MessageKey> = {
  newest: 'publicSets.sortNewest',
  coins_desc: 'publicSets.sortMostCoins',
  name_asc: 'publicSets.sortName',
};

const PAGER_TESTIDS: PagerTestIds = {
  root: 'set-new-public-pagination',
  summary: 'set-new-public-pagination-summary',
  prev: 'set-new-public-pagination-prev',
  page: 'set-new-public-pagination-page',
  ellipsis: 'set-new-public-pagination-ellipsis',
  next: 'set-new-public-pagination-next',
  phone: 'set-new-public-pagination-phone',
  phonePrev: 'set-new-public-pagination-phone-prev',
  phoneStatus: 'set-new-public-pagination-phone-status',
  phoneNext: 'set-new-public-pagination-phone-next',
};

/** The clicked row: what step 2 shows until the set's detail answers. */
export interface PickedPublicSet {
  id: string;
  /** Already resolved for the locale. */
  name: string;
  coinCount: number | null;
}

export interface PublicSetPickerProps {
  list: PublicSetsList;
  onPick: (set: PickedPublicSet) => void;
}

/** Step 1, "Copy a collector's set": the /sets/public list, with rows that pick a set. */
export function PublicSetPicker({ list, onPick }: PublicSetPickerProps) {
  const { t, locale } = useTranslation();
  const searchRef = useRef<HTMLInputElement>(null);
  const allChipRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const { counts, data } = list;

  function changePage(next: number) {
    list.changePage(next);
    resultsRef.current?.scrollIntoView?.({ block: 'start' });
  }

  function clearSearchAndFilter() {
    list.clearSearchAndFilter();
    searchRef.current?.focus();
  }

  function showAll() {
    list.showAll();
    allChipRef.current?.focus();
  }

  function renderToolbar(chipCounts: PublicSetOriginCounts) {
    return (
      <div
        data-testid="set-new-public-toolbar"
        className="flex flex-col gap-3 max-[899px]:[&_button]:min-h-11 max-[899px]:[&_input]:h-11 max-[899px]:[&_select]:h-11"
      >
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            size="lg"
            label={t('publicSets.searchLabel')}
            placeholder={t('publicSets.searchPlaceholder')}
            value={list.searchText}
            onChange={list.changeSearch}
            testId="set-new-public-search"
            inputRef={searchRef}
            className="min-w-0 flex-1 max-[899px]:w-full max-[899px]:flex-none"
          />
          <SortSelect
            size="lg"
            label={t('publicSets.sortLabel')}
            value={list.sort}
            options={PUBLIC_SET_SORTS.map((value) => ({ value, label: t(SORT_LABEL_KEYS[value]) }))}
            onChange={list.changeSort}
            testId="set-new-public-sort"
            className="ml-auto max-[899px]:w-full max-[899px]:justify-end"
          />
        </div>
        <FilterChipGroup wrap label={t('publicSets.filterGroupLabel')} testId="set-new-public-filter">
          {PUBLIC_SETS_FILTERS.map((value) => (
            <FilterChip
              key={value}
              buttonRef={value === 'all' ? allChipRef : undefined}
              label={t(FILTER_LABEL_KEYS[value])}
              count={chipCounts[value]}
              active={list.filter === value}
              onClick={() => list.changeFilter(value)}
              testId={FILTER_TESTIDS[value].chip}
              countTestId={FILTER_TESTIDS[value].count}
            />
          ))}
        </FilterChipGroup>
      </div>
    );
  }

  function renderNoMatch(allCount: number) {
    return (
      <div
        data-testid="set-new-public-no-match"
        role="status"
        className="flex flex-col items-start gap-3 rounded-[7px] border border-neutral-300 bg-neutral-100 px-5 py-6"
      >
        <p
          data-testid="set-new-public-no-match-title"
          className={`${HEADING_FONT} text-[21px] font-semibold text-text`}
        >
          {list.query
            ? fill(t('publicSets.noMatchTitle'), { query: list.query })
            : t('publicSets.noGroupTitle')}
        </p>
        {list.query ? (
          <>
            <p data-testid="set-new-public-no-match-body" className="text-sm text-neutral-700">
              {fill(t('publicSets.noMatchBody'), { n: allCount })}
            </p>
            <button
              type="button"
              data-testid="set-new-public-no-match-clear"
              onClick={clearSearchAndFilter}
              className={PANEL_BUTTON_CLASS}
            >
              {t('publicSets.noMatchClear')}
            </button>
          </>
        ) : (
          <button
            type="button"
            data-testid="set-new-public-no-match-show-all"
            onClick={showAll}
            className={PANEL_BUTTON_CLASS}
          >
            {t('publicSets.noGroupShowAll')}
          </button>
        )}
      </div>
    );
  }

  function renderRow(set: PublicSetSummary) {
    const name = resolveLocalizedText(set.name, locale);
    const { coinCount } = set;
    return (
      <li key={set.id}>
        <button
          type="button"
          data-testid="set-new-public-row"
          onClick={() => onPick({ id: set.id, name, coinCount })}
          className={ROW_CLASS}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span
              data-testid="set-new-public-row-name"
              className={`truncate ${HEADING_FONT} text-[21px] font-semibold leading-[1.2]`}
            >
              {name}
            </span>
            <span className="text-[13px] text-neutral-700">
              <span data-testid="set-new-public-row-origin" className="max-[899px]:hidden">
                {t(ORIGIN_LABEL_KEYS[getPublicSetOrigin(set)])}
              </span>
              <span aria-hidden="true" className="max-[899px]:hidden">
                {' · '}
              </span>
              <span data-testid="set-new-public-row-date">{formatPublicSetDate(set.createdAt, locale)}</span>
            </span>
          </span>
          <span className="text-right font-mono text-sm text-neutral-700 lining-nums tabular-nums">
            <span data-testid="set-new-public-row-count" className="max-[899px]:hidden">
              {coinCount === 1
                ? t('publicSets.coinCountOne')
                : fill(t('publicSets.coinCountMany'), { n: coinCount })}
            </span>
            <span data-testid="set-new-public-row-count-short" className="min-[900px]:hidden">
              {coinCount}
            </span>
          </span>
          <span aria-hidden="true" className="text-lg text-neutral-600">
            ›
          </span>
        </button>
      </li>
    );
  }

  function renderResults() {
    if (list.requestFailed) {
      return (
        <p data-testid="set-new-public-failed" className="text-sm text-[color:var(--color-accent-800)]">
          {t('publicSets.errorLoading')}
        </p>
      );
    }
    // A request without previous rows to show, e.g. a retry after a failure.
    if (!data) return <SourceListLoading />;
    if (data.total === 0) return counts ? renderNoMatch(counts.all) : null;

    // total > 0 with no rows: a page past the end, about to be corrected. Busy box, no panel.
    if (data.items.length === 0) {
      return (
        <ul
          data-testid="set-new-public-list"
          aria-busy="true"
          className={`${LIST_BOX_CLASS} min-h-11 opacity-60`}
        />
      );
    }

    const { from, to } = getPublicSetsRange(data.page, data.limit, data.items.length);
    return (
      <>
        <ul
          data-testid="set-new-public-list"
          aria-busy={list.isUpdating ? 'true' : 'false'}
          className={`${LIST_BOX_CLASS} transition-opacity ${list.isUpdating ? 'opacity-60' : ''}`}
        >
          {data.items.map(renderRow)}
        </ul>
        <PublicSetsPager
          page={data.page}
          totalPages={getPublicSetsTotalPages(data.total, data.limit)}
          from={from}
          to={to}
          total={data.total}
          onPageChange={changePage}
          testIds={PAGER_TESTIDS}
        />
      </>
    );
  }

  function renderContent() {
    if (list.status === 'loading') return <SourceListLoading />;
    if (list.status === 'error') return <SourceListError />;
    if (counts?.all === 0 && !list.requestFailed) {
      return (
        <p data-testid="set-new-public-empty" className="text-sm text-neutral-600">
          {t('publicSets.emptyMessage')}
        </p>
      );
    }
    return (
      <div className="flex flex-col gap-4">
        {counts && counts.all >= 2 && renderToolbar(counts)}
        <div
          data-testid="set-new-public-results"
          ref={resultsRef}
          className="flex scroll-mt-[72px] flex-col min-[900px]:scroll-mt-[88px]"
        >
          {renderResults()}
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className={SUBHEADING_CLASS}>{t('setNew.chooseCollectorSet')}</h3>
        {list.status === 'ready' && counts && counts.all >= 1 && (
          <span
            data-testid="set-new-public-count"
            className="font-mono text-sm text-neutral-700 lining-nums tabular-nums"
          >
            {counts.all === 1 ? t('publicSets.countOne') : fill(t('publicSets.countMany'), { n: counts.all })}
          </span>
        )}
      </div>
      {renderContent()}
    </div>
  );
}
