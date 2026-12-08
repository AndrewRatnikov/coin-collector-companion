/**
 * Tests for: SetEditorPage mounting SetSourceUpdatesPanel (gating, failure isolation, placement)
 * Contract source: runs/run_20261207_224401/plan.md § Interface Contract → Page: SetEditorPage (MODIFY),
 *                  Component: SetSourceUpdatesPanel, Web API
 * Covers criteria: #18 (request only for the owner of a set with a clone FK; a failed GET leaves the page
 *                  working), #19 (panel directly after the header, in a filled set and an empty set), #25
 *                  (from runs/run_20261207_224401/prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The page's own hook modules are factory-mocked as in page.test.tsx; the panel is real, so this file wraps the
 * page in a QueryClientProvider (retry off) and mocks the API module the panel's hooks call.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { SetSourceUpdates } from '@coin-collector/shared';
import SetEditorPage from '@/app/sets/[id]/page';
import { ApiError } from '@/lib/api-client';
import { setStoredToken } from '@/lib/auth-token';
import { useBulkSetOwnership, useCollection, useSetOwnership } from '@/lib/hooks/use-collection';
import { useCatalog, useCatalogFacets } from '@/lib/hooks/use-catalog';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import {
  useAddCoinsToSet,
  useDeleteSet,
  usePatchSetCoins,
  useRenameSet,
  useSetGaps,
  useUpdateSetMinGrade,
  useUserSets,
} from '@/lib/hooks/use-user-sets';
import { applySetSourceUpdates, getSetSourceUpdates } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/hooks/use-public-sets', () => ({
  usePublicSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useSetGaps: vi.fn(),
  useUserSets: vi.fn(),
  usePatchSetCoins: vi.fn(),
  useAddCoinsToSet: vi.fn(),
  useRenameSet: vi.fn(),
  useDeleteSet: vi.fn(),
  useUpdateSetMinGrade: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useSetOwnership: vi.fn(),
  useBulkSetOwnership: vi.fn(),
  useCollection: vi.fn(),
}));

vi.mock('@/lib/hooks/use-catalog', () => ({
  useCatalog: vi.fn(),
  useCatalogFacets: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', () => ({
  getSetSourceUpdates: vi.fn(),
  applySetSourceUpdates: vi.fn(),
}));

const getMock = vi.mocked(getSetSourceUpdates);
const applyMock = vi.mocked(applySetSourceUpdates);

function queryResult(overrides: Record<string, unknown> = {}) {
  return { data: undefined, isLoading: false, isError: false, refetch: vi.fn(), ...overrides } as never;
}

function mutationMock() {
  return { mutate: vi.fn(), mutateAsync: vi.fn(() => Promise.resolve()), isPending: false } as never;
}

const COIN = {
  id: 'coin-a',
  country: 'Ukraine',
  denomination: '10 Hryvnias',
  year: 2025,
  mintMark: '',
  variety: 'We Are Strong. We Are Together: Donetsk Oblast',
  name: 'Ukraine Commemorative 10 Hryvnias',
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
const NEW_COIN = { ...COIN, id: 'coin-lviv', variety: 'We Are Strong. We Are Together: Lviv Oblast' };
const SET_NAME = 'We Are Strong. We Are Together';

type CloneFks = { clonedFromCanonicalId: string | null; clonedFromUserSetId: string | null };

function setDetail(fks: CloneFks, withCoins = true) {
  return {
    id: 'set-1',
    userId: 'user-1',
    name: SET_NAME,
    ...fks,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    coins: withCoins ? [{ id: 'usc-a', position: 0, coin: COIN }] : [],
  };
}

function gaps(withCoins = true) {
  return {
    setId: 'set-1',
    ownedCount: 0,
    totalCount: withCoins ? 1 : 0,
    completionPercent: 0,
    minGrade: null,
    slots: withCoins ? [{ id: 'usc-a', position: 0, coin: COIN, owned: false, grade: null }] : [],
  };
}

const CANONICAL_CLONE: CloneFks = { clonedFromCanonicalId: 'canon-1', clonedFromUserSetId: null };
const USER_CLONE: CloneFks = { clonedFromCanonicalId: null, clonedFromUserSetId: 'set-9' };
const NO_SOURCE: CloneFks = { clonedFromCanonicalId: null, clonedFromUserSetId: null };

const UPDATES: SetSourceUpdates = {
  source: { type: 'canonical', id: 'canon-1', name: SET_NAME },
  coins: [NEW_COIN],
};

function arrange({ fks, owner = true, withCoins = true }: { fks: CloneFks; owner?: boolean; withCoins?: boolean }) {
  vi.mocked(usePublicSet).mockReturnValue(queryResult({ data: setDetail(fks, withCoins) }));
  vi.mocked(useSetGaps).mockReturnValue(queryResult({ data: gaps(withCoins) }));
  vi.mocked(useUserSets).mockReturnValue(
    queryResult({ data: owner ? [{ ...setDetail(fks), coins: undefined }] : [] }),
  );
  vi.mocked(usePatchSetCoins).mockReturnValue(mutationMock());
  vi.mocked(useAddCoinsToSet).mockReturnValue(mutationMock());
  vi.mocked(useRenameSet).mockReturnValue(mutationMock());
  vi.mocked(useDeleteSet).mockReturnValue(mutationMock());
  vi.mocked(useUpdateSetMinGrade).mockReturnValue({ mutate: vi.fn(), isPending: false, variables: undefined } as never);
  vi.mocked(useSetOwnership).mockReturnValue(mutationMock());
  vi.mocked(useBulkSetOwnership).mockReturnValue(mutationMock());
  vi.mocked(useCatalog).mockReturnValue(queryResult({ data: { items: [], page: 1, limit: 20, total: 0 } }));
  vi.mocked(useCatalogFacets).mockReturnValue(queryResult({ data: { countries: [], denominations: [] } }));
  vi.mocked(useCollection).mockReturnValue(queryResult({ data: [] }));
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <SetEditorPage params={Promise.resolve({ id: 'set-1' })} />
    </QueryClientProvider>,
  );
}

async function waitForPage() {
  await waitFor(() => {
    expect(screen.getByTestId('set-editor-name')).toBeInTheDocument();
  });
}

async function settle() {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('SetEditorPage: source-updates panel', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/sets/set-1');
    vi.clearAllMocks();
    getMock.mockReset();
    applyMock.mockReset();
    getMock.mockResolvedValue(UPDATES);
    setStoredToken('tok-abc');
  });

  describe('gating (criterion #18)', () => {
    it('requests the updates for the owner of a canonical clone and shows the panel', async () => {
      arrange({ fks: CANONICAL_CLONE });
      renderPage();

      await screen.findByTestId('set-source-updates');
      expect(getMock).toHaveBeenCalledWith('set-1');
    });

    it('requests the updates for the owner of a clone of a user set', async () => {
      arrange({ fks: USER_CLONE });
      renderPage();

      await screen.findByTestId('set-source-updates');
      expect(getMock).toHaveBeenCalledWith('set-1');
    });

    it('makes no request and shows no panel for a non-owner', async () => {
      arrange({ fks: CANONICAL_CLONE, owner: false });
      renderPage();
      await waitForPage();
      await settle();

      expect(getMock).not.toHaveBeenCalled();
      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
    });

    it('makes no request and shows no panel for a set whose clone FKs are both null', async () => {
      arrange({ fks: NO_SOURCE });
      renderPage();
      await waitForPage();
      await settle();

      expect(getMock).not.toHaveBeenCalled();
      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
    });
  });

  describe('a failed request never breaks the page (criteria #18, #25)', () => {
    it('hides the panel and still renders the set when the GET fails', async () => {
      getMock.mockRejectedValue(new ApiError(500, 'boom'));
      arrange({ fks: CANONICAL_CLONE });
      renderPage();
      await waitForPage();
      await waitFor(() => {
        expect(getMock).toHaveBeenCalled();
      });
      await settle();

      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      expect(screen.getByTestId('set-editor-name')).toHaveTextContent(SET_NAME);
      expect(screen.getByTestId('set-editor-page')).toBeInTheDocument();
      expect(screen.queryByTestId('set-editor-error')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-editor-loading')).not.toBeInTheDocument();
    });

    it('shows no panel and keeps the set when there is nothing new', async () => {
      getMock.mockResolvedValue({ source: UPDATES.source, coins: [] });
      arrange({ fks: CANONICAL_CLONE });
      renderPage();
      await waitForPage();
      await waitFor(() => {
        expect(getMock).toHaveBeenCalled();
      });
      await settle();

      expect(screen.queryByTestId('set-source-updates')).not.toBeInTheDocument();
      expect(screen.getByTestId('set-editor-name')).toHaveTextContent(SET_NAME);
    });
  });

  describe('placement (criterion #19)', () => {
    it('sits directly after the header in a filled set', async () => {
      arrange({ fks: CANONICAL_CLONE });
      renderPage();

      const panel = await screen.findByTestId('set-source-updates');
      expect(panel.previousElementSibling?.tagName).toBe('HEADER');
      expect(panel.previousElementSibling).toContainElement(screen.getByTestId('set-editor-name'));
      expect(panel.parentElement).toBe(screen.getByTestId('set-editor-page'));
    });

    it('sits directly after the header and before the empty state in an empty set', async () => {
      arrange({ fks: CANONICAL_CLONE, withCoins: false });
      renderPage();

      const panel = await screen.findByTestId('set-source-updates');
      expect(panel.previousElementSibling?.tagName).toBe('HEADER');
      const empty = screen.getByTestId('set-editor-empty');
      expect(panel.compareDocumentPosition(empty) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });
});
