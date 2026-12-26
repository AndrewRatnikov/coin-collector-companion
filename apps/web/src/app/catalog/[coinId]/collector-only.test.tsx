/**
 * Tests for: CoinDetailView, the collector-only line and a set in which no coin counts
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (coin page, getCoinSetRows)
 * Covers criteria: #23, #29, #32, and the ownership note of a collector-only coin (plan.md D3b)
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse } from '@coin-collector/shared';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { getStoredToken } from '@/lib/auth-token';
import { useCoin } from '@/lib/hooks/use-catalog';
import { useCollection, useSaveCoinDetails, useSetOwnership } from '@/lib/hooks/use-collection';
import { useAddCoinsToSet, useUserSets } from '@/lib/hooks/use-user-sets';
import { getSetGaps } from '@/lib/user-sets-api';

vi.mock('@/lib/hooks/use-catalog', () => ({ useCoin: vi.fn() }));
vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
  useSaveCoinDetails: vi.fn(),
}));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useUserSets: vi.fn(), useAddCoinsToSet: vi.fn() }));
vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/data-reports-api', () => ({ getMyDataReports: async () => [] }));

const getSetGapsMock = vi.mocked(getSetGaps);

const COIN: CatalogCoin = {
  id: 'coin-1',
  country: 'USA',
  denomination: 'Dollar',
  year: 2012,
  mintMark: 'P',
  variety: '',
  name: 'Some Dollar',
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
};

const LINE = 'Collector only. Sold to collectors, not issued for circulation.';

function renderView(coin: CatalogCoin) {
  vi.mocked(useCoin).mockReturnValue({ data: coin, isLoading: false, isError: false } as never);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CoinDetailView coinId="coin-1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.mocked(getStoredToken).mockReturnValue(null);
  vi.mocked(useCollection).mockReturnValue({ data: [], isLoading: false, isError: false } as never);
  vi.mocked(useSetOwnership).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    failedCoinIds: new Set<string>(),
  } as never);
  vi.mocked(useSaveCoinDetails).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  vi.mocked(useUserSets).mockReturnValue({ data: [], isLoading: false, isError: false } as never);
  vi.mocked(useAddCoinsToSet).mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as never);
  getSetGapsMock.mockReset();
});

describe('collector-only line', () => {
  it('tells a signed-out visitor about a collector-only coin', () => {
    renderView({ ...COIN, collectorOnly: true });

    expect(screen.getByTestId('coin-detail-collector-only')).toHaveTextContent(LINE);
  });

  it.each([false, undefined])('is absent when collectorOnly is %j', (collectorOnly) => {
    renderView({ ...COIN, collectorOnly });

    expect(screen.getByTestId('coin-detail-subtitle')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-collector-only')).not.toBeInTheDocument();
  });
});

describe('ownership note', () => {
  const OWNED_EXCEPT =
    'Counted as owned in every set that includes it, except sets that count circulation coins only.';
  const NOT_OWNED_EXCEPT =
    'Mark it owned and every set that includes it updates, except sets that count circulation coins only.';

  function signIn(coin: CatalogCoin, owned: boolean) {
    vi.mocked(getStoredToken).mockReturnValue('tok-abc');
    vi.mocked(useCollection).mockReturnValue({
      data: owned ? [{ coinId: coin.id, coin, ownedAt: new Date(0), grade: null }] : [],
      isLoading: false,
      isError: false,
    } as never);
  }

  it.each([
    [true, OWNED_EXCEPT],
    [false, NOT_OWNED_EXCEPT],
  ])('names the exception for a collector-only coin (owned: %s)', async (owned, text) => {
    const coin = { ...COIN, collectorOnly: true };
    signIn(coin, owned);

    renderView(coin);

    const note = await screen.findByTestId('coin-detail-ownership-note');
    expect(note.textContent).toBe(text);
  });

  it.each([
    [false, true, 'Counted as owned in every set that includes it.'],
    [false, false, 'Mark it owned and every set that includes it updates.'],
    [undefined, true, 'Counted as owned in every set that includes it.'],
    [undefined, false, 'Mark it owned and every set that includes it updates.'],
  ])('keeps the usual note when collectorOnly is %j (owned: %s)', async (collectorOnly, owned, text) => {
    const coin = { ...COIN, collectorOnly };
    signIn(coin, owned);

    renderView(coin);

    const note = await screen.findByTestId('coin-detail-ownership-note');
    expect(note.textContent).toBe(text);
  });

  it('keeps the failed-save note for a collector-only coin', async () => {
    const coin = { ...COIN, collectorOnly: true };
    signIn(coin, false);
    vi.mocked(useSetOwnership).mockReturnValue({
      mutate: vi.fn(),
      isPending: false,
      failedCoinIds: new Set<string>([coin.id]),
    } as never);

    renderView(coin);

    const note = await screen.findByTestId('coin-detail-ownership-note');
    expect(note.textContent).toBe('Nothing changed. Check your connection and try again.');
  });
});

describe('set rows', () => {
  const userSet = (id: string, name: string) => ({
    id,
    userId: 'user-1',
    name,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  });

  it('explains a set with nothing counted instead of showing a bar', async () => {
    const coin = { ...COIN, collectorOnly: true };
    vi.mocked(getStoredToken).mockReturnValue('tok-abc');
    vi.mocked(useUserSets).mockReturnValue({
      data: [userSet('set-only', 'Only'), userSet('set-mixed', 'Mixed')],
      isLoading: false,
      isError: false,
    } as never);
    getSetGapsMock.mockImplementation(async (id: string): Promise<GapViewResponse> => {
      const counted = id === 'set-mixed';
      return {
        setId: id,
        ownedCount: counted ? 1 : 0,
        totalCount: counted ? 4 : 0,
        completionPercent: counted ? 25 : 0,
        minGrade: null,
        notCountedCount: 1,
        slots: [{ id: 'slot', position: 0, coin, owned: false, grade: null, notCounted: true }],
      };
    });

    renderView(coin);

    const note = await screen.findByTestId('coin-detail-set-no-counted');
    expect(note).toHaveTextContent('All coins in this set are collector only, so none of them count.');
    await waitFor(() => expect(screen.getAllByTestId('coin-detail-set-progress')).toHaveLength(1));
    const [only, mixed] = screen.getAllByTestId('coin-detail-set-item');
    expect(only).toContainElement(note);
    expect(within(only).queryByTestId('coin-detail-set-progress')).not.toBeInTheDocument();
    expect(within(only).queryByTestId('coin-detail-set-progress-label')).not.toBeInTheDocument();
    expect(within(mixed).getByTestId('coin-detail-set-progress-label')).toHaveTextContent('4');
  });
});
