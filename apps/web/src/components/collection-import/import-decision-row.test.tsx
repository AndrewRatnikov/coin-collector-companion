/**
 * Tests for: ImportDecisionRow
 * Contract source: runs/run_20261225_123215/plan.md § Approach §6 and § Interface Contract
 *                  (Component: ImportDecisionRow)
 * Covers criteria: #21, #24, #37, #40
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportCoinSummary, ImportPreviewRow } from '@coin-collector/shared';
import { ImportDecisionRow } from '@/components/collection-import/import-decision-row';
import type { ImportDecisions, RowDecision } from '@/lib/import-selection';

function coin(id: string, variety: string): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1922,
    mintMark: '',
    variety,
    name: id,
    owned: false,
    status: 'approved',
  };
}

const PLAIN = coin('cand-1', '');
const DIE = coin('cand-2', 'Doubled Die');

const ROW: ImportPreviewRow = {
  line: 5,
  values: ['USA', 'Cent', '1922'],
  status: 'ambiguous',
  reason: 'multiple_matches',
  coin: null,
  candidates: [PLAIN, DIE],
  alreadyOwned: false,
  duplicateOfLine: null,
  grade: null,
  parsed: null,
};

interface Options {
  decision?: RowDecision;
  likeLines?: number[];
  layout?: 'table' | 'card';
  willChange?: boolean;
  hasGradeWarning?: boolean;
}

function renderRow({ decision = { kind: 'auto' }, likeLines = [], layout = 'card', willChange = false, hasGradeWarning = false }: Options = {}) {
  const onDecisionsChange = vi.fn<(changes: ImportDecisions) => void>();
  const row = (
    <ImportDecisionRow
      row={ROW}
      decision={decision}
      likeLines={likeLines}
      onDecisionsChange={onDecisionsChange}
      layout={layout}
      hasGradeWarning={hasGradeWarning}
      detailWarnings={[]}
      fallbackCurrency="USD"
      willChange={willChange}
    />
  );
  render(
    layout === 'table' ? (
      <table>
        <tbody>{row}</tbody>
      </table>
    ) : (
      row
    ),
  );
  return { onDecisionsChange, user: userEvent.setup() };
}

const radios = () => screen.getAllByTestId('import-row-candidate');

describe('ImportDecisionRow', () => {
  it.each(['table', 'card'] as const)('renders the %s layout with a radio group named "Line 5"', (layout) => {
    renderRow({ layout });

    const root = screen.getByTestId('import-decision-row');
    expect(root).toHaveAttribute('data-line', '5');
    expect(root).toHaveAttribute('data-decision', 'auto');
    expect(root.tagName === 'TR').toBe(layout === 'table');
    const group = screen.getByRole('group', { name: 'Line 5' });
    expect(group).toBe(screen.getByTestId('import-row-candidates'));
    expect(within(group).getAllByRole('radio').map((r) => r.getAttribute('value'))).toEqual(['cand-1', 'cand-2']);
    for (const radio of radios()) expect(radio).not.toBeChecked();
    expect(group).toHaveTextContent('USA Cent (1922), Doubled Die');
    expect(group).not.toHaveTextContent('✓');
  });

  it.each([
    [0, PLAIN],
    [1, DIE],
  ])('picking radio %i sends that coin', async (index, picked) => {
    const { user, onDecisionsChange } = renderRow();

    await user.click(radios()[index]);

    expect(onDecisionsChange).toHaveBeenCalledWith({ 5: { kind: 'pick', coin: picked } });
  });

  it('marks the picked radio with ✓ as well as checking it', () => {
    renderRow({ decision: { kind: 'pick', coin: DIE } });

    expect(radios()[1]).toBeChecked();
    expect(radios()[0]).not.toBeChecked();
    expect(screen.getByTestId('import-row-candidates').textContent).toContain('✓');
    expect(screen.getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1922), Doubled Die');
  });

  it('skips and undoes', async () => {
    const skip = renderRow();
    await skip.user.click(screen.getByTestId('import-row-skip'));
    expect(skip.onDecisionsChange).toHaveBeenCalledWith({ 5: { kind: 'skip' } });
    expect(screen.queryByTestId('import-row-reset')).not.toBeInTheDocument();
  });

  it.each<RowDecision>([{ kind: 'skip' }, { kind: 'pick', coin: PLAIN }])('offers Undo for %j', async (decision) => {
    const { user, onDecisionsChange } = renderRow({ decision });

    await user.click(screen.getByTestId('import-row-reset'));

    expect(onDecisionsChange).toHaveBeenCalledWith({ 5: { kind: 'auto' } });
  });

  it('offers Find in catalog while undecided, with the warnings and flags', () => {
    renderRow({ hasGradeWarning: true });

    expect(screen.getByTestId('import-row-search-toggle')).toHaveTextContent('Find in catalog');
    expect(screen.getByTestId('import-row-reason')).toHaveTextContent('Several coins match; pick one');
    expect(screen.getByTestId('import-row-grade-warning')).toBeInTheDocument();
  });

  it('marks Will change on a picked coin', () => {
    renderRow({ decision: { kind: 'pick', coin: PLAIN }, willChange: true });

    expect(screen.getByTestId('import-row-flag-will-change')).toBeInTheDocument();
  });

  it.each([
    [[8], '1 more row says the same.'],
    [[8, 9, 10], '3 more rows say the same.'],
  ])('before a pick says how many rows are like it (%j)', (likeLines, text) => {
    renderRow({ likeLines });

    expect(screen.getByTestId('import-row-same')).toHaveTextContent(text);
    expect(screen.queryByTestId('import-row-use-for')).not.toBeInTheDocument();
  });

  it.each([
    [[8], 'Use it for the 1 row like this'],
    [[8, 9, 10], 'Use it for the 3 rows like this'],
  ])('after a pick gives the same coin to %j in one call', async (likeLines, label) => {
    const { user, onDecisionsChange } = renderRow({ likeLines, decision: { kind: 'pick', coin: DIE } });
    expect(screen.queryByTestId('import-row-same')).not.toBeInTheDocument();
    const useFor = screen.getByTestId('import-row-use-for');
    expect(useFor).toHaveTextContent(label);

    await user.click(useFor);

    expect(onDecisionsChange).toHaveBeenCalledTimes(1);
    expect(onDecisionsChange).toHaveBeenCalledWith(
      Object.fromEntries(likeLines.map((line) => [line, { kind: 'pick', coin: DIE }])),
    );
  });

  it('works for a coin that was found by search, not a candidate', async () => {
    const found = coin('found', 'Proof');
    const { user, onDecisionsChange } = renderRow({ likeLines: [8], decision: { kind: 'pick', coin: found } });

    await user.click(screen.getByTestId('import-row-use-for'));

    expect(onDecisionsChange).toHaveBeenCalledWith({ 8: { kind: 'pick', coin: found } });
  });

  it('says nothing about other rows when none is left', () => {
    renderRow({ decision: { kind: 'pick', coin: DIE } });

    expect(screen.queryByTestId('import-row-same')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-row-use-for')).not.toBeInTheDocument();
  });

  it('tabs radios, Use it for, Skip, Undo in that order', async () => {
    const { user } = renderRow({ likeLines: [8], decision: { kind: 'pick', coin: DIE } });
    radios()[1].focus();

    await user.tab();
    expect(screen.getByTestId('import-row-use-for')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('import-row-skip')).toHaveFocus();
    await user.tab();
    expect(screen.getByTestId('import-row-reset')).toHaveFocus();
  });

  it('puts Find in catalog after Skip in tab order', async () => {
    const { user } = renderRow();
    screen.getByTestId('import-row-skip').focus();

    await user.tab();

    expect(screen.getByTestId('import-row-search-toggle')).toHaveFocus();
  });
});
