'use client';

import { getCoinName, type QuickAddCoin } from '@coin-collector/shared';
import { fill } from '@/lib/fill-template';
import { useTranslation } from '@/lib/i18n/i18n-context';
import { cellLimit, type RollCounts, type RollGridModel } from '@/lib/roll-grid';

export interface RollGridProps {
  grid: RollGridModel;
  counts: RollCounts;
  /** The last tapped cell: the bar under the grid edits it. */
  activeCoinId: string | null;
  /** After a save with an unknown outcome: taps, −, + and typing do nothing (R26). */
  locked: boolean;
  /** While saving: every control is disabled. */
  disabled: boolean;
  onTap: (coin: QuickAddCoin) => void;
  onSetCount: (coin: QuickAddCoin, n: number) => void;
}

const FOCUS_CLASSES = 'focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-accent-700';
const STEP_BUTTON = `inline-flex size-11 flex-none cursor-pointer items-center justify-center rounded-[var(--radius-md)] border border-neutral-400 bg-card text-lg font-medium text-text hover:bg-neutral-100 disabled:cursor-default disabled:opacity-50 aria-disabled:cursor-default aria-disabled:opacity-50 ${FOCUS_CLASSES}`;

function findCoin(grid: RollGridModel, coinId: string | null): QuickAddCoin | null {
  if (coinId === null) return null;
  for (const row of grid.rows) {
    for (const coin of Object.values(row.cells)) {
      if (coin?.id === coinId) return coin;
    }
  }
  return null;
}

/**
 * The roll grid (R22 to R25): a row per year (or design), a column per mint mark, one button per
 * coin that adds one per tap up to what still fits under 9,999, "–" where the catalog has no coin.
 * The bar under it lowers, raises or types the last tapped cell's number. The grid scrolls
 * sideways inside the sheet with the label column kept in view.
 */
export function RollGrid({ grid, counts, activeCoinId, locked, disabled, onTap, onSetCount }: RollGridProps) {
  const { t } = useTranslation();
  const active = findCoin(grid, activeCoinId);
  const frozen = locked || disabled;

  function countOf(coin: QuickAddCoin): number {
    return counts[coin.id] ?? 0;
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div className="-mx-1 overflow-x-auto px-1">
        <table data-testid="roll-grid" className="w-full border-separate border-spacing-1 text-sm">
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-[1] bg-card px-2 py-1 text-left text-[13px] font-medium text-neutral-700"
              >
                {grid.mode === 'design' ? t('quickAdd.colDesign') : t('quickAdd.colYear')}
              </th>
              {grid.columns.map((mark) => (
                <th
                  key={mark}
                  scope="col"
                  data-testid="roll-grid-column"
                  data-mint-mark={mark}
                  className="min-w-[64px] px-1 py-1 text-center text-[13px] font-medium text-neutral-700"
                >
                  {mark === '' ? t('quickAdd.colNoMark') : mark}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grid.rows.map((row) => (
              <tr key={row.key} data-testid="roll-grid-row" data-row-key={row.key} data-year={row.year}>
                <th
                  scope="row"
                  data-testid="roll-grid-row-label"
                  className="sticky left-0 z-[1] bg-card px-2 py-1 text-left align-middle font-medium text-text [overflow-wrap:anywhere]"
                >
                  <span className="block">{row.label}</span>
                  {grid.mode === 'design' && (
                    <span className="block text-[12px] font-normal tabular-nums text-neutral-700">{row.year}</span>
                  )}
                </th>
                {grid.columns.map((mark) => {
                  const coin = row.cells[mark] ?? null;
                  if (coin === null) {
                    return (
                      <td key={mark} className="text-center align-middle">
                        <span data-testid="roll-grid-cell-none" className="text-neutral-700" aria-hidden="true">
                          –
                        </span>
                      </td>
                    );
                  }
                  const n = countOf(coin);
                  const isActive = coin.id === activeCoinId;
                  return (
                    <td key={mark} className="align-middle">
                      <button
                        type="button"
                        data-testid="roll-grid-cell"
                        data-coin-id={coin.id}
                        data-count={n}
                        disabled={disabled}
                        aria-disabled={locked || undefined}
                        aria-label={fill(t('quickAdd.cellLabel'), {
                          coin: getCoinName(coin).title,
                          n,
                          have: coin.quantity,
                        })}
                        onClick={() => {
                          if (!frozen) onTap(coin);
                        }}
                        className={`flex min-h-11 w-full min-w-[56px] cursor-pointer flex-col items-center justify-center rounded-[var(--radius-md)] border px-1 py-1 tabular-nums disabled:cursor-default aria-disabled:cursor-default ${
                          n > 0
                            ? 'border-accent-700 bg-accent-700 text-on-accent'
                            : 'border-[var(--color-divider)] bg-card text-text hover:bg-neutral-100'
                        } ${isActive ? 'ring-2 ring-accent-700 ring-offset-1' : ''} ${FOCUS_CLASSES}`}
                      >
                        <span data-testid="roll-grid-cell-count" className="text-[15px] font-semibold leading-tight">
                          {n > 0 ? `+${n}` : '+'}
                        </span>
                        {coin.quantity > 0 && (
                          <span
                            data-testid="roll-grid-cell-have"
                            className={`text-[11px] leading-tight ${n > 0 ? 'text-on-accent' : 'text-neutral-700'}`}
                          >
                            {fill(t('quickAdd.have'), { n: coin.quantity })}
                          </span>
                        )}
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {active && (
        <div
          data-testid="roll-grid-bar"
          className="flex flex-wrap items-center gap-3 rounded-[var(--radius-lg)] border border-[var(--color-divider)] bg-card p-3"
        >
          <div className="flex min-w-0 flex-1 basis-40 flex-col">
            <span data-testid="roll-grid-bar-title" className="text-[15px] font-medium text-text [overflow-wrap:anywhere]">
              {getCoinName(active).title} · {active.year}
              {active.mintMark === '' ? '' : `-${active.mintMark}`}
            </span>
            <span data-testid="roll-grid-bar-will-have" className="text-[13px] text-neutral-700">
              {fill(t('quickAdd.willHave'), { n: active.quantity, m: active.quantity + countOf(active) })}
            </span>
          </div>
          <div className="flex flex-none items-center gap-2">
            <button
              type="button"
              data-testid="roll-grid-bar-minus"
              aria-label={fill(t('quickAdd.minusLabel'), { coin: getCoinName(active).title })}
              disabled={disabled || countOf(active) === 0}
              aria-disabled={locked || undefined}
              onClick={() => {
                if (!frozen) onSetCount(active, countOf(active) - 1);
              }}
              className={STEP_BUTTON}
            >
              −
            </button>
            <input
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              data-testid="roll-grid-bar-input"
              aria-label={fill(t('quickAdd.countLabel'), { coin: getCoinName(active).title })}
              value={String(countOf(active))}
              disabled={disabled}
              readOnly={locked}
              onFocus={(event) => event.currentTarget.select()}
              onChange={(event) => {
                if (frozen) return;
                const digits = event.target.value.replace(/\D/g, '');
                onSetCount(active, digits === '' ? 0 : Number(digits));
              }}
              className="h-11 w-20 rounded-[var(--radius-md)] border border-neutral-400 bg-card px-2 text-center text-[15px] tabular-nums text-text focus-visible:outline-2 focus-visible:outline-offset-[-1px] focus-visible:outline-accent-700"
            />
            <button
              type="button"
              data-testid="roll-grid-bar-plus"
              aria-label={fill(t('quickAdd.plusLabel'), { coin: getCoinName(active).title })}
              disabled={disabled || countOf(active) >= cellLimit(active.quantity)}
              aria-disabled={locked || undefined}
              onClick={() => {
                if (!frozen) onSetCount(active, countOf(active) + 1);
              }}
              className={STEP_BUTTON}
            >
              +
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
