'use client';

import type { CSSProperties } from 'react';
import Link from 'next/link';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { formatCount } from './stats-format';
import { FOCUS_RING, MONO_CLASSNAME } from './stats-shared';

export interface BarListRow {
  key: string;
  label: string;
  count: number;
  href?: string;
  muted?: boolean;
}

export interface BarListProps {
  testId: string;
  rows: BarListRow[];
  other?: { label: string; count: number } | null;
}

const ROW_CLASSNAME =
  'grid grid-cols-[118px_minmax(0,1fr)_var(--count-width)] items-center gap-[12px] min-[900px]:grid-cols-[140px_minmax(0,1fr)_var(--count-width)]';
const LABEL_CLASSNAME = 'text-[14px] leading-[1.3] [overflow-wrap:anywhere]';
const MIN_COUNT_WIDTH = 34;
const COUNT_CHAR_WIDTH = 8; // one 13px mono character

/** Horizontal bars as a real list, with every number as text. */
export function BarList({ testId, rows, other }: BarListProps) {
  const { t, locale } = useTranslation();
  const counts = [...rows.map((row) => row.count), ...(other ? [other.count] : [])];
  const max = Math.max(...counts, 1);
  const longest = Math.max(...counts.map((count) => formatCount(count, locale).length), 1);
  const style = {
    '--count-width': `${Math.max(MIN_COUNT_WIDTH, longest * COUNT_CHAR_WIDTH)}px`,
  } as CSSProperties;

  function cells(label: string, count: number, muted: boolean, labelTone: string) {
    return (
      <>
        <span className={`${LABEL_CLASSNAME} ${labelTone}`}>{label}</span>
        <span aria-hidden="true" className="block">
          <span
            className={`block h-[12px] rounded-r-[4px] ${muted ? 'bg-neutral-400' : 'bg-accent'}`}
            style={{ width: `${(count / max) * 100}%`, minWidth: count > 0 ? 3 : 0 }}
          />
        </span>
        <span
          data-testid="stats-bar-count"
          className={`${MONO_CLASSNAME} text-right text-[13px] text-text`}
        >
          {formatCount(count, locale)}
        </span>
      </>
    );
  }

  return (
    <ul data-testid={testId} style={style}>
      {rows.map(({ key, label, count, href, muted = false }) => (
        <li key={key} data-testid="stats-bar-row" data-label={label}>
          {href ? (
            <Link
              data-testid="stats-bar-link"
              href={href}
              aria-label={fill(t(count === 1 ? 'stats.rowOpensOne' : 'stats.rowOpensOther'), {
                label,
                n: formatCount(count, locale),
              })}
              className={`${ROW_CLASSNAME} group min-h-11 ${FOCUS_RING}`}
            >
              {cells(
                label,
                count,
                muted,
                'text-accent-700 underline underline-offset-2 group-hover:text-accent-800',
              )}
            </Link>
          ) : (
            <div className={`${ROW_CLASSNAME} min-h-[34px]`}>
              {cells(label, count, muted, 'text-neutral-800')}
            </div>
          )}
        </li>
      ))}
      {other && (
        <li data-testid="stats-bar-other">
          <div className={`${ROW_CLASSNAME} min-h-[34px]`}>
            {cells(other.label, other.count, true, 'text-neutral-800')}
          </div>
        </li>
      )}
    </ul>
  );
}
