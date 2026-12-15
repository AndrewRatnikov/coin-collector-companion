'use client';

import { useId } from 'react';
import type { RefObject } from 'react';
import { DATA_REPORT_CATEGORIES, DATA_REPORT_FIELD_CATEGORIES, dataReportCurrentValue } from '@coin-collector/shared';
import type { DataReportCategory, DataReportValueSource } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { REPORT_CATEGORY_LABEL_KEYS, formatReportValue } from '@/lib/data-reports';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

export interface ReportCategoryFieldsetProps {
  coin: DataReportValueSource;
  category: DataReportCategory | null;
  value: string;
  takenCategories: ReadonlySet<DataReportCategory>;
  /** Message text, already translated. */
  categoryError: string | null;
  valueError: string | null;
  disabled: boolean;
  /** Attached to the first enabled radio. */
  firstRadioRef: RefObject<HTMLInputElement | null>;
  onCategoryChange: (category: DataReportCategory) => void;
  onValueChange: (value: string) => void;
  onValueBlur: () => void;
}

const FIELD_LABEL_KEYS: Partial<Record<DataReportCategory, MessageKey>> = {
  mintage: 'report.field.mintage',
  key_date: 'report.field.keyDate',
  year: 'report.field.year',
  mint_mark: 'report.field.mintMark',
  specs: 'report.field.specs',
  duplicate: 'report.field.duplicate',
};

const NUMERIC_CATEGORIES: ReadonlySet<DataReportCategory> = new Set<DataReportCategory>(['mintage', 'year']);

function hasField(category: DataReportCategory): boolean {
  return (DATA_REPORT_FIELD_CATEGORIES as readonly DataReportCategory[]).includes(category);
}

const CONTROL =
  'min-h-11 w-full rounded-[var(--radius-md)] border border-neutral-400 bg-card px-3 text-[15px] text-text disabled:opacity-60 aria-[invalid=true]:border-danger';

// "What looks wrong?": one radio row per category in R2 order, the current value beside the
// categories that have one, and the correct-value field under the chosen row.
export function ReportCategoryFieldset({
  coin,
  category,
  value,
  takenCategories,
  categoryError,
  valueError,
  disabled,
  firstRadioRef,
  onCategoryChange,
  onValueChange,
  onValueBlur,
}: ReportCategoryFieldsetProps) {
  const { t, locale } = useTranslation();
  const baseId = useId();
  const categoryErrorId = `${baseId}-category-error`;
  const valueId = `${baseId}-value`;
  const valueErrorId = `${baseId}-value-error`;
  const firstEnabled = DATA_REPORT_CATEGORIES.find((c) => !takenCategories.has(c));

  function renderValueField(chosen: DataReportCategory) {
    const labelKey = FIELD_LABEL_KEYS[chosen];
    if (!labelKey) return null;
    const invalid = valueError !== null;
    return (
      <div className="flex flex-col gap-1 px-3 pb-3">
        <label htmlFor={valueId} className="text-[13px] font-medium text-neutral-800">
          {t(labelKey)}
        </label>
        {chosen === 'key_date' ? (
          <select
            id={valueId}
            data-testid="report-value-select"
            value={value}
            disabled={disabled}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? valueErrorId : undefined}
            onChange={(event) => onValueChange(event.target.value)}
            onBlur={onValueBlur}
            className={CONTROL}
          >
            <option value="" />
            <option value="yes">{t('report.yes')}</option>
            <option value="no">{t('report.no')}</option>
          </select>
        ) : (
          <input
            id={valueId}
            data-testid="report-value-input"
            type="text"
            inputMode={NUMERIC_CATEGORIES.has(chosen) ? 'numeric' : undefined}
            placeholder={chosen === 'specs' ? t('report.field.specsPlaceholder') : undefined}
            value={value}
            disabled={disabled}
            aria-invalid={invalid ? true : undefined}
            aria-describedby={invalid ? valueErrorId : undefined}
            onChange={(event) => onValueChange(event.target.value)}
            onBlur={onValueBlur}
            className={CONTROL}
          />
        )}
        {invalid && (
          <p id={valueErrorId} data-testid="report-value-error" className="text-[13px] text-danger">
            {valueError}
          </p>
        )}
      </div>
    );
  }

  return (
    <fieldset
      data-testid="report-category-fieldset"
      aria-describedby={categoryError !== null ? categoryErrorId : undefined}
      className="flex min-w-0 flex-col gap-2"
    >
      <legend className="mb-2 text-[15px] font-semibold text-text">{t('report.question')}</legend>
      <div className="divide-y divide-neutral-200 overflow-hidden rounded-[var(--radius-md)] border border-neutral-300 bg-card">
        {DATA_REPORT_CATEGORIES.map((c) => {
          const taken = takenCategories.has(c);
          const chosen = category === c;
          const current = dataReportCurrentValue(c, coin);
          return (
            <div key={c} className={chosen ? 'bg-[color:var(--color-accent-100)]' : undefined}>
              <label
                data-testid={`report-category-${c}`}
                className={`flex min-h-11 items-center gap-3 px-3 py-2 text-[14px] ${
                  taken ? 'text-neutral-600' : 'cursor-pointer text-text'
                }`}
              >
                <input
                  ref={c === firstEnabled ? firstRadioRef : undefined}
                  type="radio"
                  name="report-category"
                  value={c}
                  data-testid={`report-category-radio-${c}`}
                  checked={chosen}
                  disabled={disabled || taken}
                  aria-invalid={categoryError !== null ? true : undefined}
                  onChange={() => onCategoryChange(c)}
                  className="size-4 shrink-0 accent-[color:var(--color-accent)]"
                />
                <span className="min-w-0 flex-1">
                  {t(REPORT_CATEGORY_LABEL_KEYS[c])}
                  {taken && (
                    <span data-testid={`report-category-taken-${c}`} className="ml-1 text-neutral-600">
                      {t('report.alreadyReported')}
                    </span>
                  )}
                </span>
                {current !== null && (
                  <span
                    data-testid={`report-category-now-${c}`}
                    className="shrink-0 text-right font-mono text-[12px] text-neutral-700 [overflow-wrap:anywhere]"
                  >
                    {fill(t('report.now'), { value: formatReportValue(current, t, locale) })}
                  </span>
                )}
              </label>
              {chosen && hasField(c) && renderValueField(c)}
            </div>
          );
        })}
      </div>
      {categoryError !== null && (
        <p id={categoryErrorId} data-testid="report-category-error" className="text-[13px] text-danger">
          {categoryError}
        </p>
      )}
    </fieldset>
  );
}
