/**
 * Tests for: the "One coin" tab (through QuickAddSheet): search states, add, +1, Undo, retry, details, recents
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → QuickAddOneCoin, QuickAddResultRow,
 *                  QuickAddDetails, QuickAddSetMissing
 * Covers criteria: #7, #8, #9, #10, #11, #12, #13, #14, #15, #16, #28, #33
 *
 * CONTRACT_GAP: none.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  NO_COIN_PHOTOS,
  coinTypeKey,
  getCoinName,
  type CollectionAdditionRequest,
  type CollectionAdditionResponse,
  type GapViewResponse,
  type QuickAddCoin,
  type QuickAddCoinType,
  type QuickAddSearchResponse,
  type UserSetListItem,
} from '@coin-collector/shared';
import { QuickAddSheet } from '@/components/quick-add/quick-add-sheet';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { setOwnership } from '@/lib/collection-api';
import { addCopies, getQuickAddTypes, searchQuickAdd, undoAddition } from '@/lib/quick-add-api';
import { recordRecentSet } from '@/lib/quick-add-recent-sets';
import { getSetGaps, getUserSets } from '@/lib/user-sets-api';

vi.mock('@/lib/quick-add-api', () => ({
  searchQuickAdd: vi.fn(),
  getQuickAddTypes: vi.fn(),
  getQuickAddTypeCoins: vi.fn(),
  addCopies: vi.fn(),
  undoAddition: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-sets-api')>()),
  getUserSets: vi.fn(),
  getSetGaps: vi.fn(),
}));

vi.mock('@/lib/collection-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/collection-api')>()),
  setOwnership: vi.fn(),
}));

const searchMock = vi.mocked(searchQuickAdd);
const typesMock = vi.mocked(getQuickAddTypes);
const addMock = vi.mocked(addCopies);
const undoMock = vi.mocked(undoAddition);
const userSetsMock = vi.mocked(getUserSets);
const gapsMock = vi.mocked(getSetGaps);
const setOwnershipMock = vi.mocked(setOwnership);

function coin(over: Partial<QuickAddCoin> & { id: string }): QuickAddCoin {
  return {
    ...NO_COIN_PHOTOS,
    country: 'USA',
    denomination: 'Dollar',
    name: 'Morgan Dollar',
    year: 1921,
    mintMark: 'D',
    variety: '',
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
    quantity: 0,
    ...over,
  };
}

const MORGAN_D = coin({ id: 'morgan-d' });
const PEACE = coin({ id: 'peace', name: 'Peace Dollar', mintMark: '' });
const OWNED = coin({ id: 'owned', mintMark: 'S', quantity: 2 });
const TITLE = getCoinName(MORGAN_D).title;

function results(over: Partial<QuickAddSearchResponse> = {}): QuickAddSearchResponse {
  const items = over.items ?? [MORGAN_D];
  return { total: items.length, items, year: null, sameYear: [], ...over };
}

function saved(request: CollectionAdditionRequest): CollectionAdditionResponse {
  return {
    id: request.id,
    replayed: false,
    items: request.items.map((item) => ({
      coinId: item.coinId,
      added: item.copies,
      wasOwned: false,
      quantity: item.copies,
      ownedAt: new Date('2026-12-23T00:00:00.000Z'),
      grade: null,
      pricePaid: null,
      currency: null,
      note: null,
    })),
  };
}

function type(name: string, ownedCount: number, totalCount: number): QuickAddCoinType {
  const ref = { country: 'USA', denomination: 'Dollar', name };
  return { ...ref, key: coinTypeKey(ref), ownedCount, totalCount, byDesign: false };
}

let client: QueryClient;
const onClose = vi.fn<() => void>();

function renderSheet() {
  return render(
    <QueryClientProvider client={client}>
      <QuickAddSheet onClose={onClose} />
    </QueryClientProvider>,
  );
}

function typeText(text: string) {
  fireEvent.change(screen.getByTestId('quick-add-search'), { target: { value: text } });
}

function rowFor(coinId: string): HTMLElement {
  const found = screen.getAllByTestId('quick-add-row').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!found) throw new Error(`no row for ${coinId}`);
  return found;
}

async function searchFor(text: string, coinId = 'morgan-d') {
  typeText(text);
  await waitFor(() => {
    expect(rowFor(coinId)).toBeInTheDocument();
  });
  return rowFor(coinId);
}

function footer() {
  return screen.getByTestId('quick-add-footer-count');
}

beforeEach(() => {
  localStorage.clear();
  onClose.mockClear();
  client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  searchMock.mockReset();
  searchMock.mockResolvedValue(results());
  typesMock.mockReset();
  typesMock.mockResolvedValue({ recent: [], types: [] });
  addMock.mockReset();
  addMock.mockImplementation((request) => Promise.resolve(saved(request)));
  undoMock.mockReset();
  undoMock.mockResolvedValue({ id: 'x', items: [] });
  userSetsMock.mockReset();
  userSetsMock.mockResolvedValue([]);
  gapsMock.mockReset();
  setOwnershipMock.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('search', () => {
  it('waits 250 ms after the last keystroke and searches the trimmed text once', async () => {
    vi.useFakeTimers();
    renderSheet();

    typeText('19');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    typeText(' 1921 D ');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(249);
    });
    expect(searchMock).not.toHaveBeenCalled();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2);
    });

    expect(searchMock).toHaveBeenCalledTimes(1);
    expect(searchMock).toHaveBeenCalledWith('1921 D');
  });

  it('never lets an older response replace a newer one', async () => {
    let finishOld: (value: QuickAddSearchResponse) => void = () => {};
    searchMock.mockImplementation((q) =>
      q === 'old'
        ? new Promise<QuickAddSearchResponse>((resolve) => {
            finishOld = resolve;
          })
        : Promise.resolve(results({ items: [PEACE] })),
    );
    renderSheet();

    typeText('old');
    await waitFor(() => {
      expect(searchMock).toHaveBeenCalledWith('old');
    });
    await searchFor('new', 'peace');
    await act(async () => {
      finishOld(results());
      await Promise.resolve();
    });

    expect(screen.getAllByTestId('quick-add-row').map((r) => r.getAttribute('data-coin-id'))).toEqual(['peace']);
  });

  it('shows skeletons, then the waking line after 3 seconds', async () => {
    vi.useFakeTimers();
    searchMock.mockReturnValue(new Promise<QuickAddSearchResponse>(() => {}));
    renderSheet();

    typeText('morgan');
    expect(screen.getByTestId('quick-add-results-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3500);
    });

    expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
  });

  it('shows "Couldn’t load this." and retries', async () => {
    searchMock.mockRejectedValueOnce(new ApiError(500, 'boom'));
    renderSheet();

    typeText('morgan');
    expect(await screen.findByTestId('quick-add-load-failed')).toHaveTextContent('Couldn’t load this.');
    fireEvent.click(screen.getByTestId('quick-add-load-retry'));

    await waitFor(() => {
      expect(rowFor('morgan-d')).toBeInTheDocument();
    });
  });

  it('shows a single hit as Best match with "More from" the typed year', async () => {
    searchMock.mockResolvedValue(results({ year: 1921, sameYear: [PEACE] }));
    renderSheet();

    await searchFor('1921 D');

    expect(within(screen.getByTestId('quick-add-best-match')).getAllByTestId('quick-add-row')).toHaveLength(1);
    expect(screen.getByTestId('quick-add-best-match')).toHaveTextContent('Best match');
    const more = screen.getByTestId('quick-add-more-from');
    expect(more).toHaveTextContent('More from 1921');
    expect(within(more).getByTestId('quick-add-row')).toHaveAttribute('data-coin-id', 'peace');
  });

  it('lists several hits under "{n} coins" with no best match, and narrows past 20', async () => {
    searchMock.mockResolvedValueOnce(results({ items: [MORGAN_D, PEACE] }));
    searchMock.mockResolvedValueOnce(results({ items: [MORGAN_D, PEACE], total: 45 }));
    renderSheet();

    await searchFor('dollar');
    expect(screen.getByTestId('quick-add-results-heading')).toHaveTextContent('2 coins');
    expect(screen.queryByTestId('quick-add-best-match')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-narrow')).not.toBeInTheDocument();

    await searchFor('dolla');
    await waitFor(() => {
      expect(screen.getByTestId('quick-add-narrow')).toHaveTextContent(
        'Showing 20 of 45. Add a year to narrow it down.',
      );
    });
    expect(screen.getByTestId('quick-add-results-heading')).toHaveTextContent('45 coins');
  });

  it('shows what is struck on the coin, the title and a pending badge', async () => {
    const pending = coin({ id: 'pending', mintMark: '', status: 'pending' });
    searchMock.mockResolvedValue(results({ items: [MORGAN_D, pending] }));
    renderSheet();

    const row = await searchFor('morgan');

    expect(within(row).getByTestId('quick-add-row-mark')).toHaveTextContent('1921');
    expect(within(row).getByTestId('quick-add-row-mark')).toHaveTextContent('D');
    expect(within(row).getByTestId('quick-add-row-title')).toHaveTextContent(TITLE);
    expect(within(row).getByTestId('quick-add-row-subtitle')).toHaveTextContent('USA');
    const other = rowFor('pending');
    expect(within(other).getByTestId('quick-add-row-mark')).toHaveTextContent('no mint mark');
    expect(within(other).getByTestId('quick-add-row-subtitle')).toHaveTextContent('Pending review');
    expect(within(other).getByTestId('quick-add-row-subtitle')).not.toHaveTextContent('USA');
    expect(within(other).getByTestId('quick-add-row-add')).toBeEnabled();
  });

  it('offers the catalog form and other coins of the year when nothing matches', async () => {
    searchMock.mockResolvedValue(results({ items: [], year: 1921, sameYear: [PEACE] }));
    renderSheet();

    typeText('1921 CC');

    expect(await screen.findByTestId('quick-add-no-match')).toHaveTextContent('No coin matches “1921 CC”');
    expect(screen.getByTestId('quick-add-other-from')).toHaveTextContent('Other coins from 1921');
    expect(rowFor('peace')).toBeInTheDocument();
    expect(screen.getByTestId('quick-add-no-match-catalog')).toHaveTextContent('Add this coin to the catalog');

    fireEvent.click(screen.getByTestId('quick-add-no-match-catalog'));
    expect(screen.getByTestId('quick-add-submit-coin')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quick-add-submit-back'));
    expect(screen.queryByTestId('quick-add-submit-coin')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-add-search')).toHaveValue('1921 CC');
  });

  it('leaves out "Other coins" when there are none', async () => {
    searchMock.mockResolvedValue(results({ items: [] }));
    renderSheet();

    typeText('1921 1922');

    expect(await screen.findByTestId('quick-add-no-match')).toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-other-from')).not.toBeInTheDocument();
  });
});

describe('adding one coin', () => {
  it('saves one copy on the first tap, shows Added at once and counts it', async () => {
    addMock.mockReturnValue(new Promise<CollectionAdditionResponse>(() => {}));
    renderSheet();
    const row = await searchFor('1921 D');
    const button = within(row).getByTestId('quick-add-row-add');
    expect(button).toHaveAccessibleName(`Add ${TITLE}`);
    expect(footer()).toHaveTextContent('Each coin is saved as you add it.');

    fireEvent.click(button);

    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-added')).toHaveTextContent('✓ Added');
    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-undo')).toHaveTextContent('Undo');
    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-details')).toHaveTextContent('Add details');
    expect(footer()).toHaveTextContent('1 coin added.');
    await waitFor(() => {
      expect(addMock).toHaveBeenCalledTimes(1);
    });
    expect(addMock.mock.calls[0][0].items).toEqual([{ coinId: 'morgan-d', copies: 1 }]);
    expect(addMock.mock.calls[0][0].id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(screen.queryByTestId('quick-add-details')).not.toBeInTheDocument();
  });

  it('selects the search text and counts each coin added', async () => {
    searchMock.mockResolvedValue(results({ items: [MORGAN_D, PEACE] }));
    renderSheet();
    await searchFor('dollar');

    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-add'));
    await waitFor(() => {
      const input = screen.getByTestId<HTMLInputElement>('quick-add-search');
      expect([input.selectionStart, input.selectionEnd]).toEqual([0, 6]);
    });
    fireEvent.click(within(rowFor('peace')).getByTestId('quick-add-row-add'));

    expect(footer()).toHaveTextContent('2 coins added.');
  });

  it('marks ownership data stale so pages underneath refresh', async () => {
    client.setQueryData(['collection', {}], []);
    client.setQueryData(['catalog', { page: 1 }], { items: [], page: 1, limit: 20, total: 0 });
    renderSheet();
    const row = await searchFor('1921 D');

    fireEvent.click(within(row).getByTestId('quick-add-row-add'));

    await waitFor(() => {
      expect(client.getQueryState(['collection', {}])).toMatchObject({ isInvalidated: true });
      expect(client.getQueryState(['catalog', { page: 1 }])).toMatchObject({ isInvalidated: true });
    });
  });

  it('keeps Added until the search text changes, without forgetting the count', async () => {
    renderSheet();
    const row = await searchFor('1921 D');
    fireEvent.click(within(row).getByTestId('quick-add-row-add'));

    await searchFor('morgan');

    await waitFor(() => {
      expect(screen.queryByTestId('quick-add-row-added')).not.toBeInTheDocument();
    });
    expect(footer()).toHaveTextContent('1 coin added.');
  });

  it('turns only the failed row red, does not count it and retries with the same id', async () => {
    searchMock.mockResolvedValue(results({ items: [MORGAN_D, PEACE] }));
    addMock.mockRejectedValueOnce(new TypeError('offline'));
    renderSheet();
    await searchFor('dollar');

    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-add'));
    await waitFor(() => {
      expect(rowFor('morgan-d')).toHaveAttribute('data-phase', 'failed');
    });
    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-error')).toHaveTextContent('Couldn’t save this coin');
    expect(rowFor('peace')).toHaveAttribute('data-phase', 'idle');
    expect(footer()).toHaveTextContent('Each coin is saved as you add it.');

    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-retry'));

    await waitFor(() => {
      expect(rowFor('morgan-d')).toHaveAttribute('data-phase', 'added');
    });
    expect(addMock).toHaveBeenCalledTimes(2);
    expect(addMock.mock.calls[1][0]).toEqual(addMock.mock.calls[0][0]);
    expect(footer()).toHaveTextContent('1 coin added.');
  });

  it('shows Owned and +1 for an owned coin', async () => {
    searchMock.mockResolvedValue(results({ items: [OWNED] }));
    renderSheet();
    const row = await searchFor('1921 S', 'owned');

    expect(within(row).getByTestId('quick-add-row-owned')).toHaveTextContent('✓ Owned');
    expect(within(row).queryByTestId('quick-add-row-add')).not.toBeInTheDocument();
    const plus = within(row).getByTestId('quick-add-row-plus-one');
    expect(plus).toHaveTextContent('+1');
    expect(plus).toHaveAccessibleName(`Add another copy of ${TITLE}`);

    fireEvent.click(plus);

    await waitFor(() => {
      expect(addMock).toHaveBeenCalledTimes(1);
    });
    expect(addMock.mock.calls[0][0].items).toEqual([{ coinId: 'owned', copies: 1 }]);
    expect(footer()).toHaveTextContent('1 coin added.');
  });

  it('disables +1 at 9999 copies', async () => {
    searchMock.mockResolvedValue(results({ items: [coin({ id: 'owned', quantity: 9999 })] }));
    renderSheet();
    const row = await searchFor('1921', 'owned');

    expect(within(row).getByTestId('quick-add-row-plus-one')).toBeDisabled();
  });

  it('after a 409 on +1 shows Owned with +1 disabled and does not count the tap', async () => {
    searchMock.mockResolvedValue(results({ items: [OWNED] }));
    addMock.mockRejectedValue(new ApiError(409, 'Copies limit reached'));
    renderSheet();
    const row = await searchFor('1921', 'owned');

    fireEvent.click(within(row).getByTestId('quick-add-row-plus-one'));

    await waitFor(() => {
      expect(within(rowFor('owned')).getByTestId('quick-add-row-plus-one')).toBeDisabled();
    });
    expect(within(rowFor('owned')).getByTestId('quick-add-row-owned')).toBeInTheDocument();
    expect(footer()).toHaveTextContent('Each coin is saved as you add it.');
  });
});

describe('Undo', () => {
  async function addThenWait() {
    renderSheet();
    const row = await searchFor('1921 D');
    fireEvent.click(within(row).getByTestId('quick-add-row-add'));
    await waitFor(() => {
      expect(addMock).toHaveBeenCalledTimes(1);
      expect(rowFor('morgan-d')).toHaveAttribute('data-phase', 'added');
    });
  }

  function pressUndo() {
    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-undo'));
  }

  it('takes back that addition and returns the row and count', async () => {
    await addThenWait();

    pressUndo();

    await waitFor(() => {
      expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-add')).toBeInTheDocument();
    });
    expect(undoMock).toHaveBeenCalledWith(addMock.mock.calls[0][0].id, false);
    expect(footer()).toHaveTextContent('Each coin is saved as you add it.');
  });

  it('asks before removing a coin with saved details', async () => {
    undoMock.mockRejectedValueOnce(new ApiError(409, 'Coin has saved details'));
    await addThenWait();

    pressUndo();

    const panel = await screen.findByTestId('quick-add-undo-remove-panel');
    expect(panel).toHaveTextContent(`Remove ${TITLE}?`);
    expect(panel).toHaveTextContent('The details you saved for this coin are deleted too.');
    fireEvent.click(screen.getByTestId('quick-add-undo-remove-confirm'));

    await waitFor(() => {
      expect(undoMock).toHaveBeenLastCalledWith(addMock.mock.calls[0][0].id, true);
      expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-add')).toBeInTheDocument();
    });
  });

  it('keeps the coin when the question is cancelled', async () => {
    undoMock.mockRejectedValueOnce(new ApiError(409, 'Coin has saved details'));
    await addThenWait();
    pressUndo();

    fireEvent.click(await screen.findByTestId('quick-add-undo-remove-cancel'));

    expect(undoMock).toHaveBeenCalledTimes(1);
    expect(rowFor('morgan-d')).toHaveAttribute('data-phase', 'added');
    expect(footer()).toHaveTextContent('1 coin added.');
  });

  it('keeps the added state and says so when Undo fails', async () => {
    undoMock.mockRejectedValue(new ApiError(500, 'boom'));
    await addThenWait();

    pressUndo();

    expect(await screen.findByTestId('quick-add-undo-failed')).toHaveTextContent('Couldn’t undo. Try again.');
    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-undo')).toBeInTheDocument();
    expect(footer()).toHaveTextContent('1 coin added.');
  });
});

describe('Add details', () => {
  async function openDetails() {
    renderSheet();
    const row = await searchFor('1921 D');
    fireEvent.click(within(row).getByTestId('quick-add-row-add'));
    await waitFor(() => {
      expect(rowFor('morgan-d')).toHaveAttribute('data-phase', 'added');
    });
    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-details'));
    await screen.findByTestId('quick-add-details');
  }

  it('shows the details form in the sheet and keeps the coin when left without saving', async () => {
    await openDetails();

    expect(screen.getByTestId('quick-add-details-hint')).toHaveTextContent(
      'Already saved to your collection. Everything here is optional.',
    );
    expect(screen.getByTestId('coin-details-form')).toBeInTheDocument();
    fireEvent.click(screen.getByTestId('quick-add-details-back'));

    expect(screen.queryByTestId('quick-add-details')).not.toBeInTheDocument();
    expect(setOwnershipMock).not.toHaveBeenCalled();
    expect(undoMock).not.toHaveBeenCalled();
    expect(footer()).toHaveTextContent('1 coin added.');
  });

  it('saves the typed details without counting the extra copies', async () => {
    setOwnershipMock.mockResolvedValue({
      coinId: 'morgan-d',
      owned: true,
      ownedAt: new Date('2026-12-23T00:00:00.000Z'),
      grade: null,
      quantity: 3,
      pricePaid: null,
      currency: null,
      note: null,
    });
    await openDetails();

    fireEvent.change(screen.getByTestId('coin-details-copies'), { target: { value: '3' } });
    const save = screen.getByTestId('quick-add-details-save');
    expect(save).toHaveTextContent('Save details');
    fireEvent.click(save);

    await waitFor(() => {
      expect(setOwnershipMock).toHaveBeenCalledWith('morgan-d', true, expect.objectContaining({ quantity: 3 }));
    });
    expect(footer()).toHaveTextContent('1 coin added.');
  });
});

describe('before typing', () => {
  it('shows recent coin types and puts a tapped name in the search field', async () => {
    const morgan = type('Morgan Dollar', 88, 142);
    typesMock.mockResolvedValue({ recent: [morgan], types: [morgan] });
    renderSheet();

    const button = await screen.findByTestId('quick-add-recent-type');
    expect(screen.getByTestId('quick-add-recent-types')).toHaveTextContent('Recent coin types');
    expect(button).toHaveTextContent('88 of 142 owned');
    expect(button).toHaveAttribute('data-type-key', morgan.key);
    expect(screen.queryByTestId('quick-add-hint')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quick-add-recent-sets')).not.toBeInTheDocument();
    fireEvent.click(button);

    expect(screen.getByTestId('quick-add-search')).toHaveValue('Morgan Dollar ');
    expect(screen.getByTestId('quick-add-search')).toHaveFocus();
  });

  it('shows the hint and the popular types when nothing is recent', async () => {
    typesMock.mockResolvedValue({
      recent: [],
      types: [type('Morgan Dollar', 0, 10), type('Peace Dollar', 0, 5), type('Jefferson Nickel', 0, 8)],
    });
    renderSheet();

    expect(await screen.findByTestId('quick-add-hint')).toHaveTextContent('Type what is on the coin');
    const popular = screen.getAllByTestId('quick-add-popular-type').map((el) => el.textContent);
    expect(popular).toHaveLength(2);
    expect(screen.getByTestId('quick-add-popular-types')).toHaveTextContent('Morgan Dollar');
    expect(screen.getByTestId('quick-add-popular-types')).not.toHaveTextContent('Peace Dollar');
    expect(screen.queryByTestId('quick-add-recent-types')).not.toBeInTheDocument();
  });

  it('shows the load failure when the types cannot be read', async () => {
    typesMock.mockRejectedValueOnce(new ApiError(500, 'boom'));
    renderSheet();

    expect(await screen.findByTestId('quick-add-load-failed')).toHaveTextContent('Couldn’t load this.');
    fireEvent.click(screen.getByTestId('quick-add-load-retry'));

    expect(await screen.findByTestId('quick-add-hint')).toBeInTheDocument();
  });
});

describe('recent sets', () => {
  function userSet(id: string, ownedCount: number, totalCount: number): UserSetListItem {
    return {
      id,
      userId: 'user-1',
      name: `Set ${id}`,
      clonedFromCanonicalId: null,
      clonedFromUserSetId: null,
      minGrade: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      ownedCount,
      totalCount,
      firstMissing: null,
    };
  }

  function gaps(ownedIds: string[]): GapViewResponse {
    const slots = [
      { id: 's2', position: 2, coin: PEACE },
      { id: 's1', position: 1, coin: MORGAN_D },
      { id: 's0', position: 0, coin: OWNED },
    ].map((s) => ({ ...s, owned: ownedIds.includes(s.coin.id), grade: null }));
    return {
      setId: 'set-a',
      ownedCount: ownedIds.length,
      totalCount: 3,
      completionPercent: 0,
      minGrade: null,
      slots,
    };
  }

  beforeEach(() => {
    const payload = btoa(JSON.stringify({ sub: 'user-1' })).replace(/=+$/, '');
    setStoredToken(`h.${payload}.s`);
    recordRecentSet('user-1', 'set-full');
    recordRecentSet('user-1', 'set-a');
    userSetsMock.mockResolvedValue([userSet('set-a', 1, 3), userSet('set-full', 2, 2)]);
  });

  it('lists an incomplete recent set and its missing coins in set order', async () => {
    gapsMock.mockResolvedValueOnce(gaps(['owned'])).mockResolvedValue(gaps(['owned', 'morgan-d']));
    renderSheet();

    const button = await screen.findByTestId('quick-add-recent-set');
    expect(screen.getAllByTestId('quick-add-recent-set')).toHaveLength(1);
    expect(button).toHaveAttribute('data-set-id', 'set-a');
    expect(button).toHaveTextContent('2 missing');
    expect(screen.queryByTestId('quick-add-hint')).not.toBeInTheDocument();
    fireEvent.click(button);

    await waitFor(() => {
      expect(screen.getAllByTestId('quick-add-row')).toHaveLength(2);
    });
    expect(screen.getAllByTestId('quick-add-row').map((r) => r.getAttribute('data-coin-id'))).toEqual([
      'morgan-d',
      'peace',
    ]);
    expect(screen.getByTestId('quick-add-set-missing-count')).toHaveTextContent('2 missing');

    fireEvent.click(within(rowFor('morgan-d')).getByTestId('quick-add-row-add'));

    await waitFor(() => {
      expect(screen.getByTestId('quick-add-set-missing-count')).toHaveTextContent('1 missing');
    });
    expect(within(rowFor('morgan-d')).getByTestId('quick-add-row-added')).toBeInTheDocument();
    expect(screen.getAllByTestId('quick-add-row')).toHaveLength(2);

    fireEvent.click(screen.getByTestId('quick-add-set-back'));
    expect(screen.queryByTestId('quick-add-set-missing')).not.toBeInTheDocument();
  });

  it('says so when nothing is missing', async () => {
    gapsMock.mockResolvedValue(gaps(['owned', 'morgan-d', 'peace']));
    renderSheet();

    fireEvent.click(await screen.findByTestId('quick-add-recent-set'));

    expect(await screen.findByTestId('quick-add-set-complete')).toHaveTextContent(
      'Nothing missing. This set is complete.',
    );
    expect(screen.queryByTestId('quick-add-row')).not.toBeInTheDocument();
  });

  it('works with the keyboard', async () => {
    const user = userEvent.setup();
    gapsMock.mockResolvedValue(gaps(['owned']));
    renderSheet();
    const button = await screen.findByTestId('quick-add-recent-set');

    button.focus();
    await user.keyboard('{Enter}');

    expect(await screen.findByTestId('quick-add-set-missing')).toBeInTheDocument();
  });
});
