'use client';

import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { LINK_CLASSNAME, MONO_CLASSNAME } from './stats-shared';

export interface TableToggleRow {
  key: string;
  cells: ReactNode[];
}

export interface TableToggleProps {
  caption: string;
  columns: string[];
  rows: TableToggleRow[];
}

const CELL_CLASSNAME = 'border-b border-neutral-200 py-[9px] text-[13px]';

function alignment(index: number): string {
  return index === 0 ? 'pr-[8px] text-left' : 'pl-[8px] text-right';
}

/** "Show as table": the numbers of a chart as a real table, in the page only while open. */
export function TableToggle({ caption, columns, rows }: TableToggleProps) {
  const { t } = useTranslation();
  const tableId = useId();
  const [open, setOpen] = useState(false);

  return (
    <>
      <button
        type="button"
        data-testid="stats-table-toggle"
        aria-expanded={open}
        aria-controls={open ? tableId : undefined}
        onClick={() => setOpen((current) => !current)}
        className={`-mt-[8px] -mb-[10px] inline-flex min-h-11 cursor-pointer items-center self-start text-[13px] ${LINK_CLASSNAME}`}
      >
        {t(open ? 'stats.hideTable' : 'stats.showTable')}
      </button>
      {open && (
        <table
          id={tableId}
          data-testid="stats-table"
          className="w-full border-separate border-spacing-0"
        >
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((column, index) => (
                <th
                  key={column}
                  scope="col"
                  className={`${CELL_CLASSNAME} ${alignment(index)} font-medium text-neutral-800`}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ key, cells }) => (
              <tr key={key}>
                {cells.map((cell, index) =>
                  index === 0 ? (
                    <th
                      key={index}
                      scope="row"
                      className={`${CELL_CLASSNAME} ${alignment(index)} font-normal text-neutral-800`}
                    >
                      {cell}
                    </th>
                  ) : (
                    <td
                      key={index}
                      className={`${CELL_CLASSNAME} ${alignment(index)} ${MONO_CLASSNAME} text-text`}
                    >
                      {cell}
                    </td>
                  ),
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </>
  );
}
