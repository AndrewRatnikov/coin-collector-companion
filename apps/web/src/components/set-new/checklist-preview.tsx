'use client';

import type { ReactNode } from 'react';
import type { CanonicalSetDetail } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';
import { Sheet } from '@/components/ui/sheet';
import { Skeleton } from '@/components/ui/skeleton';
import {
  CHIP_CLASS,
  HEADING_FONT,
  PRIMARY_BUTTON_CLASS,
  SUBHEADING_CLASS,
} from '@/components/set-new/set-new-shared';
import { getShownSide } from '@/lib/coin-sides';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  countMints,
  formatCoinYearMint,
  formatYearRange,
  getCoinFullName,
  pickPreviewCoins,
  summarizeSourceCoins,
} from '@/lib/new-set-preview';

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

type PreviewVariant = 'panel' | 'sheet';

// CoinDisc has no 48px or 56px size, so a 40px disc is overridden (as in step 2's coin rows).
const VARIANTS: Record<
  PreviewVariant,
  { limit: number; grid: string; disc: string; placeholder: string; name: string; button: string }
> = {
  panel: {
    limit: 8,
    grid: 'grid-cols-4',
    disc: 'size-14! text-[56px]!',
    placeholder: 'size-14 rounded-full!',
    name: 'text-[30px]',
    button: 'self-start',
  },
  sheet: {
    limit: 6,
    grid: 'grid-cols-3',
    disc: 'size-12! text-[48px]!',
    placeholder: 'size-12 rounded-full!',
    // Room for the sheet's close button.
    name: 'pr-11 text-[26px]',
    button: 'w-full',
  },
};

/** The picked checklist as far as it is known: from the list, else from the detail. */
export interface PickedChecklist {
  id: string;
  /** Already resolved for the locale; '' until known. */
  name: string;
  description: string | null;
  coinCount: number | null;
}

export interface ChecklistPreviewProps {
  picked: PickedChecklist | null;
  detail: CanonicalSetDetail | undefined;
  /** The detail request failed and there is nothing to show from it. */
  failed: boolean;
  onRetry: () => void;
  onUse: () => void;
}

function PreviewCoins({
  picked,
  detail,
  variant,
}: {
  picked: PickedChecklist;
  detail: CanonicalSetDetail | undefined;
  variant: PreviewVariant;
}) {
  const { t } = useTranslation();
  const { limit, grid, disc, placeholder } = VARIANTS[variant];
  const gridClass = `grid gap-x-1.5 gap-y-2.5 ${grid}`;

  if (!detail) {
    return (
      <div data-testid="set-new-checklist-preview-loading" aria-busy="true" className={gridClass}>
        {Array.from({ length: Math.min(limit, picked.coinCount ?? limit) }, (_, index) => (
          <div key={index} className="flex flex-col items-center gap-1">
            <Skeleton className={placeholder} />
            <Skeleton className="h-3 w-10" />
          </div>
        ))}
      </div>
    );
  }

  const { coins, rest } = pickPreviewCoins(detail.coins, limit);
  return (
    <>
      <ul data-testid="set-new-checklist-preview-coins" className={`m-0 list-none p-0 ${gridClass}`}>
        {coins.map((coin) => (
          <li
            key={coin.id}
            data-testid="set-new-checklist-preview-coin"
            className="flex min-w-0 flex-col items-center gap-1"
          >
            <CoinDisc
              coin={coin}
              side={getShownSide(coin)}
              size={40}
              alt={getCoinFullName(coin)}
              className={disc}
            />
            <span
              data-testid="set-new-checklist-preview-coin-label"
              className="font-mono text-[11px] text-neutral-700 lining-nums tabular-nums"
            >
              {formatCoinYearMint(coin)}
            </span>
          </li>
        ))}
      </ul>
      {rest > 0 && (
        <p data-testid="set-new-checklist-preview-more" className="font-mono text-xs text-neutral-700">
          {fill(t('setNew.previewMore'), { count: rest })}
        </p>
      )}
    </>
  );
}

/** The preview's content, the same in the desktop panel and in the phone sheet. */
function PreviewBody({
  picked,
  detail,
  failed,
  variant,
}: {
  picked: PickedChecklist;
  detail: CanonicalSetDetail | undefined;
  failed: boolean;
  variant: PreviewVariant;
}) {
  const { t } = useTranslation();
  const coinCount = detail ? detail.coins.length : picked.coinCount;
  const summary = detail ? summarizeSourceCoins(detail.coins) : null;
  const yearRange = summary ? formatYearRange(summary.minYear, summary.maxYear) : '';
  const mints = detail ? countMints(detail.coins) : 0;

  return (
    <div data-testid="set-new-checklist-preview-body" className="flex flex-col gap-3.5">
      <p
        data-testid="set-new-checklist-preview-eyebrow"
        className="text-xs font-semibold uppercase tracking-[0.06em] text-accent-700"
      >
        {t('setNew.eyebrowCanonical')}
      </p>
      <h4
        data-testid="set-new-checklist-preview-name"
        className={`${HEADING_FONT} break-words font-semibold leading-[1.1] text-text ${VARIANTS[variant].name}`}
      >
        {picked.name}
      </h4>
      <div className="flex flex-wrap gap-1.5">
        {coinCount !== null && (
          <span data-testid="set-new-checklist-preview-chip-coins" className={CHIP_CLASS}>
            {coinCount === 1
              ? t('canonicalSets.coinCountOne')
              : fill(t('canonicalSets.coinCountMany'), { n: coinCount })}
          </span>
        )}
        {yearRange !== '' && (
          <span data-testid="set-new-checklist-preview-chip-years" className={CHIP_CLASS}>
            {yearRange}
          </span>
        )}
        {mints > 0 && (
          <span data-testid="set-new-checklist-preview-chip-mints" className={CHIP_CLASS}>
            {mints === 1 ? t('setNew.mintsOne') : fill(t('setNew.mintsMany'), { n: mints })}
          </span>
        )}
      </div>
      {picked.description && (
        <p
          data-testid="set-new-checklist-preview-description"
          className="text-sm leading-normal text-neutral-800"
        >
          {picked.description}
        </p>
      )}
      {failed ? (
        <p data-testid="set-new-checklist-preview-error" role="alert" className="text-sm text-danger">
          {t('common.somethingWentWrong')}
        </p>
      ) : (
        <>
          <h5 className={SUBHEADING_CLASS}>{t('setNew.previewHeading')}</h5>
          <PreviewCoins picked={picked} detail={detail} variant={variant} />
        </>
      )}
    </div>
  );
}

/** "Use this checklist", or "Try again" when the detail failed (step 2 needs the same request). */
function PreviewAction({
  failed,
  onRetry,
  onUse,
  variant,
}: Pick<ChecklistPreviewProps, 'failed' | 'onRetry' | 'onUse'> & { variant: PreviewVariant }) {
  const { t } = useTranslation();
  const layout = `min-h-11 shrink-0 cursor-pointer ${VARIANTS[variant].button} ${FOCUS_RING}`;
  if (failed) {
    return (
      <button
        key="retry"
        type="button"
        data-testid="set-new-checklist-preview-retry"
        onClick={onRetry}
        className={`rounded-[var(--radius-md)] border border-neutral-400 bg-card px-5 text-sm font-semibold text-text hover:border-accent ${layout}`}
      >
        {t('setNew.previewRetry')}
      </button>
    );
  }
  return (
    <button
      key="use"
      type="button"
      data-testid="set-new-checklist-preview-use"
      onClick={onUse}
      className={`${PRIMARY_BUTTON_CLASS} ${layout}`}
    >
      {t('setNew.useChecklist')}
    </button>
  );
}

/**
 * Desktop: a sticky panel beside the list. It is never taller than the window below the sticky
 * nav: the content scrolls inside and the button stays visible under it.
 */
export function ChecklistPreviewPanel({
  picked,
  detail,
  failed,
  onRetry,
  onUse,
}: ChecklistPreviewProps): ReactNode {
  const { t } = useTranslation();
  return (
    <section
      data-testid="set-new-checklist-preview"
      aria-label={t('setNew.previewLabel')}
      className="flex flex-col gap-3.5 rounded-[7px] border border-neutral-300 bg-card p-6 min-[900px]:sticky min-[900px]:top-[calc(88px+var(--safe-top))] min-[900px]:max-h-[calc(100dvh-112px-var(--safe-top))]"
    >
      {/* Always mounted, so that a change of text is announced. */}
      <p data-testid="set-new-checklist-preview-live" aria-live="polite" className="sr-only">
        {picked?.name ?? ''}
      </p>
      {picked ? (
        <>
          {/* Keyed by id: a new pick starts scrolled to the top. */}
          <div key={picked.id} className="min-h-0 overflow-y-auto">
            <PreviewBody picked={picked} detail={detail} failed={failed} variant="panel" />
          </div>
          <PreviewAction failed={failed} onRetry={onRetry} onUse={onUse} variant="panel" />
        </>
      ) : (
        <div data-testid="set-new-checklist-preview-empty" className="flex flex-col gap-3.5">
          <p className={`${HEADING_FONT} text-2xl font-semibold leading-[1.15] text-text`}>
            {t('setNew.previewEmptyTitle')}
          </p>
          <p className="text-sm leading-normal text-neutral-700">{t('setNew.previewEmptyBody')}</p>
        </div>
      )}
    </section>
  );
}

/** Phone: the same content in a bottom sheet named after the checklist. */
export function ChecklistPreviewSheet({
  picked,
  detail,
  failed,
  onRetry,
  onUse,
  open,
  onClose,
}: ChecklistPreviewProps & { open: boolean; onClose: () => void }): ReactNode {
  const { t } = useTranslation();
  return (
    <Sheet
      side="bottom"
      open={open}
      onClose={onClose}
      title={picked?.name || t('setNew.previewLabel')}
      footer={
        picked && <PreviewAction failed={failed} onRetry={onRetry} onUse={onUse} variant="sheet" />
      }
    >
      {picked && <PreviewBody picked={picked} detail={detail} failed={failed} variant="sheet" />}
    </Sheet>
  );
}
