'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { getMySetStatus } from '@/lib/my-sets';

export interface SetRowProps {
  href: string;
  /** Already resolved for the locale. */
  name: string;
  /** Translated source label; omitted for sets not cloned from anything. */
  source?: string;
  ownedCount: number;
  totalCount: number;
  /** Coins left out of the counts; with a total of 0 the row explains itself instead of showing progress. */
  notCountedCount?: number;
  nextMissingTitle?: string | null;
}

// One DOM for both widths. Phone: name and badge, then the bar, then owned and percent.
// Desktop (900px and up): one line of name, bar, owned, percent, badge and chevron.
const ROW_GRID_CLASS = [
  'grid min-h-11 items-center gap-x-3 gap-y-2 px-4 py-[13px]',
  'grid-cols-[minmax(0,1fr)_auto]',
  "[grid-template-areas:'name_badge'_'bar_bar'_'owned_pct']",
  'min-[900px]:grid-cols-[minmax(0,1fr)_180px_120px_44px_96px_16px] min-[900px]:gap-[18px] min-[900px]:px-[18px] min-[900px]:py-[11px]',
  "min-[900px]:[grid-template-areas:'name_bar_owned_pct_badge_chevron']",
].join(' ');

const MONO_NUMBER = 'font-mono font-medium lining-nums tabular-nums';

function ChevronIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      aria-hidden="true"
      className="[grid-area:chevron] text-neutral-500 max-[899px]:hidden"
    >
      <path d="M6 3.5 10.5 8 6 12.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** One set in the My sets list: a single link with name, progress bar, owned count and status pill. */
export function SetRow({
  href,
  name,
  source,
  ownedCount,
  totalCount,
  notCountedCount,
  nextMissingTitle,
}: SetRowProps) {
  const { t } = useTranslation();
  const status = getMySetStatus({ ownedCount, totalCount, notCountedCount });
  const complete = status === 'complete';
  // Same rounding as the API's gap view.
  const pct = totalCount === 0 ? 0 : Math.round((ownedCount / totalCount) * 100);
  const progressLabel = complete
    ? t('ui.setCard.complete')
    : t('ui.setCard.percentComplete').split('{pct}').join(String(pct));
  const showNext = status === 'in-progress' && Boolean(nextMissingTitle);

  return (
    <Link
      data-testid="set-row"
      data-status={status}
      href={href}
      className={`${ROW_GRID_CLASS} text-text hover:bg-surface focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent-700`}
    >
      <span className="[grid-area:name] flex min-w-0 flex-col gap-0.5">
        <span
          data-testid="set-row-name"
          className="min-w-0 truncate font-heading text-[20px] leading-[1.2] font-semibold"
        >
          {name}
        </span>
        {(source || showNext) && (
          <span data-testid="set-row-sub" className="min-w-0 truncate text-xs text-neutral-700 max-[899px]:hidden">
            {source && <span data-testid="set-row-source">{source}</span>}
            {source && showNext && ' · '}
            {showNext && (
              <span data-testid="set-row-next">
                {t('ui.setCard.next')} {nextMissingTitle}
              </span>
            )}
          </span>
        )}
      </span>

      {status === 'not-counted' ? (
        // Takes the place of the bar, the numbers and (on desktop) the badge.
        <span
          data-testid="set-row-no-counted"
          className="[grid-area:bar/bar/pct/pct] text-[13px] text-neutral-800 min-[900px]:[grid-area:bar/bar/badge/badge]"
        >
          {t('setProgress.noCounted')}
        </span>
      ) : (
        <>
          <span
            data-testid="set-row-progress"
            role="progressbar"
            aria-valuenow={pct}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={progressLabel}
            className="[grid-area:bar] block h-1.5 overflow-hidden rounded bg-neutral-300 min-[900px]:h-2"
          >
            <span
              data-testid="set-row-progress-fill"
              className={`block h-full ${complete ? 'bg-accent-700' : 'bg-accent'}`}
              style={{ width: `${pct}%` }}
            />
          </span>

          <span
            data-testid="set-row-owned"
            className="[grid-area:owned] text-[13px] whitespace-nowrap text-neutral-800"
          >
            <span className={MONO_NUMBER}>{ownedCount}</span> {t('ui.setCard.of')}{' '}
            <span className={MONO_NUMBER}>{totalCount}</span> {t('ui.setCard.owned')}
          </span>

          <span
            data-testid="set-row-percent"
            className={`[grid-area:pct] justify-self-end text-right text-[13px] text-neutral-800 ${MONO_NUMBER}`}
          >
            {pct}%
          </span>

          <span className="[grid-area:badge] flex shrink-0 justify-end justify-self-end whitespace-nowrap">
            {status === 'in-progress' && <Badge variant="missing" count={totalCount - ownedCount} />}
            {status === 'complete' && <Badge variant="complete" />}
            {status === 'empty' && (
              <span
                data-testid="set-row-no-coins"
                className="inline-flex h-[22px] shrink-0 items-center rounded-full border border-neutral-300 bg-surface px-2 text-xs leading-none font-medium whitespace-nowrap text-neutral-800"
              >
                {t('dashboard.badgeNoCoins')}
              </span>
            )}
          </span>
        </>
      )}

      <ChevronIcon />
    </Link>
  );
}

/** Loading placeholder with the same padding, height and grid areas as SetRow. */
export function SetRowSkeleton() {
  return (
    <div data-testid="set-row-skeleton" aria-hidden="true" className={ROW_GRID_CLASS}>
      <Skeleton className="[grid-area:name] h-5 w-3/5" />
      <Skeleton className="[grid-area:bar] h-1.5 w-full min-[900px]:h-2" />
      <Skeleton className="[grid-area:owned] h-3 w-24" />
      <Skeleton className="[grid-area:pct] h-3 w-8 justify-self-end" />
      <Skeleton className="[grid-area:badge] h-[22px] w-20 justify-self-end" />
    </div>
  );
}
