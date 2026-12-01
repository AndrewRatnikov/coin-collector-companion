/**
 * Tests for: CanonicalSetsListView (was CanonicalSetsPage)
 * Contract source: runs/run_20260721_131640/plan.md § Interface Contract → Component: CanonicalSetsPage
 *                   runs/run_20260722_121303/plan.md § Interface Contract → Modify: Loading-state fixes
 *                   runs/run_20261017_142658/plan.md § Approach §4 (Skeleton now carries a testid)
 *                   runs/run_20261127_120807/plan.md § Approach §8 (render the view, not the async server page)
 *                   runs/run_20261130_224602/plan.md § Interface Contract → Component: CanonicalSetsListView
 * Covers criteria: #8 (from run_20260721_131640's prd.md), #1 (from run_20260722_121303's prd.md),
 *                  #13 (from run_20261017_142658's prd.md),
 *                  #8, #9, #10, #11, #12, #13, #14, #25 (from run_20261130_224602's prd.md)
 *
 * run_20260728_071525: plan.md's Interface Contract for this page states "No export/
 * prop/testid/hook changes at all — pure token/copy/layout restyle." No assertion in
 * this file changes as a result; it is carried over byte-for-byte from the prior run.
 *
 * run_20261017_142658: only the skeleton test changes. Skeleton no longer uses the `animate-pulse`
 * class, so the test finds it by its `skeleton` testid inside the loading wrapper.
 *
 * run_20261127_120807: the page is now an async server component, so the tests render
 * CanonicalSetsListView with no initial data (the fallback path, which is the old behaviour).
 * Only the import and the render calls change.
 *
 * run_20261130_224602: the original tests above the new blocks are unchanged (their fixtures have no
 * coinCount, which the view must tolerate). The new blocks use CHECKLISTS, which carry coinCount.
 *
 * CONTRACT_GAPs: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { CanonicalSetsListView } from '@/components/sets/canonical-sets-list-view';
import { useCanonicalSets } from '@/lib/hooks/use-canonical-sets';

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSets: vi.fn(),
}));

const useCanonicalSetsMock = vi.mocked(useCanonicalSets);

function queryResult(overrides: Partial<ReturnType<typeof useCanonicalSets>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useCanonicalSets>;
}

const SETS = [
  { id: 's1', name: 'Lincoln Wheat Cent Key Dates', description: 'The key dates only', source: 'seed-template', templateVersion: 'v1' },
  { id: 's2', name: 'Lincoln Wheat Cents', description: 'Every year', source: 'seed-template', templateVersion: 'v1' },
];

describe('CanonicalSetsListView', () => {
  beforeEach(() => {
    useCanonicalSetsMock.mockReset();
  });

  describe('rendering', () => {
    it('renders the page root', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult());
      render(<CanonicalSetsListView />);
      expect(screen.getByTestId('canonical-sets-page')).toBeInTheDocument();
    });
  });

  describe('criterion 10: not gated by auth', () => {
    it('renders result content synchronously with no stored token (no auth-guard delay/redirect before content appears)', () => {
      localStorage.clear();
      useCanonicalSetsMock.mockReturnValue(queryResult({ data: SETS as never }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-page')).toBeInTheDocument();
      expect(screen.getAllByTestId('canonical-set-item')).toHaveLength(2);
    });
  });

  describe('criterion 8: shows a loading state while the canonical-sets query is loading', () => {
    it('renders canonical-sets-loading and no list while isLoading is true', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-list')).not.toBeInTheDocument();
    });
  });

  describe('criterion 1: loading state uses a skeleton, not bare text', () => {
    it('renders a skeleton element within canonical-sets-loading and no literal "Loading…" text', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ isLoading: true }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-loading')).toBeInTheDocument();
      expect(within(screen.getByTestId('canonical-sets-loading')).getAllByTestId('skeleton').length).toBeGreaterThan(0);
      expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    });
  });

  describe('criterion 8: shows an error state when the query fails', () => {
    it('renders canonical-sets-error when isError is true', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ isError: true }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-error')).toBeInTheDocument();
    });
  });

  describe('criterion 8: renders the list of canonical sets', () => {
    it('renders one canonical-set-item per set, each linking to its detail page', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ data: SETS as never }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-list')).toBeInTheDocument();
      const items = screen.getAllByTestId('canonical-set-item');
      expect(items).toHaveLength(2);
      expect(within(items[0]).getByText(/Lincoln Wheat Cent Key Dates/)).toBeInTheDocument();
      expect(within(items[0]).getByRole('link').getAttribute('href')).toBe('/sets/canonical/s1');
      expect(within(items[1]).getByText(/Lincoln Wheat Cents/)).toBeInTheDocument();
      expect(within(items[1]).getByRole('link').getAttribute('href')).toBe('/sets/canonical/s2');
    });

    it('renders canonical-sets-empty when there are no canonical sets', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ data: [] as never }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-item')).not.toBeInTheDocument();
    });
  });
});

const CHECKLISTS = [
  { id: 'c1', name: 'Morgan Dollars', description: 'Every Morgan dollar', source: 'seed-template', templateVersion: 'v1', coinCount: 98 },
  { id: 'c2', name: 'Peace Dollars', description: null, source: 'seed-template', templateVersion: 'v1', coinCount: 24 },
  { id: 'c3', name: 'Lincoln Cents 1909-2025', description: 'All the cents', source: 'seed-template', templateVersion: 'v1', coinCount: 187 },
  { id: 'c4', name: 'Lincoln Wheat Key Dates', description: 'The key dates only', source: 'seed-template', templateVersion: 'v1', coinCount: 25 },
];

function renderList(data: unknown[] = CHECKLISTS) {
  useCanonicalSetsMock.mockReturnValue(queryResult({ data: data as never }));
  render(<CanonicalSetsListView />);
}

function rowNames() {
  return screen.getAllByTestId('canonical-set-item-name').map((el) => el.textContent);
}

function search(text: string) {
  fireEvent.change(screen.getByTestId('canonical-sets-search'), { target: { value: text } });
}

describe('CanonicalSetsListView: run_20261130_224602', () => {
  beforeEach(() => {
    useCanonicalSetsMock.mockReset();
  });

  describe('criterion 8: title total and toolbar threshold', () => {
    it('shows the unfiltered total beside the title', () => {
      renderList();

      expect(screen.getByTestId('canonical-sets-count')).toHaveTextContent('4 checklists');
      expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    });

    it('uses the singular for exactly one checklist and shows no toolbar', () => {
      renderList([CHECKLISTS[0]]);

      expect(screen.getByTestId('canonical-sets-count')).toHaveTextContent('1 checklist');
      expect(screen.getByTestId('canonical-sets-count')).not.toHaveTextContent('1 checklists');
      expect(screen.queryByTestId('canonical-sets-toolbar')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('canonical-set-item')).toHaveLength(1);
    });

    it('shows the toolbar with search, sort and chips from 2 checklists', () => {
      renderList(CHECKLISTS.slice(0, 2));

      expect(screen.getByTestId('canonical-sets-toolbar')).toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-search')).toHaveAttribute('type', 'search');
      expect(screen.getByTestId('canonical-sets-sort')).toBeInTheDocument();
      expect(screen.getByRole('group', { name: 'Filter by size' })).toBe(screen.getByTestId('canonical-sets-filter'));
    });

    it('shows neither count nor toolbar while loading, on error and when empty', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ isLoading: true }));
      const loading = render(<CanonicalSetsListView />);
      expect(screen.queryByTestId('canonical-sets-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-toolbar')).not.toBeInTheDocument();
      loading.unmount();

      useCanonicalSetsMock.mockReturnValue(queryResult({ isError: true }));
      const failed = render(<CanonicalSetsListView />);
      expect(screen.queryByTestId('canonical-sets-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-toolbar')).not.toBeInTheDocument();
      failed.unmount();

      useCanonicalSetsMock.mockReturnValue(queryResult({ data: [] as never }));
      render(<CanonicalSetsListView />);
      expect(screen.queryByTestId('canonical-sets-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-toolbar')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-empty')).toBeInTheDocument();
    });
  });

  describe('criterion 9: size chips', () => {
    it('shows All, Up to 25 coins, 26–100 and Over 100 with the counts of all checklists', () => {
      renderList();

      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveTextContent('All');
      expect(screen.getByTestId('canonical-sets-filter-small')).toHaveTextContent('Up to 25 coins');
      expect(screen.getByTestId('canonical-sets-filter-medium')).toHaveTextContent('26–100');
      expect(screen.getByTestId('canonical-sets-filter-large')).toHaveTextContent('Over 100');
      expect(screen.getByTestId('canonical-sets-filter-all-count')).toHaveTextContent('4');
      expect(screen.getByTestId('canonical-sets-filter-small-count')).toHaveTextContent('2');
      expect(screen.getByTestId('canonical-sets-filter-medium-count')).toHaveTextContent('1');
      expect(screen.getByTestId('canonical-sets-filter-large-count')).toHaveTextContent('1');
    });

    it('starts with All pressed and the others not', () => {
      renderList();

      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('canonical-sets-filter-small')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByTestId('canonical-sets-filter-medium')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByTestId('canonical-sets-filter-large')).toHaveAttribute('aria-pressed', 'false');
    });

    it('is single choice: clicking a chip presses it and releases the previous one', async () => {
      const user = userEvent.setup();
      renderList();

      await user.click(screen.getByTestId('canonical-sets-filter-small'));
      expect(screen.getByTestId('canonical-sets-filter-small')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveAttribute('aria-pressed', 'false');

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      expect(screen.getByTestId('canonical-sets-filter-large')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('canonical-sets-filter-small')).toHaveAttribute('aria-pressed', 'false');
    });

    it('filters the rows by size band and keeps the chip counts of all checklists', async () => {
      const user = userEvent.setup();
      renderList();

      await user.click(screen.getByTestId('canonical-sets-filter-small'));
      expect(rowNames()).toEqual(['Lincoln Wheat Key Dates', 'Peace Dollars']);

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      expect(rowNames()).toEqual(['Lincoln Cents 1909-2025']);
      expect(screen.getByTestId('canonical-sets-filter-small-count')).toHaveTextContent('2');
      expect(screen.getByTestId('canonical-sets-filter-all-count')).toHaveTextContent('4');
    });

    it('treats 25 as small and 26 as medium', async () => {
      const user = userEvent.setup();
      renderList([
        { ...CHECKLISTS[0], id: 'b25', name: 'Exactly 25', coinCount: 25 },
        { ...CHECKLISTS[0], id: 'b26', name: 'Exactly 26', coinCount: 26 },
        { ...CHECKLISTS[0], id: 'b100', name: 'Exactly 100', coinCount: 100 },
        { ...CHECKLISTS[0], id: 'b101', name: 'Exactly 101', coinCount: 101 },
      ]);

      await user.click(screen.getByTestId('canonical-sets-filter-small'));
      expect(rowNames()).toEqual(['Exactly 25']);
      await user.click(screen.getByTestId('canonical-sets-filter-medium'));
      expect(rowNames()).toEqual(['Exactly 100', 'Exactly 26']);
      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      expect(rowNames()).toEqual(['Exactly 101']);
    });
  });

  describe('criteria 10, 11: search, chip, sort', () => {
    it('lists the checklists by name A-Z by default', () => {
      renderList();

      expect(rowNames()).toEqual(['Lincoln Cents 1909-2025', 'Lincoln Wheat Key Dates', 'Morgan Dollars', 'Peace Dollars']);
      expect(screen.getByTestId('canonical-sets-sort')).toHaveValue('name');
    });

    it('offers the three sort options in order', () => {
      renderList();

      const options = Array.from(screen.getByTestId('canonical-sets-sort').querySelectorAll('option'));
      expect(options.map((o) => o.value)).toEqual(['name', 'most-coins', 'fewest-coins']);
      expect(options.map((o) => o.textContent)).toEqual(['Name A–Z', 'Most coins', 'Fewest coins']);
    });

    it('sorts by most coins and by fewest coins', async () => {
      const user = userEvent.setup();
      renderList();

      await user.selectOptions(screen.getByTestId('canonical-sets-sort'), 'most-coins');
      expect(rowNames()).toEqual(['Lincoln Cents 1909-2025', 'Morgan Dollars', 'Lincoln Wheat Key Dates', 'Peace Dollars']);

      await user.selectOptions(screen.getByTestId('canonical-sets-sort'), 'fewest-coins');
      expect(rowNames()).toEqual(['Peace Dollars', 'Lincoln Wheat Key Dates', 'Morgan Dollars', 'Lincoln Cents 1909-2025']);
    });

    it('searches the name as the user types, ignoring case', () => {
      renderList();

      search('dollars');
      expect(rowNames()).toEqual(['Morgan Dollars', 'Peace Dollars']);

      search('LINCOLN');
      expect(rowNames()).toEqual(['Lincoln Cents 1909-2025', 'Lincoln Wheat Key Dates']);
    });

    it('trims the query', () => {
      renderList();

      search('   morgan  ');
      expect(rowNames()).toEqual(['Morgan Dollars']);
    });

    it('applies the chip, then the search, then the sort', async () => {
      const user = userEvent.setup();
      renderList();

      await user.click(screen.getByTestId('canonical-sets-filter-small'));
      search('dollars');
      expect(rowNames()).toEqual(['Peace Dollars']);

      search('');
      await user.selectOptions(screen.getByTestId('canonical-sets-sort'), 'most-coins');
      expect(rowNames()).toEqual(['Lincoln Wheat Key Dates', 'Peace Dollars']);
    });

    it('does not change the chip counts or the title total while searching', () => {
      renderList();

      search('morgan');
      expect(screen.getByTestId('canonical-sets-filter-all-count')).toHaveTextContent('4');
      expect(screen.getByTestId('canonical-sets-filter-small-count')).toHaveTextContent('2');
      expect(screen.getByTestId('canonical-sets-count')).toHaveTextContent('4 checklists');
    });
  });

  describe('criterion 12: rows', () => {
    it('shows the name, the description, "{n} coins" and the bare count in one full-row link', () => {
      renderList();

      const row = screen.getAllByTestId('canonical-set-item')[2];
      expect(within(row).getByTestId('canonical-set-item-name')).toHaveTextContent('Morgan Dollars');
      expect(within(row).getByTestId('canonical-set-item-description')).toHaveTextContent('Every Morgan dollar');
      expect(within(row).getByTestId('canonical-set-item-count')).toHaveTextContent('98 coins');
      expect(within(row).getByTestId('canonical-set-item-count-short')).toHaveTextContent(/^98$/);
      const link = within(row).getByRole('link');
      expect(link).toHaveAttribute('href', '/sets/canonical/c1');
      expect(link).toContainElement(within(row).getByTestId('canonical-set-item-name'));
    });

    it('omits the description element when the checklist has none', () => {
      renderList();

      const row = screen.getAllByTestId('canonical-set-item')[3];
      expect(within(row).getByTestId('canonical-set-item-name')).toHaveTextContent('Peace Dollars');
      expect(within(row).queryByTestId('canonical-set-item-description')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('canonical-set-item-description')).toHaveLength(3);
    });

    it('omits the description element when it is an empty string', () => {
      renderList([
        { ...CHECKLISTS[0], description: '' },
        CHECKLISTS[1],
      ]);

      expect(screen.queryByTestId('canonical-set-item-description')).not.toBeInTheDocument();
    });

    it('uses the singular "1 coin" for one coin and the plural for 0', () => {
      renderList([
        { ...CHECKLISTS[0], id: 'one', name: 'A single', coinCount: 1 },
        { ...CHECKLISTS[0], id: 'zero', name: 'B none', coinCount: 0 },
      ]);

      const counts = screen.getAllByTestId('canonical-set-item-count').map((el) => el.textContent);
      expect(counts).toEqual(['1 coin', '0 coins']);
    });

    it('hides the chevron from assistive technology', () => {
      renderList();

      const link = within(screen.getAllByTestId('canonical-set-item')[0]).getByRole('link');
      expect(link.querySelector('[aria-hidden="true"]')).not.toBeNull();
    });
  });

  describe('criterion 13: Showing {n} of {total}', () => {
    it('shows the full count when nothing is filtered, in a polite live region', () => {
      renderList();

      const showing = screen.getByTestId('canonical-sets-showing');
      expect(showing).toHaveTextContent('Showing 4 of 4');
      expect(showing).toHaveAttribute('aria-live', 'polite');
    });

    it('counts the rows left after chip and search against all checklists', async () => {
      const user = userEvent.setup();
      renderList();

      await user.click(screen.getByTestId('canonical-sets-filter-small'));
      expect(screen.getByTestId('canonical-sets-showing')).toHaveTextContent('Showing 2 of 4');

      search('peace');
      expect(screen.getByTestId('canonical-sets-showing')).toHaveTextContent('Showing 1 of 4');
    });

    it('renders no pager', () => {
      renderList();

      expect(screen.queryByTestId('public-sets-pagination')).not.toBeInTheDocument();
    });
  });

  describe('criterion 14: no-match panels', () => {
    it('replaces the list and the showing line with a status panel for a search without results', () => {
      renderList();

      search('  zzz ');

      const panel = screen.getByTestId('canonical-sets-no-match');
      expect(panel).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists match “zzz”');
      expect(screen.getByTestId('canonical-sets-no-match-body')).toHaveTextContent('Try fewer words, or look in all 4 checklists.');
      expect(screen.getByTestId('canonical-sets-no-match-clear')).toHaveTextContent('Clear search and filter');
      expect(screen.queryByTestId('canonical-sets-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-showing')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-no-match-show-all')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-toolbar')).toBeInTheDocument();
    });

    it('puts the typed query in the title', () => {
      renderList();

      search('qqq');
      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists match “qqq”');
      search('www');
      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists match “www”');
    });

    it('clear resets the search and the chip, brings the list back and focuses the search', async () => {
      const user = userEvent.setup();
      renderList();

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      search('morgan');
      expect(screen.getByTestId('canonical-sets-no-match')).toBeInTheDocument();

      await user.click(screen.getByTestId('canonical-sets-no-match-clear'));

      expect(screen.queryByTestId('canonical-sets-no-match')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-search')).toHaveValue('');
      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getAllByTestId('canonical-set-item')).toHaveLength(4);
      expect(screen.getByTestId('canonical-sets-search')).toHaveFocus();
    });

    it('shows the size-group panel for an empty chip without a search', async () => {
      const user = userEvent.setup();
      renderList([CHECKLISTS[1], CHECKLISTS[3]]);

      await user.click(screen.getByTestId('canonical-sets-filter-large'));

      expect(screen.getByTestId('canonical-sets-no-match')).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists of this size');
      expect(screen.queryByTestId('canonical-sets-no-match-body')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-no-match-clear')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-no-match-show-all')).toHaveTextContent('Show all checklists');
      expect(screen.queryByTestId('canonical-sets-showing')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-toolbar')).toBeInTheDocument();
    });

    it('show all sets the chip back to All and focuses the All chip', async () => {
      const user = userEvent.setup();
      renderList([CHECKLISTS[1], CHECKLISTS[3]]);

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      await user.click(screen.getByTestId('canonical-sets-no-match-show-all'));

      expect(screen.queryByTestId('canonical-sets-no-match')).not.toBeInTheDocument();
      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getAllByTestId('canonical-set-item')).toHaveLength(2);
      expect(screen.getByTestId('canonical-sets-filter-all')).toHaveFocus();
    });

    it('treats a whitespace-only search with an empty chip as the size-group case', async () => {
      const user = userEvent.setup();
      renderList([CHECKLISTS[1], CHECKLISTS[3]]);

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      search('   ');

      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists of this size');
      expect(screen.getByTestId('canonical-sets-no-match-show-all')).toBeInTheDocument();
    });

    it('prefers the search wording when both a search and an empty chip are active', async () => {
      const user = userEvent.setup();
      renderList([CHECKLISTS[1], CHECKLISTS[3]]);

      await user.click(screen.getByTestId('canonical-sets-filter-large'));
      search('peace');

      expect(screen.getByTestId('canonical-sets-no-match-title')).toHaveTextContent('No checklists match “peace”');
      expect(screen.getByTestId('canonical-sets-no-match-clear')).toBeInTheDocument();
    });
  });

  describe('criterion 25: states without a toolbar keep their copy', () => {
    it('keeps the empty message with no showing line', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ data: [] as never }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('canonical-sets-showing')).not.toBeInTheDocument();
    });

    it('lists two older fixtures without coinCount and still shows the toolbar', () => {
      useCanonicalSetsMock.mockReturnValue(queryResult({ data: SETS as never }));
      render(<CanonicalSetsListView />);

      expect(screen.getByTestId('canonical-sets-toolbar')).toBeInTheDocument();
      expect(screen.getAllByTestId('canonical-set-item')).toHaveLength(2);
    });
  });
});
