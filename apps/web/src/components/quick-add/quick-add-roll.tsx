'use client';

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { CollectionAdditionRequest, QuickAddCoin, QuickAddCoinType } from '@coin-collector/shared';
import { CoinTypeList } from '@/components/quick-add/coin-type-list';
import { RollGrid } from '@/components/quick-add/roll-grid';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { Skeleton } from '@/components/ui/skeleton';
import { ApiError } from '@/lib/api-client';
import { fill } from '@/lib/fill-template';
import { useAddCopies, useQuickAddTypeCoins, useQuickAddTypes, useUndoAddition } from '@/lib/hooks/use-quick-add';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  buildRollGrid,
  firstRowOfYear,
  rollAdditionItems,
  rollTotals,
  setCellCount,
  type RollCounts,
} from '@/lib/roll-grid';

export interface QuickAddRollProps {
  /** The sheet's footer, where the Save button goes. */
  footerEl: HTMLElement | null;
  /** Unsaved coins on the grid and whether a save is running, for the sheet's close rules (R26, R27). */
  onStateChange: (state: { unsaved: number; saving: boolean }) => void;
  /** Asks the discard question; `onConfirm` runs when the user discards. */
  confirmDiscard: (count: number, onConfirm: () => void) => void;
  /** Closes the sheet (the saved screen's Done). */
  onDone: () => void;
}

type Stage = 'pick' | 'grid' | 'saved';

interface SavedRoll {
  id: string;
  coins: number;
  cells: number;
  newToYou: number;
  mode: 'year' | 'design';
  typeName: string;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const PRIMARY_BUTTON = `inline-flex min-h-11 w-full cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-sm font-medium text-on-accent hover:bg-accent-800 disabled:cursor-default disabled:opacity-50 disabled:hover:bg-accent-700 ${FOCUS_CLASSES}`;
const SECONDARY_BUTTON = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-50 ${FOCUS_CLASSES}`;

/** A save whose outcome is unknown (server error, lost connection, timeout): it may have landed. */
function isUnknownOutcome(error: unknown): boolean {
  return !(error instanceof ApiError) || error.status === 0 || error.status >= 500;
}

function newId(): string {
  return crypto.randomUUID();
}

/**
 * "A roll or pile" (R21 to R30): pick a coin type, tap the grid once per coin, save everything in
 * one all-or-nothing request. After an unknown outcome the numbers are locked and "Try again"
 * resends the identical request with the same id, so it can never add twice (D5).
 */
export function QuickAddRoll({ footerEl, onStateChange, confirmDiscard, onDone }: QuickAddRollProps) {
  const { t } = useTranslation();
  const yearSelectId = useId();
  const typesQuery = useQuickAddTypes();
  const addMutation = useAddCopies();
  const undoMutation = useUndoAddition();

  const [stage, setStage] = useState<Stage>('pick');
  const [type, setType] = useState<QuickAddCoinType | null>(null);
  const [counts, setCounts] = useState<RollCounts>({});
  const [activeCoinId, setActiveCoinId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [locked, setLocked] = useState(false);
  const [message, setMessage] = useState<'failed' | 'capped' | null>(null);
  const [saved, setSaved] = useState<SavedRoll | null>(null);
  const [undoing, setUndoing] = useState(false);
  const [undoFailed, setUndoFailed] = useState(false);
  // The request of an unknown-outcome save: "Try again" resends exactly this (same id, same items).
  const pendingRequestRef = useRef<CollectionAdditionRequest | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const coinsQuery = useQuickAddTypeCoins(stage === 'pick' ? null : type);
  const coins = coinsQuery.data?.coins;
  const grid = useMemo(() => (coins ? buildRollGrid(coins) : null), [coins]);
  const totals = grid ? rollTotals(grid, counts) : { coins: 0, cells: 0, newToYou: 0 };
  const unsaved = stage === 'grid' ? totals.coins : 0;

  const savingSlowly = useSlowLoading(saving);
  const showWaking = useSlowLoading(stage === 'pick' ? typesQuery.isPending : stage === 'grid' && coinsQuery.isPending);

  useEffect(() => {
    onStateChange({ unsaved, saving });
  }, [unsaved, saving, onStateChange]);

  function resetToPicker() {
    setStage('pick');
    setType(null);
    setCounts({});
    setActiveCoinId(null);
    setLocked(false);
    setMessage(null);
    setSaved(null);
    setUndoFailed(false);
    pendingRequestRef.current = null;
  }

  function pick(next: QuickAddCoinType) {
    setType(next);
    setCounts({});
    setActiveCoinId(null);
    setLocked(false);
    setMessage(null);
    pendingRequestRef.current = null;
    setStage('grid');
  }

  function changeType() {
    if (saving) return;
    if (totals.coins > 0) confirmDiscard(totals.coins, resetToPicker);
    else resetToPicker();
  }

  function tap(coin: QuickAddCoin) {
    if (locked || saving) return;
    setActiveCoinId(coin.id);
    setCounts((current) => setCellCount(current, coin, (current[coin.id] ?? 0) + 1));
  }

  function setCount(coin: QuickAddCoin, n: number) {
    if (locked || saving) return;
    setCounts((current) => setCellCount(current, coin, n));
  }

  function goToYear(value: string) {
    if (!grid || value === '') return;
    const key = firstRowOfYear(grid, Number(value));
    if (key === null) return;
    const rows = gridRef.current?.querySelectorAll<HTMLElement>('[data-testid="roll-grid-row"]') ?? [];
    const row = Array.from(rows).find((el) => el.getAttribute('data-row-key') === key);
    row?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }

  async function save() {
    if (!grid || !type || saving) return;
    const request: CollectionAdditionRequest = pendingRequestRef.current ?? {
      id: newId(),
      items: rollAdditionItems(grid, counts),
    };
    if (request.items.length === 0) return;
    // R29: the summary uses the "have" counts from before this save.
    const summary = rollTotals(grid, counts);
    setSaving(true);
    setMessage(null);
    try {
      await addMutation.mutateAsync(request);
    } catch (error) {
      setSaving(false);
      if (isUnknownOutcome(error)) {
        pendingRequestRef.current = request;
        setLocked(true);
        setMessage('failed');
        return;
      }
      pendingRequestRef.current = null;
      setLocked(false);
      if (error instanceof ApiError && error.status === 409) {
        // Something passed 9,999 since the grid loaded: reload and lower each number to what fits.
        const fresh = await coinsQuery.refetch();
        const freshCoins = fresh.data?.coins ?? [];
        setCounts((current) => {
          let next = current;
          for (const coin of freshCoins) {
            const n = next[coin.id];
            if (n !== undefined) next = setCellCount(next, coin, n);
          }
          return next;
        });
        setMessage('capped');
      } else {
        setMessage('failed');
      }
      return;
    }
    pendingRequestRef.current = null;
    setSaving(false);
    setLocked(false);
    setSaved({
      id: request.id,
      coins: summary.coins,
      cells: summary.cells,
      newToYou: summary.newToYou,
      mode: grid.mode,
      typeName: type.name,
    });
    setUndoFailed(false);
    setStage('saved');
  }

  async function undo() {
    if (!saved || undoing) return;
    setUndoing(true);
    setUndoFailed(false);
    try {
      // D4: the roll's Undo also removes coins that were new and have gained details since.
      await undoMutation.mutateAsync({ id: saved.id, removeDetails: true });
    } catch {
      setUndoing(false);
      setUndoFailed(true);
      return;
    }
    setUndoing(false);
    setSaved(null);
    setMessage(null);
    setStage('grid');
  }

  function loadFailed(retry: () => void) {
    return (
      <div role="alert" className="flex flex-wrap items-center gap-3 py-2 text-sm text-danger">
        <span>{t('quickAdd.loadFailed')}</span>
        <button type="button" onClick={retry} className={SECONDARY_BUTTON}>
          {t('setPage.tryAgain')}
        </button>
      </div>
    );
  }

  let body;
  if (stage === 'pick') {
    if (typesQuery.isPending) body = <ListSkeleton rows={4} />;
    else if (typesQuery.isError) body = loadFailed(() => void typesQuery.refetch());
    else body = <CoinTypeList types={typesQuery.data.types} recent={typesQuery.data.recent} onPick={pick} />;
  } else if (stage === 'saved' && saved) {
    const summaryKey =
      saved.mode === 'design'
        ? saved.cells === 1
          ? 'quickAdd.savedDesignsOne'
          : 'quickAdd.savedDesigns'
        : saved.cells === 1
          ? 'quickAdd.savedDatesOne'
          : 'quickAdd.savedDates';
    body = (
      <div data-testid="quick-add-roll-saved" className="flex flex-col items-start gap-3 py-2">
        <h3 data-testid="quick-add-roll-saved-count" className="text-lg font-semibold text-text">
          {saved.coins === 1 ? t('quickAdd.savedOne') : fill(t('quickAdd.saved'), { n: saved.coins })}
        </h3>
        <p data-testid="quick-add-roll-saved-summary" className="text-sm text-neutral-700 [overflow-wrap:anywhere]">
          {fill(t(summaryKey), { type: saved.typeName, n: saved.cells, m: saved.newToYou })}
        </p>
        {undoFailed && (
          <p data-testid="quick-add-roll-undo-failed" role="alert" className="text-sm font-medium text-danger">
            {t('quickAdd.undoFailed')}
          </p>
        )}
        <div className="flex w-full flex-wrap gap-2">
          <button
            type="button"
            data-testid="quick-add-roll-undo"
            disabled={undoing}
            onClick={() => void undo()}
            className={SECONDARY_BUTTON}
          >
            {t('ui.toast.undo')}
          </button>
          <button
            type="button"
            data-testid="quick-add-roll-another"
            disabled={undoing}
            onClick={resetToPicker}
            className={SECONDARY_BUTTON}
          >
            {t('quickAdd.another')}
          </button>
          <button
            type="button"
            data-testid="quick-add-roll-done"
            disabled={undoing}
            onClick={onDone}
            className={`${PRIMARY_BUTTON} min-[480px]:w-auto`}
          >
            {t('quickAdd.done')}
          </button>
        </div>
      </div>
    );
  } else {
    let gridBody;
    if (coinsQuery.isPending) {
      gridBody = (
        <div data-testid="quick-add-roll-loading" aria-hidden="true" className="flex flex-col gap-2">
          {Array.from({ length: 5 }, (_, index) => (
            <Skeleton key={index} className="h-11 w-full" />
          ))}
        </div>
      );
    } else if (coinsQuery.isError || !grid) {
      gridBody = loadFailed(() => void coinsQuery.refetch());
    } else {
      const years = Array.from(new Set(grid.rows.map((row) => row.year)));
      gridBody = (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={yearSelectId} className="text-sm font-medium text-text">
              {t('quickAdd.goToYear')}
            </label>
            <select
              id={yearSelectId}
              data-testid="quick-add-roll-go-to-year"
              value=""
              disabled={saving}
              onChange={(event) => goToYear(event.target.value)}
              className="h-11 rounded-[var(--radius-md)] border border-neutral-400 bg-card px-2 text-sm text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-accent-700"
            >
              <option value="">–</option>
              {years.map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div ref={gridRef}>
            <RollGrid
              grid={grid}
              counts={counts}
              activeCoinId={activeCoinId}
              locked={locked}
              disabled={saving}
              onTap={tap}
              onSetCount={setCount}
            />
          </div>
        </>
      );
    }
    body = (
      <div className="flex min-w-0 flex-col gap-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 flex-1 basis-48">
            <h3 className="text-[17px] font-semibold text-text [overflow-wrap:anywhere]">{type?.name}</h3>
            <p data-testid="quick-add-roll-hint" className="text-sm text-neutral-700 [overflow-wrap:anywhere]">
              {(grid ? grid.mode === 'design' : type?.byDesign === true)
                ? t('quickAdd.rollHintDesign')
                : t('quickAdd.rollHintDate')}
            </p>
          </div>
          <button
            type="button"
            data-testid="quick-add-roll-change-type"
            disabled={saving}
            onClick={changeType}
            className={SECONDARY_BUTTON}
          >
            {t('quickAdd.changeType')}
          </button>
        </div>
        {gridBody}
      </div>
    );
  }

  const saveLabel = saving
    ? t('quickAdd.saving')
    : locked
      ? t('setPage.tryAgain')
      : totals.coins === 0
        ? t('quickAdd.save')
        : totals.coins === 1
          ? t('quickAdd.saveOne')
          : fill(t('quickAdd.saveMany'), { n: totals.coins });

  const footer =
    stage === 'grid' && grid && !coinsQuery.isError ? (
      <div className="flex flex-col gap-2">
        {message === 'failed' && (
          <p data-testid="quick-add-roll-failed" role="alert" className="text-sm font-medium text-danger">
            {t('quickAdd.rollFailed')}
          </p>
        )}
        {message === 'capped' && (
          <p data-testid="quick-add-roll-capped" role="alert" className="text-sm font-medium text-danger">
            {t('quickAdd.capReached')}
          </p>
        )}
        <ServerWakingNotice show={savingSlowly} />
        <button
          type="button"
          data-testid="quick-add-roll-save"
          disabled={saving || (!locked && totals.coins === 0)}
          aria-busy={saving || undefined}
          onClick={() => void save()}
          className={PRIMARY_BUTTON}
        >
          {saveLabel}
        </button>
      </div>
    ) : null;

  return (
    <div data-testid="quick-add-roll" className="flex min-w-0 flex-col gap-3">
      {body}
      <ServerWakingNotice show={showWaking} />
      {footerEl && footer && createPortal(footer, footerEl)}
    </div>
  );
}
