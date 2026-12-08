/**
 * Tests for: page-level swap state on the set page (SetEditorPage, useCoinSwap per surface)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Swap plumbing (props), Component: CoinCard,
 *                  List rows
 * Covers criteria: #8, #9, #16 (from prd.md)
 *
 * run_20261207_224401: the page now mounts SetSourceUpdatesPanel for an owned clone (this fixture), which needs a
 * QueryClientProvider, so the panel is stubbed with one vi.mock line. Nothing else changes here.
 *
 * CONTRACT_GAPS: none
 *
 * Same mocks as album-view.test.tsx. jsdom loads no CSS, so every element is present; tests use testids only.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import SetEditorPage from '@/app/sets/[id]/page';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import {
  useAddCoinsToSet,
  useDeleteSet,
  usePatchSetCoins,
  useRenameSet,
  useSetGaps,
  useUpdateSetMinGrade,
  useUserSets,
} from '@/lib/hooks/use-user-sets';
import { useBulkSetOwnership, useSetOwnership } from '@/lib/hooks/use-collection';
import { useCatalog } from '@/lib/hooks/use-catalog';
import { setStoredToken } from '@/lib/auth-token';

const pushMock = vi.fn();
const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: replaceMock }),
}));

vi.mock('@/lib/hooks/use-public-sets', () => ({
  usePublicSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useSetGaps: vi.fn(),
  useUserSets: vi.fn(),
  usePatchSetCoins: vi.fn(),
  useAddCoinsToSet: vi.fn(),
  useRenameSet: vi.fn(),
  useDeleteSet: vi.fn(),
  useUpdateSetMinGrade: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useSetOwnership: vi.fn(),
  useBulkSetOwnership: vi.fn(),
}));

vi.mock('@/lib/hooks/use-catalog', () => ({
  useCatalog: vi.fn(),
}));

vi.mock('@/components/sets/set-source-updates-panel', () => ({ SetSourceUpdatesPanel: () => null }));

const usePublicSetMock = vi.mocked(usePublicSet);
const useSetGapsMock = vi.mocked(useSetGaps);
const useUserSetsMock = vi.mocked(useUserSets);
const usePatchSetCoinsMock = vi.mocked(usePatchSetCoins);
const useAddCoinsToSetMock = vi.mocked(useAddCoinsToSet);
const useRenameSetMock = vi.mocked(useRenameSet);
const useDeleteSetMock = vi.mocked(useDeleteSet);
const useUpdateSetMinGradeMock = vi.mocked(useUpdateSetMinGrade);
const useSetOwnershipMock = vi.mocked(useSetOwnership);
const useBulkSetOwnershipMock = vi.mocked(useBulkSetOwnership);
const useCatalogMock = vi.mocked(useCatalog);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, refetch: vi.fn(), ...overrides } as never;
}

function mutationMock() {
  return { mutate: vi.fn(), isPending: false } as never;
}

const BASE_COIN = {
  id: 'coin-a',
  country: 'Ukraine',
  denomination: '10 Hryvnias',
  year: 2025,
  mintMark: '',
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  name: 'Ukraine Commemorative 10 Hryvnias',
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
};
const COIN_A = BASE_COIN; // owned
const COIN_B = { ...BASE_COIN, id: 'coin-b', variety: 'We Are Strong. We Are Together: Luhansk Oblast' };
const COIN_C = {
  ...BASE_COIN,
  id: 'coin-c',
  year: 2026,
  variety: 'We Are Strong. We Are Together: Odesa Oblast',
  defaultSide: 'reverse' as const,
};

const SET_DETAIL = {
  id: 'set-1',
  userId: 'user-1',
  name: 'We Are Strong. We Are Together',
  clonedFromCanonicalId: 'canon-1',
  clonedFromUserSetId: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  coins: [
    { id: 'usc-a', position: 0, coin: COIN_A },
    { id: 'usc-b', position: 1, coin: COIN_B },
    { id: 'usc-c', position: 2, coin: COIN_C },
  ],
};

const GAPS = {
  setId: 'set-1',
  ownedCount: 1,
  totalCount: 3,
  completionPercent: 33,
  slots: [
    { id: 'usc-a', position: 0, coin: COIN_A, owned: true },
    { id: 'usc-b', position: 1, coin: COIN_B, owned: false },
    { id: 'usc-c', position: 2, coin: COIN_C, owned: false },
  ],
};

const MY_SETS = [
  {
    id: 'set-1',
    userId: 'user-1',
    name: 'We Are Strong. We Are Together',
    clonedFromCanonicalId: 'canon-1',
    clonedFromUserSetId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  },
];

function renderPage(id = 'set-1') {
  const params = Promise.resolve({ id });
  const utils = render(<SetEditorPage params={params} />);
  return { ...utils, params };
}

function setUrl(path: string) {
  window.history.replaceState(null, '', path);
}

function card(coinId: string): HTMLElement {
  const found = screen.getAllByTestId('set-album-item').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!found) throw new Error(`no album item for ${coinId}`);
  return found;
}

function frontOf(coinId: string): string | null {
  return within(card(coinId)).getByTestId('coin-pair').getAttribute('data-front');
}

async function ready() {
  await waitFor(() => {
    expect(screen.getByTestId('set-editor-groups')).toBeInTheDocument();
  });
}

describe('SetEditorPage: swap state', () => {
  beforeEach(() => {
    localStorage.clear();
    setUrl('/sets/set-1');
    pushMock.mockClear();
    replaceMock.mockClear();
    [
      usePublicSetMock,
      useSetGapsMock,
      useUserSetsMock,
      usePatchSetCoinsMock,
      useAddCoinsToSetMock,
      useRenameSetMock,
      useDeleteSetMock,
      useUpdateSetMinGradeMock,
      useSetOwnershipMock,
      useBulkSetOwnershipMock,
      useCatalogMock,
    ].forEach((m) => m.mockReset());

    usePublicSetMock.mockReturnValue(queryResult({ data: SET_DETAIL }));
    useSetGapsMock.mockReturnValue(queryResult({ data: GAPS }));
    useUserSetsMock.mockReturnValue(queryResult({ data: MY_SETS }));
    usePatchSetCoinsMock.mockReturnValue(mutationMock());
    useAddCoinsToSetMock.mockReturnValue(mutationMock());
    useRenameSetMock.mockReturnValue(mutationMock());
    useDeleteSetMock.mockReturnValue(mutationMock());
    useUpdateSetMinGradeMock.mockReturnValue({ mutate: vi.fn(), isPending: false, variables: undefined } as never);
    useSetOwnershipMock.mockReturnValue(mutationMock());
    useBulkSetOwnershipMock.mockReturnValue(mutationMock());
    useCatalogMock.mockReturnValue(queryResult({ data: { items: [], page: 1, limit: 20, total: 0 } }));
    setStoredToken('tok-abc');
  });

  it('shows a pair on every album card, starting on each coin shown side', async () => {
    renderPage();
    await ready();

    expect(frontOf('coin-a')).toBe('obverse');
    expect(frontOf('coin-b')).toBe('obverse');
    expect(frontOf('coin-c')).toBe('reverse');
  });

  it('swaps one card and leaves the others alone', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();

    await user.click(within(card('coin-b')).getByTestId('coin-pair-swap'));

    expect(frontOf('coin-b')).toBe('reverse');
    expect(frontOf('coin-a')).toBe('obverse');
    expect(frontOf('coin-c')).toBe('reverse');
  });

  it('does not store the swap in the URL', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    const snapshot = () =>
      Object.fromEntries(Object.keys(localStorage).map((k) => [k, localStorage.getItem(k)]));
    const before = snapshot();

    await user.click(within(card('coin-a')).getByTestId('coin-pair-swap'));

    expect(window.location.search).toBe('');
    expect(pushMock).not.toHaveBeenCalled();
    expect(snapshot()).toEqual(before);
  });

  it('keeps the swap across an album, list, album round trip', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(within(card('coin-a')).getByTestId('coin-pair-swap'));

    await user.click(screen.getByTestId('set-editor-view-list-toggle'));
    expect(screen.queryByTestId('coin-pair')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('set-editor-view-album-toggle'));

    expect(frontOf('coin-a')).toBe('reverse');
    expect(frontOf('coin-b')).toBe('obverse');
  });

  it('keeps the swap when the coins are refetched (new objects, same ids)', async () => {
    const user = userEvent.setup();
    const { rerender, params } = renderPage();
    await ready();
    await user.click(within(card('coin-b')).getByTestId('coin-pair-swap'));

    usePublicSetMock.mockReturnValue(queryResult({ data: { ...SET_DETAIL, coins: [...SET_DETAIL.coins] } }));
    useSetGapsMock.mockReturnValue(queryResult({ data: { ...GAPS, slots: GAPS.slots.map((s) => ({ ...s })) } }));
    rerender(<SetEditorPage params={params} />);

    expect(frontOf('coin-b')).toBe('reverse');
  });

  it('keeps the swap when ownership changes', async () => {
    const user = userEvent.setup();
    const { rerender, params } = renderPage();
    await ready();
    await user.click(within(card('coin-b')).getByTestId('coin-pair-swap'));

    useSetGapsMock.mockReturnValue(
      queryResult({
        data: {
          ...GAPS,
          ownedCount: 2,
          slots: GAPS.slots.map((s) => (s.id === 'usc-b' ? { ...s, owned: true } : s)),
        },
      }),
    );
    rerender(<SetEditorPage params={params} />);

    expect(frontOf('coin-b')).toBe('reverse');
  });

  it('resets a coin that is filtered out and comes back, and keeps one that stays', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(within(card('coin-a')).getByTestId('coin-pair-swap'));
    await user.click(within(card('coin-b')).getByTestId('coin-pair-swap'));

    // Missing filter: coin-a is owned, so it leaves the list; coin-b stays.
    await user.click(screen.getByTestId('set-editor-show-missing-toggle'));
    expect(screen.queryAllByTestId('set-album-item').some((el) => el.getAttribute('data-coin-id') === 'coin-a')).toBe(
      false,
    );
    expect(frontOf('coin-b')).toBe('reverse');

    await user.click(screen.getByTestId('set-editor-show-all-toggle'));

    expect(frontOf('coin-a')).toBe('obverse');
    expect(frontOf('coin-b')).toBe('reverse');
  });

  it('has no swap button in select mode, shows the side that was in front, and keeps the swap afterwards', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(within(card('coin-b')).getByTestId('coin-pair-swap'));

    await user.click(screen.getByTestId('set-editor-select-toggle'));
    expect(screen.queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    expect(frontOf('coin-b')).toBe('reverse');

    await user.click(screen.getByTestId('set-editor-select-toggle'));
    expect(screen.getAllByTestId('coin-pair-swap').length).toBeGreaterThan(0);
    expect(frontOf('coin-b')).toBe('reverse');
  });

  it('does not toggle ownership or open the coin when a card is swapped', async () => {
    const user = userEvent.setup();
    const mutate = vi.fn();
    useSetOwnershipMock.mockReturnValue({ mutate, isPending: false } as never);
    renderPage();
    await ready();

    await user.click(within(card('coin-a')).getByTestId('coin-pair-swap'));

    expect(mutate).not.toHaveBeenCalled();
    expect(pushMock).not.toHaveBeenCalled();
  });

  it('shows one disc per list row (the shown side) and no pair or swap', async () => {
    setUrl('/sets/set-1?view=list');
    renderPage();
    await waitFor(() => {
      expect(screen.getAllByTestId('set-coin-list').length).toBeGreaterThan(0);
    });

    const rows = screen.getAllByTestId('set-coin-row');
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(within(row).getAllByTestId('placeholder-coin')).toHaveLength(1);
      expect(within(row).queryByTestId('coin-pair')).not.toBeInTheDocument();
      expect(within(row).queryByTestId('coin-pair-swap')).not.toBeInTheDocument();
    }
    const sides = rows.map((row) => within(row).getByTestId('placeholder-coin').getAttribute('data-side'));
    expect(sides.filter((side) => side === 'reverse')).toHaveLength(1);
    expect(sides.filter((side) => side === 'obverse')).toHaveLength(2);
  });

  it('keeps a list row on the shown side after the card was swapped (rows have no swap)', async () => {
    const user = userEvent.setup();
    renderPage();
    await ready();
    await user.click(within(card('coin-a')).getByTestId('coin-pair-swap'));

    await user.click(screen.getByTestId('set-editor-view-list-toggle'));

    const sides = screen
      .getAllByTestId('set-coin-row')
      .map((row) => within(row).getByTestId('placeholder-coin').getAttribute('data-side'));
    expect(sides.filter((side) => side === 'obverse')).toHaveLength(2);
  });
});
