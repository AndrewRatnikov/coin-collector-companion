/**
 * Tests for: the roll tab (through QuickAddSheet): type pick, grid, totals, save, failures, saved, Undo, discard
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract → QuickAddRoll, RollGrid, CoinTypeList
 * Covers criteria: #17, #18, #19, #20, #21, #22, #23, #24, #28, #33
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  NO_COIN_PHOTOS,
  coinTypeKey,
  type CollectionAdditionRequest,
  type CollectionAdditionResponse,
  type QuickAddCoin,
  type QuickAddCoinType,
} from '@coin-collector/shared';
import { QuickAddSheet } from '@/components/quick-add/quick-add-sheet';
import { ApiError } from '@/lib/api-client';
import {
  addCopies,
  getQuickAddTypeCoins,
  getQuickAddTypes,
  undoAddition,
} from '@/lib/quick-add-api';

vi.mock('@/lib/quick-add-api', () => ({
  searchQuickAdd: vi.fn(),
  getQuickAddTypes: vi.fn(),
  getQuickAddTypeCoins: vi.fn(),
  addCopies: vi.fn(),
  undoAddition: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/user-sets-api')>()),
  getUserSets: vi.fn(() => Promise.resolve([])),
}));

const typesMock = vi.mocked(getQuickAddTypes);
const coinsMock = vi.mocked(getQuickAddTypeCoins);
const addMock = vi.mocked(addCopies);
const undoMock = vi.mocked(undoAddition);

function coin(id: string, year: number, mintMark: string, quantity = 0, variety = ''): QuickAddCoin {
  return {
    ...NO_COIN_PHOTOS,
    id,
    country: 'USA',
    denomination: 'Cent',
    name: 'Lincoln Wheat Cent',
    year,
    mintMark,
    variety,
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
    quantity,
  };
}

function type(name: string, byDesign = false): QuickAddCoinType {
  const ref = { country: 'USA', denomination: 'Cent', name };
  return { ...ref, key: coinTypeKey(ref), ownedCount: 1, totalCount: 3, byDesign };
}

const WHEAT = type('Lincoln Wheat Cent');
const BUFFALO = type('Buffalo Nickel');
const COINS = [coin('p09', 1909, '', 1), coin('s09', 1909, 'S'), coin('p10', 1910, '')];

function saved(request: CollectionAdditionRequest): CollectionAdditionResponse {
  return {
    id: request.id,
    replayed: false,
    items: request.items.map((item) => ({
      coinId: item.coinId,
      added: item.copies,
      wasOwned: item.coinId === 'p09',
      quantity: item.copies,
      ownedAt: new Date('2026-12-23T00:00:00.000Z'),
      grade: null,
      pricePaid: null,
      currency: null,
      note: null,
    })),
  };
}

const onClose = vi.fn<() => void>();

function renderSheet() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <QuickAddSheet onClose={onClose} />
    </QueryClientProvider>,
  );
}

function option(key: string): HTMLElement {
  const found = within(screen.getByTestId('quick-add-type-all'))
    .getAllByTestId('quick-add-type-option')
    .find((el) => el.getAttribute('data-type-key') === key);
  if (!found) throw new Error(`no option ${key}`);
  return found;
}

function cell(coinId: string): HTMLElement {
  const found = screen.getAllByTestId('roll-grid-cell').find((el) => el.getAttribute('data-coin-id') === coinId);
  if (!found) throw new Error(`no cell ${coinId}`);
  return found;
}

function tap(coinId: string, times = 1) {
  for (let i = 0; i < times; i += 1) fireEvent.click(cell(coinId));
}

function saveButton() {
  return screen.getByTestId('quick-add-roll-save');
}

async function openPicker() {
  renderSheet();
  fireEvent.click(screen.getByTestId('quick-add-tab-roll'));
  await screen.findByTestId('quick-add-type-all');
}

async function openGrid(key = WHEAT.key) {
  await openPicker();
  fireEvent.click(option(key));
  await screen.findByTestId('roll-grid');
}

beforeEach(() => {
  localStorage.clear();
  onClose.mockClear();
  typesMock.mockReset();
  typesMock.mockResolvedValue({ recent: [], types: [BUFFALO, WHEAT] });
  coinsMock.mockReset();
  coinsMock.mockResolvedValue({ type: WHEAT, coins: COINS });
  addMock.mockReset();
  addMock.mockImplementation((request) => Promise.resolve(saved(request)));
  undoMock.mockReset();
  undoMock.mockResolvedValue({ id: 'x', items: [] });
});

describe('picking a coin type', () => {
  it('lists all types with their counts and leaves out an empty recent group', async () => {
    await openPicker();

    expect(screen.queryByTestId('quick-add-type-recent')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-add-type-all')).toHaveTextContent('All coin types');
    expect(within(option(WHEAT.key)).getByTestId('quick-add-type-option-count')).toHaveTextContent('1 of 3 owned');
  });

  it('shows recent types in their own group', async () => {
    typesMock.mockResolvedValue({ recent: [WHEAT], types: [BUFFALO, WHEAT] });
    await openPicker();

    expect(screen.getByTestId('quick-add-type-recent')).toHaveTextContent('Recent coin types');
    expect(screen.getByTestId('quick-add-type-recent')).toHaveTextContent('Lincoln Wheat Cent');
  });

  it('filters by the start of a word and says when nothing matches', async () => {
    await openPicker();
    const field = screen.getByTestId('quick-add-type-search');

    fireEvent.change(field, { target: { value: 'whe' } });
    expect(screen.getAllByTestId('quick-add-type-option')).toHaveLength(1);
    expect(screen.getByTestId('quick-add-type-option')).toHaveAttribute('data-type-key', WHEAT.key);

    fireEvent.change(field, { target: { value: 'heat' } });
    expect(screen.queryByTestId('quick-add-type-option')).not.toBeInTheDocument();
    expect(screen.getByTestId('quick-add-type-no-match')).toHaveTextContent('No coin type matches “heat”');
  });

  it('shows a skeleton while the coins load, and the failure line when they cannot', async () => {
    let fail: (error: Error) => void = () => {};
    coinsMock.mockReturnValueOnce(
      new Promise((_resolve, reject) => {
        fail = reject;
      }),
    );
    await openPicker();
    fireEvent.click(option(WHEAT.key));

    expect(screen.getByTestId('quick-add-roll-loading')).toBeInTheDocument();
    await act(async () => {
      fail(new ApiError(500, 'boom'));
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(screen.getByTestId('quick-add-roll')).toHaveTextContent('Couldn’t load this.');
    });
    expect(screen.queryByTestId('roll-grid')).not.toBeInTheDocument();
  });
});

describe('the grid', () => {
  it('has a row per year, a column per mint mark and a dash where no coin exists', async () => {
    await openGrid();

    expect(coinsMock).toHaveBeenCalledWith(
      expect.objectContaining({ country: 'USA', denomination: 'Cent', name: 'Lincoln Wheat Cent' }),
    );
    expect(screen.getByTestId('quick-add-roll-hint')).toHaveTextContent(
      'Tap a date once for each coin in your pile.',
    );
    expect(screen.getAllByTestId('roll-grid-column').map((el) => el.getAttribute('data-mint-mark'))).toEqual(['', 'S']);
    expect(screen.getAllByTestId('roll-grid-column')[0]).toHaveTextContent('No mark');
    expect(screen.getByTestId('roll-grid')).toHaveTextContent('Year');
    expect(screen.getAllByTestId('roll-grid-row').map((el) => el.getAttribute('data-year'))).toEqual(['1909', '1910']);
    expect(screen.getAllByTestId('roll-grid-cell')).toHaveLength(3);
    expect(screen.getAllByTestId('roll-grid-cell-none')).toHaveLength(1);
    expect(screen.getByTestId('roll-grid-cell-none')).toHaveTextContent('–');
    expect(within(cell('p09')).getByTestId('roll-grid-cell-have')).toHaveTextContent('have 1');
    expect(within(cell('s09')).queryByTestId('roll-grid-cell-have')).not.toBeInTheDocument();
  });

  it('uses design rows and wording when every coin has a variety', async () => {
    coinsMock.mockResolvedValue({
      type: type('Lincoln Wheat Cent', true),
      coins: [coin('de', 1999, 'P', 0, 'Delaware'), coin('ga', 1999, 'P', 0, 'Georgia')],
    });
    await openGrid();

    expect(screen.getByTestId('quick-add-roll-hint')).toHaveTextContent(
      'Tap a design once for each coin in your pile.',
    );
    expect(screen.getByTestId('roll-grid')).toHaveTextContent('Design');
    expect(screen.getAllByTestId('roll-grid-row-label')[0]).toHaveTextContent('Delaware');

    tap('de');
    fireEvent.click(saveButton());

    expect(await screen.findByTestId('quick-add-roll-saved-summary')).toHaveTextContent(
      'Lincoln Wheat Cent · 1 design, 1 new to you',
    );
  });

  it('adds one per tap, totals on Save and shows what you will have', async () => {
    await openGrid();
    expect(saveButton()).toBeDisabled();

    tap('p09');
    expect(saveButton()).toBeEnabled();
    expect(saveButton()).toHaveTextContent('Save 1 coin');
    tap('p09');
    tap('s09');

    expect(cell('p09')).toHaveAttribute('data-count', '2');
    expect(within(cell('p09')).getByTestId('roll-grid-cell-count')).toHaveTextContent('+2');
    expect(saveButton()).toHaveTextContent('Save 3 coins');
    expect(screen.getByTestId('roll-grid-bar-will-have')).toHaveTextContent('You have 0, will have 1');
    tap('p09');
    expect(screen.getByTestId('roll-grid-bar-will-have')).toHaveTextContent('You have 1, will have 4');
  });

  it('lowers and types a number in the bar, with 0 or empty clearing the cell', async () => {
    await openGrid();
    tap('s09', 2);
    const input = screen.getByTestId('roll-grid-bar-input');

    fireEvent.click(screen.getByTestId('roll-grid-bar-minus'));
    expect(cell('s09')).toHaveAttribute('data-count', '1');
    fireEvent.click(screen.getByTestId('roll-grid-bar-plus'));
    expect(cell('s09')).toHaveAttribute('data-count', '2');
    fireEvent.change(input, { target: { value: '31' } });
    expect(cell('s09')).toHaveAttribute('data-count', '31');
    expect(saveButton()).toHaveTextContent('Save 31 coins');
    fireEvent.change(input, { target: { value: '0' } });
    expect(cell('s09')).toHaveAttribute('data-count', '0');
    expect(saveButton()).toBeDisabled();
  });

  it('stops a cell where owned plus added reaches 9999', async () => {
    coinsMock.mockResolvedValue({ type: WHEAT, coins: [coin('p09', 1909, '', 9998)] });
    await openGrid();

    tap('p09', 3);

    expect(cell('p09')).toHaveAttribute('data-count', '1');
    fireEvent.change(screen.getByTestId('roll-grid-bar-input'), { target: { value: '500' } });
    expect(cell('p09')).toHaveAttribute('data-count', '1');
  });

  it('"Go to year" only scrolls to that year', async () => {
    const scrolled: Element[] = [];
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
      scrolled.push(this);
    };
    await openGrid();
    tap('s09');

    fireEvent.change(screen.getByTestId('quick-add-roll-go-to-year'), { target: { value: '1910' } });

    expect(scrolled).toHaveLength(1);
    expect(scrolled[0].closest('[data-year]')).toHaveAttribute('data-year', '1910');
    expect(cell('s09')).toHaveAttribute('data-count', '1');
  });
});

describe('saving', () => {
  it('sends one request with the typed quantities and shows the saved screen', async () => {
    await openGrid();
    tap('p09', 2);
    tap('s09');

    fireEvent.click(saveButton());

    expect(await screen.findByTestId('quick-add-roll-saved')).toBeInTheDocument();
    expect(addMock).toHaveBeenCalledTimes(1);
    expect(addMock.mock.calls[0][0].items).toEqual([
      { coinId: 'p09', copies: 2 },
      { coinId: 's09', copies: 1 },
    ]);
    expect(screen.getByTestId('quick-add-roll-saved-count')).toHaveTextContent('3 coins added');
    expect(screen.getByTestId('quick-add-roll-saved-summary')).toHaveTextContent(
      'Lincoln Wheat Cent · 2 dates, 1 new to you',
    );
  });

  it('cannot be changed or closed while saving', async () => {
    addMock.mockReturnValue(new Promise<CollectionAdditionResponse>(() => {}));
    await openGrid();
    tap('p09');

    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(saveButton()).toHaveTextContent('Saving…');
    });
    expect(saveButton()).toBeDisabled();
    expect(screen.getByTestId('sheet-close')).toBeDisabled();
    expect(screen.getByTestId('quick-add-tab-one')).toBeDisabled();
    tap('p09');
    expect(cell('p09')).toHaveAttribute('data-count', '1');
    fireEvent.keyDown(document, { key: 'Escape' });
    fireEvent.click(screen.getByTestId('sheet-overlay'));
    expect(onClose).not.toHaveBeenCalled();
  });

  it.each([
    ['a lost connection', new TypeError('Failed to fetch')],
    ['a server error', new ApiError(502, 'Bad gateway')],
  ])('locks the numbers after %s and Try again resends the identical roll', async (_label, error) => {
    addMock.mockRejectedValueOnce(error);
    await openGrid();
    tap('p09', 2);
    fireEvent.click(saveButton());

    expect(await screen.findByTestId('quick-add-roll-failed')).toHaveTextContent(
      'Couldn’t save. Your numbers are still here. Check your connection and try again.',
    );
    expect(saveButton()).toHaveTextContent('Try again');
    tap('p09');
    tap('s09');
    fireEvent.click(screen.getByTestId('roll-grid-bar-plus'));
    fireEvent.click(screen.getByTestId('roll-grid-bar-minus'));
    fireEvent.change(screen.getByTestId('roll-grid-bar-input'), { target: { value: '9' } });
    expect(cell('p09')).toHaveAttribute('data-count', '2');
    expect(cell('s09')).toHaveAttribute('data-count', '0');

    fireEvent.click(saveButton());

    expect(await screen.findByTestId('quick-add-roll-saved')).toBeInTheDocument();
    expect(addMock).toHaveBeenCalledTimes(2);
    expect(addMock.mock.calls[1][0]).toEqual(addMock.mock.calls[0][0]);
  });

  it('after a 409 reloads, lowers the numbers, and saves next time as a new addition', async () => {
    addMock.mockRejectedValueOnce(new ApiError(409, 'Copies limit reached'));
    coinsMock.mockResolvedValueOnce({ type: WHEAT, coins: COINS });
    coinsMock.mockResolvedValue({ type: WHEAT, coins: [coin('p09', 1909, '', 9998), COINS[1], COINS[2]] });
    await openGrid();
    tap('p09', 3);

    fireEvent.click(saveButton());

    expect(await screen.findByTestId('quick-add-roll-capped')).toHaveTextContent(
      'Nothing was saved: a coin would go past 9,999 copies.',
    );
    await waitFor(() => {
      expect(cell('p09')).toHaveAttribute('data-count', '1');
    });
    tap('s09');
    expect(cell('s09')).toHaveAttribute('data-count', '1');
    fireEvent.click(saveButton());

    await waitFor(() => {
      expect(addMock).toHaveBeenCalledTimes(2);
    });
    expect(addMock.mock.calls[1][0].id).not.toBe(addMock.mock.calls[0][0].id);
    expect(addMock.mock.calls[1][0].items).toEqual([
      { coinId: 'p09', copies: 1 },
      { coinId: 's09', copies: 1 },
    ]);
  });
});

describe('after saving', () => {
  async function saveTwo() {
    await openGrid();
    tap('p09', 2);
    fireEvent.click(saveButton());
    await screen.findByTestId('quick-add-roll-saved');
  }

  it('Undo takes the addition back and returns to the filled grid', async () => {
    await saveTwo();

    fireEvent.click(screen.getByTestId('quick-add-roll-undo'));

    await screen.findByTestId('roll-grid');
    expect(undoMock).toHaveBeenCalledWith(addMock.mock.calls[0][0].id, true);
    expect(cell('p09')).toHaveAttribute('data-count', '2');
    fireEvent.click(saveButton());
    await waitFor(() => {
      expect(addMock).toHaveBeenCalledTimes(2);
    });
    expect(addMock.mock.calls[1][0].id).not.toBe(addMock.mock.calls[0][0].id);
  });

  it('stays on the saved screen when Undo fails', async () => {
    undoMock.mockRejectedValue(new ApiError(500, 'boom'));
    await saveTwo();

    fireEvent.click(screen.getByTestId('quick-add-roll-undo'));

    expect(await screen.findByTestId('quick-add-roll-undo-failed')).toHaveTextContent('Couldn’t undo. Try again.');
    expect(screen.getByTestId('quick-add-roll-saved')).toBeInTheDocument();
  });

  it('"Add another roll" goes back to the picker with no numbers', async () => {
    await saveTwo();

    fireEvent.click(screen.getByTestId('quick-add-roll-another'));
    await screen.findByTestId('quick-add-type-all');
    fireEvent.click(option(WHEAT.key));
    await screen.findByTestId('roll-grid');

    expect(cell('p09')).toHaveAttribute('data-count', '0');
    expect(saveButton()).toBeDisabled();
  });

  it('"Done" closes without asking', async () => {
    await saveTwo();

    fireEvent.click(screen.getByTestId('quick-add-roll-done'));

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('quick-add-discard-panel')).not.toBeInTheDocument();
  });
});

describe('leaving with unsaved numbers', () => {
  const LEAVES: [string, () => void][] = [
    ['the close button', () => fireEvent.click(screen.getByTestId('sheet-close'))],
    ['the scrim', () => fireEvent.click(screen.getByTestId('sheet-overlay'))],
    ['Escape', () => fireEvent.keyDown(document, { key: 'Escape' })],
  ];

  it.each(LEAVES)('asks on %s, and closes only when confirmed', async (_label, leave) => {
    await openGrid();
    tap('p09', 3);

    leave();

    const panel = screen.getByTestId('quick-add-discard-panel');
    expect(panel).toHaveTextContent('Discard 3 coins?');
    expect(panel).toHaveTextContent('You haven’t saved this roll yet.');
    expect(screen.getByTestId('quick-add-discard-cancel')).toHaveTextContent('Keep editing');
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('quick-add-discard-confirm'));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('keeps the numbers on "Keep editing"', async () => {
    await openGrid();
    tap('p09');
    fireEvent.click(screen.getByTestId('quick-add-tab-one'));
    expect(screen.getByTestId('quick-add-discard-panel')).toHaveTextContent('Discard 1 coin?');

    fireEvent.click(screen.getByTestId('quick-add-discard-cancel'));

    expect(screen.queryByTestId('quick-add-discard-panel')).not.toBeInTheDocument();
    expect(cell('p09')).toHaveAttribute('data-count', '1');
  });

  it('switches to "One coin" once confirmed', async () => {
    await openGrid();
    tap('p09');
    fireEvent.click(screen.getByTestId('quick-add-tab-one'));

    fireEvent.click(screen.getByTestId('quick-add-discard-confirm'));

    expect(screen.getByTestId('quick-add-search')).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('asks before changing coin type, and not when nothing is entered', async () => {
    await openGrid();
    fireEvent.click(screen.getByTestId('quick-add-roll-change-type'));
    expect(screen.queryByTestId('quick-add-discard-panel')).not.toBeInTheDocument();
    fireEvent.click(option(WHEAT.key));
    await screen.findByTestId('roll-grid');
    tap('p10');

    fireEvent.click(screen.getByTestId('quick-add-roll-change-type'));
    fireEvent.click(screen.getByTestId('quick-add-discard-confirm'));

    expect(screen.getByTestId('quick-add-type-all')).toBeInTheDocument();
  });
});
