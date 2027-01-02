/**
 * Tests for: CanonicalSetDetailView coin row variety + link to the coin page
 * Contract source: runs/run_20261006_215558/plan.md § Interface Contract → Page: CanonicalSetDetailPage (modify)
 *                   runs/run_20261017_142658/plan.md § Approach §3 (variety is now carried by the title and eyebrow)
 *                   runs/run_20261109_220451/plan.md § Interface Contract → Test notes (useCanonicalSetGaps mock)
 *                   runs/run_20261127_120807/plan.md § Approach §8 (render the view, not the async server page)
 * Covers criteria: #1, #2, #3, #5 (from run_20261006_215558's prd.md), #6 (from run_20261017_142658's prd.md)
 *
 * Mock setup mirrors sets/canonical/[id]/page.test.tsx.
 *
 * run_20261017_142658: the raw-variety line (canonical-set-coin-variety) is removed. The variety now shows
 * as the getCoinName title, with the coin's type name as the eyebrow, inside the same link to the coin page.
 * The coin fixtures carry the name and isKeyDate fields that getCoinName reads.
 *
 * run_20261109_220451: only the useCanonicalSetGaps mock is added (the page now calls it and there is
 * no QueryClientProvider here). No assertion changes.
 *
 * run_20261127_120807: only the import and the renderPage helper change (the page is now a server component).
 *
 * run_20270101_192626: the rows are now album cards, ordered by year (1909, 1955, 1958).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { CanonicalSetDetailView } from '@/components/sets/canonical-set-detail-view';
import { useCanonicalSet } from '@/lib/hooks/use-canonical-sets';
import { useCanonicalSetGaps } from '@/lib/hooks/use-user-sets';
import { getStoredToken } from '@/lib/auth-token';

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useCanonicalSetGaps: vi.fn(),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
}));

const useCanonicalSetMock = vi.mocked(useCanonicalSet);
const useCanonicalSetGapsMock = vi.mocked(useCanonicalSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);

function queryResult(overrides: Partial<ReturnType<typeof useCanonicalSet>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useCanonicalSet>;
}

function renderPage(id = 'set-1') {
  return render(<CanonicalSetDetailView id={id} />);
}

// Positions order: coin-1 (variety), coin-2 (empty), coin-3 (variety, different text)
const DETAIL = {
  id: 'set-1',
  name: 'Lincoln Wheat Cents',
  description: 'Every wheat cent year',
  source: 'seed-template',
  templateVersion: 'v1',
  coins: [
    {
      id: 'usc-3',
      position: 2,
      coin: {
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
      },
    },
    {
      id: 'usc-1',
      position: 0,
      coin: {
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
      },
    },
    {
      id: 'usc-2',
      position: 1,
      coin: {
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
      },
    },
  ],
};

describe('CanonicalSetDetailView: coin variety and link to coin page', () => {
  beforeEach(() => {
    useCanonicalSetMock.mockReset();
    useCanonicalSetGapsMock.mockReset();
    useCanonicalSetGapsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      isSuccess: false,
    } as ReturnType<typeof useCanonicalSetGaps>);
    getStoredTokenMock.mockReset();
    getStoredTokenMock.mockReturnValue(null);
    useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
  });

  async function getItems() {
    renderPage('set-1');
    await waitFor(() => {
      expect(within(screen.getByTestId('canonical-set-album')).getAllByTestId('set-album-item')).toHaveLength(3);
    });
    return within(screen.getByTestId('canonical-set-album')).getAllByTestId('set-album-item');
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
    expect(within(items[1]).getByTestId('coin-card-link')).toHaveAccessibleName(
      '1955 Doubled Die Obverse Lincoln Wheat Cent',
    );
    expect(within(items[0]).queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();

    expect(within(items[1]).getByTestId('coin-card-link').getAttribute('href')).toBe('/catalog/coin-3');
    expect(within(items[2]).getByTestId('coin-card-link').getAttribute('href')).toBe('/catalog/coin-2');
  });
});
