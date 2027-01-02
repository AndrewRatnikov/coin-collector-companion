/**
 * Tests for: CanonicalSetDetailView (was CanonicalSetDetailPage)
 * Contract source: runs/run_20260721_131640/plan.md § Interface Contract → Component: CanonicalSetDetailPage
 *                   runs/run_20260722_121303/plan.md § Interface Contract → Modify: Loading-state fixes
 *                   runs/run_20261017_142658/plan.md § Approach §3 and §4 (name block via getCoinName; Skeleton testid)
 *                   runs/run_20261109_220451/plan.md § Interface Contract → Test notes (useCanonicalSetGaps mock)
 *                   runs/run_20261127_120807/plan.md § Approach §8 (render the view, not the async server page)
 * Covers criteria: #9 (from run_20260721_131640's prd.md), #1 (from run_20260722_121303's prd.md),
 *                  #6, #13 (from run_20261017_142658's prd.md)
 *
 * run_20261127_120807: the page is now an async server component that React Testing Library can't render,
 * so the body lives in CanonicalSetDetailView and this file renders it directly with no initial data (the
 * fallback path, which is the old behaviour). Only the import, the renderPage helper and the hook-argument
 * assertion change: the hook now takes an optional second argument, so the id check looks at the first
 * argument only. Every other assertion is carried over.
 *
 * run_20270101_192626: the text list became the photo album (canonical-set-album, coin cards); the list tests
 * are rewritten for it and a Print block is added.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { track } from '@/lib/analytics';
import { CanonicalSetDetailView } from '@/components/sets/canonical-set-detail-view';
import { useCanonicalSet } from '@/lib/hooks/use-canonical-sets';
import { useCanonicalSetGaps } from '@/lib/hooks/use-user-sets';
import { getStoredToken } from '@/lib/auth-token';

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useCanonicalSetGaps: vi.fn(),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

const useCanonicalSetMock = vi.mocked(useCanonicalSet);
const useCanonicalSetGapsMock = vi.mocked(useCanonicalSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);

function queryResult(overrides: Partial<ReturnType<typeof useCanonicalSet>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useCanonicalSet>;
}

function renderPage(id = 'set-1') {
  return render(<CanonicalSetDetailView id={id} />);
}

const DETAIL = {
  id: 'set-1',
  name: 'Lincoln Wheat Cents',
  description: 'Every wheat cent year',
  source: 'seed-template',
  templateVersion: 'v1',
  coins: [
    {
      id: 'usc-2',
      position: 1,
      coin: {
        id: 'coin-2',
        country: 'USA',
        denomination: '1 Cent',
        year: 1958,
        mintMark: '',
        variety: '',
        name: 'Lincoln Wheat Cent',
        isKeyDate: false,
        ...NO_COIN_PHOTOS,
        material: null,
      },
    },
    {
      id: 'usc-1',
      position: 0,
      coin: {
        id: 'coin-1',
        country: 'USA',
        denomination: '1 Cent',
        year: 1909,
        mintMark: 'S',
        variety: '',
        name: 'Lincoln Wheat Cent',
        isKeyDate: false,
        ...NO_COIN_PHOTOS,
        material: null,
      },
    },
  ],
};

describe('CanonicalSetDetailView', () => {
  beforeEach(() => {
    useCanonicalSetMock.mockReset();
    useCanonicalSetGapsMock.mockReset();
    useCanonicalSetGapsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: false,
      isSuccess: false,
    } as ReturnType<typeof useCanonicalSetGaps>);
    getStoredTokenMock.mockReset();
    getStoredTokenMock.mockReturnValue(null);
  });

  describe('criterion 9: shows a loading state while the query is loading', () => {
    it('renders canonical-set-detail-loading while isLoading is true', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-detail-loading')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 1: loading state uses a skeleton, not bare text', () => {
    it('renders a skeleton element within canonical-set-detail-loading and no literal "Loading…" text', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-detail-loading')).toBeInTheDocument();
      });
      expect(
        within(screen.getByTestId('canonical-set-detail-loading')).getByTestId('skeleton'),
      ).toBeInTheDocument();
      expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    });
  });

  describe('criterion 9: shows an error state when the query fails', () => {
    it('renders canonical-set-detail-error when isError is true', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ isError: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-detail-error')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 9: renders name, description, and the coin album by year', () => {
    it('orders the cards by year regardless of API array order, titling each by date and mint mark', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-detail-name')).toHaveTextContent('Lincoln Wheat Cents');
      });
      expect(screen.getByTestId('canonical-set-detail-page')).toBeInTheDocument();
      expect(screen.getByTestId('canonical-set-detail-description')).toHaveTextContent('Every wheat cent year');
      const album = screen.getByTestId('canonical-set-album');

      const items = within(album).getAllByTestId('set-album-item');
      expect(items).toHaveLength(2);
      expect(within(items[0]).getByTestId('coin-card-title')).toHaveTextContent(/^1909-S$/);
      expect(within(items[0]).getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
      expect(within(items[1]).getByTestId('coin-card-title')).toHaveTextContent(/^1958$/);
      expect(within(items[1]).getByTestId('coin-card-series')).toHaveTextContent(/^Lincoln Wheat Cent$/);
      expect(screen.queryByTestId('coin-card-subtitle')).not.toBeInTheDocument();
      expect(useCanonicalSetMock.mock.calls.at(-1)?.[0]).toBe('set-1');
    });

    it('no longer shows the old formatCoinLabel text', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      await screen.findAllByTestId('coin-card');
      expect(screen.queryByText('USA 1 Cent (1909 S)')).not.toBeInTheDocument();
      expect(screen.queryByText('USA 1 Cent (1958)')).not.toBeInTheDocument();
    });
  });

  describe('run_20270101_192626 criteria 10-12: Print', () => {
    let printSpy: ReturnType<typeof vi.spyOn>;

    beforeEach(() => {
      printSpy = vi.spyOn(window, 'print').mockImplementation(() => {});
      vi.mocked(track).mockReset();
    });

    afterEach(() => {
      printSpy.mockRestore();
    });

    /** True when the element or an ancestor is taken out of the printout. */
    function hiddenInPrint(element: HTMLElement): boolean {
      for (let node: HTMLElement | null = element; node; node = node.parentElement) {
        if (node.classList.contains('print:hidden')) return true;
      }
      return false;
    }

    it.each([
      ['a visitor', null],
      ['a signed-in viewer', 'tok-abc'],
    ])('gives %s a Print button that prints and records a checklist export', async (_label, token) => {
      getStoredTokenMock.mockReturnValue(token);
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      fireEvent.click(await screen.findByTestId('canonical-set-print-button'));

      expect(screen.getByTestId('canonical-set-print-button')).toHaveTextContent(/^Print$/);
      expect(printSpy).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledTimes(1);
      expect(track).toHaveBeenCalledWith('want_list_exported', { format: 'print', scope: 'checklist' });
    });

    it('adds the print list with the set name, and takes the screen content out of the printout', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      const list = await screen.findByTestId('set-print-list');
      expect(screen.getByTestId('canonical-set-detail-page')).toContainElement(list);
      expect(within(list).getByTestId('set-print-list-name')).toHaveTextContent(/^Lincoln Wheat Cents$/);
      expect(within(list).getAllByTestId('want-list-year').map((el) => el.textContent)).toEqual(['1909', '1958']);
      expect(hiddenInPrint(list)).toBe(false);
      expect(hiddenInPrint(screen.getByTestId('canonical-set-album'))).toBe(true);
      expect(hiddenInPrint(screen.getByTestId('canonical-set-detail-name'))).toBe(true);
    });

    it('shows no album, button or list for a set with no coins', async () => {
      useCanonicalSetMock.mockReturnValue(queryResult({ data: { ...DETAIL, coins: [] } as never }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-name');
      expect(screen.queryByTestId('canonical-set-album')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-print-button')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-print-list')).not.toBeInTheDocument();
    });

    it.each([
      ['loading', { isLoading: true }, 'canonical-set-detail-loading'],
      ['failing', { isError: true }, 'canonical-set-detail-error'],
    ])('shows no button or list while %s', async (_label, result, shown) => {
      useCanonicalSetMock.mockReturnValue(queryResult(result));
      renderPage('set-1');

      expect(await screen.findByTestId(shown)).toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-print-button')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-print-list')).not.toBeInTheDocument();
    });
  });

  describe('criterion 9 / criterion 10: page itself renders anonymously; only the clone CTA is auth-gated', () => {
    it('is entirely absent from the DOM when no token is stored, while the rest of the page still renders (page is not auth-gated, only the CTA is)', async () => {
      getStoredTokenMock.mockReturnValue(null);
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-detail-name')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('canonical-set-clone-cta')).not.toBeInTheDocument();
    });

    it('is present and links to /sets/new with the source pre-filled when a token is stored', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCanonicalSetMock.mockReturnValue(queryResult({ data: DETAIL as never }));
      renderPage('set-1');

      await waitFor(() => {
        expect(screen.getByTestId('canonical-set-clone-cta')).toBeInTheDocument();
      });
      const href = screen.getByTestId('canonical-set-clone-cta').getAttribute('href');
      expect(href).toBe('/sets/new?cloneFrom=canonical&cloneFromId=set-1');
    });
  });
});
