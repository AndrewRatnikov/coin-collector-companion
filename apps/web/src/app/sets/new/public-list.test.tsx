/**
 * Tests for: /sets/new step 1, "Copy a collector's set": PublicSetPicker and usePublicSetsList
 *            (rendered through NewSetPage), and step 2 taking its source from the clicked row and then the detail
 * Contract source: runs/run_20261212_092734/plan.md § Approach §4-§6, § Interface Contract
 * Covers criteria: #14-#18, #20 (from runs/run_20261212_092734/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * usePublicSets is mocked as a small fake server: it filters by q and origin and slices by page and limit.
 * It returns the SAME object for the same arguments (the counts are adjusted during render, so a new counts
 * object per call would loop). Searching is debounced, so those tests switch to fake timers after the page
 * has rendered. jsdom has no scrollIntoView: a stub is assigned to Element.prototype and removed afterwards.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import NewSetPage from '@/app/sets/new/page';
import { useCreateSet } from '@/lib/hooks/use-user-sets';
import { useCanonicalSet, useCanonicalSets } from '@/lib/hooks/use-canonical-sets';
import { usePublicSet, usePublicSets } from '@/lib/hooks/use-public-sets';
import type { PublicSetsFilters } from '@/lib/public-sets-api';
import { setStoredToken } from '@/lib/auth-token';

const pushMock = vi.fn();
let searchParamsValue = new URLSearchParams();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: pushMock, replace: vi.fn() }),
  useSearchParams: () => searchParamsValue,
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useCreateSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSets: vi.fn(),
  useCanonicalSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-public-sets', () => ({
  usePublicSets: vi.fn(),
  usePublicSet: vi.fn(),
}));

const useCreateSetMock = vi.mocked(useCreateSet);
const useCanonicalSetsMock = vi.mocked(useCanonicalSets);
const useCanonicalSetMock = vi.mocked(useCanonicalSet);
const usePublicSetsMock = vi.mocked(usePublicSets);
const usePublicSetMock = vi.mocked(usePublicSet);

// ---------------------------------------------------------------------------------------------
// Fixtures: 45 public sets, thirds of each origin, 20 per page (pages of 20, 20, 5)
// ---------------------------------------------------------------------------------------------

const baseCoin = {
  country: 'USA',
  denomination: '1 Cent',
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
  status: 'approved' as const,
  submittedAt: null,
  createdAt: new Date('2026-01-01T00:00:00.000Z'),
  updatedAt: new Date('2026-01-01T00:00:00.000Z'),
};

const ORIGIN_FIELDS = [
  { clonedFromCanonicalId: 'canon-1', clonedFromUserSetId: null }, // checklist
  { clonedFromCanonicalId: null, clonedFromUserSetId: 'user-set-9' }, // collector
  { clonedFromCanonicalId: null, clonedFromUserSetId: null }, // blank
];
const ORIGIN_KEYS = ['checklist', 'collector', 'blank'] as const;

const ALL_SETS = Array.from({ length: 45 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return {
    id: `p${n}`,
    userId: `user-${n}`,
    name: `Public Set ${n}`,
    ...ORIGIN_FIELDS[i % 3],
    minGrade: null,
    createdAt: '2026-10-01T12:00:00.000Z',
    updatedAt: '2026-10-01T12:00:00.000Z',
    coinCount: i + 1,
  };
});

const COUNTS = { all: 45, checklist: 15, collector: 15, blank: 15 };

function serve(args: PublicSetsFilters | undefined) {
  const origin = args?.origin;
  const q = (args?.q ?? '').toLowerCase();
  const matching = ALL_SETS.filter(
    (set) =>
      (origin === undefined || ORIGIN_KEYS[ALL_SETS.indexOf(set) % 3] === origin) &&
      set.name.toLowerCase().includes(q),
  );
  const limit = args?.limit ?? 20;
  const page = args?.page ?? 1;
  return {
    items: matching.slice((page - 1) * limit, page * limit),
    page,
    limit,
    total: matching.length,
    counts: COUNTS,
  };
}

type QueryResult = Record<string, unknown>;

function ok(data: unknown, extra: QueryResult = {}): QueryResult {
  return { data, isLoading: false, isError: false, isPlaceholderData: false, ...extra };
}

/** Install the fake hook. The result for a given set of arguments is built once and reused on every call. */
function mockPublicList(build: (args: PublicSetsFilters) => QueryResult = (args) => ok(serve(args))) {
  const cache = new Map<string, QueryResult>();
  usePublicSetsMock.mockImplementation(((args: PublicSetsFilters) => {
    const key = JSON.stringify(args);
    let result = cache.get(key);
    if (!result) {
      result = build(args);
      cache.set(key, result);
    }
    return result;
  }) as never);
}

const CANONICAL_SETS = [
  {
    id: 'c1',
    name: 'Lincoln Wheat Cents',
    description: 'Every wheat cent from 1909 to 1958',
    source: 'seed-template',
    templateVersion: 'v1',
    coinCount: 12,
  },
  {
    id: 'c2',
    name: 'Lincoln Wheat Cent Key Dates',
    description: null,
    source: 'seed-template',
    templateVersion: 'v1',
    coinCount: 2,
  },
];

const PUBLIC_DETAIL_21 = {
  id: 'p21',
  userId: 'user-21',
  name: 'Public Set 21 (from the detail)',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date('2026-10-01T12:00:00.000Z'),
  updatedAt: new Date('2026-10-01T12:00:00.000Z'),
  coins: [
    { id: 'usc-1', position: 0, coin: { ...baseCoin, id: 'coin-p1', year: 1960 } },
    { id: 'usc-2', position: 1, coin: { ...baseCoin, id: 'coin-p2', year: 1970 } },
    { id: 'usc-3', position: 2, coin: { ...baseCoin, id: 'coin-p3', year: 1980 } },
  ],
};

const NEW_SET = {
  id: 'new-set-1',
  userId: 'user-1',
  name: 'My New Set',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const IDLE = { data: undefined, isLoading: false, isError: false };
const ERRORED = { data: undefined, isLoading: false, isError: true, isPlaceholderData: false };

function loaded(data: unknown) {
  return { data, isLoading: false, isError: false };
}

function mockPublicDetails(byId: Record<string, unknown>) {
  usePublicSetMock.mockImplementation(((id: string) => (id in byId ? byId[id] : IDLE)) as never);
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const scrollTargets: Element[] = [];

async function openPublic() {
  const user = userEvent.setup();
  const view = render(<NewSetPage />);
  await waitFor(() => expect(screen.getByTestId('set-new-page')).toBeInTheDocument());
  await user.click(screen.getByTestId('set-new-option-public'));
  return { user, view };
}

function rowOf(name: string) {
  const match = screen
    .getAllByTestId('set-new-public-row')
    .find((row) => within(row).getByTestId('set-new-public-row-name').textContent === name);
  if (!match) throw new Error(`No public row named "${name}"`);
  return match;
}

function rowNames() {
  return screen.getAllByTestId('set-new-public-row-name').map((el) => el.textContent);
}

function lastArgs() {
  return usePublicSetsMock.mock.calls.at(-1)?.[0];
}

function typeSearch(text: string) {
  fireEvent.change(screen.getByTestId('set-new-public-search'), { target: { value: text } });
}

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

async function goToPage(user: ReturnType<typeof userEvent.setup>, page: number) {
  const target = screen
    .getAllByTestId('set-new-public-pagination-page')
    .find((el) => el.textContent === String(page));
  if (!target) throw new Error(`No page button ${page}`);
  await user.click(target);
}

const nameInput = () => screen.getByTestId<HTMLInputElement>('set-new-name-input');
const summaryText = () => screen.getByTestId('set-new-public-pagination-summary');

beforeEach(() => {
  localStorage.clear();
  setStoredToken('tok-abc');
  pushMock.mockClear();
  scrollTargets.length = 0;
  searchParamsValue = new URLSearchParams();
  useCreateSetMock.mockReset();
  useCanonicalSetsMock.mockReset();
  useCanonicalSetMock.mockReset();
  usePublicSetsMock.mockReset();
  usePublicSetMock.mockReset();

  useCanonicalSetsMock.mockReturnValue(loaded(CANONICAL_SETS) as never);
  useCanonicalSetMock.mockReturnValue(IDLE as never);
  mockPublicList();
  usePublicSetMock.mockReturnValue(IDLE as never);
  useCreateSetMock.mockReturnValue({ mutate: vi.fn(), isPending: false } as never);

  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrollTargets.push(this);
  };
});

afterEach(() => {
  vi.useRealTimers();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

// ---------------------------------------------------------------------------------------------
// Criterion 14: the list
// ---------------------------------------------------------------------------------------------

describe('criterion 14: the hook arguments', () => {
  it('asks for page 1 of 20, newest first, with no search and no origin, from the first render', async () => {
    render(<NewSetPage />);
    await waitFor(() => expect(screen.getByTestId('set-new-page')).toBeInTheDocument());

    expect(usePublicSetsMock.mock.calls[0][0]).toEqual({
      page: 1,
      limit: 20,
      q: undefined,
      origin: undefined,
      sort: 'newest',
    });
  });

  it('never asks for the first 100 sets any more', async () => {
    const { user } = await openPublic();
    await goToPage(user, 2);

    expect(usePublicSetsMock.mock.calls.every((call) => call[0]?.limit === 20)).toBe(true);
  });
});

describe('criterion 14: heading, toolbar and rows', () => {
  it('shows the heading and the unfiltered total', async () => {
    await openPublic();

    expect(screen.getByRole('heading', { level: 3, name: "Choose a collector's set" })).toBeInTheDocument();
    expect(screen.getByTestId('set-new-public-count')).toHaveTextContent('45 sets');
  });

  it('keeps the total at counts.all whatever the filtered total says', async () => {
    mockPublicList((args) => ok({ ...serve(args), total: 3 }));
    await openPublic();

    expect(screen.getByTestId('set-new-public-count')).toHaveTextContent('45 sets');
  });

  it('uses the singular for one public set and shows no toolbar for it, but still the row', async () => {
    mockPublicList(() =>
      ok({ items: [ALL_SETS[0]], page: 1, limit: 20, total: 1, counts: { all: 1, checklist: 1, collector: 0, blank: 0 } }),
    );
    await openPublic();

    expect(screen.getByTestId('set-new-public-count')).toHaveTextContent(/^1 set$/);
    expect(screen.queryByTestId('set-new-public-toolbar')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-public-row')).toHaveLength(1);
  });

  it('shows a labelled search field and origin chip group from 2 sets up', async () => {
    await openPublic();

    expect(screen.getByTestId('set-new-public-toolbar')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search public sets' })).toBe(screen.getByTestId('set-new-public-search'));
    expect(screen.getByRole('group', { name: 'Filter by origin' })).toBe(screen.getByTestId('set-new-public-filter'));
  });

  it('is full width with no preview panel and none of the removed cards', async () => {
    await openPublic();

    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-card')).not.toBeInTheDocument();
  });

  it('shows 20 compact rows with name, origin, date, count and bare count, each a button', async () => {
    await openPublic();

    const rows = screen.getAllByTestId('set-new-public-row');
    expect(rows).toHaveLength(20);
    const first = rowOf('Public Set 01');
    expect(first.tagName).toBe('BUTTON');
    expect(first).toHaveAttribute('type', 'button');
    expect(within(first).getByTestId('set-new-public-row-origin')).toHaveTextContent('Based on a checklist');
    expect(within(first).getByTestId('set-new-public-row-date')).toHaveTextContent('Oct 1, 2026');
    expect(within(first).getByTestId('set-new-public-row-count')).toHaveTextContent(/^1 coin$/);
    expect(within(first).getByTestId('set-new-public-row-count-short')).toHaveTextContent(/^1$/);
    const second = rowOf('Public Set 02');
    expect(within(second).getByTestId('set-new-public-row-origin')).toHaveTextContent('Cloned from a collector’s set');
    expect(within(second).getByTestId('set-new-public-row-count')).toHaveTextContent(/^2 coins$/);
    expect(within(rowOf('Public Set 03')).getByTestId('set-new-public-row-origin')).toHaveTextContent('Started blank');
  });

  it('never shows a picked state: no aria-pressed and no highlight on any row', async () => {
    await openPublic();

    for (const row of screen.getAllByTestId('set-new-public-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
      expect(row.className).not.toContain('bg-accent-100');
    }
  });

  it('shows the four origin chips with the counts from the API, All pressed to start', async () => {
    await openPublic();

    expect(screen.getByTestId('set-new-public-filter-all')).toHaveTextContent('All');
    expect(screen.getByTestId('set-new-public-filter-checklist')).toHaveTextContent('Based on a checklist');
    expect(screen.getByTestId('set-new-public-filter-collector')).toHaveTextContent('Cloned from a collector’s set');
    expect(screen.getByTestId('set-new-public-filter-blank')).toHaveTextContent('Started blank');
    expect(screen.getByTestId('set-new-public-filter-all-count')).toHaveTextContent('45');
    expect(screen.getByTestId('set-new-public-filter-checklist-count')).toHaveTextContent('15');
    expect(screen.getByTestId('set-new-public-filter-collector-count')).toHaveTextContent('15');
    expect(screen.getByTestId('set-new-public-filter-blank-count')).toHaveTextContent('15');
    expect(screen.getByTestId('set-new-public-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-public-filter-blank')).toHaveAttribute('aria-pressed', 'false');
  });

  it('is single choice and sends the origin to the hook, and nothing for All', async () => {
    const { user } = await openPublic();

    await user.click(screen.getByTestId('set-new-public-filter-collector'));
    expect(screen.getByTestId('set-new-public-filter-collector')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-public-filter-all')).toHaveAttribute('aria-pressed', 'false');
    expect(lastArgs()).toMatchObject({ origin: 'collector' });
    expect(rowNames()[0]).toBe('Public Set 02');

    await user.click(screen.getByTestId('set-new-public-filter-blank'));
    expect(screen.getByTestId('set-new-public-filter-collector')).toHaveAttribute('aria-pressed', 'false');
    expect(lastArgs()).toMatchObject({ origin: 'blank' });

    await user.click(screen.getByTestId('set-new-public-filter-all'));
    expect(lastArgs()?.origin).toBeUndefined();
  });

  it('offers Newest first, Most coins and Name A–Z and sends the sort to the hook', async () => {
    const { user } = await openPublic();

    const sort = screen.getByTestId('set-new-public-sort');
    const options = Array.from(sort.querySelectorAll('option'));
    expect(options.map((o) => o.value)).toEqual(['newest', 'coins_desc', 'name_asc']);
    expect(options.map((o) => o.textContent)).toEqual(['Newest first', 'Most coins', 'Name A–Z']);
    expect(sort).toHaveValue('newest');

    await user.selectOptions(sort, 'coins_desc');
    expect(lastArgs()).toMatchObject({ sort: 'coins_desc' });
    await user.selectOptions(sort, 'name_asc');
    expect(lastArgs()).toMatchObject({ sort: 'name_asc' });
  });
});

describe('criterion 14: debounced search', () => {
  async function openWithFakeTimers() {
    const page = await openPublic();
    vi.useFakeTimers();
    return page;
  }

  it('shows the typed text at once but sends it only after 300 ms', async () => {
    await openWithFakeTimers();

    typeSearch('Set 4');
    expect(screen.getByTestId('set-new-public-search')).toHaveValue('Set 4');
    expect(lastArgs()?.q).toBeUndefined();

    advance(299);
    expect(lastArgs()?.q).toBeUndefined();

    advance(1);
    expect(lastArgs()).toMatchObject({ q: 'Set 4', page: 1 });
  });

  it('restarts the timer on every keystroke', async () => {
    await openWithFakeTimers();

    typeSearch('a');
    advance(200);
    typeSearch('ab');
    advance(200);
    expect(lastArgs()?.q).toBeUndefined();

    advance(100);
    expect(lastArgs()).toMatchObject({ q: 'ab' });
  });

  it('trims the sent text, and treats whitespace only as no search', async () => {
    await openWithFakeTimers();

    typeSearch('  set 4  ');
    advance(300);
    expect(lastArgs()).toMatchObject({ q: 'set 4' });

    typeSearch('    ');
    advance(300);
    expect(lastArgs()?.q).toBeUndefined();
  });

  it('keeps the chip counts when a search is applied, and filters the rows on the server side', async () => {
    await openWithFakeTimers();

    typeSearch('Set 44');
    advance(300);

    expect(rowNames()).toEqual(['Public Set 44']);
    expect(screen.getByTestId('set-new-public-filter-all-count')).toHaveTextContent('45');
    expect(screen.getByTestId('set-new-public-filter-checklist-count')).toHaveTextContent('15');
  });

  it('goes back to page 1 when the search changes', async () => {
    const { user } = await openPublic();
    await goToPage(user, 3);
    expect(lastArgs()).toMatchObject({ page: 3 });
    vi.useFakeTimers();

    typeSearch('Public');
    advance(300);

    expect(lastArgs()).toMatchObject({ page: 1, q: 'Public' });
  });

  it('clears its pending timer when the page is left', async () => {
    const { view } = await openWithFakeTimers();
    typeSearch('Set 4');
    const pending = vi.getTimerCount();
    expect(pending).toBeGreaterThan(0);

    view.unmount();

    expect(vi.getTimerCount()).toBeLessThan(pending);
  });
});

describe('criterion 14: page 1 on any change, pager and scroll', () => {
  it('resets the page when a chip is chosen and when the sort changes', async () => {
    const { user } = await openPublic();

    await goToPage(user, 3);
    expect(lastArgs()).toMatchObject({ page: 3 });
    await user.click(screen.getByTestId('set-new-public-filter-checklist'));
    expect(lastArgs()).toMatchObject({ page: 1, origin: 'checklist' });

    await user.click(screen.getByTestId('set-new-public-filter-all'));
    await goToPage(user, 2);
    expect(lastArgs()).toMatchObject({ page: 2 });
    await user.selectOptions(screen.getByTestId('set-new-public-sort'), 'name_asc');
    expect(lastArgs()).toMatchObject({ page: 1, sort: 'name_asc' });
  });

  it('shows the numbered pager with the range and the filtered total', async () => {
    const { user } = await openPublic();

    expect(summaryText()).toHaveTextContent('Showing 1–20 of 45');
    expect(screen.getAllByTestId('set-new-public-pagination-page').map((el) => el.textContent)).toEqual(['1', '2', '3']);

    await goToPage(user, 2);
    expect(summaryText()).toHaveTextContent('Showing 21–40 of 45');
    expect(rowNames()[0]).toBe('Public Set 21');
    expect(screen.getByTestId('set-new-public-pagination-phone-status')).toHaveTextContent('2 / 3');

    await goToPage(user, 3);
    expect(summaryText()).toHaveTextContent('Showing 41–45 of 45');
    expect(screen.getAllByTestId('set-new-public-row')).toHaveLength(5);
  });

  it('counts pages from the filtered total, not from counts.all', async () => {
    // The blank group has 25 matches (2 pages) while counts.all stays 45 (3 pages).
    mockPublicList((args) =>
      args.origin === 'blank'
        ? ok({ items: ALL_SETS.slice(0, 20), page: 1, limit: 20, total: 25, counts: COUNTS })
        : ok(serve(args)),
    );
    const { user } = await openPublic();

    await user.click(screen.getByTestId('set-new-public-filter-blank'));

    expect(summaryText()).toHaveTextContent('Showing 1–20 of 25');
    expect(screen.getAllByTestId('set-new-public-pagination-page').map((el) => el.textContent)).toEqual(['1', '2']);
  });

  it('shows no pager for a single page, as on /sets/public', async () => {
    mockPublicList((args) => ok({ ...serve(args), items: ALL_SETS.slice(0, 20), total: 20 }));
    await openPublic();

    expect(screen.getAllByTestId('set-new-public-row')).toHaveLength(20);
    expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
  });

  it('scrolls the results wrapper into view after a page change, and not for a search', async () => {
    const { user } = await openPublic();
    expect(scrollTargets).toHaveLength(0);

    await goToPage(user, 2);

    expect(scrollTargets.at(-1)).toBe(screen.getByTestId('set-new-public-results'));
    expect(screen.getByTestId('set-new-public-results')).toContainElement(screen.getByTestId('set-new-public-list'));

    scrollTargets.length = 0;
    vi.useFakeTimers();
    typeSearch('Set 4');
    advance(300);
    expect(scrollTargets).toHaveLength(0);
  });

  it('dims the previous rows while the next result loads', async () => {
    mockPublicList((args) => ok(serve(args), { isPlaceholderData: true }));
    await openPublic();

    const list = screen.getByTestId('set-new-public-list');
    expect(list).toHaveAttribute('aria-busy', 'true');
    expect(list.className).toContain('opacity-60');
    expect(screen.getAllByTestId('set-new-public-row')).toHaveLength(20);
    expect(screen.queryByTestId('set-new-sources-loading')).not.toBeInTheDocument();
  });

  it('is not dimmed or busy for a settled result', async () => {
    await openPublic();

    const list = screen.getByTestId('set-new-public-list');
    expect(list).not.toHaveAttribute('aria-busy', 'true');
    expect(list.className).not.toContain('opacity-60');
  });
});

describe('criterion 14: a page past the end', () => {
  it('asks for the last page that exists and shows no no-match or empty panel on the way', async () => {
    mockPublicList((args) =>
      args.page === 3 ? ok({ items: [], page: 3, limit: 20, total: 25, counts: COUNTS }) : ok(serve(args)),
    );
    const { user } = await openPublic();

    await goToPage(user, 3);

    // 25 sets are 2 pages, so page 2.
    expect(lastArgs()).toMatchObject({ page: 2 });
    expect(screen.queryByTestId('set-new-public-no-match')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-empty')).not.toBeInTheDocument();
  });

  it('clamps to a different last page for a different total', async () => {
    mockPublicList((args) =>
      args.page === 3 ? ok({ items: [], page: 3, limit: 20, total: 15, counts: COUNTS }) : ok(serve(args)),
    );
    const { user } = await openPublic();

    await goToPage(user, 3);

    // 15 sets are 1 page, so page 1 (neither 2 nor page - 1).
    expect(lastArgs()).toMatchObject({ page: 1 });
  });

  it('does not clamp while the data is placeholder data', async () => {
    mockPublicList((args) =>
      args.page === 3
        ? ok({ items: [], page: 3, limit: 20, total: 25, counts: COUNTS }, { isPlaceholderData: true })
        : ok(serve(args)),
    );
    const { user } = await openPublic();

    await goToPage(user, 3);

    expect(lastArgs()).toMatchObject({ page: 3 });
  });
});

describe('criterion 16: no match, empty, one set, failures', () => {
  const NO_RESULTS = (args: PublicSetsFilters) =>
    ok({ items: [], page: args.page ?? 1, limit: 20, total: 0, counts: COUNTS });

  it('shows the group panel for an empty chip without a search, and no list or pager', async () => {
    mockPublicList((args) => (args.origin === 'blank' ? NO_RESULTS(args) : ok(serve(args))));
    const { user } = await openPublic();

    await user.click(screen.getByTestId('set-new-public-filter-blank'));

    expect(screen.getByTestId('set-new-public-no-match')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('set-new-public-no-match-title')).toHaveTextContent('No public sets in this group');
    expect(screen.queryByTestId('set-new-public-no-match-body')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-public-no-match-show-all')).toHaveTextContent('Show all sets');
    expect(screen.queryByTestId('set-new-public-no-match-clear')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-public-toolbar')).toBeInTheDocument();
  });

  it('show all sets the chip back to All, page 1, and focuses the All chip', async () => {
    mockPublicList((args) => (args.origin === 'blank' ? NO_RESULTS(args) : ok(serve(args))));
    const { user } = await openPublic();
    await user.click(screen.getByTestId('set-new-public-filter-blank'));

    await user.click(screen.getByTestId('set-new-public-no-match-show-all'));

    expect(lastArgs()?.origin).toBeUndefined();
    expect(lastArgs()).toMatchObject({ page: 1 });
    expect(screen.getByTestId('set-new-public-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-public-filter-all')).toHaveFocus();
  });

  describe('with an applied search', () => {
    beforeEach(() => {
      mockPublicList((args) => (args.q ? NO_RESULTS(args) : ok(serve(args))));
    });

    async function searchFor(text: string) {
      const page = await openPublic();
      vi.useFakeTimers();
      typeSearch(text);
      advance(300);
      return page;
    }

    it('names the query and the unfiltered total, with a clear button', async () => {
      await searchFor('  zzz ');

      expect(screen.getByTestId('set-new-public-no-match')).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('set-new-public-no-match-title')).toHaveTextContent('No sets match “zzz”');
      expect(screen.getByTestId('set-new-public-no-match-body')).toHaveTextContent(
        'Try fewer words, or look in all 45 public sets.',
      );
      expect(screen.getByTestId('set-new-public-no-match-clear')).toHaveTextContent('Clear search and filter');
      expect(screen.queryByTestId('set-new-public-no-match-show-all')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-new-public-list')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
      expect(screen.getByTestId('set-new-public-toolbar')).toBeInTheDocument();
    });

    it('uses the applied query in the title', async () => {
      await searchFor('abc');
      expect(screen.getByTestId('set-new-public-no-match-title')).toHaveTextContent('No sets match “abc”');

      typeSearch('xyz');
      advance(300);
      expect(screen.getByTestId('set-new-public-no-match-title')).toHaveTextContent('No sets match “xyz”');
    });

    it('clear resets the search, the chip and the page, and focuses the search field', async () => {
      await searchFor('zzz');

      fireEvent.click(screen.getByTestId('set-new-public-no-match-clear'));

      expect(screen.getByTestId('set-new-public-search')).toHaveValue('');
      expect(lastArgs()?.q).toBeUndefined();
      expect(lastArgs()?.origin).toBeUndefined();
      expect(lastArgs()).toMatchObject({ page: 1 });
      expect(screen.getByTestId('set-new-public-filter-all')).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByTestId('set-new-public-search')).toHaveFocus();
    });

    it('clear cancels a search that is still waiting for its timer', async () => {
      await searchFor('zzz');
      typeSearch('zzz more');

      fireEvent.click(screen.getByTestId('set-new-public-no-match-clear'));
      advance(1000);

      expect(lastArgs()?.q).toBeUndefined();
      expect(screen.getByTestId('set-new-public-search')).toHaveValue('');
    });
  });

  it('shows the empty message with no toolbar, count or pager when no public sets exist', async () => {
    mockPublicList(() =>
      ok({ items: [], page: 1, limit: 20, total: 0, counts: { all: 0, checklist: 0, collector: 0, blank: 0 } }),
    );
    await openPublic();

    expect(screen.getByTestId('set-new-public-empty')).toHaveTextContent('No public sets yet.');
    expect(screen.queryByTestId('set-new-public-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-count')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-no-match')).not.toBeInTheDocument();
  });

  it('keeps the heading and the toolbar and shows publicSets.errorLoading when a later request fails', async () => {
    mockPublicList((args) => (args.page === 2 ? ERRORED : ok(serve(args))));
    const { user } = await openPublic();

    await goToPage(user, 2);

    expect(screen.getByTestId('set-new-public-failed')).toHaveTextContent(
      'Something went wrong loading public sets. Please try again.',
    );
    expect(screen.getByTestId('set-new-public-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-public-count')).toHaveTextContent('45 sets');
    expect(screen.getByTestId('set-new-public-filter-all-count')).toHaveTextContent('45');
    expect(screen.queryByTestId('set-new-public-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-sources-error')).not.toBeInTheDocument();
  });
});

describe('criterion 17: first load', () => {
  it('shows only the skeleton while the first request loads: no toolbar, count, list or pager', async () => {
    mockPublicList(() => ({ data: undefined, isLoading: true, isError: false, isPlaceholderData: false }));
    await openPublic();

    expect(screen.getByTestId('set-new-sources-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-count')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-pagination')).not.toBeInTheDocument();
  });

  it('shows today red message, with no toolbar or list, when the first request fails', async () => {
    mockPublicList(() => ERRORED);
    await openPublic();

    expect(screen.getByTestId('set-new-sources-error')).toHaveTextContent('Something went wrong. Please try again.');
    expect(screen.queryByTestId('set-new-public-failed')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-public-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------
// Criterion 15: step 2 takes its source from the clicked row, then the detail
// ---------------------------------------------------------------------------------------------

describe('criterion 15: clicking a collector set', () => {
  it('asks the detail endpoint for nothing before a row is clicked', async () => {
    await openPublic();

    expect(usePublicSetMock.mock.calls.every((call) => call[0] === '')).toBe(true);
  });

  it('goes straight to step 2 with the clicked row name in the heading and in the name field at once', async () => {
    const { user } = await openPublic();

    await user.click(rowOf('Public Set 03'));

    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-source-eyebrow')).toHaveTextContent("Copying a collector's set");
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Public Set 03');
    expect(nameInput().value).toBe('Public Set 03');
    expect(usePublicSetMock.mock.calls.at(-1)?.[0]).toBe('p03');
  });

  it('works for a set that is not on the first page, and for one found by search', async () => {
    const { user } = await openPublic();
    await goToPage(user, 2);

    await user.click(rowOf('Public Set 21'));

    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Public Set 21');
    expect(usePublicSetMock.mock.calls.at(-1)?.[0]).toBe('p21');

    await user.click(screen.getByTestId('set-new-change'));
    vi.useFakeTimers();
    typeSearch('Set 44');
    advance(300);
    fireEvent.click(rowOf('Public Set 44'));

    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Public Set 44');
    expect(usePublicSetMock.mock.calls.at(-1)?.[0]).toBe('p44');
  });

  it('shows the plain "Create set" label and the loading state until the detail answers', async () => {
    mockPublicDetails({ p21: { data: undefined, isLoading: true, isError: false } });
    const { user } = await openPublic();
    await goToPage(user, 2);

    await user.click(rowOf('Public Set 21'));

    expect(screen.getByTestId('set-new-submit')).toHaveTextContent(/^Create set$/);
    expect(screen.getByTestId('set-new-preview-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-source-chips')).not.toBeInTheDocument();
  });

  it('takes the coin count from the detail once it answers', async () => {
    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    const { user } = await openPublic();
    await goToPage(user, 2);

    await user.click(rowOf('Public Set 21'));

    expect(screen.getByTestId('set-new-submit')).toHaveTextContent('Create set with 3 coins');
    expect(screen.getByTestId('set-new-source-chips')).toHaveTextContent('3 coins');
  });

  it('lets the detail name replace the row name while the name field is untouched', async () => {
    const { user, view } = await openPublic();
    await goToPage(user, 2);
    await user.click(rowOf('Public Set 21'));
    expect(nameInput().value).toBe('Public Set 21');

    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    view.rerender(<NewSetPage />);

    expect(nameInput().value).toBe('Public Set 21 (from the detail)');
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Public Set 21 (from the detail)');
  });

  it('keeps an edited name when the detail answers, but the heading still follows the detail', async () => {
    const { user, view } = await openPublic();
    await goToPage(user, 2);
    await user.click(rowOf('Public Set 21'));
    fireEvent.change(nameInput(), { target: { value: 'My own name' } });

    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    view.rerender(<NewSetPage />);

    expect(nameInput().value).toBe('My own name');
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Public Set 21 (from the detail)');
  });

  it('sends cloneFrom type "user" with the clicked id', async () => {
    const mutate = vi.fn();
    useCreateSetMock.mockReturnValue({ mutate, isPending: false } as never);
    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    const { user } = await openPublic();
    await goToPage(user, 2);
    await user.click(rowOf('Public Set 21'));

    await user.click(screen.getByTestId('set-new-submit'));

    await waitFor(() => expect(mutate).toHaveBeenCalledTimes(1));
    expect(mutate.mock.calls[0][0]).toEqual({
      name: 'Public Set 21 (from the detail)',
      cloneFrom: { type: 'user', id: 'p21' },
    });
  });

  it('clears the not-found notice on the click', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=user');
    render(<NewSetPage />);
    await waitFor(() => expect(screen.getByTestId('set-new-not-found')).toBeInTheDocument());
    const user = userEvent.setup();

    await user.click(rowOf('Public Set 02'));

    expect(screen.queryByTestId('set-new-not-found')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
  });
});

describe('criterion 15: the checklist pick and the collector set are separate', () => {
  it('keeps the checklist pick when a collector set is clicked and the user comes back', async () => {
    const { user } = await openPublic();
    await user.click(screen.getByTestId('set-new-option-canonical'));
    await user.click(
      screen
        .getAllByTestId('set-new-checklist-row')
        .find((row) => within(row).getByTestId('set-new-checklist-row-name').textContent === 'Lincoln Wheat Cents') as HTMLElement,
    );
    await user.click(screen.getByTestId('set-new-option-public'));

    await user.click(rowOf('Public Set 05'));
    await user.click(screen.getByTestId('set-new-change'));
    await user.click(screen.getByTestId('set-new-option-canonical'));

    const pressed = screen
      .getAllByTestId('set-new-checklist-row')
      .filter((row) => row.getAttribute('aria-pressed') === 'true');
    expect(pressed).toHaveLength(1);
    expect(within(pressed[0]).getByTestId('set-new-checklist-row-name')).toHaveTextContent('Lincoln Wheat Cents');
  });

  it('asks for the collector detail only on step 2, and the canonical detail only for the canonical pick', async () => {
    const { user } = await openPublic();
    await user.click(rowOf('Public Set 05'));
    expect(usePublicSetMock.mock.calls.at(-1)?.[0]).toBe('p05');
    expect(useCanonicalSetMock.mock.calls.every((call) => call[0] === '')).toBe(true);

    await user.click(screen.getByTestId('set-new-change'));

    expect(usePublicSetMock.mock.calls.at(-1)?.[0]).toBe('');
  });
});

describe('criterion 18: the list keeps its state', () => {
  it('keeps the origin, sort and page while option cards are switched', async () => {
    const { user } = await openPublic();
    await user.click(screen.getByTestId('set-new-public-filter-collector'));
    await user.selectOptions(screen.getByTestId('set-new-public-sort'), 'coins_desc');
    // The collector origin has one page only, so go back to All to have a second page to keep.
    await user.click(screen.getByTestId('set-new-public-filter-all'));
    await goToPage(user, 2);

    await user.click(screen.getByTestId('set-new-option-canonical'));
    await user.click(screen.getByTestId('set-new-option-public'));

    expect(screen.getByTestId('set-new-public-sort')).toHaveValue('coins_desc');
    expect(screen.getByTestId('set-new-public-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(summaryText()).toHaveTextContent('Showing 21–40 of 45');
    expect(lastArgs()).toMatchObject({ page: 2, sort: 'coins_desc' });
  });

  it('keeps the chosen origin across option cards', async () => {
    const { user } = await openPublic();
    await user.click(screen.getByTestId('set-new-public-filter-collector'));

    await user.click(screen.getByTestId('set-new-option-blank'));
    await user.click(screen.getByTestId('set-new-option-public'));

    expect(screen.getByTestId('set-new-public-filter-collector')).toHaveAttribute('aria-pressed', 'true');
    expect(lastArgs()).toMatchObject({ origin: 'collector' });
  });

  it('keeps the search text and page when step 2 is left with Change', async () => {
    await openPublic();
    vi.useFakeTimers();
    typeSearch('Public');
    advance(300);
    expect(lastArgs()).toMatchObject({ q: 'Public', page: 1 });
    const pageTwo = screen
      .getAllByTestId('set-new-public-pagination-page')
      .find((el) => el.textContent === '2');
    if (!pageTwo) throw new Error('No page button 2');
    fireEvent.click(pageTwo);
    expect(lastArgs()).toMatchObject({ q: 'Public', page: 2 });
    fireEvent.click(rowOf('Public Set 21'));
    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('set-new-change'));

    expect(screen.getByTestId('set-new-public-search')).toHaveValue('Public');
    expect(lastArgs()).toMatchObject({ q: 'Public', page: 2 });
    expect(summaryText()).toHaveTextContent('Showing 21–40 of 45');
  });

  it('shows no picked state on return, since a click leaves step 1 at once', async () => {
    const { user } = await openPublic();
    await user.click(rowOf('Public Set 05'));

    await user.click(screen.getByTestId('set-new-stepper-1'));

    for (const row of screen.getAllByTestId('set-new-public-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
    }
  });
});

describe('criterion 19: a collector-set clone link', () => {
  it('opens step 2, and going back shows the list at page 1 with no pick', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=user&cloneFromId=p21');
    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    render(<NewSetPage />);
    await waitFor(() => expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument());
    expect(nameInput().value).toBe('Public Set 21 (from the detail)');
    const user = userEvent.setup();

    await user.click(screen.getByTestId('set-new-change'));

    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-option-public')).toHaveAttribute('aria-checked', 'true');
    expect(summaryText()).toHaveTextContent('Showing 1–20 of 45');
    for (const row of screen.getAllByTestId('set-new-public-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
    }
  });

  it('pre-fills the name when the detail arrives after the page opened', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=user&cloneFromId=p21');
    mockPublicDetails({ p21: { data: undefined, isLoading: true, isError: false } });
    const view = render(<NewSetPage />);
    await waitFor(() => expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument());
    expect(nameInput().value).toBe('');

    mockPublicDetails({ p21: loaded(PUBLIC_DETAIL_21) });
    view.rerender(<NewSetPage />);

    expect(nameInput().value).toBe('Public Set 21 (from the detail)');
  });
});
