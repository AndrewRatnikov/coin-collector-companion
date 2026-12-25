'use client';

import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

const STATUS_DEBOUNCE_MS = 500;

/** Shows `status` at once on mount, then only after it has been stable for 500 ms. */
function useDebouncedText(text: string): string {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (text === shown) return;
    const timer = setTimeout(() => setShown(text), STATUS_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [text, shown]);
  return shown;
}

/**
 * The import's dark bar pinned to the bottom of the viewport (above the phone tab bar): a live
 * status (one polite `role="status"`, debounced so a group click announces once), an alert slot
 * that replaces the status on desktop, and the buttons passed as children.
 */
export function ImportSelectionBar({
  status,
  alert,
  children,
}: {
  status: string;
  alert?: ReactNode;
  children: ReactNode;
}) {
  const shownStatus = useDebouncedText(status);
  const hasAlert = alert !== undefined && alert !== null && alert !== false;

  return (
    <div
      data-testid="import-bar"
      className="sticky bottom-[calc(4rem+12px+var(--safe-bottom))] z-30 mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-[var(--radius-lg)] bg-bar px-4 py-2.5 text-sm text-on-bar shadow-lg min-[900px]:bottom-[calc(var(--spacing-4)+var(--safe-bottom))]"
    >
      <p
        data-testid="import-bar-status"
        role="status"
        aria-live="polite"
        className={`mr-auto min-w-0 tabular-nums ${hasAlert ? 'md:hidden' : ''}`}
      >
        {shownStatus}
      </p>
      {hasAlert && <div className="w-full min-w-0 md:mr-auto md:w-auto md:flex-1">{alert}</div>}
      <div className="flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}
