'use client';

import { useRef } from 'react';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { gradeShortLabel } from '@/lib/grades';
import type { WantGroup, WantListMint, WantListYear } from '@/lib/missing-list';

/** Mark mode: every mint is a button that marks its coin as owned. */
export interface WantListMarking {
  /** The coin's full name, for screen readers. */
  coinLabel: (coinId: string) => string;
  /** False when the mark couldn't be kept; focus then stays on the coin. */
  onMark: (coinId: string) => boolean;
  /** Called instead of moving focus when no other coin button is left. */
  onLastMarked: () => void;
  error: { coinId: string; text: string; attempt: number } | null;
}

const MARK_BUTTON_CLASSES =
  'inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-300 bg-card px-3 text-text hover:border-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-700';

export interface WantListTableProps {
  groups: WantGroup[];
  /** Default: shown when there are two or more groups. */
  showGroupHeadings?: boolean;
  /** Shown for a mint with an empty label (a plain coin). */
  plainLabel: string;
  variant: 'missing' | 'upgrade';
  /** Applied to the root, e.g. a top margin. */
  className?: string;
  /** Only with variant 'missing'. */
  marking?: WantListMarking;
}

/**
 * Every want list's format: groups by (country, denomination), one row per year, the mints of a
 * year on one line. The upgrade variant appends "(grade → target)" to each mint.
 */
export function WantListTable({
  groups,
  showGroupHeadings,
  plainLabel,
  variant,
  className,
  marking,
}: WantListTableProps) {
  const { t } = useTranslation();
  const rootRef = useRef<HTMLDivElement>(null);
  const showHeadings = showGroupHeadings ?? groups.length > 1;

  function mintText(mint: WantListMint): string {
    const base = `${mint.label || plainLabel}${mint.isKeyDate ? ' ★' : ''}`;
    if (variant !== 'upgrade' || !mint.targetGrade) return base;
    const from = mint.grade ? gradeShortLabel(t, mint.grade) : t('missingList.noGrade');
    return `${base} (${from} → ${gradeShortLabel(t, mint.targetGrade)})`;
  }

  function mintsText(row: WantListYear): string {
    return row.mints.map(mintText).join(' · ');
  }

  function markCoin(button: HTMLButtonElement, coinId: string, { onMark, onLastMarked }: WantListMarking) {
    // Read first: the tapped button leaves the table, and focus must not leave with it.
    const buttons = [...(rootRef.current?.querySelectorAll<HTMLButtonElement>('button[data-coin-id]') ?? [])];
    const index = buttons.indexOf(button);
    if (!onMark(coinId)) return;
    const neighbour = buttons[index + 1] ?? buttons[index - 1];
    if (neighbour) neighbour.focus();
    else onLastMarked();
  }

  function mintButtons(row: WantListYear, mode: WantListMarking) {
    const { error } = mode;
    return (
      <>
        <div className="flex flex-wrap gap-2 print:hidden">
          {row.mints.map((mint) => (
            <button
              key={mint.coinId}
              type="button"
              data-testid="want-list-mark-button"
              data-coin-id={mint.coinId}
              aria-label={fill(t('wantList.markCoinLabel'), { coin: mode.coinLabel(mint.coinId) })}
              onClick={(event) => markCoin(event.currentTarget, mint.coinId, mode)}
              className={MARK_BUTTON_CLASSES}
            >
              {mintText(mint)}
            </button>
          ))}
        </div>
        {error && row.mints.some((mint) => mint.coinId === error.coinId) && (
          <p
            key={error.attempt}
            data-testid="want-list-mark-error"
            role="alert"
            className="mt-2 text-sm [font-family:var(--font-body)] text-danger print:hidden"
          >
            {error.text}
          </p>
        )}
        {/* globals.css hides every button in print. */}
        <span data-testid="want-list-mints-print" className="hidden print:inline">
          {mintsText(row)}
        </span>
      </>
    );
  }

  return (
    <div ref={rootRef} data-testid="want-list-table" data-variant={variant} className={className}>
      {groups.map((group, index) => (
        <div
          key={group.key}
          data-testid="want-list-group"
          data-group-key={group.key}
          className={showHeadings && index > 0 ? 'mt-3' : undefined}
        >
          {showHeadings && (
            <h3 data-testid="want-list-group-heading" className="mb-1 text-[13px] font-medium text-neutral-800">
              {`${group.country} · ${group.denomination}`}
            </h3>
          )}
          <table className="w-full border-collapse font-mono text-[13px]">
            <tbody>
              {group.years.map((row) => (
                <tr
                  key={row.year}
                  data-testid="want-list-row"
                  data-year={row.year}
                  className="border-b border-dashed border-neutral-300 last:border-b-0"
                >
                  <th
                    scope="row"
                    data-testid="want-list-year"
                    className={`w-16 py-1.5 text-left align-top font-medium text-text${marking ? ' leading-[44px] print:leading-[inherit]' : ''}`}
                  >
                    {row.year}
                  </th>
                  <td data-testid="want-list-mints" className="py-1.5 text-neutral-800">
                    {marking ? mintButtons(row, marking) : mintsText(row)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}
