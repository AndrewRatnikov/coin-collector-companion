'use client';

import { useState } from 'react';
import { parseAmount, type OwnershipValues } from '@coin-collector/shared';
import { CoinDetailsForm } from '@/components/catalog/coin-details-form';
import { ServerWakingNotice } from '@/components/ui/server-waking-notice';
import { draftPatch, initialDraft, validateDraft, type DetailsDraft, type DetailsErrors } from '@/lib/coin-details';
import { useSaveCoinDetails } from '@/lib/hooks/use-collection';
import { useSlowLoading } from '@/lib/hooks/use-slow-loading';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { readLastCurrency } from '@/lib/last-currency';
import { formatAmountInput } from '@/lib/money';

export interface QuickAddDetailsProps {
  coinId: string;
  coinTitle: string;
  values: OwnershipValues;
  onDone: () => void;
}

type Field = 'copies' | 'amount' | 'note';
const FIELD_ORDER: readonly Field[] = ['copies', 'amount', 'note'];

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/**
 * R14: optional details for a coin that is already saved (in the Quick add sheet, and from the
 * set page toast). Saving is not optimistic (ADR 2026-12-12); leaving without saving keeps the
 * coin as it is.
 */
export function QuickAddDetails({ coinId, coinTitle, values, onDone }: QuickAddDetailsProps) {
  const { t, locale } = useTranslation();
  const saveMutation = useSaveCoinDetails();
  const [draft, setDraft] = useState<DetailsDraft>(() =>
    initialDraft(values, locale, readLastCurrency() ?? 'USD'),
  );
  const [errors, setErrors] = useState<DetailsErrors>({});
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const showWaking = useSlowLoading(saving);

  function handleChange(next: DetailsDraft) {
    setDraft(next);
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
    if (saving) return;
    const found = validateDraft(draft);
    if (FIELD_ORDER.some((field) => found[field] !== undefined)) {
      setErrors(found);
      return;
    }
    const patch = draftPatch(draft, values);
    if (patch === null) {
      onDone();
      return;
    }
    setSaving(true);
    setFailed(false);
    try {
      await saveMutation.mutateAsync({ coinId, patch });
    } catch {
      setSaving(false);
      setFailed(true);
      return;
    }
    setSaving(false);
    onDone();
  }

  return (
    <div data-testid="quick-add-details" data-coin-title={coinTitle} className="flex min-w-0 flex-col gap-4">
      <p data-testid="quick-add-details-hint" className="text-sm text-neutral-700 [overflow-wrap:anywhere]">
        {t('quickAdd.detailsHint')}
      </p>
      <CoinDetailsForm
        draft={draft}
        errors={errors}
        layout="sheet"
        disabled={saving}
        onChange={handleChange}
        onBlurField={handleBlur}
      />
      {failed && !saving && (
        <p role="alert" className="text-[13px] font-medium text-danger">
          {t('coinDetail.detailsFailed')}
        </p>
      )}
      <ServerWakingNotice show={showWaking} />
      <div className="flex flex-col gap-2 min-[480px]:flex-row-reverse">
        <button
          type="button"
          data-testid="quick-add-details-save"
          disabled={saving}
          aria-busy={saving || undefined}
          onClick={() => void handleSave()}
          className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-[18px] text-sm font-medium text-on-accent hover:bg-accent-800 disabled:cursor-default disabled:opacity-80 ${FOCUS_CLASSES}`}
        >
          {saving ? t('coinDetail.saving') : t('quickAdd.saveDetails')}
        </button>
        <button
          type="button"
          data-testid="quick-add-details-back"
          disabled={saving}
          onClick={onDone}
          className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card px-[18px] text-sm font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-60 ${FOCUS_CLASSES}`}
        >
          {t('common.cancel')}
        </button>
      </div>
    </div>
  );
}
