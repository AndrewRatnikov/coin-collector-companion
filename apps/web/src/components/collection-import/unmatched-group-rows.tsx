'use client';

import { Fragment, useState } from 'react';
import { GradeChip } from '@/components/ui/grade-chip';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import {
  GROUP_ROWS_PAGE_SIZE,
  rowEditFor,
  type RowEdit,
  type RowEdits,
  type UnmatchedGroup,
  type YearError,
} from '@/lib/import-own-coins';

export interface UnmatchedGroupRowsProps {
  /** id of the rows' container (the group's expand button points at it). */
  id: string;
  group: UnmatchedGroup;
  /** Both the country and the denomination are chosen. */
  ready: boolean;
  rowEdits: RowEdits;
  yearErrors: Readonly<Record<number, YearError>>;
  selected: ReadonlySet<number>;
  atCap: boolean;
  hasGradeColumn: boolean;
  maxYear: number;
  /** 'table': the nested desktop table; 'list': the phone rows. */
  layout: 'table' | 'list';
  onToggleRow: (line: number) => void;
  onRowEditChange: (line: number, edit: RowEdit) => void;
  onYearBlur: (line: number) => void;
}

const inputClassName =
  'min-h-11 w-full min-w-0 rounded-[var(--radius-sm)] border bg-[var(--color-surface)] px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--color-accent-200)] md:min-h-9';

/** The rows of an expanded step 2 group: checkbox, year, mint mark, variety (and grade). */
export function UnmatchedGroupRows({
  id,
  group,
  ready,
  rowEdits,
  yearErrors,
  selected,
  atCap,
  hasGradeColumn,
  maxYear,
  layout,
  onToggleRow,
  onRowEditChange,
  onYearBlur,
}: UnmatchedGroupRowsProps) {
  const { t } = useTranslation();
  const [showAll, setShowAll] = useState(false);
  const rows = showAll ? group.rows : group.rows.slice(0, GROUP_ROWS_PAGE_SIZE);
  const hidden = group.rows.length - rows.length;

  const cells = rows.map((row) => {
    const line = row.line;
    const edit = rowEditFor(row, rowEdits);
    const yearError = yearErrors[line];
    const isSelected = selected.has(line);
    const disabled = !ready || yearError !== undefined || (atCap && !isSelected);
    const errorId = `${id}-year-error-${line}`;
    const errorText =
      yearError === undefined
        ? null
        : yearError === 'required'
          ? fill(t('import.own.yearRequired'), { line })
          : fill(t('import.own.yearRange'), { line, max: maxYear });

    const checkbox = (
      <input
        type="checkbox"
        data-testid="import-own-row-checkbox"
        aria-label={fill(t('import.own.selectRow'), { line })}
        checked={isSelected}
        disabled={disabled}
        onChange={() => onToggleRow(line)}
        className="h-4 w-4 accent-[var(--color-accent-700)]"
      />
    );
    const year = (
      <input
        type="text"
        inputMode="numeric"
        data-testid="import-own-row-year"
        aria-label={fill(t('import.own.yearLabel'), { line })}
        aria-invalid={yearError !== undefined ? 'true' : undefined}
        aria-describedby={yearError !== undefined ? errorId : undefined}
        value={edit.year}
        onChange={(event) => onRowEditChange(line, { ...edit, year: event.target.value })}
        onBlur={() => onYearBlur(line)}
        className={`${inputClassName} ${
          yearError !== undefined ? 'border-2 border-danger' : 'border-[var(--color-divider)]'
        }`}
      />
    );
    const mintMark = (
      <input
        type="text"
        data-testid="import-own-row-mint-mark"
        aria-label={fill(t('import.own.mintMarkLabel'), { line })}
        placeholder={t('import.own.mintPlaceholder')}
        value={edit.mintMark}
        onChange={(event) => onRowEditChange(line, { ...edit, mintMark: event.target.value })}
        className={`${inputClassName} border-[var(--color-divider)]`}
      />
    );
    const variety = (
      <input
        type="text"
        data-testid="import-own-row-variety"
        aria-label={fill(t('import.own.varietyLabel'), { line })}
        value={edit.variety}
        onChange={(event) => onRowEditChange(line, { ...edit, variety: event.target.value })}
        className={`${inputClassName} border-[var(--color-divider)]`}
      />
    );
    const error = errorText !== null && (
      <p
        id={errorId}
        data-testid="import-own-row-year-error"
        className="rounded-[var(--radius-sm)] border border-danger-line bg-danger-bg px-3 py-2 text-[13px] text-danger"
      >
        {errorText}
      </p>
    );
    return { row, line, checkbox, year, mintMark, variety, error };
  });

  const showMore = hidden > 0 && (
    <button
      type="button"
      data-testid="import-own-show-more-rows"
      onClick={() => setShowAll(true)}
      className="min-h-11 text-[13px] text-[var(--color-accent)] underline-offset-4 hover:underline md:min-h-0"
    >
      {fill(t(hidden === 1 ? 'import.own.showMoreRowsOne' : 'import.own.showMoreRowsOther'), {
        count: hidden,
      })}
    </button>
  );

  if (layout === 'table') {
    const columns = hasGradeColumn ? 6 : 5;
    return (
      <div
        id={id}
        data-testid="import-own-group-rows"
        className="flex flex-col gap-2 bg-neutral-100 px-3 py-2"
      >
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-[0.12em] text-[var(--color-neutral-600)]">
              <th className="w-10 py-1 font-normal">
                <span className="sr-only">{t('import.own.columnSelected')}</span>
              </th>
              <th className="w-16 py-1 font-normal">{t('import.warnings.line')}</th>
              <th className="w-24 py-1 font-normal">{t('import.field.year')}</th>
              <th className="w-24 py-1 font-normal">{t('import.field.mintMark')}</th>
              <th className="py-1 font-normal">{t('import.field.variety')}</th>
              {hasGradeColumn && <th className="w-20 py-1 font-normal">{t('grade.label')}</th>}
            </tr>
          </thead>
          <tbody>
            {cells.map((cell) => (
              <Fragment key={cell.line}>
                <tr data-testid="import-own-row" data-line={cell.line}>
                  <td className="py-1">{cell.checkbox}</td>
                  <td
                    data-testid="import-own-row-line"
                    className="py-1 [font-family:var(--font-mono)] text-[12px] tabular-nums text-[var(--color-neutral-600)]"
                  >
                    {cell.line}
                  </td>
                  <td className="py-1 pr-2">{cell.year}</td>
                  <td className="py-1 pr-2">{cell.mintMark}</td>
                  <td className="py-1 pr-2">{cell.variety}</td>
                  {hasGradeColumn && (
                    <td className="py-1">
                      {cell.row.grade !== null && (
                        <GradeChip grade={cell.row.grade} testId="import-own-row-grade" />
                      )}
                    </td>
                  )}
                </tr>
                {cell.error && (
                  <tr>
                    <td colSpan={columns} className="pb-2">
                      {cell.error}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
          </tbody>
        </table>
        {showMore && <div>{showMore}</div>}
      </div>
    );
  }

  return (
    <div id={id} data-testid="import-own-group-rows" className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2">
        {cells.map((cell) => (
          <li
            key={cell.line}
            data-testid="import-own-row"
            data-line={cell.line}
            className="flex flex-col gap-1"
          >
            <div className="grid grid-cols-[44px_70px_52px_minmax(0,1fr)] items-center gap-2">
              <label className="flex h-11 w-11 items-center justify-center">{cell.checkbox}</label>
              {cell.year}
              {cell.mintMark}
              {cell.variety}
            </div>
            {cell.error}
          </li>
        ))}
      </ul>
      {showMore}
    </div>
  );
}
