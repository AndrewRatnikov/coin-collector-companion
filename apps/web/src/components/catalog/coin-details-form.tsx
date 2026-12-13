'use client';

import { useId } from 'react';
import type { Ref } from 'react';
import { MAX_COPIES, NOTE_MAX_LENGTH, OWNERSHIP_CURRENCIES, cleanOwnershipNote, type OwnershipCurrency } from '@coin-collector/shared';
import { CoinGradePicker } from '@/components/catalog/coin-grade-picker';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import type { DetailsDraft, DetailsErrors } from '@/lib/coin-details';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCopies } from '@/lib/money';

export interface CoinDetailsFormProps {
  draft: DetailsDraft;
  errors: DetailsErrors;
  layout: 'card' | 'sheet';
  disabled: boolean;
  onChange: (next: DetailsDraft) => void;
  onBlurField: (field: 'copies' | 'amount' | 'note') => void;
  gradeRef?: Ref<HTMLSelectElement>;
}

export interface CoinDetailsActionsProps {
  layout: 'card' | 'sheet';
  saving: boolean;
  failed: boolean;
  disabled?: boolean;
  onSave: () => void;
  onCancel: () => void;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const LABEL_CLASSES = 'text-[13px] font-medium text-neutral-700';
const CONTROL_CLASSES = `min-h-11 min-w-0 rounded-[var(--radius-md)] border bg-card px-2.5 py-1.5 text-sm text-text disabled:cursor-not-allowed disabled:opacity-60 ${FOCUS_CLASSES}`;
const STEP_CLASSES = `inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card text-lg leading-none text-text hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-card ${FOCUS_CLASSES}`;

/** The typed number of copies, or null when it isn't a whole number from 1 to MAX_COPIES. */
function copiesOf(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const count = Number(text);
  return count >= 1 && count <= MAX_COPIES ? count : null;
}

function borderFor(hasError: boolean): string {
  return hasError ? 'border-danger' : 'border-neutral-400';
}

/**
 * The fields of the "Your coin" form: grade, copies stepper, amount with its currency, and the
 * private note with its counter. One body for the desktop card and the phone sheet; the parent
 * keeps the draft and the errors.
 */
export function CoinDetailsForm({
  draft,
  errors,
  layout,
  disabled,
  onChange,
  onBlurField,
  gradeRef,
}: CoinDetailsFormProps) {
  const { t, locale } = useTranslation();
  const baseId = useId();
  const copiesId = `${baseId}-copies`;
  const copiesErrorId = `${baseId}-copies-error`;
  const amountId = `${baseId}-amount`;
  const amountErrorId = `${baseId}-amount-error`;
  const currencyId = `${baseId}-currency`;
  const noteId = `${baseId}-note`;
  const noteHintId = `${baseId}-note-hint`;
  const noteCounterId = `${baseId}-note-counter`;
  const noteErrorId = `${baseId}-note-error`;

  // Labels follow the typed number (R7).
  const typed = /^\d+$/.test(draft.copies) ? Number(draft.copies) : null;
  const several = typed !== null && typed >= 2;
  const current = copiesOf(draft.copies);

  const noteLength = cleanOwnershipNote(draft.note).length;
  const noteOver = noteLength > NOTE_MAX_LENGTH;
  const counterText = t('coinDetail.noteCounter')
    .split('{n}')
    .join(formatCopies(noteLength, locale))
    .split('{max}')
    .join(formatCopies(NOTE_MAX_LENGTH, locale));

  function setCopies(copies: string) {
    onChange({ ...draft, copies });
  }

  const priceFields = (
    <div className="flex flex-col gap-1">
      <div className="flex items-end gap-2">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={amountId} className={LABEL_CLASSES}>
            {t(several ? 'coinDetail.totalPaidAll' : 'coinDetail.totalPaid')}
          </label>
          <input
            id={amountId}
            data-testid="coin-details-amount"
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={draft.amount}
            disabled={disabled}
            aria-invalid={errors.amount ? true : undefined}
            aria-describedby={errors.amount ? amountErrorId : undefined}
            onChange={(event) => onChange({ ...draft, amount: event.target.value })}
            onBlur={() => onBlurField('amount')}
            className={`w-full ${CONTROL_CLASSES} ${borderFor(errors.amount !== undefined)}`}
          />
        </div>
        <div className="flex flex-none flex-col gap-1">
          <label htmlFor={currencyId} className={LABEL_CLASSES}>
            {t('coinDetail.currency')}
          </label>
          <select
            id={currencyId}
            data-testid="coin-details-currency"
            value={draft.currency}
            disabled={disabled}
            onChange={(event) => onChange({ ...draft, currency: event.target.value as OwnershipCurrency })}
            className={`cursor-pointer ${CONTROL_CLASSES} border-neutral-400`}
          >
            {OWNERSHIP_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      </div>
      {errors.amount && (
        <p id={amountErrorId} data-testid="coin-details-amount-error" role="alert" className="text-[13px] font-medium text-danger">
          {t(errors.amount)}
        </p>
      )}
    </div>
  );

  const copiesField = (
    <div className="flex flex-col gap-1">
      <label htmlFor={copiesId} className={LABEL_CLASSES}>
        {t('coinDetail.copies')}
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="coin-details-copies-fewer"
          aria-label={t('coinDetail.copiesFewer')}
          disabled={disabled || current === null || current <= 1}
          onClick={() => {
            if (current !== null && current > 1) setCopies(String(current - 1));
          }}
          className={STEP_CLASSES}
        >
          −
        </button>
        <input
          id={copiesId}
          data-testid="coin-details-copies"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={draft.copies}
          disabled={disabled}
          aria-invalid={errors.copies ? true : undefined}
          aria-describedby={errors.copies ? copiesErrorId : undefined}
          onChange={(event) => setCopies(event.target.value.replace(/\D/g, ''))}
          onBlur={() => onBlurField('copies')}
          className={`w-20 text-center ${CONTROL_CLASSES} ${borderFor(errors.copies !== undefined)}`}
        />
        <button
          type="button"
          data-testid="coin-details-copies-more"
          aria-label={t('coinDetail.copiesMore')}
          disabled={disabled || (current !== null && current >= MAX_COPIES)}
          onClick={() => setCopies(current === null ? '1' : String(Math.min(current + 1, MAX_COPIES)))}
          className={STEP_CLASSES}
        >
          +
        </button>
      </div>
      {errors.copies && (
        <p id={copiesErrorId} data-testid="coin-details-copies-error" role="alert" className="text-[13px] font-medium text-danger">
          {t(errors.copies)}
        </p>
      )}
    </div>
  );

  const noteField = (
    <div className="flex min-w-0 flex-col gap-1">
      <label htmlFor={noteId} className={LABEL_CLASSES}>
        {t('coinDetail.note')}
      </label>
      <textarea
        id={noteId}
        data-testid="coin-details-note"
        value={draft.note}
        disabled={disabled}
        rows={layout === 'card' ? 6 : 4}
        aria-invalid={errors.note ? true : undefined}
        aria-describedby={[noteHintId, noteCounterId, errors.note ? noteErrorId : ''].filter(Boolean).join(' ')}
        onChange={(event) => onChange({ ...draft, note: event.target.value })}
        onBlur={() => onBlurField('note')}
        className={`w-full resize-y ${CONTROL_CLASSES} ${borderFor(errors.note !== undefined)}`}
      />
      <div className="flex items-start justify-between gap-3 text-[13px]">
        <p id={noteHintId} className="text-neutral-700">
          {t('coinDetail.notePrivate')}
        </p>
        <p
          id={noteCounterId}
          data-testid="coin-details-note-counter"
          className={`flex-none tabular-nums ${noteOver ? 'text-danger' : 'text-neutral-700'}`}
        >
          {counterText}
        </p>
      </div>
      {errors.note && (
        <p id={noteErrorId} data-testid="coin-details-note-error" role="alert" className="text-[13px] font-medium text-danger">
          {t(errors.note)}
        </p>
      )}
    </div>
  );

  return (
    <div
      data-testid="coin-details-form"
      className={layout === 'card' ? 'grid grid-cols-1 gap-4 min-[900px]:grid-cols-2' : 'flex flex-col gap-4'}
    >
      <div className="flex min-w-0 flex-col gap-4">
        <CoinGradePicker
          grade={draft.grade}
          onChange={(grade) => onChange({ ...draft, grade })}
          label={several ? t('coinDetail.gradeBestCopy') : t('grade.label')}
          disabled={disabled}
          selectRef={gradeRef}
        />
        {copiesField}
        {priceFields}
      </div>
      {noteField}
    </div>
  );
}

/** Save (and Cancel in the card), the failure alert and the waking-server notice above them. */
export function CoinDetailsActions({
  layout,
  saving,
  failed,
  disabled = false,
  onSave,
  onCancel,
}: CoinDetailsActionsProps) {
  const { t } = useTranslation();
  const showWaking = useSlowLoading(saving);
  const off = saving || disabled;

  return (
    <div className="flex flex-col gap-2">
      {failed && !saving && (
        <p data-testid="coin-details-failed" role="alert" className="text-[13px] font-medium text-danger">
          {t('coinDetail.detailsFailed')}
        </p>
      )}
      <ServerWakingNotice show={showWaking} />
      <div className={layout === 'sheet' ? 'flex' : 'flex flex-wrap gap-3'}>
        <button
          type="button"
          data-testid="coin-details-save"
          disabled={off}
          aria-busy={saving || undefined}
          onClick={onSave}
          className={`inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-sm font-medium text-on-accent hover:bg-accent-800 disabled:cursor-default disabled:opacity-80 disabled:hover:bg-accent-700 ${layout === 'sheet' ? 'w-full' : ''} ${FOCUS_CLASSES}`}
        >
          {saving && (
            <span
              aria-hidden="true"
              className="size-4 flex-none rounded-full border-2 border-transparent border-t-current motion-safe:animate-check-spin"
            />
          )}
          {saving ? t('coinDetail.saving') : failed ? t('coinDetail.tryAgain') : t('coinDetail.detailsSave')}
        </button>
        {layout === 'card' && (
          <button
            type="button"
            data-testid="coin-details-cancel"
            disabled={off}
            onClick={onCancel}
            className={`inline-flex min-h-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-60 ${FOCUS_CLASSES}`}
          >
            {t('common.cancel')}
          </button>
        )}
      </div>
    </div>
  );
}
