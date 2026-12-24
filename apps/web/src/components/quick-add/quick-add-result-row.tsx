'use client';

import { MAX_COPIES, getCoinName, type QuickAddCoin } from '@coin-collector/shared';
import { CoinDisc } from '@/components/ui/coin-disc';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';

export type QuickAddRowPhase = 'idle' | 'saving' | 'added' | 'failed';

export interface QuickAddResultRowProps {
  coin: QuickAddCoin;
  phase: QuickAddRowPhase;
  /** Copies owned as the row shows it (0 = not owned). */
  quantity: number;
  onAdd: () => void;
  onUndo: () => void;
  onDetails: () => void;
  onRetry: () => void;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const PRIMARY_BUTTON = `inline-flex min-h-11 min-w-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-4 text-sm font-medium text-on-accent hover:bg-accent-800 disabled:cursor-default disabled:opacity-50 disabled:hover:bg-accent-700 ${FOCUS_CLASSES}`;
const SECONDARY_BUTTON = `inline-flex min-h-11 min-w-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-50 ${FOCUS_CLASSES}`;
const STATUS_TEXT = 'inline-flex min-h-11 flex-none items-center text-sm font-medium text-success';

/**
 * One coin in Quick add: its disc, what is struck on it (year and mint mark), the name, and the
 * buttons for its state. Add saves on tap (R12); an owned coin gets "+1" (R13); an added coin
 * offers Add details and Undo (R14, R15); a failed one turns red with Retry (R16).
 */
export function QuickAddResultRow({ coin, phase, quantity, onAdd, onUndo, onDetails, onRetry }: QuickAddResultRowProps) {
  const { t } = useTranslation();
  const { title } = getCoinName(coin);
  const mark = coin.mintMark === '' ? t('quickAdd.noMintMark') : coin.mintMark;
  const pending = coin.status === 'pending';

  let actions;
  if (phase === 'added' || phase === 'saving') {
    const busy = phase === 'saving';
    actions = (
      <>
        <span data-testid="quick-add-row-added" className={STATUS_TEXT}>
          {t('quickAdd.added')}
        </span>
        <button
          type="button"
          data-testid="quick-add-row-details"
          disabled={busy}
          onClick={onDetails}
          className={SECONDARY_BUTTON}
        >
          {t('coinDetail.detailsAdd')}
        </button>
        <button type="button" data-testid="quick-add-row-undo" disabled={busy} onClick={onUndo} className={SECONDARY_BUTTON}>
          {t('ui.toast.undo')}
        </button>
      </>
    );
  } else if (phase === 'failed') {
    actions = (
      <button type="button" data-testid="quick-add-row-retry" onClick={onRetry} className={SECONDARY_BUTTON}>
        {t('ui.coin.retry')}
      </button>
    );
  } else if (quantity > 0) {
    actions = (
      <>
        <span data-testid="quick-add-row-owned" className={STATUS_TEXT}>
          {t('quickAdd.owned')}
        </span>
        <button
          type="button"
          data-testid="quick-add-row-plus-one"
          aria-label={fill(t('quickAdd.plusOneLabel'), { coin: title })}
          disabled={quantity >= MAX_COPIES}
          onClick={onAdd}
          className={SECONDARY_BUTTON}
        >
          +1
        </button>
      </>
    );
  } else {
    actions = (
      <button
        type="button"
        data-testid="quick-add-row-add"
        aria-label={fill(t('quickAdd.addLabel'), { coin: title })}
        onClick={onAdd}
        className={PRIMARY_BUTTON}
      >
        {t('quickAdd.add')}
      </button>
    );
  }

  return (
    <li
      data-testid="quick-add-row"
      data-coin-id={coin.id}
      data-phase={phase}
      className={`flex flex-wrap items-center gap-3 border-b border-[var(--color-divider)] py-2.5 last:border-b-0 ${
        phase === 'failed' ? '-mx-2 rounded-[var(--radius-md)] bg-danger-bg px-2' : ''
      }`}
    >
      <CoinDisc coin={coin} side={coin.defaultSide} size={40} className="flex-none" />
      <div className="flex min-w-0 flex-1 basis-40 flex-col">
        <span
          data-testid="quick-add-row-mark"
          className="text-[13px] font-medium tabular-nums text-neutral-700 [overflow-wrap:anywhere]"
        >
          {coin.year} {coin.mintMark === '' ? `· ${mark}` : mark}
        </span>
        <span data-testid="quick-add-row-title" className="text-[15px] font-medium text-text [overflow-wrap:anywhere]">
          {title}
        </span>
        <span data-testid="quick-add-row-subtitle" className="text-[13px] text-neutral-700 [overflow-wrap:anywhere]">
          {pending ? t('coinDetail.pendingBadge') : `${coin.country} · ${coin.denomination}`}
        </span>
        {phase === 'failed' && (
          <span data-testid="quick-add-row-error" role="alert" className="text-[13px] font-medium text-danger">
            {t('quickAdd.rowFailed')}
          </span>
        )}
      </div>
      <div className="ml-auto flex flex-none flex-wrap items-center justify-end gap-2">{actions}</div>
    </li>
  );
}
