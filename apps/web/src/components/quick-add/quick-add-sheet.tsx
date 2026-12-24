'use client';

import { useCallback, useRef, useState } from 'react';
import { QuickAddOneCoin } from '@/components/quick-add/quick-add-one-coin';
import { QuickAddRoll } from '@/components/quick-add/quick-add-roll';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Sheet } from '@/components/ui/sheet';
import { fill } from '@/lib/fill-template';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface QuickAddSheetProps {
  onClose: () => void;
}

type Tab = 'one' | 'roll';

const TAB_CLASSES =
  'inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-md)] px-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700 disabled:cursor-default disabled:opacity-60';

/**
 * Quick add (R1 to R4): a bottom sheet on phones and a right-hand panel from 900px, opening on
 * "One coin" with the search focused. Mounted only while open, so each opening starts fresh.
 * Leaving with unsaved roll numbers (close, Escape, scrim, Done or switching to "One coin") asks
 * the discard question first (R27); nothing can be closed while a roll is saving (R26).
 */
export function QuickAddSheet({ onClose }: QuickAddSheetProps) {
  const { t } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const side = isDesktop ? 'right' : 'bottom';
  const searchRef = useRef<HTMLInputElement>(null);
  const [footerEl, setFooterEl] = useState<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<Tab>('one');
  const [addedCount, setAddedCount] = useState(0);
  const [roll, setRoll] = useState({ unsaved: 0, saving: false });
  const [childDialogOpen, setChildDialogOpen] = useState(false);
  const [discard, setDiscard] = useState<{ count: number; onConfirm: () => void } | null>(null);

  const handleRollState = useCallback((state: { unsaved: number; saving: boolean }) => {
    setRoll((current) =>
      current.unsaved === state.unsaved && current.saving === state.saving ? current : state,
    );
  }, []);

  const handleCountChange = useCallback((delta: number) => {
    setAddedCount((current) => Math.max(0, current + delta));
  }, []);

  const confirmDiscard = useCallback((count: number, onConfirm: () => void) => {
    setDiscard({ count, onConfirm });
  }, []);

  const rollActive = tab === 'roll';

  function requestLeave(then: () => void) {
    if (rollActive && roll.saving) return;
    if (rollActive && roll.unsaved > 0) {
      setDiscard({ count: roll.unsaved, onConfirm: then });
      return;
    }
    then();
  }

  function requestClose() {
    requestLeave(onClose);
  }

  function switchTab(next: Tab) {
    if (next === tab) return;
    if (next === 'one') {
      requestLeave(() => {
        setRoll({ unsaved: 0, saving: false });
        setTab('one');
      });
      return;
    }
    setChildDialogOpen(false);
    setTab('roll');
  }

  const tabs = (
    <div
      role="tablist"
      aria-label={t('quickAdd.title')}
      data-testid="quick-add-tabs"
      className="flex gap-1 rounded-[var(--radius-lg)] bg-neutral-100 p-1"
    >
      <button
        type="button"
        role="tab"
        data-testid="quick-add-tab-one"
        aria-selected={tab === 'one'}
        disabled={roll.saving}
        onClick={() => switchTab('one')}
        className={`${TAB_CLASSES} ${tab === 'one' ? 'bg-card text-text shadow-sm' : 'text-neutral-700 hover:text-text'}`}
      >
        {t('quickAdd.tabOne')}
      </button>
      <button
        type="button"
        role="tab"
        data-testid="quick-add-tab-roll"
        aria-selected={tab === 'roll'}
        disabled={roll.saving}
        onClick={() => switchTab('roll')}
        className={`${TAB_CLASSES} ${tab === 'roll' ? 'bg-card text-text shadow-sm' : 'text-neutral-700 hover:text-text'}`}
      >
        {t('quickAdd.tabRoll')}
      </button>
    </div>
  );

  return (
    <>
      <Sheet
        open
        onClose={requestClose}
        title={t('quickAdd.title')}
        side={side}
        size="lg"
        manageFocus
        initialFocusRef={searchRef}
        footer={<div ref={setFooterEl} />}
        closeDisabled={roll.saving}
        suspended={discard !== null || childDialogOpen}
      >
        <div data-testid="quick-add-sheet" className="flex min-w-0 flex-col gap-4">
          {side === 'bottom' && (
            <h2
              data-testid="quick-add-title"
              className="pr-10 font-[family-name:var(--font-heading)] text-lg font-semibold text-text"
            >
              {t('quickAdd.title')}
            </h2>
          )}
          {tabs}
          {tab === 'one' ? (
            <QuickAddOneCoin
              searchRef={searchRef}
              footerEl={footerEl}
              addedCount={addedCount}
              onCountChange={handleCountChange}
              onDialogChange={setChildDialogOpen}
              onDone={requestClose}
            />
          ) : (
            <QuickAddRoll
              footerEl={footerEl}
              onStateChange={handleRollState}
              confirmDiscard={confirmDiscard}
              onDone={onClose}
            />
          )}
        </div>
      </Sheet>
      <ConfirmDialog
        open={discard !== null}
        title={discard?.count === 1 ? t('quickAdd.discardOne') : fill(t('quickAdd.discard'), { n: discard?.count ?? 0 })}
        description={t('quickAdd.discardBody')}
        confirmLabel={t('report.discard')}
        cancelLabel={t('report.keepEditing')}
        testIdPrefix="quick-add-discard"
        variant="danger"
        manageFocus
        onCancel={() => setDiscard(null)}
        onConfirm={() => {
          const then = discard?.onConfirm;
          setDiscard(null);
          then?.();
        }}
      />
    </>
  );
}
