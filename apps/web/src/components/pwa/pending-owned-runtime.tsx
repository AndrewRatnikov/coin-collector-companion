'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateOwnershipQueries } from '@/lib/hooks/use-collection';
import { useDroppedCoins } from '@/lib/hooks/use-pending-owned';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { dismissDropped, pruneSentMarks } from '@/lib/pending-owned';
import { onMarksSent, sendPendingOwned } from '@/lib/pending-owned-send';
import { currentAccountId } from '@/lib/quick-add-recent-sets';

/** How often waiting marks are tried again while the app is visible. */
export const SEND_INTERVAL_MS = 30_000;

/**
 * Sends the coins marked on the want lists whenever a connection is likely, refreshes the lists
 * after a send, and names marked coins that no longer exist until the user dismisses them.
 */
export function PendingOwnedRuntime() {
  const pathname = usePathname();
  const queryClient = useQueryClient();
  const { t } = useTranslation();
  const dropped = useDroppedCoins();

  // Before the effects that send, so no answer is missed.
  useEffect(
    () =>
      onMarksSent(() => {
        void invalidateOwnershipQueries(queryClient, { allCatalogLists: true });
      }),
    [queryClient],
  );

  useEffect(() => {
    pruneSentMarks(currentAccountId());
  }, []);

  // Not on /auth/*: it would race the refresh of the Google callback.
  const onAuthPage = pathname.startsWith('/auth/');

  // On each pathname because signing in is an in-app navigation, not a page load.
  useEffect(() => {
    if (!onAuthPage) void sendPendingOwned();
  }, [pathname, onAuthPage]);

  useEffect(() => {
    if (onAuthPage) return undefined;
    const send = () => void sendPendingOwned();
    const sendIfVisible = () => {
      if (document.visibilityState === 'visible') send();
    };
    window.addEventListener('online', send);
    document.addEventListener('visibilitychange', sendIfVisible);
    const interval = setInterval(sendIfVisible, SEND_INTERVAL_MS);
    return () => {
      window.removeEventListener('online', send);
      document.removeEventListener('visibilitychange', sendIfVisible);
      clearInterval(interval);
    };
  }, [onAuthPage]);

  if (onAuthPage || dropped.length === 0) return null;

  function dismiss() {
    const accountId = currentAccountId();
    if (accountId === null) return;
    // Only the coins on screen: another one may have been dropped since.
    dismissDropped(
      accountId,
      dropped.map((coin) => coin.coinId),
    );
  }

  return (
    <div
      data-testid="dropped-coins-notice"
      role="alert"
      className="mx-auto w-full max-w-[1080px] px-[clamp(20px,5vw,48px)] pt-6 print:hidden"
    >
      <div className="flex flex-wrap items-start gap-3 rounded-[var(--radius-lg)] border border-danger-line bg-danger-bg px-4 py-[14px] text-sm text-danger">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="m-0 font-semibold">{t('wantList.droppedTitle')}</p>
          <ul className="m-0 list-disc pl-[20px]">
            {dropped.map((coin) => (
              <li key={coin.coinId} data-testid="dropped-coins-item">
                {coin.label}
              </li>
            ))}
          </ul>
        </div>
        <button
          type="button"
          data-testid="dropped-coins-dismiss"
          onClick={dismiss}
          className="inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[13px] font-medium text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700"
        >
          {t('ui.toast.dismiss')}
        </button>
      </div>
    </div>
  );
}
