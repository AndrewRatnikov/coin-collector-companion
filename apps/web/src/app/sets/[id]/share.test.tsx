/**
 * Tests for: SetEditorPage with the Share action and a failed save of "Show my progress"
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → SetActionsMenu, SetShareDialog, Page
 * Covers criteria: #11, #12, #14, #15, #16
 *
 * CONTRACT_GAPs: none
 *
 * useSetGaps is backed by a real query on ['user-sets', id, 'gaps'], so what the save hook writes into the
 * cache reaches the page. The API is mocked at apiFetch.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, GapViewResponse } from '@coin-collector/shared';
import SetEditorPage from '@/app/sets/[id]/page';
import { ApiError, apiFetch } from '@/lib/api-client';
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
import { getSetGaps } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/api-client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/api-client')>()),
  apiFetch: vi.fn(),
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

const ON_FAILED =
  'The change to “Show my progress” wasn’t saved. Anyone with the link can still see your progress.';
const OFF_FAILED = 'The change to “Show my progress” wasn’t saved. Your progress isn’t shared.';

const COIN: CatalogCoin = {
  id: 'c1',
  country: 'USA',
  denomination: 'Dollar',
  year: 2012,
  mintMark: '',
  variety: 'Street Bravo',
  name: 'Some Dollar',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  collectorOnly: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

const SET = {
  id: 'set-1',
  userId: 'user-1',
  name: 'Dollars',
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
};

function gapsValue(shareProgress: boolean | undefined, empty = false): GapViewResponse {
  return {
    setId: 'set-1',
    ownedCount: 0,
    totalCount: empty ? 0 : 1,
    completionPercent: 0,
    minGrade: null,
    circulationOnly: false,
    ...(shareProgress === undefined ? {} : { shareProgress }),
    slots: empty ? [] : [{ id: 'slot-c1', position: 0, coin: COIN, owned: false, grade: null }],
  };
}

function deferred() {
  let resolve!: (value: unknown) => void;
  let reject!: (error: Error) => void;
  const promise = new Promise<unknown>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const fetchMock = vi.mocked(apiFetch);
const patches = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'PATCH');

let patch: () => Promise<unknown>;
let read: () => Promise<unknown>;

function useGapsFromCache(id: string) {
  return useQuery({ queryKey: ['user-sets', id, 'gaps'], queryFn: () => getSetGaps(id), staleTime: Infinity });
}

function result(data: unknown) {
  return { data, isLoading: false, isError: false, refetch: vi.fn() } as never;
}
const idle = () => ({ mutate: vi.fn(), mutateAsync: vi.fn(), isPending: false }) as never;

async function renderPage({
  shared,
  owner = true,
  empty = false,
}: { shared?: boolean; owner?: boolean; empty?: boolean } = {}) {
  const value = gapsValue(shared, empty);
  read = () => Promise.resolve(value);
  vi.mocked(usePublicSet).mockReturnValue(
    result({ ...SET, coins: value.slots.map((s) => ({ id: s.id, position: s.position, coin: s.coin })) }),
  );
  vi.mocked(useUserSets).mockReturnValue(result(owner ? [SET] : []));
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const user = userEvent.setup();
  render(
    <QueryClientProvider client={client}>
      <SetEditorPage params={Promise.resolve({ id: 'set-1' })} />
    </QueryClientProvider>,
  );
  // The menu button is the owner's; anyone else gets the cards only.
  if (owner) await screen.findByTestId('set-editor-actions-trigger');
  else await screen.findAllByTestId('coin-card');
  return user;
}

type User = ReturnType<typeof userEvent.setup>;

async function openShare(user: User) {
  await user.click(screen.getByTestId('set-editor-actions-trigger'));
  await user.click(screen.getByTestId('set-editor-share-item'));
  await screen.findByTestId('set-share-dialog');
}

const toggle = () => screen.getByTestId('set-share-progress-switch');

async function closeDialog(user: User) {
  await user.click(screen.getByTestId('sheet-close'));
  expect(screen.queryByTestId('set-share-dialog')).not.toBeInTheDocument();
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/sets/set-1');
  setStoredToken('tok-abc');
  patch = () => Promise.resolve({ id: 'set-1' });
  fetchMock.mockReset();
  fetchMock.mockImplementation(((_path: string, init?: RequestInit) =>
    init?.method === 'PATCH' ? patch() : read()) as never);
  vi.mocked(useSetGaps).mockImplementation(useGapsFromCache as never);
  vi.mocked(usePatchSetCoins).mockReturnValue(idle());
  vi.mocked(useAddCoinsToSet).mockReturnValue(idle());
  vi.mocked(useRenameSet).mockReturnValue(idle());
  vi.mocked(useDeleteSet).mockReturnValue(idle());
  vi.mocked(useUpdateSetMinGrade).mockReturnValue(idle());
  vi.mocked(useUpdateSetCirculationOnly).mockReturnValue({ pendingValue: null, save: vi.fn() });
  vi.mocked(useSetOwnership).mockReturnValue(idle());
  vi.mocked(useBulkSetOwnership).mockReturnValue(idle());
  vi.mocked(useCollection).mockReturnValue(result([]));
  vi.mocked(useCatalog).mockReturnValue(result({ items: [], page: 1, limit: 20, total: 0 }));
  vi.mocked(useCatalogFacets).mockReturnValue(result({ countries: [], denominations: [] }));
});

describe('the Share action', () => {
  it.each([
    ['a set with coins', false],
    ['an empty set', true],
  ])('is right after Rename in the menu of %s', async (_label, empty) => {
    const user = await renderPage({ empty });
    await user.click(screen.getByTestId('set-editor-actions-trigger'));

    const items = within(screen.getByTestId('set-editor-actions-menu')).getAllByRole('menuitem');
    const share = screen.getByTestId('set-editor-share-item');
    expect(share).toHaveTextContent('Share');
    expect(share).toHaveAttribute('role', 'menuitem');
    expect(items.indexOf(share)).toBe(items.indexOf(screen.getByTestId('set-editor-rename-item')) + 1);
    expect(screen.queryByTestId('set-share-dialog')).not.toBeInTheDocument();
  });

  it('is not offered to someone who does not own the set', async () => {
    await renderPage({ owner: false });

    expect(screen.queryByTestId('set-editor-actions-trigger')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-editor-share-item')).not.toBeInTheDocument();
  });

  it.each([
    [undefined, 'false'],
    [false, 'false'],
    [true, 'true'],
  ])('opens the dialog with the switch at the saved value %j', async (shared, checked) => {
    const user = await renderPage({ shared });
    await openShare(user);

    expect(toggle()).toHaveAttribute('aria-checked', checked);
    expect(screen.getByTestId('set-share-link')).toHaveValue(`${window.location.origin}/sets/public/set-1`);
    expect(screen.getByTestId('sheet-panel').contains(document.activeElement)).toBe(true);
  });

  it('closes on Escape and returns focus to the actions button', async () => {
    const user = await renderPage();
    await openShare(user);

    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('set-share-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-editor-actions-trigger')).toHaveFocus();
  });

  it('does not end select mode when Escape closes the dialog', async () => {
    const user = await renderPage();
    await user.click(screen.getByTestId('set-editor-select-toggle'));
    await openShare(user);

    await user.keyboard('{Escape}');

    expect(screen.queryByTestId('set-share-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('set-editor-select-toggle')).toHaveAttribute('aria-pressed', 'true');

    await user.keyboard('{Escape}');
    expect(screen.getByTestId('set-editor-select-toggle')).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('saving the switch', () => {
  it('shows the new value after saving, also when the dialog is reopened', async () => {
    const user = await renderPage({ shared: false });
    await openShare(user);

    await user.click(toggle());

    await waitFor(() => expect(toggle()).not.toHaveAttribute('aria-busy', 'true'));
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    await closeDialog(user);
    await openShare(user);
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    expect(screen.queryByTestId('set-share-progress-error')).not.toBeInTheDocument();
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();
  });

  it('cannot be toggled again while saving, also after closing and reopening', async () => {
    patch = () => new Promise(() => {});
    const user = await renderPage({ shared: false });
    await openShare(user);
    await user.click(toggle());
    await closeDialog(user);
    await openShare(user);

    expect(toggle()).toHaveAttribute('aria-busy', 'true');
    expect(toggle()).toHaveAttribute('aria-checked', 'true');
    await user.click(toggle());

    expect(patches()).toHaveLength(1);
  });

  it('shows a failure in the dialog, then on the page once closed, until the next toggle', async () => {
    patch = () => Promise.reject(new ApiError(403, 'no'));
    const user = await renderPage({ shared: false });
    await openShare(user);

    await user.click(toggle());

    expect(await screen.findByTestId('set-share-progress-error')).toHaveTextContent(OFF_FAILED);
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();

    await closeDialog(user);
    const onPage = screen.getByTestId('set-editor-share-progress-error');
    expect(onPage).toHaveAttribute('role', 'alert');
    expect(onPage.textContent).toBe(OFF_FAILED);

    await openShare(user);
    expect(screen.getByTestId('set-share-progress-error')).toHaveTextContent(OFF_FAILED);
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();

    patch = () => new Promise(() => {});
    await user.click(toggle());
    expect(screen.queryByTestId('set-share-progress-error')).not.toBeInTheDocument();
    await closeDialog(user);
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();
  });

  it('shows on the page a failure that happens after the dialog was closed, saying it is still shared', async () => {
    const request = deferred();
    patch = () => request.promise;
    const user = await renderPage({ shared: true });
    await openShare(user);
    await user.click(toggle());
    await closeDialog(user);
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();

    await act(async () => request.reject(new ApiError(403, 'no')));

    expect(await screen.findByTestId('set-editor-share-progress-error')).toHaveTextContent(ON_FAILED);
  });

  it('drops the message when reading the value back shows the save did land', async () => {
    const request = deferred();
    patch = () => request.promise;
    const user = await renderPage({ shared: false });
    await openShare(user);
    await user.click(toggle());
    read = () => Promise.resolve(gapsValue(true));

    await act(async () => request.reject(new ApiError(500, 'boom')));

    await waitFor(() => expect(toggle()).toHaveAttribute('aria-checked', 'true'));
    expect(screen.queryByTestId('set-share-progress-error')).not.toBeInTheDocument();
    await closeDialog(user);
    expect(screen.queryByTestId('set-editor-share-progress-error')).not.toBeInTheDocument();
  });

  it('keeps the message, and the page, when reading the value back fails too', async () => {
    patch = () => Promise.reject(new ApiError(500, 'boom'));
    const user = await renderPage({ shared: false });
    await openShare(user);
    read = () => Promise.reject(new ApiError(500, 'boom'));

    await user.click(toggle());

    expect(await screen.findByTestId('set-share-progress-error')).toHaveTextContent(OFF_FAILED);
    await waitFor(() => expect(fetchMock.mock.calls.length).toBeGreaterThanOrEqual(3));
    await act(async () => {});
    expect(screen.getByTestId('set-editor-actions-trigger')).toBeInTheDocument();
    expect(screen.getByTestId('set-share-progress-error')).toBeInTheDocument();
    expect(toggle()).toHaveAttribute('aria-checked', 'false');
  });
});
