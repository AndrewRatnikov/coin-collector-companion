/**
 * Tests for: SetEditorPage toast after a single-coin toggle, and recent set recording
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → Page: SetEditorPage
 * Covers criteria: #25, #26, #27, #15, #33
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import SetEditorPage from '@/app/sets/[id]/page';
import { setStoredToken } from '@/lib/auth-token';
import { useBulkSetOwnership, useCollection, useSaveCoinDetails, useSetOwnership } from '@/lib/hooks/use-collection';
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
import { readRecentSets } from '@/lib/quick-add-recent-sets';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));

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
  useCollection: vi.fn(),
  useSaveCoinDetails: vi.fn(),
}));

vi.mock('@/components/sets/set-source-updates-panel', () => ({ SetSourceUpdatesPanel: () => null }));

interface Vars {
  coinId: string;
  owned: boolean;
  restore?: unknown;
}

const single = vi.fn<(vars: Vars) => void>();
let removed: unknown = null;
let failNext = false;

const BASE = {
  country: 'USA',
  denomination: 'Dollar',
  name: 'Morgan Dollar',
  year: 1921,
  mintMark: 'D',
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
const ALPHA = { ...BASE, id: 'coin-a', variety: 'Alpha' };
const BRAVO = { ...BASE, id: 'coin-b', variety: 'Bravo' };
const CHARLIE = { ...BASE, id: 'coin-c', variety: 'Charlie' };

const SET = {
  id: 'set-1',
  userId: 'user-1',
  name: 'My Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  coins: [],
};

const GAPS = {
  setId: 'set-1',
  ownedCount: 2,
  totalCount: 3,
  completionPercent: 66,
  minGrade: null,
  slots: [
    { id: 's-a', position: 0, coin: ALPHA, owned: true, grade: 'VF', quantity: 1, hasDetails: false },
    { id: 's-b', position: 1, coin: BRAVO, owned: false, grade: null },
    { id: 's-c', position: 2, coin: CHARLIE, owned: true, grade: null, quantity: 3, hasDetails: true },
  ],
};

function query(data: unknown) {
  return { data, isLoading: false, isError: false, refetch: vi.fn() } as never;
}

function idle() {
  return { mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false } as never;
}

async function renderPage() {
  render(<SetEditorPage params={Promise.resolve({ id: 'set-1' })} />);
  await screen.findByTestId('set-editor-name');
}

function toggle(coinId: string) {
  const card = screen.getAllByTestId('coin-card').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!card) throw new Error(`no card for ${coinId}`);
  fireEvent.click(within(card).getByTestId('status-toggle'));
}

function message() {
  return screen.getByTestId('undo-toast-message');
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/sets/set-1');
  const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
  setStoredToken(`h.${payload}.s`);
  single.mockClear();
  removed = null;
  failNext = false;
  vi.mocked(usePublicSet).mockReturnValue(query(SET));
  vi.mocked(useSetGaps).mockReturnValue(query(GAPS));
  vi.mocked(useUserSets).mockReturnValue(query([SET]));
  vi.mocked(usePatchSetCoins).mockReturnValue(idle());
  vi.mocked(useAddCoinsToSet).mockReturnValue(idle());
  vi.mocked(useRenameSet).mockReturnValue(idle());
  vi.mocked(useDeleteSet).mockReturnValue(idle());
  vi.mocked(useUpdateSetMinGrade).mockReturnValue(idle());
  vi.mocked(useBulkSetOwnership).mockReturnValue(idle());
  vi.mocked(useCollection).mockReturnValue(query([]));
  vi.mocked(useSaveCoinDetails).mockReturnValue(idle());
  vi.mocked(useSetOwnership).mockImplementation(((options: {
    onSettled?: (error: Error | null, vars: Vars, data?: unknown) => void;
  }) => ({
    mutate: (vars: Vars, callbacks?: { onSuccess?: (data: unknown, v: Vars) => void }) => {
      single(vars);
      if (failNext) {
        options.onSettled?.(new Error('nope'), vars);
        return;
      }
      const data = vars.owned
        ? {
            coinId: vars.coinId,
            owned: true,
            ownedAt: new Date('2026-12-23T00:00:00.000Z'),
            grade: null,
            quantity: 1,
            pricePaid: null,
            currency: null,
            note: null,
          }
        : { coinId: vars.coinId, owned: false, ownedAt: null, grade: null, removed };
      callbacks?.onSuccess?.(data, vars);
      options.onSettled?.(null, vars, data);
    },
    isPending: false,
    failedCoinIds: new Set<string>(),
  })) as never);
});

describe('set page toast', () => {
  it('after marking shows "{coin} owned" with Undo and Add details', async () => {
    await renderPage();

    toggle('coin-b');

    expect(message()).toHaveTextContent('Bravo owned');
    expect(screen.getByTestId('undo-toast-undo')).toHaveTextContent('Undo');
    expect(screen.getByTestId('undo-toast-secondary')).toHaveTextContent('Add details');
    fireEvent.click(screen.getByTestId('undo-toast-undo'));
    expect(single).toHaveBeenLastCalledWith(expect.objectContaining({ coinId: 'coin-b', owned: false }));
  });

  it('"Add details" opens the details form for that coin in a sheet', async () => {
    await renderPage();
    toggle('coin-b');
    expect(screen.queryByTestId('quick-add-details')).not.toBeInTheDocument();

    fireEvent.click(screen.getByTestId('undo-toast-secondary'));

    expect(screen.getByTestId('sheet-panel')).toHaveAccessibleName('Bravo');
    expect(screen.getByTestId('quick-add-details')).toBeInTheDocument();
    expect(screen.getByTestId('coin-details-copies')).toHaveValue('1');
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quick-add-details-back'));
    expect(screen.queryByTestId('sheet-panel')).not.toBeInTheDocument();
    expect(single).toHaveBeenCalledTimes(1);
  });

  it('after unmarking restores a grade on Undo, with no dialog and no Add details', async () => {
    removed = { grade: 'VF', quantity: 1, pricePaid: null, currency: null, note: null };
    await renderPage();

    toggle('coin-a');

    expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
    expect(message()).toHaveTextContent('Alpha marked as missing');
    expect(screen.queryByTestId('undo-toast-secondary')).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId('undo-toast-undo'));
    expect(single).toHaveBeenLastCalledWith(
      expect.objectContaining({ coinId: 'coin-a', owned: true, restore: { grade: 'VF' } }),
    );
  });

  it('still asks for a coin with details, then Undo restores all its values', async () => {
    removed = { grade: 'XF', quantity: 3, pricePaid: '5.00', currency: 'USD', note: 'from dad' };
    await renderPage();
    toggle('coin-c');
    expect(single).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('remove-details-confirm'));
    expect(message()).toHaveTextContent('Charlie marked as missing');
    fireEvent.click(screen.getByTestId('undo-toast-undo'));

    expect(single).toHaveBeenLastCalledWith(
      expect.objectContaining({
        coinId: 'coin-c',
        owned: true,
        restore: { grade: 'XF', quantity: 3, pricePaid: '5.00', currency: 'USD', note: 'from dad' },
      }),
    );
  });

  it('shows one toast at a time', async () => {
    await renderPage();

    toggle('coin-b');
    toggle('coin-a');

    expect(screen.getAllByTestId('undo-toast')).toHaveLength(1);
    expect(message()).toHaveTextContent('Alpha marked as missing');
  });

  it('shows no toast when the save fails', async () => {
    failNext = true;
    await renderPage();

    toggle('coin-b');

    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
  });

  it('also shows the toast in the list view', async () => {
    window.history.replaceState(null, '', '/sets/set-1?view=list');
    await renderPage();

    fireEvent.click(screen.getAllByTestId('status-toggle')[1]);

    expect(message()).toHaveTextContent('Bravo owned');
  });
});

describe('recent sets', () => {
  it('records the owner’s set once it has loaded', async () => {
    await renderPage();

    await waitFor(() => {
      expect(readRecentSets('user-1')).toEqual(['set-1']);
    });
  });

  it('records nothing for someone else’s set', async () => {
    vi.mocked(useUserSets).mockReturnValue(query([]));
    await renderPage();

    expect(readRecentSets('user-1')).toEqual([]);
  });
});
