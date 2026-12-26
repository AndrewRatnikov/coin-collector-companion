/**
 * Tests for: mark mode on /sets/[id]/missing
 * Contract source: runs/run_20261226_165951/plan.md § Approach 3 and 5; Interface Contract → Pages
 * Covers criteria: #1, #2, #3, #4, #6, #20, #21, #22, #25 (from prd.md)
 *
 * The real query hooks and queue run; only the APIs, the service-worker page calls and the CSV
 * download are mocked.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClientProvider, onlineManager, type QueryClient } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse, UserSetDetail } from '@coin-collector/shared';
import SetMissingPage from '@/app/sets/[id]/missing/page';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { setOwnershipBulk } from '@/lib/collection-api';
import { downloadMissingCsv } from '@/lib/missing-list';
import { getPublicSet } from '@/lib/public-sets-api';
import { createQueryClient } from '@/lib/query-client';
import { saveSetList } from '@/lib/saved-lists';
import { getSetGaps } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn() }));
vi.mock('@/lib/public-sets-api', () => ({ getPublicSet: vi.fn(), getPublicSets: vi.fn() }));
vi.mock('@/lib/collection-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/collection-api')>()),
  setOwnershipBulk: vi.fn(),
}));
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
const bulkMock = vi.mocked(setOwnershipBulk);
const csvMock = vi.mocked(downloadMissingCsv);

function coin(id: string, year: number, mintMark = ''): CatalogCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark,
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
  ownedCount: 25,
  totalCount: 40,
  completionPercent: 63,
  minGrade: 'VF',
  upgradeCount: 1,
  slots: [
    { id: 's1', position: 0, coin: coin('m1', 1914, 'D'), owned: false, grade: null, needsUpgrade: false },
    { id: 's2', position: 1, coin: coin('m2', 1922, 'S'), owned: false, grade: null, needsUpgrade: false },
    { id: 's3', position: 2, coin: coin('u1', 1930), owned: true, grade: 'F', needsUpgrade: true },
  ],
};

let queryClient: QueryClient;

async function renderPage() {
  const view = render(
    <QueryClientProvider client={queryClient}>
      <SetMissingPage params={Promise.resolve({ id: 'set-a' })} />
    </QueryClientProvider>,
  );
  await act(async () => {});
  return view;
}

async function renderMarking() {
  const view = await renderPage();
  fireEvent.click(await screen.findByTestId('set-missing-mark-coins'));
  return view;
}

const buttons = () => screen.queryAllByTestId('want-list-mark-button');
const buttonIds = () => buttons().map((button) => button.getAttribute('data-coin-id'));
const tap = (coinId: string) => {
  const found = buttons().find((item) => item.getAttribute('data-coin-id') === coinId);
  if (!found) throw new Error(`no button for ${coinId}`);
  fireEvent.click(found);
};
const summary = () => screen.getByTestId('set-missing-summary');

function waitingElsewhere() {
  localStorage.setItem(
    'ccc-pending-owned:user-1:elsewhere',
    JSON.stringify({ v: 1, coinId: 'elsewhere', label: 'x', markedAt: 1, heldBy: null, sentAt: null }),
  );
}

beforeEach(() => {
  localStorage.clear();
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  queryClient = createQueryClient();
  getSetGapsMock.mockReset();
  getPublicSetMock.mockReset();
  getSetGapsMock.mockImplementation(async () => structuredClone(GAPS));
  getPublicSetMock.mockResolvedValue({ id: 'set-a', name: 'Wheat Cents' } as UserSetDetail);
  bulkMock.mockReset();
  bulkMock.mockRejectedValue(new TypeError('Failed to fetch'));
  csvMock.mockClear();
});

afterEach(async () => {
  cleanup();
  await act(async () => {});
  queryClient.clear();
  vi.restoreAllMocks();
  onlineManager.setOnline(true);
});

describe('mark mode', () => {
  it('turns the missing mints into buttons and leaves Upgrade wanted unchanged', async () => {
    await renderPage();
    await screen.findByTestId('set-missing-mark-coins');
    const upgradeBefore = screen.getByTestId('set-missing-section-upgrade').innerHTML;
    expect(buttons()).toHaveLength(0);

    const toggle = screen.getByTestId('set-missing-mark-coins');
    expect(toggle).toHaveTextContent('Mark coins');
    fireEvent.click(toggle);

    expect(screen.getByTestId('set-missing-mark-done')).toBe(toggle);
    expect(toggle).toHaveTextContent('Done');
    expect(buttonIds()).toEqual(['m1', 'm2']);
    expect(buttons()[0]).toHaveAccessibleName('Mark USA · 1 Cent · 1914-D as owned');
    expect(screen.getByTestId('set-missing-section-upgrade').innerHTML).toBe(upgradeBefore);

    fireEvent.click(toggle);
    expect(buttons()).toHaveLength(0);
  });

  it('removes the tapped coin, adds it to the owned count and leaves upgrades as they were', async () => {
    await renderMarking();
    expect(summary()).toHaveTextContent('25 of 40 owned · 63%');

    tap('m1');

    expect(buttonIds()).toEqual(['m2']);
    expect(summary()).toHaveTextContent('26 of 40 owned · 65%');
    expect(screen.getByTestId('set-missing-missing-count')).toHaveTextContent(/^1$/);
    expect(screen.getByTestId('set-missing-upgrade-count')).toHaveTextContent(/^1$/);
    expect(
      within(screen.getByTestId('set-missing-section-upgrade'))
        .getAllByTestId('want-list-row')
        .map((row) => row.getAttribute('data-year')),
    ).toEqual(['1930']);
    expect(screen.getByTestId('undo-toast-message')).toHaveTextContent('Marked USA · 1 Cent · 1914-D as owned.');
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');

    fireEvent.click(screen.getByTestId('set-missing-csv-button'));
    expect(csvMock.mock.calls[0]?.[0].slots.map((slot) => slot.coin.id)).toEqual(['m2', 'u1']);

    fireEvent.click(screen.getByTestId('undo-toast-undo'));
    expect(summary()).toHaveTextContent('25 of 40 owned · 63%');
    expect(buttonIds()).toEqual(['m1', 'm2']);
  });

  it('keeps Done after the last missing coin', async () => {
    getSetGapsMock.mockResolvedValue({ ...GAPS, minGrade: null, upgradeCount: 0, slots: GAPS.slots.slice(0, 1) });
    await renderMarking();

    tap('m1');

    expect(screen.getByTestId('set-missing-empty')).toBeInTheDocument();
    expect(screen.getByTestId('set-missing-mark-done')).toHaveFocus();
  });

  it('marks on a saved copy with no connection', async () => {
    saveSetList('set-a', { name: 'Saved Wheat', gaps: GAPS }, Date.now() - 1000);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    onlineManager.setOnline(false);
    getSetGapsMock.mockRejectedValue(new TypeError('Failed to fetch'));
    getPublicSetMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await renderMarking();

    tap('m2');

    expect(screen.getByTestId('saved-list-notice')).toBeInTheDocument();
    expect(summary()).toHaveTextContent('26 of 40 owned · 65%');
    expect(buttonIds()).toEqual(['m1']);
  });
});

describe('no Mark coins button, but the waiting line', () => {
  it('when nothing is missing', async () => {
    waitingElsewhere();
    getSetGapsMock.mockResolvedValue({ ...GAPS, minGrade: null, upgradeCount: 0, slots: [] });

    await renderPage();

    expect(await screen.findByTestId('set-missing-empty')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-mark-coins')).not.toBeInTheDocument();
    expect(screen.getByTestId('waiting-marks')).toBeInTheDocument();
  });

  it('while loading', async () => {
    waitingElsewhere();
    getSetGapsMock.mockReturnValue(new Promise(() => {}));

    await renderPage();

    expect(screen.getByTestId('set-missing-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-mark-coins')).not.toBeInTheDocument();
    expect(screen.getByTestId('waiting-marks')).toBeInTheDocument();
  });

  it('on an error', async () => {
    waitingElsewhere();
    getSetGapsMock.mockRejectedValue(new ApiError(404, 'Not found'));

    await renderPage();

    expect(await screen.findByTestId('set-missing-error')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-mark-coins')).not.toBeInTheDocument();
    expect(screen.getByTestId('waiting-marks')).toBeInTheDocument();
  });

  it('when the list is not saved on the device', async () => {
    waitingElsewhere();
    getSetGapsMock.mockRejectedValue(new TypeError('Failed to fetch'));
    getPublicSetMock.mockRejectedValue(new TypeError('Failed to fetch'));

    await renderPage();

    expect(await screen.findByTestId('saved-list-missing')).toBeInTheDocument();
    expect(screen.queryByTestId('set-missing-mark-coins')).not.toBeInTheDocument();
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');
  });
});
