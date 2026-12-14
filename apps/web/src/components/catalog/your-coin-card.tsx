'use client';

import { useEffect, useId, useRef, useState } from 'react';
import {
  hasOwnershipDetails,
  parseAmount,
  type OwnershipCurrency,
  type OwnershipPatch,
  type OwnershipValues,
} from '@coin-collector/shared';
import { CoinDetailsActions, CoinDetailsForm } from '@/components/catalog/coin-details-form';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Sheet } from '@/components/ui/sheet';
import {
  draftPatch,
  initialDraft,
  isDraftDirty,
  validateDraft,
  type DetailsDraft,
  type DetailsErrors,
} from '@/lib/coin-details';
import { gradeOptionLabel } from '@/lib/grades';
import { useMediaQuery } from '@/lib/hooks/use-media-query';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatAmountInput, formatCopies, formatMoney } from '@/lib/money';

export interface YourCoinCardProps {
  coinTitle: string;
  values: OwnershipValues;
  ownedAt: Date | string;
  fallbackCurrency: OwnershipCurrency;
  saving: boolean;
  /** An ownership change is running: no editing or saving. */
  disabled?: boolean;
  /** Resolves when saved, rejects when not. */
  onSave: (patch: OwnershipPatch) => Promise<unknown>;
}

type Field = 'copies' | 'amount' | 'note';
const FIELD_ORDER: readonly Field[] = ['copies', 'amount', 'note'];
const FIELD_TESTIDS: Record<Field, string> = {
  copies: 'coin-details-copies',
  amount: 'coin-details-amount',
  note: 'coin-details-note',
};

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/**
 * The owner's "Your coin" card on the coin page: grade, copies, total paid, the note and the
 * owned-since date, with one form to edit them. Desktop (900px and wider) edits in place; phone
 * edits in a bottom sheet. The card owns the open state and the draft, so the draft survives
 * crossing 900px. Saving is not optimistic: the form stays open until onSave settles.
 */
export function YourCoinCard({
  coinTitle,
  values,
  ownedAt,
  fallbackCurrency,
  saving,
  disabled = false,
  onSave,
}: YourCoinCardProps) {
  const { t, locale } = useTranslation();
  const isDesktop = useMediaQuery('(min-width: 900px)');
  const headingId = useId();

  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<DetailsDraft | null>(null);
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [failed, setFailed] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  const sectionRef = useRef<HTMLElement>(null);
  const gradeRef = useRef<HTMLSelectElement>(null);
  const editRef = useRef<HTMLButtonElement>(null);
  const focusGradeRef = useRef(false);
  const focusEditRef = useRef(false);

  const formDisabled = saving || disabled;

  // Desktop: opening the form moves focus to Grade. Closing after a save returns it to Edit.
  useEffect(() => {
    if (editing && focusGradeRef.current && isDesktop) {
      focusGradeRef.current = false;
      gradeRef.current?.focus();
    }
    if (!editing && focusEditRef.current) {
      focusEditRef.current = false;
      editRef.current?.focus();
    }
  }, [editing, isDesktop]);

  function open() {
    setDraft(initialDraft(values, locale, fallbackCurrency));
    setErrors({});
    setFailed(false);
    setDiscardOpen(false);
    focusGradeRef.current = true;
    setEditing(true);
  }

  function close() {
    setEditing(false);
    setDiscardOpen(false);
    setDraft(null);
    setErrors({});
    setFailed(false);
  }

  function handleChange(next: DetailsDraft) {
    setDraft(next);
    // An error clears as soon as its value is valid (R14).
    setErrors((current) => {
      if (Object.keys(current).length === 0) return current;
      const now = validateDraft(next);
      const kept: DetailsErrors = {};
      for (const field of FIELD_ORDER) {
        if (current[field] && now[field]) kept[field] = now[field];
      }
      return kept;
    });
  }

  function handleBlur(field: Field) {
    if (!draft) return;
    const fieldError = validateDraft(draft)[field];
    setErrors((current) => {
      const next = { ...current };
      if (fieldError) next[field] = fieldError;
      else delete next[field];
      return next;
    });
    if (field === 'amount' && !fieldError && draft.amount.trim() !== '') {
      const parsed = parseAmount(draft.amount);
      if (parsed.kind === 'amount') setDraft({ ...draft, amount: formatAmountInput(parsed.value, locale) });
    }
  }

  async function handleSave() {
    if (!draft || formDisabled) return;
    const found = validateDraft(draft);
    const firstError = FIELD_ORDER.find((field) => found[field] !== undefined);
    if (firstError) {
      setErrors(found);
      // The sheet renders inside the section, so one lookup covers both layouts.
      const el = sectionRef.current?.querySelector<HTMLElement>(
        `[data-testid="${FIELD_TESTIDS[firstError]}"]`,
      );
      el?.focus();
      return;
    }
    const patch = draftPatch(draft, values);
    if (patch === null) {
      focusEditRef.current = true;
      close();
      return;
    }
    setFailed(false);
    try {
      await onSave(patch);
    } catch {
      setFailed(true);
      return;
    }
    focusEditRef.current = true;
    close();
  }

  function requestSheetClose() {
    if (saving) return;
    if (draft && isDraftDirty(draft, values)) setDiscardOpen(true);
    else close();
  }

  const several = values.quantity >= 2;
  const isEmpty = !hasOwnershipDetails(values) && values.grade === null;
  const ownedSince = t('coinDetail.ownedSince')
    .split('{date}')
    .join(new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(new Date(ownedAt)));

  const formBody = (layout: 'card' | 'sheet') =>
    draft && (
      <CoinDetailsForm
        draft={draft}
        errors={errors}
        layout={layout}
        disabled={formDisabled}
        onChange={handleChange}
        onBlurField={handleBlur}
        gradeRef={gradeRef}
      />
    );

  const actions = (layout: 'card' | 'sheet') => (
    <CoinDetailsActions
      layout={layout}
      saving={saving}
      failed={failed}
      disabled={disabled}
      onSave={() => void handleSave()}
      onCancel={close}
    />
  );

  const editingInPlace = editing && isDesktop;

  let body;
  if (editingInPlace) {
    body = (
      <div className="flex flex-col gap-4">
        {formBody('card')}
        {actions('card')}
      </div>
    );
  } else if (isEmpty) {
    body = (
      <p data-testid="your-coin-empty" className="text-sm text-neutral-700">
        {t('coinDetail.detailsEmpty')}
      </p>
    );
  } else {
    body = (
      <>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 min-[900px]:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            <dt data-testid="your-coin-grade-label" className="text-[13px] text-neutral-700">
              {several ? t('coinDetail.gradeBestCopy') : t('grade.label')}
            </dt>
            <dd data-testid="your-coin-grade" className="text-[15px] font-medium text-text">
              {values.grade === null ? t('grade.notSet') : gradeOptionLabel(t, values.grade)}
            </dd>
          </div>
          <div className="flex min-w-0 flex-col gap-0.5">
            <dt className="text-[13px] text-neutral-700">{t('coinDetail.copies')}</dt>
            <dd data-testid="your-coin-copies" className="text-[15px] font-medium text-text">
              {formatCopies(values.quantity, locale)}
            </dd>
          </div>
          <div className="col-span-2 flex min-w-0 flex-col gap-0.5 min-[900px]:col-span-1">
            <dt data-testid="your-coin-paid-label" className="text-[13px] text-neutral-700">
              {several ? t('coinDetail.totalPaidAll') : t('coinDetail.totalPaid')}
            </dt>
            <dd data-testid="your-coin-paid" className="text-[15px] font-medium text-text">
              {values.pricePaid !== null && values.currency !== null
                ? formatMoney(values.pricePaid, values.currency, locale)
                : t('coinDetail.valueNotSet')}
            </dd>
          </div>
        </dl>
        {values.note !== null && values.note !== '' && (
          <div className="flex flex-col gap-0.5">
            <p className="text-[13px] text-neutral-700">{t('coinDetail.note')}</p>
            <p
              data-testid="your-coin-note"
              className="whitespace-pre-wrap break-words text-[15px] text-text [overflow-wrap:anywhere]"
            >
              {values.note}
            </p>
          </div>
        )}
      </>
    );
  }

  return (
    <section
      ref={sectionRef}
      aria-labelledby={headingId}
      data-testid="your-coin-card"
      className="flex flex-col gap-4 rounded-[7px] border border-neutral-300 bg-card p-4 min-[900px]:p-5"
    >
      <div className="flex items-center justify-between gap-3">
        <h2
          id={headingId}
          className="font-[family-name:var(--font-heading)] text-[26px] font-semibold leading-[1.2] text-text"
        >
          {t('coinDetail.detailsTitle')}
        </h2>
        {!editingInPlace && (
          <button
            ref={editRef}
            type="button"
            data-testid="your-coin-edit"
            disabled={disabled}
            onClick={open}
            className={`inline-flex min-h-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-60 ${FOCUS_CLASSES}`}
          >
            {isEmpty ? t('coinDetail.detailsAdd') : t('coinDetail.detailsEdit')}
          </button>
        )}
      </div>

      <div className="flex flex-col gap-4">
        {body}
      </div>

      <p data-testid="your-coin-owned-since" className="text-[13px] text-neutral-700">
        {ownedSince}
      </p>

      <Sheet
        open={editing && !isDesktop}
        onClose={requestSheetClose}
        title={t('coinDetail.detailsSheetTitle').split('{title}').join(coinTitle)}
        side="bottom"
        footer={actions('sheet')}
        suspended={discardOpen}
        closeDisabled={saving}
      >
        <div className="flex flex-col gap-4">
          <h2
            data-testid="coin-details-sheet-title"
            className="pr-10 font-[family-name:var(--font-heading)] text-[22px] font-semibold leading-[1.2] text-text"
          >
            {t('coinDetail.detailsSheetTitle').split('{title}').join(coinTitle)}
          </h2>
          {formBody('sheet')}
        </div>
      </Sheet>

      <ConfirmDialog
        open={discardOpen}
        title={t('coinDetail.discardTitle')}
        confirmLabel={t('coinDetail.discardConfirm')}
        cancelLabel={t('coinDetail.discardKeep')}
        onConfirm={close}
        onCancel={() => setDiscardOpen(false)}
        testIdPrefix="coin-details-discard"
        manageFocus
      />
    </section>
  );
}
