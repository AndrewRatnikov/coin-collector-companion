'use client';

import { getPaginationItems } from '@/lib/catalog-view';
import { useTranslation } from '@/lib/i18n/i18n-context';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

const PAGE_BUTTON_CLASS = `inline-flex h-10 w-10 items-center justify-center rounded-[var(--radius-md)] font-mono text-sm lining-nums tabular-nums ${FOCUS_RING}`;
const ENABLED_CLASS = 'cursor-pointer border border-neutral-300 bg-card text-text hover:border-accent';
const DISABLED_CLASS = 'cursor-not-allowed border border-neutral-200 bg-card text-neutral-400';
const PHONE_BUTTON_CLASS = `inline-flex min-h-11 items-center justify-center gap-1 rounded-[var(--radius-md)] px-3 text-sm font-medium ${FOCUS_RING}`;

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
}

/** Numbered pager for /sets/public: a desktop row on getPaginationItems and a compact phone row. */
export function PublicSetsPager({ page, totalPages, from, to, total, onPageChange }: PublicSetsPagerProps) {
  const { t } = useTranslation();
  if (totalPages <= 1) return null;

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
    <nav aria-label="Pagination" data-testid="public-sets-pagination" className="mt-4">
      <div className="flex items-center justify-between gap-4 max-[899px]:hidden">
        <p
          data-testid="public-sets-pagination-summary"
          aria-live="polite"
          className="font-mono text-[13px] text-neutral-700 lining-nums tabular-nums"
        >
          {summary}
        </p>
        <div className="flex items-center gap-1">
          <button
            type="button"
            data-testid="public-sets-pagination-prev"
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
                data-testid="public-sets-pagination-ellipsis"
                className="inline-flex h-10 w-10 items-center justify-center font-mono text-sm text-neutral-700"
              >
                …
              </span>
            ) : item === page ? (
              <span
                key={item}
                data-testid="public-sets-pagination-page"
                aria-current="page"
                className={`${PAGE_BUTTON_CLASS} border border-accent-700 bg-accent-700 text-on-accent`}
              >
                {item}
              </span>
            ) : (
              <button
                key={item}
                type="button"
                data-testid="public-sets-pagination-page"
                onClick={() => onPageChange(item)}
                className={`${PAGE_BUTTON_CLASS} ${ENABLED_CLASS}`}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            data-testid="public-sets-pagination-next"
            aria-label={t('catalog.nextPage')}
            disabled={isLast}
            onClick={goNext}
            className={`${PAGE_BUTTON_CLASS} ${isLast ? DISABLED_CLASS : ENABLED_CLASS}`}
          >
            ›
          </button>
        </div>
      </div>

      <div
        data-testid="public-sets-pagination-phone"
        className="flex items-center justify-between gap-3 min-[900px]:hidden"
      >
        <button
          type="button"
          data-testid="public-sets-pagination-phone-prev"
          disabled={isFirst}
          onClick={goPrev}
          className={`${PHONE_BUTTON_CLASS} ${isFirst ? DISABLED_CLASS : ENABLED_CLASS}`}
        >
          <span aria-hidden="true">‹ </span>
          {t('publicSets.prevShort')}
        </button>
        <span
          data-testid="public-sets-pagination-phone-status"
          className="font-mono text-sm text-neutral-700 lining-nums tabular-nums"
        >
          {page} / {totalPages}
        </span>
        <button
          type="button"
          data-testid="public-sets-pagination-phone-next"
          disabled={isLast}
          onClick={goNext}
          className={`${PHONE_BUTTON_CLASS} ${isLast ? DISABLED_CLASS : ENABLED_CLASS}`}
        >
          {t('publicSets.nextShort')}
          <span aria-hidden="true"> ›</span>
        </button>
      </div>
    </nav>
  );
}
