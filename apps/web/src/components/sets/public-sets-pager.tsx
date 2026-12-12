'use client';

import { getPaginationItems } from '@/lib/catalog-view';
import { useTranslation } from '@/lib/i18n/i18n-context';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

const PAGE_BUTTON_CLASS = `inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] font-mono text-sm lining-nums tabular-nums ${FOCUS_RING}`;
const ENABLED_CLASS = 'cursor-pointer border border-neutral-300 bg-card text-text hover:border-accent';
const DISABLED_CLASS = 'cursor-not-allowed border border-neutral-200 bg-card text-neutral-400';
const PHONE_BUTTON_CLASS = `inline-flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-md)] px-3 text-sm font-medium ${FOCUS_RING}`;

export interface PagerTestIds {
  root: string;
  summary: string;
  prev: string;
  page: string;
  ellipsis: string;
  next: string;
  phone: string;
  phonePrev: string;
  phoneStatus: string;
  phoneNext: string;
}

export const PUBLIC_SETS_PAGER_TEST_IDS: PagerTestIds = {
  root: 'public-sets-pagination',
  summary: 'public-sets-pagination-summary',
  prev: 'public-sets-pagination-prev',
  page: 'public-sets-pagination-page',
  ellipsis: 'public-sets-pagination-ellipsis',
  next: 'public-sets-pagination-next',
  phone: 'public-sets-pagination-phone',
  phonePrev: 'public-sets-pagination-phone-prev',
  phoneStatus: 'public-sets-pagination-phone-status',
  phoneNext: 'public-sets-pagination-phone-next',
};

export interface PublicSetsPagerProps {
  /** Current page, 1-based. */
  page: number;
  totalPages: number;
  /** "Showing {from}–{to} of {total}". */
  from: number;
  to: number;
  /** The filtered total from the response. */
  total: number;
  onPageChange: (page: number) => void;
  /** Default: the /sets/public ids. */
  testIds?: PagerTestIds;
  /** Keep the summary (at every width, without page buttons) when there is only one page. */
  showSinglePage?: boolean;
}

/**
 * Numbered pager for /sets/public and the step 1 lists of /sets/new: a desktop row on
 * getPaginationItems and a compact phone row.
 */
export function PublicSetsPager({
  page,
  totalPages,
  from,
  to,
  total,
  onPageChange,
  testIds = PUBLIC_SETS_PAGER_TEST_IDS,
  showSinglePage = false,
}: PublicSetsPagerProps) {
  const { t } = useTranslation();
  const isSinglePage = totalPages <= 1;
  if (isSinglePage && !showSinglePage) return null;

  const isFirst = page <= 1;
  const isLast = page >= totalPages;
  const goPrev = () => {
    if (!isFirst) onPageChange(page - 1);
  };
  const goNext = () => {
    if (!isLast) onPageChange(page + 1);
  };
  const summary = t('publicSets.showing')
    .replace('{from}', String(from))
    .replace('{to}', String(to))
    .replace('{total}', String(total));

  return (
    <nav aria-label="Pagination" data-testid={testIds.root} className="mt-4">
      <div className={`flex items-center justify-between gap-4${isSinglePage ? '' : ' max-[899px]:hidden'}`}>
        <p
          data-testid={testIds.summary}
          aria-live="polite"
          className="font-mono text-[13px] text-neutral-700 lining-nums tabular-nums"
        >
          {summary}
        </p>
        {!isSinglePage && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-testid={testIds.prev}
              aria-label={t('catalog.prevPage')}
              disabled={isFirst}
              onClick={goPrev}
              className={`${PAGE_BUTTON_CLASS} ${isFirst ? DISABLED_CLASS : ENABLED_CLASS}`}
            >
              ‹
            </button>
            {getPaginationItems(page, totalPages).map((item, index) =>
              item === 'ellipsis' ? (
                <span
                  key={`ellipsis-${index}`}
                  aria-hidden="true"
                  data-testid={testIds.ellipsis}
                  className="inline-flex h-10 w-10 items-center justify-center font-mono text-sm text-neutral-700"
                >
                  …
                </span>
              ) : item === page ? (
                <span
                  key={item}
                  data-testid={testIds.page}
                  aria-current="page"
                  className={`${PAGE_BUTTON_CLASS} border border-accent-700 bg-accent-700 text-on-accent`}
                >
                  {item}
                </span>
              ) : (
                <button
                  key={item}
                  type="button"
                  data-testid={testIds.page}
                  onClick={() => onPageChange(item)}
                  className={`${PAGE_BUTTON_CLASS} ${ENABLED_CLASS}`}
                >
                  {item}
                </button>
              ),
            )}
            <button
              type="button"
              data-testid={testIds.next}
              aria-label={t('catalog.nextPage')}
              disabled={isLast}
              onClick={goNext}
              className={`${PAGE_BUTTON_CLASS} ${isLast ? DISABLED_CLASS : ENABLED_CLASS}`}
            >
              ›
            </button>
          </div>
        )}
      </div>

      {!isSinglePage && (
        <div
          data-testid={testIds.phone}
          className="flex items-center justify-between gap-3 min-[900px]:hidden"
        >
          <button
            type="button"
            data-testid={testIds.phonePrev}
            disabled={isFirst}
            onClick={goPrev}
            className={`${PHONE_BUTTON_CLASS} ${isFirst ? DISABLED_CLASS : ENABLED_CLASS}`}
          >
            <span aria-hidden="true">‹ </span>
            {t('publicSets.prevShort')}
          </button>
          <span
            data-testid={testIds.phoneStatus}
            className="font-mono text-sm text-neutral-700 lining-nums tabular-nums"
          >
            {page} / {totalPages}
          </span>
          <button
            type="button"
            data-testid={testIds.phoneNext}
            disabled={isLast}
            onClick={goNext}
            className={`${PHONE_BUTTON_CLASS} ${isLast ? DISABLED_CLASS : ENABLED_CLASS}`}
          >
            {t('publicSets.nextShort')}
            <span aria-hidden="true"> ›</span>
          </button>
        </div>
      )}
    </nav>
  );
}
