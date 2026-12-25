'use client';

import { useId } from 'react';
import { IMPORT_SOURCES, type ImportSource } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { IMPORT_SOURCE_LABEL_KEYS } from '@/lib/import-source';

export interface ImportSourcePickerProps {
  value: ImportSource;
  onChange: (source: ImportSource) => void;
  /** The how-to disclosure; the page decides it once at load (open on desktop). */
  howToOpen: boolean;
  onHowToOpenChange: (open: boolean) => void;
}

const RADIO_TEST_IDS: Record<ImportSource, string> = {
  spreadsheet: 'import-source-spreadsheet',
  openNumismat: 'import-source-open-numismat',
  colnect: 'import-source-colnect',
  ucoin: 'import-source-ucoin',
};

const FOCUS_RING =
  'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/** Part 1 of Start (R1, R3, R4): where the list is from, how to get a CSV, and the example file. */
export function ImportSourcePicker({ value, onChange, howToOpen, onHowToOpenChange }: ImportSourcePickerProps) {
  const { t } = useTranslation();
  const panelId = useId();
  const sourceName = t(IMPORT_SOURCE_LABEL_KEYS[value]);
  const howToTitle =
    value === 'spreadsheet'
      ? t('import.howto.titleSpreadsheet')
      : fill(t('import.howto.title'), { source: sourceName });

  return (
    <fieldset data-testid="import-source-picker" className="flex min-w-0 flex-col gap-4">
      <legend className="mb-3 p-0">
        <h2 className="flex items-baseline gap-2 text-[20px] font-normal [font-family:var(--font-heading)]">
          <span aria-hidden="true" className="text-[13px] tabular-nums text-[var(--color-neutral-600)]">
            1
          </span>
          {t('import.source.title')}
        </h2>
      </legend>

      <div className="grid grid-cols-2 gap-2 md:grid-cols-1">
        {IMPORT_SOURCES.map((source) => (
          <label
            key={source}
            className={`flex min-h-11 cursor-pointer items-start gap-2 rounded-[var(--radius-md)] border px-3 py-2.5 text-sm has-[:checked]:border-2 has-[:checked]:border-accent-700 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent-700 ${
              source === value ? 'border-accent-700' : 'border-[var(--color-divider)]'
            } ${source === 'spreadsheet' ? 'col-span-2 md:col-span-1' : ''}`}
          >
            <input
              type="radio"
              name="import-source"
              value={source}
              data-testid={RADIO_TEST_IDS[source]}
              checked={source === value}
              onChange={() => onChange(source)}
              className="mt-[3px] accent-[var(--color-accent-700)]"
            />
            <span className="flex flex-col">
              <span>{t(IMPORT_SOURCE_LABEL_KEYS[source])}</span>
              {source === 'spreadsheet' && (
                <span className="text-[12px] text-[var(--color-neutral-600)]">
                  {t('import.source.spreadsheetHint')}
                </span>
              )}
            </span>
          </label>
        ))}
      </div>

      <p data-testid="import-source-not-listed" className="text-[13px] text-[var(--color-neutral-600)]">
        {t('import.source.notListed')}
      </p>

      <div className="flex flex-col gap-2 border-t border-[var(--color-divider)] pt-3">
        <h3 className="text-sm font-medium">
          <button
            type="button"
            data-testid="import-howto-toggle"
            aria-expanded={howToOpen}
            aria-controls={panelId}
            onClick={() => onHowToOpenChange(!howToOpen)}
            className={`min-h-11 cursor-pointer text-left hover:text-accent-700 md:min-h-0 ${FOCUS_RING}`}
          >
            {howToTitle}
          </button>
        </h3>
        <div
          id={panelId}
          data-testid="import-howto-panel"
          hidden={!howToOpen}
          className="text-[13px] text-[var(--color-neutral-600)]"
        >
          {value === 'spreadsheet' ? (
            <ol data-testid="import-howto-sheet" className="flex list-decimal flex-col gap-1 pl-5">
              <li>{t('import.howto.sheet1')}</li>
              <li>{t('import.howto.sheet2')}</li>
              <li>{t('import.howto.sheet3')}</li>
            </ol>
          ) : (
            <p data-testid="import-howto-app">{fill(t('import.howto.app'), { source: sourceName })}</p>
          )}
        </div>
      </div>

      <p className="text-[13px]">
        <a
          data-testid="import-example-link"
          href="/example-collection.csv"
          download
          className={`text-accent-700 underline-offset-4 hover:underline ${FOCUS_RING}`}
        >
          {t('import.example')}
        </a>{' '}
        <span className="text-[var(--color-neutral-600)]">· {t('import.exampleHint')}</span>
      </p>
    </fieldset>
  );
}
