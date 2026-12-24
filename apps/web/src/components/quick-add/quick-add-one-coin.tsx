'use client';

import { useEffect, useId, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import {
  MAX_COPIES,
  QUICK_ADD_RESULT_LIMIT,
  getCoinName,
  type CollectionAdditionRequest,
  type OwnershipValues,
  type QuickAddCoin,
  type QuickAddCoinType,
  type UserSetListItem,
} from '@coin-collector/shared';
import SubmitCoinForm from '@/components/catalog/submit-coin-form';
import { QuickAddDetails } from '@/components/quick-add/quick-add-details';
import { QuickAddResultRow, type QuickAddRowPhase } from '@/components/quick-add/quick-add-result-row';
import { QuickAddSetMissing } from '@/components/quick-add/quick-add-set-missing';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ListSkeleton } from '@/components/ui/list-skeleton';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { ApiError } from '@/lib/api-client';
import { ownershipValuesOf } from '@/lib/coin-details';
import { fill } from '@/lib/fill-template';
import { useAddCopies, useQuickAddSearch, useQuickAddTypes, useUndoAddition } from '@/lib/hooks/use-quick-add';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useUserSets } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { resolveLocalizedText } from '@/lib/i18n/translate-field';
import { currentAccountId, pickRecentSets, readRecentSets } from '@/lib/quick-add-recent-sets';

export interface QuickAddOneCoinProps {
  /** The search field; the sheet focuses it on open (R4). */
  searchRef: RefObject<HTMLInputElement | null>;
  /** The sheet's footer, where the counter and Done go. */
  footerEl: HTMLElement | null;
  /** Coins added since the sheet opened (kept by the sheet, so switching tabs keeps it). */
  addedCount: number;
  onCountChange: (delta: number) => void;
  /** A dialog is open on top of the sheet (Escape then only closes the dialog). */
  onDialogChange: (open: boolean) => void;
  onDone: () => void;
}

/** R19: shown when present, in this order, before anything is recent. */
const POPULAR_COIN_TYPES: readonly string[] = [
  'Lincoln Wheat Cent',
  '50 State Quarters',
  'Morgan Dollar',
  'Jefferson Nickel',
];
const POPULAR_COUNTRY = 'USA';

interface RowState {
  phase: QuickAddRowPhase;
  /** The addition behind the current tap: Retry resends it as is, Undo takes it back. */
  request: CollectionAdditionRequest | null;
  /** Copies owned before the tap, for Undo. */
  baseQuantity: number;
  /** Copies owned as the row shows them now. */
  quantity: number;
  values: OwnershipValues | null;
}

type View = { kind: 'search' } | { kind: 'submit' } | { kind: 'set'; set: UserSetListItem };

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const SECONDARY_BUTTON = `inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-50 ${FOCUS_CLASSES}`;
const PICK_ROW = `flex min-h-11 w-full cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-0.5 rounded-[var(--radius-md)] px-3 py-2 text-left hover:bg-neutral-100 ${FOCUS_CLASSES}`;
const SECTION_HEADING = 'text-[13px] font-medium uppercase tracking-wide text-neutral-700';

/**
 * The "One coin" tab: a search that reads years, mint marks and words (R5 to R11), recent coin
 * types and sets before typing (R17 to R20), and result rows that save on tap (R12 to R16).
 */
export function QuickAddOneCoin({
  searchRef,
  footerEl,
  addedCount,
  onCountChange,
  onDialogChange,
  onDone,
}: QuickAddOneCoinProps) {
  const { t, locale } = useTranslation();
  const searchId = useId();
  const [text, setText] = useState('');
  const [view, setView] = useState<View>({ kind: 'search' });
  const [rows, setRows] = useState<Readonly<Record<string, RowState>>>({});
  const [detailsFor, setDetailsFor] = useState<{ coin: QuickAddCoin; values: OwnershipValues } | null>(null);
  const [undoConfirm, setUndoConfirm] = useState<QuickAddCoin | null>(null);
  const [undoFailed, setUndoFailed] = useState(false);

  const search = useQuickAddSearch(text);
  const typesQuery = useQuickAddTypes();
  const userSetsQuery = useUserSets();
  const addMutation = useAddCopies();
  const undoMutation = useUndoAddition();

  const trimmed = text.trim();
  const searching = trimmed !== '';
  const resultsLoading = searching && (search.isDebouncing || search.isPending);
  const showWaking = useSlowLoading(resultsLoading || (!searching && typesQuery.isPending));

  useEffect(() => {
    onDialogChange(undoConfirm !== null);
  }, [undoConfirm, onDialogChange]);

  function changeText(next: string) {
    setText(next);
    // "✓ Added" lasts until the search text changes (R14); the counter keeps counting.
    setRows({});
    setUndoFailed(false);
  }

  function pickTypeName(name: string) {
    changeText(`${name} `);
    searchRef.current?.focus();
  }

  function updateRow(coinId: string, requestId: string, change: (row: RowState) => RowState) {
    setRows((current) => {
      const row = current[coinId];
      // The row was reset (new text) or tapped again since: this answer is no longer shown.
      if (row?.request?.id !== requestId) return current;
      return { ...current, [coinId]: change(row) };
    });
  }

  async function send(coin: QuickAddCoin, request: CollectionAdditionRequest) {
    try {
      const response = await addMutation.mutateAsync(request);
      const item = response.items.find((entry) => entry.coinId === coin.id);
      updateRow(coin.id, request.id, (row) => ({
        ...row,
        phase: 'added',
        quantity: item?.quantity ?? row.baseQuantity + 1,
        values: item ? ownershipValuesOf(item) : null,
      }));
      searchRef.current?.select();
    } catch (error) {
      onCountChange(-1);
      if (error instanceof ApiError && error.status === 409) {
        // Copies limit reached: the coin is at 9,999, so "+1" is off and the tap isn't counted.
        updateRow(coin.id, request.id, (row) => ({
          ...row,
          phase: 'idle',
          request: null,
          quantity: MAX_COPIES,
          baseQuantity: MAX_COPIES,
        }));
        return;
      }
      updateRow(coin.id, request.id, (row) => ({ ...row, phase: 'failed' }));
    }
  }

  function quantityOf(coin: QuickAddCoin): number {
    return rows[coin.id]?.quantity ?? coin.quantity;
  }

  function add(coin: QuickAddCoin) {
    const base = quantityOf(coin);
    if (base >= MAX_COPIES) return;
    const request: CollectionAdditionRequest = {
      id: crypto.randomUUID(),
      items: [{ coinId: coin.id, copies: 1 }],
    };
    setUndoFailed(false);
    setRows((current) => ({
      ...current,
      [coin.id]: { phase: 'saving', request, baseQuantity: base, quantity: base + 1, values: null },
    }));
    // Counted at once; taken back if the save fails.
    onCountChange(1);
    void send(coin, request);
  }

  function retry(coin: QuickAddCoin) {
    const row = rows[coin.id];
    if (!row?.request) return;
    const { request } = row;
    setRows((current) => ({ ...current, [coin.id]: { ...row, phase: 'saving' } }));
    onCountChange(1);
    // Same id: if the first try did land, the API answers with what it saved and adds nothing.
    void send(coin, request);
  }

  async function undo(coin: QuickAddCoin, removeDetails: boolean) {
    const row = rows[coin.id];
    if (!row?.request || row.phase !== 'added') return;
    const { request } = row;
    setUndoFailed(false);
    try {
      await undoMutation.mutateAsync({ id: request.id, removeDetails });
    } catch (error) {
      if (!removeDetails && error instanceof ApiError && error.status === 409) {
        setUndoConfirm(coin);
        return;
      }
      setUndoFailed(true);
      return;
    }
    updateRow(coin.id, request.id, (current) => ({
      phase: 'idle',
      request: null,
      baseQuantity: current.baseQuantity,
      quantity: current.baseQuantity,
      values: null,
    }));
    onCountChange(-1);
  }

  function renderRow(coin: QuickAddCoin, keyPrefix = '') {
    const row = rows[coin.id];
    return (
      <QuickAddResultRow
        key={`${keyPrefix}${coin.id}`}
        coin={coin}
        phase={row?.phase ?? 'idle'}
        quantity={quantityOf(coin)}
        onAdd={() => add(coin)}
        onUndo={() => void undo(coin, false)}
        onDetails={() => {
          if (row?.values) setDetailsFor({ coin, values: row.values });
        }}
        onRetry={() => retry(coin)}
      />
    );
  }

  function loadFailed(retryLoad: () => void): ReactNode {
    return (
      <div
        data-testid="quick-add-load-failed"
        role="alert"
        className="flex flex-wrap items-center gap-3 py-2 text-sm text-danger"
      >
        <span>{t('quickAdd.loadFailed')}</span>
        <button type="button" data-testid="quick-add-load-retry" onClick={retryLoad} className={SECONDARY_BUTTON}>
          {t('setPage.tryAgain')}
        </button>
      </div>
    );
  }

  function typeButton(type: QuickAddCoinType, testId: 'quick-add-recent-type' | 'quick-add-popular-type') {
    return (
      <li key={type.key}>
        <button
          type="button"
          data-testid={testId}
          data-type-key={type.key}
          onClick={() => pickTypeName(type.name)}
          className={PICK_ROW}
        >
          <span className="min-w-0 flex-1 basis-40 text-[15px] font-medium text-text [overflow-wrap:anywhere]">
            {type.name}
          </span>
          <span className="flex-none text-[13px] tabular-nums text-neutral-700">
            {fill(t('quickAdd.ownedOf'), { owned: type.ownedCount, total: type.totalCount })}
          </span>
        </button>
      </li>
    );
  }

  function beforeTyping(): ReactNode {
    if (typesQuery.isPending) return <ListSkeleton rows={3} />;
    if (typesQuery.isError) return loadFailed(() => void typesQuery.refetch());
    const { recent, types } = typesQuery.data;
    const recentSets = pickRecentSets(readRecentSets(currentAccountId()), userSetsQuery.data);
    const popular = POPULAR_COIN_TYPES.map((name) =>
      types.find((type) => type.name === name && type.country === POPULAR_COUNTRY),
    ).filter((type): type is QuickAddCoinType => type !== undefined);

    return (
      <div className="flex flex-col gap-5">
        {recent.length > 0 && (
          <section data-testid="quick-add-recent-types" className="flex flex-col gap-1">
            <h3 className={SECTION_HEADING}>{t('quickAdd.recentTypes')}</h3>
            <ul className="flex flex-col">{recent.map((type) => typeButton(type, 'quick-add-recent-type'))}</ul>
          </section>
        )}
        {recentSets.length > 0 && (
          <section data-testid="quick-add-recent-sets" className="flex flex-col gap-1">
            <h3 className={SECTION_HEADING}>{t('quickAdd.recentSets')}</h3>
            <ul className="flex flex-col">
              {recentSets.map((set) => {
                const missing = set.totalCount - set.ownedCount;
                return (
                  <li key={set.id}>
                    <button
                      type="button"
                      data-testid="quick-add-recent-set"
                      data-set-id={set.id}
                      onClick={() => setView({ kind: 'set', set })}
                      className={PICK_ROW}
                    >
                      <span className="min-w-0 flex-1 basis-40 text-[15px] font-medium text-text [overflow-wrap:anywhere]">
                        {resolveLocalizedText(set.name, locale)}
                      </span>
                      <span className="flex-none text-[13px] tabular-nums text-neutral-700">
                        {missing === 1 ? t('quickAdd.missingOne') : fill(t('quickAdd.missing'), { n: missing })}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
        {recent.length === 0 && recentSets.length === 0 && (
          <>
            <div data-testid="quick-add-hint" className="flex flex-col gap-1">
              <p className="text-[15px] font-medium text-text">{t('quickAdd.hintTitle')}</p>
              <p className="text-sm text-neutral-700">{t('quickAdd.hintBody')}</p>
            </div>
            {popular.length > 0 && (
              <section data-testid="quick-add-popular-types" className="flex flex-col gap-1">
                <h3 className={SECTION_HEADING}>{t('quickAdd.popularTypes')}</h3>
                <ul className="flex flex-col">{popular.map((type) => typeButton(type, 'quick-add-popular-type'))}</ul>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  function results(): ReactNode {
    if (resultsLoading) {
      return (
        <div data-testid="quick-add-results-loading">
          <ListSkeleton rows={3} />
        </div>
      );
    }
    if (search.isError) return loadFailed(() => void search.refetch());
    const data = search.data;
    if (!data) return null;

    if (data.total === 0) {
      return (
        <div className="flex flex-col gap-4">
          <div data-testid="quick-add-no-match" className="flex flex-col items-start gap-1.5">
            <p className="text-[15px] font-medium text-text [overflow-wrap:anywhere]">
              {fill(t('quickAdd.noMatch'), { q: search.debouncedText })}
            </p>
            <p className="text-sm text-neutral-700">{t('quickAdd.noMatchBody')}</p>
            <button
              type="button"
              data-testid="quick-add-no-match-catalog"
              onClick={() => setView({ kind: 'submit' })}
              className={`min-h-11 cursor-pointer text-left text-sm font-medium text-accent-700 underline ${FOCUS_CLASSES}`}
            >
              {t('catalog.addThisCoin')}
            </button>
          </div>
          {data.year !== null && data.sameYear.length > 0 && (
            <section data-testid="quick-add-other-from" className="flex flex-col gap-1">
              <h3 className={SECTION_HEADING}>{fill(t('quickAdd.otherFrom'), { year: data.year })}</h3>
              <ul className="flex flex-col">{data.sameYear.map((coin) => renderRow(coin, 'other-'))}</ul>
            </section>
          )}
        </div>
      );
    }

    if (data.total === 1 && data.items.length > 0) {
      return (
        <div className="flex flex-col gap-4">
          <section data-testid="quick-add-best-match" className="flex flex-col gap-1">
            <h3 className={SECTION_HEADING}>{t('quickAdd.bestMatch')}</h3>
            <ul className="flex flex-col">{data.items.slice(0, 1).map((coin) => renderRow(coin, 'best-'))}</ul>
          </section>
          {data.year !== null && data.sameYear.length > 0 && (
            <section data-testid="quick-add-more-from" className="flex flex-col gap-1">
              <h3 className={SECTION_HEADING}>{fill(t('quickAdd.moreFrom'), { year: data.year })}</h3>
              <ul className="flex flex-col">{data.sameYear.map((coin) => renderRow(coin, 'more-'))}</ul>
            </section>
          )}
        </div>
      );
    }

    return (
      <section data-testid="quick-add-results" className="flex flex-col gap-1">
        <h3 data-testid="quick-add-results-heading" className={SECTION_HEADING}>
          {data.total === 1 ? t('quickAdd.coinsOne') : fill(t('quickAdd.coins'), { n: data.total })}
        </h3>
        <ul className="flex flex-col">{data.items.map((coin) => renderRow(coin))}</ul>
        {data.total > QUICK_ADD_RESULT_LIMIT && (
          <p data-testid="quick-add-narrow" className="pt-2 text-sm text-neutral-700">
            {fill(t('quickAdd.narrow'), { n: data.total })}
          </p>
        )}
      </section>
    );
  }

  let main: ReactNode;
  if (view.kind === 'submit') {
    main = (
      <div data-testid="quick-add-submit-coin" className="flex min-w-0 flex-col gap-3">
        <button
          type="button"
          data-testid="quick-add-submit-back"
          onClick={() => setView({ kind: 'search' })}
          className={`${SECONDARY_BUTTON} self-start`}
        >
          {t('import.back')}
        </button>
        <SubmitCoinForm
          onSuccess={() => {
            // D7: back to the same search, refetched, so the new pending coin shows up.
            setView({ kind: 'search' });
            void search.refetch();
          }}
        />
      </div>
    );
  } else if (view.kind === 'set') {
    main = (
      <QuickAddSetMissing
        set={view.set}
        onBack={() => setView({ kind: 'search' })}
        renderRow={(coin) => renderRow(coin)}
        renderLoadFailed={loadFailed}
      />
    );
  } else {
    main = (
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor={searchId} className="text-sm font-medium text-text">
            {t('quickAdd.searchLabel')}
          </label>
          <input
            ref={searchRef}
            id={searchId}
            type="search"
            data-testid="quick-add-search"
            value={text}
            placeholder={t('quickAdd.searchPlaceholder')}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
            enterKeyHint="search"
            onChange={(event) => changeText(event.target.value)}
            className="h-12 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-base text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-accent-700"
          />
        </div>
        {searching ? results() : beforeTyping()}
      </div>
    );
  }

  const footer = (
    <div className="flex items-center justify-between gap-3">
      <p data-testid="quick-add-footer-count" aria-live="polite" className="min-w-0 text-sm text-neutral-700">
        {addedCount === 0
          ? t('quickAdd.footerEmpty')
          : addedCount === 1
            ? t('quickAdd.footerOne')
            : fill(t('quickAdd.footer'), { n: addedCount })}
      </p>
      <button
        type="button"
        data-testid="quick-add-done"
        onClick={onDone}
        className={`inline-flex min-h-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-sm font-medium text-on-accent hover:bg-accent-800 ${FOCUS_CLASSES}`}
      >
        {t('quickAdd.done')}
      </button>
    </div>
  );

  return (
    <div className="flex min-w-0 flex-col gap-3">
      {undoFailed && (
        <p data-testid="quick-add-undo-failed" role="alert" className="text-sm font-medium text-danger">
          {t('quickAdd.undoFailed')}
        </p>
      )}
      {/* Kept mounted while the details form is open, so a set's snapshot and the text survive. */}
      <div hidden={detailsFor !== null}>{main}</div>
      <ServerWakingNotice show={showWaking} />
      {detailsFor && (
        <QuickAddDetails
          coinId={detailsFor.coin.id}
          coinTitle={getCoinName(detailsFor.coin).title}
          values={detailsFor.values}
          onDone={() => setDetailsFor(null)}
        />
      )}
      {footerEl && createPortal(footer, footerEl)}
      {/* On document.body: the sheet panel's transform would otherwise contain the fixed dialog. */}
      {undoConfirm !== null &&
        createPortal(
          <ConfirmDialog
        open={undoConfirm !== null}
        title={fill(t('ui.removeDetails.title'), { title: undoConfirm ? getCoinName(undoConfirm).title : '' })}
        description={t('quickAdd.undoBody')}
        confirmLabel={t('ui.removeDetails.confirm')}
        cancelLabel={t('common.cancel')}
        testIdPrefix="quick-add-undo-remove"
        variant="danger"
        manageFocus
        onCancel={() => setUndoConfirm(null)}
        onConfirm={() => {
          const coin = undoConfirm;
          setUndoConfirm(null);
          if (coin) void undo(coin, true);
        }}
          />,
          document.body,
        )}
    </div>
  );
}
