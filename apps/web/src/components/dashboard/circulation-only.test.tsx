/**
 * Tests for: SetRow and MySetsSummary for a set in which no coin counts
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (SetRow, MySetsSummary)
 * Covers criteria: #24, #32
 *
 * CONTRACT_GAPS: none
 */

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { UserSetListItem, UserSetsSummaryResponse } from '@coin-collector/shared';
import { MySetsSummary } from '@/components/dashboard/my-sets-summary';
import { SetRow } from '@/components/dashboard/set-row';

const NO_COUNTED_LINE = 'All coins in this set are collector only, so none of them count.';
const TILE_NO_COUNTED = 'No coins count in your sets while “Circulation coins only” is on';

describe('SetRow', () => {
  it('explains a set with nothing counted instead of showing progress', () => {
    render(<SetRow href="/sets/s-1" name="Proofs" ownedCount={0} totalCount={0} notCountedCount={3} />);

    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'not-counted');
    expect(screen.getByTestId('set-row-no-counted')).toHaveTextContent(NO_COUNTED_LINE);
    expect(screen.getByTestId('set-row-name')).toHaveTextContent('Proofs');
    for (const id of ['set-row-progress', 'set-row-owned', 'set-row-percent', 'set-row-no-coins']) {
      expect(screen.queryByTestId(id)).not.toBeInTheDocument();
    }
  });

  it('keeps an empty set empty', () => {
    render(<SetRow href="/sets/s-1" name="Empty" ownedCount={0} totalCount={0} notCountedCount={0} />);

    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'empty');
    expect(screen.getByTestId('set-row-no-coins')).toBeInTheDocument();
    expect(screen.queryByTestId('set-row-no-counted')).not.toBeInTheDocument();
  });

  it('shows normal progress when some coins count and some do not', () => {
    render(<SetRow href="/sets/s-1" name="Mixed" ownedCount={1} totalCount={4} notCountedCount={2} />);

    expect(screen.getByTestId('set-row')).toHaveAttribute('data-status', 'in-progress');
    expect(screen.getByTestId('set-row-owned')).toHaveTextContent(/^1 of 4 owned$/);
    expect(screen.getByTestId('set-row-percent')).toHaveTextContent(/^25%$/);
    expect(screen.queryByTestId('set-row-no-counted')).not.toBeInTheDocument();
  });
});

describe('MySetsSummary closest tile', () => {
  const makeSet = (id: string, ownedCount: number, totalCount: number, notCountedCount?: number): UserSetListItem => ({
    id,
    userId: 'user-1',
    name: id,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ownedCount,
    totalCount,
    firstMissing: null,
    ...(notCountedCount === undefined ? {} : { notCountedCount }),
  });
  const SUMMARY: UserSetsSummaryResponse = { uniqueMissingCount: 0, collectionCount: 0, suggestedSet: null };
  const renderSummary = (sets: UserSetListItem[]) => render(<MySetsSummary sets={sets} summary={SUMMARY} />);

  it('says no coins count when that is why there is nothing to finish', () => {
    renderSummary([makeSet('a', 0, 0, 3), makeSet('b', 0, 0, 0)]);

    expect(screen.getByTestId('dashboard-tile-closest-no-counted')).toHaveTextContent(TILE_NO_COUNTED);
    expect(screen.queryByTestId('dashboard-tile-closest-no-coins')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-tile-closest-complete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-strip-closest')).not.toBeInTheDocument();
  });

  it('prefers a complete set', () => {
    renderSummary([makeSet('a', 0, 0, 3), makeSet('done', 2, 2)]);

    expect(screen.getByTestId('dashboard-tile-closest-complete')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-tile-closest-no-counted')).not.toBeInTheDocument();
  });

  it('prefers a set in progress', () => {
    renderSummary([makeSet('a', 0, 0, 3), makeSet('going', 1, 2)]);

    expect(screen.getByTestId('dashboard-tile-closest-name')).toHaveTextContent('going');
    expect(screen.queryByTestId('dashboard-tile-closest-no-counted')).not.toBeInTheDocument();
  });

  it('keeps the no-coins text for sets that are only empty', () => {
    renderSummary([makeSet('b', 0, 0, 0)]);

    expect(screen.getByTestId('dashboard-tile-closest-no-coins')).toBeInTheDocument();
    expect(screen.queryByTestId('dashboard-tile-closest-no-counted')).not.toBeInTheDocument();
  });
});
