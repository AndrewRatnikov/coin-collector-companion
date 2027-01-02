/**
 * Tests for: PublicSetDetailView coin row variety + link to the coin page
 * Contract source: runs/run_20261006_215558/plan.md § Interface Contract → Page: PublicSetDetailPage (modify)
 *                   runs/run_20261017_142658/plan.md § Approach §3 (variety is now carried by the title and eyebrow)
 *                   runs/run_20261109_220451/plan.md § Interface Contract → Page: PublicSetDetailPage
 *                   runs/run_20261127_120807/plan.md § Approach §8 (render the view, not the async server page)
 * Covers criteria: #1, #2, #3, #4 (status outside link), #5 (from run_20261006_215558's prd.md),
 *                  #6 (from run_20261017_142658's prd.md), #9 (from run_20261109_220451's prd.md)
 *
 * Mock setup mirrors sets/public/[id]/page.test.tsx.
 *
 * run_20261017_142658: the raw-variety line is removed. The variety now shows
 * as the getCoinName title, with the coin's type name as the eyebrow, inside the same link to the coin page.
 * The coin fixtures carry the name and isKeyDate fields that getCoinName reads.
 *
 * run_20261109_220451: the status span (public-set-detail-coin-status) is replaced by the read-only mark
 * (public-set-detail-coin-mark); the test for "outside the link" now checks the mark. Gap fixtures carry
 * `grade` and `minGrade`.
 *
 * run_20261127_120807: only the import and the renderPage helper change (the page is now a server component).
 *
 * run_20270101_192626: the rows are now album cards, ordered by year (1909, 1955, 1958); the mark is the
 * card's status text.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { PublicSetDetailView } from '@/components/sets/public-set-detail-view';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSetGaps } from '@/lib/hooks/use-user-sets';
import { getStoredToken } from '@/lib/auth-token';

vi.mock('@/lib/hooks/use-public-sets', () => ({
  usePublicSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useSetGaps: vi.fn(),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
}));

const usePublicSetMock = vi.mocked(usePublicSet);
const useSetGapsMock = vi.mocked(useSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);

function publicSetResult(overrides: Partial<ReturnType<typeof usePublicSet>> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as ReturnType<typeof usePublicSet>;
}

function gapsResult(overrides: Partial<ReturnType<typeof useSetGaps>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    isSuccess: false,
    ...overrides,
  } as ReturnType<typeof useSetGaps>;
}

function renderPage(id = 'set-1') {
  return render(<PublicSetDetailView id={id} />);
}

const COIN_1 = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: 'S',
  variety: 'VDB',
  name: 'Lincoln Wheat Cent',
  isKeyDate: false,
  ...NO_COIN_PHOTOS,
  material: null,
};
const COIN_2 = {
  id: 'coin-2',
  country: 'USA',
  denomination: '1 Cent',
  year: 1958,
  mintMark: '',
  variety: '',
  name: 'Lincoln Wheat Cent',
  isKeyDate: false,
  ...NO_COIN_PHOTOS,
  material: null,
};
const COIN_3 = {
  id: 'coin-3',
  country: 'USA',
  denomination: '1 Cent',
  year: 1955,
  mintMark: '',
  variety: 'Doubled Die Obverse',
  name: 'Lincoln Wheat Cent',
  isKeyDate: false,
  ...NO_COIN_PHOTOS,
  material: null,
};

// Render order by position: coin-1, coin-2, coin-3
const DETAIL = {
  id: 'set-1',
  userId: 'user-1',
  name: "Alice's Wheat Cents",
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
  coins: [
    { id: 'usc-3', position: 2, coin: COIN_3 },
    { id: 'usc-1', position: 0, coin: COIN_1 },
    { id: 'usc-2', position: 1, coin: COIN_2 },
  ],
};

const GAPS = {
  setId: 'set-1',
  ownedCount: 1,
  totalCount: 3,
  completionPercent: 33,
  minGrade: null,
  slots: [
    { id: 'usc-1', position: 0, coin: COIN_1, owned: true, grade: null },
    { id: 'usc-2', position: 1, coin: COIN_2, owned: false, grade: null },
    { id: 'usc-3', position: 2, coin: COIN_3, owned: false, grade: null },
  ],
};

describe('PublicSetDetailView: coin variety and link to coin page', () => {
  beforeEach(() => {
    usePublicSetMock.mockReset();
    useSetGapsMock.mockReset();
    getStoredTokenMock.mockReset();
    getStoredTokenMock.mockReturnValue(null);
    useSetGapsMock.mockReturnValue(gapsResult());
    usePublicSetMock.mockReturnValue(publicSetResult({ data: DETAIL as never }));
  });

  async function getItems() {
    renderPage('set-1');
    await waitFor(() => {
      expect(within(screen.getByTestId('public-set-album')).getAllByTestId('set-album-item')).toHaveLength(3);
    });
    return within(screen.getByTestId('public-set-album')).getAllByTestId('set-album-item');
  }

  it('criterion 1/5: titles each card by date, mint mark and variety, with the coin name below', async () => {
    const items = await getItems();

    expect(within(items[0]).getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
    expect(within(items[0]).getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
    expect(within(items[1]).getByTestId('coin-card-title')).toHaveTextContent(/^1955 Doubled Die Obverse$/);
    expect(within(items[1]).getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
  });

  it('criterion 2/5: the coin with an empty variety is titled by its year, with no eyebrow and no variety text', async () => {
    const items = await getItems();

    expect(within(items[2]).getByTestId('coin-card-title')).toHaveTextContent(/^1958$/);
    expect(within(items[2]).queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    expect(within(items[2]).getByTestId('coin-card-link').textContent).not.toMatch(/VDB|Doubled/);
  });

  it('the raw variety line is gone from every card', async () => {
    const items = await getItems();

    // Structural check: the removed raw-variety id is not in contract.json, so assert on the DOM instead.
    items.forEach((item) => {
      expect(item.querySelector('[data-testid$="-coin-variety"]')).toBeNull();
    });
    expect(document.querySelector('[data-testid$="-coin-variety"]')).toBeNull();
  });

  it('criterion 3/5: each card has a link to /catalog/{coin.id} named by its title and coin name', async () => {
    const items = await getItems();

    const link0 = within(items[0]).getByTestId('coin-card-link');
    expect(link0.getAttribute('href')).toBe('/catalog/coin-1');
    expect(link0).toHaveTextContent(/^1909-S VDB$/);
    expect(link0).toHaveAccessibleName('1909-S VDB Lincoln Wheat Cent');
    expect(within(items[0]).queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();

    expect(within(items[1]).getByTestId('coin-card-link').getAttribute('href')).toBe('/catalog/coin-3');
    expect(within(items[2]).getByTestId('coin-card-link').getAttribute('href')).toBe('/catalog/coin-2');
  });

  it('criterion 4: the owned/missing status is rendered but not inside the link when logged in with gaps', async () => {
    getStoredTokenMock.mockReturnValue('tok-abc');
    useSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
    const items = await getItems();

    const status0 = await within(items[0]).findByTestId('coin-card-status');
    const status2 = within(items[2]).getByTestId('coin-card-status');
    expect(status0).toHaveTextContent('In collection');
    expect(status2).toHaveTextContent('Missing');
    expect(within(items[0]).getByTestId('coin-card-link').contains(status0)).toBe(false);
    expect(within(items[2]).getByTestId('coin-card-link').contains(status2)).toBe(false);
  });
});
