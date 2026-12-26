/**
 * Tests for: SetMissingPage with "Circulation coins only"
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (missing page, missing-list.ts)
 * Covers criteria: #25, #32
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import SetMissingPage from '@/app/sets/[id]/missing/page';
import { setStoredToken } from '@/lib/auth-token';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSetGaps } from '@/lib/hooks/use-user-sets';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useSetGaps: vi.fn() }));

const usePublicSetMock = vi.mocked(usePublicSet);
const useSetGapsMock = vi.mocked(useSetGaps);

function queryResult(data: unknown) {
  return { data, isLoading: false, isError: false } as never;
}

function slot(id: string, position: number, extra: { owned?: boolean; notCounted?: true } = {}) {
  return {
    id: `slot-${id}`,
    position,
    coin: {
      id,
      country: 'USA',
      denomination: 'Dollar',
      year: 2000 + position,
      mintMark: '',
      variety: '',
      name: `Piece ${id}`,
      ...NO_COIN_PHOTOS,
      diameterMm: null,
      weightG: null,
      thicknessMm: null,
      material: null,
      mintage: null,
      isKeyDate: false,
      createdAt: new Date(0),
      updatedAt: new Date(0),
    },
    owned: false,
    grade: null,
    ...extra,
  };
}

const SET = { id: 'set-1', userId: 'user-1', name: 'My Dollars', coins: [] };

async function renderWith(gaps: object) {
  useSetGapsMock.mockReturnValue(queryResult({ setId: 'set-1', minGrade: null, ...gaps }));
  render(<SetMissingPage params={Promise.resolve({ id: 'set-1' })} />);
  await screen.findByTestId('set-missing-title');
}

beforeEach(() => {
  localStorage.clear();
  setStoredToken('token');
  usePublicSetMock.mockReset();
  useSetGapsMock.mockReset();
  usePublicSetMock.mockReturnValue(queryResult(SET));
});

describe('SetMissingPage', () => {
  it('lists and counts only counted coins', async () => {
    await renderWith({
      ownedCount: 1,
      totalCount: 3,
      completionPercent: 33,
      circulationOnly: true,
      notCountedCount: 1,
      slots: [
        slot('k1', 0, { notCounted: true }),
        slot('c1', 1),
        slot('c2', 2),
        slot('c3', 3, { owned: true }),
      ],
    });

    expect(screen.getByTestId('set-missing-missing-count')).toHaveTextContent(/^2$/);
    expect(screen.getByTestId('set-missing-summary')).toHaveTextContent('1 of 3 owned · 33%');
    const section = screen.getByTestId('set-missing-section-missing');
    expect(section).toHaveTextContent('2001');
    expect(section).toHaveTextContent('2002');
    expect(section).not.toHaveTextContent('2000');
    expect(screen.queryByTestId('set-missing-no-counted')).not.toBeInTheDocument();
  });

  it('shows the usual empty state when only collector-only coins are unowned', async () => {
    await renderWith({
      ownedCount: 1,
      totalCount: 1,
      completionPercent: 100,
      circulationOnly: true,
      notCountedCount: 1,
      slots: [slot('k1', 0, { notCounted: true }), slot('c1', 1, { owned: true })],
    });

    expect(screen.getByTestId('set-missing-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-no-counted')).not.toBeInTheDocument();
  });

  it('explains a set in which no coin counts', async () => {
    await renderWith({
      ownedCount: 0,
      totalCount: 0,
      completionPercent: 0,
      circulationOnly: true,
      notCountedCount: 2,
      slots: [slot('k1', 0, { notCounted: true }), slot('k2', 1, { notCounted: true })],
    });

    expect(screen.getByTestId('set-missing-no-counted')).toHaveTextContent(
      'All coins in this set are collector only, so none of them count.',
    );
    expect(screen.getByTestId('set-missing-back-link')).toHaveAttribute('href', '/sets/set-1');
    expect(screen.queryByTestId('set-missing-empty')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-summary')).not.toBeInTheDocument();
  });
});
