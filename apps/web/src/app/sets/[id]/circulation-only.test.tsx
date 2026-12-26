/**
 * Tests for: SetEditorPage with "Circulation coins only"
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (set page, SetCirculationSwitch,
 *                  coin displays)
 * Covers criteria: #14, #15, #16, #17, #18, #19, #20, #22, #23, #25, #32
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapSlot, GapViewResponse } from '@coin-collector/shared';
import SetEditorPage from '@/app/sets/[id]/page';
import { setStoredToken } from '@/lib/auth-token';
import { useCatalog, useCatalogFacets } from '@/lib/hooks/use-catalog';
import { useBulkSetOwnership, useCollection, useSetOwnership } from '@/lib/hooks/use-collection';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import {
  useAddCoinsToSet,
  useDeleteSet,
  usePatchSetCoins,
  useRenameSet,
  useSetGaps,
  useUpdateSetCirculationOnly,
  useUpdateSetMinGrade,
  useUserSets,
} from '@/lib/hooks/use-user-sets';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({
  useSetGaps: vi.fn(),
  useUserSets: vi.fn(),
  usePatchSetCoins: vi.fn(),
  useAddCoinsToSet: vi.fn(),
  useRenameSet: vi.fn(),
  useDeleteSet: vi.fn(),
  useUpdateSetMinGrade: vi.fn(),
  useUpdateSetCirculationOnly: vi.fn(),
}));
vi.mock('@/lib/hooks/use-collection', () => ({
  useSetOwnership: vi.fn(),
  useBulkSetOwnership: vi.fn(),
  useCollection: vi.fn(),
}));
vi.mock('@/lib/hooks/use-catalog', () => ({ useCatalog: vi.fn(), useCatalogFacets: vi.fn() }));

interface Row {
  id: string;
  title: string;
  year: number;
  collectorOnly: boolean;
  owned: boolean;
}

// 2012: one unowned collector-only, one owned and one unowned circulation coin. 2013: one owned collector-only.
const ROWS: Row[] = [
  { id: 'k1', title: 'Proof Alpha', year: 2012, collectorOnly: true, owned: false },
  { id: 'c1', title: 'Street Bravo', year: 2012, collectorOnly: false, owned: true },
  { id: 'c2', title: 'Street Charlie', year: 2012, collectorOnly: false, owned: false },
  { id: 'k2', title: 'Proof Delta', year: 2013, collectorOnly: true, owned: true },
];
const PROOFS = ROWS.filter((r) => r.collectorOnly);
const STREET = ROWS.filter((r) => !r.collectorOnly);

function coin(row: Row): CatalogCoin {
  return {
    id: row.id,
    country: 'USA',
    denomination: 'Dollar',
    year: row.year,
    mintMark: '',
    variety: row.title,
    name: 'Some Dollar',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    collectorOnly: row.collectorOnly,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date(0),
    updatedAt: new Date(0),
  };
}

function gapsFor(on: boolean, rows: Row[] = ROWS): GapViewResponse {
  const slots: GapSlot[] = rows.map((row, position) => ({
    id: `slot-${row.id}`,
    position,
    coin: coin(row),
    owned: row.owned,
    grade: null,
    ...(on && row.collectorOnly ? { notCounted: true as const } : {}),
  }));
  const counted = slots.filter((s) => s.notCounted !== true);
  const ownedCount = counted.filter((s) => s.owned).length;
  return {
    setId: 'set-1',
    ownedCount,
    totalCount: counted.length,
    completionPercent: counted.length === 0 ? 0 : Math.round((ownedCount / counted.length) * 100),
    minGrade: null,
    circulationOnly: on,
    ...(on ? { notCountedCount: slots.length - counted.length } : {}),
    slots,
  };
}

const SET = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const bulkMutate = vi.fn();
const ownershipMutate = vi.fn();
const save = vi.fn();
let switchOptions: Parameters<typeof useUpdateSetCirculationOnly>[1];

function result(data: unknown) {
  return { data, isLoading: false, isError: false, refetch: vi.fn() } as never;
}
const idle = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }) as never;

function load(gaps: GapViewResponse, { owner = true }: { owner?: boolean } = {}) {
  vi.mocked(usePublicSet).mockReturnValue(
    result({ ...SET, coins: gaps.slots.map((s) => ({ id: s.id, position: s.position, coin: s.coin })) }),
  );
  vi.mocked(useSetGaps).mockReturnValue(result(gaps));
  vi.mocked(useUserSets).mockReturnValue(result(owner ? [SET] : []));
}

async function renderPage(gaps: GapViewResponse, options?: { owner?: boolean }) {
  load(gaps, options);
  const user = userEvent.setup();
  render(<SetEditorPage params={Promise.resolve({ id: 'set-1' })} />);
  await screen.findByTestId('set-editor-name');
  return user;
}

const openMenu = (user: ReturnType<typeof userEvent.setup>) =>
  user.click(screen.getByTestId('set-editor-actions-trigger'));

const cardFor = (title: string) =>
  screen.getAllByTestId('coin-card').find((card) => within(card).queryByText(title)) as HTMLElement;

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/sets/set-1');
  setStoredToken('tok-abc');
  bulkMutate.mockReset();
  ownershipMutate.mockReset();
  save.mockReset();
  switchOptions = undefined;
  vi.mocked(usePatchSetCoins).mockReturnValue(idle());
  vi.mocked(useAddCoinsToSet).mockReturnValue(idle());
  vi.mocked(useRenameSet).mockReturnValue(idle());
  vi.mocked(useDeleteSet).mockReturnValue(idle());
  vi.mocked(useUpdateSetMinGrade).mockReturnValue(idle());
  vi.mocked(useUpdateSetCirculationOnly).mockImplementation((_id, options) => {
    switchOptions = options;
    return { pendingValue: null, save };
  });
  vi.mocked(useSetOwnership).mockReturnValue({ mutate: ownershipMutate, isPending: false } as never);
  vi.mocked(useBulkSetOwnership).mockReturnValue({ mutate: bulkMutate, isPending: false } as never);
  vi.mocked(useCollection).mockReturnValue(result([]));
  vi.mocked(useCatalog).mockReturnValue(result({ items: [], page: 1, limit: 20, total: 0 }));
  vi.mocked(useCatalogFacets).mockReturnValue(result({ countries: [], denominations: [] }));
});

describe('the switch in the set menu', () => {
  it.each([
    ['off, with collector-only coins', false, ROWS, 'false'],
    ['on, with collector-only coins', true, ROWS, 'true'],
    ['on, without collector-only coins', true, STREET, 'true'],
  ])('is offered when %s', async (_label, on, rows, checked) => {
    const user = await renderPage(gapsFor(on, rows));
    await openMenu(user);

    expect(screen.getByTestId('set-editor-circulation-only')).toHaveAttribute('aria-checked', checked);
  });

  it('is not offered when it is off and no coin is collector only', async () => {
    const user = await renderPage(gapsFor(false, STREET));
    await openMenu(user);

    expect(screen.getByTestId('set-editor-min-grade-select')).toBeInTheDocument();
    expect(screen.queryByTestId('set-editor-circulation-only')).not.toBeInTheDocument();
  });

  it('saves and announces the result, and shows the error until the next try', async () => {
    const user = await renderPage(gapsFor(false));
    await openMenu(user);
    await user.click(screen.getByTestId('set-editor-circulation-only'));
    expect(save).toHaveBeenCalledWith(true);

    act(() => switchOptions?.onFailed?.());
    const alert = screen.getByTestId('set-editor-circulation-only-error');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('Couldn’t save “Circulation coins only”. It was changed back.');

    if (!screen.queryByTestId('set-editor-circulation-only')) await openMenu(user);
    await user.click(screen.getByTestId('set-editor-circulation-only'));
    expect(screen.queryByTestId('set-editor-circulation-only-error')).not.toBeInTheDocument();

    act(() => switchOptions?.onSaved?.(true));
    expect(screen.getByTestId('set-editor-live')).toHaveTextContent('Only circulation coins count in this set now.');
    act(() => switchOptions?.onSaved?.(false));
    expect(screen.getByTestId('set-editor-live')).toHaveTextContent('All coins count in this set now.');
  });
});

describe('header numbers and line', () => {
  it('counts only circulation coins and says how many are left out', async () => {
    await renderPage(gapsFor(true));

    expect(screen.getByTestId('set-editor-owned-count').textContent).toBe('1 of 2 owned');
    expect(screen.getByTestId('set-editor-completion')).toHaveTextContent('50%');
    expect(screen.getByTestId('set-editor-not-counted')).toHaveTextContent('2 collector-only coins aren’t counted');
  });

  it('uses the singular for one coin', async () => {
    await renderPage(gapsFor(true, ROWS.slice(0, 3)));

    expect(screen.getByTestId('set-editor-not-counted')).toHaveTextContent('1 collector-only coin isn’t counted');
  });

  it('has no line and counts everything when the switch is off', async () => {
    await renderPage(gapsFor(false));

    expect(screen.getByTestId('set-editor-owned-count').textContent).toBe('2 of 4 owned');
    expect(screen.queryByTestId('set-editor-not-counted')).not.toBeInTheDocument();
    expect(screen.queryAllByTestId('coin-card-not-counted')).toHaveLength(0);
  });

  it('shows no line to a visitor', async () => {
    await renderPage(gapsFor(true), { owner: false });

    expect(screen.getByTestId('set-editor-owned-count')).toBeInTheDocument();
    expect(screen.queryByTestId('set-editor-not-counted')).not.toBeInTheDocument();
  });
});

describe('not-counted coins', () => {
  it('labels their cards and keeps the title text', async () => {
    await renderPage(gapsFor(true));

    expect(screen.getAllByTestId('coin-card')).toHaveLength(4);
    expect(screen.getAllByTestId('coin-card-not-counted')).toHaveLength(2);
    for (const row of ROWS) {
      const card = cardFor(row.title);
      expect(card).toHaveAttribute('data-not-counted', String(row.collectorOnly));
      expect(within(card).getByTestId('coin-card-title').textContent).toBe(row.title);
    }
    const link = within(cardFor('Proof Alpha')).getByTestId('coin-card-link');
    expect(link).toHaveTextContent('Collector only');
    expect(within(cardFor('Street Bravo')).getByTestId('coin-card-link')).not.toHaveTextContent('Collector only');
  });

  it('labels their rows in the list view', async () => {
    window.history.replaceState(null, '', '/sets/set-1?view=list');
    await renderPage(gapsFor(true));

    const rows = screen.getAllByTestId('set-coin-row');
    expect(rows.map((r) => r.getAttribute('data-not-counted'))).toEqual(['true', 'false', 'false', 'true']);
    expect(screen.getAllByTestId('set-coin-row-not-counted')).toHaveLength(2);
    expect(within(rows[0]).getByTestId('set-coin-row-link')).toHaveTextContent('Collector only');
  });

  it('can still be marked owned one by one', async () => {
    const user = await renderPage(gapsFor(true));

    await user.click(within(cardFor('Proof Alpha')).getByTestId('status-toggle'));

    expect(ownershipMutate).toHaveBeenCalledTimes(1);
    expect(ownershipMutate.mock.calls[0][0]).toMatchObject({ coinId: 'k1', owned: true });
  });

  it('hides the "n of m" of a year in which nothing counts', async () => {
    await renderPage(gapsFor(true));

    const [y2012, y2013] = screen.getAllByTestId('set-year-group');
    expect(within(y2012).getByTestId('set-year-group-summary')).toBeInTheDocument();
    expect(within(y2013).queryByTestId('set-year-group-summary')).not.toBeInTheDocument();
    expect(within(y2013).queryByTestId('set-year-group-mark-all')).not.toBeInTheDocument();
  });
});

describe('filters and bulk marking', () => {
  it('shows every coin under All and only counted ones under Missing', async () => {
    const user = await renderPage(gapsFor(true));
    expect(screen.getByTestId('set-editor-show-all-toggle').textContent).toBe('All 2');
    expect(screen.getByTestId('set-editor-show-missing-toggle').textContent).toBe('Missing 1');

    await user.click(screen.getByTestId('set-editor-show-missing-toggle'));

    expect(screen.getAllByTestId('coin-card-title').map((t) => t.textContent)).toEqual(['Street Charlie']);
  });

  it('marks only counted unowned coins with "mark all"', async () => {
    const user = await renderPage(gapsFor(true));
    await openMenu(user);
    await user.click(screen.getByTestId('set-editor-mark-all-item'));

    expect(bulkMutate).toHaveBeenCalledTimes(1);
    expect(bulkMutate.mock.calls[0][0]).toEqual({ coinIds: ['c2'], owned: true });
  });

  it('includes collector-only coins in "mark all" when the switch is off', async () => {
    const user = await renderPage(gapsFor(false));
    await openMenu(user);
    await user.click(screen.getByTestId('set-editor-mark-all-item'));

    expect(bulkMutate.mock.calls[0][0]).toEqual({ coinIds: ['k1', 'c2'], owned: true });
  });

  it('disables the missing list when only collector-only coins are unowned', async () => {
    const user = await renderPage(gapsFor(true, ROWS.slice(0, 2)));
    await openMenu(user);

    expect(screen.getByTestId('set-editor-download-missing')).toBeDisabled();
    expect(screen.getByTestId('set-editor-print-missing')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('delete dialog', () => {
  it('still counts every coin in the set', async () => {
    const user = await renderPage(gapsFor(true));
    await openMenu(user);
    await user.click(screen.getByTestId('set-editor-delete-button'));

    expect(screen.getByTestId('set-editor-delete-confirm-panel')).toHaveTextContent('list of 4 coins');
    expect(screen.getByTestId('set-editor-delete-confirm-safe')).toHaveTextContent('the 2 coins you own');
  });
});

describe('a set in which no coin counts', () => {
  const LINE = 'All coins in this set are collector only, so none of them count.';

  it('explains itself instead of showing progress, and still lists the coins', async () => {
    await renderPage(gapsFor(true, PROOFS));

    expect(screen.getByTestId('set-editor-progress-no-counted')).toHaveTextContent(LINE);
    expect(screen.queryByTestId('set-editor-progress')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-editor-not-counted')).toHaveTextContent('2 collector-only coins aren’t counted');
    expect(screen.getAllByTestId('coin-card')).toHaveLength(2);
    expect(screen.queryByTestId('set-editor-no-counted')).not.toBeInTheDocument();
  });

  it('explains an empty Missing filter and leads back to all coins', async () => {
    const user = await renderPage(gapsFor(true, PROOFS));
    await user.click(screen.getByTestId('set-editor-show-missing-toggle'));

    expect(screen.getByTestId('set-editor-no-counted')).toHaveTextContent(LINE);
    expect(screen.queryAllByTestId('coin-card')).toHaveLength(0);

    await user.click(screen.getByTestId('set-editor-no-counted-show-all'));

    await waitFor(() => expect(screen.getAllByTestId('coin-card')).toHaveLength(2));
    expect(screen.queryByTestId('set-editor-no-counted')).not.toBeInTheDocument();
  });

  it('explains an empty Needs upgrade filter', async () => {
    const user = await renderPage({ ...gapsFor(true, PROOFS), minGrade: 'VF', upgradeCount: 0 });
    await user.click(screen.getByTestId('set-editor-show-upgrade-toggle'));

    expect(screen.getByTestId('set-editor-no-counted')).toHaveTextContent(LINE);
    expect(screen.queryByTestId('set-editor-upgrade-empty')).not.toBeInTheDocument();
  });
});
