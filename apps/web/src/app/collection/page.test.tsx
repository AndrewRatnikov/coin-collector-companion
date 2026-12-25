/**
 * Tests for: CollectionPage (Phase 6 redesign: grouped collection, live filters, Cards/Rows, un-own with Undo)
 * Contract source: runs/run_20261019_073415/plan.md § Interface Contract → Page: CollectionPage,
 *                  Component: CollectionFilterBar, Component: CollectionSubgroupSection, Component: CollectionEmpty
 *                  and runs/run_20261212_220243/plan.md § Page: /collection, § Web lib: collection view,
 *                  § Component: RemoveDetailsDialog, § Component: CollectionFilterBar
 * Earlier contracts kept: runs/run_20260721_171115 (auth gating, loading, error, empty),
 *                         runs/run_20261017_142658 (name block via getCoinName)
 * Covers criteria: #1-#12 and #14 (from prd.md). #13 (mobile layout) is CSS-only and is covered by the
 * render targets, apart from the Years toggle DOM checked below.
 * Also R20, R21, R22, R23, R24, R25 (from runs/run_20261212_220243/prd.md): totals line, Spares, badges,
 * confirm before removing, and Undo that restores the values from the toast and from the "Removed" card.
 *
 * The old form-based tests are gone on purpose: the free-text country/year form, the Search button, the text
 * import link and the flat list (collection-filter-form, collection-filter-country, collection-filter-year,
 * collection-filter-submit, collection-import-link, collection-list, collection-item) no longer exist.
 *
 * The ownership hook is mocked, so nothing patches the cache. Optimistic removal is simulated by returning
 * `data` without the coin from useCollection and re-rendering; the hook-level onSettled (error, variables,
 * data) is captured and called by the test.
 * Fixture-only change (run_20261102_194108): the OwnershipItem factory `own()` gains `grade: null`.
 * Fixture-only change (run_20261203_215929): BASE spreads NO_COIN_PHOTOS.
 *
 * run_20261221_212338: the page now mounts CollectionMelt, which owns a query, so `use-collection-melt` is
 * mocked (no data by default, as this page renders without a QueryClientProvider). One new describe at the
 * end checks the melt block shows with data and ignores the filters. Nothing else changes.
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  NO_COIN_PHOTOS,
  type CatalogCoin,
  type CollectionMelt,
  type OwnershipItem,
  type SetOwnershipResponse,
} from '@coin-collector/shared';
import CollectionPage from '@/app/collection/page';
import { ApiError } from '@/lib/api-client';
import {
  useCollection,
  useSetOwnership,
  type SetOwnershipVariables,
  type UseSetOwnershipOptions,
} from '@/lib/hooks/use-collection';
import { useCollectionMelt } from '@/lib/hooks/use-collection-melt';
import { setStoredToken } from '@/lib/auth-token';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection-melt', () => ({
  useCollectionMelt: vi.fn(() => ({ data: undefined })),
}));

const useCollectionMock = vi.mocked(useCollection);
const useSetOwnershipMock = vi.mocked(useSetOwnership);
const useCollectionMeltMock = vi.mocked(useCollectionMelt);

const mutateMock = vi.fn();
let ownershipOptions: UseSetOwnershipOptions | undefined;

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as never;
}

function setData(items: OwnershipItem[]) {
  useCollectionMock.mockReturnValue(queryResult({ data: items }));
}

function settle(error: ApiError | null, variables: SetOwnershipVariables, data?: SetOwnershipResponse) {
  act(() => {
    ownershipOptions?.onSettled?.(error, variables, data);
  });
}

const BASE: CatalogCoin = {
  id: 'base',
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
  material: 'Bronze',
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const DONETSK: CatalogCoin = {
  ...BASE,
  id: 'donetsk',
  country: 'Ukraine',
  denomination: '10 Hryvnias',
  year: 2025,
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  name: 'Ukraine Commemorative 10 Hryvnias',
  material: 'Brass-plated steel',
};
const ODESA: CatalogCoin = {
  ...DONETSK,
  id: 'odesa',
  year: 2026,
  variety: 'We Are Strong. We Are Together: Odesa Oblast',
};
const K25: CatalogCoin = {
  ...BASE,
  id: 'k25',
  country: 'Ukraine',
  denomination: '25 Kopiyok',
  year: 1992,
  name: 'Ukraine 25 Kopiyok',
  material: null,
};
const K10: CatalogCoin = { ...K25, id: 'k10', denomination: '10 Kopiyok', name: 'Ukraine 10 Kopiyok' };
const CENT: CatalogCoin = { ...BASE, id: 'cent-1909' };
const VDB: CatalogCoin = { ...BASE, id: 'vdb', mintMark: 'S', variety: 'VDB', isKeyDate: true };

function own(coin: CatalogCoin): OwnershipItem {
  return { coinId: coin.id, coin, ownedAt: new Date('2026-01-02T00:00:00.000Z'), grade: null };
}

function ownWith(coin: CatalogCoin, values: Partial<OwnershipItem>): OwnershipItem {
  return { ...own(coin), ...values };
}

// Subgroups in page order: Ukraine/We Are Strong (2025, 2026), USA/Lincoln Wheat Cent (1909, 1909-S).
const SMALL = [own(CENT), own(DONETSK), own(VDB), own(ODESA)];
// Subgroups in page order: 0 We Are Strong, 1 10 Kopiyok, 2 25 Kopiyok, 3 USA/Lincoln Wheat Cent (closed by default).
const LARGE = [own(CENT), own(K25), own(DONETSK), own(VDB), own(K10), own(ODESA)];

function without(items: OwnershipItem[], coinId: string): OwnershipItem[] {
  return items.filter((i) => i.coinId !== coinId);
}

async function renderPage() {
  setStoredToken('tok-abc');
  const utils = render(<CollectionPage />);
  await screen.findByTestId('collection-page');
  return utils;
}

function must<T>(value: T | undefined, what: string): T {
  if (value === undefined) throw new Error(`Missing ${what}`);
  return value;
}

function card(coinId: string): HTMLElement {
  return must(
    screen.queryAllByTestId('coin-card').find((el) => el.getAttribute('data-coin-id') === coinId),
    `coin-card ${coinId}`,
  );
}

function cardIds(): Array<string | null> {
  return screen.queryAllByTestId('coin-card').map((el) => el.getAttribute('data-coin-id'));
}

function row(coinId: string): HTMLElement {
  return must(
    screen.queryAllByTestId('collection-row').find((el) => el.getAttribute('data-coin-id') === coinId),
    `collection-row ${coinId}`,
  );
}

function rowIds(): Array<string | null> {
  return screen.queryAllByTestId('collection-row').map((el) => el.getAttribute('data-coin-id'));
}

function chip(country: string): HTMLElement {
  return must(
    screen.getAllByTestId('collection-country-chip').find((el) => el.getAttribute('data-country') === country),
    `chip ${country}`,
  );
}

function chipCount(el: HTMLElement): string | null {
  return within(el).getByTestId('collection-country-chip-count').textContent;
}

function subgroup(key: string): HTMLElement {
  return must(
    screen.getAllByTestId('collection-subgroup').find((el) => el.getAttribute('data-subgroup-key') === key),
    `subgroup ${key}`,
  );
}

function expandedStates(): Array<string | null> {
  return screen.getAllByTestId('collection-subgroup-toggle').map((el) => el.getAttribute('aria-expanded'));
}

function search(value: string) {
  fireEvent.change(screen.getByTestId('collection-search'), { target: { value } });
}

function setYears(from: string, to: string) {
  fireEvent.change(screen.getByTestId('collection-year-from'), { target: { value: from } });
  fireEvent.change(screen.getByTestId('collection-year-to'), { target: { value: to } });
}

describe('CollectionPage', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    mutateMock.mockReset();
    ownershipOptions = undefined;
    useCollectionMock.mockReset();
    useCollectionMock.mockReturnValue(queryResult({ data: [] }));
    useSetOwnershipMock.mockReset();
    useSetOwnershipMock.mockImplementation((options) => {
      ownershipOptions = options;
      return { mutate: mutateMock } as never;
    });
    useCollectionMeltMock.mockReset();
    useCollectionMeltMock.mockReturnValue({ data: undefined } as never);
  });

  describe('auth gating', () => {
    it('does not render collection-page and redirects to /login when no token is present', async () => {
      render(<CollectionPage />);

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/login');
      });
      expect(screen.queryByTestId('collection-page')).not.toBeInTheDocument();
    });
  });

  describe('criterion 12: loading, error and first-run empty states', () => {
    it('renders a skeleton grid while loading, with no filter bar or subtitle', async () => {
      useCollectionMock.mockReturnValue(queryResult({ isLoading: true }));
      await renderPage();

      const loading = screen.getByTestId('collection-loading');
      expect(within(loading).getAllByTestId('skeleton').length).toBeGreaterThan(0);
      expect(screen.getByTestId('collection-title')).toBeInTheDocument();
      expect(screen.queryByTestId('collection-subtitle')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-filter-bar')).not.toBeInTheDocument();
    });

    it('renders an alert when the query fails and there is no data', async () => {
      useCollectionMock.mockReturnValue(queryResult({ isError: true }));
      await renderPage();

      expect(screen.getByTestId('collection-error')).toHaveAttribute('role', 'alert');
      expect(screen.queryByTestId('collection-results')).not.toBeInTheDocument();
    });

    it('keeps showing the collection when a refetch fails but data exists', async () => {
      useCollectionMock.mockReturnValue(queryResult({ data: SMALL, isError: true }));
      await renderPage();

      expect(screen.queryByTestId('collection-error')).not.toBeInTheDocument();
      expect(screen.getByTestId('collection-results')).toBeInTheDocument();
    });

    it('shows the first-run empty state, with no filter bar and no layout switch, when the user owns nothing', async () => {
      await renderPage();

      const empty = screen.getByTestId('collection-empty');
      expect(within(empty).getByTestId('collection-empty-title')).toHaveTextContent(/^Your collection is empty$/);
      expect(within(empty).getByTestId('collection-empty-primary')).toHaveAttribute('href', '/dashboard');
      expect(within(empty).getByTestId('collection-empty-import')).toHaveAttribute('href', '/collection/import');
      expect(within(empty).getByTestId('collection-empty-import')).toHaveTextContent(/^Import your collection$/);
      expect(within(empty).getByTestId('collection-empty-import-sources')).toHaveTextContent(
        /^From a spreadsheet, OpenNumismat, Colnect or uCoin\.$/,
      );
      expect(screen.queryByTestId('collection-filter-bar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-layout-switch')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-results')).not.toBeInTheDocument();
    });

    it('does not show the empty state when the user owns coins', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.queryByTestId('collection-empty')).not.toBeInTheDocument();
    });
  });

  describe('criterion 1: header', () => {
    it('renders the h1 and the subtitle with the owned count', async () => {
      setData(LARGE);
      await renderPage();

      const title = screen.getByTestId('collection-title');
      expect(title.tagName).toBe('H1');
      expect(title).toHaveTextContent(/^Collection$/);
      expect(screen.getByTestId('collection-subtitle')).toHaveTextContent(
        'Every coin you own, across all your sets · 6 coins',
      );
      expect(screen.getByTestId('collection-owned-count')).toHaveTextContent(/^6$/);
    });

    it('follows the number of owned coins and uses the singular for one coin', async () => {
      setData([own(CENT)]);
      await renderPage();

      expect(screen.getByTestId('collection-owned-count')).toHaveTextContent(/^1$/);
      expect(screen.getByTestId('collection-subtitle').textContent).toMatch(/· 1 coin$/);
    });

    it('links the Import button to /collection/import', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.getByTestId('collection-import-button')).toHaveAttribute('href', '/collection/import');
      expect(screen.getByTestId('collection-import-button')).toHaveTextContent(/^Import$/);
    });

    it('has a Cards/Rows switch with Cards pressed by default, and flips on click', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.getByTestId('collection-layout-switch')).toHaveAttribute('role', 'group');
      expect(screen.getByTestId('collection-layout-cards')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('collection-layout-rows')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getAllByTestId('collection-subgroup-cards').length).toBeGreaterThan(0);
      expect(screen.queryByTestId('collection-subgroup-rows')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('collection-layout-rows'));

      expect(screen.getByTestId('collection-layout-rows')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('collection-layout-cards')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getAllByTestId('collection-subgroup-rows').length).toBeGreaterThan(0);
      expect(screen.queryByTestId('collection-subgroup-cards')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-card')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('collection-layout-cards'));

      expect(screen.getByTestId('collection-layout-cards')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getAllByTestId('coin-card')).toHaveLength(4);
    });

    it('calls useCollection with no arguments (client-side filtering, one fetch)', async () => {
      setData(SMALL);
      await renderPage();
      search('donetsk');
      setYears('2000', '');

      expect(useCollectionMock).toHaveBeenCalled();
      expect(useCollectionMock.mock.calls.every((args) => args.length === 0)).toBe(true);
    });

    it('no longer renders the old form, Search button, text import link or flat list', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.queryByTestId('collection-filter-form')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-filter-country')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-filter-year')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-filter-submit')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-import-link')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('collection-item')).not.toBeInTheDocument();
    });
  });

  describe('criteria 6 and 7: grouping and cards', () => {
    it('groups by country, then by series or denomination, with counts', async () => {
      setData(LARGE);
      await renderPage();

      const countries = screen.getAllByTestId('collection-country');
      expect(countries.map((el) => el.getAttribute('data-country'))).toEqual(['Ukraine', 'USA']);
      expect(within(countries[0]).getByTestId('collection-country-heading')).toHaveTextContent(/^Ukraine$/);
      expect(within(countries[0]).getByTestId('collection-country-heading').tagName).toBe('H2');
      expect(within(countries[0]).getByTestId('collection-country-count')).toHaveTextContent(/^4 coins$/);
      expect(within(countries[1]).getByTestId('collection-country-count')).toHaveTextContent(/^2 coins$/);

      const groups = screen.getAllByTestId('collection-subgroup');
      expect(groups.map((el) => el.getAttribute('data-subgroup-key'))).toEqual([
        'Ukraine|We Are Strong. We Are Together',
        'Ukraine|10 Kopiyok',
        'Ukraine|25 Kopiyok',
        'USA|Lincoln Wheat Cent',
      ]);
      expect(groups.map((el) => within(el).getByTestId('collection-subgroup-name').textContent)).toEqual([
        'We Are Strong. We Are Together',
        '10 Kopiyok',
        '25 Kopiyok',
        'Lincoln Wheat Cent',
      ]);
      expect(groups.map((el) => within(el).getByTestId('collection-subgroup-count').textContent)).toEqual([
        '2 coins',
        '1 coin',
        '1 coin',
        '2 coins',
      ]);
    });

    it('renders each coin as a CoinCard with its getCoinName parts and a link to the coin page', async () => {
      setData(SMALL);
      await renderPage();

      const donetsk = card('donetsk');
      expect(within(donetsk).getByTestId('coin-card-eyebrow')).toHaveTextContent(/^We Are Strong\. We Are Together$/);
      expect(within(donetsk).getByTestId('coin-card-title')).toHaveTextContent(/^Donetsk Oblast$/);
      expect(within(donetsk).getByTestId('coin-card-subtitle')).toHaveTextContent(/^Ukraine · 10 Hryvnias · 2025$/);
      expect(within(donetsk).getByTestId('coin-card-link')).toHaveAttribute('href', '/catalog/donetsk');
      expect(within(donetsk).getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
      expect(donetsk).toHaveAttribute('data-state', 'owned');

      const vdb = card('vdb');
      expect(within(vdb).getByTestId('coin-card-title')).toHaveTextContent(/^1909-S VDB$/);
      expect(within(vdb).getByTestId('coin-card-link')).toHaveAttribute('href', '/catalog/vdb');

      const cent = card('cent-1909');
      expect(within(cent).getByTestId('coin-card-title')).toHaveTextContent(/^Lincoln Wheat Cent$/);
      expect(within(cent).queryByTestId('coin-card-eyebrow')).not.toBeInTheDocument();
    });

    it('orders coins in a subgroup by year, whatever the order of the data', async () => {
      setData(SMALL);
      await renderPage();

      expect(cardIds()).toEqual(['donetsk', 'odesa', 'cent-1909', 'vdb']);
    });

    it('opens exactly the first 3 subgroups by default', async () => {
      setData(LARGE);
      await renderPage();

      expect(expandedStates()).toEqual(['true', 'true', 'true', 'false']);
      expect(cardIds()).toEqual(['donetsk', 'odesa', 'k10', 'k25']);
      expect(within(subgroup('USA|Lincoln Wheat Cent')).queryByTestId('collection-subgroup-cards')).not.toBeInTheDocument();
    });

    it('flips a subgroup when its header is clicked', async () => {
      setData(LARGE);
      await renderPage();

      fireEvent.click(within(subgroup('USA|Lincoln Wheat Cent')).getByTestId('collection-subgroup-toggle'));
      expect(expandedStates()).toEqual(['true', 'true', 'true', 'true']);
      expect(cardIds()).toEqual(['donetsk', 'odesa', 'k10', 'k25', 'cent-1909', 'vdb']);

      fireEvent.click(within(subgroup('Ukraine|We Are Strong. We Are Together')).getByTestId('collection-subgroup-toggle'));
      expect(expandedStates()).toEqual(['false', 'true', 'true', 'true']);
      expect(cardIds()).toEqual(['k10', 'k25', 'cent-1909', 'vdb']);
    });

    it('opens every subgroup while a filter is active, and goes back to the first 3 on Clear', async () => {
      setData(LARGE);
      await renderPage();

      setYears('1900', '');
      expect(expandedStates()).toEqual(['true', 'true', 'true', 'true']);
      expect(screen.getAllByTestId('coin-card')).toHaveLength(6);

      fireEvent.click(screen.getByTestId('collection-filter-clear'));
      expect(expandedStates()).toEqual(['true', 'true', 'true', 'false']);
    });

    it('forgets manual toggles when the filters change', async () => {
      setData(LARGE);
      await renderPage();

      fireEvent.click(within(subgroup('USA|Lincoln Wheat Cent')).getByTestId('collection-subgroup-toggle'));
      expect(expandedStates()[3]).toBe('true');

      search('lincoln');
      fireEvent.click(screen.getByTestId('collection-filter-clear'));

      expect(expandedStates()).toEqual(['true', 'true', 'true', 'false']);
    });
  });

  describe('criteria 2 and 10: live search and the shown count', () => {
    it('has no submit form and a labelled search input', async () => {
      setData(SMALL);
      await renderPage();

      const bar = screen.getByTestId('collection-filter-bar');
      expect(bar).toHaveAttribute('role', 'search');
      expect(bar).toHaveAttribute('aria-label', 'Filter collection');
      expect(bar.closest('form')).toBeNull();
      const input = screen.getByTestId('collection-search');
      expect(input).toHaveAttribute('type', 'search');
      expect(input).toHaveAttribute('aria-label', 'Search your collection');
      expect(input).toHaveAttribute('placeholder', 'Search by name, series or denomination');
      expect(screen.queryByRole('button', { name: /^search$/i })).not.toBeInTheDocument();
    });

    it('narrows the cards on every keystroke, with no submit', async () => {
      setData(SMALL);
      await renderPage();
      const user = userEvent.setup();

      await user.type(screen.getByTestId('collection-search'), 'don');
      expect(cardIds()).toEqual(['donetsk']);

      await user.type(screen.getByTestId('collection-search'), 'xyz');
      expect(screen.queryByTestId('coin-card')).not.toBeInTheDocument();
    });

    it('matches title, series and denomination case-insensitively', async () => {
      setData(LARGE);
      await renderPage();

      search('ODESA');
      expect(cardIds()).toEqual(['odesa']);

      search('we are strong');
      expect(cardIds()).toEqual(['donetsk', 'odesa']);

      search('Kopiyok');
      expect(cardIds()).toEqual(['k10', 'k25']);

      search('hryvnias');
      expect(cardIds()).toEqual(['donetsk', 'odesa']);
    });

    it('announces how many coins are shown in a polite live region', async () => {
      setData(LARGE);
      await renderPage();

      const status = screen.getByTestId('collection-shown-status');
      expect(status).toHaveAttribute('role', 'status');
      expect(status).toHaveAttribute('aria-live', 'polite');
      expect(status).toHaveTextContent(/^6 coins shown$/);

      search('odesa');
      expect(status).toHaveTextContent(/^1 coin shown$/);

      search('kopiyok');
      expect(status).toHaveTextContent(/^2 coins shown$/);
    });
  });

  describe('criterion 3: country chips', () => {
    it('has an All chip and one chip per country, with counts', async () => {
      setData(LARGE);
      await renderPage();

      expect(screen.getByTestId('collection-country-chips')).toHaveAttribute('role', 'group');
      const all = screen.getByTestId('collection-country-chip-all');
      expect(all).toHaveAttribute('aria-pressed', 'true');
      expect(all).toHaveTextContent('All countries');
      expect(chipCount(all)).toBe('6');
      expect(screen.getAllByTestId('collection-country-chip').map((el) => el.getAttribute('data-country'))).toEqual([
        'Ukraine',
        'USA',
      ]);
      expect(chipCount(chip('Ukraine'))).toBe('4');
      expect(chipCount(chip('USA'))).toBe('2');
      expect(chip('Ukraine')).toHaveAttribute('aria-pressed', 'false');
    });

    it('reflects the search in the counts, keeping a zero chip', async () => {
      setData(LARGE);
      await renderPage();

      search('lincoln');

      expect(chipCount(screen.getByTestId('collection-country-chip-all'))).toBe('2');
      expect(chipCount(chip('USA'))).toBe('2');
      expect(chipCount(chip('Ukraine'))).toBe('0');
    });

    it('reflects the years in the counts', async () => {
      setData(LARGE);
      await renderPage();

      setYears('2026', '');

      expect(chipCount(screen.getByTestId('collection-country-chip-all'))).toBe('1');
      expect(chipCount(chip('Ukraine'))).toBe('1');
      expect(chipCount(chip('USA'))).toBe('0');
    });

    it('selects a country: presses its chip and hides the other sections', async () => {
      setData(LARGE);
      await renderPage();

      fireEvent.click(chip('USA'));

      expect(chip('USA')).toHaveAttribute('aria-pressed', 'true');
      expect(chip('Ukraine')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.getAllByTestId('collection-country').map((el) => el.getAttribute('data-country'))).toEqual(['USA']);
      expect(cardIds()).toEqual(['cent-1909', 'vdb']);
      expect(screen.getByTestId('collection-shown-status')).toHaveTextContent(/^2 coins shown$/);

      fireEvent.click(chip('Ukraine'));
      expect(screen.getAllByTestId('collection-country').map((el) => el.getAttribute('data-country'))).toEqual([
        'Ukraine',
      ]);

      fireEvent.click(screen.getByTestId('collection-country-chip-all'));
      expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getAllByTestId('collection-country')).toHaveLength(2);
    });

    it('keeps the other chips counted while a country is selected', async () => {
      setData(LARGE);
      await renderPage();

      fireEvent.click(chip('USA'));

      expect(chipCount(chip('Ukraine'))).toBe('4');
      expect(chipCount(screen.getByTestId('collection-country-chip-all'))).toBe('6');
    });
  });

  describe('criterion 4: year range', () => {
    it('has two numeric text inputs named From year and To year', async () => {
      setData(SMALL);
      await renderPage();

      const from = screen.getByTestId('collection-year-from');
      const to = screen.getByTestId('collection-year-to');
      expect(from).toHaveAttribute('type', 'text');
      expect(from).toHaveAttribute('inputmode', 'numeric');
      expect(from).toHaveAttribute('aria-label', 'From year');
      expect(from).toHaveAttribute('placeholder', 'From');
      expect(to).toHaveAttribute('type', 'text');
      expect(to).toHaveAttribute('inputmode', 'numeric');
      expect(to).toHaveAttribute('aria-label', 'To year');
      expect(to).toHaveAttribute('placeholder', 'To');
      expect(screen.getByTestId('collection-years').tagName).toBe('FIELDSET');
    });

    it('ignores non-digit input and keeps at most 4 digits', async () => {
      setData(SMALL);
      await renderPage();
      const from = screen.getByTestId('collection-year-from');

      fireEvent.change(from, { target: { value: '20a2' } });
      expect(from).toHaveValue('202');

      fireEvent.change(from, { target: { value: '20255' } });
      expect(from).toHaveValue('2025');

      fireEvent.change(from, { target: { value: 'abc' } });
      expect(from).toHaveValue('');
    });

    it('filters from a year, inclusively', async () => {
      setData(SMALL);
      await renderPage();

      setYears('2025', '');
      expect(cardIds()).toEqual(['donetsk', 'odesa']);

      setYears('2026', '');
      expect(cardIds()).toEqual(['odesa']);
    });

    it('filters to a year, inclusively', async () => {
      setData(SMALL);
      await renderPage();

      setYears('', '1909');
      expect(cardIds()).toEqual(['cent-1909', 'vdb']);

      setYears('', '2025');
      expect(cardIds()).toEqual(['donetsk', 'cent-1909', 'vdb']);
    });

    it('filters to an exact year when both bounds are equal', async () => {
      setData(SMALL);
      await renderPage();

      setYears('2025', '2025');

      expect(cardIds()).toEqual(['donetsk']);
    });

    it('shows the no-results state when the range is empty', async () => {
      setData(SMALL);
      await renderPage();

      setYears('2026', '2025');

      expect(screen.getByTestId('collection-no-results')).toBeInTheDocument();
    });

    it('has a Years toggle for small screens that controls the year fieldset', async () => {
      setData(SMALL);
      await renderPage();

      const toggle = screen.getByTestId('collection-years-toggle');
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(toggle).toHaveAttribute('aria-controls', screen.getByTestId('collection-years').id);

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'true');

      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
    });
  });

  describe('criterion 5: Clear', () => {
    it('is absent with no filters', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();
    });

    it('appears for each kind of filter on its own', async () => {
      setData(SMALL);
      await renderPage();

      search('odesa');
      expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();
      search('');
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();

      fireEvent.click(chip('USA'));
      expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('collection-country-chip-all'));
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();

      setYears('1900', '');
      expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();
      setYears('', '');
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();

      setYears('', '2030');
      expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();
    });

    it('resets the search, the country and both years', async () => {
      setData(SMALL);
      await renderPage();
      search('oblast');
      fireEvent.click(chip('Ukraine'));
      setYears('2000', '2030');
      expect(cardIds()).toEqual(['donetsk', 'odesa']);

      fireEvent.click(screen.getByTestId('collection-filter-clear'));

      expect(screen.getByTestId('collection-search')).toHaveValue('');
      expect(screen.getByTestId('collection-country-chip-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('collection-year-from')).toHaveValue('');
      expect(screen.getByTestId('collection-year-to')).toHaveValue('');
      expect(cardIds()).toEqual(['donetsk', 'odesa', 'cent-1909', 'vdb']);
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();
    });
  });

  describe('criterion 11: no matches', () => {
    it('shows the message and a Clear filters button, and no results', async () => {
      setData(SMALL);
      await renderPage();

      search('zzzz');

      expect(screen.getByTestId('collection-no-results')).toHaveTextContent(
        'No coins in your collection match these filters.',
      );
      expect(screen.getByTestId('collection-no-results-clear')).toHaveTextContent('Clear filters');
      expect(screen.queryByTestId('collection-results')).not.toBeInTheDocument();
      expect(screen.getByTestId('collection-filter-bar')).toBeInTheDocument();
      expect(screen.getByTestId('collection-shown-status')).toHaveTextContent(/^0 coins shown$/);
    });

    it('does not show it while something matches', async () => {
      setData(SMALL);
      await renderPage();

      search('odesa');

      expect(screen.queryByTestId('collection-no-results')).not.toBeInTheDocument();
    });

    it('Clear filters resets every filter and brings the coins back', async () => {
      setData(SMALL);
      await renderPage();
      search('zzzz');
      setYears('1900', '');

      fireEvent.click(screen.getByTestId('collection-no-results-clear'));

      expect(screen.queryByTestId('collection-no-results')).not.toBeInTheDocument();
      expect(screen.getByTestId('collection-search')).toHaveValue('');
      expect(screen.getByTestId('collection-year-from')).toHaveValue('');
      expect(cardIds()).toEqual(['donetsk', 'odesa', 'cent-1909', 'vdb']);
    });
  });

  describe('criteria 8 and 10: un-owning a card', () => {
    it('names the toggle by owned state, title and year', async () => {
      setData(SMALL);
      await renderPage();

      expect(within(card('donetsk')).getByTestId('status-toggle')).toHaveAttribute(
        'aria-label',
        'Remove Donetsk Oblast (2025) from your collection',
      );
      expect(within(card('vdb')).getByTestId('status-toggle')).toHaveAttribute(
        'aria-label',
        'Remove 1909-S VDB (1909) from your collection',
      );
      expect(within(card('donetsk')).getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'true');
    });

    it('calls the ownership mutation with the coin, and shows it saving', async () => {
      setData(SMALL);
      await renderPage();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'donetsk', owned: false, coin: DONETSK });
      expect(card('donetsk')).toHaveAttribute('data-status', 'pending');
      expect(card('odesa')).toHaveAttribute('data-status', 'idle');

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      expect(mutateMock).toHaveBeenCalledTimes(1);
    });

    it('keeps the card in place as "Removed" once the cache drops the coin, and offers to add it back', async () => {
      setData(SMALL);
      const { rerender } = await renderPage();
      const before = cardIds();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      setData(without(SMALL, 'donetsk'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });

      expect(cardIds()).toEqual(before);
      const removed = card('donetsk');
      expect(removed).toHaveAttribute('data-state', 'missing');
      expect(removed).toHaveAttribute('data-status', 'idle');
      expect(within(removed).getByTestId('coin-card-status')).toHaveTextContent(/^Removed$/);
      expect(within(removed).getByTestId('status-toggle')).toHaveAttribute(
        'aria-label',
        'Add Donetsk Oblast (2025) back to your collection',
      );
      expect(within(removed).getByTestId('status-toggle')).toHaveAttribute('aria-pressed', 'false');
      expect(within(card('odesa')).getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
      expect(screen.getByTestId('collection-owned-count')).toHaveTextContent(/^3$/);
    });

    it('re-owns the coin on a second click, with the same coin and no new removal', async () => {
      setData(SMALL);
      const { rerender } = await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      setData(without(SMALL, 'donetsk'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });
      mutateMock.mockClear();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'donetsk', owned: true, coin: DONETSK });

      setData(SMALL);
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: true, coin: DONETSK });

      expect(card('donetsk')).toHaveAttribute('data-state', 'owned');
      expect(within(card('donetsk')).getByTestId('coin-card-status')).toHaveTextContent(/^In collection$/);
      expect(screen.getByTestId('collection-owned-count')).toHaveTextContent(/^4$/);
    });

    it('shows the failed state with Retry when the save fails, and Retry tries the same change again', async () => {
      setData(SMALL);
      await renderPage();
      fireEvent.click(within(card('odesa')).getByTestId('status-toggle'));
      mutateMock.mockClear();

      settle(new ApiError(500, 'boom'), { coinId: 'odesa', owned: false, coin: ODESA });

      expect(card('odesa')).toHaveAttribute('data-status', 'failed');
      expect(card('donetsk')).toHaveAttribute('data-status', 'idle');
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();

      fireEvent.click(within(card('odesa')).getByTestId('coin-card-retry'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'odesa', owned: false, coin: ODESA });
      expect(card('odesa')).toHaveAttribute('data-status', 'pending');
    });
  });

  describe('criterion 8: un-owning a row', () => {
    async function renderRows() {
      setData(SMALL);
      const utils = await renderPage();
      fireEvent.click(screen.getByTestId('collection-layout-rows'));
      return utils;
    }

    it('renders one row per coin with eyebrow, title, subtitle, link and an Owned pill', async () => {
      await renderRows();

      expect(rowIds()).toEqual(['donetsk', 'odesa', 'cent-1909', 'vdb']);
      const donetsk = row('donetsk');
      expect(donetsk).toHaveAttribute('data-state', 'owned');
      expect(within(donetsk).getByTestId('collection-row-eyebrow')).toHaveTextContent(
        /^We Are Strong\. We Are Together$/,
      );
      expect(within(donetsk).getByTestId('collection-row-title')).toHaveTextContent(/^Donetsk Oblast$/);
      expect(within(donetsk).getByTestId('collection-row-subtitle')).toHaveTextContent(
        /^Ukraine · 10 Hryvnias · 2025$/,
      );
      expect(within(donetsk).getByTestId('collection-row-link')).toHaveAttribute('href', '/catalog/donetsk');
      const pill = within(donetsk).getByTestId('status-toggle');
      expect(pill).toHaveAttribute('data-variant', 'pill');
      expect(pill).toHaveTextContent('Owned');
      expect(pill).toHaveAttribute('aria-label', 'Remove Donetsk Oblast (2025) from your collection');
      expect(within(row('cent-1909')).queryByTestId('collection-row-eyebrow')).not.toBeInTheDocument();
      expect(within(row('vdb')).getByTestId('collection-row-title')).toHaveTextContent(/^1909-S VDB$/);
    });

    it('un-owns through the pill and keeps the row in place as "Removed"', async () => {
      const { rerender } = await renderRows();
      const before = rowIds();

      fireEvent.click(within(row('odesa')).getByTestId('status-toggle'));
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'odesa', owned: false, coin: ODESA });

      setData(without(SMALL, 'odesa'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'odesa', owned: false, coin: ODESA });

      expect(rowIds()).toEqual(before);
      const removed = row('odesa');
      expect(removed).toHaveAttribute('data-state', 'removed');
      expect(within(removed).getByTestId('status-toggle')).toHaveTextContent('Removed');
      expect(within(removed).getByTestId('status-toggle')).toHaveAttribute(
        'aria-label',
        'Add Odesa Oblast (2026) back to your collection',
      );
      expect(row('donetsk')).toHaveAttribute('data-state', 'owned');
      expect(within(row('donetsk')).getByTestId('status-toggle')).toHaveTextContent('Owned');
    });

    it('marks a row failed when the save fails', async () => {
      await renderRows();
      fireEvent.click(within(row('vdb')).getByTestId('status-toggle'));

      settle(new ApiError(500, 'boom'), { coinId: 'vdb', owned: false, coin: VDB });

      expect(row('vdb')).toHaveAttribute('data-status', 'failed');
      expect(row('cent-1909')).toHaveAttribute('data-status', 'idle');
    });
  });

  describe('criterion 9: Undo toast', () => {
    it('shows the removal toast after the save settles, and Undo re-owns the coin', async () => {
      setData(SMALL);
      const { rerender } = await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
      setData(without(SMALL, 'donetsk'));
      rerender(<CollectionPage />);
      mutateMock.mockClear();

      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });

      expect(screen.getByTestId('undo-toast-message')).toHaveTextContent(
        'Donetsk Oblast (2025) removed from your collection and every set.',
      );

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'donetsk', owned: true, coin: DONETSK });
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    });

    it('names the coin that was removed', async () => {
      setData(SMALL);
      await renderPage();
      fireEvent.click(within(card('vdb')).getByTestId('status-toggle'));

      settle(null, { coinId: 'vdb', owned: false, coin: VDB });

      expect(screen.getByTestId('undo-toast-message')).toHaveTextContent(
        '1909-S VDB (1909) removed from your collection and every set.',
      );
    });

    it('shows no toast when a coin is re-owned', async () => {
      setData(SMALL);
      await renderPage();

      settle(null, { coinId: 'donetsk', owned: true, coin: DONETSK });

      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    });

    it('shows no toast when the save failed', async () => {
      setData(SMALL);
      await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      settle(new ApiError(500, 'boom'), { coinId: 'donetsk', owned: false, coin: DONETSK });

      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();
    });
  });

  describe('filters apply to removed coins too', () => {
    it('keeps a removed coin visible and counted in its country chip', async () => {
      setData(SMALL);
      const { rerender } = await renderPage();
      fireEvent.click(within(card('cent-1909')).getByTestId('status-toggle'));
      setData(without(SMALL, 'cent-1909'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'cent-1909', owned: false, coin: CENT });

      fireEvent.click(chip('USA'));

      expect(cardIds()).toEqual(['cent-1909', 'vdb']);
      expect(chipCount(chip('USA'))).toBe('2');
    });
  });

  // ---- run_20261212_220243: copies, total paid and a private note ----

  const DONETSK_DETAILS = ownWith(DONETSK, {
    grade: 'VF',
    quantity: 3,
    pricePaid: '1000.50',
    currency: 'USD',
    note: 'bought at the fair',
  });
  const ODESA_DETAILS = ownWith(ODESA, { quantity: 2, pricePaid: '95.00', currency: 'EUR', note: null });
  const CENT_PRICED = ownWith(CENT, { quantity: 1, pricePaid: '639.00', currency: 'USD' });
  const WITH_DETAILS = [CENT_PRICED, DONETSK_DETAILS, own(VDB), ODESA_DETAILS];

  describe('R21: the totals line', () => {
    it('shows copies and one sum per currency, joined as a list, ordered by the number of priced coins', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      const totals = screen.getByTestId('collection-totals');
      expect(totals).toHaveTextContent(/^7 copies · \$1,639\.50 and €95\.00 paid$/);
    });

    it('orders the currencies by the number of coins priced in them, not by their sums', async () => {
      setData([
        ownWith(DONETSK, { quantity: 2, pricePaid: '10.00', currency: 'EUR' }),
        ownWith(ODESA, { pricePaid: '5.50', currency: 'EUR' }),
        ownWith(CENT, { pricePaid: '300.25', currency: 'USD' }),
        own(VDB),
      ]);
      await renderPage();

      expect(screen.getByTestId('collection-totals')).toHaveTextContent(/^5 copies · €15\.50 and \$300\.25 paid$/);
    });

    it('is not rendered when no coin has details', async () => {
      setData(SMALL);
      await renderPage();

      expect(screen.queryByTestId('collection-totals')).not.toBeInTheDocument();
    });

    it('is not rendered when the only detail is a note (both parts are hidden)', async () => {
      setData([ownWith(CENT, { note: 'from my uncle' }), own(VDB)]);
      await renderPage();

      expect(screen.queryByTestId('collection-totals')).not.toBeInTheDocument();
    });

    it('hides the copies part when every coin has one copy', async () => {
      setData([ownWith(CENT, { pricePaid: '20.00', currency: 'USD' }), own(VDB)]);
      await renderPage();

      const totals = screen.getByTestId('collection-totals');
      expect(totals).toHaveTextContent(/^\$20\.00 paid$/);
      expect(totals.textContent).not.toMatch(/cop/);
    });

    it('hides the paid part when no coin has a price', async () => {
      setData([ownWith(CENT, { quantity: 4 }), own(VDB)]);
      await renderPage();

      const totals = screen.getByTestId('collection-totals');
      expect(totals).toHaveTextContent(/^5 copies$/);
      expect(totals.textContent).not.toMatch(/paid/);
    });

    it('reads "2 copies" for one coin with 2 copies', async () => {
      setData([ownWith(CENT, { quantity: 2 })]);
      await renderPage();

      expect(screen.getByTestId('collection-totals')).toHaveTextContent(/^2 copies$/);
    });

    it('shows a price of 0 as paid', async () => {
      setData([ownWith(CENT, { pricePaid: '0.00', currency: 'USD' }), own(VDB)]);
      await renderPage();

      expect(screen.getByTestId('collection-totals')).toHaveTextContent(/^\$0\.00 paid$/);
    });

    it('covers the whole collection whatever the filters say', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      search('odesa');
      fireEvent.click(chip('Ukraine'));
      setYears('2026', '');

      expect(cardIds()).toEqual(['odesa']);
      expect(screen.getByTestId('collection-totals')).toHaveTextContent(/^7 copies · \$1,639\.50 and €95\.00 paid$/);
    });

    it('is not rendered before the data has loaded', async () => {
      useCollectionMock.mockReturnValue(queryResult({ isLoading: true }));
      await renderPage();

      expect(screen.queryByTestId('collection-totals')).not.toBeInTheDocument();
    });

    it('ignores a coin removed on this page', async () => {
      setData(WITH_DETAILS);
      const { rerender } = await renderPage();
      expect(screen.getByTestId('collection-totals')).toHaveTextContent(/^7 copies/);

      // Odesa (2 copies, €95.00) goes: the whole line changes with it.
      fireEvent.click(within(card('odesa')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData(without(WITH_DETAILS, 'odesa'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'odesa', owned: false, coin: ODESA });

      expect(card('odesa')).toHaveAttribute('data-state', 'missing');
      const totals = screen.getByTestId('collection-totals');
      expect(totals).toHaveTextContent(/^5 copies · \$1,639\.50 paid$/);
      expect(totals.textContent).not.toContain('€');
    });
  });

  describe('R22: the Spares filter', () => {
    const WITH_SPARES = [
      own(CENT),
      ownWith(K25, { quantity: 2 }),
      ownWith(DONETSK, { quantity: 3 }),
      own(VDB),
      own(K10),
      own(ODESA),
    ];

    it('is hidden when the collection has no spares', async () => {
      setData(LARGE);
      await renderPage();

      expect(screen.queryByTestId('collection-spares-chip')).not.toBeInTheDocument();
    });

    it('shows with the number of spares, and is not pressed', async () => {
      setData(WITH_SPARES);
      await renderPage();

      const spares = screen.getByTestId('collection-spares-chip');
      expect(spares).toHaveAttribute('aria-pressed', 'false');
      expect(spares).toHaveTextContent('Spares');
      expect(within(spares).getByTestId('collection-spares-chip-count')).toHaveTextContent(/^2$/);
    });

    it('a coin with exactly 1 copy is not a spare', async () => {
      setData([ownWith(CENT, { quantity: 1 }), ownWith(VDB, { quantity: 2 })]);
      await renderPage();

      expect(within(screen.getByTestId('collection-spares-chip')).getByTestId('collection-spares-chip-count')).toHaveTextContent(
        /^1$/,
      );
    });

    it('shows only coins with 2 or more copies when pressed, and presses the chip', async () => {
      setData(WITH_SPARES);
      await renderPage();

      fireEvent.click(screen.getByTestId('collection-spares-chip'));

      expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'true');
      expect(cardIds()).toEqual(['donetsk', 'k25']);
      expect(screen.getByTestId('collection-shown-status')).toHaveTextContent(/^2 coins shown$/);
    });

    it('combines with the other filters: a coin must match all of them', async () => {
      setData([
        ownWith(K25, { quantity: 2 }),
        ownWith(DONETSK, { quantity: 3 }),
        ownWith(CENT, { quantity: 2 }),
        own(VDB),
      ]);
      await renderPage();

      fireEvent.click(screen.getByTestId('collection-spares-chip'));
      expect(cardIds()).toEqual(['donetsk', 'k25', 'cent-1909']);

      fireEvent.click(chip('USA'));

      expect(cardIds()).toEqual(['cent-1909']);
    });

    it('counts only spares that match every other filter, and makes the country counts respect Spares', async () => {
      setData(WITH_SPARES);
      await renderPage();

      search('kopiyok');
      expect(
        within(screen.getByTestId('collection-spares-chip')).getByTestId('collection-spares-chip-count'),
      ).toHaveTextContent(/^1$/);

      search('');
      fireEvent.click(screen.getByTestId('collection-spares-chip'));

      expect(chipCount(chip('Ukraine'))).toBe('2');
      expect(chipCount(chip('USA'))).toBe('0');
      expect(chipCount(screen.getByTestId('collection-country-chip-all'))).toBe('2');
    });

    it('counts as an active filter: Clear appears and turns it off', async () => {
      setData(WITH_SPARES);
      await renderPage();
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();

      fireEvent.click(screen.getByTestId('collection-spares-chip'));
      expect(screen.getByTestId('collection-filter-clear')).toBeInTheDocument();

      fireEvent.click(screen.getByTestId('collection-filter-clear'));

      expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'false');
      expect(screen.queryByTestId('collection-filter-clear')).not.toBeInTheDocument();
      expect(cardIds()).toEqual(['donetsk', 'odesa', 'k10', 'k25']);
    });

    it('with no matches shows the existing "No coins match" panel', async () => {
      setData(WITH_SPARES);
      await renderPage();
      fireEvent.click(screen.getByTestId('collection-spares-chip'));

      search('lincoln');

      expect(screen.getByTestId('collection-no-results')).toBeInTheDocument();
    });

    it('is not kept on reload (a new page starts with it off)', async () => {
      setData(WITH_SPARES);
      const first = await renderPage();
      fireEvent.click(screen.getByTestId('collection-spares-chip'));
      first.unmount();

      await renderPage();

      expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'false');
    });

    it('search does not look in notes (R23)', async () => {
      setData([ownWith(CENT, { note: 'zxqvbn provenance' }), own(VDB)]);
      await renderPage();

      search('zxqvbn');

      expect(screen.getByTestId('collection-no-results')).toBeInTheDocument();
    });
  });

  describe('R20: ×N and the note mark', () => {
    it('shows ×N and the note mark in the well of an owned card, only for the coins that have them', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      expect(within(card('donetsk')).getByTestId('coin-card-copies')).toHaveTextContent('×3');
      expect(within(card('donetsk')).getByTestId('coin-card-note')).toBeInTheDocument();
      expect(within(card('odesa')).getByTestId('coin-card-copies')).toHaveTextContent('×2');
      expect(within(card('odesa')).queryByTestId('coin-card-note')).not.toBeInTheDocument();
      expect(within(card('cent-1909')).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
      expect(within(card('vdb')).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
    });

    it('shows ×N and the note mark after the grade chip on rows', async () => {
      setData(WITH_DETAILS);
      await renderPage();
      fireEvent.click(screen.getByTestId('collection-layout-rows'));

      expect(within(row('donetsk')).getByTestId('collection-row-copies')).toHaveTextContent('×3');
      expect(within(row('donetsk')).getByTestId('collection-row-note')).toBeInTheDocument();
      expect(within(row('odesa')).getByTestId('collection-row-copies')).toHaveTextContent('×2');
      expect(within(row('odesa')).queryByTestId('collection-row-note')).not.toBeInTheDocument();
      expect(within(row('vdb')).queryByTestId('collection-row-copies')).not.toBeInTheDocument();
    });

    it('never shows a price or the text of a note on this page', async () => {
      setData(WITH_DETAILS);
      await renderPage();
      fireEvent.click(screen.getByTestId('collection-layout-rows'));

      const text = screen.getByTestId('collection-results').textContent ?? '';
      expect(text).not.toContain('bought at the fair');
      expect(text).not.toMatch(/1,?000\.50|95\.00|639\.00/);
    });

    it('shows none of them on a coin removed on this page', async () => {
      setData(WITH_DETAILS);
      const { rerender } = await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData(without(WITH_DETAILS, 'donetsk'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });

      const removed = card('donetsk');
      expect(removed).toHaveAttribute('data-state', 'missing');
      expect(within(removed).queryByTestId('coin-card-copies')).not.toBeInTheDocument();
      expect(within(removed).queryByTestId('coin-card-note')).not.toBeInTheDocument();
      expect(within(removed).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    });

    it('keeps a removed coin under Spares until the user leaves the page', async () => {
      setData(WITH_DETAILS);
      const { rerender } = await renderPage();
      expect(
        within(screen.getByTestId('collection-spares-chip')).getByTestId('collection-spares-chip-count'),
      ).toHaveTextContent(/^2$/);

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData(without(WITH_DETAILS, 'donetsk'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });

      // R22/criterion 19: the removed Donetsk (3 copies before removal) still counts as a spare, so the
      // count stays at 2 (Donetsk and Odesa), not 1 as it would from the owned items alone.
      const spares = screen.getByTestId('collection-spares-chip');
      expect(within(spares).getByTestId('collection-spares-chip-count')).toHaveTextContent(/^2$/);

      fireEvent.click(spares);

      expect(cardIds()).toEqual(['donetsk', 'odesa']);
      expect(card('donetsk')).toHaveAttribute('data-state', 'missing');
      expect(card('odesa')).toHaveAttribute('data-state', 'owned');
    });

    it('removing the only spare keeps the chip, with its count, and lists that coin as Removed under it', async () => {
      const items = [ownWith(K25, { quantity: 2 }), own(VDB)];
      setData(items);
      const { rerender } = await renderPage();
      expect(
        within(screen.getByTestId('collection-spares-chip')).getByTestId('collection-spares-chip-count'),
      ).toHaveTextContent(/^1$/);

      // K25 has 2 copies, so it has details: removing it goes through the dialog.
      fireEvent.click(within(card('k25')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'k25', owned: false, coin: K25 });
      setData(without(items, 'k25'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'k25', owned: false, coin: K25 });

      // No owned coin is a spare any more, but the removed K25 still is: the chip must not vanish.
      const spares = screen.getByTestId('collection-spares-chip');
      expect(spares).toHaveAttribute('aria-pressed', 'false');
      expect(within(spares).getByTestId('collection-spares-chip-count')).toHaveTextContent(/^1$/);

      fireEvent.click(spares);

      expect(screen.getByTestId('collection-spares-chip')).toHaveAttribute('aria-pressed', 'true');
      expect(cardIds()).toEqual(['k25']);
      const removed = card('k25');
      expect(removed).toHaveAttribute('data-state', 'missing');
      expect(within(removed).getByTestId('coin-card-status')).toHaveTextContent(/^Removed$/);
      expect(screen.queryByTestId('collection-no-results')).not.toBeInTheDocument();
    });
  });

  describe('R24: confirm before removing a coin with details', () => {
    it('a card with details asks first, and sends nothing before Remove is confirmed', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      const panel = screen.getByTestId('remove-details-panel');
      expect(panel).toHaveTextContent('The copies, price and note you saved for this coin are deleted too.');
      expect(mutateMock).not.toHaveBeenCalled();
      expect(card('donetsk')).toHaveAttribute('data-status', 'idle');

      fireEvent.click(screen.getByTestId('remove-details-confirm'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'donetsk', owned: false, coin: DONETSK_DETAILS.coin });
      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(card('donetsk')).toHaveAttribute('data-status', 'pending');
    });

    it('never shows the amount or the note in the dialog', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      const text = screen.getByTestId('remove-details-panel').textContent ?? '';
      expect(text).not.toContain('bought at the fair');
      expect(text).not.toMatch(/1,?000\.50/);
    });

    it('Cancel changes nothing', async () => {
      setData(WITH_DETAILS);
      await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      fireEvent.click(screen.getByTestId('remove-details-cancel'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
      expect(card('donetsk')).toHaveAttribute('data-status', 'idle');
      expect(card('donetsk')).toHaveAttribute('data-state', 'owned');
    });

    it('a row with details asks first too', async () => {
      setData(WITH_DETAILS);
      await renderPage();
      fireEvent.click(screen.getByTestId('collection-layout-rows'));

      fireEvent.click(within(row('odesa')).getByTestId('status-toggle'));

      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'odesa', owned: false, coin: ODESA });
    });

    it('a coin with only a grade is removed in one tap (a grade alone is not details)', async () => {
      setData([ownWith(CENT, { grade: 'VF' }), own(VDB)]);
      await renderPage();

      fireEvent.click(within(card('cent-1909')).getByTestId('status-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledTimes(1);
    });

    it('a coin with a price of 0 asks first (0 counts as a price)', async () => {
      setData([ownWith(CENT, { pricePaid: '0.00', currency: 'USD' }), own(VDB)]);
      await renderPage();

      fireEvent.click(within(card('cent-1909')).getByTestId('status-toggle'));

      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
    });

    it('a coin with only a note asks first', async () => {
      setData([ownWith(CENT, { note: 'a note' }), own(VDB)]);
      await renderPage();

      fireEvent.click(within(card('cent-1909')).getByTestId('status-toggle'));

      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
    });

    it('a coin without details is removed at once, with no dialog', async () => {
      setData(WITH_DETAILS);
      await renderPage();

      fireEvent.click(within(card('vdb')).getByTestId('status-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'vdb', owned: false, coin: VDB });
    });

    it('adding a removed coin back never asks', async () => {
      setData(WITH_DETAILS);
      const { rerender } = await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData(without(WITH_DETAILS, 'donetsk'));
      rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK });
      mutateMock.mockClear();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledTimes(1);
    });
  });

  describe('R25: Undo restores the values, from the toast and from the "Removed" card', () => {
    const DONETSK_RESTORE = {
      grade: 'VF',
      quantity: 3,
      pricePaid: '1000.50',
      currency: 'USD',
      note: 'bought at the fair',
    };

    async function removeDonetsk(data?: SetOwnershipResponse, items = WITH_DETAILS) {
      setData(items);
      const utils = await renderPage();
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      if (screen.queryByTestId('remove-details-confirm')) {
        fireEvent.click(screen.getByTestId('remove-details-confirm'));
      }
      setData(without(items, 'donetsk'));
      utils.rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: false, coin: DONETSK }, data);
      mutateMock.mockClear();
      return utils;
    }

    const removalResponse = (removed: SetOwnershipResponse['removed']): SetOwnershipResponse => ({
      coinId: 'donetsk',
      owned: false,
      ownedAt: null,
      grade: null,
      removed,
    });

    it('the toast Undo sends one re-own request that carries the server’s removed values', async () => {
      await removeDonetsk(removalResponse({ ...DONETSK_RESTORE, grade: 'VF' } as never));

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'donetsk',
        owned: true,
        coin: DONETSK,
        restore: DONETSK_RESTORE,
      });
    });

    it('the toggle on the "Removed" card does the same, also after the toast has gone', async () => {
      await removeDonetsk(removalResponse({ ...DONETSK_RESTORE, grade: 'VF' } as never));
      fireEvent.click(screen.getByTestId('undo-toast-dismiss'));
      expect(screen.queryByTestId('undo-toast')).not.toBeInTheDocument();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'donetsk',
        owned: true,
        coin: DONETSK,
        restore: DONETSK_RESTORE,
      });
    });

    it('the toggle on a "Removed" row restores the values too', async () => {
      setData(WITH_DETAILS);
      const utils = await renderPage();
      fireEvent.click(screen.getByTestId('collection-layout-rows'));
      fireEvent.click(within(row('odesa')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData(without(WITH_DETAILS, 'odesa'));
      utils.rerender(<CollectionPage />);
      settle(
        null,
        { coinId: 'odesa', owned: false, coin: ODESA },
        removalResponse({ grade: null, quantity: 2, pricePaid: '95.00', currency: 'EUR', note: null }),
      );
      mutateMock.mockClear();

      fireEvent.click(within(row('odesa')).getByTestId('status-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'odesa',
        owned: true,
        coin: ODESA,
        restore: { quantity: 2, pricePaid: '95.00', currency: 'EUR' },
      });
    });

    it('falls back to the values of the cached item when the answer carries none', async () => {
      await removeDonetsk(undefined);

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'donetsk',
        owned: true,
        coin: DONETSK,
        restore: DONETSK_RESTORE,
      });
    });

    it('prefers the server’s values over the cached ones', async () => {
      await removeDonetsk(
        removalResponse({ grade: 'XF', quantity: 5, pricePaid: '7.00', currency: 'GBP', note: 'server note' }),
      );

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'donetsk',
        owned: true,
        coin: DONETSK,
        restore: { grade: 'XF', quantity: 5, pricePaid: '7.00', currency: 'GBP', note: 'server note' },
      });
    });

    it('has no restore key when the removed coin had only default values', async () => {
      setData(SMALL);
      const utils = await renderPage();
      fireEvent.click(within(card('vdb')).getByTestId('status-toggle'));
      setData(without(SMALL, 'vdb'));
      utils.rerender(<CollectionPage />);
      settle(
        null,
        { coinId: 'vdb', owned: false, coin: VDB },
        removalResponse({ grade: null, quantity: 1, pricePaid: null, currency: null, note: null }),
      );
      mutateMock.mockClear();

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect('restore' in (mutateMock.mock.calls[0][0] as object)).toBe(false);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'vdb', owned: true, coin: VDB });
    });

    it('restores a coin that had only a grade', async () => {
      setData(SMALL);
      const utils = await renderPage();
      fireEvent.click(within(card('vdb')).getByTestId('status-toggle'));
      setData(without(SMALL, 'vdb'));
      utils.rerender(<CollectionPage />);
      settle(
        null,
        { coinId: 'vdb', owned: false, coin: VDB },
        removalResponse({ grade: 'AU', quantity: 1, pricePaid: null, currency: null, note: null }),
      );
      mutateMock.mockClear();

      fireEvent.click(screen.getByTestId('undo-toast-undo'));

      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'vdb', owned: true, coin: VDB, restore: { grade: 'AU' } });
    });

    it('when a coin is removed a second time its entry is replaced, so Undo restores the newer values', async () => {
      const utils = await removeDonetsk(removalResponse({ ...DONETSK_RESTORE, grade: 'VF' } as never));
      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      // Back in the collection, now with other values.
      const changed = ownWith(DONETSK, { grade: null, quantity: 9, pricePaid: '1.00', currency: 'CHF', note: null });
      setData([CENT_PRICED, changed, own(VDB), ODESA_DETAILS]);
      utils.rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: true, coin: DONETSK });
      mutateMock.mockClear();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));
      fireEvent.click(screen.getByTestId('remove-details-confirm'));
      setData([CENT_PRICED, own(VDB), ODESA_DETAILS]);
      utils.rerender(<CollectionPage />);
      settle(
        null,
        { coinId: 'donetsk', owned: false, coin: DONETSK },
        removalResponse({ grade: null, quantity: 9, pricePaid: '1.00', currency: 'CHF', note: null }),
      );
      mutateMock.mockClear();

      fireEvent.click(within(card('donetsk')).getByTestId('status-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({
        coinId: 'donetsk',
        owned: true,
        coin: DONETSK,
        restore: { quantity: 9, pricePaid: '1.00', currency: 'CHF' },
      });
    });

    it('shows the values again once the coin is back (×N returns on the card)', async () => {
      const utils = await removeDonetsk(removalResponse({ ...DONETSK_RESTORE, grade: 'VF' } as never));
      fireEvent.click(screen.getByTestId('undo-toast-undo'));
      setData(WITH_DETAILS);
      utils.rerender(<CollectionPage />);
      settle(null, { coinId: 'donetsk', owned: true, coin: DONETSK });

      expect(card('donetsk')).toHaveAttribute('data-state', 'owned');
      expect(within(card('donetsk')).getByTestId('coin-card-copies')).toHaveTextContent('×3');
      expect(within(card('donetsk')).getByTestId('coin-card-note')).toBeInTheDocument();
    });
  });

  // ---- run_20261221_212338: melt value block ----

  describe('melt value block', () => {
    const SILVER_ONLY_MELT: CollectionMelt = {
      silver: {
        totalUsd: 69.61,
        spot: { pricePerOztUsd: 30, fetchedAt: '2026-12-21T06:00:01.000Z', stale: false },
      },
      gold: { totalUsd: 0, spot: null },
      totalUsd: 69.61,
    };

    function setMelt(data: CollectionMelt | undefined) {
      useCollectionMeltMock.mockReturnValue({ data, isLoading: false, isError: false } as never);
    }

    it('shows the block, with the total and the silver amount, when the user owns coins and the totals loaded', async () => {
      setData(SMALL);
      setMelt(SILVER_ONLY_MELT);
      await renderPage();

      expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
      expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('$69.61');
      expect(screen.getByTestId('collection-melt-silver-amount')).toHaveTextContent('$69.61');
      expect(screen.getByTestId('collection-melt-note')).toBeInTheDocument();
    });

    it('sits in the header, after the totals line when there is one', async () => {
      setData(WITH_DETAILS);
      setMelt(SILVER_ONLY_MELT);
      await renderPage();

      const totals = screen.getByTestId('collection-totals');
      const melt = screen.getByTestId('collection-melt');
      expect(totals.compareDocumentPosition(melt) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('is not rendered while the totals have not loaded', async () => {
      setData(SMALL);
      setMelt(undefined);
      await renderPage();

      expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
    });

    it('is not rendered when the user owns nothing, even if the hook has data', async () => {
      setData([]);
      setMelt(SILVER_ONLY_MELT);
      await renderPage();

      expect(screen.getByTestId('collection-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('collection-melt')).not.toBeInTheDocument();
    });

    it('stays the same when a filter is on: it covers the whole collection', async () => {
      setData(SMALL);
      setMelt(SILVER_ONLY_MELT);
      await renderPage();
      const before = screen.getByTestId('collection-melt').textContent;
      expect(before).toContain('$69.61');

      search('odesa');
      fireEvent.click(chip('Ukraine'));
      setYears('2026', '');

      expect(cardIds()).toEqual(['odesa']);
      expect(screen.getByTestId('collection-melt')).toBeInTheDocument();
      expect(screen.getByTestId('collection-melt').textContent).toBe(before);

      search('zzzz');
      expect(screen.getByTestId('collection-no-results')).toBeInTheDocument();
      expect(screen.getByTestId('collection-melt').textContent).toBe(before);
    });

    it('follows the data it is given', async () => {
      setData(SMALL);
      setMelt({
        ...SILVER_ONLY_MELT,
        silver: { ...SILVER_ONLY_MELT.silver, totalUsd: 12.34 },
        totalUsd: 12.34,
      });
      await renderPage();

      expect(screen.getByTestId('collection-melt-total')).toHaveTextContent('$12.34');
      expect(screen.getByTestId('collection-melt-total').textContent).not.toContain('69.61');
    });
  });
});
