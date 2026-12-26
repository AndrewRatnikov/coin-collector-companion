/**
 * Tests for: mark mode on /want-list
 * Contract source: runs/run_20261226_165951/plan.md § Approach 5; Interface Contract → use-mark-coins,
 *                   WantListTable, WaitingMarks, Pages, Copy
 * Covers criteria: #1, #2, #3, #4, #6, #7, #9, #10, #11, #20, #25 (from prd.md)
 *
 * The queue and the sender are real; the list query and the PATCH call are mocked.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import WantListPage from '@/app/want-list/page';
import { setStoredToken } from '@/lib/auth-token';
import { setOwnershipBulk } from '@/lib/collection-api';
import { useWantList } from '@/lib/hooks/use-user-sets';
import { downloadWantListCsv } from '@/lib/missing-list';
import { closeOpenMarks, readMarks } from '@/lib/pending-owned';
import { sendPendingOwned } from '@/lib/pending-owned-send';

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useWantList: vi.fn() }));
vi.mock('@/lib/collection-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/collection-api')>()),
  setOwnershipBulk: vi.fn(),
}));
vi.mock('@/lib/missing-list', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/missing-list')>()),
  downloadWantListCsv: vi.fn(),
}));

const useWantListMock = vi.mocked(useWantList);
const bulkMock = vi.mocked(setOwnershipBulk);
const csvMock = vi.mocked(downloadWantListCsv);

const BASE_COIN = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: '',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const D1914 = { ...BASE_COIN, id: 'coin-1914d', year: 1914, mintMark: 'D', isKeyDate: true };
const P1909 = { ...BASE_COIN, id: 'coin-1909', year: 1909 };
const UA = {
  ...BASE_COIN,
  id: 'coin-ua',
  country: 'Ukraine',
  denomination: '5 Kopiyok',
  year: 2011,
  variety: 'Series One: Donetsk Oblast',
};
const UP = { ...BASE_COIN, id: 'coin-up', year: 1920, mintMark: 'D' };

const SETS = [{ id: 'set-a', name: 'Wheat Cents' }];
const MISSING = [D1914, P1909, UA].map((coin) => ({ coin, sets: SETS }));
const UPGRADES = [{ coin: UP, sets: SETS, grade: 'F', targetGrade: 'VF' }];
const DATA = { setCount: 1, missing: MISSING, upgrades: UPGRADES };

const LABEL_D = 'USA · 1 Cent · 1914-D';
const LABEL_P = 'USA · 1 Cent · 1909';
const KEY_D = 'ccc-pending-owned:user-1:coin-1914d';

function tokenFor(accountId: string) {
  const payload = btoa(JSON.stringify({ sub: accountId })).replace(/=+$/, '');
  return `h.${payload}.s`;
}

function queryResult(overrides: Record<string, unknown>) {
  return { data: undefined, isLoading: false, isError: false, refetch: vi.fn(), ...overrides } as never;
}

function show(data: unknown) {
  useWantListMock.mockReturnValue(queryResult({ data }));
}

async function flush() {
  await act(async () => {});
}

async function renderPage() {
  const view = render(<WantListPage />);
  await screen.findByTestId('want-list-title');
  return view;
}

async function renderMarking() {
  const view = await renderPage();
  fireEvent.click(screen.getByTestId('want-list-mark-coins'));
  return view;
}

const buttons = () => screen.queryAllByTestId('want-list-mark-button');
const buttonIds = () => buttons().map((button) => button.getAttribute('data-coin-id'));
const button = (coinId: string) => {
  const found = buttons().find((item) => item.getAttribute('data-coin-id') === coinId);
  if (!found) throw new Error(`no button for ${coinId}`);
  return found;
};
const tap = (coinId: string) => fireEvent.click(button(coinId));
const sent = () => bulkMock.mock.calls.map(([coinIds]) => coinIds);

beforeEach(() => {
  localStorage.clear();
  setStoredToken(tokenFor('user-1'));
  useWantListMock.mockReset();
  show(DATA);
  bulkMock.mockReset();
  bulkMock.mockResolvedValue({} as never);
  csvMock.mockClear();
});

afterEach(async () => {
  cleanup();
  await flush();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the Mark coins button', () => {
  it('shows with a missing coin, and the list is still compact text', async () => {
    await renderPage();

    expect(screen.getByTestId('want-list-mark-coins')).toHaveTextContent('Mark coins');
    expect(buttons()).toHaveLength(0);
    expect(screen.queryByTestId('want-list-mints-print')).not.toBeInTheDocument();
  });

  it.each([
    ['nothing missing', { data: { setCount: 1, missing: [], upgrades: [] } }, 'want-list-nothing'],
    ['only upgrades', { data: { setCount: 1, missing: [], upgrades: UPGRADES } }, 'want-list-missing-none'],
    ['no sets', { data: { setCount: 0, missing: [], upgrades: [] } }, 'want-list-no-sets'],
    ['loading', { isLoading: true }, 'want-list-loading'],
    ['an error', { isError: true, error: new Error('x') }, 'want-list-error'],
    ['a list that is not saved', { isError: true, error: new TypeError('x') }, 'saved-list-missing'],
  ])('is absent with %s, while the waiting line still shows', async (_name, result, ready) => {
    localStorage.setItem(
      'ccc-pending-owned:user-1:elsewhere',
      JSON.stringify({ v: 1, coinId: 'elsewhere', label: 'x', markedAt: 1, heldBy: null, sentAt: null }),
    );
    useWantListMock.mockReturnValue(queryResult(result));

    await renderPage();

    expect(screen.getByTestId(ready)).toBeInTheDocument();
    expect(screen.queryByTestId('want-list-mark-coins')).not.toBeInTheDocument();
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');
  });

  it('turns every missing mint into a button and leaves upgrades alone', async () => {
    await renderPage();
    const upgradeBefore = screen.getByTestId('want-list-section-upgrade').innerHTML;

    fireEvent.click(screen.getByTestId('want-list-mark-coins'));

    expect(buttonIds()).toEqual(['coin-1914d', 'coin-1909', 'coin-ua']);
    expect(buttons().map((item) => item.textContent)).toEqual(['D ★', '(plain)', 'Donetsk Oblast']);
    expect(button('coin-1914d')).toHaveAccessibleName(`Mark ${LABEL_D} as owned`);
    expect(button('coin-ua')).toHaveAccessibleName('Mark Ukraine · 5 Kopiyok · 2011 · Donetsk Oblast as owned');
    for (const item of buttons()) {
      expect(item.tagName).toBe('BUTTON');
      expect(item).toHaveAttribute('type', 'button');
      expect(item).toHaveClass('min-h-11', 'min-w-11');
    }
    const print = screen.getAllByTestId('want-list-mints-print');
    expect(print.map((item) => item.textContent)).toEqual(['D ★', '(plain)', 'Donetsk Oblast']);
    for (const item of print) expect(item).toHaveClass('hidden', 'print:inline');
    expect(screen.getByTestId('want-list-section-upgrade').innerHTML).toBe(upgradeBefore);
    expect(screen.getByTestId('want-list-print-button')).toBeInTheDocument();
    expect(screen.getByTestId('want-list-csv-button')).toBeInTheDocument();
  });

  it('becomes Done on the same element and returns to text', async () => {
    await renderPage();
    const toggle = screen.getByTestId('want-list-mark-coins');

    fireEvent.click(toggle);
    expect(screen.getByTestId('want-list-mark-done')).toBe(toggle);
    expect(toggle).toHaveTextContent('Done');

    fireEvent.click(toggle);
    expect(screen.getByTestId('want-list-mark-coins')).toBe(toggle);
    expect(buttons()).toHaveLength(0);
  });

  it('forgets mark mode after the page is left', async () => {
    const view = await renderMarking();
    view.unmount();

    await renderPage();

    expect(buttons()).toHaveLength(0);
    expect(screen.getByTestId('want-list-mark-coins')).toBeInTheDocument();
  });
});

describe('tapping a coin', () => {
  it('writes the mark, removes the coin, updates counts and shows the undo toast', async () => {
    await renderMarking();
    expect(screen.getAllByTestId('want-list-sets-coin').some((item) => item.textContent?.includes('1914-D'))).toBe(true);
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();

    tap('coin-1914d');

    expect(JSON.parse(localStorage.getItem(KEY_D) ?? 'null')).toMatchObject({ coinId: 'coin-1914d', label: LABEL_D });
    expect(buttonIds()).toEqual(['coin-1909', 'coin-ua']);
    expect(screen.getByTestId('want-list-missing-count')).toHaveTextContent(/^2$/);
    expect(screen.getByTestId('want-list-section-missing-count')).toHaveTextContent(/^2$/);
    expect(screen.getAllByTestId('want-list-sets-coin').some((item) => item.textContent?.includes('1914-D'))).toBe(false);
    expect(screen.getByTestId('undo-toast-message')).toHaveTextContent(`Marked ${LABEL_D} as owned.`);
    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('1 coin waiting to be saved');

    fireEvent.click(screen.getByTestId('want-list-csv-button'));
    expect(csvMock.mock.calls[0]?.[0].missing.map((want) => want.coin.id)).toEqual(['coin-1909', 'coin-ua']);
    expect(bulkMock).not.toHaveBeenCalled();
  });

  it('counts two waiting coins', async () => {
    bulkMock.mockRejectedValue(new TypeError('Failed to fetch'));
    await renderMarking();

    tap('coin-1914d');
    tap('coin-1909');
    await flush();

    expect(screen.getByTestId('waiting-marks')).toHaveTextContent('2 coins waiting to be saved');
    expect(screen.getByTestId('undo-toast-message')).toHaveTextContent(`Marked ${LABEL_P} as owned.`);
  });

  it('moves focus to the next coin, then the previous one, then Done', async () => {
    await renderMarking();

    tap('coin-1914d');
    expect(button('coin-1909')).toHaveFocus();

    tap('coin-ua');
    expect(button('coin-1909')).toHaveFocus();

    tap('coin-1909');
    expect(screen.getByTestId('want-list-mark-done')).toHaveFocus();
    expect(screen.getByTestId('want-list-missing-none')).toBeInTheDocument();
  });

  it('keeps Done after the last coin when nothing else is wanted', async () => {
    show({ setCount: 1, missing: MISSING.slice(0, 1), upgrades: [] });
    await renderMarking();

    tap('coin-1914d');

    expect(screen.getByTestId('want-list-nothing')).toBeInTheDocument();
    expect(screen.getByTestId('want-list-mark-done')).toHaveFocus();
    expect(screen.queryByTestId('want-list-csv-button')).not.toBeInTheDocument();
  });

  it('works from the keyboard', async () => {
    const user = userEvent.setup();
    await renderMarking();

    button('coin-1909').focus();
    await user.keyboard('{Enter}');

    expect(buttonIds()).toEqual(['coin-1914d', 'coin-ua']);
  });
});

describe('a mark that cannot be kept', () => {
  it('keeps the coin, shows an error in its row and sends nothing', async () => {
    await renderMarking();
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });

    tap('coin-1914d');
    await flush();

    expect(buttonIds()).toEqual(['coin-1914d', 'coin-1909', 'coin-ua']);
    const error = screen.getByTestId('want-list-mark-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent(`Couldn’t mark ${LABEL_D}. It can’t be saved on this device.`);
    expect(within(screen.getAllByTestId('want-list-row')[0] as HTMLElement).getByTestId('want-list-mark-error')).toBe(error);
    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
    expect(bulkMock).not.toHaveBeenCalled();

    setItem.mockRestore();
    tap('coin-1909');
    expect(screen.queryByTestId('want-list-mark-error')).not.toBeInTheDocument();
  });

  it('fails when another account signed in after the page opened', async () => {
    await renderMarking();
    setStoredToken(tokenFor('user-2'));

    tap('coin-1914d');

    expect(screen.getByTestId('want-list-mark-error')).toBeInTheDocument();
    expect(localStorage.getItem(KEY_D)).toBeNull();
    expect(localStorage.getItem('ccc-pending-owned:user-2:coin-1914d')).toBeNull();
  });
});

describe('the undo toast', () => {
  it('returns the coin and sends nothing on Undo', async () => {
    await renderMarking();
    tap('coin-1914d');

    fireEvent.click(screen.getByTestId('undo-toast-undo'));
    await flush();

    expect(localStorage.getItem(KEY_D)).toBeNull();
    expect(buttonIds()).toEqual(['coin-1914d', 'coin-1909', 'coin-ua']);
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
    expect(bulkMock).not.toHaveBeenCalled();
  });

  it('does not send while it is open, and sends when dismissed', async () => {
    await renderMarking();
    tap('coin-1914d');

    await act(async () => {
      await sendPendingOwned();
    });
    expect(bulkMock).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('undo-toast-dismiss'));
    await flush();

    expect(bulkMock.mock.calls).toEqual([[['coin-1914d'], true]]);
    expect(screen.queryByTestId('waiting-marks')).not.toBeInTheDocument();
    expect(buttonIds()).toEqual(['coin-1909', 'coin-ua']);
  });

  it('sends when its timer ends', async () => {
    await renderMarking();
    vi.useFakeTimers();
    tap('coin-1914d');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(7900);
    });
    expect(bulkMock).not.toHaveBeenCalled();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(200);
    });
    expect(sent()).toEqual([['coin-1914d']]);
  });

  it('releases the previous mark when the next tap replaces it, holding only the new one', async () => {
    await renderMarking();
    tap('coin-1914d');

    tap('coin-1909');
    await flush();

    expect(sent()).toEqual([['coin-1914d']]);
    expect(readMarks('user-1').find((item) => item.coinId === 'coin-1909')?.sentAt).toBeNull();

    fireEvent.click(screen.getByTestId('undo-toast-undo'));
    expect(buttonIds()).toContain('coin-1909');
    expect(buttonIds()).not.toContain('coin-1914d');
  });

  it('releases the mark and sends when the page is left', async () => {
    const view = await renderMarking();
    tap('coin-1914d');

    view.unmount();
    await flush();

    expect(sent()).toEqual([['coin-1914d']]);
  });

  it('on pagehide closes the toast and releases the mark without sending', async () => {
    await renderMarking();
    tap('coin-1914d');

    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    await flush();

    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect(readMarks('user-1')).toMatchObject([{ coinId: 'coin-1914d', heldBy: null, sentAt: null }]);
    expect(bulkMock).not.toHaveBeenCalled();
  });

  it('keeps the toast and the hold when the app is only hidden', async () => {
    await renderMarking();
    tap('coin-1914d');

    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await flush();

    expect(screen.getByTestId('undo-toast')).toBeInTheDocument();
    expect(readMarks('user-1')[0]?.heldBy).not.toBeNull();
    expect(bulkMock).not.toHaveBeenCalled();
  });

  it('closes when sign-out asks for open marks to close', async () => {
    await renderMarking();
    tap('coin-1914d');

    act(() => closeOpenMarks());
    await flush();

    expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    expect(localStorage.getItem(KEY_D)).not.toBeNull();
  });
});
