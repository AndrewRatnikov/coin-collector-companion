/**
 * Tests for: PublicSetsPage
 * Contract source: runs/run_20260721_161448/plan.md § Interface Contract → Component: PublicSetsPage
 *                   runs/run_20260728_071525/plan.md § Interface Contract → apps/web/src/app/sets/public/page.tsx
 *                   runs/run_20261130_224602/plan.md § Interface Contract → Page: PublicSetsPage
 * Covers criteria: #4 (from run_20260721_161448's prd.md), #7 (from run_20260728_071525's prd.md),
 *                  #16-#25 (from run_20261130_224602's prd.md)
 *
 * run_20260728_071525: replaces the Prev/indicator/Next pagination assertions with
 * numbered public-sets-pagination-page assertions (REMOVE public-sets-page-prev/
 * -page-indicator/-page-next per plan.md, same pattern as Catalog's numbered
 * pagination). Every other assertion below is carried over unchanged.
 * Fixture-only change (run_20261102_194108): the SETS literals gain `minGrade: null`.
 *
 * run_20261130_224602: the mocked responses now carry `counts` (fixture-only change for the older tests,
 * which are otherwise unchanged); new blocks cover the title count, toolbar, debounce, reset to page 1,
 * rows, dimming, pager, scroll, clamp, panels and the error and empty states.
 *
 * CONTRACT_GAPs: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PublicSetsPage from '@/app/sets/public/page';
import { usePublicSets } from '@/lib/hooks/use-public-sets';

vi.mock('@/lib/hooks/use-public-sets', () => ({
  usePublicSets: vi.fn(),
}));

const usePublicSetsMock = vi.mocked(usePublicSets);

function queryResult(overrides: Partial<ReturnType<typeof usePublicSets>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof usePublicSets>;
}

const COUNTS = { all: 3, checklist: 1, collector: 1, blank: 1 };

const SETS = [
  {
    id: 'u1',
    userId: 'user-1',
    name: 'Alice Wheat Cents',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    coinCount: 3,
  },
  {
    id: 'u2',
    userId: 'user-2',
    name: 'Bob Key Dates',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    coinCount: 3,
  },
];

describe('PublicSetsPage', () => {
  beforeEach(() => {
    usePublicSetsMock.mockReset();
  });

  describe('criterion 4: anonymous access, no auth gating', () => {
    it('renders result content synchronously with no stored token', () => {
      localStorage.clear();
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 1, limit: 20, total: 2, counts: COUNTS } }),
      );
      render(<PublicSetsPage />);

      // A route wrapped in RequireAuth never renders its children synchronously when
      // there is no stored token (the auth check itself is an async useEffect) — getting
      // real result content back immediately proves this page isn't gated.
      expect(screen.getByTestId('public-sets-page')).toBeInTheDocument();
      expect(screen.getAllByTestId('public-set-item')).toHaveLength(2);
    });
  });

  describe('criterion 4: shows a loading state while the query is loading', () => {
    it('renders public-sets-loading and no list while isLoading is true', () => {
      usePublicSetsMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-list')).not.toBeInTheDocument();
    });
  });

  describe('criterion 4: shows an error state when the query fails', () => {
    it('renders public-sets-error when isError is true', () => {
      usePublicSetsMock.mockReturnValue(queryResult({ isError: true }));
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-error')).toBeInTheDocument();
    });
  });

  describe('criterion 4: renders a paginated list of public sets', () => {
    it('renders one public-set-item per set, linking to its detail page', () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 1, limit: 20, total: 2, counts: COUNTS } }),
      );
      render(<PublicSetsPage />);

      const rows = screen.getAllByTestId('public-set-item');
      expect(rows).toHaveLength(2);
      expect(within(rows[0]).getByText('Alice Wheat Cents')).toBeInTheDocument();
      expect(within(rows[0]).getByRole('link').getAttribute('href')).toBe('/sets/public/u1');
      expect(within(rows[1]).getByText('Bob Key Dates')).toBeInTheDocument();
      expect(within(rows[1]).getByRole('link').getAttribute('href')).toBe('/sets/public/u2');
    });

    it('renders public-sets-empty when the result set is empty', () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({
          data: { items: [], page: 1, limit: 20, total: 0, counts: { all: 0, checklist: 0, collector: 0, blank: 0 } },
        }),
      );
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('public-set-item')).not.toBeInTheDocument();
    });
  });

  describe('run_20260728_071525 criterion 7: numbered pagination (replaces Prev/indicator/Next)', () => {
    it('renders one public-sets-pagination-page element per page, numbered in order', () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 2, limit: 1, total: 3, counts: COUNTS } }),
      );
      render(<PublicSetsPage />);

      const pages = screen.getAllByTestId('public-sets-pagination-page');
      expect(pages).toHaveLength(3);
      expect(pages.map((page) => page.textContent)).toEqual(['1', '2', '3']);
    });

    it('marks the active page with aria-current="page" and leaves the others without it', () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 2, limit: 1, total: 3, counts: COUNTS } }),
      );
      render(<PublicSetsPage />);

      const pages = screen.getAllByTestId('public-sets-pagination-page');
      expect(pages[1]).toHaveAttribute('aria-current', 'page');
      expect(pages[0]).not.toHaveAttribute('aria-current');
      expect(pages[2]).not.toHaveAttribute('aria-current');
    });

    it('clicking an inactive page number calls usePublicSets with that page number', async () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 1, limit: 1, total: 3, counts: COUNTS } }),
      );
      const user = userEvent.setup();
      render(<PublicSetsPage />);

      const pages = screen.getAllByTestId('public-sets-pagination-page');
      await user.click(pages[2]);

      const lastCall = usePublicSetsMock.mock.calls.at(-1)?.[0];
      expect(lastCall).toMatchObject({ page: 3 });
    });

    it('the active page is not clickable — clicking it triggers no additional usePublicSets call', async () => {
      usePublicSetsMock.mockReturnValue(
        queryResult({ data: { items: SETS, page: 1, limit: 1, total: 3, counts: COUNTS } }),
      );
      const user = userEvent.setup();
      render(<PublicSetsPage />);

      const callCountBefore = usePublicSetsMock.mock.calls.length;
      const pages = screen.getAllByTestId('public-sets-pagination-page');
      await user.click(pages[0]);

      expect(usePublicSetsMock.mock.calls.length).toBe(callCountBefore);
    });
  });
});

// ---------------------------------------------------------------------------------------------
// run_20261130_224602
// ---------------------------------------------------------------------------------------------

const ROWS = [
  {
    id: 'r1',
    userId: 'user-1',
    name: 'Alice Wheat Cents',
    clonedFromCanonicalId: 'canonical-1',
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    coinCount: 15,
  },
  {
    id: 'r2',
    userId: 'user-2',
    name: 'Bob Key Dates',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: 'user-set-9',
    minGrade: null,
    createdAt: '2026-09-15T12:00:00.000Z',
    updatedAt: '2026-09-15T12:00:00.000Z',
    coinCount: 1,
  },
  {
    id: 'r3',
    userId: 'user-3',
    name: 'Cara Blank',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: '2026-08-02T12:00:00.000Z',
    updatedAt: '2026-08-02T12:00:00.000Z',
    coinCount: 0,
  },
];

const BIG_COUNTS = { all: 183, checklist: 60, collector: 40, blank: 83 };

function mockData(
  response: Record<string, unknown> = {},
  hook: Partial<ReturnType<typeof usePublicSets>> = {},
) {
  usePublicSetsMock.mockReturnValue(
    queryResult({
      data: { items: ROWS, page: 1, limit: 20, total: 3, counts: COUNTS, ...response } as never,
      ...hook,
    }),
  );
}

function lastArgs() {
  return usePublicSetsMock.mock.calls.at(-1)?.[0];
}

function typeSearch(text: string) {
  fireEvent.change(screen.getByTestId('public-sets-search'), { target: { value: text } });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

describe('PublicSetsPage: run_20261130_224602', () => {
  beforeEach(() => {
    usePublicSetsMock.mockReset();
  });

  describe('criteria 16, 18, 19: hook arguments', () => {
    it('asks for page 1 of 20 newest first with no search and no origin by default', () => {
      mockData();
      render(<PublicSetsPage />);

      expect(lastArgs()).toEqual({ page: 1, limit: 20, q: undefined, origin: undefined, sort: 'newest' });
    });
  });

  describe('criterion 16: title total and toolbar threshold', () => {
    it('shows the unfiltered total from counts.all beside the title', () => {
      mockData({ total: 3, counts: BIG_COUNTS });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-count')).toHaveTextContent('183 sets');
    });

    it('does not follow the filtered total', () => {
      mockData({ total: 1, counts: { all: 7, checklist: 3, collector: 2, blank: 2 } });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-count')).toHaveTextContent('7 sets');
    });

    it('uses the singular for one public set and shows no toolbar', () => {
      mockData({ items: [ROWS[0]], total: 1, counts: { all: 1, checklist: 1, collector: 0, blank: 0 } });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-count')).toHaveTextContent('1 set');
      expect(screen.getByTestId('public-sets-count')).not.toHaveTextContent('1 sets');
      expect(screen.queryByTestId('public-sets-toolbar')).not.toBeInTheDocument();
    });

    it('shows the toolbar from 2 public sets up', () => {
      mockData({ counts: { all: 2, checklist: 1, collector: 0, blank: 1 } });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-toolbar')).toBeInTheDocument();
      expect(screen.getByRole('searchbox', { name: "Search collectors' sets" })).toBe(
        screen.getByTestId('public-sets-search'),
      );
      expect(screen.getByRole('group', { name: 'Filter by origin' })).toBe(screen.getByTestId('public-sets-filter'));
    });
  });

  describe('criterion 17: origin chips', () => {
    it('shows the four chips with the counts from the API', () => {
      mockData({ counts: BIG_COUNTS });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-filter-all')).toHaveTextContent('All');
      expect(screen.getByTestId('public-sets-filter-checklist')).toHaveTextContent('Based on a checklist');
      expect(screen.getByTestId('public-sets-filter-collector')).toHaveTextContent('Copied from a collector’s set');
      expect(screen.getByTestId('public-sets-filter-blank')).toHaveTextContent('Started blank');
      expect(screen.getByTestId('public-sets-filter-all-count')).toHaveTextContent('183');
      expect(screen.getByTestId('public-sets-filter-checklist-count')).toHaveTextContent('60');
      expect(screen.getByTestId('public-sets-filter-collector-count')).toHaveTextContent('40');
      expect(screen.getByTestId('public-sets-filter-blank-count')).toHaveTextContent('83');
    });

    it('starts with All pressed', () => {
      mockData();
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('public-sets-filter-checklist')).toHaveAttribute('aria-pressed', 'false');
    });

    it('is single choice and sends the origin to the hook', async () => {
      const user = userEvent.setup();
      mockData();
      render(<PublicSetsPage />);

      await user.click(screen.getByTestId('public-sets-filter-collector'));
      expect(screen.getByTestId('public-sets-filter-collector')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('public-sets-filter-all')).toHaveAttribute('aria-pressed', 'false');
      expect(lastArgs()).toMatchObject({ origin: 'collector' });

      await user.click(screen.getByTestId('public-sets-filter-blank'));
      expect(screen.getByTestId('public-sets-filter-collector')).toHaveAttribute('aria-pressed', 'false');
      expect(lastArgs()).toMatchObject({ origin: 'blank' });

      await user.click(screen.getByTestId('public-sets-filter-all'));
      expect(lastArgs()?.origin).toBeUndefined();
    });

    it('keeps the chip counts when a search is applied', () => {
      vi.useFakeTimers();
      try {
        mockData({ counts: BIG_COUNTS });
        render(<PublicSetsPage />);

        typeSearch('wheat');
        advance(300);

        expect(lastArgs()).toMatchObject({ q: 'wheat' });
        expect(screen.getByTestId('public-sets-filter-checklist-count')).toHaveTextContent('60');
        expect(screen.getByTestId('public-sets-filter-all-count')).toHaveTextContent('183');
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('criterion 19: sort', () => {
    it('offers Newest first, Most coins and Name A–Z, newest selected', () => {
      mockData();
      render(<PublicSetsPage />);

      const sort = screen.getByTestId('public-sets-sort');
      const options = Array.from(sort.querySelectorAll('option'));
      expect(options.map((o) => o.value)).toEqual(['newest', 'coins_desc', 'name_asc']);
      expect(options.map((o) => o.textContent)).toEqual(['Newest first', 'Most coins', 'Name A–Z']);
      expect(sort).toHaveValue('newest');
    });

    it('sends the chosen sort to the hook', async () => {
      const user = userEvent.setup();
      mockData();
      render(<PublicSetsPage />);

      await user.selectOptions(screen.getByTestId('public-sets-sort'), 'coins_desc');
      expect(lastArgs()).toMatchObject({ sort: 'coins_desc' });
      await user.selectOptions(screen.getByTestId('public-sets-sort'), 'name_asc');
      expect(lastArgs()).toMatchObject({ sort: 'name_asc' });
    });
  });

  describe('criterion 18: debounced search and reset to page 1', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    afterEach(() => {
      vi.useRealTimers();
    });

    it('shows the typed text at once but only applies it after 300 ms', () => {
      mockData();
      render(<PublicSetsPage />);

      typeSearch('wheat');
      expect(screen.getByTestId('public-sets-search')).toHaveValue('wheat');
      expect(lastArgs()?.q).toBeUndefined();

      advance(299);
      expect(lastArgs()?.q).toBeUndefined();

      advance(1);
      expect(lastArgs()).toMatchObject({ q: 'wheat', page: 1 });
    });

    it('restarts the timer on every keystroke', () => {
      mockData();
      render(<PublicSetsPage />);

      typeSearch('a');
      advance(200);
      typeSearch('ab');
      advance(200);
      expect(lastArgs()?.q).toBeUndefined();

      advance(100);
      expect(lastArgs()).toMatchObject({ q: 'ab' });
    });

    it('trims the applied text', () => {
      mockData();
      render(<PublicSetsPage />);

      typeSearch('  morgan  ');
      advance(300);

      expect(lastArgs()).toMatchObject({ q: 'morgan' });
    });

    it('treats whitespace only as no search', () => {
      mockData();
      render(<PublicSetsPage />);

      typeSearch('wheat');
      advance(300);
      expect(lastArgs()).toMatchObject({ q: 'wheat' });

      typeSearch('    ');
      advance(300);
      expect(lastArgs()?.q).toBeUndefined();
    });

    it('goes back to page 1 when the search changes', () => {
      mockData({ total: 60, limit: 20 });
      render(<PublicSetsPage />);

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      expect(lastArgs()).toMatchObject({ page: 3 });

      typeSearch('peace');
      advance(300);
      expect(lastArgs()).toMatchObject({ page: 1, q: 'peace' });
    });
  });

  describe('criterion 18: chip and sort changes go back to page 1', () => {
    it('resets the page when a chip is chosen', async () => {
      const user = userEvent.setup();
      mockData({ total: 60 });
      render(<PublicSetsPage />);

      await user.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      expect(lastArgs()).toMatchObject({ page: 3 });

      await user.click(screen.getByTestId('public-sets-filter-checklist'));
      expect(lastArgs()).toMatchObject({ page: 1, origin: 'checklist' });
    });

    it('resets the page when the sort changes', async () => {
      const user = userEvent.setup();
      mockData({ total: 60 });
      render(<PublicSetsPage />);

      await user.click(screen.getAllByTestId('public-sets-pagination-page')[1]);
      expect(lastArgs()).toMatchObject({ page: 2 });

      await user.selectOptions(screen.getByTestId('public-sets-sort'), 'name_asc');
      expect(lastArgs()).toMatchObject({ page: 1, sort: 'name_asc' });
    });
  });

  describe('criterion 20: rows', () => {
    it('shows the name, origin, date, coin count and bare count in one link to the set', () => {
      mockData();
      render(<PublicSetsPage />);

      const rows = screen.getAllByTestId('public-set-item');
      expect(rows).toHaveLength(3);
      const first = rows[0];
      expect(within(first).getByTestId('public-set-item-name')).toHaveTextContent('Alice Wheat Cents');
      expect(within(first).getByTestId('public-set-item-origin')).toHaveTextContent('Based on a checklist');
      expect(within(first).getByTestId('public-set-item-date')).toHaveTextContent('Oct 1, 2026');
      expect(within(first).getByTestId('public-set-item-count')).toHaveTextContent('15 coins');
      expect(within(first).getByTestId('public-set-item-count-short')).toHaveTextContent(/^15$/);
      expect(within(first).getByRole('link')).toHaveAttribute('href', '/sets/public/r1');
    });

    it('labels each origin and formats each date on its own row', () => {
      mockData();
      render(<PublicSetsPage />);

      const origins = screen.getAllByTestId('public-set-item-origin').map((el) => el.textContent);
      const dates = screen.getAllByTestId('public-set-item-date').map((el) => el.textContent);
      expect(origins).toEqual(['Based on a checklist', 'Copied from a collector’s set', 'Started blank']);
      expect(dates).toEqual(['Oct 1, 2026', 'Sep 15, 2026', 'Aug 2, 2026']);
    });

    it('uses "1 coin" for one coin and "0 coins" for none', () => {
      mockData();
      render(<PublicSetsPage />);

      const counts = screen.getAllByTestId('public-set-item-count').map((el) => el.textContent);
      expect(counts).toEqual(['15 coins', '1 coin', '0 coins']);
    });

    it('wraps the list in the results scroll target', () => {
      mockData();
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-results')).toContainElement(screen.getByTestId('public-sets-list'));
    });
  });

  describe('criterion 22: dimming while the next result loads', () => {
    it('marks the list aria-busy while the data is placeholder data', () => {
      mockData({}, { isPlaceholderData: true });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-list')).toHaveAttribute('aria-busy', 'true');
      expect(screen.getAllByTestId('public-set-item')).toHaveLength(3);
      expect(screen.queryByTestId('public-sets-loading')).not.toBeInTheDocument();
    });

    it('is not busy for a settled result', () => {
      mockData({}, { isPlaceholderData: false });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-list')).not.toHaveAttribute('aria-busy', 'true');
    });
  });

  describe('criterion 21: pager', () => {
    it('shows no pager for a single page', () => {
      mockData({ total: 20 });
      render(<PublicSetsPage />);

      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });

    it('shows the pager with the range and the filtered total when there are several pages', () => {
      mockData({ items: ROWS.slice(0, 2), page: 2, limit: 20, total: 42 });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-pagination')).toBeInTheDocument();
      expect(screen.getByTestId('public-sets-pagination-summary')).toHaveTextContent('Showing 21–22 of 42');
      expect(screen.getAllByTestId('public-sets-pagination-page').map((el) => el.textContent)).toEqual(['1', '2', '3']);
      expect(screen.getAllByTestId('public-sets-pagination-page')[1]).toHaveAttribute('aria-current', 'page');
    });

    it('derives the page count from the filtered total, not from counts.all', () => {
      mockData({ items: ROWS, page: 1, limit: 20, total: 41, counts: BIG_COUNTS });
      render(<PublicSetsPage />);

      expect(screen.getAllByTestId('public-sets-pagination-page').map((el) => el.textContent)).toEqual(['1', '2', '3']);
    });

    describe('scrolling', () => {
      afterEach(() => {
        delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
      });

      it('scrolls the results into view after a page change', async () => {
        const scrollIntoView = vi.fn();
        Element.prototype.scrollIntoView = scrollIntoView;
        const user = userEvent.setup();
        mockData({ total: 60 });
        render(<PublicSetsPage />);

        expect(scrollIntoView).not.toHaveBeenCalled();
        await user.click(screen.getAllByTestId('public-sets-pagination-page')[1]);

        expect(scrollIntoView).toHaveBeenCalled();
        expect(lastArgs()).toMatchObject({ page: 2 });
      });

      it('scrolls the results wrapper, not another element', async () => {
        const targets: unknown[] = [];
        Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
          targets.push(this);
        };
        const user = userEvent.setup();
        mockData({ total: 60 });
        render(<PublicSetsPage />);

        await user.click(screen.getAllByTestId('public-sets-pagination-page')[2]);

        expect(targets.at(-1)).toBe(screen.getByTestId('public-sets-results'));
      });

      it('does not scroll when only the search changes', () => {
        vi.useFakeTimers();
        try {
          const scrollIntoView = vi.fn();
          Element.prototype.scrollIntoView = scrollIntoView;
          mockData({ total: 60 });
          render(<PublicSetsPage />);

          typeSearch('wheat');
          advance(300);

          expect(scrollIntoView).not.toHaveBeenCalled();
        } finally {
          vi.useRealTimers();
        }
      });
    });
  });

  describe('criterion 24: a page past the end clamps to the last page', () => {
    const emptyPastEnd = { items: [], page: 3, limit: 20, total: 25 };

    it('asks for the last page and shows no panel', () => {
      mockData({ total: 60 });
      const view = render(<PublicSetsPage />);

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      expect(lastArgs()).toMatchObject({ page: 3 });

      mockData(emptyPastEnd, { isPlaceholderData: false });
      view.rerender(<PublicSetsPage />);

      expect(lastArgs()).toMatchObject({ page: 2 });
      expect(screen.queryByTestId('public-sets-no-match')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-empty')).not.toBeInTheDocument();
    });

    it('clamps to a different last page for a different total', () => {
      mockData({ total: 100 });
      const view = render(<PublicSetsPage />);

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[4]);
      expect(lastArgs()).toMatchObject({ page: 5 });
      mockData({ items: [], page: 5, limit: 20, total: 61 }, { isPlaceholderData: false });
      view.rerender(<PublicSetsPage />);

      expect(lastArgs()).toMatchObject({ page: 4 });
    });

    it('keeps the list box busy and rowless while it clamps', () => {
      mockData({ total: 60 });
      const view = render(<PublicSetsPage />);

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      mockData(emptyPastEnd, { isPlaceholderData: false });
      view.rerender(<PublicSetsPage />);

      const list = screen.queryByTestId('public-sets-list');
      if (list) {
        expect(list).toHaveAttribute('aria-busy', 'true');
      }
      expect(screen.queryByTestId('public-set-item')).not.toBeInTheDocument();
    });

    it('does not clamp on placeholder data', () => {
      mockData({ total: 60 });
      const view = render(<PublicSetsPage />);

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[2]);
      mockData(emptyPastEnd, { isPlaceholderData: true });
      view.rerender(<PublicSetsPage />);

      expect(lastArgs()).toMatchObject({ page: 3 });
    });
  });

  describe('criterion 23: no-match panels', () => {
    const noResults = { items: [], page: 1, limit: 20, total: 0, counts: COUNTS };

    it('shows the group panel for an empty chip without a search, and no list or pager', async () => {
      const user = userEvent.setup();
      mockData(noResults);
      render(<PublicSetsPage />);

      await user.click(screen.getByTestId('public-sets-filter-blank'));

      expect(screen.getByTestId('public-sets-no-match')).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('public-sets-no-match-title')).toHaveTextContent("No collectors' sets in this group");
      expect(screen.queryByTestId('public-sets-no-match-body')).not.toBeInTheDocument();
      expect(screen.getByTestId('public-sets-no-match-show-all')).toHaveTextContent('Show all sets');
      expect(screen.queryByTestId('public-sets-no-match-clear')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
      expect(screen.getByTestId('public-sets-toolbar')).toBeInTheDocument();
    });

    it('show all sets the chip back to All, page 1, and focuses the All chip', async () => {
      const user = userEvent.setup();
      mockData(noResults);
      render(<PublicSetsPage />);

      await user.click(screen.getByTestId('public-sets-filter-checklist'));
      expect(lastArgs()).toMatchObject({ origin: 'checklist' });
      await user.click(screen.getByTestId('public-sets-no-match-show-all'));

      expect(lastArgs()?.origin).toBeUndefined();
      expect(lastArgs()).toMatchObject({ page: 1 });
      expect(screen.getByTestId('public-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('public-sets-filter-all')).toHaveFocus();
    });

    describe('with an applied search', () => {
      beforeEach(() => {
        vi.useFakeTimers();
      });

      afterEach(() => {
        vi.useRealTimers();
      });

      function applySearch(text: string) {
        typeSearch(text);
        advance(300);
      }

      it('names the query and the unfiltered total, with a clear button', () => {
        mockData({ ...noResults, counts: { all: 5, checklist: 2, collector: 1, blank: 2 } });
        render(<PublicSetsPage />);

        applySearch('  zzz ');

        expect(screen.getByTestId('public-sets-no-match')).toHaveAttribute('role', 'status');
        expect(screen.getByTestId('public-sets-no-match-title')).toHaveTextContent('No sets match “zzz”');
        expect(screen.getByTestId('public-sets-no-match-body')).toHaveTextContent("Try fewer words, or look in all 5 collectors' sets.");
        expect(screen.getByTestId('public-sets-no-match-clear')).toHaveTextContent('Clear search and filter');
        expect(screen.queryByTestId('public-sets-no-match-show-all')).not.toBeInTheDocument();
        expect(screen.queryByTestId('public-sets-list')).not.toBeInTheDocument();
        expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
        expect(screen.getByTestId('public-sets-toolbar')).toBeInTheDocument();
      });

      it('uses the applied query, so the title changes with it', () => {
        mockData(noResults);
        render(<PublicSetsPage />);

        applySearch('abc');
        expect(screen.getByTestId('public-sets-no-match-title')).toHaveTextContent('No sets match “abc”');
        applySearch('xyz');
        expect(screen.getByTestId('public-sets-no-match-title')).toHaveTextContent('No sets match “xyz”');
      });

      it('clear resets search, chip and page, and focuses the search', () => {
        mockData(noResults);
        render(<PublicSetsPage />);

        fireEvent.click(screen.getByTestId('public-sets-filter-blank'));
        applySearch('zzz');
        expect(lastArgs()).toMatchObject({ q: 'zzz', origin: 'blank' });

        fireEvent.click(screen.getByTestId('public-sets-no-match-clear'));

        expect(screen.getByTestId('public-sets-search')).toHaveValue('');
        expect(lastArgs()?.q).toBeUndefined();
        expect(lastArgs()?.origin).toBeUndefined();
        expect(lastArgs()).toMatchObject({ page: 1 });
        expect(screen.getByTestId('public-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
        expect(screen.getByTestId('public-sets-search')).toHaveFocus();
      });

      it('clear cancels a search that is still waiting for its timer', () => {
        mockData(noResults);
        render(<PublicSetsPage />);

        applySearch('zzz');
        typeSearch('zzz more');
        fireEvent.click(screen.getByTestId('public-sets-no-match-clear'));
        advance(1000);

        expect(lastArgs()?.q).toBeUndefined();
        expect(screen.getByTestId('public-sets-search')).toHaveValue('');
      });
    });
  });

  describe('criterion 25: loading, error and empty', () => {
    it('shows no toolbar, count or pager on the first load', () => {
      usePublicSetsMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });

    it('shows the error message without toolbar, list or pager when there are no known counts', () => {
      usePublicSetsMock.mockReturnValue(queryResult({ isError: true }));
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-error')).toHaveTextContent("Something went wrong loading collectors' sets. Please try again.");
      expect(screen.queryByTestId('public-sets-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });

    it('keeps the toolbar when a page change fails after counts were known', () => {
      mockData({ total: 60, counts: BIG_COUNTS });
      const view = render(<PublicSetsPage />);
      expect(screen.getByTestId('public-sets-toolbar')).toBeInTheDocument();

      fireEvent.click(screen.getAllByTestId('public-sets-pagination-page')[1]);
      usePublicSetsMock.mockReturnValue(queryResult({ isError: true, data: undefined }));
      view.rerender(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-error')).toBeInTheDocument();
      expect(screen.getByTestId('public-sets-toolbar')).toBeInTheDocument();
      expect(screen.getByTestId('public-sets-filter-all-count')).toHaveTextContent('183');
      expect(screen.queryByTestId('public-sets-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });

    it('shows the empty message with no toolbar, count or pager when no public sets exist', () => {
      mockData({ items: [], total: 0, counts: { all: 0, checklist: 0, collector: 0, blank: 0 } });
      render(<PublicSetsPage />);

      expect(screen.getByTestId('public-sets-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
      expect(screen.queryByTestId('public-sets-no-match')).not.toBeInTheDocument();
    });
  });
});
