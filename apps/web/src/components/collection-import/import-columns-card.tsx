'use client';

import { useId, useState } from 'react';
import {
  IMPORT_FIELDS,
  OWNERSHIP_CURRENCIES,
  type ImportColumnMapping,
  type ImportField,
  type ImportPreviewRow,
  type OwnershipCurrency,
} from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';
import { formatImportCount } from '@/lib/import-own-coins';
import {
  columnFieldRows,
  columnFieldStatus,
  columnValues,
  missingFields,
  unusedColumns,
  type MissingField,
} from '@/lib/import-review';

export interface ImportColumnsCardProps {
  headers: string[];
  rows: ImportPreviewRow[];
  /** The mapping the preview used. The page remounts the card (via `key`) for every new preview. */
  mapping: ImportColumnMapping;
  /** Use these columns: reads the file again with this mapping. */
  onApply: (mapping: ImportColumnMapping) => void;
  applying: boolean;
  /** The re-read failed: the previous preview stays. */
  error: MessageKey | null;
  isDesktop: boolean;
  /** "Prices with no currency are in": shown only with both props and an applied totalPaid column. */
  defaultCurrency?: OwnershipCurrency;
  /** Acts at once, without Use these columns. */
  onDefaultCurrencyChange?: (currency: OwnershipCurrency) => void;
}

const FIELD_SLUGS: Record<ImportField, string> = {
  year: 'year',
  country: 'country',
  denomination: 'denomination',
  mintMark: 'mint-mark',
  variety: 'variety',
  combined: 'combined',
  grade: 'grade',
  copies: 'copies',
  totalPaid: 'total-paid',
  currency: 'currency',
  note: 'note',
};

// Literal selectors, one per field (the same ids as the old mapping form).
const FIELD_TEST_IDS: Record<ImportField, string> = {
  year: 'import-mapping-year',
  country: 'import-mapping-country',
  denomination: 'import-mapping-denomination',
  mintMark: 'import-mapping-mint-mark',
  variety: 'import-mapping-variety',
  combined: 'import-mapping-combined',
  grade: 'import-mapping-grade',
  copies: 'import-mapping-copies',
  totalPaid: 'import-mapping-total-paid',
  currency: 'import-mapping-currency',
  note: 'import-mapping-note',
};

const FIELD_LABELS: Record<ImportField, MessageKey> = {
  year: 'import.field.year',
  country: 'import.field.country',
  denomination: 'import.field.denomination',
  mintMark: 'import.field.mintMark',
  variety: 'import.field.variety',
  combined: 'import.field.combined',
  grade: 'import.field.grade',
  copies: 'import.field.copies',
  totalPaid: 'import.field.totalPaid',
  currency: 'import.field.currency',
  note: 'import.field.note',
};

const OPEN_VALUES = 3;
const SHORT_VALUES = 2;
const SHORT_FIELDS_PHONE = 4;

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';
const selectBaseClassName =
  'min-h-11 w-full max-w-[260px] rounded-[var(--radius-sm)] bg-[var(--color-surface)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-200)] md:min-h-9';
const linkButtonClassName = `inline-flex min-h-11 cursor-pointer items-center text-[13px] font-medium text-accent-700 underline-offset-4 hover:underline md:min-h-0 ${FOCUS_RING}`;

function Values({ values, testId }: { values: string[]; testId?: string }) {
  const { t } = useTranslation();
  return (
    <span data-testid={testId} className="flex min-w-0 flex-wrap gap-x-2 gap-y-0.5 text-[13px] text-[var(--color-neutral-600)]">
      {values.length === 0 ? (
        <span className="italic">{t('import.columns.blank')}</span>
      ) : (
        values.map((value, index) => (
          <span key={index} className="rounded-[2px] bg-neutral-100 px-1.5 [overflow-wrap:anywhere]">
            {value}
          </span>
        ))
      )}
    </span>
  );
}

/** Review's Columns card (R10–R15): a short line when every needed column was found, else the open table. */
export function ImportColumnsCard({
  headers,
  rows,
  mapping,
  onApply,
  applying,
  error,
  isDesktop,
  defaultCurrency,
  onDefaultCurrencyChange,
}: ImportColumnsCardProps) {
  const { t, locale } = useTranslation();
  const panelId = useId();
  const [draft, setDraft] = useState<ImportColumnMapping>(() => ({ ...mapping }));
  const [open, setOpen] = useState(false);
  const [showAllFields, setShowAllFields] = useState(false);

  const appliedComplete = missingFields(mapping).length === 0;
  const isOpen = !appliedComplete || open;
  const missing = missingFields(draft);
  const draftComplete = missing.length === 0;
  const showDefaultCurrency =
    defaultCurrency !== undefined && onDefaultCurrencyChange !== undefined && mapping.totalPaid !== undefined;

  function missingName(field: MissingField): string {
    return field === 'yearOrCoin' ? t('import.columns.yearOrCoin') : t(FIELD_LABELS[field]);
  }

  function toggle() {
    if (open) {
      // Closing without Use these columns changes nothing.
      setDraft({ ...mapping });
      setShowAllFields(false);
    }
    setOpen(!open);
  }

  function handleChange(field: ImportField, value: string) {
    setDraft((current) => {
      const next = { ...current };
      if (value === '') delete next[field];
      else next[field] = Number(value);
      return next;
    });
  }

  function handleUse() {
    if (applying || !draftComplete) return;
    const result: ImportColumnMapping = {};
    for (const field of IMPORT_FIELDS) {
      const column = draft[field];
      if (column !== undefined) result[field] = column;
    }
    onApply(result);
  }

  const status = draftComplete
    ? `✓ ${t(isDesktop ? 'import.columns.allFound' : 'import.columns.allFoundShort')}`
    : `! ${fill(t(missing.length === 1 ? 'import.columns.neededOne' : 'import.columns.neededOther'), {
        count: formatImportCount(missing.length, locale),
      })}`;

  // Short line (R12): the mapped fields in field order; the first 4 on a phone.
  const mappedFields = IMPORT_FIELDS.filter((field) => mapping[field] !== undefined);
  const shortFields = isDesktop ? mappedFields : mappedFields.slice(0, SHORT_FIELDS_PHONE);
  const moreOptional = mappedFields.length - shortFields.length;

  const { listed, hidden } = columnFieldRows(draft);
  const shownFields = showAllFields ? [...IMPORT_FIELDS] : listed;
  const unused = unusedColumns(headers, draft);

  return (
    <section
      data-testid="import-columns-card"
      className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-card p-4"
    >
      <h2 className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="text-[18px] font-normal [font-family:var(--font-heading)]">{t('import.columns.title')}</span>
        <span
          data-testid="import-columns-status"
          className={`text-[13px] ${draftComplete ? 'text-accent-700' : 'font-medium text-danger'}`}
        >
          {status}
        </span>
        {appliedComplete && (
          <button
            type="button"
            data-testid="import-columns-toggle"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={toggle}
            className={`ml-auto ${linkButtonClassName}`}
          >
            {t(isDesktop ? 'import.columns.change' : 'import.columns.changeShort')}
          </button>
        )}
      </h2>

      {!isOpen && (
        <p data-testid="import-columns-summary" className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
          {shortFields.map((field) => (
            <span
              key={field}
              data-testid="import-columns-summary-field"
              data-field={field}
              className="inline-flex flex-wrap items-baseline gap-x-1.5"
            >
              <span className="font-medium">{t(FIELD_LABELS[field])}</span>
              <Values values={columnValues(rows, mapping[field], SHORT_VALUES)} />
            </span>
          ))}
          {moreOptional > 0 && (
            <span data-testid="import-columns-more-optional" className="text-[13px] text-[var(--color-neutral-600)]">
              {fill(t('import.columns.moreOptional'), { count: formatImportCount(moreOptional, locale) })}
            </span>
          )}
        </p>
      )}

      <div id={panelId} hidden={!isOpen} className="flex flex-col gap-4">
        {isOpen && (
          <>
            {!draftComplete && (
              <p
                data-testid="import-columns-missing-alert"
                role="alert"
                className="rounded-[var(--radius-sm)] border border-danger bg-danger-bg px-3 py-2 text-sm text-danger"
              >
                {fill(t(missing.length === 1 ? 'import.columns.stillNeeded' : 'import.columns.stillNeededOther'), {
                  fields: new Intl.ListFormat(locale, { style: 'long', type: 'conjunction' }).format(
                    missing.map(missingName),
                  ),
                })}
              </p>
            )}

            <div data-testid="import-columns-table" className="flex flex-col">
              {isDesktop && (
                <p
                  aria-hidden="true"
                  className="grid grid-cols-[minmax(140px,1fr)_minmax(160px,1.2fr)_minmax(90px,auto)_2fr] gap-3 border-b border-[var(--color-divider)] pb-1 text-[11px] uppercase tracking-[0.14em] text-[var(--color-neutral-600)]"
                >
                  <span />
                  <span />
                  <span />
                  <span>{t('import.columns.valuesHeader')}</span>
                </p>
              )}
              {shownFields.map((field) => {
                const id = `import-mapping-${FIELD_SLUGS[field]}`;
                const fieldStatus = columnFieldStatus(field, draft);
                const column = draft[field];
                return (
                  <div
                    key={field}
                    data-testid="import-columns-field"
                    data-field={field}
                    className="grid grid-cols-1 gap-1 border-b border-[var(--color-divider)] py-2 md:grid-cols-[minmax(140px,1fr)_minmax(160px,1.2fr)_minmax(90px,auto)_2fr] md:items-center md:gap-3"
                  >
                    <label htmlFor={id} className="text-sm">
                      {t(FIELD_LABELS[field])}
                    </label>
                    <select
                      id={id}
                      data-testid={FIELD_TEST_IDS[field]}
                      value={column === undefined ? '' : String(column)}
                      onChange={(event) => handleChange(field, event.target.value)}
                      className={`${selectBaseClassName} ${
                        fieldStatus === 'needed' ? 'border-2 border-danger' : 'border border-[var(--color-divider)]'
                      }`}
                    >
                      <option value="">{t('import.mappingNotMapped')}</option>
                      {headers.map((header, index) => (
                        <option key={index} value={String(index)}>
                          {header}
                        </option>
                      ))}
                    </select>
                    <span
                      data-testid="import-columns-field-status"
                      className={`text-[13px] ${fieldStatus === 'needed' ? 'font-medium text-danger' : 'text-accent-700'}`}
                    >
                      {fieldStatus === 'found' && `✓ ${t('import.columns.found')}`}
                      {fieldStatus === 'needed' && `! ${t('import.columns.needed')}`}
                    </span>
                    {column === undefined ? (
                      <span data-testid="import-columns-field-values" />
                    ) : (
                      <Values testId="import-columns-field-values" values={columnValues(rows, column, OPEN_VALUES)} />
                    )}
                  </div>
                );
              })}
            </div>

            {!showAllFields && hidden.length > 0 && (
              <div>
                <button
                  type="button"
                  data-testid="import-columns-more-fields"
                  onClick={() => setShowAllFields(true)}
                  className={linkButtonClassName}
                >
                  {fill(t(hidden.length === 1 ? 'import.columns.moreFieldsOne' : 'import.columns.moreFieldsOther'), {
                    count: formatImportCount(hidden.length, locale),
                  })}
                </button>
              </div>
            )}

            {unused.length > 0 && (
              <div data-testid="import-columns-unused" className="flex flex-col gap-1">
                <p className="text-[13px] text-[var(--color-neutral-600)]">{t('import.columns.notUsed')}</p>
                <ul className="flex flex-col gap-1">
                  {unused.map((index) => (
                    <li
                      key={index}
                      data-testid="import-columns-unused-column"
                      className="flex flex-wrap items-baseline gap-x-2 text-sm"
                    >
                      <span className="font-medium [overflow-wrap:anywhere]">{headers[index]}</span>
                      <Values values={columnValues(rows, index, OPEN_VALUES)} />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                data-testid="import-columns-use"
                disabled={applying || !draftComplete}
                onClick={handleUse}
                className={`inline-flex min-h-11 items-center rounded-[var(--radius-md)] border border-accent-700 px-[18px] text-[13px] font-medium text-accent-700 hover:bg-accent-100 disabled:cursor-not-allowed disabled:opacity-50 md:min-h-9 ${FOCUS_RING}`}
              >
                {t('import.columns.use')}
              </button>
              {!appliedComplete && (
                <p data-testid="import-columns-rows-after" className="text-[13px] text-[var(--color-neutral-600)]">
                  {t('import.columns.rowsAfter')}
                </p>
              )}
            </div>
          </>
        )}
      </div>

      {showDefaultCurrency && (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="import-default-currency" className="text-[13px] text-[var(--color-neutral-600)]">
            {t('import.defaultCurrency')}
          </label>
          <select
            id="import-default-currency"
            data-testid="import-default-currency"
            value={defaultCurrency}
            onChange={(event) => onDefaultCurrencyChange?.(event.target.value as OwnershipCurrency)}
            className="min-h-11 w-fit rounded-[var(--radius-sm)] border border-[var(--color-divider)] bg-[var(--color-surface)] px-3 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-200)] md:min-h-9"
          >
            {OWNERSHIP_CURRENCIES.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && (
        <p data-testid="import-columns-error" role="alert" className="text-sm font-medium text-danger">
          {t(error)}
        </p>
      )}
    </section>
  );
}
