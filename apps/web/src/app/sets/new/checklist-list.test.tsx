/**
 * Tests for: /sets/new step 1, "Curated checklist": ChecklistPicker, ChecklistPreviewPanel and ChecklistPreviewSheet,
 *            useChecklistList (all rendered through NewSetPage), desktop and phone
 * Contract source: runs/run_20261212_092734/plan.md § Approach §3-§6, § Interface Contract
 * Covers criteria: #1-#13, #17-#20 (from runs/run_20261212_092734/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Desktop is the default: jsdom has no matchMedia, so useMediaQuery('(max-width: 899px)') is false. The phone
 * tests stub window.matchMedia for that query and remove the stub in afterEach. Both count spans of a row are
 * in the DOM in jsdom, so the count is asserted through each span's own test id. The preview's polite live
 * text repeats the picked name, so names are read through test ids, never by text.
 * jsdom has no scrollIntoView: a stub is assigned to Element.prototype and removed afterwards.
 * Layout (sticky offset, panel height, 44px targets, scroll margin) is not testable here: see the Manual list.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import NewSetPage from '@/app/sets/new/page';
import { useCreateSet } from '@/lib/hooks/use-user-sets';
import { useCanonicalSet, useCanonicalSets } from '@/lib/hooks/use-canonical-sets';
import { usePublicSet, usePublicSets } from '@/lib/hooks/use-public-sets';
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

const PHONE_QUERY = '(max-width: 899px)';

// ---------------------------------------------------------------------------------------------
// Fixtures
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

function summary(id: string, name: string, coinCount: number, description: string | null = `About ${name}`) {
  return { id, name, description, source: 'seed-template', templateVersion: 'v1', coinCount };
}

const MORGAN = summary('cl-morgan', 'Morgan Dollars 1878-1921', 95, 'Every Morgan dollar from 1878 to 1921');
const MORGAN_KD = summary('cl-morgan-kd', 'Morgan Dollars Key Dates', 12, 'The scarce Morgan dates');
const PEACE_KD = summary('cl-peace-kd', 'Peace Dollar Key Dates', 1, null);
const ECLAIR = summary('cl-eclair', 'Éclair Coins', 30, 'Pastry-shaped test coins');
const ROOSEVELT = summary('cl-roosevelt', 'Roosevelt Dimes 1946-2025', 180, 'Every Roosevelt dime');
const FILLERS = Array.from({ length: 15 }, (_, i) => {
  const n = String(i + 1).padStart(2, '0');
  return summary(`cl-f${n}`, `Filler ${n}`, 40, `About filler ${n}`);
});

// 20 checklists, unsorted on purpose. Bands: small 2 (12, 1), medium 17 (95, 30, 15 x 40), large 1 (180).
// Name A-Z: Éclair, Filler 01..15, Morgan 1878-1921, Morgan Key Dates, Peace, Roosevelt.
// Pages of 8: [Éclair, Filler 01-07], [Filler 08-15], [Morgan, Morgan KD, Peace, Roosevelt].
const CHECKLISTS = [ROOSEVELT, ...FILLERS, PEACE_KD, MORGAN, ECLAIR, MORGAN_KD];

const MINTS = ['', 'S', 'CC', 'O', 'D'];

/**
 * A detail with `count` coins whose years run from startYear for `span` years and whose mint marks cycle
 * through `mints`. The coins are listed in reverse position order, so a view must order them by position.
 */
function makeDetail(
  base: ReturnType<typeof summary>,
  count: number,
  { startYear = 1878, span = 44, mints = MINTS }: { startYear?: number; span?: number; mints?: string[] } = {},
) {
  const coins = Array.from({ length: count }, (_, i) => ({
    id: `${base.id}-csc-${i + 1}`,
    position: i + 1,
    coin: {
      ...baseCoin,
      id: `${base.id}-coin-${i + 1}`,
      year: startYear + (i % span),
      mintMark: mints[i % mints.length],
    },
  }));
  return {
    id: base.id,
    name: base.name,
    description: base.description,
    source: base.source,
    templateVersion: base.templateVersion,
    coins: [...coins].reverse(),
  };
}

// 95 coins: years 1878-1921, 5 mints. First 8 by position: 1878, 1879-S, 1880-CC, 1881-O, 1882-D, 1883, 1884-S, 1885-CC.
const MORGAN_DETAIL = makeDetail(MORGAN, 95);
const MORGAN_LABELS_8 = ['1878', '1879-S', '1880-CC', '1881-O', '1882-D', '1883', '1884-S', '1885-CC'];
const PEACE_DETAIL = makeDetail(PEACE_KD, 1, { startYear: 1921, span: 1, mints: [''] });

const PUBLIC_RESPONSE = {
  items: [
    {
      id: 'u1',
      userId: 'user-2',
      name: "Bob's Set",
      clonedFromCanonicalId: null,
      clonedFromUserSetId: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      coinCount: 42,
    },
    {
      id: 'u2',
      userId: 'user-3',
      name: 'Euro Collection',
      clonedFromCanonicalId: null,
      clonedFromUserSetId: null,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      updatedAt: new Date('2026-01-01T00:00:00.000Z'),
      coinCount: 7,
    },
  ],
  page: 1,
  limit: 20,
  total: 2,
  counts: { all: 2, checklist: 0, collector: 0, blank: 2 },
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
const LOADING = { data: undefined, isLoading: true, isError: false };

function loaded(data: unknown) {
  return { data, isLoading: false, isError: false };
}

function mockDetails(byId: Record<string, unknown>) {
  useCanonicalSetMock.mockImplementation(((id: string) => (id in byId ? byId[id] : IDLE)) as never);
}

// ---------------------------------------------------------------------------------------------
// Environment helpers
// ---------------------------------------------------------------------------------------------

type Listener = (event: { matches: boolean }) => void;

function installMatchMedia(initialPhone: boolean) {
  const listeners = new Set<Listener>();
  let phone = initialPhone;
  const matchMedia = vi.fn((query: string) => ({
    get matches() {
      return query === PHONE_QUERY ? phone : false;
    },
    media: query,
    onchange: null,
    addEventListener: (_type: string, listener: Listener) => {
      if (query === PHONE_QUERY) listeners.add(listener);
    },
    removeEventListener: (_type: string, listener: Listener) => {
      listeners.delete(listener);
    },
    addListener: (listener: Listener) => {
      if (query === PHONE_QUERY) listeners.add(listener);
    },
    removeListener: (listener: Listener) => {
      listeners.delete(listener);
    },
    dispatchEvent: () => true,
  }));
  Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: matchMedia });
  return {
    setPhone(next: boolean) {
      phone = next;
      act(() => {
        for (const listener of [...listeners]) listener({ matches: next });
      });
    },
  };
}

const scrollTargets: Element[] = [];

async function openPage() {
  const user = userEvent.setup();
  const view = render(<NewSetPage />);
  await waitFor(() => expect(screen.getByTestId('set-new-page')).toBeInTheDocument());
  return { user, view };
}

function rowOf(name: string) {
  const match = screen
    .getAllByTestId('set-new-checklist-row')
    .find((row) => within(row).getByTestId('set-new-checklist-row-name').textContent === name);
  if (!match) throw new Error(`No checklist row named "${name}"`);
  return match;
}

function rowNames() {
  return screen.getAllByTestId('set-new-checklist-row-name').map((el) => el.textContent);
}

function search(text: string) {
  fireEvent.change(screen.getByTestId('set-new-checklist-search'), { target: { value: text } });
}

async function goToPage(user: ReturnType<typeof userEvent.setup>, page: number) {
  const target = screen
    .getAllByTestId('set-new-checklist-pagination-page')
    .find((el) => el.textContent === String(page));
  if (!target) throw new Error(`No page button ${page}`);
  await user.click(target);
}

const summaryText = () => screen.getByTestId('set-new-checklist-pagination-summary');
const previewName = () => screen.getByTestId('set-new-checklist-preview-name');

function coinLabels() {
  return screen.getAllByTestId('set-new-checklist-preview-coin-label').map((el) => el.textContent);
}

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

  useCanonicalSetsMock.mockReturnValue(loaded(CHECKLISTS) as never);
  useCanonicalSetMock.mockReturnValue(IDLE as never);
  usePublicSetsMock.mockReturnValue(loaded(PUBLIC_RESPONSE) as never);
  usePublicSetMock.mockReturnValue(IDLE as never);
  useCreateSetMock.mockReturnValue({ mutate: vi.fn(), isPending: false } as never);

  Element.prototype.scrollIntoView = function scrollIntoView(this: Element) {
    scrollTargets.push(this);
  };
});

afterEach(() => {
  Reflect.deleteProperty(window, 'matchMedia');
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

// ---------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------

describe('criterion 1: heading and rows', () => {
  it('shows "Choose a checklist" and the unfiltered total in mono', async () => {
    await openPage();

    expect(screen.getByRole('heading', { level: 3, name: 'Choose a checklist' })).toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-count')).toHaveTextContent('20 checklists');
  });

  it('uses the singular for one checklist', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([MORGAN]) as never);
    await openPage();

    expect(screen.getByTestId('set-new-checklist-count')).toHaveTextContent(/^1 checklist$/);
  });

  it('shows 8 rows per page, in Name A-Z order, and no card grid', async () => {
    await openPage();

    expect(screen.getByTestId('set-new-canonical-list')).toBeInTheDocument();
    expect(rowNames()).toEqual([
      'Éclair Coins',
      'Filler 01',
      'Filler 02',
      'Filler 03',
      'Filler 04',
      'Filler 05',
      'Filler 06',
      'Filler 07',
    ]);
    expect(screen.queryByTestId('set-new-canonical-card')).not.toBeInTheDocument();
  });

  it('makes each row a button with the name, the description and the coin count', async () => {
    await openPage();
    search('morgan');

    const row = rowOf('Morgan Dollars 1878-1921');
    expect(row.tagName).toBe('BUTTON');
    expect(row).toHaveAttribute('type', 'button');
    expect(within(row).getByTestId('set-new-checklist-row-description')).toHaveTextContent(
      'Every Morgan dollar from 1878 to 1921',
    );
  });

  it('formats the count like /sets/canonical: "N coins" on desktop, the bare number on phone', async () => {
    await openPage();
    search('morgan');

    const big = rowOf('Morgan Dollars 1878-1921');
    expect(within(big).getByTestId('set-new-checklist-row-count')).toHaveTextContent(/^95 coins$/);
    expect(within(big).getByTestId('set-new-checklist-row-count-short')).toHaveTextContent(/^95$/);
    const small = rowOf('Morgan Dollars Key Dates');
    expect(within(small).getByTestId('set-new-checklist-row-count')).toHaveTextContent(/^12 coins$/);
    expect(within(small).getByTestId('set-new-checklist-row-count-short')).toHaveTextContent(/^12$/);
  });

  it('uses "1 coin" for a single coin and shows no description line when there is none', async () => {
    await openPage();
    search('peace');

    const row = rowOf('Peace Dollar Key Dates');
    expect(within(row).getByTestId('set-new-checklist-row-count')).toHaveTextContent(/^1 coin$/);
    expect(within(row).getByTestId('set-new-checklist-row-count-short')).toHaveTextContent(/^1$/);
    expect(within(row).queryByTestId('set-new-checklist-row-description')).not.toBeInTheDocument();
  });

  it('keeps the heading total at the unfiltered number whatever the search and chip say', async () => {
    const { user } = await openPage();

    search('morgan');
    await user.click(screen.getByTestId('set-new-checklist-filter-small'));

    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(1);
    expect(screen.getByTestId('set-new-checklist-count')).toHaveTextContent('20 checklists');
  });
});

describe('criterion 2: toolbar, search, chips and sort', () => {
  it('shows the toolbar from 2 checklists up, with a labelled search field and chip group', async () => {
    await openPage();

    expect(screen.getByTestId('set-new-checklist-toolbar')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Search checklists' })).toBe(
      screen.getByTestId('set-new-checklist-search'),
    );
    expect(screen.getByRole('group', { name: 'Filter by size' })).toBe(screen.getByTestId('set-new-checklist-filter'));
  });

  it('shows no toolbar for one checklist, but still the list and the panel', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([MORGAN]) as never);
    await openPage();

    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(1);
    expect(screen.getByTestId('set-new-checklist-preview')).toBeInTheDocument();
  });

  it('shows the chip counts of all checklists, and leaves them alone when a search is typed', async () => {
    await openPage();

    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveTextContent('All');
    expect(screen.getByTestId('set-new-checklist-filter-small')).toHaveTextContent('Up to 25 coins');
    expect(screen.getByTestId('set-new-checklist-filter-medium')).toHaveTextContent('26–100');
    expect(screen.getByTestId('set-new-checklist-filter-large')).toHaveTextContent('Over 100');
    const counts = () => [
      screen.getByTestId('set-new-checklist-filter-all-count').textContent,
      screen.getByTestId('set-new-checklist-filter-small-count').textContent,
      screen.getByTestId('set-new-checklist-filter-medium-count').textContent,
      screen.getByTestId('set-new-checklist-filter-large-count').textContent,
    ];
    expect(counts()).toEqual(['20', '2', '17', '1']);

    search('morgan');

    expect(counts()).toEqual(['20', '2', '17', '1']);
  });

  it('starts with All pressed and is single choice', async () => {
    const { user } = await openPage();
    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveAttribute('aria-pressed', 'true');

    await user.click(screen.getByTestId('set-new-checklist-filter-large'));

    expect(screen.getByTestId('set-new-checklist-filter-large')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveAttribute('aria-pressed', 'false');
  });

  it('filters by size band: up to 25, 26-100, over 100', async () => {
    const { user } = await openPage();

    await user.click(screen.getByTestId('set-new-checklist-filter-small'));
    expect(rowNames()).toEqual(['Morgan Dollars Key Dates', 'Peace Dollar Key Dates']);

    await user.click(screen.getByTestId('set-new-checklist-filter-large'));
    expect(rowNames()).toEqual(['Roosevelt Dimes 1946-2025']);

    await user.click(screen.getByTestId('set-new-checklist-filter-medium'));
    expect(screen.getByTestId('set-new-checklist-pagination-summary')).toHaveTextContent('Showing 1–8 of 17');
  });

  it('searches by name ignoring case and surrounding whitespace', async () => {
    await openPage();

    search('MORGAN');
    expect(rowNames()).toEqual(['Morgan Dollars 1878-1921', 'Morgan Dollars Key Dates']);

    search('  dimes  ');
    expect(rowNames()).toEqual(['Roosevelt Dimes 1946-2025']);
  });

  it('searches ignoring accents, both ways', async () => {
    await openPage();

    search('eclair');
    expect(rowNames()).toEqual(['Éclair Coins']);

    search('ÉCLAIR');
    expect(rowNames()).toEqual(['Éclair Coins']);
  });

  it('applies the chip, then the search', async () => {
    const { user } = await openPage();

    await user.click(screen.getByTestId('set-new-checklist-filter-small'));
    search('morgan');

    expect(rowNames()).toEqual(['Morgan Dollars Key Dates']);
  });

  it('offers Name A–Z, Most coins and Fewest coins, with Name A–Z selected', async () => {
    await openPage();

    const sort = screen.getByTestId('set-new-checklist-sort');
    const options = Array.from(sort.querySelectorAll('option'));
    expect(options.map((o) => o.value)).toEqual(['name', 'most-coins', 'fewest-coins']);
    expect(options.map((o) => o.textContent)).toEqual(['Name A–Z', 'Most coins', 'Fewest coins']);
    expect(sort).toHaveValue('name');
  });

  it('sorts by most coins and by fewest coins, which give different first rows', async () => {
    const { user } = await openPage();

    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'most-coins');
    expect(rowNames().slice(0, 2)).toEqual(['Roosevelt Dimes 1946-2025', 'Morgan Dollars 1878-1921']);

    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'fewest-coins');
    expect(rowNames().slice(0, 2)).toEqual(['Peace Dollar Key Dates', 'Morgan Dollars Key Dates']);
  });

  it('breaks ties by name: the 15 fillers of 40 coins stay in name order under Most coins', async () => {
    const { user } = await openPage();

    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'most-coins');
    await goToPage(user, 2);

    // Page 2 of most-coins: Roosevelt, Morgan, then Éclair is below 40, so fillers 01-06 follow, and so on.
    expect(rowNames()).toEqual([
      'Filler 07',
      'Filler 08',
      'Filler 09',
      'Filler 10',
      'Filler 11',
      'Filler 12',
      'Filler 13',
      'Filler 14',
    ]);
  });
});

describe('criterion 3: pager', () => {
  it('summarises the filtered list: "Showing 1–8 of 20", then 9–16 and 17–20', async () => {
    const { user } = await openPage();
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 20');

    await goToPage(user, 2);
    expect(summaryText()).toHaveTextContent('Showing 9–16 of 20');
    expect(rowNames()[0]).toBe('Filler 08');

    await goToPage(user, 3);
    expect(summaryText()).toHaveTextContent('Showing 17–20 of 20');
    expect(rowNames()).toEqual([
      'Morgan Dollars 1878-1921',
      'Morgan Dollars Key Dates',
      'Peace Dollar Key Dates',
      'Roosevelt Dimes 1946-2025',
    ]);
  });

  it('counts the filtered list, not all checklists: "Showing 1–8 of 15" for the fillers', async () => {
    await openPage();

    search('filler');

    expect(summaryText()).toHaveTextContent('Showing 1–8 of 15');
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(8);
  });

  it('shows numbered buttons on desktop and "page / total" on phone, current page marked', async () => {
    const { user } = await openPage();

    expect(screen.getAllByTestId('set-new-checklist-pagination-page').map((el) => el.textContent)).toEqual([
      '1',
      '2',
      '3',
    ]);
    await goToPage(user, 2);
    const current = screen
      .getAllByTestId('set-new-checklist-pagination-page')
      .find((el) => el.getAttribute('aria-current') === 'page');
    expect(current).toHaveTextContent('2');
    expect(screen.getByTestId('set-new-checklist-pagination-phone-status')).toHaveTextContent('2 / 3');
    expect(screen.getByTestId('set-new-checklist-pagination-phone-prev')).toHaveTextContent('Prev');
    expect(screen.getByTestId('set-new-checklist-pagination-phone-next')).toHaveTextContent('Next');
  });

  it('moves with prev, next and the phone buttons', async () => {
    const { user } = await openPage();

    await user.click(screen.getByTestId('set-new-checklist-pagination-next'));
    expect(summaryText()).toHaveTextContent('Showing 9–16 of 20');
    await user.click(screen.getByTestId('set-new-checklist-pagination-phone-next'));
    expect(summaryText()).toHaveTextContent('Showing 17–20 of 20');
    await user.click(screen.getByTestId('set-new-checklist-pagination-phone-prev'));
    expect(summaryText()).toHaveTextContent('Showing 9–16 of 20');
    await user.click(screen.getByTestId('set-new-checklist-pagination-prev'));
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 20');
  });

  it('keeps the summary and drops the page buttons when the filtered list fits on one page', async () => {
    await openPage();

    search('morgan');

    expect(summaryText()).toHaveTextContent('Showing 1–2 of 2');
    expect(screen.queryAllByTestId('set-new-checklist-pagination-page')).toHaveLength(0);
    expect(screen.queryByTestId('set-new-checklist-pagination-prev')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-pagination-next')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-pagination-phone')).not.toBeInTheDocument();
  });

  it('shows the summary for a single checklist too', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([MORGAN, MORGAN_KD, PEACE_KD]) as never);
    await openPage();

    expect(summaryText()).toHaveTextContent('Showing 1–3 of 3');
    expect(screen.queryAllByTestId('set-new-checklist-pagination-page')).toHaveLength(0);
  });

  it('goes back to page 1 when the search, the chip or the sort changes', async () => {
    const { user } = await openPage();

    await goToPage(user, 3);
    search('filler');
    // 15 matches on 2 pages: without the reset the old page 3 would clamp to page 2 ("Showing 9–15 of 15").
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 15');

    search('');
    await goToPage(user, 2);
    await user.click(screen.getByTestId('set-new-checklist-filter-medium'));
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 17');

    await goToPage(user, 3);
    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'fewest-coins');
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 17');
    expect(rowNames()[0]).toBe('Éclair Coins');
  });

  it('clamps a page that no longer exists to the last page when the list shrinks', async () => {
    const { user, view } = await openPage();
    await goToPage(user, 3);
    expect(summaryText()).toHaveTextContent('Showing 17–20 of 20');

    useCanonicalSetsMock.mockReturnValue(loaded(CHECKLISTS.slice(0, 10)) as never);
    view.rerender(<NewSetPage />);

    expect(summaryText()).toHaveTextContent('Showing 9–10 of 10');
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(2);
  });

  it('scrolls the results wrapper into view after a page change, and not for a search', async () => {
    const { user } = await openPage();

    search('morgan');
    search('');
    expect(scrollTargets).toHaveLength(0);

    await goToPage(user, 2);

    expect(scrollTargets.at(-1)).toBe(screen.getByTestId('set-new-checklist-results'));
    expect(screen.getByTestId('set-new-checklist-results')).toContainElement(screen.getByTestId('set-new-canonical-list'));
  });
});

describe('criterion 4: no match and empty', () => {
  it('replaces the list and the pager with the no-match panel for a search, keeping the toolbar and the panel', async () => {
    await openPage();

    search('  zzz  ');

    const panel = screen.getByTestId('set-new-checklist-no-match');
    expect(panel).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('set-new-checklist-no-match-title')).toHaveTextContent('No checklists match “zzz”');
    expect(screen.getByTestId('set-new-checklist-no-match-body')).toHaveTextContent(
      'Try fewer words, or look in all 20 checklists.',
    );
    expect(screen.getByTestId('set-new-checklist-no-match-clear')).toHaveTextContent('Clear search and filter');
    expect(screen.queryByTestId('set-new-checklist-no-match-show-all')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-canonical-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-pagination')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-toolbar')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-preview')).toBeInTheDocument();
  });

  it('names a different query in the title', async () => {
    await openPage();

    search('abc');
    expect(screen.getByTestId('set-new-checklist-no-match-title')).toHaveTextContent('No checklists match “abc”');
    search('xyz');
    expect(screen.getByTestId('set-new-checklist-no-match-title')).toHaveTextContent('No checklists match “xyz”');
  });

  it('clear resets the search and the chip, focuses the search field and shows the list again', async () => {
    const { user } = await openPage();
    await user.click(screen.getByTestId('set-new-checklist-filter-large'));
    search('zzz');

    await user.click(screen.getByTestId('set-new-checklist-no-match-clear'));

    expect(screen.getByTestId('set-new-checklist-search')).toHaveValue('');
    expect(screen.getByTestId('set-new-checklist-search')).toHaveFocus();
    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(8);
  });

  it('clear keeps the chosen sort', async () => {
    const { user } = await openPage();
    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'most-coins');
    search('zzz');

    await user.click(screen.getByTestId('set-new-checklist-no-match-clear'));

    expect(screen.getByTestId('set-new-checklist-sort')).toHaveValue('most-coins');
    expect(rowNames()[0]).toBe('Roosevelt Dimes 1946-2025');
  });

  it('shows "No checklists of this size" and "Show all checklists" for an empty chip without a search', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([summary('a', 'Alpha', 5), summary('b', 'Beta', 10)]) as never);
    const { user } = await openPage();

    await user.click(screen.getByTestId('set-new-checklist-filter-large'));

    expect(screen.getByTestId('set-new-checklist-no-match')).toHaveAttribute('role', 'status');
    expect(screen.getByTestId('set-new-checklist-no-match-title')).toHaveTextContent('No checklists of this size');
    expect(screen.queryByTestId('set-new-checklist-no-match-body')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-no-match-show-all')).toHaveTextContent('Show all checklists');
    expect(screen.queryByTestId('set-new-checklist-no-match-clear')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-canonical-list')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-toolbar')).toBeInTheDocument();
  });

  it('show all sets the chip back to All and focuses the All chip', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([summary('a', 'Alpha', 5), summary('b', 'Beta', 10)]) as never);
    const { user } = await openPage();
    await user.click(screen.getByTestId('set-new-checklist-filter-large'));

    await user.click(screen.getByTestId('set-new-checklist-no-match-show-all'));

    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-checklist-filter-all')).toHaveFocus();
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(2);
  });

  it('shows the empty message with no toolbar and no panel when there are no checklists', async () => {
    useCanonicalSetsMock.mockReturnValue(loaded([]) as never);
    await openPage();

    expect(screen.getByTestId('set-new-canonical-empty')).toHaveTextContent('No canonical sets yet.');
    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-count')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-no-match')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-pagination')).not.toBeInTheDocument();
  });
});

describe('criterion 17: loading and failure', () => {
  it('shows only the skeleton on the first load: no toolbar, count, list, pager or panel', async () => {
    useCanonicalSetsMock.mockReturnValue(LOADING as never);
    await openPage();

    expect(screen.getByTestId('set-new-sources-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-count')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-canonical-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-pagination')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
  });

  it('shows only the red message when the first load fails', async () => {
    useCanonicalSetsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true } as never);
    await openPage();

    expect(screen.getByTestId('set-new-sources-error')).toHaveTextContent('Something went wrong. Please try again.');
    expect(screen.queryByTestId('set-new-sources-loading')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-canonical-list')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
  });

  it('keeps the list when a background refetch fails but data is there', async () => {
    useCanonicalSetsMock.mockReturnValue({ data: CHECKLISTS, isLoading: false, isError: true } as never);
    await openPage();

    expect(screen.queryByTestId('set-new-sources-error')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(8);
  });
});

// ---------------------------------------------------------------------------------------------
// The preview, desktop
// ---------------------------------------------------------------------------------------------

describe('criteria 5 and 6: nothing picked, desktop panel', () => {
  it('sends no detail request until a checklist is picked', async () => {
    const { user } = await openPage();
    expect(useCanonicalSetMock).toHaveBeenCalled();
    expect(useCanonicalSetMock.mock.calls.every((call) => call[0] === '')).toBe(true);

    await user.click(rowOf('Éclair Coins'));

    expect(useCanonicalSetMock.mock.calls.at(-1)?.[0]).toBe('cl-eclair');
  });

  it('shows a labelled "Checklist preview" region with the empty text and no button', async () => {
    await openPage();

    const region = screen.getByRole('region', { name: 'Checklist preview' });
    expect(region).toBe(screen.getByTestId('set-new-checklist-preview'));
    expect(screen.getByTestId('set-new-checklist-preview-empty')).toHaveTextContent('Pick a checklist to see its coins');
    expect(screen.getByTestId('set-new-checklist-preview-empty')).toHaveTextContent(
      'You’ll see the years, mints and first coins here before you start.',
    );
    expect(screen.queryByTestId('set-new-checklist-preview-use')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-name')).not.toBeInTheDocument();
  });

  it('picks nothing for the user: no row is pressed', async () => {
    await openPage();

    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).toHaveAttribute('aria-pressed', 'false');
    }
  });

  it('announces nothing until something is picked, then the picked name politely', async () => {
    const { user } = await openPage();
    const live = screen.getByTestId('set-new-checklist-preview-live');
    expect(live).toHaveAttribute('aria-live', 'polite');
    expect(live.textContent).toBe('');

    await user.click(rowOf('Éclair Coins'));

    expect(screen.getByTestId('set-new-checklist-preview-live')).toHaveTextContent('Éclair Coins');
  });
});

describe('criterion 7: picking on desktop', () => {
  it('marks the row pressed, fills the panel and leaves the focus off the panel', async () => {
    const { user } = await openPage();

    await user.click(rowOf('Filler 03'));

    expect(rowOf('Filler 03')).toHaveAttribute('aria-pressed', 'true');
    expect(rowOf('Filler 02')).toHaveAttribute('aria-pressed', 'false');
    expect(previewName()).toHaveTextContent('Filler 03');
    expect(screen.queryByTestId('set-new-checklist-preview-empty')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-preview-use')).not.toHaveFocus();
    expect(screen.getByTestId('set-new-checklist-preview')).not.toContainElement(document.activeElement as HTMLElement);
  });

  it('has no chevron and no aria-haspopup on a desktop row', async () => {
    await openPage();

    expect(screen.queryAllByTestId('set-new-checklist-row-chevron')).toHaveLength(0);
    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).not.toHaveAttribute('aria-haspopup');
    }
  });

  it('gives the picked row the accent-100 background and the 3px accent bar', async () => {
    const { user } = await openPage();

    await user.click(rowOf('Filler 03'));

    expect(rowOf('Filler 03').className).toContain('bg-accent-100');
    expect(rowOf('Filler 03').className).toContain('shadow-[inset_3px_0_0_var(--color-accent)]');
    expect(rowOf('Filler 02').className).not.toContain('bg-accent-100');
  });

  it('replaces the preview when another row is picked', async () => {
    const { user } = await openPage();

    await user.click(rowOf('Filler 03'));
    await user.click(rowOf('Filler 05'));

    expect(previewName()).toHaveTextContent('Filler 05');
    expect(rowOf('Filler 05')).toHaveAttribute('aria-pressed', 'true');
    expect(rowOf('Filler 03')).toHaveAttribute('aria-pressed', 'false');
  });

  it('changes nothing when the picked row is picked again', async () => {
    const { user } = await openPage();
    await user.click(rowOf('Filler 03'));

    await user.click(rowOf('Filler 03'));

    expect(rowOf('Filler 03')).toHaveAttribute('aria-pressed', 'true');
    expect(previewName()).toHaveTextContent('Filler 03');
    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(useCanonicalSetMock.mock.calls.at(-1)?.[0]).toBe('cl-f03');
  });
});

describe('criterion 8: what the panel shows', () => {
  async function pickMorgan() {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const page = await openPage();
    search('morgan');
    await page.user.click(rowOf('Morgan Dollars 1878-1921'));
    return page;
  }

  it('shows the eyebrow, name, chips, full description, coins heading, 8 coins, "+ 87 more" and the button', async () => {
    await pickMorgan();

    const panel = screen.getByTestId('set-new-checklist-preview');
    expect(within(panel).getByTestId('set-new-checklist-preview-eyebrow')).toHaveTextContent('Curated checklist');
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent('95 coins');
    expect(screen.getByTestId('set-new-checklist-preview-chip-years')).toHaveTextContent('1878–1921');
    expect(screen.getByTestId('set-new-checklist-preview-chip-mints')).toHaveTextContent('5 mints');
    expect(screen.getByTestId('set-new-checklist-preview-description')).toHaveTextContent(
      'Every Morgan dollar from 1878 to 1921',
    );
    expect(within(panel).getByText("Coins you'll be tracking")).toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(8);
    expect(screen.getByTestId('set-new-checklist-preview-more')).toHaveTextContent('+ 87 more');
    expect(screen.getByTestId('set-new-checklist-preview-use')).toHaveTextContent('Use this checklist');
    expect(screen.getByTestId('set-new-checklist-preview-body')).toContainElement(
      screen.getByTestId('set-new-checklist-preview-coins'),
    );
  });

  it('takes the first 8 coins by position, labelled year or year-mintmark, though the detail lists them reversed', async () => {
    await pickMorgan();

    expect(coinLabels()).toEqual(MORGAN_LABELS_8);
  });

  it('gives each disc the coin full name as its alt text', async () => {
    await pickMorgan();

    const second = screen.getAllByTestId('set-new-checklist-preview-coin')[1];
    expect(within(second).getByRole('img', { name: 'Lincoln Wheat Cent · USA · 1 Cent · 1879-S' })).toBeInTheDocument();
    const first = screen.getAllByTestId('set-new-checklist-preview-coin')[0];
    expect(within(first).getByRole('img', { name: 'Lincoln Wheat Cent · USA · 1 Cent · 1878' })).toBeInTheDocument();
  });

  it('shows a different remainder for a different checklist size (12 coins gives "+ 4 more")', async () => {
    mockDetails({ 'cl-morgan-kd': loaded(makeDetail(MORGAN_KD, 12)) });
    const { user } = await openPage();
    search('key dates');
    await user.click(rowOf('Morgan Dollars Key Dates'));

    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(8);
    expect(screen.getByTestId('set-new-checklist-preview-more')).toHaveTextContent('+ 4 more');
    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent('12 coins');
  });

  it('shows no "+ n more" for exactly 8 coins', async () => {
    mockDetails({ 'cl-morgan-kd': loaded(makeDetail(MORGAN_KD, 8)) });
    const { user } = await openPage();
    search('key dates');
    await user.click(rowOf('Morgan Dollars Key Dates'));

    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(8);
    expect(screen.queryByTestId('set-new-checklist-preview-more')).not.toBeInTheDocument();
  });

  it('shows "1 coin", one year, "1 mint", one disc and no "+ n more" for a one-coin checklist', async () => {
    mockDetails({ 'cl-peace-kd': loaded(PEACE_DETAIL) });
    const { user } = await openPage();
    search('peace');
    await user.click(rowOf('Peace Dollar Key Dates'));

    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent(/^1 coin$/);
    expect(screen.getByTestId('set-new-checklist-preview-chip-years')).toHaveTextContent(/^1921$/);
    expect(screen.getByTestId('set-new-checklist-preview-chip-mints')).toHaveTextContent(/^1 mint$/);
    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(1);
    expect(screen.queryByTestId('set-new-checklist-preview-more')).not.toBeInTheDocument();
  });

  it('omits the description when the checklist has none', async () => {
    mockDetails({ 'cl-peace-kd': loaded(PEACE_DETAIL) });
    const { user } = await openPage();
    search('peace');
    await user.click(rowOf('Peace Dollar Key Dates'));

    expect(screen.queryByTestId('set-new-checklist-preview-description')).not.toBeInTheDocument();
  });

  it('counts the empty mint mark as one mint: "" and "S" make 2 mints', async () => {
    mockDetails({ 'cl-peace-kd': loaded(makeDetail(PEACE_KD, 4, { mints: ['', 'S'] })) });
    const { user } = await openPage();
    search('peace');
    await user.click(rowOf('Peace Dollar Key Dates'));

    expect(screen.getByTestId('set-new-checklist-preview-chip-mints')).toHaveTextContent(/^2 mints$/);
  });

  it('hides the year and mint chips for a checklist with no coins', async () => {
    mockDetails({ 'cl-peace-kd': loaded({ ...PEACE_DETAIL, coins: [] }) });
    const { user } = await openPage();
    search('peace');
    await user.click(rowOf('Peace Dollar Key Dates'));

    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent(/^0 coins$/);
    expect(screen.queryByTestId('set-new-checklist-preview-chip-years')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-chip-mints')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-coin')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-more')).not.toBeInTheDocument();
  });

  it('puts the content in the order eyebrow, name, chips, description, coins, more', async () => {
    await pickMorgan();

    const ids = [
      'set-new-checklist-preview-eyebrow',
      'set-new-checklist-preview-name',
      'set-new-checklist-preview-chip-coins',
      'set-new-checklist-preview-description',
      'set-new-checklist-preview-coins',
      'set-new-checklist-preview-more',
    ].map((id) => screen.getByTestId(id));
    for (let i = 0; i < ids.length - 1; i += 1) {
      expect(ids[i].compareDocumentPosition(ids[i + 1]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
  });
});

describe('criterion 9: the pick survives paging, searching, filtering and sorting', () => {
  it('keeps the panel on a picked checklist whose row is not on screen', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPage();
    await goToPage(user, 3);
    await user.click(rowOf('Morgan Dollars 1878-1921'));
    expect(rowOf('Morgan Dollars 1878-1921')).toHaveAttribute('aria-pressed', 'true');

    await goToPage(user, 1);

    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-checklist-preview-use')).toBeInTheDocument();
    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).toHaveAttribute('aria-pressed', 'false');
    }

    await goToPage(user, 3);
    expect(rowOf('Morgan Dollars 1878-1921')).toHaveAttribute('aria-pressed', 'true');
  });

  it('keeps it through a search, a chip and a sort that hide its row', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));

    search('filler');
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');

    await user.click(screen.getByTestId('set-new-checklist-filter-large'));
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');

    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'fewest-coins');
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-checklist-preview-use')).toBeInTheDocument();
  });

  it('keeps the panel in the no-match state', async () => {
    const { user } = await openPage();
    await user.click(rowOf('Filler 03'));

    search('zzz');

    expect(screen.getByTestId('set-new-checklist-no-match')).toBeInTheDocument();
    expect(previewName()).toHaveTextContent('Filler 03');
  });

  it('Use this checklist uses the pick even when its row is not on screen', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));
    search('filler');

    await user.click(screen.getByTestId('set-new-checklist-preview-use'));

    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(useCanonicalSetMock.mock.calls.at(-1)?.[0]).toBe('cl-morgan');
  });
});

describe('criterion 12: loading and failed preview', () => {
  it('shows name, description and coin count from the list, grey placeholders for the coins and a working button', async () => {
    mockDetails({ 'cl-morgan': LOADING });
    const { user } = await openPage();
    search('morgan');

    await user.click(rowOf('Morgan Dollars 1878-1921'));

    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-checklist-preview-description')).toHaveTextContent(
      'Every Morgan dollar from 1878 to 1921',
    );
    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent('95 coins');
    const loading = screen.getByTestId('set-new-checklist-preview-loading');
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading.children).toHaveLength(8);
    expect(screen.queryByTestId('set-new-checklist-preview-coins')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-chip-years')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-chip-mints')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-more')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-preview-use')).toBeEnabled();
  });

  it('shows no more placeholders than the checklist has coins', async () => {
    mockDetails({ 'cl-peace-kd': LOADING });
    const { user } = await openPage();
    search('peace');

    await user.click(rowOf('Peace Dollar Key Dates'));

    expect(screen.getByTestId('set-new-checklist-preview-loading').children).toHaveLength(1);
  });

  it('the button works while the detail loads: it goes to step 2', async () => {
    mockDetails({ 'cl-morgan': LOADING });
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));

    await user.click(screen.getByTestId('set-new-checklist-preview-use'));

    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Morgan Dollars 1878-1921');
  });

  it('shows the error with a Try again button, and neither coins nor the use button, when the request fails', async () => {
    const refetch = vi.fn();
    mockDetails({ 'cl-morgan': { data: undefined, isLoading: false, isError: true, refetch } });
    const { user } = await openPage();
    search('morgan');

    await user.click(rowOf('Morgan Dollars 1878-1921'));

    const error = screen.getByTestId('set-new-checklist-preview-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('Something went wrong. Please try again.');
    expect(screen.getByTestId('set-new-checklist-preview-retry')).toHaveTextContent('Try again');
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent('95 coins');
    expect(screen.getByTestId('set-new-checklist-preview-description')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-use')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-coins')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-loading')).not.toBeInTheDocument();
    expect(screen.queryByText("Coins you'll be tracking")).not.toBeInTheDocument();

    await user.click(screen.getByTestId('set-new-checklist-preview-retry'));

    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('shows the loaded coins, not the error, when the detail is there and a later refetch failed', async () => {
    mockDetails({ 'cl-morgan': { data: MORGAN_DETAIL, isLoading: false, isError: true, refetch: vi.fn() } });
    const { user } = await openPage();
    search('morgan');

    await user.click(rowOf('Morgan Dollars 1878-1921'));

    expect(screen.queryByTestId('set-new-checklist-preview-error')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(8);
    expect(screen.getByTestId('set-new-checklist-preview-use')).toBeInTheDocument();
  });
});

describe('criterion 13: Use this checklist', () => {
  it('goes to step 2 with the picked source and the name pre-filled', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));

    await user.click(screen.getByTestId('set-new-checklist-preview-use'));

    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-step-1')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(screen.getByTestId<HTMLInputElement>('set-new-name-input').value).toBe('Morgan Dollars 1878-1921');
    expect(screen.getByTestId('set-new-submit')).toHaveTextContent('Create set with 95 coins');
  });

  it('does not leave step 1 when a row is only picked', async () => {
    const { user } = await openPage();

    await user.click(rowOf('Filler 03'));

    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(screen.queryByTestId('set-new-step-2')).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------------------------
// Kept state
// ---------------------------------------------------------------------------------------------

describe('criterion 18: the list keeps its state', () => {
  it('keeps the search, chip, sort, page and pick while option cards are switched', async () => {
    const { user } = await openPage();
    search('filler');
    await user.click(screen.getByTestId('set-new-checklist-filter-medium'));
    await user.selectOptions(screen.getByTestId('set-new-checklist-sort'), 'fewest-coins');
    await goToPage(user, 2);
    await user.click(rowOf('Filler 10'));

    await user.click(screen.getByTestId('set-new-option-public'));
    expect(screen.queryByTestId('set-new-checklist-toolbar')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('set-new-option-canonical'));

    expect(screen.getByTestId('set-new-checklist-search')).toHaveValue('filler');
    expect(screen.getByTestId('set-new-checklist-filter-medium')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByTestId('set-new-checklist-sort')).toHaveValue('fewest-coins');
    expect(summaryText()).toHaveTextContent('Showing 9–15 of 15');
    expect(rowOf('Filler 10')).toHaveAttribute('aria-pressed', 'true');
    expect(previewName()).toHaveTextContent('Filler 10');
  });

  it.each(['set-new-change', 'set-new-stepper-1'])(
    'keeps them when step 2 is left through %s',
    async (control) => {
      mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
      const { user } = await openPage();
      search('morgan');
      await user.click(rowOf('Morgan Dollars 1878-1921'));
      await user.click(screen.getByTestId('set-new-checklist-preview-use'));
      expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();

      await user.click(screen.getByTestId(control));

      expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
      expect(screen.getByTestId('set-new-checklist-search')).toHaveValue('morgan');
      expect(rowOf('Morgan Dollars 1878-1921')).toHaveAttribute('aria-pressed', 'true');
      expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    },
  );

  it('keeps a page of the list across step 2', async () => {
    const { user } = await openPage();
    await goToPage(user, 3);
    await user.click(rowOf('Peace Dollar Key Dates'));
    await user.click(screen.getByTestId('set-new-checklist-preview-use'));

    await user.click(screen.getByTestId('set-new-change'));

    expect(summaryText()).toHaveTextContent('Showing 17–20 of 20');
  });

  it('starts from a clean list on a new visit', async () => {
    const first = await openPage();
    search('morgan');
    await first.user.click(rowOf('Morgan Dollars 1878-1921'));
    first.view.unmount();

    await openPage();

    expect(screen.getByTestId('set-new-checklist-search')).toHaveValue('');
    expect(screen.getByTestId('set-new-checklist-preview-empty')).toBeInTheDocument();
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 20');
  });
});

describe('criterion 19: a clone link', () => {
  it('opens step 2, and going back shows the list at page 1 with the checklist picked and in the panel', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=canonical&cloneFromId=cl-f01');
    mockDetails({ 'cl-f01': loaded(makeDetail(FILLERS[0], 3)) });
    const { user } = await openPage();
    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();

    await user.click(screen.getByTestId('set-new-change'));

    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(summaryText()).toHaveTextContent('Showing 1–8 of 20');
    expect(rowOf('Filler 01')).toHaveAttribute('aria-pressed', 'true');
    expect(previewName()).toHaveTextContent('Filler 01');
    expect(screen.getByTestId('set-new-checklist-preview-use')).toBeInTheDocument();
  });

  it('shows the pick even for an id that is not on page 1', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=canonical&cloneFromId=cl-peace-kd');
    mockDetails({ 'cl-peace-kd': loaded(PEACE_DETAIL) });
    const { user } = await openPage();

    await user.click(screen.getByTestId('set-new-change'));

    expect(summaryText()).toHaveTextContent('Showing 1–8 of 20');
    expect(previewName()).toHaveTextContent('Peace Dollar Key Dates');
  });

  it('keeps the not-found notice with nothing picked, and drops it on the first row click', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=canonical');
    const { user } = await openPage();
    expect(screen.getByTestId('set-new-not-found')).toBeInTheDocument();
    expect(screen.getByTestId('set-new-checklist-preview-empty')).toBeInTheDocument();

    await user.click(rowOf('Filler 04'));

    expect(screen.queryByTestId('set-new-not-found')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(previewName()).toHaveTextContent('Filler 04');
  });
});

// ---------------------------------------------------------------------------------------------
// Phone
// ---------------------------------------------------------------------------------------------

describe('phone (below 900px)', () => {
  async function openPhone(initialPhone = true) {
    const media = installMatchMedia(initialPhone);
    const page = await openPage();
    return { ...page, media };
  }

  async function openSheet(user: ReturnType<typeof userEvent.setup>, name = 'Morgan Dollars 1878-1921') {
    search('morgan');
    await user.click(rowOf(name));
    return screen.findByTestId('sheet');
  }

  it('shows no preview panel and no empty text, and a chevron and aria-haspopup on every row', async () => {
    await openPhone();

    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview-empty')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-row-chevron')).toHaveLength(8);
    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).toHaveAttribute('aria-haspopup', 'dialog');
      expect(row).not.toHaveAttribute('aria-pressed');
    }
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
  });

  it('still shows 8 rows per page and the "page / total" pager', async () => {
    await openPhone();

    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(8);
    expect(screen.getByTestId('set-new-checklist-pagination-phone-status')).toHaveTextContent('1 / 3');
  });

  it('opens a modal bottom sheet named after the checklist, with the preview body and 6 coins', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPhone();

    await openSheet(user);

    const dialog = screen.getByRole('dialog', { name: 'Morgan Dollars 1878-1921' });
    expect(dialog).toBe(screen.getByTestId('sheet-panel'));
    expect(dialog).toHaveAttribute('aria-modal', 'true');
    const body = within(dialog).getByTestId('set-new-checklist-preview-body');
    expect(within(body).getByTestId('set-new-checklist-preview-name')).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(within(body).getByTestId('set-new-checklist-preview-chip-coins')).toHaveTextContent('95 coins');
    expect(within(body).getByTestId('set-new-checklist-preview-chip-years')).toHaveTextContent('1878–1921');
    expect(within(body).getByTestId('set-new-checklist-preview-chip-mints')).toHaveTextContent('5 mints');
    expect(within(dialog).getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(6);
    expect(
      within(dialog)
        .getAllByTestId('set-new-checklist-preview-coin-label')
        .map((el) => el.textContent),
    ).toEqual(MORGAN_LABELS_8.slice(0, 6));
    expect(within(dialog).getByTestId('set-new-checklist-preview-more')).toHaveTextContent('+ 89 more');
    expect(within(dialog).getByTestId('set-new-checklist-preview-use')).toHaveTextContent('Use this checklist');
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
  });

  it('shows 6 placeholders while the detail loads, and the use button already works', async () => {
    mockDetails({ 'cl-morgan': LOADING });
    const { user } = await openPhone();

    await openSheet(user);

    const dialog = screen.getByTestId('sheet-panel');
    expect(within(dialog).getByTestId('set-new-checklist-preview-loading').children).toHaveLength(6);
    expect(within(dialog).getByTestId('set-new-checklist-preview-use')).toBeEnabled();
  });

  it('shows the error and Try again in the sheet when the request fails', async () => {
    const refetch = vi.fn();
    mockDetails({ 'cl-morgan': { data: undefined, isLoading: false, isError: true, refetch } });
    const { user } = await openPhone();

    await openSheet(user);

    const dialog = screen.getByTestId('sheet-panel');
    expect(within(dialog).getByTestId('set-new-checklist-preview-error')).toHaveTextContent(
      'Something went wrong. Please try again.',
    );
    expect(within(dialog).queryByTestId('set-new-checklist-preview-use')).not.toBeInTheDocument();
    await user.click(within(dialog).getByTestId('set-new-checklist-preview-retry'));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('moves focus to the close button', async () => {
    const { user } = await openPhone();

    await openSheet(user);

    await waitFor(() => expect(screen.getByTestId('sheet-close')).toHaveFocus());
  });

  it.each([
    ['the close button', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByTestId('sheet-close'))],
    ['Escape', async (user: ReturnType<typeof userEvent.setup>) => user.keyboard('{Escape}')],
    ['the scrim', async (user: ReturnType<typeof userEvent.setup>) => user.click(screen.getByTestId('sheet-overlay'))],
  ])('closes with %s, returns focus to the row and keeps the checklist picked', async (_label, close) => {
    const { user } = await openPhone();
    await openSheet(user);
    const row = rowOf('Morgan Dollars 1878-1921');

    await close(user);

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(rowOf('Morgan Dollars 1878-1921')).toBe(row);
    expect(row).toHaveFocus();
    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(useCanonicalSetMock.mock.calls.at(-1)?.[0]).toBe('cl-morgan');
  });

  it('shows no picked state on the list after closing, and opens the sheet again for the picked row', async () => {
    const { user } = await openPhone();
    await openSheet(user);
    await user.click(screen.getByTestId('sheet-close'));

    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
    }
    await user.click(rowOf('Morgan Dollars 1878-1921'));

    expect(await screen.findByTestId('sheet')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Morgan Dollars 1878-1921' })).toBeInTheDocument();
  });

  it('opens another checklist\'s sheet when another row is clicked', async () => {
    const { user } = await openPhone();
    await openSheet(user);
    await user.click(screen.getByTestId('sheet-close'));

    await user.click(rowOf('Morgan Dollars Key Dates'));

    expect(await screen.findByRole('dialog', { name: 'Morgan Dollars Key Dates' })).toBeInTheDocument();
  });

  it('Use this checklist in the sheet goes to step 2 and closes the sheet', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const { user } = await openPhone();
    await openSheet(user);

    await user.click(within(screen.getByTestId('sheet-panel')).getByTestId('set-new-checklist-preview-use'));

    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-new-source-name')).toHaveTextContent('Morgan Dollars 1878-1921');
  });

  it('opening and closing the sheet scrolls nothing', async () => {
    const { user } = await openPhone();

    await openSheet(user);
    await user.click(screen.getByTestId('sheet-close'));

    expect(scrollTargets).toHaveLength(0);
  });

  it('returns to step 1 with the sheet closed, after Change', async () => {
    const { user } = await openPhone();
    await openSheet(user);
    await user.click(within(screen.getByTestId('sheet-panel')).getByTestId('set-new-checklist-preview-use'));

    await user.click(screen.getByTestId('set-new-change'));

    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
    }
  });

  it('returns to a plain list with the sheet closed after a clone link', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=canonical&cloneFromId=cl-f01');
    mockDetails({ 'cl-f01': loaded(makeDetail(FILLERS[0], 3)) });
    const { user } = await openPhone();
    expect(screen.getByTestId('set-new-step-2')).toBeInTheDocument();

    await user.click(screen.getByTestId('set-new-change'));

    expect(screen.getByTestId('set-new-step-1')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.getAllByTestId('set-new-checklist-row')).toHaveLength(8);
  });

  it('drops the sheet when an option card is switched and does not reopen it on return', async () => {
    const { user } = await openPhone();
    await openSheet(user);

    await user.click(screen.getByTestId('set-new-option-public'));
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    await user.click(screen.getByTestId('set-new-option-canonical'));

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
  });

  it('shows the not-found notice and no sheet for a link without an id', async () => {
    searchParamsValue = new URLSearchParams('cloneFrom=canonical');
    await openPhone();

    expect(screen.getByTestId('set-new-not-found')).toBeInTheDocument();
    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
  });
});

describe('criterion 11: crossing 900px with a pick', () => {
  it('to desktop shows the pick in the panel and closes the sheet; back to phone does not reopen it', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const media = installMatchMedia(true);
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));
    expect(await screen.findByTestId('sheet')).toBeInTheDocument();

    media.setPhone(false);

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
    expect(rowOf('Morgan Dollars 1878-1921')).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getAllByTestId('set-new-checklist-preview-coin')).toHaveLength(8);

    media.setPhone(true);

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
  });

  it('from desktop with a pick to phone does not open the sheet by itself', async () => {
    mockDetails({ 'cl-morgan': loaded(MORGAN_DETAIL) });
    const media = installMatchMedia(false);
    const { user } = await openPage();
    search('morgan');
    await user.click(rowOf('Morgan Dollars 1878-1921'));
    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');

    media.setPhone(true);

    expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-new-checklist-preview')).not.toBeInTheDocument();
    for (const row of screen.getAllByTestId('set-new-checklist-row')) {
      expect(row).not.toHaveAttribute('aria-pressed');
      expect(row).toHaveAttribute('aria-haspopup', 'dialog');
    }

    media.setPhone(false);

    expect(previewName()).toHaveTextContent('Morgan Dollars 1878-1921');
  });
});
