'use client';

import Link from 'next/link';
import { PlaceholderCoin } from '@/components/ui/placeholder-coin';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { CARD_CLASSNAME, FOCUS_RING } from './stats-shared';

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

/** Skeletons for the tiles, the chips and one card; `slow` adds the "Waking the server" line. */
export function StatsLoading({ slow }: { slow: boolean }) {
  const { t } = useTranslation();
  return (
    <>
      <div
        data-testid="stats-loading"
        aria-busy="true"
        aria-label={t('stats.loadingLabel')}
        className="flex flex-col gap-[20px]"
      >
        <div className="grid grid-cols-2 gap-[16px] rounded-[var(--radius-lg)] bg-surface px-[18px] py-[16px] min-[900px]:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => (
            <div key={index} className="flex min-w-0 flex-col gap-[8px]">
              <Skeleton className="h-[24px] w-[60px]" />
              <Skeleton className="h-[12px] w-4/5" />
            </div>
          ))}
        </div>
        <div className="flex gap-[8px] overflow-hidden">
          <Skeleton className="h-11 w-[96px] flex-none rounded-full" />
          <Skeleton className="h-11 w-[160px] flex-none rounded-full" />
          <Skeleton className="h-11 w-[84px] flex-none rounded-full" />
        </div>
        <div className={CARD_CLASSNAME}>
          <Skeleton className="h-[26px] w-[110px]" />
          <Skeleton className="h-11 w-full" />
          <Skeleton className="h-[16px] w-4/5" />
          <Skeleton className="h-[200px] w-full" />
        </div>
      </div>
      <ServerWakingNotice show={slow} />
    </>
  );
}

export function StatsError({ onRetry }: { onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <div
      data-testid="stats-error"
      role="alert"
      className="flex flex-wrap items-start gap-3 rounded-[var(--radius-lg)] border border-danger-line bg-danger-bg px-4 py-[14px] text-danger"
    >
      <AlertIcon />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <b className="font-semibold">{t('stats.errorTitle')}</b>
        <span className="text-sm">{t('stats.errorBody')}</span>
      </div>
      <button
        type="button"
        data-testid="stats-retry"
        onClick={onRetry}
        className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[13px] font-medium text-text hover:border-accent ${FOCUS_RING}`}
      >
        {t('stats.retry')}
      </button>
    </div>
  );
}

/** No coins yet: the CollectionEmpty pattern, with Go to My sets and Import from CSV. */
export function StatsEmpty() {
  const { t } = useTranslation();
  return (
    <section
      data-testid="stats-empty"
      aria-labelledby="stats-empty-title"
      className="rounded-[var(--radius-lg)] border border-neutral-300 bg-card p-[clamp(20px,4vw,36px)]"
    >
      <div className="flex flex-wrap items-center gap-7">
        <div aria-hidden="true" className="flex flex-none">
          <PlaceholderCoin denomination="10 Hryvnias" material="Brass" size={72} />
          <PlaceholderCoin
            denomination="1 Cent"
            material="Copper"
            size={72}
            missing
            className="-ml-[18px]"
          />
          <PlaceholderCoin
            denomination="5 Kopiyok"
            material="Steel"
            size={72}
            className="-ml-[18px]"
          />
        </div>
        <div className="flex min-w-0 flex-[1_1_360px] flex-col gap-2">
          <h2
            id="stats-empty-title"
            data-testid="stats-empty-title"
            className="text-[32px] leading-[1.1] text-text"
          >
            {t('stats.emptyTitle')}
          </h2>
          <p className="max-w-[560px] text-[15px] text-neutral-800">{t('stats.emptyBody')}</p>
          <p data-testid="stats-empty-import-sources" className="max-w-[560px] text-[13px] text-neutral-600">
            {t('collection.importSources')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Link
            data-testid="stats-empty-primary"
            href="/dashboard"
            className={`inline-flex min-h-12 items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-[15px] font-medium text-on-accent hover:bg-accent-800 ${FOCUS_RING}`}
          >
            {t('collection.emptyPrimaryCta')}
          </Link>
          <Link
            data-testid="stats-empty-import"
            href="/collection/import"
            className={`inline-flex min-h-12 items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-[15px] font-medium text-text hover:border-accent ${FOCUS_RING}`}
          >
            {t('collection.importLink')}
          </Link>
        </div>
      </div>
    </section>
  );
}
