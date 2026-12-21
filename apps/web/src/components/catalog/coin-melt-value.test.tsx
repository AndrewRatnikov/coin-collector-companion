/**
 * Tests for: CoinMeltValue (the melt block on the coin page) and its useCoinMelt refresh
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Component: CoinMeltValue,
 *                  Web: hooks (useCoinMelt), Copy
 * Covers criteria: #9 (stale marker, a cached stale price is checked in the browser), #13 (value, silver or gold
 *                  at a price on a date, metal-value-only note), #14 (English and Spanish copy) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The real component and hook run inside a QueryClientProvider (retry off). `@/lib/catalog-api` (getCoin) is
 * mocked, so no request is made. Times are relative to the real clock, apart from the fixed old date in the
 * stale tests.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinMelt } from '@coin-collector/shared';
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

beforeEach(() => {
  getCoinMock.mockReset();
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
