'use client';

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface SheetProps {
  open: boolean;
  onClose: () => void;
  /** The dialog's aria-label; on the right side also its visible title. */
  title: string;
  children: ReactNode;
  /** Default 'right'. Only 'bottom' moves, traps and returns focus. */
  side?: 'right' | 'bottom';
  /** Pinned under the scrolling content; bottom side only. */
  footer?: ReactNode;
  /** A dialog is open on top: Escape and the Tab trap do nothing. Default false. */
  suspended?: boolean;
  /** A save is running: × is disabled, and scrim and Escape do nothing. Default false. */
  closeDisabled?: boolean;
}

const FOCUSABLE = 'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])';

/** Visible in a browser; jsdom has no checkVisibility, so everything counts there. */
function isVisible(el: HTMLElement): boolean {
  return typeof el.checkVisibility === 'function' ? el.checkVisibility() : true;
}

/** Keeps Tab / Shift+Tab inside `panel`, and brings focus back when it is outside. */
export function trapTab(event: KeyboardEvent, panel: HTMLElement) {
  const focusables = Array.from(panel.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(isVisible);
  if (focusables.length === 0) return;
  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement;
  if (!panel.contains(active)) {
    event.preventDefault();
    first.focus();
  } else if (event.shiftKey && active === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && active === last) {
    event.preventDefault();
    first.focus();
  }
}

// A slide-in side panel matching the shape of shadcn/ui's Sheet (overlay + panel
// sliding in from the right, Escape/overlay-click/X to close) but hand-built with
// this repo's own design tokens, since no Radix/shadcn is installed here.
// side="bottom" is a bottom sheet with its own focus handling and no visible title row.
export function Sheet({
  open,
  onClose,
  title,
  children,
  side = 'right',
  footer,
  suspended = false,
  closeDisabled = false,
}: SheetProps) {
  const { t } = useTranslation();
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Read by the document listeners, so changing them doesn't re-run the focus effect
  // (which would move focus and return it again).
  const suspendedRef = useRef(suspended);
  const closeDisabledRef = useRef(closeDisabled);
  useEffect(() => {
    suspendedRef.current = suspended;
    closeDisabledRef.current = closeDisabled;
  }, [suspended, closeDisabled]);

  function requestClose() {
    if (closeDisabledRef.current) return;
    onClose();
  }

  // Deferred to a second render (via requestAnimationFrame) so the panel first
  // paints off-screen (translate-x-full), then transitions to translate-x-0 —
  // mounting already-in-place would skip the CSS transition entirely.
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [open]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (suspendedRef.current || closeDisabledRef.current) return;
      onClose();
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onClose]);

  // Bottom side: focus goes to the close button, stays inside, and returns on close.
  useEffect(() => {
    if (!open || side !== 'bottom') return;

    const previous = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });

    function handleTab(event: KeyboardEvent) {
      if (event.key === 'Tab' && panelRef.current && !suspendedRef.current) trapTab(event, panelRef.current);
    }

    document.addEventListener('keydown', handleTab);
    return () => {
      document.removeEventListener('keydown', handleTab);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, side]);

  if (!open) return null;

  if (side === 'bottom') {
    return (
      <div data-testid="sheet" className="fixed inset-0 z-50 flex items-end">
        <div
          data-testid="sheet-overlay"
          onClick={requestClose}
          aria-hidden="true"
          className={`absolute inset-0 bg-scrim transition-opacity duration-200 ${
            visible ? 'opacity-100' : 'opacity-0'
          }`}
        />
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={title}
          data-testid="sheet-panel"
          className={`relative flex max-h-[90dvh] w-full flex-col rounded-t-[14px] bg-card shadow-[var(--shadow-lg)] transition-transform duration-200 ease-out motion-reduce:transition-none ${
            visible ? 'translate-y-0' : 'translate-y-full'
          }`}
        >
          <button
            ref={closeRef}
            type="button"
            data-testid="sheet-close"
            disabled={closeDisabled}
            onClick={requestClose}
            aria-label={t('common.close')}
            className="absolute right-2 top-2 z-[1] inline-flex size-11 cursor-pointer items-center justify-center rounded-full bg-card text-[22px] leading-none text-neutral-700 hover:text-accent focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700"
          >
            ×
          </button>
          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-4 pt-7">{children}</div>
          {footer && (
            <div className="px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-3">{footer}</div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div data-testid="sheet" className="fixed inset-0 z-50 flex justify-end">
      <div
        data-testid="sheet-overlay"
        onClick={requestClose}
        aria-hidden="true"
        className={`absolute inset-0 bg-scrim transition-opacity duration-200 ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        data-testid="sheet-panel"
        className={`relative flex h-full w-full max-w-md flex-col gap-4 border-l border-[var(--color-divider)] bg-[var(--color-bg)] p-6 shadow-[var(--shadow-lg)] transition-transform duration-200 ease-out ${
          visible ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between gap-4 border-b border-[var(--color-divider)] pb-4">
          <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text)]">
            {title}
          </h2>
          <button
            type="button"
            data-testid="sheet-close"
            disabled={closeDisabled}
            onClick={requestClose}
            aria-label={t('common.close')}
            className="rounded-[var(--radius-sm)] px-2 text-xl leading-none text-[var(--color-neutral-600)] hover:text-[var(--color-accent)]"
          >
            ×
          </button>
        </div>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
