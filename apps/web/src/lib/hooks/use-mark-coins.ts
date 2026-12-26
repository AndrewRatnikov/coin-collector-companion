import { useCallback, useEffect, useRef, useState } from 'react';
import type { CatalogCoin } from '@coin-collector/shared';
import { useUndoToast } from '@/components/ui/undo-toast';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { wantCoinLabel } from '@/lib/missing-list';
import { markOwned, onCloseMarks, releaseMark, undoMark } from '@/lib/pending-owned';
import { sendPendingOwned } from '@/lib/pending-owned-send';
import { currentAccountId } from '@/lib/quick-add-recent-sets';

export interface MarkError {
  coinId: string;
  label: string;
  /** Counts the failures, so the same message is announced again. */
  attempt: number;
}

export interface MarkCoins {
  marking: boolean;
  start: () => void;
  /** Also clears the error. */
  stop: () => void;
  /** False when the mark couldn't be kept on the device. */
  mark: (coin: CatalogCoin) => boolean;
  error: MarkError | null;
}

/**
 * Mark mode of a want-list page. A tap goes into the device queue and is held there while its undo
 * toast is open. Must run under UndoToastProvider.
 */
export function useMarkCoins(): MarkCoins {
  const { t } = useTranslation();
  const toast = useUndoToast();
  // The page shows this account's list, also when another tab signs in to a different one.
  const [accountId] = useState(currentAccountId);
  const [marking, setMarking] = useState(false);
  const [error, setError] = useState<MarkError | null>(null);
  const attempts = useRef(0);
  /** Releases the mark whose toast is open. */
  const releaseOpen = useRef<(() => void) | null>(null);
  const leaving = useRef(false);

  useEffect(() => {
    const onPageHide = () => {
      // A request started now would be cut off. The toast has to go too: a page restored from the
      // back/forward cache would offer an Undo that no longer works.
      leaving.current = true;
      toast.dismiss();
      leaving.current = false;
    };
    window.addEventListener('pagehide', onPageHide);
    const unsubscribe = onCloseMarks(() => toast.dismiss());
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      unsubscribe();
    };
  }, [toast]);

  // The provider commits nothing when the page is left, so the open mark is released here.
  useEffect(
    () => () => {
      if (!releaseOpen.current) return;
      releaseOpen.current();
      void sendPendingOwned();
    },
    [],
  );

  const start = useCallback(() => setMarking(true), []);
  const stop = useCallback(() => {
    setMarking(false);
    setError(null);
  }, []);

  const mark = (coin: CatalogCoin): boolean => {
    const label = wantCoinLabel(coin);
    const result = markOwned(accountId, coin.id, label);
    if (accountId === null || result === 'failed') {
      attempts.current += 1;
      setError({ coinId: coin.id, label, attempt: attempts.current });
      return false;
    }
    setError(null);
    // Another tab marked it first, and has the toast.
    if (result === 'already') return true;

    const release = () => {
      releaseOpen.current = null;
      releaseMark(accountId, coin.id);
    };
    // show() first commits the previous toast, which releases that toast's own mark.
    toast.show({
      message: fill(t('wantList.markedToast'), { coin: label }),
      onUndo: () => {
        releaseOpen.current = null;
        undoMark(accountId, coin.id);
      },
      onCommit: () => {
        release();
        if (!leaving.current) void sendPendingOwned();
      },
    });
    releaseOpen.current = release;
    return true;
  };

  return { marking, start, stop, mark, error };
}
