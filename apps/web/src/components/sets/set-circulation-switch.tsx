'use client';

import { useId } from 'react';
import { useUpdateSetCirculationOnly } from '@/lib/hooks/use-user-sets';
import { useTranslation } from '@/lib/i18n/i18n-context';

export interface SetCirculationSwitchProps {
  setId: string;
  /** The saved value (gaps.circulationOnly === true). */
  checked: boolean;
  /** A save starts: the page clears its error. */
  onSaving: () => void;
  /** The save and the refetch are done: the page announces the new value. */
  onSaved: (value: boolean) => void;
  /** The save failed: the page shows its error. */
  onFailed: () => void;
}

/**
 * "Circulation coins only" in the set's actions menu. It owns its save, and shows the chosen value
 * as busy until the new numbers are in, also when the menu was closed and reopened meanwhile.
 */
export function SetCirculationSwitch({ setId, checked, onSaving, onSaved, onFailed }: SetCirculationSwitchProps) {
  const { t } = useTranslation();
  const labelId = useId();
  const hintId = useId();
  const { pendingValue, save } = useUpdateSetCirculationOnly(setId, { onSaved, onFailed });
  const pending = pendingValue !== null;
  const shown = pendingValue ?? checked;

  function handleClick() {
    if (pending) return;
    onSaving();
    save(!checked);
  }

  return (
    <button
      type="button"
      role="menuitemcheckbox"
      tabIndex={-1}
      data-testid="set-editor-circulation-only"
      aria-checked={shown}
      aria-busy={pending ? true : undefined}
      aria-labelledby={labelId}
      aria-describedby={hintId}
      onClick={handleClick}
      className={`flex min-h-10 w-full cursor-pointer items-start gap-2.5 rounded-[var(--radius-md)] px-3 py-1.5 text-left hover:bg-neutral-100 ${pending ? 'opacity-70' : ''}`.trimEnd()}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span id={labelId} className="text-sm text-text">
          {t('setEditor.circulationOnlyLabel')}
        </span>
        <span id={hintId} className="text-xs text-neutral-700">
          {t('setEditor.circulationOnlyHint')}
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
  );
}
