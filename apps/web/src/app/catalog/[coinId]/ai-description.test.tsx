/** When the coin page offers "Describe this coin": flag on, signed in, approved coin. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { setStoredToken } from '@/lib/auth-token';

const COIN: CatalogCoin = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1984,
  mintMark: 'D',
  variety: '',
  name: 'Lincoln Memorial Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

function renderCoin(status: CatalogCoin['status'] = 'approved') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  render(
    <QueryClientProvider client={client}>
      <CoinDetailView coinId="coin-1" initialCoin={{ ...COIN, status }} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  vi.stubEnv('NEXT_PUBLIC_AI_FEATURES', '1');
  // Collection and sets are not under test: every request stays pending.
  vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
  vi.stubEnv('NEXT_PUBLIC_API_URL', 'http://api.test/api/v1');
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('CoinDetailView: AI description', () => {
  const button = () => screen.queryByRole('button', { name: 'Describe this coin' });

  it('shows the button to a signed-in user on an approved coin', () => {
    setStoredToken('token');
    renderCoin();
    expect(button()).toBeVisible();
  });

  it('hides it from signed-out visitors', () => {
    renderCoin();
    expect(button()).not.toBeInTheDocument();
  });

  it('hides it on a coin that is not approved', () => {
    setStoredToken('token');
    renderCoin('pending');
    expect(button()).not.toBeInTheDocument();
  });

  it('hides it when the flag is off', () => {
    vi.stubEnv('NEXT_PUBLIC_AI_FEATURES', '');
    setStoredToken('token');
    renderCoin();
    expect(button()).not.toBeInTheDocument();
  });
});
