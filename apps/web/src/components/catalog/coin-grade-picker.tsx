'use client';

import { useId } from 'react';
import type { Ref } from 'react';
import { COIN_GRADES, type CoinGrade } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { gradeOptionLabel, parseGradeValue } from '@/lib/grades';

export interface CoinGradePickerProps {
  grade: CoinGrade | null;
  onChange: (grade: CoinGrade | null) => void;
  /** The visible label over the select ("Grade" or "Grade, best copy"). */
  label: string;
  disabled?: boolean;
  selectRef?: Ref<HTMLSelectElement>;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/**
 * The grade field of the "Your coin" form: a visible label over a native <select> with Not set
 * and the seven COIN_GRADES codes. Option values are the neutral codes; only the text is
 * localized. It has no save state of its own: the form saves it.
 */
export function CoinGradePicker({ grade, onChange, label, disabled = false, selectRef }: CoinGradePickerProps) {
  const { t } = useTranslation();
  const id = useId();

  return (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={id} className="text-[13px] font-medium text-neutral-700">
        {label}
      </label>
      <select
        ref={selectRef}
        id={id}
        data-testid="coin-detail-grade-select"
        value={grade ?? ''}
        disabled={disabled}
        onChange={(event) => onChange(parseGradeValue(event.target.value))}
        className={`min-h-11 w-full min-w-0 cursor-pointer rounded-[var(--radius-md)] border border-neutral-400 bg-card px-2.5 py-1.5 text-sm text-text disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_CLASSES}`}
      >
        <option value="">{t('grade.notSet')}</option>
        {COIN_GRADES.map((g) => (
          <option key={g} value={g}>
            {gradeOptionLabel(t, g)}
          </option>
        ))}
      </select>
    </div>
  );
}
