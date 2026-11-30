/**
 * Tests for: DashboardPage (My sets)
 * Contract source: runs/run_20260721_161448/plan.md § Interface Contract → Component: DashboardPage (MODIFY)
 *                   runs/run_20261011_095624/plan.md § Interface Contract → Page: DashboardPage (MODIFY)
 *                   runs/run_20261018_105617/plan.md § Interface Contract → Page: DashboardPage
 *                   runs/run_20261125_225035/plan.md § Interface Contract → Page: DashboardPage (MODIFY)
 *                   runs/run_20261129_232630/plan.md § Interface Contract → Page: DashboardPage (MODIFY)
 * Covers criteria: #14 (from run_20261011_095624's prd.md: set-deleted notice);
 *                  #1, #4, #5, #6, #7, #8, #9 (from run_20261018_105617's prd.md);
 *                  #7, #8, #9, #11 (from run_20261125_225035's prd.md: browse links gone, Want list buttons);
 *                  #1, #3, #6, #7, #8, #9, #10, #11, #12, #13, #18 (from run_20261129_232630's prd.md:
 *                  compact list, toolbar, chips, search, no-match panel, live region, loading, remount reset)
 *
 * This file replaces the earlier dashboard test: the old stat tiles (dashboard-stat-*), list
 * (dashboard-set-list, dashboard-set-completion), per-set /gaps queries and dashboard-new-set-cta
 * are gone, so their assertions are removed. The auth redirect and the set-deleted notice tests are
 * carried over.
 *
 * The page now takes its data from useUserSets() and useSetsSummary() (both mocked here) and
 * MySetsEmpty calls useCanonicalSets() (mocked as well), so no QueryClientProvider is needed.
 * Fixture-only change (run_20261102_194108): the UserSetListItem factory gains `minGrade: null`.
 *
 * run_20261125_225035: dashboard-browse-link and dashboard-browse-link-mobile are removed (asserted
 * gone); dashboard-want-list-button (desktop header row) and dashboard-want-list-button-mobile
 * are added. jsdom applies no Tailwind, so both are in the DOM together when sets are loaded.
 *
 * run_20261129_232630: the SetCard grid (dashboard-set-grid, set-card*) is replaced by the compact list
 * (dashboard-list, set-row*), so those assertions are rewritten. The phone Want list button now sits in the
 * header row. New describe blocks cover the toolbar, chips, search, no-match panel, live region, loading
 * shape, one-set layout and the reset on remount. Search text is entered with fireEvent.change.
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { CanonicalSetSummary, UserSetListItem, UserSetsSummaryResponse } from '@coin-collector/shared';
import DashboardPage from '@/app/dashboard/page';
import { useSetsSummary, useUserSets } from '@/lib/hooks/use-user-sets';
import { useCanonicalSets } from '@/lib/hooks/use-canonical-sets';
import { setStoredToken } from '@/lib/auth-token';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { LOCALE_STORAGE_KEY } from '@/lib/i18n/types';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useUserSets: vi.fn(),
  useSetsSummary: vi.fn(),
}));

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSets: vi.fn(),
}));

const useUserSetsMock = vi.mocked(useUserSets);
const useSetsSummaryMock = vi.mocked(useSetsSummary);
const useCanonicalSetsMock = vi.mocked(useCanonicalSets);

const setsRefetch = vi.fn();
const summaryRefetch = vi.fn();

function setsResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: setsRefetch,
    ...overrides,
  } as unknown as ReturnType<typeof useUserSets>;
}

function summaryResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    refetch: summaryRefetch,
    ...overrides,
  } as unknown as ReturnType<typeof useSetsSummary>;
}

function canonicalResult(overrides: Record<string, unknown> = {}) {
  return { data: [], isLoading: false, isError: false, ...overrides } as unknown as ReturnType<
    typeof useCanonicalSets
  >;
}

function makeSet(over: Partial<UserSetListItem> & Pick<UserSetListItem, 'id' | 'name'>): UserSetListItem {
  return {
    userId: 'user-1',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ownedCount: 0,
    totalCount: 10,
    firstMissing: null,
    ...over,
  };
}

// closest: bravo, alpha, charlie; name: alpha, bravo, charlie; recent: alpha, charlie, bravo;
// most missing: charlie, alpha, bravo. Each sort gives a different order.
const BRAVO = makeSet({
  id: 's-bravo',
  name: 'Bravo Set',
  ownedCount: 8,
  totalCount: 10,
  firstMissing: 'Odesa Oblast',
  clonedFromCanonicalId: 'cs-1',
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
});
const CHARLIE = makeSet({
  id: 's-charlie',
  name: 'Charlie Set',
  ownedCount: 2,
  totalCount: 10,
  firstMissing: 'Kyiv Oblast',
  clonedFromUserSetId: 'us-9',
  updatedAt: new Date('2026-03-01T00:00:00.000Z'),
});
const ALPHA = makeSet({
  id: 's-alpha',
  name: 'Alpha Set',
  ownedCount: 5,
  totalCount: 10,
  firstMissing: null,
  updatedAt: new Date('2026-04-01T00:00:00.000Z'),
});
const SETS = [BRAVO, CHARLIE, ALPHA];

// One complete and one empty set added to SETS: All 5, In progress 3, Complete 1, Empty 1.
const DONE = makeSet({ id: 's-done', name: 'Done Coins', ownedCount: 4, totalCount: 4 });
const EMPTY = makeSet({ id: 's-empty', name: 'Empty Coins', ownedCount: 0, totalCount: 0 });
const MIXED = [BRAVO, CHARLIE, ALPHA, DONE, EMPTY];

const SUMMARY: UserSetsSummaryResponse = {
  uniqueMissingCount: 15,
  collectionCount: 40,
  suggestedSet: null,
};

const SUGGESTION = { id: 'cs-7', name: 'Lincoln Wheat Cents', coinCount: 187, ownedCount: 9 };

function checklist(id: string, name: string, coinCount: number): CanonicalSetSummary {
  return { id, name, description: null, source: 'admin', templateVersion: '1', coinCount };
}

function renderDashboard() {
  return render(<DashboardPage />);
}

function mockLoaded(sets: UserSetListItem[], summary: UserSetsSummaryResponse = SUMMARY) {
  useUserSetsMock.mockReturnValue(setsResult({ data: sets }));
  useSetsSummaryMock.mockReturnValue(summaryResult({ data: summary }));
}

function renderedNames() {
  return screen
    .getAllByTestId('dashboard-set-item')
    .map((item) => within(item).getByTestId('set-row-name').textContent);
}

function search(value: string) {
  fireEvent.change(screen.getByTestId('dashboard-search'), { target: { value } });
}

function chip(id: 'all' | 'in-progress' | 'complete' | 'empty') {
  return screen.getByTestId(`dashboard-filter-${id}`);
}

function pressedChips() {
  return (['all', 'in-progress', 'complete', 'empty'] as const).filter(
    (id) => chip(id).getAttribute('aria-pressed') === 'true',
  );
}

describe('DashboardPage', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    replaceMock.mockClear();
    setsRefetch.mockReset();
    summaryRefetch.mockReset();
    useUserSetsMock.mockReset();
    useSetsSummaryMock.mockReset();
    useCanonicalSetsMock.mockReset();
    useCanonicalSetsMock.mockReturnValue(canonicalResult());
  });

  describe('auth gating (unchanged from Day 1)', () => {
    it('does not render dashboard content and redirects to /login when no token is present', async () => {
      mockLoaded([]);
      renderDashboard();

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/login');
      });
      expect(screen.queryByTestId('dashboard-page')).not.toBeInTheDocument();
    });
  });

  describe('criterion 1: header', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('renders the "My sets" title', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const title = await screen.findByTestId('dashboard-title');
      expect(title.tagName).toBe('H1');
      expect(title).toHaveTextContent('My sets');
    });

    it('shows "{n} sets" for several sets', async () => {
      mockLoaded(SETS);
      renderDashboard();

      expect(await screen.findByTestId('dashboard-set-count')).toHaveTextContent(/^3 sets$/);
    });

    it('shows the singular "1 set" for one set', async () => {
      mockLoaded([ALPHA]);
      renderDashboard();

      expect(await screen.findByTestId('dashboard-set-count')).toHaveTextContent(/^1 set$/);
    });

    it('links to the Want list and the New set flow', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const wantList = await screen.findByTestId('dashboard-want-list-button');
      expect(wantList).toHaveAttribute('href', '/want-list');
      expect(wantList).toHaveTextContent('Want list');
      const newSet = screen.getByTestId('dashboard-new-set');
      expect(newSet).toHaveAttribute('href', '/sets/new');
      expect(newSet).toHaveTextContent('New set');
    });

    it('puts the Want list button before New set in the same row', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const wantList = await screen.findByTestId('dashboard-want-list-button');
      const newSet = screen.getByTestId('dashboard-new-set');
      expect(wantList.parentElement).toBe(newSet.parentElement);
      expect(wantList.compareDocumentPosition(newSet) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows the Want list button with a single set as well as several', async () => {
      mockLoaded([ALPHA]);
      renderDashboard();

      expect(await screen.findByTestId('dashboard-want-list-button')).toHaveAttribute('href', '/want-list');
    });

    it('no longer renders the browse links', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.queryByTestId('dashboard-browse-link')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-browse-link-mobile')).not.toBeInTheDocument();
      expect(screen.queryByText(/Browse checklists/)).not.toBeInTheDocument();
    });

    it('keeps the header actions during loading and error, without the phone Want list button', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ isLoading: true }));
      useSetsSummaryMock.mockReturnValue(summaryResult({ isLoading: true }));
      const { unmount } = renderDashboard();
      expect(await screen.findByTestId('dashboard-new-set')).toBeInTheDocument();
      expect(screen.getByTestId('dashboard-want-list-button')).toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-want-list-button-mobile')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-browse-link')).not.toBeInTheDocument();
      unmount();

      useUserSetsMock.mockReturnValue(setsResult({ isError: true }));
      useSetsSummaryMock.mockReturnValue(summaryResult());
      renderDashboard();
      expect(await screen.findByTestId('dashboard-new-set')).toBeInTheDocument();
      expect(screen.getByTestId('dashboard-want-list-button')).toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-want-list-button-mobile')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-browse-link')).not.toBeInTheDocument();
    });

    it('does not show the old stat tiles or list markup', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-page');
      for (const id of [
        'dashboard-stat-sets',
        'dashboard-stat-coins-owned',
        'dashboard-stat-average-completion',
        'dashboard-set-list',
        'dashboard-set-completion',
        'dashboard-new-set-cta',
      ]) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
    });

    it('shows the phone Want list button in the header row, above the summary', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const mobileButton = await screen.findByTestId('dashboard-want-list-button-mobile');
      expect(mobileButton).toHaveAttribute('href', '/want-list');
      expect(mobileButton).toHaveTextContent('Want list');
      expect(mobileButton.compareDocumentPosition(screen.getByTestId('dashboard-summary'))).toBe(
        Node.DOCUMENT_POSITION_FOLLOWING,
      );
      expect(mobileButton.compareDocumentPosition(screen.getByTestId('dashboard-title'))).toBe(
        Node.DOCUMENT_POSITION_PRECEDING,
      );
      expect(mobileButton).not.toBe(screen.getByTestId('dashboard-want-list-button'));
      expect(screen.getByTestId('dashboard-toolbar')).not.toContainElement(mobileButton);
    });

    it('has no "Your sets" heading row any more', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.queryByText('Your sets')).not.toBeInTheDocument();
    });
  });

  describe('criterion 1: Spanish', () => {
    it('localizes the title, New set action and sort labels when es is stored', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
      setStoredToken('tok-abc');
      mockLoaded(SETS);
      render(
        <I18nProvider>
          <DashboardPage />
        </I18nProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-title')).toHaveTextContent('Mis colecciones');
      });
      expect(screen.getByTestId('dashboard-new-set')).not.toHaveTextContent('New set');
      const labels = within(screen.getByTestId('dashboard-sort'))
        .getAllByRole('option')
        .map((o) => o.textContent);
      expect(labels).toHaveLength(4);
      const english = ['Closest to complete', 'Recently updated', 'Name A–Z', 'Most missing'];
      for (let i = 0; i < english.length; i++) {
        expect(labels[i]).not.toBe(english[i]);
      }
    });

    it('shows "Lista de faltantes" on both Want list buttons when es is stored', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
      setStoredToken('tok-abc');
      mockLoaded(SETS);
      render(
        <I18nProvider>
          <DashboardPage />
        </I18nProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-want-list-button')).toHaveTextContent('Lista de faltantes');
      });
      expect(screen.getByTestId('dashboard-want-list-button')).not.toHaveTextContent('Want list');
      expect(screen.getByTestId('dashboard-want-list-button-mobile')).toHaveTextContent('Lista de faltantes');
      expect(screen.getByTestId('dashboard-want-list-button')).toHaveAttribute('href', '/want-list');
    });

    it('localizes the search, chips and results text when es is stored', async () => {
      localStorage.setItem(LOCALE_STORAGE_KEY, 'es');
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
      render(
        <I18nProvider>
          <DashboardPage />
        </I18nProvider>,
      );

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-title')).toHaveTextContent('Mis colecciones');
      });
      expect(screen.getByTestId('dashboard-search')).toHaveAttribute('placeholder', 'Buscar en tus colecciones');
      expect(screen.getByTestId('dashboard-filter')).toHaveAttribute('aria-label', 'Filtrar por progreso');
      expect(chip('all')).toHaveTextContent('Todas');
      expect(chip('in-progress')).toHaveTextContent('En curso');
      expect(chip('complete')).toHaveTextContent('Completas');
      expect(chip('empty')).toHaveTextContent('Vacías');
    });
  });

  describe('criterion 4: summary strip', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('renders the three tiles with values from the summary', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-summary');
      expect(screen.getByTestId('dashboard-tile-missing-value')).toHaveTextContent(/^15$/);
      expect(screen.getByTestId('dashboard-tile-collection-value')).toHaveTextContent(/^40$/);
      expect(screen.getByTestId('dashboard-tile-closest-name')).toHaveTextContent('Bravo Set');
    });

    it('shows the closest set coins-to-go detail', async () => {
      mockLoaded(SETS);
      renderDashboard();

      expect(await screen.findByTestId('dashboard-tile-closest-detail')).toHaveTextContent(
        '2 coins to go · Odesa Oblast',
      );
    });

    it('renders the phone strip with the missing count and the closest set', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-summary');
      expect(screen.getByTestId('dashboard-strip-phone')).toBeInTheDocument();
      expect(screen.getByTestId('dashboard-strip-missing')).toHaveTextContent('15 coins missing');
      const closest = screen.getByTestId('dashboard-strip-closest');
      expect(closest).toHaveAttribute('href', '/sets/s-bravo');
      expect(closest).toHaveTextContent('Closest: Bravo Set · 2 to go');
    });
  });

  describe('criterion 3, 5: compact list', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('renders one row per set inside one list box, each linking to /sets/{id}', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      const items = screen.getAllByTestId('dashboard-set-item');
      expect(items).toHaveLength(3);
      for (const item of items) {
        expect(within(item).getAllByTestId('set-row')).toHaveLength(1);
      }
      const hrefs = Object.fromEntries(
        items.map((item) => {
          const row = within(item).getByTestId('set-row');
          return [within(row).getByTestId('set-row-name').textContent, row.getAttribute('href')];
        }),
      );
      expect(hrefs).toEqual({
        'Bravo Set': '/sets/s-bravo',
        'Charlie Set': '/sets/s-charlie',
        'Alpha Set': '/sets/s-alpha',
      });
      expect(screen.getAllByTestId('dashboard-list')).toHaveLength(1);
      expect(screen.getByTestId('dashboard-list').tagName).toBe('UL');
      expect(items[0].tagName).toBe('LI');
    });

    it('no longer renders the card grid', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      for (const id of ['dashboard-set-grid', 'set-card', 'set-card-link', 'set-card-skeleton']) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
    });

    it('feeds each row its own progress and next missing coin', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      // Default order is closest to complete: Bravo, Alpha, Charlie.
      const [bravo, alpha, charlie] = screen.getAllByTestId('dashboard-set-item');
      expect(within(bravo).getByTestId('set-row-owned')).toHaveTextContent(/^8 of 10 owned$/);
      expect(within(bravo).getByTestId('set-row-percent')).toHaveTextContent(/^80%$/);
      expect(within(bravo).getByTestId('set-row-next')).toHaveTextContent('Odesa Oblast');
      expect(within(bravo).getByTestId('badge')).toHaveTextContent('2 missing');

      expect(within(charlie).getByTestId('set-row-owned')).toHaveTextContent(/^2 of 10 owned$/);
      expect(within(charlie).getByTestId('set-row-next')).toHaveTextContent('Kyiv Oblast');
      expect(within(charlie).getByTestId('badge')).toHaveTextContent('8 missing');

      expect(within(alpha).queryByTestId('set-row-next')).not.toBeInTheDocument();
      expect(within(alpha).getByTestId('badge')).toHaveTextContent('5 missing');
    });

    it('shows the complete state for a complete set', async () => {
      mockLoaded([makeSet({ id: 's-done', name: 'Done Set', ownedCount: 4, totalCount: 4 })]);
      renderDashboard();

      const row = await screen.findByTestId('set-row');
      expect(row).toHaveAttribute('data-status', 'complete');
      expect(within(row).getByTestId('badge')).toHaveAttribute('data-variant', 'complete');
    });

    it('shows the "No coins yet" pill for an empty set and a missing badge for one with none owned', async () => {
      mockLoaded([EMPTY, makeSet({ id: 's-none', name: 'None Owned', ownedCount: 0, totalCount: 6 })]);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      const rows = screen.getAllByTestId('set-row');
      const empty = rows.find((row) => within(row).getByTestId('set-row-name').textContent === 'Empty Coins');
      const none = rows.find((row) => within(row).getByTestId('set-row-name').textContent === 'None Owned');
      expect(empty).toBeDefined();
      expect(none).toBeDefined();
      expect(empty).toHaveAttribute('data-status', 'empty');
      expect(within(empty as HTMLElement).getByTestId('set-row-no-coins')).toHaveTextContent('No coins yet');
      expect(within(empty as HTMLElement).queryByTestId('badge')).not.toBeInTheDocument();
      expect(none).toHaveAttribute('data-status', 'in-progress');
      expect(within(none as HTMLElement).getByTestId('badge')).toHaveTextContent('6 missing');
    });

    it('labels the source of cloned sets and leaves scratch sets unlabeled', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      // Default order is closest to complete: Bravo, Alpha, Charlie.
      const [bravo, alpha, charlie] = screen.getAllByTestId('dashboard-set-item');
      expect(within(bravo).getByTestId('set-row-source')).toHaveTextContent('From curated checklist');
      expect(within(charlie).getByTestId('set-row-source')).toHaveTextContent('From a collector’s set');
      expect(within(alpha).queryByTestId('set-row-source')).not.toBeInTheDocument();
    });
  });

  describe('criterion 6: sorting', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(SETS);
    });

    it('offers the four sorts in order and defaults to closest to complete', async () => {
      renderDashboard();

      const select = await screen.findByTestId('dashboard-sort');
      expect(select.tagName).toBe('SELECT');
      const options = within(select).getAllByRole('option');
      expect(options.map((o) => o.getAttribute('value'))).toEqual(['closest', 'recent', 'name', 'most-missing']);
      expect(options.map((o) => o.textContent)).toEqual([
        'Closest to complete',
        'Recently updated',
        'Name A–Z',
        'Most missing',
      ]);
      expect(select).toHaveValue('closest');
    });

    it('orders by closest to complete by default', async () => {
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(renderedNames()).toEqual(['Bravo Set', 'Alpha Set', 'Charlie Set']);
    });

    it('reorders by name A to Z', async () => {
      renderDashboard();

      fireEvent.change(await screen.findByTestId('dashboard-sort'), { target: { value: 'name' } });

      expect(renderedNames()).toEqual(['Alpha Set', 'Bravo Set', 'Charlie Set']);
    });

    it('reorders by recently updated', async () => {
      renderDashboard();

      fireEvent.change(await screen.findByTestId('dashboard-sort'), { target: { value: 'recent' } });

      expect(renderedNames()).toEqual(['Alpha Set', 'Charlie Set', 'Bravo Set']);
    });

    it('reorders by most missing', async () => {
      renderDashboard();

      fireEvent.change(await screen.findByTestId('dashboard-sort'), { target: { value: 'most-missing' } });

      expect(renderedNames()).toEqual(['Charlie Set', 'Alpha Set', 'Bravo Set']);
    });

    it('goes back to closest when selected again', async () => {
      renderDashboard();
      const select = await screen.findByTestId('dashboard-sort');

      fireEvent.change(select, { target: { value: 'name' } });
      fireEvent.change(select, { target: { value: 'closest' } });

      expect(renderedNames()).toEqual(['Bravo Set', 'Alpha Set', 'Charlie Set']);
    });
  });

  describe('run_20261129_232630 criterion 1, 14: toolbar', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('renders the toolbar between the summary and the list when there are 2 or more sets', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const toolbar = await screen.findByTestId('dashboard-toolbar');
      const summary = screen.getByTestId('dashboard-summary');
      const list = screen.getByTestId('dashboard-list');
      expect(summary.compareDocumentPosition(toolbar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(toolbar.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(within(toolbar).getByTestId('dashboard-search')).toBeInTheDocument();
      expect(within(toolbar).getByTestId('dashboard-filter')).toBeInTheDocument();
      expect(within(toolbar).getByTestId('dashboard-sort')).toBeInTheDocument();
    });

    it('renders the toolbar for exactly 2 sets', async () => {
      mockLoaded([ALPHA, BRAVO]);
      renderDashboard();

      expect(await screen.findByTestId('dashboard-toolbar')).toBeInTheDocument();
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(2);
    });

    it('gives the search field an accessible name and placeholder', async () => {
      mockLoaded(SETS);
      renderDashboard();

      const input = await screen.findByTestId('dashboard-search');
      expect(input.tagName).toBe('INPUT');
      expect(input).toHaveAttribute('type', 'search');
      expect(input).toHaveAttribute('placeholder', 'Search your sets');
      expect(screen.getByRole('searchbox', { name: 'Search your sets' })).toBe(input);
      expect(input).toHaveValue('');
    });

    it('renders the chip group with its label and the four chips in order', async () => {
      mockLoaded(MIXED);
      renderDashboard();

      const group = await screen.findByTestId('dashboard-filter');
      expect(group).toHaveAttribute('role', 'group');
      expect(group).toHaveAttribute('aria-label', 'Filter by progress');
      const buttons = within(group).getAllByRole('button');
      expect(buttons.map((b) => b.getAttribute('data-testid'))).toEqual([
        'dashboard-filter-all',
        'dashboard-filter-in-progress',
        'dashboard-filter-complete',
        'dashboard-filter-empty',
      ]);
      expect(chip('all')).toHaveTextContent('All');
      expect(chip('in-progress')).toHaveTextContent('In progress');
      expect(chip('complete')).toHaveTextContent('Complete');
      expect(chip('empty')).toHaveTextContent('Empty');
      for (const b of buttons) {
        expect(b).toHaveAttribute('type', 'button');
      }
    });

    it('has no toolbar, search, chips or sort for a single set', async () => {
      mockLoaded([ALPHA]);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      for (const id of [
        'dashboard-toolbar',
        'dashboard-search',
        'dashboard-filter',
        'dashboard-filter-all',
        'dashboard-sort',
        'dashboard-results-status',
      ]) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
    });
  });

  describe('run_20261129_232630 criterion 7: status chips', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
    });

    it('presses "All" initially and shows every set', async () => {
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(pressedChips()).toEqual(['all']);
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);
    });

    it('shows each chip count over all sets', async () => {
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.getByTestId('dashboard-filter-all-count')).toHaveTextContent(/^5$/);
      expect(screen.getByTestId('dashboard-filter-in-progress-count')).toHaveTextContent(/^3$/);
      expect(screen.getByTestId('dashboard-filter-complete-count')).toHaveTextContent(/^1$/);
      expect(screen.getByTestId('dashboard-filter-empty-count')).toHaveTextContent(/^1$/);
    });

    it('shows different counts for a different list, counting a none-owned set as in progress', async () => {
      mockLoaded([
        makeSet({ id: 'a', name: 'A Set', ownedCount: 0, totalCount: 5 }),
        makeSet({ id: 'b', name: 'B Set', ownedCount: 0, totalCount: 5 }),
        makeSet({ id: 'c', name: 'C Set', ownedCount: 3, totalCount: 3 }),
      ]);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.getByTestId('dashboard-filter-all-count')).toHaveTextContent(/^3$/);
      expect(screen.getByTestId('dashboard-filter-in-progress-count')).toHaveTextContent(/^2$/);
      expect(screen.getByTestId('dashboard-filter-complete-count')).toHaveTextContent(/^1$/);
      expect(screen.getByTestId('dashboard-filter-empty-count')).toHaveTextContent(/^0$/);
    });

    it('filters to in-progress sets and presses only that chip', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('in-progress'));

      expect(pressedChips()).toEqual(['in-progress']);
      expect(renderedNames()).toEqual(['Bravo Set', 'Alpha Set', 'Charlie Set']);
    });

    it('filters to complete sets', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('complete'));

      expect(pressedChips()).toEqual(['complete']);
      expect(renderedNames()).toEqual(['Done Coins']);
      expect(within(screen.getByTestId('set-row')).getByTestId('badge')).toHaveAttribute('data-variant', 'complete');
    });

    it('filters to empty sets', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('empty'));

      expect(pressedChips()).toEqual(['empty']);
      expect(renderedNames()).toEqual(['Empty Coins']);
    });

    it('goes back to every set when "All" is pressed again', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('complete'));
      fireEvent.click(chip('all'));

      expect(pressedChips()).toEqual(['all']);
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);
    });

    it('leaves the chip counts unchanged by a chip change and by a search', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('complete'));
      search('done');

      expect(screen.getByTestId('dashboard-filter-all-count')).toHaveTextContent(/^5$/);
      expect(screen.getByTestId('dashboard-filter-in-progress-count')).toHaveTextContent(/^3$/);
      expect(screen.getByTestId('dashboard-filter-complete-count')).toHaveTextContent(/^1$/);
      expect(screen.getByTestId('dashboard-filter-empty-count')).toHaveTextContent(/^1$/);
    });
  });

  describe('run_20261129_232630 criterion 6: search', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('filters the rows as the user types, ignoring case', async () => {
      mockLoaded(MIXED);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('BRAVO');
      expect(renderedNames()).toEqual(['Bravo Set']);

      search('charlie');
      expect(renderedNames()).toEqual(['Charlie Set']);
    });

    it('matches a substring anywhere in the name and trims the query', async () => {
      mockLoaded(MIXED);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('  oins  ');

      expect(renderedNames()).toEqual(['Done Coins', 'Empty Coins']);
    });

    it('matches the whole query, not word by word', async () => {
      mockLoaded(MIXED);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('bravo set');
      expect(renderedNames()).toEqual(['Bravo Set']);

      search('set bravo');
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(screen.getByTestId('dashboard-no-match')).toBeInTheDocument();
    });

    it('ignores diacritics: "coleccion" finds "Colección de Plata"', async () => {
      mockLoaded([...SETS, makeSet({ id: 's-col', name: 'Colección de Plata', ownedCount: 1, totalCount: 3 })]);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('coleccion');

      expect(renderedNames()).toEqual(['Colección de Plata']);
    });

    it('shows every set again for an empty or whitespace-only query', async () => {
      mockLoaded(MIXED);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('bravo');
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(1);

      search('   ');
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);

      search('bravo');
      search('');
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);
    });
  });

  describe('run_20261129_232630 criterion 8: chip, then search, then sort', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
    });

    it('applies the chip before the search', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('coins');
      expect(renderedNames()).toEqual(['Done Coins', 'Empty Coins']);

      fireEvent.click(chip('in-progress'));
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(screen.getByTestId('dashboard-no-match')).toBeInTheDocument();

      fireEvent.click(chip('complete'));
      expect(renderedNames()).toEqual(['Done Coins']);
    });

    it('sorts the filtered rows without duplicates', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('in-progress'));
      search('set');
      fireEvent.change(screen.getByTestId('dashboard-sort'), { target: { value: 'most-missing' } });

      expect(renderedNames()).toEqual(['Charlie Set', 'Alpha Set', 'Bravo Set']);

      fireEvent.change(screen.getByTestId('dashboard-sort'), { target: { value: 'name' } });

      const names = renderedNames();
      expect(names).toEqual(['Alpha Set', 'Bravo Set', 'Charlie Set']);
      expect(new Set(names).size).toBe(names.length);
    });

    it('keeps the filter when the sort changes', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('alpha');
      fireEvent.change(screen.getByTestId('dashboard-sort'), { target: { value: 'name' } });

      expect(renderedNames()).toEqual(['Alpha Set']);
    });
  });

  describe('run_20261129_232630 criterion 9: no-match panel', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
    });

    it('replaces the list with a status panel naming the trimmed query and the total', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('  zzz  ');

      const panel = screen.getByTestId('dashboard-no-match');
      expect(panel).toHaveAttribute('role', 'status');
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(within(panel).getByTestId('dashboard-no-match-title')).toHaveTextContent(/^No sets match “zzz”$/);
      expect(within(panel).getByTestId('dashboard-no-match-body')).toHaveTextContent(
        'Try fewer words, or look in all 5 sets.',
      );
      expect(within(panel).getByTestId('dashboard-no-match-clear')).toHaveTextContent('Clear search and filter');
      expect(screen.queryByTestId('dashboard-no-match-show-all')).not.toBeInTheDocument();
    });

    it('counts all the user\'s sets in the body, not the active chip', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('complete'));
      search('qqq');

      expect(screen.getByTestId('dashboard-no-match-title')).toHaveTextContent('No sets match “qqq”');
      expect(screen.getByTestId('dashboard-no-match-body')).toHaveTextContent('look in all 5 sets');
    });

    it('"Clear search and filter" empties the search, selects All and restores the list', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');
      fireEvent.click(chip('complete'));
      search('zzz');

      fireEvent.click(screen.getByTestId('dashboard-no-match-clear'));

      expect(screen.getByTestId('dashboard-search')).toHaveValue('');
      expect(pressedChips()).toEqual(['all']);
      expect(screen.queryByTestId('dashboard-no-match')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);
      await waitFor(() => {
        expect(screen.getByTestId('dashboard-search')).toHaveFocus();
      });
    });

    it('shows the "No sets in this group" panel when a chip has no sets and there is no search', async () => {
      mockLoaded(SETS);
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('complete'));

      const panel = screen.getByTestId('dashboard-no-match');
      expect(panel).toHaveAttribute('role', 'status');
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(within(panel).getByTestId('dashboard-no-match-title')).toHaveTextContent('No sets in this group');
      expect(within(panel).getByTestId('dashboard-no-match-show-all')).toHaveTextContent('Show all sets');
      expect(screen.queryByTestId('dashboard-no-match-body')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-no-match-clear')).not.toBeInTheDocument();
    });

    it('"Show all sets" selects All, restores the list and focuses the All chip', async () => {
      mockLoaded(SETS);
      renderDashboard();
      await screen.findByTestId('dashboard-list');
      fireEvent.click(chip('empty'));

      fireEvent.click(screen.getByTestId('dashboard-no-match-show-all'));

      expect(pressedChips()).toEqual(['all']);
      expect(screen.queryByTestId('dashboard-no-match')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(3);
      await waitFor(() => {
        expect(chip('all')).toHaveFocus();
      });
    });

    it('does not show the panel while rows match', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('bravo');

      expect(screen.queryByTestId('dashboard-no-match')).not.toBeInTheDocument();
      expect(screen.getByTestId('dashboard-list')).toBeInTheDocument();
    });
  });

  describe('run_20261129_232630 criterion 10: live region', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
    });

    it('is a polite live region that is empty on first render', async () => {
      renderDashboard();

      const status = await screen.findByTestId('dashboard-results-status');
      expect(status).toHaveAttribute('aria-live', 'polite');
      expect(status.textContent).toBe('');
    });

    it('announces "Showing {n} of {total} sets" after a search', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('bravo');
      expect(screen.getByTestId('dashboard-results-status')).toHaveTextContent('Showing 1 of 5 sets');

      search('coins');
      expect(screen.getByTestId('dashboard-results-status')).toHaveTextContent('Showing 2 of 5 sets');
    });

    it('announces after a chip change, with the total of all sets rather than the chip count', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.click(chip('in-progress'));

      expect(screen.getByTestId('dashboard-results-status')).toHaveTextContent('Showing 3 of 5 sets');
    });

    it('announces zero rows for a search with no match', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      search('zzz');

      expect(screen.getByTestId('dashboard-results-status')).toHaveTextContent('Showing 0 of 5 sets');
    });

    it('announces after the no-match buttons restore the list', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');
      search('zzz');

      fireEvent.click(screen.getByTestId('dashboard-no-match-clear'));

      expect(screen.getByTestId('dashboard-results-status')).toHaveTextContent('Showing 5 of 5 sets');
    });

    it('stays empty when only the sort changes', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');

      fireEvent.change(screen.getByTestId('dashboard-sort'), { target: { value: 'name' } });

      expect(screen.getByTestId('dashboard-results-status').textContent).toBe('');
    });

    it('keeps the last announcement when the sort changes after a search', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');
      search('bravo');
      const before = screen.getByTestId('dashboard-results-status').textContent;

      fireEvent.change(screen.getByTestId('dashboard-sort'), { target: { value: 'recent' } });

      expect(before).toBe('Showing 1 of 5 sets');
      expect(screen.getByTestId('dashboard-results-status').textContent).toBe(before);
    });
  });

  describe('run_20261129_232630 criterion 13: local state resets on remount', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded(MIXED);
    });

    it('starts with an empty search and "All" after an unmount and a fresh render', async () => {
      const first = renderDashboard();
      await screen.findByTestId('dashboard-list');
      fireEvent.click(chip('complete'));
      search('done');
      expect(screen.getByTestId('dashboard-search')).toHaveValue('done');
      expect(pressedChips()).toEqual(['complete']);
      first.unmount();

      renderDashboard();

      expect(await screen.findByTestId('dashboard-search')).toHaveValue('');
      expect(pressedChips()).toEqual(['all']);
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(5);
      expect(screen.getByTestId('dashboard-results-status').textContent).toBe('');
    });

    it('does not write the search or chip to storage', async () => {
      renderDashboard();
      await screen.findByTestId('dashboard-list');
      const before = { local: localStorage.length, session: sessionStorage.length };

      search('bravo');
      fireEvent.click(chip('in-progress'));

      expect(localStorage.length).toBe(before.local);
      expect(sessionStorage.length).toBe(before.session);
    });
  });

  describe('run_20261129_232630 criterion 12: one set and the next-set suggestion', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('shows the suggestion below a single row', async () => {
      mockLoaded([ALPHA], { ...SUMMARY, suggestedSet: SUGGESTION });
      renderDashboard();

      expect(await screen.findByTestId('dashboard-suggestion')).toBeInTheDocument();
      expect(screen.getByTestId('dashboard-suggestion-name')).toHaveTextContent('Lincoln Wheat Cents');
      expect(screen.getByTestId('dashboard-suggestion-body')).toHaveTextContent('You already own 9 of them');
      expect(screen.getByTestId('dashboard-suggestion-cta')).toHaveAttribute(
        'href',
        '/sets/new?cloneFrom=canonical&cloneFromId=cs-7',
      );
      expect(screen.getAllByTestId('dashboard-set-item')).toHaveLength(1);
      expect(
        screen.getByTestId('dashboard-list').compareDocumentPosition(screen.getByTestId('dashboard-suggestion')) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
    });

    it('shows only the single row when the API has no candidate', async () => {
      mockLoaded([ALPHA], { ...SUMMARY, suggestedSet: null });
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.getAllByTestId('set-row')).toHaveLength(1);
      expect(screen.queryByTestId('dashboard-suggestion')).not.toBeInTheDocument();
    });

    it('hides the suggestion when there is more than one set, even if the API returned one', async () => {
      mockLoaded(SETS, { ...SUMMARY, suggestedSet: SUGGESTION });
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.queryByTestId('dashboard-suggestion')).not.toBeInTheDocument();
    });
  });

  describe('criterion 8: zero sets', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
      mockLoaded([]);
      useCanonicalSetsMock.mockReturnValue(
        canonicalResult({
          data: [
            checklist('c1', 'First', 10),
            checklist('c2', 'Second', 50),
            checklist('c3', 'Third', 30),
            checklist('c4', 'Fourth', 20),
          ],
        }),
      );
    });

    it('renders the empty state with the curated action and the popular checklists', async () => {
      renderDashboard();

      const empty = await screen.findByTestId('dashboard-empty');
      expect(within(empty).getByTestId('dashboard-empty-curated-cta')).toHaveAttribute('href', '/sets/new');
      expect(within(empty).getAllByTestId('dashboard-popular-item')).toHaveLength(3);
      expect(within(empty).getByTestId('dashboard-empty-blank-link')).toHaveAttribute('href', '/sets/new');
    });

    it('does not render the strip, toolbar, list, count, sort or header actions', async () => {
      renderDashboard();

      await screen.findByTestId('dashboard-empty');
      expect(screen.getByTestId('dashboard-title')).toHaveTextContent('My sets');
      for (const id of [
        'dashboard-summary',
        'dashboard-set-count',
        'dashboard-sort',
        'dashboard-set-grid',
        'dashboard-list',
        'dashboard-toolbar',
        'dashboard-search',
        'dashboard-filter',
        'dashboard-results-status',
        'dashboard-no-match',
        'dashboard-want-list-button',
        'dashboard-new-set',
        'dashboard-want-list-button-mobile',
        'dashboard-browse-link',
        'dashboard-browse-link-mobile',
        'dashboard-suggestion',
      ]) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
    });
  });

  describe('criterion 9 and run_20261129_232630 criterion 11: loading and error', () => {
    beforeEach(() => {
      setStoredToken('tok-abc');
    });

    it('shows a strip skeleton and 6 row skeletons, with no toolbar, while the sets load', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ isLoading: true }));
      useSetsSummaryMock.mockReturnValue(summaryResult({ isLoading: true }));
      renderDashboard();

      const loading = await screen.findByTestId('dashboard-loading');
      expect(loading).toHaveAttribute('aria-busy', 'true');
      expect(within(loading).getByTestId('dashboard-strip-skeleton')).toBeInTheDocument();
      expect(within(loading).getAllByTestId('skeleton').length).toBeGreaterThan(0);
      expect(within(loading).getAllByTestId('set-row-skeleton')).toHaveLength(6);
      expect(within(loading).queryByTestId('set-card-skeleton')).not.toBeInTheDocument();
      for (const id of [
        'dashboard-toolbar',
        'dashboard-search',
        'dashboard-filter',
        'dashboard-sort',
        'dashboard-list',
        'dashboard-set-grid',
        'dashboard-set-count',
        'dashboard-empty',
      ]) {
        expect(screen.queryByTestId(id)).not.toBeInTheDocument();
      }
    });

    it('keeps showing the loading state while only the summary is still loading', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ data: SETS }));
      useSetsSummaryMock.mockReturnValue(summaryResult({ isLoading: true }));
      renderDashboard();

      expect(await screen.findByTestId('dashboard-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-toolbar')).not.toBeInTheDocument();
    });

    it('shows no loading state once both queries have data', async () => {
      mockLoaded(SETS);
      renderDashboard();

      await screen.findByTestId('dashboard-list');
      expect(screen.queryByTestId('dashboard-loading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-error')).not.toBeInTheDocument();
    });

    it('shows an alert with the wake-up hint when the sets query fails, with no toolbar or list', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ isError: true }));
      useSetsSummaryMock.mockReturnValue(summaryResult());
      renderDashboard();

      const alert = await screen.findByTestId('dashboard-error');
      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert).toHaveTextContent('We couldn’t load your sets.');
      expect(alert).toHaveTextContent('up to a minute to wake');
      expect(screen.queryByTestId('dashboard-loading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
    });

    it('shows the same alert when only the summary query fails, instead of a half-loaded page', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ data: SETS }));
      useSetsSummaryMock.mockReturnValue(summaryResult({ isError: true }));
      renderDashboard();

      expect(await screen.findByTestId('dashboard-error')).toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-toolbar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-summary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('dashboard-set-count')).not.toBeInTheDocument();
    });

    it('refetches both queries when "Try again" is clicked', async () => {
      useUserSetsMock.mockReturnValue(setsResult({ isError: true }));
      useSetsSummaryMock.mockReturnValue(summaryResult({ isError: true }));
      renderDashboard();

      const retry = await screen.findByTestId('dashboard-retry');
      expect(retry).toHaveTextContent('Try again');
      expect(setsRefetch).not.toHaveBeenCalled();

      fireEvent.click(retry);

      expect(setsRefetch).toHaveBeenCalledTimes(1);
      expect(summaryRefetch).toHaveBeenCalledTimes(1);
    });
  });

  describe('run_20261011_095624 criterion 14: one-time set-deleted notice', () => {
    beforeEach(() => {
      sessionStorage.clear();
      setStoredToken('tok-abc');
      mockLoaded(SETS);
    });

    it('shows no notice when the flag is not set', async () => {
      renderDashboard();

      await waitFor(() => {
        expect(screen.getByTestId('dashboard-page')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('set-deleted-notice')).not.toBeInTheDocument();
    });

    it('shows a status notice naming the deleted set inside the dashboard, and removes the flag', async () => {
      sessionStorage.setItem('ccc-set-deleted', 'My Wheat Cents');
      renderDashboard();

      const notice = await screen.findByTestId('set-deleted-notice');
      expect(notice).toHaveAttribute('role', 'status');
      expect(notice).toHaveTextContent(
        '“My Wheat Cents” was deleted. The coins you own from it are still in your collection.',
      );
      expect(within(screen.getByTestId('dashboard-page')).getByTestId('set-deleted-notice')).toBe(notice);
      expect(sessionStorage.getItem('ccc-set-deleted')).toBeNull();
    });

    it('prints the stored name, not a fixed one', async () => {
      sessionStorage.setItem('ccc-set-deleted', 'Some Other Set');
      renderDashboard();

      const notice = await screen.findByTestId('set-deleted-notice');
      expect(notice).toHaveTextContent('“Some Other Set” was deleted.');
      expect(notice).not.toHaveTextContent('My Wheat Cents');
    });

    it('does not show the notice again after unmount and a fresh render', async () => {
      sessionStorage.setItem('ccc-set-deleted', 'My Wheat Cents');
      const first = renderDashboard();
      await screen.findByTestId('set-deleted-notice');
      first.unmount();

      renderDashboard();
      await waitFor(() => {
        expect(screen.getByTestId('dashboard-page')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('set-deleted-notice')).not.toBeInTheDocument();
    });
  });
});
