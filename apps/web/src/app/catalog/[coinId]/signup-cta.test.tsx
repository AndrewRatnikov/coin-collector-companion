/**
 * Tests for: CoinDetailView, visitor sign-up button
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Component: CoinDetailView
 * Covers criteria: #3, #4, #5, #6, #7, #17 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { track } from '@/lib/analytics';
import { getStoredToken } from '@/lib/auth-token';
import { useCoin } from '@/lib/hooks/use-catalog';
import { useCollection, useSaveCoinDetails, useSetOwnership } from '@/lib/hooks/use-collection';
import { useCreateDataReport, useMyDataReports } from '@/lib/hooks/use-data-reports';
import { useAddCoinsToSet, useUserSets } from '@/lib/hooks/use-user-sets';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/hooks/use-catalog', () => ({ useCoin: vi.fn() }));
vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
  useSaveCoinDetails: vi.fn(),
}));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useUserSets: vi.fn(), useAddCoinsToSet: vi.fn() }));
vi.mock('@/lib/hooks/use-data-reports', () => ({ useMyDataReports: vi.fn(), useCreateDataReport: vi.fn() }));
vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

const useCoinMock = vi.mocked(useCoin);
const useCollectionMock = vi.mocked(useCollection);
const getStoredTokenMock = vi.mocked(getStoredToken);
const trackMock = vi.mocked(track);

function makeCoin(id: string): CatalogCoin {
  return {
    ...NO_COIN_PHOTOS,
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1909,
    mintMark: 'S',
    variety: 'VDB',
    name: 'Lincoln Wheat Cent',
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: true,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

function coinResult(overrides: Record<string, unknown>) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as unknown as ReturnType<
    typeof useCoin
  >;
}

function view(coinId: string) {
  return (
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <CoinDetailView coinId={coinId} />
    </QueryClientProvider>
  );
}

beforeEach(() => {
  useCoinMock.mockReset();
  useCoinMock.mockImplementation((id) => coinResult({ data: makeCoin(id) }));
  useCollectionMock.mockReset();
  useCollectionMock.mockReturnValue({ data: [], isError: false } as unknown as ReturnType<typeof useCollection>);
  vi.mocked(useSetOwnership).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    failedCoinIds: new Set<string>(),
  } as unknown as ReturnType<typeof useSetOwnership>);
  vi.mocked(useSaveCoinDetails).mockReturnValue({
    mutateAsync: vi.fn(),
    isPending: false,
  } as unknown as ReturnType<typeof useSaveCoinDetails>);
  vi.mocked(useUserSets).mockReturnValue({ data: [] } as unknown as ReturnType<typeof useUserSets>);
  vi.mocked(useAddCoinsToSet).mockReturnValue({
    mutateAsync: vi.fn(),
  } as unknown as ReturnType<typeof useAddCoinsToSet>);
  vi.mocked(useMyDataReports).mockReturnValue({
    data: undefined,
    isLoading: false,
    isError: false,
  } as unknown as ReturnType<typeof useMyDataReports>);
  vi.mocked(useCreateDataReport).mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
  } as unknown as ReturnType<typeof useCreateDataReport>);
  getStoredTokenMock.mockReset();
  getStoredTokenMock.mockReturnValue(null);
  trackMock.mockReset();
});

describe('coin page, signed out', () => {
  it.each(['coin-1', 'coin-2'])('offers the button and log-in link returning to %s', (id) => {
    render(view(id));

    const prompt = screen.getByTestId('coin-detail-login-prompt');
    const button = screen.getByTestId('coin-detail-signup-cta');
    expect(prompt).toContainElement(screen.getByTestId('coin-detail-visitor-cta'));
    expect(prompt).toContainElement(button);
    expect(button.textContent).toBe('Add to my collection, free');
    expect(button).toHaveAttribute('href', `/signup?returnTo=%2Fcatalog%2F${id}`);
    expect(screen.getByTestId('coin-detail-login-link')).toHaveAttribute('href', `/login?returnTo=%2Fcatalog%2F${id}`);
    expect(screen.queryByText(/log in to record this coin/i)).not.toBeInTheDocument();
  });

  it('counts the click as page "coin"', async () => {
    const user = userEvent.setup();
    render(view('coin-1'));

    await user.click(screen.getByTestId('coin-detail-signup-cta'));

    expect(trackMock.mock.calls).toStrictEqual([['signup_cta_clicked', { page: 'coin' }]]);
  });

  it('is in Spanish too', () => {
    render(<I18nProvider initialLocale="es">{view('coin-1')}</I18nProvider>);

    expect(screen.getByTestId('coin-detail-signup-cta').textContent).toBe('Añadir a mi colección, gratis');
  });

  it('renders the visitor version on the server without reading the token', () => {
    getStoredTokenMock.mockReturnValue('tok-abc');

    const html = renderToString(view('coin-1'));

    expect(html).toContain('coin-detail-signup-cta');
    expect(html).toContain('Add to my collection, free');
    expect(getStoredTokenMock).not.toHaveBeenCalled();
  });

  it('shows no button while the coin is loading', () => {
    useCoinMock.mockReturnValue(coinResult({ isLoading: true }));
    render(view('coin-1'));

    expect(screen.getByTestId('coin-detail-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-signup-cta')).not.toBeInTheDocument();
  });

  it('shows no button when the coin fails to load', () => {
    useCoinMock.mockReturnValue(coinResult({ isError: true, error: new Error('down') }));
    render(view('coin-1'));

    expect(screen.getByTestId('coin-detail-error')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-signup-cta')).not.toBeInTheDocument();
  });
});

describe('coin page, signed in', () => {
  it('shows the ownership controls and no sign-up button or log-in link', async () => {
    getStoredTokenMock.mockReturnValue('tok-abc');
    render(view('coin-1'));

    await waitFor(() => expect(useCollectionMock).toHaveBeenLastCalledWith({}, { enabled: true }));
    expect(screen.getByTestId('coin-detail-label')).toHaveTextContent('1909-S VDB');
    expect(screen.getAllByRole('button').length).toBeGreaterThan(0);
    expect(screen.queryByTestId('coin-detail-login-prompt')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-signup-cta')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-login-link')).not.toBeInTheDocument();
  });
});
