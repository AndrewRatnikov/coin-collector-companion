'use client';

import { useEffect, useState } from 'react';
import { useOnlineStatus } from '@/lib/hooks/use-online-status';
import { useTranslation } from '@/lib/i18n/i18n-context';

const OFFLINE_NOTE_MS = 4000;

const TONE_ONLINE =
  'cursor-pointer bg-[var(--color-accent-700)] text-on-accent hover:bg-[var(--color-accent-800)]';
const TONE_OFFLINE = 'cursor-not-allowed bg-neutral-300 text-neutral-700';
const NOTE =
  'w-max max-w-[260px] rounded-[var(--radius-md)] bg-bar px-3 py-2 text-[13px] text-on-bar shadow-lg print:hidden';

export interface QuickAddEntryProps {
  variant: 'fab' | 'button';
  onOpen: () => void;
}

function PlusIcon({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 20 20" fill="none" aria-hidden="true">
      <path d="M10 4v12M4 10h12" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * The way into Quick add (R1, R2): a round "+" on phones, fixed above the tab bar (globals.css
 * lifts it above a page's sticky bar and hides it under sheets, dialogs and the selection bar),
 * and a primary "Quick add" button in the desktop bar. No react-query here, so SiteNav still
 * renders without a QueryClientProvider.
 *
 * Quick add needs the API, so offline both look disabled and a tap explains why. That is
 * aria-disabled, not `disabled`, which would swallow the tap.
 */
export function QuickAddEntry({ variant, onOpen }: QuickAddEntryProps) {
  const { t } = useTranslation();
  const online = useOnlineStatus();
  // Counts the offline taps while the note is up, so another tap restarts its timer. 0 = no note.
  const [offlineTaps, setOfflineTaps] = useState(0);
  if (online && offlineTaps !== 0) setOfflineTaps(0);

  useEffect(() => {
    if (offlineTaps === 0) return;
    const timer = setTimeout(() => setOfflineTaps(0), OFFLINE_NOTE_MS);
    return () => clearTimeout(timer);
  }, [offlineTaps]);

  function handleClick() {
    if (online) onOpen();
    else setOfflineTaps((taps) => taps + 1);
  }

  const ariaDisabled = online ? undefined : true;
  const tone = online ? TONE_ONLINE : TONE_OFFLINE;
  const showNote = !online && offlineTaps > 0;

  if (variant === 'fab') {
    return (
      <>
        <button
          type="button"
          data-testid="quick-add-fab"
          aria-label={t('quickAdd.title')}
          aria-disabled={ariaDisabled}
          onClick={handleClick}
          className={`fixed right-[calc(var(--spacing-4)+var(--safe-right))] bottom-[calc(76px+var(--quick-add-lift,0px))] z-[9] inline-flex size-14 items-center justify-center rounded-full shadow-[var(--shadow-lg)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 min-[900px]:hidden print:hidden ${tone}`}
        >
          <PlusIcon size={24} />
        </button>
        {showNote && (
          <p
            role="status"
            data-testid="quick-add-offline-note"
            className={`fixed right-[calc(var(--spacing-4)+var(--safe-right))] bottom-[calc(140px+var(--quick-add-lift,0px))] z-[9] min-[900px]:hidden ${NOTE}`}
          >
            {t('quickAdd.offline')}
          </p>
        )}
      </>
    );
  }

  return (
    <div className="relative hidden min-[900px]:flex">
      <button
        type="button"
        data-testid="quick-add-button"
        aria-disabled={ariaDisabled}
        onClick={handleClick}
        className={`inline-flex min-h-11 items-center justify-center gap-1.5 whitespace-nowrap rounded-[var(--radius-md)] px-[18px] text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700 ${tone}`}
      >
        <PlusIcon size={16} />
        {t('quickAdd.title')}
      </button>
      {showNote && (
        <p
          role="status"
          data-testid="quick-add-offline-note"
          className={`absolute right-0 top-[calc(100%+8px)] ${NOTE}`}
        >
          {t('quickAdd.offline')}
        </p>
      )}
    </div>
  );
}
