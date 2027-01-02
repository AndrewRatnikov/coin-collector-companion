'use client';

import { useId, useRef, useState } from 'react';
import { Sheet } from '@/components/ui/sheet';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useUpdateSetShareProgress } from '@/lib/hooks/use-update-set-share-progress';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface SetShareDialogProps {
  setId: string;
  /** The saved value (gaps.shareProgress === true). */
  shared: boolean;
  /** The last save failed: show the message here. */
  failed: boolean;
  onClose: () => void;
  /** A save starts: the page clears its failure. */
  onSaving: () => void;
  /** The save failed; also called after the dialog was closed. */
  onFailed: (value: boolean) => void;
}

// Inside the edge: the sheet's scrolling content would clip an outline drawn outside.
const FOCUS_INSIDE = 'focus-visible:outline-2 focus-visible:-outline-offset-2';

/**
 * The owner's Share sheet: the set's public link with Copy, and the "Show my progress" switch.
 * The link works whatever the switch says. Mount it only while it is open.
 */
export function SetShareDialog({ setId, shared, failed, onClose, onSaving, onFailed }: SetShareDialogProps) {
  const { t } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const linkId = useId();
  const labelId = useId();
  const hintId = useId();
  const linkRef = useRef<HTMLInputElement>(null);
  const [copyResult, setCopyResult] = useState<'copied' | 'failed' | null>(null);
  const { pendingValue, save } = useUpdateSetShareProgress(setId, { onFailed });

  const url = `${window.location.origin}/sets/public/${setId}`;
  const pending = pendingValue !== null;
  const shown = pendingValue ?? shared;

  async function handleCopy() {
    setCopyResult(null);
    try {
      // navigator.clipboard is undefined on an insecure origin; that throws here too.
      await navigator.clipboard.writeText(url);
      setCopyResult('copied');
    } catch {
      setCopyResult('failed');
      // Focused as well as selected, so the copy shortcut works right away.
      linkRef.current?.focus();
      linkRef.current?.select();
    }
  }

  function handleToggle() {
    if (pending) return;
    onSaving();
    save(!shared);
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={t('setEditor.shareTitle')}
      side={isDesktop ? 'right' : 'bottom'}
      manageFocus
    >
      <div data-testid="set-share-dialog" className="flex flex-col gap-5">
        {/* The right side shows the title itself. */}
        {!isDesktop && (
          <h2 className="pr-11 text-lg font-semibold text-text [font-family:var(--font-heading)]">
            {t('setEditor.shareTitle')}
          </h2>
        )}

        <div className="flex flex-col gap-1.5">
          <label htmlFor={linkId} className="text-sm font-medium text-text">
            {t('setEditor.shareLinkLabel')}
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              ref={linkRef}
              id={linkId}
              type="text"
              readOnly
              data-testid="set-share-link"
              value={url}
              onFocus={(event) => event.currentTarget.select()}
              className={`min-h-11 min-w-0 flex-[1_1_200px] rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-sm text-text focus-visible:outline-accent-700 ${FOCUS_INSIDE}`}
            />
            <button
              type="button"
              data-testid="set-share-copy"
              onClick={() => void handleCopy()}
              className={`min-h-11 cursor-pointer rounded-[var(--radius-md)] bg-accent-700 px-4 text-sm font-medium text-on-accent hover:bg-accent-800 focus-visible:outline-on-accent ${FOCUS_INSIDE}`}
            >
              {t('setEditor.shareCopy')}
            </button>
          </div>
          <p data-testid="set-share-copy-status" role="status" className="text-[13px] text-neutral-700">
            {copyResult === 'copied' ? t('setEditor.shareCopied') : ''}
          </p>
          {copyResult === 'failed' && (
            <p data-testid="set-share-copy-error" role="alert" className="text-[13px] font-medium text-danger">
              {t('setEditor.shareCopyFailed')}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-1.5 border-t border-divider pt-4">
          {/* aria-disabled, not disabled: a disabled button would lose focus mid-save. */}
          <button
            type="button"
            role="switch"
            data-testid="set-share-progress-switch"
            aria-checked={shown}
            aria-busy={pending ? true : undefined}
            aria-disabled={pending ? true : undefined}
            aria-labelledby={labelId}
            aria-describedby={hintId}
            onClick={handleToggle}
            className={`flex min-h-11 w-full items-start gap-3 rounded-[var(--radius-md)] px-2 py-2 text-left hover:bg-neutral-100 focus-visible:outline-accent-700 ${FOCUS_INSIDE} ${
              pending ? 'cursor-default opacity-70' : 'cursor-pointer'
            }`}
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span id={labelId} className="text-sm font-medium text-text">
                {t('setEditor.shareProgressLabel')}
              </span>
              <span id={hintId} className="text-[13px] text-neutral-700">
                {t('setEditor.shareProgressHint')}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={`mt-0.5 inline-flex h-[20px] w-[34px] flex-none items-center rounded-full border p-[2px] ${
                shown ? 'justify-end border-accent-700 bg-accent-700' : 'justify-start border-neutral-500 bg-card'
              }`}
            >
              <span className={`size-[14px] rounded-full ${shown ? 'bg-card' : 'bg-neutral-500'}`} />
            </span>
          </button>
          {failed && (
            <p data-testid="set-share-progress-error" role="alert" className="text-[13px] font-medium text-danger">
              {t(shared ? 'setEditor.shareProgressFailedOn' : 'setEditor.shareProgressFailedOff')}
            </p>
          )}
        </div>
      </div>
    </Sheet>
  );
}
