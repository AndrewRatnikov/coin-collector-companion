'use client';

import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { trapTab } from './sheet';

export type ConfirmDialogVariant = 'default' | 'danger';

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description?: ReactNode;
  confirmLabel: string;
  cancelLabel: string;
  onConfirm: () => void;
  onCancel: () => void;
  testIdPrefix?: string;
  variant?: ConfirmDialogVariant;
  /**
   * Opt-in focus handling (default false): on open focuses the cancel button, keeps Tab inside
   * the dialog, and on close returns focus to the element that had it, if it is still there.
   */
  manageFocus?: boolean;
}


// A small centered confirmation dialog (overlay + panel, Escape/overlay-click to
// cancel) for destructive actions — distinct from Sheet (which slides in from the
// right for browse/pick flows), since a yes/no prompt reads better centered and
// compact than as a side panel.
//
// `variant="danger"` is the larger destructive look (filled danger confirm button);
// its description renders in a <div> so callers can pass block content.
export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  testIdPrefix = 'confirm-dialog',
  variant = 'default',
  manageFocus = false,
}: ConfirmDialogProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !manageFocus) return;

    const previous = document.activeElement;
    cancelRef.current?.focus({ preventScroll: true });

    function handleTab(event: KeyboardEvent) {
      if (event.key === 'Tab' && panelRef.current) trapTab(event, panelRef.current);
    }

    document.addEventListener('keydown', handleTab);
    return () => {
      document.removeEventListener('keydown', handleTab);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, manageFocus]);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onCancel();
    }

    document.addEventListener('keydown', handleKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, onCancel]);

  if (!open) return null;

  const isDanger = variant === 'danger';

  return (
    <div
      data-testid={testIdPrefix}
      className="fixed inset-0 z-50 flex items-center justify-center pt-[calc(var(--spacing-4)+var(--safe-top))] pr-[calc(var(--spacing-4)+var(--safe-right))] pb-[calc(var(--spacing-4)+var(--safe-bottom))] pl-[calc(var(--spacing-4)+var(--safe-left))]"
    >
      <div
        data-testid={`${testIdPrefix}-overlay`}
        onClick={onCancel}
        aria-hidden="true"
        className="absolute inset-0 bg-scrim"
      />
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-label={title}
        data-testid={`${testIdPrefix}-panel`}
        data-variant={variant}
        className={
          isDanger
            ? 'relative flex w-full max-w-[460px] flex-col gap-4 rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-raised p-6 shadow-[var(--shadow-lg)]'
            : 'relative flex w-full max-w-sm flex-col gap-4 rounded-[var(--radius-md)] border border-[var(--color-divider)] bg-[var(--color-bg)] p-6 shadow-[var(--shadow-lg)]'
        }
      >
        <div className="flex flex-col gap-1">
          {isDanger ? (
            <h2 className="font-[family-name:var(--font-heading)] text-[26px] font-semibold leading-[1.2] text-[var(--color-text)]">
              {title}
            </h2>
          ) : (
            <h2 className="font-[family-name:var(--font-heading)] text-lg font-semibold text-[var(--color-text)]">
              {title}
            </h2>
          )}
          {description &&
            (isDanger ? (
              <div className="text-sm text-neutral-700">{description}</div>
            ) : (
              <p className="text-sm text-[var(--color-neutral-600)]">{description}</p>
            ))}
        </div>
        <div className="flex justify-end gap-3">
          <button
            type="button"
            ref={cancelRef}
            data-testid={`${testIdPrefix}-cancel`}
            onClick={onCancel}
            className={
              isDanger
                ? 'min-h-11 rounded-[var(--radius-md)] border border-neutral-400 bg-card px-5 text-sm font-medium'
                : 'rounded border border-neutral-300 px-4 py-2 text-sm font-medium'
            }
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-confirm`}
            onClick={onConfirm}
            className={
              isDanger
                ? 'min-h-11 rounded-[var(--radius-md)] bg-danger-strong px-5 text-sm font-medium text-on-danger'
                : 'rounded border border-danger px-4 py-2 text-sm font-medium text-danger'
            }
          >
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
