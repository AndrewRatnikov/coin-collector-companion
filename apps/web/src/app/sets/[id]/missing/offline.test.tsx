/**
 * Tests for: SetMissingPage, offline and slow states
 * Contract source: runs/run_20261225_144813/plan.md § Interface Contract → SavedListNotice, SavedListMissing;
 *                  Approach 3 (Pages)
 * Covers criteria: #3, #10, #14, #16, #17, #18, #19, #20 (from prd.md)
 *
 * The real query hooks run; only the APIs, the service-worker page calls and the CSV download are mocked.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider, onlineManager } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, UserSetDetail } from '@coin-collector/shared';
import SetMissingPage from '@/app/sets/[id]/missing/page';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { downloadMissingCsv } from '@/lib/missing-list';
import { getPublicSet } from '@/lib/public-sets-api';
import { createQueryClient } from '@/lib/query-client';
import { formatSavedAt, readSetList, saveSetList } from '@/lib/saved-lists';
import { getSetGaps } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn() }));
vi.mock('@/lib/public-sets-api', () => ({ getPublicSet: vi.fn(), getPublicSets: vi.fn() }));
vi.mock('@/lib/pwa/service-worker', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/pwa/service-worker')>()),
  saveShell: vi.fn(() => Promise.resolve()),
  keepShells: vi.fn(() => Promise.resolve()),
}));
vi.mock('@/lib/missing-list', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/missing-list')>()),
  downloadMissingCsv: vi.fn(),
}));

const getSetGapsMock = vi.mocked(getSetGaps);
const getPublicSetMock = vi.mocked(getPublicSet);
const csvMock = vi.mocked(downloadMissingCsv);

const NOW = new Date(2026, 9, 1, 12, 0, 0).getTime();
const T0 = new Date(2026, 8, 20, 9, 5, 0).getTime();

function makeCoin(id: string, year: number): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: '',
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

const GAPS: GapViewResponse = {
  setId: 'set-a',
  ownedCount: 2,
  totalCount: 4,
  completionPercent: 50,
  minGrade: 'VF',
  upgradeCount: 1,
  slots: [
    { id: 's1', position: 0, coin: makeCoin('m1', 1914), owned: false, grade: null, needsUpgrade: false },
    { id: 's2', position: 1, coin: makeCoin('m2', 1922), owned: false, grade: null, needsUpgrade: false },
    { id: 's3', position: 2, coin: makeCoin('o1', 1925), owned: true, grade: 'XF', needsUpgrade: false },
    { id: 's4', position: 3, coin: makeCoin('u1', 1930), owned: true, grade: 'F', needsUpgrade: true },
  ],
};

function setDetail(id: string, name: string): UserSetDetail {
  return {
    id,
    userId: 'user-1',
    name,
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: 'VF',
    createdAt: new Date(0),
    updatedAt: new Date(0),
    coins: [],
  };
}

let queryClient: QueryClient;

function page(id: string) {
  return (
    <QueryClientProvider client={queryClient}>
      <SetMissingPage params={Promise.resolve({ id })} />
    </QueryClientProvider>
  );
}

async function advance(ms = 10) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function renderPage(id = 'set-a') {
  const view = render(page(id));
  await act(async () => {}); // let the params promise resolve, so the queries start before the timers advance
  await advance();
  return view;
}

function goOffline() {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  onlineManager.setOnline(false);
  getSetGapsMock.mockRejectedValue(new TypeError('Failed to fetch'));
  getPublicSetMock.mockRejectedValue(new TypeError('Failed to fetch'));
}

const rowYears = (sectionId: string) =>
  within(screen.getByTestId(sectionId))
    .getAllByTestId('want-list-row')
    .map((row) => row.getAttribute('data-year'));

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  queryClient = createQueryClient();
  getSetGapsMock.mockReset();
  getPublicSetMock.mockReset();
  getSetGapsMock.mockResolvedValue(GAPS);
  getPublicSetMock.mockResolvedValue(setDetail('set-a', 'Wheat Cents'));
  csvMock.mockClear();
});

afterEach(() => {
  queryClient.clear();
  vi.useRealTimers();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe('online', () => {
  it('shows today’s date, no status line, and saves the list', async () => {
    await renderPage();

    expect(screen.getByTestId('set-missing-date')).toHaveTextContent('October 1, 2026');
    expect(screen.queryByTestId('saved-list-notice')).not.toBeInTheDocument();
    expect(readSetList('set-a')?.data.name).toBe('Wheat Cents');
  });
});

describe('offline with a saved copy', () => {
  beforeEach(() => {
    saveSetList('set-a', { name: 'Saved Wheat', gaps: GAPS }, T0);
    goOffline();
  });

  it('shows the saved list, with the saved time as the only date', async () => {
    await renderPage();

    expect(screen.getByTestId('set-missing-set-name')).toHaveTextContent('Saved Wheat');
    expect(screen.getByTestId('set-missing-summary')).toHaveTextContent('2 of 4 owned · 50%');
    expect(rowYears('set-missing-section-missing')).toEqual(['1914', '1922']);
    expect(rowYears('set-missing-section-upgrade')).toEqual(['1930']);
    const notice = screen.getByTestId('saved-list-notice');
    expect(notice.textContent).toContain(`Offline. Saved ${formatSavedAt(T0, 'en')}.`);
    expect(screen.getByTestId('set-missing-print-region').firstElementChild).toBe(notice);
    expect(screen.queryByTestId('set-missing-date')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-loading')).not.toBeInTheDocument();
  });

  it('downloads the CSV of the saved data', async () => {
    await renderPage();

    fireEvent.click(screen.getByTestId('set-missing-csv-button'));

    expect(csvMock.mock.calls[0]?.[0].slots.map((s) => s.coin.id)).toEqual(['m1', 'm2', 'u1']);
    expect(csvMock.mock.calls[0]?.[1]).toBe('Saved Wheat');
  });
});

describe('no saved copy', () => {
  it('says the list is not saved when offline', async () => {
    goOffline();

    await renderPage();

    expect(screen.getByTestId('saved-list-missing')).toHaveTextContent(
      'This list isn’t saved on this device. Open it once while you’re online.',
    );
    expect(screen.queryByTestId('set-missing-loading')).not.toBeInTheDocument();
  });

  it('keeps today’s error for a 500', async () => {
    getSetGapsMock.mockRejectedValue(new ApiError(500, 'x'));

    await renderPage();

    expect(screen.getByTestId('set-missing-error')).toBeInTheDocument();
    expect(screen.queryByTestId('saved-list-missing')).not.toBeInTheDocument();
  });

  it('does not carry one set’s list over to another', async () => {
    const view = await renderPage();
    expect(screen.getByTestId('set-missing-set-name')).toHaveTextContent('Wheat Cents');

    goOffline();
    view.rerender(page('set-b'));
    await act(async () => {}); // same for the new params promise
    await advance();

    expect(screen.getByTestId('saved-list-missing')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-set-name')).not.toBeInTheDocument();
  });
});

describe('server answers with a saved copy', () => {
  beforeEach(() => {
    saveSetList('set-a', { name: 'Saved Wheat', gaps: GAPS }, T0);
  });

  it('shows the copy after 5 seconds of waiting', async () => {
    getSetGapsMock.mockReturnValue(new Promise(() => {}));
    await renderPage();
    expect(screen.getByTestId('set-missing-loading')).toBeInTheDocument();

    await advance(5100);

    expect(screen.getByTestId('set-missing-set-name')).toHaveTextContent('Saved Wheat');
    expect(screen.getByTestId('saved-list-notice').textContent).toContain('Couldn’t refresh. Saved ');
  });

  it('shows the error and forgets the copy of a deleted set', async () => {
    getPublicSetMock.mockRejectedValue(new ApiError(404, 'Not found'));

    await renderPage();

    expect(screen.getByTestId('set-missing-error')).toBeInTheDocument();
    expect(screen.queryByTestId('saved-list-notice')).not.toBeInTheDocument();
    expect(readSetList('set-a')).toBeNull();
  });
});
