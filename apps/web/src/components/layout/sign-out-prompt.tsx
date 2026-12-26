'use client';

import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { fill } from '@/lib/fill-template';
import { useDroppedCoins, useWaitingCount } from '@/lib/hooks/use-pending-owned';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface SignOutPromptProps {
  phase: 'working' | 'asking';
  /** Coins already in the dropped notice when the user chose to sign out. */
  knownDropped: ReadonlySet<string>;
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Signing out while marked coins wait: "Logging out…" while they are sent, then a question if some
 * would be lost. The counts are live, because a send can still succeed while the dialog is open.
 */
export function SignOutPrompt({ phase, knownDropped, onConfirm, onCancel }: SignOutPromptProps) {
  const { t } = useTranslation();
  const remaining = useWaitingCount();
  const dropped = useDroppedCoins().filter((coin) => !knownDropped.has(coin.coinId));

  if (phase === 'working') {
    return (
      <div
        data-testid="sign-out-working"
        role="status"
        className="fixed inset-0 z-50 flex items-center justify-center bg-scrim print:hidden"
      >
        <span className="rounded-[var(--radius-lg)] border border-divider bg-raised px-6 py-4 text-sm font-medium text-text shadow-[var(--shadow-lg)]">
          {t('nav.loggingOut')}
        </span>
      </div>
    );
  }

  return (
    <ConfirmDialog
      open
      manageFocus
      variant="danger"
      testIdPrefix="sign-out-dialog"
      title={t('nav.logOutTitle')}
      confirmLabel={t('nav.logOut')}
      cancelLabel={t('common.cancel')}
      onConfirm={onConfirm}
      onCancel={onCancel}
      description={
        remaining > 0 || dropped.length > 0 ? (
          <div className="flex flex-col gap-3">
            {remaining > 0 && (
              <p data-testid="sign-out-remaining" className="m-0">
                {remaining === 1
                  ? t('nav.logOutLosesOne')
                  : fill(t('nav.logOutLosesOther'), { n: remaining })}
              </p>
            )}
            {dropped.length > 0 && (
              <div data-testid="sign-out-dropped">
                <p className="m-0">{t('wantList.droppedTitle')}</p>
                <ul className="m-0 max-h-[30vh] list-disc overflow-y-auto pl-[20px]">
                  {dropped.map((coin) => (
                    <li key={coin.coinId}>{coin.label}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : undefined
      }
    />
  );
}
