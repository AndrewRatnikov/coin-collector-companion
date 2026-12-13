'use client';

import type { ImportPreviewWarning } from '@coin-collector/shared';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { MessageKey } from '@/lib/i18n/locales/en';

export interface ImportDetailWarningsProps {
  /** The preview's non-grade warnings (copies, price, currency, note). */
  warnings: ImportPreviewWarning[];
}

/**
 * "Details not recognised": one item per unreadable detail cell, in the order given, with its
 * file line, the reason and the cell text (left out when empty, e.g. a note that is too long).
 * A line can appear more than once. Renders nothing when there are no warnings.
 */
export function ImportDetailWarnings({ warnings }: ImportDetailWarningsProps) {
  const { t } = useTranslation();
  if (warnings.length === 0) return null;

  return (
    <section
      data-testid="import-detail-warnings"
      className="flex flex-col gap-2 border-y border-[var(--color-divider)] py-4"
    >
      <h2 className="text-[18px] font-normal [font-family:var(--font-heading)]">
        {t('import.detailWarnings.title')} ({warnings.length})
      </h2>
      <p className="text-sm text-[var(--color-neutral-600)]">{t('import.detailWarnings.intro')}</p>
      <ul className="flex flex-col gap-1 text-sm">
        {warnings.map((warning, index) => (
          <li
            key={`${warning.line}-${warning.code}-${index}`}
            data-testid="import-detail-warning-item"
            data-line={warning.line}
            className="flex flex-wrap items-baseline gap-x-3"
          >
            <span className="[font-family:var(--font-mono)] text-[12px] tabular-nums text-[var(--color-neutral-600)]">
              {t('import.warnings.line')} {warning.line}
            </span>
            <span>{t(`import.warning.${warning.code}` as MessageKey)}</span>
            {warning.value !== '' && (
              <span className="text-[var(--color-neutral-600)] [overflow-wrap:anywhere]">
                &ldquo;<span data-testid="import-detail-warning-value">{warning.value}</span>&rdquo;
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
