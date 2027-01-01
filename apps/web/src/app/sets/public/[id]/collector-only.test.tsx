/**
 * Tests for: PublicSetDetailView when the viewer's gaps have "Circulation coins only" on
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (public set page, withEverySlotCounted)
 * Covers criteria: #30
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { PublicSetDetailView } from '@/components/sets/public-set-detail-view';
import { getStoredToken } from '@/lib/auth-token';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSetGaps } from '@/lib/hooks/use-user-sets';

vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));

const coin = (id: string, year: number, collectorOnly: boolean) => ({
  id,
  country: 'USA',
  denomination: 'Dollar',
  year,
  mintMark: '',
  variety: '',
  name: 'Some Dollar',
  isKeyDate: false,
  collectorOnly,
  ...NO_COIN_PHOTOS,
  material: null,
});
const COINS = [coin('k1', 2000, true), coin('c1', 2001, false), coin('c2', 2002, false)];
const DETAIL = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  coins: COINS.map((c, position) => ({ id: `usc-${c.id}`, position, coin: c })),
};

// The owner looking at their own public page: the switch is on, k1 is owned and not counted.
const GAPS = {
  setId: 'set-1',
  ownedCount: 1,
  totalCount: 2,
  completionPercent: 50,
  minGrade: null,
  circulationOnly: true,
  notCountedCount: 1,
  slots: COINS.map((c, position) => ({
    id: `usc-${c.id}`,
    position,
    coin: c,
    owned: c.id !== 'c2',
    grade: null,
    ...(c.collectorOnly ? { notCounted: true } : {}),
  })),
};

beforeEach(() => {
  vi.mocked(getStoredToken).mockReturnValue('tok-abc');
  vi.mocked(usePublicSet).mockReturnValue({ data: DETAIL, isLoading: false, isError: false } as never);
  vi.mocked(useSetGaps).mockReturnValue({ data: GAPS, isLoading: false, isError: false, isSuccess: true } as never);
});

describe('PublicSetDetailView', () => {
  it('counts every coin in the progress and the clone button', async () => {
    render(<PublicSetDetailView id="set-1" />);

    expect((await screen.findByTestId('public-set-detail-owned-count')).textContent).toBe('You own 2 of 3');
    expect(screen.getByTestId('public-set-detail-completion')).toHaveTextContent('67%');
    expect(screen.getByTestId('public-set-clone-cta')).toHaveTextContent('Start this set · 2 of 3 already owned');
  });

  it('adds no labels or lines about collector-only coins', async () => {
    render(<PublicSetDetailView id="set-1" />);
    await screen.findByTestId('public-set-detail-progress');

    expect(screen.getAllByTestId('coin-card')).toHaveLength(3);
    // Not a bare /collector/: the back link reads "Collectors' sets".
    expect(screen.getByTestId('public-set-detail-page')).not.toHaveTextContent(/collector[- ]only/i);
    expect(screen.queryByTestId('coin-card-not-counted')).not.toBeInTheDocument();
    for (const card of screen.getAllByTestId('coin-card')) {
      expect(card).toHaveAttribute('data-not-counted', 'false');
    }
  });

  it('counts the collector-only coin in its year header', async () => {
    render(<PublicSetDetailView id="set-1" />);
    await screen.findByTestId('public-set-detail-progress');

    expect(screen.getAllByTestId('set-year-group-summary').map((el) => el.textContent)).toEqual([
      '1 of 1 owned',
      '1 of 1 owned',
      '0 of 1 owned',
    ]);
  });
});
