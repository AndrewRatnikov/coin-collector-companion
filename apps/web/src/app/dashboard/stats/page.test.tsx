/**
 * Tests for: StatsPage (/dashboard/stats), with its section components rendered through it
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Page: /dashboard/stats and the component sections;
 *                  § Approach › Page state logic
 * Covers criteria: #1, #3, #7, #8, #9, #10, #11, #12, #13, #15, #16, #17, #18, #20 (from prd.md)
 *
 * The data hooks are mocked (useCollection, useSetMemberships) as the contract says, so the page is tested on
 * its own logic: the states, the section handling, the page state and the analytics event. Only Date is faked,
 * set to 2026-09-14 (local noon), so every date in the fixture is deterministic in any time zone.
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: the testid of a recent-list row (stats-recent-item) may sit on the link or on a wrapper, so
 *   the tests read the href from the element itself or the link inside it.
 * - CONTRACT_GAP: the loading skeleton and the server-waking notice are checked through server-waking-notice
 *   (an existing testid) after 3 seconds of fake timers.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import {
  NO_COIN_PHOTOS,
  type CatalogCoin,
  type CoinGrade,
  type OwnershipCurrency,
  type OwnershipItem,
  type SetMembership,
} from '@coin-collector/shared';
import StatsPage from '@/app/dashboard/stats/page';
import { useCollection } from '@/lib/hooks/use-collection';
import { useSetMemberships } from '@/lib/hooks/use-user-sets';
import { track } from '@/lib/analytics';
import { setStoredToken } from '@/lib/auth-token';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useSetMemberships: vi.fn(),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
}));

const useCollectionMock = vi.mocked(useCollection);
const useSetMembershipsMock = vi.mocked(useSetMemberships);
const trackMock = vi.mocked(track);

const collectionRefetch = vi.fn();
const membershipsRefetch = vi.fn();

function queryResult(refetch: () => void, overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, refetch, ...overrides } as never;
}

function setCollection(overrides: Record<string, unknown> = {}) {
  useCollectionMock.mockReturnValue(queryResult(collectionRefetch, overrides));
}

function setMemberships(overrides: Record<string, unknown> = {}) {
  useSetMembershipsMock.mockReturnValue(queryResult(membershipsRefetch, overrides));
}

// ---------- fixtures ----------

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
  material: null,
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date(2026, 0, 1),
  updatedAt: new Date(2026, 0, 1),
};

interface Spec {
  id: string;
  over?: Partial<CatalogCoin>;
  at: Date;
  grade?: CoinGrade;
  price?: string;
  currency?: OwnershipCurrency;
  quantity?: number;
}

function d(month: number, day: number, hour = 12): Date {
  return new Date(2026, month - 1, day, hour);
}

function make(spec: Spec): OwnershipItem {
  const coin: CatalogCoin = { ...BASE, id: spec.id, ...spec.over };
  return {
    coinId: coin.id,
    coin,
    ownedAt: spec.at,
    grade: spec.grade ?? null,
    ...(spec.quantity !== undefined ? { quantity: spec.quantity } : {}),
    ...(spec.price !== undefined ? { pricePaid: spec.price, currency: spec.currency ?? 'USD' } : {}),
  };
}

const CENT = { denomination: '1 Cent', material: 'Bronze (95% copper, 5% zinc)', weightG: 3 };
const DIME = { denomination: 'Dime', material: 'Silver', weightG: 2.5 };
const NICKEL = { denomination: 'Nickel', material: 'Copper-nickel' };

// Twelve coins over four months: nine from the USA, three from Ukraine. Today is 2026-09-14.
const FULL: OwnershipItem[] = [
  make({ id: 'u1', over: { ...CENT, year: 1909 }, at: d(6, 10) }),
  make({ id: 'u2', over: { ...CENT, year: 1914, mintMark: 'D', isKeyDate: true }, at: d(6, 10) }),
  make({ id: 'u3', over: { ...CENT, year: 1944 }, at: d(6, 12), price: '50.00', currency: 'USD' }),
  make({ id: 'u4', over: { ...CENT, year: 1955 }, at: d(6, 20), quantity: 2 }),
  make({ id: 'a1', over: { ...DIME, year: 1964 }, at: d(8, 3), grade: 'F', price: '10.00', currency: 'USD' }),
  make({ id: 'a2', over: { ...DIME, year: 1965 }, at: d(8, 4), grade: 'VF', price: '20.00', currency: 'USD' }),
  make({ id: 'a3', over: { ...NICKEL, year: 1971 }, at: d(8, 5), grade: 'XF' }),
  make({ id: 'a4', over: { ...NICKEL, year: 1972 }, at: d(8, 6) }),
  make({ id: 'a5', over: { ...NICKEL, year: 1980, material: null }, at: d(8, 7) }),
  make({
    id: 'k1',
    over: { country: 'Ukraine', denomination: '25 Kopiyok', year: 1992, name: 'Ukraine 25 Kopiyok' },
    at: d(9, 1),
    price: '5.00',
    currency: 'EUR',
  }),
  make({
    id: 'k2',
    over: { country: 'Ukraine', denomination: '10 Kopiyok', year: 2001, name: 'Ukraine 10 Kopiyok' },
    at: d(9, 2),
  }),
  make({
    id: 'k3',
    over: { country: 'Ukraine', denomination: '10 Hryvnias', year: 2025, name: 'Ukraine 10 Hryvnias' },
    at: d(9, 3),
  }),
];

const MEMBERSHIPS: SetMembership[] = [
  { id: 's1', name: 'Wheat', minGrade: 'VF', coinIds: ['u1', 'u2', 'a1', 'not-owned'] },
  { id: 's2', name: 'Empty', minGrade: null, coinIds: [] },
  { id: 's3', name: 'Other', minGrade: null, coinIds: ['k1', 'k2'] },
];

const NO_PRICES: OwnershipItem[] = FULL.map((item) => {
  const { pricePaid: _price, currency: _currency, ...rest } = item;
  void _price;
  void _currency;
  return rest;
});

const ONE_DAY: OwnershipItem[] = Array.from({ length: 12 }, (_, i) => make({ id: `d${i}`, at: d(9, 14) }));
const SMALL: OwnershipItem[] = FULL.slice(0, 3);

// ---------- helpers ----------

function ready(items: OwnershipItem[] = FULL, memberships: SetMembership[] = MEMBERSHIPS) {
  setCollection({ data: items });
  setMemberships({ data: memberships });
}

async function renderPage() {
  setStoredToken('tok-abc');
  const utils = render(<StatsPage />);
  await screen.findByTestId('stats-page');
  return utils;
}

function hrefOf(element: HTMLElement): string | null {
  const link = element.tagName === 'A' ? element : element.querySelector('a');
  return link?.getAttribute('href') ?? null;
}

function click(testId: string) {
  fireEvent.click(screen.getByTestId(testId));
}

function chipOf(currency: string): HTMLElement {
  const found = screen.getAllByTestId('stats-currency-chip').find((el) => el.getAttribute('data-currency') === currency);
  if (!found) throw new Error(`No currency chip ${currency}`);
  return found;
}

function labelsIn(testId: string): Array<string | null> {
  return within(screen.getByTestId(testId))
    .getAllByTestId('stats-bar-row')
    .map((row) => row.getAttribute('data-label'));
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState({}, '', '/dashboard/stats');
  replaceMock.mockClear();
  trackMock.mockClear();
  collectionRefetch.mockReset();
  membershipsRefetch.mockReset();
  useCollectionMock.mockReset();
  useSetMembershipsMock.mockReset();
  ready();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 8, 14, 12));
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  window.history.replaceState({}, '', '/');
});

// ---------- access ----------

describe('StatsPage: access (criterion 1)', () => {
  it('redirects to /login and renders no page without a token', async () => {
    render(<StatsPage />);

    await vi.waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login'));
    expect(screen.queryByTestId('stats-page')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-title')).not.toBeInTheDocument();
  });

  it('sends no analytics event when signed out', async () => {
    render(<StatsPage />);

    await vi.waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login'));
    expect(trackMock).not.toHaveBeenCalled();
  });

  it('renders the page with the title for a signed-in collector', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-page').tagName).toBe('MAIN');
    expect(screen.getByTestId('stats-title').tagName).toBe('H1');
    expect(screen.getByTestId('stats-title')).toHaveTextContent('Your stats');
  });

  it('asks for the collection with no argument, so it shares the app query', async () => {
    await renderPage();

    expect(useCollectionMock).toHaveBeenCalled();
    for (const call of useCollectionMock.mock.calls) expect(call).toHaveLength(0);
  });
});

// ---------- analytics ----------

describe('StatsPage: stats_viewed (criterion 3)', () => {
  it('is sent once with no properties when the full page opens', async () => {
    await renderPage();

    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledWith('stats_viewed', {});
  });

  it.each([
    ['loading', () => setCollection()],
    ['failed load', () => setCollection({ isError: true })],
    ['empty', () => ready([])],
    ['small', () => ready(SMALL)],
    ['full', () => ready(FULL)],
  ])('is sent once in the %s state', async (_name, arrange) => {
    arrange();
    await renderPage();

    expect(trackMock).toHaveBeenCalledTimes(1);
    expect(trackMock).toHaveBeenCalledWith('stats_viewed', {});
  });

  it('is not sent again on a section change, a picked set, a re-render, or new data', async () => {
    const { rerender } = await renderPage();

    click('stats-chip-metals');
    click('stats-chip-progress');
    fireEvent.change(screen.getByTestId('stats-set-picker'), { target: { value: 's1' } });
    ready([...FULL]);
    rerender(<StatsPage />);

    expect(trackMock).toHaveBeenCalledTimes(1);
  });

  it('is sent again when the page is opened again (a new mount)', async () => {
    const first = await renderPage();
    first.unmount();

    await renderPage();

    expect(trackMock).toHaveBeenCalledTimes(2);
  });
});

// ---------- loading, error, empty, small ----------

describe('StatsPage: loading (criterion 20)', () => {
  it('shows the title and a busy loading block while the collection loads', async () => {
    setCollection();
    await renderPage();

    expect(screen.getByTestId('stats-title')).toBeInTheDocument();
    expect(screen.getByTestId('stats-loading')).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByTestId('stats-tiles')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-sections')).not.toBeInTheDocument();
  });

  it('waits for both requests: memberships still loading is loading too', async () => {
    setCollection({ data: FULL });
    setMemberships();
    await renderPage();

    expect(screen.getByTestId('stats-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-tiles')).not.toBeInTheDocument();
  });

  it('shows the waking-server line only after 3 seconds', async () => {
    vi.useRealTimers();
    vi.useFakeTimers();
    setCollection();
    setStoredToken('tok-abc');
    render(<StatsPage />);

    expect(screen.getByTestId('stats-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('server-waking-notice')).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(3100);
    });

    expect(screen.getByTestId('server-waking-notice')).toBeInTheDocument();
  });

  it('leaves the loading block once both requests have data', async () => {
    setCollection();
    const { rerender } = await renderPage();
    expect(screen.getByTestId('stats-loading')).toBeInTheDocument();

    ready();
    rerender(<StatsPage />);

    expect(screen.queryByTestId('stats-loading')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-tiles')).toBeInTheDocument();
  });
});

describe('StatsPage: failed load (criterion 20)', () => {
  it('shows the title and an alert with no partial page when the collection fails with no data', async () => {
    setCollection({ isError: true });
    await renderPage();

    expect(screen.getByTestId('stats-title')).toBeInTheDocument();
    expect(screen.getByTestId('stats-error')).toHaveAttribute('role', 'alert');
    expect(screen.queryByTestId('stats-tiles')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-loading')).not.toBeInTheDocument();
  });

  it('shows the alert when the memberships fail with no data, although the collection loaded', async () => {
    setCollection({ data: FULL });
    setMemberships({ isError: true });
    await renderPage();

    expect(screen.getByTestId('stats-error')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-tiles')).not.toBeInTheDocument();
  });

  it('retries only the request that failed', async () => {
    setCollection({ data: FULL });
    setMemberships({ isError: true });
    await renderPage();

    click('stats-retry');

    expect(membershipsRefetch).toHaveBeenCalledTimes(1);
    expect(collectionRefetch).not.toHaveBeenCalled();
  });

  it('retries the collection when only the collection failed', async () => {
    setCollection({ isError: true });
    setMemberships({ data: MEMBERSHIPS });
    await renderPage();

    click('stats-retry');

    expect(collectionRefetch).toHaveBeenCalledTimes(1);
    expect(membershipsRefetch).not.toHaveBeenCalled();
  });

  it('retries both when both failed', async () => {
    setCollection({ isError: true });
    setMemberships({ isError: true });
    await renderPage();

    click('stats-retry');

    expect(collectionRefetch).toHaveBeenCalledTimes(1);
    expect(membershipsRefetch).toHaveBeenCalledTimes(1);
  });

  it('keeps showing the data when a refetch fails (isError with cached data)', async () => {
    setCollection({ data: FULL, isError: true });
    setMemberships({ data: MEMBERSHIPS, isError: true });
    await renderPage();

    expect(screen.queryByTestId('stats-error')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-tiles')).toBeInTheDocument();
  });
});

describe('StatsPage: empty and small states (criterion 9)', () => {
  it('shows the empty card with its two links and nothing else for no coins', async () => {
    ready([]);
    await renderPage();

    expect(screen.getByTestId('stats-empty')).toBeInTheDocument();
    expect(screen.getByTestId('stats-empty-primary')).toHaveAttribute('href', '/dashboard');
    expect(screen.getByTestId('stats-empty-import')).toHaveAttribute('href', '/collection/import');
    expect(screen.queryByTestId('stats-tiles')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-sections')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-empty-import-sources')).toHaveTextContent(
      /^From a spreadsheet, OpenNumismat, Colnect or uCoin\.$/,
    );
    expect(screen.queryByTestId('stats-import-line')).not.toBeInTheDocument();
  });

  it.each([
    ['the small state', () => SMALL],
    ['the full state', () => FULL],
  ])('adds the one-line import link under the stats in %s', async (_name, items) => {
    ready(items());
    await renderPage();

    const line = screen.getByTestId('stats-import-line');
    expect(line).toHaveTextContent('Keep some coins in a spreadsheet or another app?');
    const link = within(line).getByTestId('stats-import-link');
    expect(link).toHaveTextContent('Import them');
    expect(link).toHaveAttribute('href', '/collection/import');
  });

  it('shows tiles, the summary card and the recent list for 1 to 9 coins, with no chips or charts', async () => {
    ready(SMALL);
    await renderPage();

    expect(screen.getByTestId('stats-tiles')).toBeInTheDocument();
    expect(screen.getByTestId('stats-small-card')).toBeInTheDocument();
    expect(screen.getByTestId('stats-recent-card')).toBeInTheDocument();
    expect(screen.getAllByTestId('stats-recent-item')).toHaveLength(3);
    expect(screen.queryByTestId('stats-sections')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-progress-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-progress-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-recent-month')).not.toBeInTheDocument();
  });

  it('ignores ?section= in the small state', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?section=metals');
    ready(SMALL);
    await renderPage();

    expect(screen.getByTestId('stats-small-card')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-metals-card')).not.toBeInTheDocument();
  });

  it('is small at 9 coins and full at 10', async () => {
    ready(FULL.slice(0, 9));
    const nine = await renderPage();
    expect(screen.getByTestId('stats-small-card')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-sections')).not.toBeInTheDocument();
    nine.unmount();

    ready(FULL.slice(0, 10));
    await renderPage();
    expect(screen.queryByTestId('stats-small-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-sections')).toBeInTheDocument();
  });

  it('writes the small card lines for the coins', async () => {
    ready(SMALL);
    await renderPage();

    expect(screen.getByTestId('stats-small-coins')).toHaveTextContent('3');
    expect(screen.getByTestId('stats-small-countries')).toHaveTextContent('USA 3');
    expect(screen.getByTestId('stats-small-years')).toHaveTextContent('1909');
    expect(screen.getByTestId('stats-small-years')).toHaveTextContent('1944');
    expect(screen.getByTestId('stats-small-graded')).toHaveTextContent('0 of 3');
    expect(screen.getByTestId('stats-small-note')).toHaveTextContent('10');
  });
});

// ---------- headline tiles ----------

describe('StatsPage: headline tiles (criterion 7)', () => {
  it('shows the coin count, the year count, the weight and what was paid', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-tile-coins-value')).toHaveTextContent('12');
    expect(screen.getByTestId('stats-tile-year-value')).toHaveTextContent('12');
    expect(screen.getByTestId('stats-tile-weight-value')).toHaveTextContent(/20\.0\s?g/);
    expect(screen.getByTestId('stats-tile-paid-value')).toHaveTextContent('$80.00');
    expect(screen.getByTestId('stats-tile-paid')).toHaveTextContent('€5.00');
  });

  it('leaves out the weight tile when no coin has a weight and the paid tile when no coin has a price', async () => {
    ready(ONE_DAY);
    await renderPage();

    expect(screen.getByTestId('stats-tile-coins')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-tile-weight')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-tile-paid')).not.toBeInTheDocument();
  });
});

// ---------- sections and the URL ----------

describe('StatsPage: section chips and the URL (criterion 8)', () => {
  it('shows the five chips in order, with Progress pressed by default', async () => {
    await renderPage();

    const group = screen.getByTestId('stats-sections');
    expect(group).toHaveAttribute('role', 'group');
    const chips = within(group).getAllByRole('button');
    expect(chips.map((chip) => chip.getAttribute('data-testid'))).toEqual([
      'stats-chip-progress',
      'stats-chip-countries',
      'stats-chip-metals',
      'stats-chip-grades',
      'stats-chip-spending',
    ]);
    expect(screen.getByTestId('stats-chip-progress')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-chip-metals')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('stats-progress-card')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-metals-card')).not.toBeInTheDocument();
  });

  it('opens on the section named in the URL', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?section=grades');
    await renderPage();

    expect(screen.getByTestId('stats-chip-grades')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-grades-card')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-progress-card')).not.toBeInTheDocument();
  });

  it('falls back to Progress for an unknown section', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?section=bogus');
    await renderPage();

    expect(screen.getByTestId('stats-chip-progress')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-progress-card')).toBeInTheDocument();
  });

  it('leaves out the Spending chip with no prices, and treats ?section=spending as Progress', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?section=spending');
    ready(NO_PRICES);
    await renderPage();

    expect(screen.queryByTestId('stats-chip-spending')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-chip-progress')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-progress-card')).toBeInTheDocument();
  });

  it('opens Spending from the URL when there are prices', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?section=spending');
    await renderPage();

    expect(screen.getByTestId('stats-chip-spending')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-spending-card')).toBeInTheDocument();
  });

  it('switches the section on a tap and replaces the URL without pushing', async () => {
    const pushSpy = vi.spyOn(window.history, 'pushState');
    const replaceSpy = vi.spyOn(window.history, 'replaceState');
    await renderPage();

    click('stats-chip-metals');

    expect(screen.getByTestId('stats-metals-card')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-progress-card')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-chip-metals')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-chip-progress')).toHaveAttribute('aria-pressed', 'false');
    expect(new URLSearchParams(window.location.search).get('section')).toBe('metals');
    expect(replaceSpy).toHaveBeenCalled();
    expect(pushSpy).not.toHaveBeenCalled();
  });

  it('keeps the other parameters and the hash when it writes the section', async () => {
    window.history.replaceState({}, '', '/dashboard/stats?foo=1#top');
    await renderPage();

    click('stats-chip-countries');

    expect(window.location.pathname).toBe('/dashboard/stats');
    expect(new URLSearchParams(window.location.search).get('foo')).toBe('1');
    expect(new URLSearchParams(window.location.search).get('section')).toBe('countries');
    expect(window.location.hash).toBe('#top');
  });
});

// ---------- progress ----------

describe('StatsPage: progress section (criteria 10, 11, 12, 18)', () => {
  it('draws the progress chart as one labelled image, with the legend and the dates note', async () => {
    await renderPage();

    const chart = screen.getByTestId('stats-progress-chart');
    expect(chart).toHaveAttribute('role', 'img');
    expect(chart.getAttribute('aria-label')).toBeTruthy();
    expect(within(chart).getAllByTestId('stats-chart-column')).toHaveLength(4);
    expect(screen.getByTestId('stats-progress-legend')).toBeInTheDocument();
    expect(screen.getByTestId('stats-progress-note')).toHaveTextContent('Built from the date each coin was last marked owned');
    expect(screen.queryByTestId('stats-progress-later')).not.toBeInTheDocument();
  });

  it('says how many coins are owned', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-progress-sentence')).toHaveTextContent('You own 12 coins.');
  });

  it('shows no chart and the later line when everything was added on one day', async () => {
    ready(ONE_DAY);
    await renderPage();

    expect(screen.queryByTestId('stats-progress-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-progress-legend')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-table-toggle')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-progress-later')).toHaveTextContent(
      'The chart starts once you add coins in another month.',
    );
    expect(screen.getByTestId('stats-progress-card')).toHaveTextContent('They were all added on');
    expect(screen.getByTestId('stats-recent-card')).toBeInTheDocument();
  });

  it('opens the same numbers as a table, and closes it again', async () => {
    await renderPage();
    const toggle = screen.getByTestId('stats-table-toggle');

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByTestId('stats-table')).not.toBeInTheDocument();

    fireEvent.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const table = screen.getByTestId('stats-table');
    expect(within(table).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['Period', 'Added', 'Total']);
    expect(within(table).getAllByRole('row')).toHaveLength(5);

    fireEvent.click(toggle);

    expect(screen.queryByTestId('stats-table')).not.toBeInTheDocument();
  });

  it('lists the pickable sets, and leaves the picker out with none', async () => {
    await renderPage();

    const picker = screen.getByTestId('stats-set-picker');
    const values = within(picker)
      .getAllByRole('option')
      .map((o) => o.getAttribute('value'));
    expect(values).toEqual(['all', 's3', 's1']);
  });

  it('has no picker when no set holds a coin', async () => {
    ready(FULL, [{ id: 's2', name: 'Empty', minGrade: null, coinIds: [] }]);
    await renderPage();

    expect(screen.queryByTestId('stats-set-picker')).not.toBeInTheDocument();
  });

  it('shows the set sentence, the four milestones and the set note for a picked set', async () => {
    await renderPage();

    fireEvent.change(screen.getByTestId('stats-set-picker'), { target: { value: 's1' } });

    expect(screen.getByTestId('stats-progress-sentence')).toHaveTextContent('Wheat is 75% complete: 3 of 4 coins.');
    const rows = within(screen.getByTestId('stats-milestones')).getAllByTestId('stats-milestone');
    expect(rows.map((r) => r.getAttribute('data-percent'))).toEqual(['25', '50', '75', '100']);
    expect(rows[0]).not.toHaveTextContent('Not reached yet');
    expect(rows[3]).toHaveTextContent('Not reached yet');
    expect(screen.getByTestId('stats-progress-note')).toHaveTextContent('Uses the coins in this set today');
    expect(screen.getByTestId('stats-progress-note')).not.toHaveTextContent('Built from the date');
  });

  it('shows only the sentence for a set with no owned coins', async () => {
    ready(FULL, [...MEMBERSHIPS, { id: 's4', name: 'Zed', minGrade: null, coinIds: ['nobody'] }]);
    await renderPage();

    fireEvent.change(screen.getByTestId('stats-set-picker'), { target: { value: 's4' } });

    expect(screen.getByTestId('stats-progress-sentence')).toHaveTextContent('You don’t own any coins from this set yet.');
    expect(screen.queryByTestId('stats-progress-chart')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-milestones')).not.toBeInTheDocument();
  });

  it('keeps the picked set when the section changes and comes back', async () => {
    await renderPage();
    fireEvent.change(screen.getByTestId('stats-set-picker'), { target: { value: 's1' } });

    click('stats-chip-metals');
    click('stats-chip-progress');

    expect(screen.getByTestId('stats-set-picker')).toHaveValue('s1');
    expect(screen.getByTestId('stats-milestones')).toBeInTheDocument();
  });

  it('falls back to the whole collection when the picked set is gone after a refetch', async () => {
    const { rerender } = await renderPage();
    fireEvent.change(screen.getByTestId('stats-set-picker'), { target: { value: 's1' } });
    expect(screen.getByTestId('stats-milestones')).toBeInTheDocument();

    setMemberships({ data: MEMBERSHIPS.filter((s) => s.id !== 's1') });
    rerender(<StatsPage />);

    expect(screen.getByTestId('stats-set-picker')).toHaveValue('all');
    expect(screen.queryByTestId('stats-milestones')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-progress-sentence')).toHaveTextContent('You own 12 coins.');
  });
});

describe('StatsPage: recent activity (criterion 12)', () => {
  it('shows this month, this year and the average per week', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-recent-month')).toHaveTextContent('3');
    expect(screen.getByTestId('stats-recent-year')).toHaveTextContent('12');
    // Jun 10 to Sep 14 is 97 days, so 12 coins is 0.87 a week.
    expect(screen.getByTestId('stats-recent-average')).toHaveTextContent('0.9');
    expect(screen.queryByTestId('stats-recent-note')).not.toBeInTheDocument();
  });

  it('hides the average when the first coin is less than 28 days old', async () => {
    ready(ONE_DAY);
    await renderPage();

    expect(screen.getByTestId('stats-recent-month')).toHaveTextContent('12');
    expect(screen.queryByTestId('stats-recent-average')).not.toBeInTheDocument();
  });

  it('lists the five latest coins, each a link to its coin page', async () => {
    await renderPage();

    const items = within(screen.getByTestId('stats-recent-list')).getAllByTestId('stats-recent-item');
    expect(items.map((item) => hrefOf(item))).toEqual([
      '/catalog/k3',
      '/catalog/k2',
      '/catalog/k1',
      '/catalog/a5',
      '/catalog/a4',
    ]);
  });
});

// ---------- countries and years ----------

describe('StatsPage: countries and years section (criterion 13)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/dashboard/stats?section=countries');
  });

  it('shows the top country, with a link to Collection for each country bar', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-country-sentence')).toHaveTextContent('Your top country is USA, with 9 of your 12 coins.');
    const list = screen.getByTestId('stats-country-list');
    const links = within(list).getAllByTestId('stats-bar-link');
    expect(links.map((l) => l.getAttribute('href'))).toEqual(['/collection?country=USA', '/collection?country=Ukraine']);
  });

  it('lists the denominations of the first country as plain rows, and follows the select', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-denomination-select')).toHaveValue('USA');
    expect(labelsIn('stats-denomination-list')).toEqual(['1 Cent', 'Nickel', 'Dime']);
    expect(within(screen.getByTestId('stats-denomination-list')).queryByTestId('stats-bar-link')).not.toBeInTheDocument();

    fireEvent.change(screen.getByTestId('stats-denomination-select'), { target: { value: 'Ukraine' } });

    expect(labelsIn('stats-denomination-list')).toEqual(['10 Hryvnias', '10 Kopiyok', '25 Kopiyok']);
  });

  it('keeps the chosen country when the section changes and comes back', async () => {
    await renderPage();
    fireEvent.change(screen.getByTestId('stats-denomination-select'), { target: { value: 'Ukraine' } });

    click('stats-chip-grades');
    click('stats-chip-countries');

    expect(screen.getByTestId('stats-denomination-select')).toHaveValue('Ukraine');
  });

  it('shows the decade chart with the biggest real decade, earliest on a tie', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-years-sentence')).toHaveTextContent('1960s');
    const chart = screen.getByTestId('stats-years-chart');
    expect(chart).toHaveAttribute('role', 'img');
    expect(within(chart).getAllByTestId('stats-chart-column')).toHaveLength(13);
    expect(screen.getByTestId('stats-years-hint')).toBeInTheDocument();
  });

  it('opens the decade table with a link per decade, the same as the column link', async () => {
    await renderPage();

    fireEvent.click(screen.getByTestId('stats-table-toggle'));

    const decadeLinks = screen.getAllByTestId('stats-decade-link');
    expect(decadeLinks).toHaveLength(13);
    expect(decadeLinks[0]).toHaveAttribute('href', '/collection?yearFrom=1900&yearTo=1909');
    const columnHrefs = within(screen.getByTestId('stats-years-chart'))
      .getAllByTestId('stats-chart-link')
      .map((link) => link.getAttribute('href'));
    expect(decadeLinks.map((link) => link.getAttribute('href'))).toEqual(columnHrefs);
  });
});

// ---------- metals ----------

describe('StatsPage: metals section (criterion 15)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/dashboard/stats?section=metals');
  });

  it('counts coins by normalized metal, with the brackets dropped', async () => {
    await renderPage();

    expect(labelsIn('stats-metals-list')).toEqual(['Bronze', 'Copper-nickel', 'Silver']);
    expect(screen.getByTestId('stats-metals-sentence')).toHaveTextContent('Bronze is your most common metal, in 4 coins.');
  });

  it('shows the coins without a metal and the weight lines', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-metals-without')).toHaveTextContent('4 coins without this data.');
    expect(screen.getByTestId('stats-weight-total')).toHaveTextContent(/20\.0\s?g/);
    expect(screen.getByTestId('stats-weight-missing')).toHaveTextContent('6 coins have no weight recorded');
    expect(screen.queryByTestId('stats-weight-none')).not.toBeInTheDocument();
  });

  it('says so when no coin has a metal or a weight, and leaves the list and the zero lines out', async () => {
    ready(ONE_DAY);
    await renderPage();

    expect(screen.getByTestId('stats-metals-sentence')).toHaveTextContent('None of your coins has a metal recorded.');
    expect(screen.queryByTestId('stats-metals-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-metals-without')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-weight-none')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-weight-total')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-weight-missing')).not.toBeInTheDocument();
  });
});

// ---------- grades ----------

describe('StatsPage: grades section (criterion 16)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/dashboard/stats?section=grades');
  });

  it('lists the seven grades worst to best and Ungraded last', async () => {
    await renderPage();

    expect(labelsIn('stats-grades-list')).toEqual(['G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC', 'Ungraded']);
    expect(screen.getByTestId('stats-grades-sentence')).toHaveTextContent('You graded 3 of 12 coins. XF is the most common grade.');
    expect(screen.queryByTestId('stats-grades-how-to')).not.toBeInTheDocument();
  });

  it('counts the coins below a set minimum and links to the upgrade list', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-below-min')).toHaveTextContent(
      '3 coins are below the minimum grade of one of your sets.',
    );
    expect(screen.getByTestId('stats-below-min-link')).toHaveAttribute('href', '/want-list#want-list-heading-upgrade');
  });

  it('leaves the below-minimum line and link out at 0', async () => {
    ready(FULL, [{ id: 's2', name: 'Empty', minGrade: null, coinIds: ['u1'] }]);
    await renderPage();

    expect(screen.queryByTestId('stats-below-min')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-below-min-link')).not.toBeInTheDocument();
  });

  it('says how to add a grade, with no bars, when no coin is graded', async () => {
    ready(ONE_DAY, []);
    await renderPage();

    expect(screen.getByTestId('stats-grades-sentence')).toHaveTextContent('None of your coins has a grade yet.');
    expect(screen.getByTestId('stats-grades-how-to')).toBeInTheDocument();
    expect(screen.queryByTestId('stats-grades-list')).not.toBeInTheDocument();
  });
});

// ---------- spending ----------

describe('StatsPage: spending section (criterion 17)', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/dashboard/stats?section=spending');
  });

  it('shows a chip per currency, the first chosen, and the totals of that currency only', async () => {
    await renderPage();

    const chips = screen.getAllByTestId('stats-currency-chip');
    expect(chips.map((c) => c.getAttribute('data-currency'))).toEqual(['USD', 'EUR']);
    expect(chipOf('USD')).toHaveAttribute('aria-pressed', 'true');
    expect(chipOf('EUR')).toHaveAttribute('aria-pressed', 'false');
    expect(screen.getByTestId('stats-spending-total')).toHaveTextContent('$80.00');
    expect(screen.getByTestId('stats-spending-average')).toHaveTextContent('$26.67');
    expect(screen.getByTestId('stats-spending-total')).not.toHaveTextContent('€');
    expect(hrefOf(screen.getByTestId('stats-most-expensive-link'))).toBe('/catalog/u3');
  });

  it('switches currency without adding or converting, and keeps it across a section change', async () => {
    await renderPage();

    fireEvent.click(chipOf('EUR'));

    expect(chipOf('EUR')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('stats-spending-total')).toHaveTextContent('€5.00');
    expect(screen.getByTestId('stats-spending-total')).not.toHaveTextContent('$');
    expect(hrefOf(screen.getByTestId('stats-most-expensive-link'))).toBe('/catalog/k1');

    click('stats-chip-metals');
    click('stats-chip-spending');

    expect(chipOf('EUR')).toHaveAttribute('aria-pressed', 'true');
  });

  it('draws the over-time chart only when the priced coins span two months', async () => {
    await renderPage();

    expect(screen.getByTestId('stats-spending-over-time')).toBeInTheDocument();
    expect(screen.getByTestId('stats-spending-chart')).toHaveAttribute('role', 'img');
    expect(screen.getByTestId('stats-spending-note')).toBeInTheDocument();

    fireEvent.click(chipOf('EUR'));

    expect(screen.queryByTestId('stats-spending-over-time')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-spending-chart')).not.toBeInTheDocument();
  });

  it('lists amounts by country and by set as plain rows', async () => {
    await renderPage();

    const countryRows = screen.getAllByTestId('stats-spending-country-row');
    expect(countryRows).toHaveLength(1);
    expect(countryRows[0]).toHaveTextContent('USA');
    expect(countryRows[0]).toHaveTextContent('$80.00');
    const setRows = screen.getAllByTestId('stats-spending-set-row');
    expect(setRows).toHaveLength(1);
    expect(setRows[0]).toHaveTextContent('Wheat');
    expect(setRows[0]).toHaveTextContent('$10.00');
    expect(within(screen.getByTestId('stats-spending-countries')).queryByRole('link')).not.toBeInTheDocument();
    expect(within(screen.getByTestId('stats-spending-sets')).queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-spending-more-sets')).not.toBeInTheDocument();
  });

  it('shows no currency chips with a single currency', async () => {
    ready(FULL.filter((item) => item.currency !== 'EUR'));
    await renderPage();

    expect(screen.queryByTestId('stats-currencies')).not.toBeInTheDocument();
    expect(screen.queryByTestId('stats-currency-chip')).not.toBeInTheDocument();
    expect(screen.getByTestId('stats-priced-sentence')).toBeInTheDocument();
  });
});
