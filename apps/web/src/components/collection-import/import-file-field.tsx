'use client';

import { useId } from 'react';
import type { DragEvent } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import type { ImportFileError } from '@/lib/import-review';

export interface ImportFileFieldProps {
  file: File | null;
  /** The page checks the file (R5) and keeps it only when it passes. */
  onFileChosen: (file: File) => void;
  error: ImportFileError | null;
  reading: boolean;
  onRead: () => void;
  /** A dropped file is taken on desktop only. */
  isDesktop: boolean;
}

const primaryButtonClassName =
  'inline-flex min-h-11 items-center justify-center rounded-[var(--radius-md)] bg-accent-700 px-[22px] text-[13px] font-medium uppercase tracking-[0.1em] text-on-accent hover:bg-accent-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

/** Part 2 of Start (R5–R7): the file, its error and Read my file. */
export function ImportFileField({ file, onFileChosen, error, reading, onRead, isDesktop }: ImportFileFieldProps) {
  const { t } = useTranslation();
  const errorId = useId();

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    const dropped = event.dataTransfer?.files?.[0];
    if (dropped) onFileChosen(dropped);
  }

  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h2 className="flex items-baseline gap-2 text-[20px] font-normal [font-family:var(--font-heading)]">
        <span aria-hidden="true" className="text-[13px] tabular-nums text-[var(--color-neutral-600)]">
          2
        </span>
        {t('import.file.title')}
      </h2>

      <div
        data-testid="import-file-field"
        onDragOver={isDesktop ? (event) => event.preventDefault() : undefined}
        onDrop={isDesktop ? handleDrop : undefined}
        className={`flex flex-col gap-2 rounded-[var(--radius-md)] p-4 ${
          error ? 'border-2 border-danger' : 'border border-dashed border-neutral-400'
        }`}
      >
        {isDesktop && <p className="text-sm text-[var(--color-neutral-600)]">{t('import.file.drop')}</p>}
        <label
          htmlFor="import-file"
          className="text-[11px] uppercase tracking-[0.14em] text-[var(--color-neutral-600)]"
        >
          {t('import.fileLabel')}
        </label>
        <input
          id="import-file"
          data-testid="import-file-input"
          type="file"
          accept=".csv,text/csv"
          aria-describedby={error ? errorId : undefined}
          onChange={(event) => {
            const chosen = event.target.files?.[0];
            if (chosen) onFileChosen(chosen);
          }}
          className="min-h-11 text-sm"
        />
        {file && (
          <p data-testid="import-file-chosen" className="text-sm font-medium [overflow-wrap:anywhere]">
            {file.name}
          </p>
        )}
      </div>

      {error && (
        <div data-testid="import-upload-error" role="alert" className="flex flex-col gap-1 text-sm text-danger">
          <p id={errorId} className="font-medium">
            ! {t(error.key)}
          </p>
          {error.hint && (
            <p data-testid="import-upload-error-hint" className="text-[var(--color-text)]">
              {t(error.hint)}
            </p>
          )}
        </div>
      )}

      <p data-testid="import-limits-hint" className="text-[13px] text-[var(--color-neutral-600)]">
        {t('import.limitsHint')}
      </p>

      <div>
        <button
          type="button"
          data-testid="import-upload-submit"
          disabled={!file || reading}
          onClick={onRead}
          className={primaryButtonClassName}
        >
          {t('import.read')}
        </button>
      </div>
    </section>
  );
}
