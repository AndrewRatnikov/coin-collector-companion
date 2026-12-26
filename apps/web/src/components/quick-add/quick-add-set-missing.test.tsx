/**
 * Tests for: QuickAddSetMissing with "Circulation coins only"
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (QuickAddSetMissing)
 * Covers criteria: #25, #32
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { GapSlot, GapViewResponse, UserSetListItem } from '@coin-collector/shared';
import { QuickAddSetMissing } from '@/components/quick-add/quick-add-set-missing';
import { useSetGaps } from '@/lib/hooks/use-user-sets';

vi.mock('@/lib/hooks/use-user-sets', () => ({ useSetGaps: vi.fn() }));

const useSetGapsMock = vi.mocked(useSetGaps);

interface Row {
  id: string;
  owned?: boolean;
  notCounted?: boolean;
}

function slot(row: Row, position: number): GapSlot {
  return {
    id: `slot-${row.id}`,
    position,
    coin: {
      id: row.id,
      country: 'USA',
      denomination: 'Dollar',
      year: 2000,
      mintMark: '',
      variety: '',
      name: `Piece ${row.id}`,
      ...NO_COIN_PHOTOS,
      diameterMm: null,
      weightG: null,
      thicknessMm: null,
      material: null,
      mintage: null,
      isKeyDate: false,
      status: 'approved',
      submittedAt: null,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    },
    owned: row.owned === true,
    grade: null,
    ...(row.notCounted ? { notCounted: true as const } : {}),
  };
}

function gaps(rows: Row[]): GapViewResponse {
  const slots = rows.map(slot);
  const counted = slots.filter((s) => s.notCounted !== true);
  return {
    setId: 'set-1',
    ownedCount: counted.filter((s) => s.owned).length,
    totalCount: counted.length,
    completionPercent: 0,
    minGrade: null,
    notCountedCount: slots.length - counted.length,
    slots,
  };
}

function load(rows: Row[]) {
  useSetGapsMock.mockReturnValue({ data: gaps(rows), isError: false, refetch: vi.fn() } as never);
}

const SET: UserSetListItem = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  minGrade: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  ownedCount: 0,
  totalCount: 3,
  firstMissing: null,
};

const element = () => (
  <QuickAddSetMissing
    set={SET}
    onBack={() => undefined}
    renderRow={(coin) => <li key={coin.id}>{coin.name}</li>}
    renderLoadFailed={() => null}
  />
);

const listed = () =>
  within(screen.getByTestId('quick-add-set-missing'))
    .queryAllByRole('listitem')
    .map((li) => li.textContent);

beforeEach(() => {
  useSetGapsMock.mockReset();
});

describe('QuickAddSetMissing', () => {
  it('lists and counts only counted missing coins', () => {
    load([{ id: 'k1', notCounted: true }, { id: 'c1' }, { id: 'c2' }, { id: 'c3', owned: true }]);
    render(element());

    expect(listed()).toEqual(['Piece c1', 'Piece c2']);
    expect(screen.getByTestId('quick-add-set-missing-count')).toHaveTextContent('2');
  });

  it('says nothing is missing when only collector-only coins are unowned', () => {
    load([{ id: 'k1', notCounted: true }, { id: 'c1', owned: true }]);
    render(element());

    expect(screen.getByTestId('quick-add-set-complete')).toBeInTheDocument();
    expect(listed()).toEqual([]);
    expect(screen.queryByTestId('quick-add-set-no-counted')).not.toBeInTheDocument();
  });

  it('explains a set in which no coin counts', () => {
    load([
      { id: 'k1', notCounted: true },
      { id: 'k2', notCounted: true },
    ]);
    render(element());

    expect(screen.getByTestId('quick-add-set-no-counted')).toHaveTextContent(
      'All coins in this set are collector only, so none of them count.',
    );
    expect(listed()).toEqual([]);
    expect(screen.queryByTestId('quick-add-set-complete')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-set-missing-count')).not.toBeInTheDocument();
  });

  it('drops a coin from the list when fresher gaps say it no longer counts', () => {
    load([{ id: 'k1' }, { id: 'c1' }]);
    const { rerender } = render(element());
    expect(listed()).toEqual(['Piece k1', 'Piece c1']);

    load([{ id: 'k1', notCounted: true }, { id: 'c1' }]);
    rerender(element());

    expect(listed()).toEqual(['Piece c1']);
    expect(screen.getByTestId('quick-add-set-missing-count')).toHaveTextContent('1');
  });

  it('keeps a coin added here in the list', () => {
    load([{ id: 'c1' }, { id: 'c2' }]);
    const { rerender } = render(element());

    load([{ id: 'c1', owned: true }, { id: 'c2' }]);
    rerender(element());

    expect(listed()).toEqual(['Piece c1', 'Piece c2']);
  });
});
