/**
 * Tests for: CoinMeltValue (the melt block on the coin page), its useCoinMelt refresh, and its place in CoinDetailView
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Component: CoinMeltValue,
 *                  Web: hooks (useCoinMelt), Copy; § Approach → 5. Web (CoinDetailView mounts the block)
 * Covers criteria: #5 (nothing shown for a coin with no precious metal), #9 (stale marker, a cached stale price is
 *                  checked in the browser), #13 (value, silver or gold at a price on a date, metal-value-only note,
 *                  shown on the coin page itself), #14 (English and Spanish copy) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The real component and hook run inside a QueryClientProvider (retry off). `@/lib/catalog-api` (getCoin) is
 * mocked, so no request is made. Times are relative to the real clock, apart from the fixed old date in the
 * stale tests. The coin page tests render the real CoinDetailView signed out (no token in localStorage), so its
 * signed-in queries stay disabled.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinMelt } from '@coin-collector/shared';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { CoinMeltValue } from '@/components/catalog/coin-melt-value';
import { getCoin } from '@/lib/catalog-api';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { formatSpotDate } from '@/lib/melt';

vi.mock('@/lib/catalog-api', () => ({
  getCoin: vi.fn(),
}));

const getCoinMock = vi.mocked(getCoin);
const HOUR = 3_600_000;

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * HOUR).toISOString();
}

function melt(overrides: Partial<CoinMelt> & { fetchedAt?: string; stale?: boolean; price?: number } = {}): CoinMelt {
  return {
    metal: overrides.metal ?? 'silver',
    valueUsd: overrides.valueUsd ?? 23.2,
    spot: {
      pricePerOztUsd: overrides.price ?? 30,
      fetchedAt: overrides.fetchedAt ?? hoursAgo(1),
      stale: overrides.stale ?? false,
    },
  };
}

function coinWith(coinMelt: CoinMelt | null | undefined): CatalogCoin {
  return {
    id: 'coin-morgan',
    country: 'USA',
    denomination: 'Dollar',
    year: 1921,
    mintMark: '',
    variety: '',
    name: 'Morgan Dollar',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...(coinMelt === undefined ? {} : { melt: coinMelt }),
  };
}

function renderBlock(value: CoinMelt | null, locale: 'en' | 'es' = 'en') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale={locale}>
        <CoinMeltValue coinId="coin-morgan" melt={value} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function renderCoinPage(coin: CatalogCoin) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider initialLocale="en">
        <CoinDetailView coinId="coin-morgan" initialCoin={coin} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  getCoinMock.mockReset();
  window.localStorage.clear();
});

describe('CoinMeltValue with a fresh price', () => {
  it('shows the melt value, the metal, the price and the date, and the metal-only note', async () => {
    const fetchedAt = hoursAgo(1);
    renderBlock(melt({ fetchedAt }));

    expect(await screen.findByTestId('coin-melt-value')).toBeInTheDocument();
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('Melt value: $23.20');
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent(
      `silver at $30.00/oz on ${formatSpotDate(fetchedAt, 'en')}`,
    );
    expect(screen.getByTestId('coin-melt-note')).toHaveTextContent(
      'Metal value only, not what a collector would pay.',
    );
  });

  it('has no stale marker, and does not load the coin again', async () => {
    renderBlock(melt());

    await screen.findByTestId('coin-melt-value');
    expect(screen.queryByTestId('coin-melt-stale')).not.toBeInTheDocument();
    expect(getCoinMock).not.toHaveBeenCalled();
  });

  it('shows another coin, metal and price: gold at $4,000.00', async () => {
    renderBlock(melt({ metal: 'gold', valueUsd: 967.6, price: 4000 }));

    await screen.findByTestId('coin-melt-value');
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('Melt value: $967.60');
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent('gold at $4,000.00/oz on');
    expect(screen.getByTestId('coin-melt-spot')).not.toHaveTextContent('silver');
  });

  it('shows the Spanish copy', async () => {
    renderBlock(melt({ metal: 'silver', valueUsd: 23.2 }), 'es');

    await screen.findByTestId('coin-melt-value');
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('Valor del metal:');
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent('plata a');
    expect(screen.getByTestId('coin-melt-note')).toHaveTextContent(
      'Solo el valor del metal, no lo que pagaría un coleccionista.',
    );
  });

  it('shows the Spanish copy for gold', async () => {
    renderBlock(melt({ metal: 'gold', valueUsd: 967.6, price: 4000 }), 'es');

    await screen.findByTestId('coin-melt-value');
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent('oro a');
  });
});

describe('CoinMeltValue with a price that is not fresh', () => {
  const OLD = '2026-12-01T06:00:00.000Z';

  it('shows the stale marker as text when the server said stale', async () => {
    getCoinMock.mockResolvedValue(coinWith(melt({ fetchedAt: OLD, stale: true })));
    renderBlock(melt({ fetchedAt: OLD, stale: true }));

    const marker = await screen.findByTestId('coin-melt-stale');
    expect(marker).toHaveTextContent('Price is out of date');
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent('on Dec 1, 2026');
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('$23.20');
  });

  it('shows the marker in Spanish', async () => {
    getCoinMock.mockResolvedValue(coinWith(melt({ fetchedAt: OLD, stale: true })));
    renderBlock(melt({ fetchedAt: OLD, stale: true }), 'es');

    expect(await screen.findByTestId('coin-melt-stale')).toHaveTextContent('Precio desactualizado');
  });

  it('marks a cached price stale after mount even when its stale flag says false, if it is over 72 hours old', async () => {
    getCoinMock.mockRejectedValue(new Error('offline'));
    renderBlock(melt({ fetchedAt: OLD, stale: false }));

    expect(await screen.findByTestId('coin-melt-stale')).toBeInTheDocument();
    expect(screen.getByTestId('coin-melt-value')).toBeInTheDocument();
  });

  it('does not mark a price 48 hours old stale, but loads the coin once because it is over 24 hours old', async () => {
    const fetchedAt = hoursAgo(48);
    getCoinMock.mockResolvedValue(coinWith(melt({ fetchedAt })));
    renderBlock(melt({ fetchedAt }));

    await waitFor(() => {
      expect(getCoinMock).toHaveBeenCalledTimes(1);
    });
    expect(getCoinMock).toHaveBeenCalledWith('coin-morgan');
    expect(screen.getByTestId('coin-melt-value')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-melt-stale')).not.toBeInTheDocument();
  });

  it('loads the coin for a price 25 hours old but not for one 23 hours old', async () => {
    getCoinMock.mockResolvedValue(coinWith(melt({ fetchedAt: hoursAgo(25) })));
    const { unmount } = renderBlock(melt({ fetchedAt: hoursAgo(25) }));
    await waitFor(() => {
      expect(getCoinMock).toHaveBeenCalledTimes(1);
    });
    unmount();

    getCoinMock.mockClear();
    renderBlock(melt({ fetchedAt: hoursAgo(23) }));
    await screen.findByTestId('coin-melt-value');
    expect(getCoinMock).not.toHaveBeenCalled();
  });

  it('shows the fresh value and drops the marker when the coin comes back with a fresh price', async () => {
    const fresh = melt({ fetchedAt: hoursAgo(1), valueUsd: 25.5, price: 33 });
    getCoinMock.mockResolvedValue(coinWith(fresh));
    renderBlock(melt({ fetchedAt: OLD, stale: true }));

    await waitFor(() => {
      expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('$25.50');
    });
    expect(screen.getByTestId('coin-melt-spot')).toHaveTextContent('$33.00/oz');
    expect(screen.queryByTestId('coin-melt-stale')).not.toBeInTheDocument();
  });

  it('keeps showing the cached value when the refresh fails', async () => {
    getCoinMock.mockRejectedValue(new Error('offline'));
    renderBlock(melt({ fetchedAt: OLD, stale: true, valueUsd: 23.2 }));

    await waitFor(() => {
      expect(getCoinMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('$23.20');
    expect(screen.getByTestId('coin-melt-stale')).toBeInTheDocument();
  });
});

describe('CoinMeltValue with no price yet', () => {
  it('renders nothing when the melt is null and the coin still has none', async () => {
    getCoinMock.mockResolvedValue(coinWith(null));
    renderBlock(null);

    await waitFor(() => {
      expect(getCoinMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('coin-melt-value')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-melt-amount')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-melt-note')).not.toBeInTheDocument();
  });

  it('shows the block when the coin loaded in the browser now has a price', async () => {
    getCoinMock.mockResolvedValue(coinWith(melt({ valueUsd: 23.2 })));
    renderBlock(null);

    expect(await screen.findByTestId('coin-melt-value')).toBeInTheDocument();
    expect(screen.getByTestId('coin-melt-amount')).toHaveTextContent('$23.20');
    expect(getCoinMock).toHaveBeenCalledWith('coin-morgan');
  });

  it('renders nothing when the load fails', async () => {
    getCoinMock.mockRejectedValue(new Error('offline'));
    renderBlock(null);

    await waitFor(() => {
      expect(getCoinMock).toHaveBeenCalledTimes(1);
    });
    expect(screen.queryByTestId('coin-melt-value')).not.toBeInTheDocument();
  });
});

describe('the melt block on the coin page (CoinDetailView, signed out)', () => {
  it('shows the melt value of a silver coin, above the specifications', async () => {
    renderCoinPage(coinWith(melt()));

    const block = await screen.findByTestId('coin-melt-value');
    expect(block).toHaveTextContent('$23.20');
    expect(block).toHaveTextContent('silver at $30.00/oz');
    const specs = screen.getByTestId('coin-detail-specs');
    expect(block.compareDocumentPosition(specs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('shows the melt value of a gold coin', async () => {
    renderCoinPage(coinWith(melt({ metal: 'gold', valueUsd: 967.6, price: 4000 })));

    const block = await screen.findByTestId('coin-melt-value');
    expect(block).toHaveTextContent('$967.60');
    expect(block).toHaveTextContent('gold at $4,000.00/oz');
  });

  it('shows no block for a coin with no melt key, and does not load the coin again', async () => {
    // A block mounted by mistake would load this coin and show its value.
    getCoinMock.mockResolvedValue(coinWith(melt()));
    renderCoinPage(coinWith(undefined));

    expect(await screen.findByTestId('coin-detail-specs')).toBeInTheDocument();
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 0));
    });
    expect(screen.queryByTestId('coin-melt-value')).not.toBeInTheDocument();
    expect(getCoinMock).not.toHaveBeenCalled();
  });

  it('mounts the block for a null melt too, so a price stored since the page was cached shows up', async () => {
    getCoinMock.mockResolvedValue(coinWith(melt()));
    renderCoinPage(coinWith(null));

    expect(await screen.findByTestId('coin-melt-amount')).toHaveTextContent('$23.20');
    expect(getCoinMock).toHaveBeenCalledWith('coin-morgan');
  });
});
