/**
 * Tests for: WantListPage, offline and slow states
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → SavedListNotice, SavedListMissing;
 *                  Approach 3 and 9
 * Covers criteria: #3, #14, #16, #17, #18, #19, #20, #34 (from prd.md)
 *
 * The real query hooks run; only the API, the service-worker page calls and the CSV download are mocked.
 * Saved-time text is compared with textContent because locale formats may use a narrow space.
 *
 * CONTRACT_GAPs: none
 */

import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, WantListResponse } from '@coin-collector/shared';
import WantListPage from '@/app/want-list/page';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { downloadWantListCsv } from '@/lib/missing-list';
import { createQueryClient } from '@/lib/query-client';
import { formatSavedAt, saveWantList } from '@/lib/saved-lists';
import { getWantList } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/user-sets-api', () => ({ getWantList: vi.fn() }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  saveShell: vi.fn(() => Promise.resolve()),
  keepShells: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/lib/missing-list', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/missing-list')>()),
  downloadWantListCsv: vi.fn(),
}));

const getWantListMock = vi.mocked(getWantList);
const csvMock = vi.mocked(downloadWantListCsv);

const NOW = new Date(2026, 9, 1, 12, 0, 0).getTime();
const T0 = new Date(2026, 8, 20, 9, 5, 0).getTime();
const NOT_SAVED = 'This list isn’t saved on this device. Open it once while you’re online.';

function makeCoin(id: string, year: number): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: 'D',
    variety: '',
    name: `Coin ${id}`,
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
}

function wants(years: number[], setCount = 2): WantListResponse {
  return {
    setCount,
    missing: years.map((year) => ({ coin: makeCoin(`c${year}`, year), sets: [{ id: 'a', name: 'A' }] })),
    upgrades: [],
  };
}

let queryClient: QueryClient;

function renderPage(locale: 'en' | 'es' = 'en') {
  const page: ReactNode = (
    <QueryClientProvider client={queryClient}>
      <WantListPage />
    </QueryClientProvider>
  );
  return render(<I18nProvider initialLocale={locale}>{page}</I18nProvider>);
}

async function advance(ms = 10) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

function goOffline() {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  onlineManager.setOnline(false);
  getWantListMock.mockRejectedValue(new TypeError('Failed to fetch'));
}

const years = () => screen.getAllByTestId('want-list-row').map((row) => row.getAttribute('data-year'));

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  queryClient = createQueryClient();
  getWantListMock.mockReset();
  csvMock.mockClear();
});

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe('online', () => {
  it('looks as before, with no status line', async () => {
    getWantListMock.mockResolvedValue(wants([1914, 1922]));

    renderPage();
    await advance(6000);

    expect(years()).toEqual(['1914', '1922']);
    expect(screen.queryByTestId('saved-list-notice')).not.toBeInTheDocument();
  });
});

describe('offline with a saved copy', () => {
  beforeEach(() => {
    saveWantList(wants([1931, 1933]), T0);
    goOffline();
  });

  it('shows the saved list with "Offline. Saved {time}." first in the print region', async () => {
    renderPage();
    await advance();

    expect(years()).toEqual(['1931', '1933']);
    const notice = screen.getByTestId('saved-list-notice');
    expect(notice).toHaveAttribute('role', 'status');
    expect(notice.textContent).toContain(`Offline. Saved ${formatSavedAt(T0, 'en')}.`);
    expect(screen.getByTestId('want-list-print-region').firstElementChild).toBe(notice);
    expect(notice.className).not.toContain('print:hidden');
    expect(screen.queryByTestId('want-list-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('want-list-error')).not.toBeInTheDocument();
  });

  it('says it in Spanish with a Spanish date', async () => {
    renderPage('es');
    await advance();

    expect(screen.getByTestId('saved-list-notice').textContent).toContain(
      `Sin conexión. Guardada el ${formatSavedAt(T0, 'es')}.`,
    );
  });

  it('still prints and downloads the list on screen', async () => {
    const print = vi.spyOn(window, 'print').mockImplementation(() => {});
    renderPage();
    await advance();

    fireEvent.click(screen.getByTestId('want-list-print-button'));
    fireEvent.click(screen.getByTestId('want-list-csv-button'));

    expect(print).toHaveBeenCalledTimes(1);
    expect(csvMock.mock.calls[0]?.[0].missing.map((m) => m.coin.id)).toEqual(['c1931', 'c1933']);
  });

  it('switches to "Couldn’t refresh" once the device is online again but the server is not answering', async () => {
    renderPage();
    await advance();

    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true);
    await act(async () => {
      window.dispatchEvent(new Event('online'));
    });
    await advance();

    expect(screen.getByTestId('saved-list-notice').textContent).toContain(
      `Couldn’t refresh. Saved ${formatSavedAt(T0, 'en')}.`,
    );
  });

  it('shows the line under the title when the saved copy has no sets', async () => {
    saveWantList(wants([], 0), T0);

    renderPage();
    await advance();

    expect(screen.getByTestId('want-list-no-sets')).toBeInTheDocument();
    const notice = screen.getByTestId('saved-list-notice');
    const title = screen.getByTestId('want-list-title');
    expect(title.compareDocumentPosition(notice) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

describe('no saved copy', () => {
  it('says the list is not saved instead of staying on the skeleton', async () => {
    goOffline();

    renderPage();
    await advance();

    const missing = screen.getByTestId('saved-list-missing');
    expect(missing).toHaveTextContent(NOT_SAVED);
    expect(within(screen.getByTestId('want-list-page')).getByTestId('saved-list-missing')).toBe(missing);
    expect(screen.queryByTestId('want-list-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('want-list-error')).not.toBeInTheDocument();
  });

  it('keeps today’s error state for a 500', async () => {
    getWantListMock.mockRejectedValue(new ApiError(500, 'x'));

    renderPage();
    await advance();

    expect(screen.getByTestId('want-list-error')).toBeInTheDocument();
    expect(screen.queryByTestId('saved-list-missing')).not.toBeInTheDocument();
  });

  it('keeps loading with the waking notice while the server is slow', async () => {
    getWantListMock.mockReturnValue(new Promise(() => {}));

    renderPage();
    await advance(7000);

    expect(screen.getByTestId('want-list-loading')).toBeInTheDocument();
    expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
  });
});

describe('server trouble with a saved copy', () => {
  beforeEach(() => {
    saveWantList(wants([1931]), T0);
  });

  it('shows the copy after 5 seconds and replaces it when fresh data arrives', async () => {
    let resolve!: (value: WantListResponse) => void;
    getWantListMock.mockReturnValue(new Promise<WantListResponse>((r) => (resolve = r)));
    renderPage();
    await advance(4900);
    expect(screen.getByTestId('want-list-loading')).toBeInTheDocument();

    await advance(200);
    expect(years()).toEqual(['1931']);
    expect(screen.getByTestId('saved-list-notice').textContent).toContain('Couldn’t refresh. Saved ');

    await act(async () => resolve(wants([1944, 1945])));
    await advance();

    expect(years()).toEqual(['1944', '1945']);
    expect(screen.queryByTestId('saved-list-notice')).not.toBeInTheDocument();
  });

  it('shows the copy as not refreshed after a 500', async () => {
    getWantListMock.mockRejectedValue(new ApiError(500, 'x'));

    renderPage();
    await advance();

    expect(years()).toEqual(['1931']);
    expect(screen.getByTestId('saved-list-notice').textContent).toContain('Couldn’t refresh.');
  });

  it('shows the normal error, not the copy, for a 4xx', async () => {
    getWantListMock.mockRejectedValue(new ApiError(403, 'x'));

    renderPage();
    await advance();

    expect(screen.getByTestId('want-list-error')).toBeInTheDocument();
    expect(screen.queryByTestId('want-list-table')).not.toBeInTheDocument();
    expect(screen.queryByTestId('saved-list-notice')).not.toBeInTheDocument();
  });
});
