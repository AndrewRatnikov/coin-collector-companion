'use client';

import { useRef, useState, type MouseEvent } from 'react';
import type { CanonicalSetDetail } from '@coin-collector/shared';
import {
  ChecklistPreviewPanel,
  ChecklistPreviewSheet,
  type PickedChecklist,
} from '@/components/set-new/checklist-preview';
import { HEADING_FONT, SUBHEADING_CLASS } from '@/components/set-new/set-new-shared';
import { SourceListError, SourceListLoading } from '@/components/set-new/source-list-states';
import { PublicSetsPager, type PagerTestIds } from '@/components/sets/public-sets-pager';
import { FilterChip, FilterChipGroup, SearchField, SortSelect } from '@/components/ui/list-toolbar';
import {
  CANONICAL_SETS_FILTERS,
  CANONICAL_SETS_SORTS,
  type CanonicalSetsFilter,
  type CanonicalSetsSort,
} from '@/lib/canonical-sets-view';
import { fill } from '@/lib/fill-template';
import type { ChecklistList } from '@/lib/hooks/use-checklist-list';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const PANEL_BUTTON_CLASS = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-4 text-sm font-medium text-text hover:border-accent ${FOCUS_RING}`;
// The focus outline is inset because the list box clips its overflow.
const ROW_CLASS =
  'grid min-h-11 w-full cursor-pointer grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-4 px-4 py-3 text-left text-text min-[900px]:grid-cols-[minmax(0,1fr)_90px] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700';

const FILTER_LABEL_KEYS: Record<CanonicalSetsFilter, MessageKey> = {
  all: 'canonicalSets.filterAll',
  small: 'canonicalSets.filterSmall',
  medium: 'canonicalSets.filterMedium',
  large: 'canonicalSets.filterLarge',
};

// Literal ids (not built from the filter) so each one can be found in the source.
const FILTER_TESTIDS: Record<CanonicalSetsFilter, { chip: string; count: string }> = {
  all: { chip: 'set-new-checklist-filter-all', count: 'set-new-checklist-filter-all-count' },
  small: { chip: 'set-new-checklist-filter-small', count: 'set-new-checklist-filter-small-count' },
  medium: { chip: 'set-new-checklist-filter-medium', count: 'set-new-checklist-filter-medium-count' },
  large: { chip: 'set-new-checklist-filter-large', count: 'set-new-checklist-filter-large-count' },
};

const SORT_LABEL_KEYS: Record<CanonicalSetsSort, MessageKey> = {
  name: 'canonicalSets.sortName',
  'most-coins': 'canonicalSets.sortMostCoins',
  'fewest-coins': 'canonicalSets.sortFewestCoins',
};

const PAGER_TESTIDS: PagerTestIds = {
  root: 'set-new-checklist-pagination',
  summary: 'set-new-checklist-pagination-summary',
  prev: 'set-new-checklist-pagination-prev',
  page: 'set-new-checklist-pagination-page',
  ellipsis: 'set-new-checklist-pagination-ellipsis',
  next: 'set-new-checklist-pagination-next',
  phone: 'set-new-checklist-pagination-phone',
  phonePrev: 'set-new-checklist-pagination-phone-prev',
  phoneStatus: 'set-new-checklist-pagination-phone-status',
  phoneNext: 'set-new-checklist-pagination-phone-next',
};

export interface ChecklistPickerProps {
  list: ChecklistList;
  picked: PickedChecklist | null;
  detail: CanonicalSetDetail | undefined;
  previewFailed: boolean;
  onPick: (id: string) => void;
  onRetryPreview: () => void;
  onUse: () => void;
}

/**
 * Step 1, "Curated checklist": the searchable, paged list with a preview of the picked checklist,
 * in a panel beside the list from 900px up and in a bottom sheet below that.
 */
export function ChecklistPicker({
  list,
  picked,
  detail,
  previewFailed,
  onPick,
  onRetryPreview,
  onUse,
}: ChecklistPickerProps) {
  const { t, locale } = useTranslation();
  const isPhone = useMediaQuery('(max-width: 899px)');
  // Local on purpose: the picker unmounts on an option switch and on step 2, which closes the sheet.
  const [sheetOpen, setSheetOpen] = useState(false);
  const searchRef = useRef<HTMLInputElement>(null);
  const allChipRef = useRef<HTMLButtonElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);

  // Crossing to desktop closes the sheet for good: going back to phone doesn't reopen it.
  if (!isPhone && sheetOpen) setSheetOpen(false);

  const total = list.all.length;
  const trimmedQuery = list.query.trim();

  function handleRowClick(event: MouseEvent<HTMLButtonElement>, id: string) {
    if (isPhone) {
      // iOS Safari doesn't focus a tapped button, and the sheet returns focus to the active element.
      event.currentTarget.focus({ preventScroll: true });
      setSheetOpen(true);
    }
    onPick(id);
  }

  function changePage(next: number) {
    list.setPage(next);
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

  function renderToolbar() {
    return (
      <div
        data-testid="set-new-checklist-toolbar"
        className="flex flex-col gap-3 max-[899px]:[&_button]:min-h-11 max-[899px]:[&_input]:h-11 max-[899px]:[&_select]:h-11"
      >
        <div className="flex flex-wrap items-center gap-3">
          <SearchField
            size="lg"
            label={t('canonicalSets.searchLabel')}
            placeholder={t('canonicalSets.searchPlaceholder')}
            value={list.query}
            onChange={list.setQuery}
            testId="set-new-checklist-search"
            inputRef={searchRef}
            className="min-w-0 flex-1 max-[899px]:w-full max-[899px]:flex-none"
          />
          <SortSelect
            size="lg"
            label={t('canonicalSets.sortLabel')}
            value={list.sort}
            options={CANONICAL_SETS_SORTS.map((value) => ({ value, label: t(SORT_LABEL_KEYS[value]) }))}
            onChange={list.setSort}
            testId="set-new-checklist-sort"
            className="ml-auto max-[899px]:w-full max-[899px]:justify-end"
          />
        </div>
        <FilterChipGroup wrap label={t('canonicalSets.filterGroupLabel')} testId="set-new-checklist-filter">
          {CANONICAL_SETS_FILTERS.map((value) => (
            <FilterChip
              key={value}
              buttonRef={value === 'all' ? allChipRef : undefined}
              label={t(FILTER_LABEL_KEYS[value])}
              count={list.counts[value]}
              active={list.filter === value}
              onClick={() => list.setFilter(value)}
              testId={FILTER_TESTIDS[value].chip}
              countTestId={FILTER_TESTIDS[value].count}
            />
          ))}
        </FilterChipGroup>
      </div>
    );
  }

  function renderNoMatch() {
    return (
      <div
        data-testid="set-new-checklist-no-match"
        role="status"
        className="flex flex-col items-start gap-3 rounded-[7px] border border-neutral-300 bg-neutral-100 px-5 py-6"
      >
        <p
          data-testid="set-new-checklist-no-match-title"
          className={`${HEADING_FONT} text-[21px] font-semibold text-text`}
        >
          {trimmedQuery
            ? fill(t('canonicalSets.noMatchTitle'), { query: trimmedQuery })
            : t('canonicalSets.noGroupTitle')}
        </p>
        {trimmedQuery ? (
          <>
            <p data-testid="set-new-checklist-no-match-body" className="text-sm text-neutral-700">
              {fill(t('canonicalSets.noMatchBody'), { n: total })}
            </p>
            <button
              type="button"
              data-testid="set-new-checklist-no-match-clear"
              onClick={clearSearchAndFilter}
              className={PANEL_BUTTON_CLASS}
            >
              {t('canonicalSets.noMatchClear')}
            </button>
          </>
        ) : (
          <button
            type="button"
            data-testid="set-new-checklist-no-match-show-all"
            onClick={showAll}
            className={PANEL_BUTTON_CLASS}
          >
            {t('canonicalSets.noGroupShowAll')}
          </button>
        )}
      </div>
    );
  }

  function renderRow(set: ChecklistList['items'][number]) {
    const description = set.description ? resolveLocalizedText(set.description, locale) : '';
    // Older payloads may lack coinCount.
    const coinCount = typeof set.coinCount === 'number' ? set.coinCount : null;
    const isPicked = !isPhone && picked?.id === set.id;
    return (
      <li key={set.id}>
        <button
          type="button"
          data-testid="set-new-checklist-row"
          aria-pressed={isPhone ? undefined : isPicked}
          aria-haspopup={isPhone ? 'dialog' : undefined}
          onClick={(event) => handleRowClick(event, set.id)}
          className={`${ROW_CLASS} ${
            isPicked ? 'bg-accent-100 shadow-[inset_3px_0_0_var(--color-accent)]' : 'hover:bg-surface'
          }`}
        >
          <span className="flex min-w-0 flex-col gap-0.5">
            <span
              data-testid="set-new-checklist-row-name"
              className={`${HEADING_FONT} text-[21px] font-semibold leading-[1.2]`}
            >
              {resolveLocalizedText(set.name, locale)}
            </span>
            {description && (
              <span
                data-testid="set-new-checklist-row-description"
                className="text-sm text-neutral-700 min-[900px]:truncate max-[899px]:line-clamp-2 max-[899px]:text-xs"
              >
                {description}
              </span>
            )}
          </span>
          <span className="text-right font-mono text-sm text-neutral-700 lining-nums tabular-nums">
            {coinCount !== null && (
              <>
                <span data-testid="set-new-checklist-row-count" className="max-[899px]:hidden">
                  {coinCount === 1
                    ? t('canonicalSets.coinCountOne')
                    : fill(t('canonicalSets.coinCountMany'), { n: coinCount })}
                </span>
                <span data-testid="set-new-checklist-row-count-short" className="min-[900px]:hidden">
                  {coinCount}
                </span>
              </>
            )}
          </span>
          {isPhone && (
            <span
              data-testid="set-new-checklist-row-chevron"
              aria-hidden="true"
              className="text-lg text-neutral-600"
            >
              ›
            </span>
          )}
        </button>
      </li>
    );
  }

  function renderContent() {
    if (list.status === 'loading') return <SourceListLoading />;
    if (list.status === 'error') return <SourceListError />;
    if (total === 0) {
      return (
        <p data-testid="set-new-canonical-empty" className="text-sm text-neutral-600">
          {t('canonicalSets.emptyMessage')}
        </p>
      );
    }

    const preview = { picked, detail, failed: previewFailed, onRetry: onRetryPreview, onUse };
    return (
      <div className="grid gap-6 min-[900px]:grid-cols-[minmax(0,1fr)_clamp(320px,36%,420px)] min-[900px]:items-start">
        <div className="flex min-w-0 flex-col gap-4">
          {total >= 2 && renderToolbar()}
          <div
            data-testid="set-new-checklist-results"
            ref={resultsRef}
            className="flex scroll-mt-[72px] flex-col min-[900px]:scroll-mt-[88px]"
          >
            {list.filteredTotal === 0 ? (
              renderNoMatch()
            ) : (
              <>
                <ul
                  data-testid="set-new-canonical-list"
                  className="m-0 list-none divide-y divide-neutral-200 overflow-hidden rounded-[7px] border border-neutral-300 bg-neutral-100 p-0"
                >
                  {list.items.map(renderRow)}
                </ul>
                <PublicSetsPager
                  page={list.page}
                  totalPages={list.totalPages}
                  from={list.from}
                  to={list.to}
                  total={list.filteredTotal}
                  onPageChange={changePage}
                  testIds={PAGER_TESTIDS}
                  showSinglePage
                />
              </>
            )}
          </div>
        </div>
        {isPhone ? (
          <ChecklistPreviewSheet {...preview} open={sheetOpen} onClose={() => setSheetOpen(false)} />
        ) : (
          <ChecklistPreviewPanel {...preview} />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h3 className={SUBHEADING_CLASS}>{t('setNew.chooseChecklist')}</h3>
        {list.status === 'ready' && total >= 1 && (
          <span
            data-testid="set-new-checklist-count"
            className="font-mono text-sm text-neutral-700 lining-nums tabular-nums"
          >
            {total === 1 ? t('canonicalSets.countOne') : fill(t('canonicalSets.countMany'), { n: total })}
          </span>
        )}
      </div>
      {renderContent()}
    </div>
  );
}
