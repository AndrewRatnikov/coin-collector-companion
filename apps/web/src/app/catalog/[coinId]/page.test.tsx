/**
 * Tests for: CoinDetailView (the coin page UI; the page itself is a server component)
 * Contract source: runs/run_20260721_131640/plan.md § Interface Contract → Component: CoinDetailPage
 *                   runs/run_20260722_121303/plan.md § Interface Contract → Modify: Loading-state fixes
 *                   runs/run_20260725_140648/plan.md § Interface Contract → Frontend — apps/web/src/app/catalog/[coinId]/page.tsx (MODIFY)
 *                   runs/run_20260728_071525/plan.md § Interface Contract → apps/web/src/app/catalog/[coinId]/page.tsx
 *                   runs/run_20261017_142658/plan.md § Approach §3 and §4 (name block via getCoinName; Skeleton testid)
 *                   runs/run_20261019_205931/plan.md § Interface Contract → Page: CoinDetailPage
 *                   runs/run_20261102_220909/plan.md § Interface Contract → Page: CoinDetailPage, Component: CoinGradePicker
 *                   runs/run_20261127_133045/plan.md § Interface Contract → Component: CoinDetailView (CREATE)
 *                   runs/run_20261203_215929/plan.md § Interface Contract → Coin detail view (changed), Component: CoinPlate
 *                   runs/run_20261212_220243/plan.md § Interface Contract → Page: CoinDetailView, Component: YourCoinCard,
 *                     Component: CoinOwnershipPanel, Component: RemoveDetailsDialog, Web lib: collection API and hooks
 * Covers criteria: #5 (from run_20260721_131640's prd.md), #1 (from run_20260722_121303's prd.md),
 *                  #7 (from run_20260725_140648's prd.md), #5 (from run_20260728_071525's prd.md),
 *                  #6, #13 (from run_20261017_142658's prd.md),
 *                  #1-#14 (from run_20261019_205931's prd.md),
 *                  #1, #2, #3, #5, #6 (from run_20261102_220909's prd.md; the grade picker blocks are replaced below),
 *                  #2, #3 (from run_20261127_133045's prd.md),
 *                  the plate with the pair (from run_20261203_215929's prd.md),
 *                  R10, R11, R14, R15, R16, R17, R19, R24 and the States table (from run_20261212_220243's prd.md)
 *
 * run_20261127_133045: the page moved into the client view CoinDetailView, which takes the coin id as a
 * prop (no params Promise, no Suspense needed). Every test below renders the view with RTL as before; the
 * `useCoin` assertion now checks the first call argument (the view always passes a second argument,
 * possibly undefined). A new block at the end covers the checklists section and the initialCoin option.
 *
 * run_20260728_071525: the page also calls the real (unmocked) `useQueries` from
 * '@tanstack/react-query' per the Interface Contract (fanning out getSetGaps(set.id) over
 * the signed-in user's own sets, same pattern as DashboardPage) — every render below needs a real
 * QueryClientProvider ancestor, so `renderPage` provides one. getStoredToken, useCollection, and
 * useSetOwnership are mocked (like every other page's use of getStoredToken elsewhere in this repo),
 * since they are plain lib functions / thin query-mutation hooks whose own internals are covered by
 * their own dedicated test files, not this page's.
 *
 * run_20261017_142658: two existing tests change. The "full identity fields" test now expects the
 * heading to be the getCoinName title (it used to be the formatCoinLabel string), and the loading
 * test looks for the Skeleton's testid instead of the removed `.animate-pulse` class. A new block
 * covers the eyebrow, subtitle and the removed unlabelled variety line.
 *
 * run_20261019_205931 (Phase 7): the country/denomination/year/variety spec rows are gone, so the
 * tests that asserted them are updated; "Type 2" now appears once (heading); the image name is the
 * aria-label of coin-detail-image; unknown specs render "Not recorded". The useUserSets mock gains
 * useAddCoinsToSet and the useSetOwnership mock gains failedCoinIds. New blocks cover the
 * breadcrumb, plate, ownership panel / bar, sets progress, add-to-set menu and specs table.
 *
 * run_20261102_194108: fixture-only change. USER_SETS gain `minGrade: null`, OWNED_COLLECTION gains
 * `grade: null`, and every gap view / slot literal gains `minGrade: null` / `grade: null`.
 *
 * run_20261203_215929: COIN_WITH_IMAGE carries a licensed obverse photo in the per-side fields (the old
 * single-photo fields are gone). The plate is CoinPlate: a coin pair whose discs carry the alt text,
 * a caption (coin-detail-attribution or coin-detail-no-photo) and a magnifier. coin-detail-image and
 * coin-detail-plate-caption no longer exist. Alt texts come from the dictionary.
 *
 * run_20261212_220243: useSetGrade is gone. The use-collection mock now lists useCollection, useSetOwnership and
 * useSaveCoinDetails (`{ mutateAsync, isPending }`). The grade picker blocks of run_20261102_220909 are replaced
 * by: no picker in the panel or the bar, the "Your coin" card (shown only when signed in, owned and loaded, never
 * when the collection fails), the edit and save flow through the sheet (jsdom has no matchMedia, so the phone
 * sheet is what renders; one block stubs matchMedia for the in-place desktop form), the live region "Details
 * saved for {title}.", and the confirm before removing a coin with details (panel and bar, including Try again).
 *
 * CONTRACT_GAPS: none
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { useCoin } from '@/lib/hooks/use-catalog';
import { useCollection, useSaveCoinDetails, useSetOwnership } from '@/lib/hooks/use-collection';
import { useAddCoinsToSet, useUserSets } from '@/lib/hooks/use-user-sets';
import { getSetGaps } from '@/lib/user-sets-api';
import { getStoredToken } from '@/lib/auth-token';
import { fill } from '@/lib/fill-template';
import en from '@/lib/i18n/locales/en';
import type { CoinChecklistLink } from '@/lib/coin-page';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, CoinGrade, OwnershipItem } from '@coin-collector/shared';

vi.mock('@/lib/hooks/use-catalog', () => ({
  useCoin: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
  useSaveCoinDetails: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useUserSets: vi.fn(),
  useAddCoinsToSet: vi.fn(),
}));

vi.mock('@/lib/user-sets-api', () => ({
  getSetGaps: vi.fn(),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
}));

const useCoinMock = vi.mocked(useCoin);
const useCollectionMock = vi.mocked(useCollection);
const useSetOwnershipMock = vi.mocked(useSetOwnership);
const useSaveCoinDetailsMock = vi.mocked(useSaveCoinDetails);
const useUserSetsMock = vi.mocked(useUserSets);
const useAddCoinsToSetMock = vi.mocked(useAddCoinsToSet);
const getSetGapsMock = vi.mocked(getSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);

const mutateMock = vi.fn();
const saveAsyncMock = vi.fn();
const mutateAsyncMock = vi.fn();

type OwnershipOptions = {
  onSettled?: (error: Error | null, vars: { coinId: string; owned: boolean }) => void;
};

type SaveOptions = {
  onSettled?: (error: Error | null, vars: { coinId: string; patch: Record<string, unknown> }) => void;
};

function ownershipResult(overrides: { isPending?: boolean; failedCoinIds?: Set<string> } = {}) {
  return {
    mutate: mutateMock,
    isPending: false,
    failedCoinIds: new Set<string>(),
    ...overrides,
  } as unknown as ReturnType<typeof useSetOwnership>;
}

function saveResult(overrides: { isPending?: boolean } = {}) {
  return {
    mutateAsync: saveAsyncMock,
    isPending: false,
    ...overrides,
  } as unknown as ReturnType<typeof useSaveCoinDetails>;
}

function lastOwnershipOptions(): OwnershipOptions {
  return useSetOwnershipMock.mock.calls.at(-1)?.[0] as unknown as OwnershipOptions;
}

function lastSaveOptions(): SaveOptions {
  return (useSaveCoinDetailsMock.mock.calls.at(-1)?.[0] ?? {}) as unknown as SaveOptions;
}

function queryResult(overrides: Partial<ReturnType<typeof useCoin>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useCoin>;
}

function collectionResult(overrides: Partial<ReturnType<typeof useCollection>> = {}) {
  return {
    data: [],
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useCollection>;
}

function userSetsResult(overrides: Partial<ReturnType<typeof useUserSets>> = {}) {
  return {
    data: [],
    isLoading: false,
    isError: false,
    ...overrides,
  } as ReturnType<typeof useUserSets>;
}

function renderPage(
  coinId = 'coin-1',
  extra: { initialCoin?: CatalogCoin; checklists?: CoinChecklistLink[] } = {},
) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CoinDetailView coinId={coinId} {...extra} />
    </QueryClientProvider>,
  );
}

const COIN_WITH_IMAGE: CatalogCoin = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1984,
  mintMark: 'D',
  variety: 'Type 2',
  name: 'Lincoln Memorial Cent',
  ...NO_COIN_PHOTOS,
  obverseImageUrl: 'https://upload.wikimedia.org/coin.jpg',
  obverseImageSource: 'Wikimedia Commons',
  obverseImageLicense: 'CC BY-SA 4.0',
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date(),
  updatedAt: new Date(),
};

const COIN_NO_IMAGE: CatalogCoin = {
  ...COIN_WITH_IMAGE,
  obverseImageUrl: null,
  obverseImageSource: null,
  obverseImageLicense: null,
};

const USER_SETS = [
  {
    id: 'set-a',
    userId: 'user-1',
    name: 'My Wheat Cents',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
  {
    id: 'set-b',
    userId: 'user-1',
    name: 'My Key Dates',
    clonedFromCanonicalId: null,
    clonedFromUserSetId: null,
    minGrade: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  },
];

const OWNED_COLLECTION = [{ coinId: 'coin-1', coin: COIN_WITH_IMAGE, ownedAt: new Date(), grade: null }];

const OWNED_AT = new Date('2026-04-18T12:00:00.000Z');

function ownedWith(values: Partial<OwnershipItem> = {}): OwnershipItem[] {
  return [{ coinId: 'coin-1', coin: COIN_WITH_IMAGE, ownedAt: OWNED_AT, grade: null, ...values }];
}

function ownedWithGrade(grade: CoinGrade | null) {
  return ownedWith({ grade });
}

/** set-a contains coin-1 (2 of 7, 29%); set-b does not. */
function mockGapsSetAOnly() {
  getSetGapsMock.mockImplementation(async (id: string) => ({
    setId: id,
    ownedCount: id === 'set-a' ? 2 : 5,
    totalCount: id === 'set-a' ? 7 : 10,
    completionPercent: id === 'set-a' ? 29 : 50,
    minGrade: null,
    slots:
      id === 'set-a'
        ? [{ id: 'slot-1', position: 0, coin: COIN_WITH_IMAGE, owned: true, grade: null }]
        : [{ id: 'slot-2', position: 0, coin: { ...COIN_WITH_IMAGE, id: 'other-coin' }, owned: false, grade: null }],
  }));
}

function signIn() {
  getStoredTokenMock.mockReturnValue('tok-abc');
}

describe('CoinDetailView', () => {
  beforeEach(() => {
    useCoinMock.mockReset();
    useCollectionMock.mockReset();
    useSetOwnershipMock.mockReset();
    useSaveCoinDetailsMock.mockReset();
    useUserSetsMock.mockReset();
    useAddCoinsToSetMock.mockReset();
    getSetGapsMock.mockReset();
    getStoredTokenMock.mockReset();
    mutateMock.mockClear();
    saveAsyncMock.mockReset();
    saveAsyncMock.mockResolvedValue({});
    mutateAsyncMock.mockReset();
    mutateAsyncMock.mockResolvedValue([]);

    getStoredTokenMock.mockReturnValue(null);
    useCollectionMock.mockReturnValue(collectionResult());
    useSetOwnershipMock.mockReturnValue(ownershipResult());
    useSaveCoinDetailsMock.mockReturnValue(saveResult());
    useUserSetsMock.mockReturnValue(userSetsResult());
    useAddCoinsToSetMock.mockReturnValue({
      mutateAsync: mutateAsyncMock,
      isPending: false,
    } as unknown as ReturnType<typeof useAddCoinsToSet>);
    getSetGapsMock.mockResolvedValue({
      setId: '',
      ownedCount: 0,
      totalCount: 0,
      completionPercent: 0,
      minGrade: null,
      slots: [],
    });
  });

  describe('criterion 5: shows a loading state while the coin query is loading', () => {
    it('renders coin-detail-loading while isLoading is true', async () => {
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-loading')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 1: loading state uses a Skeleton, not bare text', () => {
    it('renders a skeleton element within coin-detail-loading and no literal "Loading…" text', async () => {
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-loading')).toBeInTheDocument();
      });
      expect(within(screen.getByTestId('coin-detail-loading')).getAllByTestId('skeleton').length).toBeGreaterThan(0);
      expect(screen.queryByText('Loading…')).not.toBeInTheDocument();
    });
  });

  describe('criterion 5: shows an error state when the coin query fails', () => {
    it('renders coin-detail-error when isError is true', async () => {
      useCoinMock.mockReturnValue(queryResult({ isError: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-error')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 5: renders full identity fields', () => {
    it('renders the mintMark spec and the getCoinName title as the heading; country/denomination/year/variety rows are gone', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toHaveTextContent(/^Type 2$/);
      });
      expect(screen.getByTestId('coin-detail-page')).toBeInTheDocument();
      expect(screen.getByTestId('coin-detail-mint-mark')).toHaveTextContent('D');
      expect(screen.queryByTestId('coin-detail-country')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-denomination')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-year')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-variety')).not.toBeInTheDocument();
      expect(useCoinMock.mock.calls[0][0]).toBe('coin-1');
    });
  });

  describe('run_20261017_142658 criterion 6: eyebrow, title and subtitle from getCoinName', () => {
    it('shows the type name as the eyebrow above the heading and the subtitle below it', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      const label = await screen.findByTestId('coin-detail-label');
      const eyebrow = screen.getByTestId('coin-detail-eyebrow');
      const subtitle = screen.getByTestId('coin-detail-subtitle');

      expect(eyebrow).toHaveTextContent(/^Lincoln Memorial Cent$/);
      expect(subtitle).toHaveTextContent(/^USA · 1 Cent · 1984-D$/);
      expect(label.compareDocumentPosition(eyebrow) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy();
      expect(label.compareDocumentPosition(subtitle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('shows the series as the eyebrow and the design as the heading for a series coin', async () => {
      const donetsk: CatalogCoin = {
        ...COIN_NO_IMAGE,
        id: 'coin-donetsk',
        country: 'Ukraine',
        denomination: '10 Hryvnias',
        year: 2025,
        mintMark: '',
        variety: 'We Are Strong. We Are Together: Donetsk Oblast',
        name: 'Ukraine Commemorative 10 Hryvnias',
      };
      useCoinMock.mockReturnValue(queryResult({ data: donetsk as never }));
      renderPage('coin-donetsk');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toHaveTextContent(/^Donetsk Oblast$/);
      });
      expect(screen.getByTestId('coin-detail-eyebrow')).toHaveTextContent(/^We Are Strong\. We Are Together$/);
      expect(screen.getByTestId('coin-detail-subtitle')).toHaveTextContent(/^Ukraine · 10 Hryvnias · 2025$/);
    });

    it('renders no eyebrow element when the heading is already the type name', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, variety: '' } as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toHaveTextContent(/^Lincoln Memorial Cent$/);
      });
      expect(screen.queryByTestId('coin-detail-eyebrow')).not.toBeInTheDocument();
      expect(screen.getByTestId('coin-detail-subtitle')).toHaveTextContent(/^USA · 1 Cent · 1984-D$/);
    });

    it('titles a key date with its collector notation and leaves the year out of the subtitle', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, isKeyDate: true } as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toHaveTextContent(/^1984-D Type 2$/);
      });
      expect(screen.getByTestId('coin-detail-subtitle')).toHaveTextContent(/^USA · 1 Cent$/);
      expect(screen.getByTestId('coin-detail-eyebrow')).toHaveTextContent('Lincoln Memorial Cent');
    });

    it('shows the raw variety only in the heading now that the variety row is gone', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
      expect(screen.getAllByText('Type 2')).toHaveLength(1);
    });

    it('names each disc of the plate with the flat formatCoinLabel text through its alt (role img + aria-label)', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage();

      const front = await screen.findByTestId('coin-pair-front');
      const back = screen.getByTestId('coin-pair-back');
      expect(front).toHaveAttribute('role', 'img');
      expect(back).toHaveAttribute('role', 'img');
      expect(front).toHaveAttribute(
        'aria-label',
        fill(en['coinDetail.obverseAlt'], { coin: 'USA 1 Cent (1984 D)' }),
      );
      expect(back).toHaveAttribute(
        'aria-label',
        fill(en['coinDetail.reversePlaceholderAlt'], { coin: 'USA 1 Cent (1984 D)' }),
      );
      expect(screen.queryByTestId('coin-detail-image')).not.toBeInTheDocument();
    });
  });

  describe('physical specs and mintage', () => {
    it('renders each known spec with its unit and a grouped mintage', async () => {
      useCoinMock.mockReturnValue(
        queryResult({
          data: {
            ...COIN_NO_IMAGE,
            diameterMm: 19.05,
            weightG: 3.11,
            thicknessMm: 1.55,
            material: 'Bronze (95% copper, 5% tin and zinc)',
            mintage: 484000,
          },
        }),
      );
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-diameter')).toHaveTextContent('19.05 mm');
      });
      expect(screen.getByTestId('coin-detail-weight')).toHaveTextContent('3.11 g');
      expect(screen.getByTestId('coin-detail-thickness')).toHaveTextContent('1.55 mm');
      expect(screen.getByTestId('coin-detail-material')).toHaveTextContent('Bronze (95% copper, 5% tin and zinc)');
      expect(screen.getByTestId('coin-detail-mintage')).toHaveTextContent('484,000');
    });

    it('renders "Not recorded" in italic for unknown specs instead of omitting them', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, diameterMm: 19.05 } }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-diameter')).toBeInTheDocument();
      });
      for (const testId of ['weight', 'thickness', 'material', 'mintage']) {
        const cell = screen.getByTestId(`coin-detail-${testId}`);
        expect(cell).toHaveTextContent('Not recorded');
        expect(cell.className).toContain('italic');
      }
      expect(screen.getByTestId('coin-detail-diameter')).not.toHaveTextContent('Not recorded');
      expect(screen.getByTestId('coin-detail-diameter').className).toContain('font-mono');
    });

    it('shows the key-date badge only for key-date coins', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, isKeyDate: true } }));
      const { unmount } = renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-key-date-badge')).toHaveTextContent('Key date');
      });
      unmount();

      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE }));
      renderPage();
      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-key-date-badge')).not.toBeInTheDocument();
    });
  });

  describe('criterion 10: not gated by auth', () => {
    it('resolves to real content with no stored token (RequireAuth would instead redirect and never render children)', async () => {
      localStorage.clear();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
    });
  });

  describe('criterion 5: per-image attribution', () => {
    it('renders the plate and the photo credit (source and licence) when the front side has a photo', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-plate')).toBeInTheDocument();
      });
      const attribution = screen.getByTestId('coin-detail-attribution');
      expect(attribution).toHaveTextContent('Wikimedia Commons');
      expect(attribution).toHaveTextContent('CC BY-SA 4.0');
    });

    it('omits the attribution when the front side has no photo', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-image')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-attribution')).not.toBeInTheDocument();
    });
  });

  describe('run_20260725_140648 criterion 7: pending badge', () => {
    it('renders coin-detail-pending-badge when status is pending', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_WITH_IMAGE, status: 'pending' } as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-pending-badge')).toBeInTheDocument();
      });
    });

    it('renders coin-detail-pending-badge when status is rejected too (anything not approved)', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_WITH_IMAGE, status: 'rejected' } as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-pending-badge')).toBeInTheDocument();
      });
    });

    it('does not render coin-detail-pending-badge when status is approved', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_WITH_IMAGE, status: 'approved' } as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-pending-badge')).not.toBeInTheDocument();
    });
  });

  describe('run_20260728_071525 criterion 5: owned/missing toggle (signed-in)', () => {
    it('shows "Mark as owned" and no login prompt when signed in and the coin is not in the collection', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-owned-toggle')).toHaveTextContent('Mark as owned');
      });
      expect(screen.queryByTestId('coin-detail-login-prompt')).not.toBeInTheDocument();
    });

    it('calls useSetOwnership().mutate({coinId, owned: true}) when clicked while not owned', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      const user = userEvent.setup();
      renderPage('coin-1');

      const toggle = await screen.findByTestId('coin-detail-owned-toggle');
      await user.click(toggle);

      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: true });
    });

    it('shows "Remove from collection" when the coin is already in the user\'s collection', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-owned-toggle')).toHaveTextContent('Remove from collection');
      });
    });

    it('calls useSetOwnership().mutate({coinId, owned: false}) when clicked while already owned', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      const user = userEvent.setup();
      renderPage('coin-1');

      const toggle = await screen.findByTestId('coin-detail-owned-toggle');
      await user.click(toggle);

      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
    });
  });

  describe('run_20260728_071525 criterion 5: login prompt (signed-out)', () => {
    it('shows coin-detail-login-prompt and no owned/missing toggle when signed out', async () => {
      getStoredTokenMock.mockReturnValue(null);
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-login-prompt')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-owned-toggle')).not.toBeInTheDocument();
    });
  });

  describe('authenticated queries are gated on login (no 401s for anonymous visitors)', () => {
    it('disables useCollection and useUserSets on every render when signed out', async () => {
      getStoredTokenMock.mockReturnValue(null);
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-login-prompt')).toBeInTheDocument();
      });
      expect(useCollectionMock).toHaveBeenCalled();
      for (const call of useCollectionMock.mock.calls) {
        expect(call[1]).toEqual({ enabled: false });
      }
      expect(useUserSetsMock).toHaveBeenCalled();
      for (const call of useUserSetsMock.mock.calls) {
        expect(call[0]).toEqual({ enabled: false });
      }
    });

    it('enables useCollection and useUserSets once a stored token is detected', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-owned-toggle')).toBeInTheDocument();
      });
      expect(useCollectionMock.mock.calls.at(-1)?.[1]).toEqual({ enabled: true });
      expect(useUserSetsMock.mock.calls.at(-1)?.[0]).toEqual({ enabled: true });
    });
  });

  describe('run_20260728_071525 criterion 5: "Appears in your sets" section', () => {
    it('renders coin-detail-sets-list with one coin-detail-set-item per own set that contains this coin, when signed in', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      mockGapsSetAOnly();
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-sets-list')).toBeInTheDocument();
      });
      const items = screen.getAllByTestId('coin-detail-set-item');
      expect(items).toHaveLength(1);
      expect(within(items[0]).getByText('My Wheat Cents')).toBeInTheDocument();
      expect(within(items[0]).getByTestId('coin-detail-set-link').getAttribute('href')).toBe('/sets/set-a');
    });

    it('does not render coin-detail-sets-list when the coin appears in none of the user\'s sets', async () => {
      getStoredTokenMock.mockReturnValue('tok-abc');
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      getSetGapsMock.mockResolvedValue({
        setId: 'set-a',
        ownedCount: 0,
        totalCount: 10,
        completionPercent: 0,
        minGrade: null,
        slots: [{ id: 'slot-2', position: 0, coin: { ...COIN_WITH_IMAGE, id: 'other-coin' }, owned: false, grade: null }],
      });
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-sets-list')).not.toBeInTheDocument();
    });

    it('does not render coin-detail-sets-list when signed out, even if it would otherwise match', async () => {
      getStoredTokenMock.mockReturnValue(null);
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      getSetGapsMock.mockResolvedValue({
        setId: 'set-a',
        ownedCount: 1,
        totalCount: 10,
        completionPercent: 10,
        minGrade: null,
        slots: [{ id: 'slot-1', position: 0, coin: COIN_WITH_IMAGE, owned: true, grade: null }],
      });
      renderPage('coin-1');

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-login-prompt')).toBeInTheDocument();
      });
      expect(screen.queryByTestId('coin-detail-sets-list')).not.toBeInTheDocument();
    });
  });

  describe('run_20261019_205931 criterion 1: breadcrumb', () => {
    it('links Catalog to /catalog and the country to the filtered catalog; series is plain text', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const nav = await screen.findByTestId('coin-detail-breadcrumb');
      expect(nav.tagName).toBe('NAV');
      expect(nav).toHaveAttribute('aria-label', 'Breadcrumb');
      expect(within(nav).getByTestId('coin-detail-breadcrumb-catalog')).toHaveAttribute('href', '/catalog');
      const country = within(nav).getByTestId('coin-detail-breadcrumb-country');
      expect(country).toHaveAttribute('href', '/catalog?country=USA');
      expect(country).toHaveTextContent('USA');
      const series = within(nav).getByTestId('coin-detail-breadcrumb-series');
      expect(series).toHaveTextContent('Lincoln Memorial Cent');
      expect(series.tagName).not.toBe('A');
    });

    it('encodes the country in the link', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, country: 'United States' } as never }));
      renderPage();

      expect(await screen.findByTestId('coin-detail-breadcrumb-country')).toHaveAttribute(
        'href',
        '/catalog?country=United+States',
      );
    });

    it('omits the series segment when the coin has no series (empty eyebrow)', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, variety: '' } as never }));
      renderPage();

      await screen.findByTestId('coin-detail-breadcrumb-country');
      expect(screen.queryByTestId('coin-detail-breadcrumb-series')).not.toBeInTheDocument();
    });

    it('shows only the Catalog link while the coin is loading', async () => {
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      expect(await screen.findByTestId('coin-detail-breadcrumb-catalog')).toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-breadcrumb-country')).not.toBeInTheDocument();
    });

    it('no longer renders the old Catalogue entry or Plate not yet photographed labels', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await screen.findByTestId('coin-detail-label');
      expect(screen.queryByText('Catalogue entry')).not.toBeInTheDocument();
      expect(screen.queryByText('Plate not yet photographed')).not.toBeInTheDocument();
    });
  });

  describe('run_20261019_205931 criterion 3: plate (now the coin pair, run_20261203_215929)', () => {
    it('shows "No photo of this side yet." and no attribution when the front side has no photo', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const noPhoto = await screen.findByTestId('coin-detail-no-photo');
      expect(noPhoto).toHaveTextContent(en['coinDetail.noSidePhoto']);
      expect(screen.getByTestId('coin-detail-caption')).toContainElement(noPhoto);
      expect(screen.queryByTestId('coin-detail-attribution')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-plate-caption')).not.toBeInTheDocument();
      expect(within(screen.getByTestId('coin-detail-plate')).getAllByTestId('placeholder-coin')).toHaveLength(2);
    });

    it('shows the attribution and no "no photo" line when the front side has a photo', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_WITH_IMAGE as never }));
      renderPage();

      await screen.findByTestId('coin-detail-attribution');
      expect(screen.queryByTestId('coin-detail-no-photo')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-plate-caption')).not.toBeInTheDocument();
      expect(within(screen.getByTestId('coin-detail-plate')).getByTestId('coin-pair')).toBeInTheDocument();
      expect(within(screen.getByTestId('coin-detail-plate')).getByTestId('coin-detail-magnifier')).toBeInTheDocument();
    });

    it('data-owned is false for a signed-out visitor', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      expect(await screen.findByTestId('coin-detail-plate')).toHaveAttribute('data-owned', 'false');
    });

    it('data-owned is false when signed in and not owned', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await screen.findByTestId('coin-detail-ownership-panel');
      expect(screen.getByTestId('coin-detail-plate')).toHaveAttribute('data-owned', 'false');
    });

    it('data-owned is true when signed in and owned', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-plate')).toHaveAttribute('data-owned', 'true');
      });
    });

    it('puts the key-date badge inside the plate', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: { ...COIN_NO_IMAGE, isKeyDate: true } as never }));
      renderPage();

      const badge = await screen.findByTestId('coin-detail-key-date-badge');
      expect(screen.getByTestId('coin-detail-plate')).toContainElement(badge);
      expect(within(badge).getByTestId('badge')).toHaveAttribute('data-variant', 'key-date');
      expect(badge).toHaveTextContent('★ Key date');
    });
  });

  describe('run_20261019_205931 criteria 4-7, 13: ownership panel and mobile bar', () => {
    it('renders the not-owned panel and bar when signed in', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const panel = await screen.findByTestId('coin-detail-ownership-panel');
      expect(panel).toHaveAttribute('data-state', 'not-owned');
      expect(within(panel).getByTestId('coin-detail-ownership-title')).toHaveTextContent('Not in your collection');
      expect(within(panel).getByTestId('coin-detail-ownership-note')).toBeInTheDocument();
      const bar = screen.getByTestId('coin-detail-mobile-bar');
      expect(bar).toHaveAttribute('data-state', 'not-owned');
      expect(screen.getByTestId('coin-detail-mobile-bar-toggle')).toHaveTextContent('Mark as owned');
    });

    it('renders the owned state in the panel and the bar', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-ownership-panel')).toHaveAttribute('data-state', 'owned');
      });
      expect(screen.getByTestId('coin-detail-mobile-bar')).toHaveAttribute('data-state', 'owned');
      expect(screen.getByTestId('coin-detail-mobile-bar-toggle')).toHaveTextContent('Remove from collection');
    });

    it('the bar toggle calls mutate with the opposite of the owned value', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-mobile-bar-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: true });
    });

    it('names the toggle with the getCoinName title', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const toggle = await screen.findByTestId('coin-detail-owned-toggle');
      expect(toggle).toHaveAttribute('aria-label', 'Mark Type 2 as owned');
      expect(toggle).toHaveAttribute('aria-pressed', 'false');
    });

    it('is pending while the mutation is in flight: toggles are disabled', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ isPending: true }));
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-ownership-panel')).toHaveAttribute('data-state', 'pending');
      });
      expect(screen.getByTestId('coin-detail-owned-toggle')).toBeDisabled();
      expect(screen.getByTestId('coin-detail-mobile-bar-toggle')).toBeDisabled();
    });

    it('shows the failed state when failedCoinIds has this coin and not for another coin', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['coin-1']) }));
      const { unmount } = renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-ownership-panel')).toHaveAttribute('data-state', 'failed');
      });
      expect(
        within(screen.getByTestId('coin-detail-ownership-panel')).getByTestId('coin-detail-ownership-title'),
      ).toHaveTextContent('Couldn’t save');
      expect(screen.getByTestId('coin-detail-owned-toggle')).toHaveTextContent('Try again');
      expect(screen.getByTestId('coin-detail-mobile-bar')).toHaveAttribute('data-state', 'failed');
      unmount();

      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['other-coin']) }));
      renderPage();
      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-ownership-panel')).toHaveAttribute('data-state', 'not-owned');
      });
    });

    it('Try again re-issues the change: mark owned when the coin is not owned', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['coin-1']) }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: true });
    });

    it('Try again from the bar re-issues the removal when the coin is owned', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['coin-1']) }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-mobile-bar-toggle'));

      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
    });

    it('signed out: no panel, no bar, no sets section, no add-to-set; login prompt stays', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await screen.findByTestId('coin-detail-login-prompt');
      expect(screen.queryByTestId('coin-detail-ownership-panel')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-mobile-bar')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-sets')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-add-to-set')).not.toBeInTheDocument();
    });
  });

  describe('run_20261019_205931 criterion 6: live region', () => {
    async function renderSignedIn() {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();
      return screen.findByTestId('coin-detail-live');
    }

    it('is a polite status region, empty at first', async () => {
      const live = await renderSignedIn();
      expect(live).toHaveAttribute('role', 'status');
      expect(live).toHaveAttribute('aria-live', 'polite');
      expect(live).toHaveTextContent(/^$/);
    });

    it('announces an owned save', async () => {
      const live = await renderSignedIn();
      act(() => {
        lastOwnershipOptions().onSettled?.(null, { coinId: 'coin-1', owned: true });
      });
      expect(live).toHaveTextContent('Type 2 marked as owned.');
    });

    it('announces a removal', async () => {
      const live = await renderSignedIn();
      act(() => {
        lastOwnershipOptions().onSettled?.(null, { coinId: 'coin-1', owned: false });
      });
      expect(live).toHaveTextContent('Type 2 removed from your collection.');
    });

    it('announces a failure', async () => {
      const live = await renderSignedIn();
      act(() => {
        lastOwnershipOptions().onSettled?.(new Error('boom'), { coinId: 'coin-1', owned: true });
      });
      expect(live).toHaveTextContent('Couldn’t save Type 2.');
    });

    it('ignores settles for other coins', async () => {
      const live = await renderSignedIn();
      act(() => {
        lastOwnershipOptions().onSettled?.(null, { coinId: 'other-coin', owned: true });
      });
      expect(live).toHaveTextContent(/^$/);
    });

    it('does not steal focus from the toggle', async () => {
      await renderSignedIn();
      const toggle = screen.getByTestId('coin-detail-owned-toggle');
      toggle.focus();
      act(() => {
        lastOwnershipOptions().onSettled?.(null, { coinId: 'coin-1', owned: true });
      });
      expect(toggle).toHaveFocus();
    });
  });

  describe('run_20261019_205931 criterion 9: In your sets progress', () => {
    it('shows a link, progressbar and mono label for each set that contains the coin', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      mockGapsSetAOnly();
      renderPage();

      const section = await screen.findByTestId('coin-detail-sets');
      expect(within(section).getByRole('heading', { name: 'In your sets' })).toBeInTheDocument();
      const progress = within(section).getByTestId('coin-detail-set-progress');
      expect(progress).toHaveAttribute('role', 'progressbar');
      expect(progress).toHaveAttribute('aria-valuenow', '29');
      expect(progress).toHaveAttribute('aria-valuemin', '0');
      expect(progress).toHaveAttribute('aria-valuemax', '100');
      const label = within(section).getByTestId('coin-detail-set-progress-label');
      expect(label).toHaveTextContent('2 of 7 owned · 29%');
      expect(label.className).toContain('font-mono');
    });

    it('renders one row per containing set with its own numbers', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      getSetGapsMock.mockImplementation(async (id: string) => ({
        setId: id,
        ownedCount: id === 'set-a' ? 2 : 5,
        totalCount: id === 'set-a' ? 7 : 10,
        completionPercent: id === 'set-a' ? 29 : 50,
        minGrade: null,
        slots: [{ id: `${id}-slot`, position: 0, coin: COIN_WITH_IMAGE, owned: true, grade: null }],
      }));
      renderPage();

      await waitFor(() => {
        expect(screen.getAllByTestId('coin-detail-set-item')).toHaveLength(2);
      });
      const labels = screen.getAllByTestId('coin-detail-set-progress-label').map((l) => l.textContent);
      expect(labels).toEqual(['2 of 7 owned · 29%', '5 of 10 owned · 50%']);
      expect(screen.getAllByTestId('coin-detail-set-link').map((l) => l.getAttribute('href'))).toEqual([
        '/sets/set-a',
        '/sets/set-b',
      ]);
    });

    it('hides the whole section (no empty heading) when the coin is in no set, but keeps Add to a set…', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      getSetGapsMock.mockResolvedValue({
        setId: 'x',
        ownedCount: 0,
        totalCount: 3,
        completionPercent: 0,
        minGrade: null,
        slots: [{ id: 's', position: 0, coin: { ...COIN_WITH_IMAGE, id: 'other-coin' }, owned: false, grade: null }],
      });
      renderPage();

      await screen.findByTestId('coin-detail-add-to-set');
      expect(screen.queryByTestId('coin-detail-sets')).not.toBeInTheDocument();
      expect(screen.queryByText('In your sets')).not.toBeInTheDocument();
    });
  });

  describe('run_20261019_205931 criteria 10-11: Add to a set menu', () => {
    async function openMenuWithSets() {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      mockGapsSetAOnly();
      const user = userEvent.setup();
      renderPage();

      await screen.findByTestId('coin-detail-sets');
      await user.click(screen.getByTestId('coin-detail-add-to-set'));
      return user;
    }

    it('lists each user set: containing sets are checked and inert, others available', async () => {
      await openMenuWithSets();

      const menu = screen.getByTestId('coin-detail-add-to-set-menu');
      expect(menu).toHaveAttribute('role', 'menu');
      const items = within(menu).getAllByTestId('coin-detail-add-to-set-item');
      expect(items.map((i) => i.getAttribute('data-set-id'))).toEqual(['set-a', 'set-b']);
      expect(items[0]).toHaveAttribute('aria-checked', 'true');
      expect(items[0]).toHaveAttribute('aria-disabled', 'true');
      expect(items[0]).toHaveTextContent('✓ Added');
      expect(items[1]).toHaveAttribute('aria-checked', 'false');
      expect(items[1]).toHaveTextContent('My Key Dates');
      expect(items[1]).not.toHaveAttribute('aria-disabled', 'true');
      expect(within(menu).getByTestId('coin-detail-add-to-set-new')).toHaveAttribute('href', '/sets/new');
    });

    it('clicking an available set calls useAddCoinsToSet().mutateAsync with the set and this coin', async () => {
      const user = await openMenuWithSets();

      await user.click(screen.getAllByTestId('coin-detail-add-to-set-item')[1]);

      expect(mutateAsyncMock).toHaveBeenCalledTimes(1);
      expect(mutateAsyncMock).toHaveBeenCalledWith({ setId: 'set-b', coinIds: ['coin-1'] });
    });

    it('does not call mutateAsync when clicking an already-added set', async () => {
      const user = await openMenuWithSets();

      await user.click(screen.getAllByTestId('coin-detail-add-to-set-item')[0]);

      expect(mutateAsyncMock).not.toHaveBeenCalled();
    });

    it('shows Added and announces success after the add resolves, keeping the menu open', async () => {
      const user = await openMenuWithSets();

      await user.click(screen.getAllByTestId('coin-detail-add-to-set-item')[1]);

      await waitFor(() => {
        expect(screen.getAllByTestId('coin-detail-add-to-set-item')[1]).toHaveAttribute('aria-checked', 'true');
      });
      expect(screen.getAllByTestId('coin-detail-add-to-set-item')[1]).toHaveTextContent('✓ Added');
      expect(screen.getByTestId('coin-detail-live')).toHaveTextContent('Type 2 added to My Key Dates.');
      expect(screen.getByTestId('coin-detail-add-to-set-menu')).toBeInTheDocument();
    });

    it('shows Adding… while the request is in flight', async () => {
      let resolveAdd: (value: unknown) => void = () => undefined;
      mutateAsyncMock.mockReturnValue(new Promise((resolve) => (resolveAdd = resolve)));
      const user = await openMenuWithSets();

      await user.click(screen.getAllByTestId('coin-detail-add-to-set-item')[1]);

      await waitFor(() => {
        expect(screen.getAllByTestId('coin-detail-add-to-set-item')[1]).toHaveTextContent('Adding…');
      });
      expect(screen.getAllByTestId('coin-detail-add-to-set-item')[1]).toHaveAttribute('aria-disabled', 'true');
      await act(async () => {
        resolveAdd([]);
      });
    });

    it('announces a failure and leaves the set available', async () => {
      mutateAsyncMock.mockRejectedValue(new Error('nope'));
      const user = await openMenuWithSets();

      await user.click(screen.getAllByTestId('coin-detail-add-to-set-item')[1]);

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-live')).toHaveTextContent('Couldn’t add Type 2 to My Key Dates.');
      });
      const item = screen.getAllByTestId('coin-detail-add-to-set-item')[1];
      expect(item).toHaveAttribute('aria-checked', 'false');
      expect(item).not.toHaveAttribute('aria-disabled', 'true');
    });
  });

  describe('run_20261019_205931 criterion 12: specs table', () => {
    it('always renders six rows in order with their labels', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const table = await screen.findByTestId('coin-detail-specs');
      const headers = within(table).getAllByRole('rowheader');
      expect(headers.map((h) => h.textContent)).toEqual([
        'Diameter',
        'Weight',
        'Thickness',
        'Material',
        'Mintage',
        'Mint mark',
      ]);
      expect(within(table).getAllByRole('row')).toHaveLength(6);
    });

    it('renders recorded values in mono and a missing mint mark as Not recorded', async () => {
      useCoinMock.mockReturnValue(
        queryResult({
          data: { ...COIN_NO_IMAGE, mintMark: '', weightG: 2.5, mintage: 1234567 } as never,
        }),
      );
      renderPage();

      await waitFor(() => {
        expect(screen.getByTestId('coin-detail-weight')).toHaveTextContent('2.5 g');
      });
      expect(screen.getByTestId('coin-detail-mintage')).toHaveTextContent('1,234,567');
      expect(screen.getByTestId('coin-detail-mintage').className).toContain('tabular-nums');
      expect(screen.getByTestId('coin-detail-mint-mark')).toHaveTextContent('Not recorded');
      expect(screen.getByTestId('coin-detail-mint-mark').className).toContain('italic');
    });

    it('shows the Wikipedia attribution under the table', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      const attribution = await screen.findByTestId('coin-detail-specs-attribution');
      expect(attribution).toHaveTextContent(/Wikipedia/);
      expect(within(attribution).getByRole('link')).toBeInTheDocument();
      const table = screen.getByTestId('coin-detail-specs');
      expect(table.compareDocumentPosition(attribution) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  describe('run_20261212_220243: the ownership panel and bar no longer hold a grade picker', () => {
    async function renderOwned(grade: CoinGrade | null) {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWithGrade(grade) as never }));
      const user = userEvent.setup();
      renderPage();
      await screen.findByTestId('coin-detail-ownership-panel');
      return user;
    }

    it('renders no picker in the panel or the bar when the coin is owned, graded or not', async () => {
      await renderOwned('XF');

      expect(
        within(screen.getByTestId('coin-detail-ownership-panel')).queryByTestId('coin-detail-grade-select'),
      ).not.toBeInTheDocument();
      expect(
        within(screen.getByTestId('coin-detail-mobile-bar')).queryByTestId('coin-detail-grade-select'),
      ).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-mobile-bar-grade-select')).not.toBeInTheDocument();
    });

    it('has no grade save alerts any more, whatever fails', async () => {
      await renderOwned('VF');

      expect(screen.queryByTestId('coin-detail-grade-error')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-mobile-bar-grade-error')).not.toBeInTheDocument();
    });

    it('keeps the bar to the toggle: owned state and one button', async () => {
      await renderOwned('VF');

      const bar = screen.getByTestId('coin-detail-mobile-bar');
      expect(within(bar).getAllByRole('button')).toHaveLength(1);
      expect(within(bar).queryByRole('combobox')).not.toBeInTheDocument();
    });

    it('un-owning from the panel calls only the ownership mutate, without a grade key', async () => {
      const user = await renderOwned('VF');

      await user.click(screen.getByTestId('coin-detail-owned-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
      expect(mutateMock.mock.calls[0][0]).not.toHaveProperty('grade');
      expect(saveAsyncMock).not.toHaveBeenCalled();
    });

    it('marking owned from the bar calls only the ownership mutate, without a grade key and never opens the form (R17)', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-mobile-bar-toggle'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: true });
      expect(mutateMock.mock.calls[0][0]).not.toHaveProperty('grade');
      expect(saveAsyncMock).not.toHaveBeenCalled();
      expect(screen.queryByTestId('coin-details-form')).not.toBeInTheDocument();
      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    });

    it('Try again after a failed ownership save still sends no grade', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWithGrade('AU') as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['coin-1']) }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
      expect(mutateMock.mock.calls[0][0]).not.toHaveProperty('grade');
      expect(saveAsyncMock).not.toHaveBeenCalled();
    });
  });

  describe('run_20261212_220243: the "Your coin" card is shown only when signed in, owned and loaded', () => {
    function owned(values: Partial<OwnershipItem> = {}) {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith(values) as never }));
    }

    it('shows the card, a region named "Your coin", when signed in and the coin is owned', async () => {
      owned();
      renderPage();

      const card = await screen.findByTestId('your-coin-card');
      expect(card.tagName).toBe('SECTION');
      expect(screen.getByRole('region', { name: 'Your coin' })).toBe(card);
    });

    it('shows no card when the coin is not owned', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      renderPage();

      await screen.findByTestId('coin-detail-ownership-panel');
      expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
    });

    it('shows no card for a signed-out visitor, and the layout keeps the login prompt', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      await screen.findByTestId('coin-detail-login-prompt');
      expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
    });

    it('shows no card while the collection is loading', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: undefined, isLoading: true }));
      renderPage();

      await screen.findByTestId('coin-detail-label');
      expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
    });

    it('shows no card when the collection can’t be loaded', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: undefined, isError: true }));
      renderPage();

      await screen.findByTestId('coin-detail-label');
      expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
    });

    it('shows no card while the coin itself is loading', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith() as never }));
      renderPage();

      await screen.findByTestId('coin-detail-loading');
      expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
    });

    it('sits after the heading and the ownership panel and before the sets and the specifications', async () => {
      owned({ quantity: 2 });
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      mockGapsSetAOnly();
      renderPage();

      const card = await screen.findByTestId('your-coin-card');
      const sets = await screen.findByTestId('coin-detail-sets');
      const label = screen.getByTestId('coin-detail-label');
      const panel = screen.getByTestId('coin-detail-ownership-panel');
      const specs = screen.getByTestId('coin-detail-specs');
      expect(label.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(panel.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(card.compareDocumentPosition(sets) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
      expect(card.compareDocumentPosition(specs) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });
  });

  describe('run_20261212_220243: what the card shows (R19)', () => {
    function renderOwnedWith(values: Partial<OwnershipItem> = {}) {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith(values) as never }));
      return renderPage();
    }

    it('shows the empty state with "Add details" when nothing is recorded and there is no grade', async () => {
      renderOwnedWith();

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-empty')).toBeInTheDocument();
      expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Add details');
      expect(screen.getByTestId('your-coin-owned-since')).toHaveTextContent('Owned since Apr 18, 2026');
    });

    it('shows Grade, Copies, Total paid and the full note with its line breaks', async () => {
      renderOwnedWith({
        grade: 'XF',
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'USD',
        note: 'Bought at the fair\nsecond line',
      });

      await screen.findByTestId('your-coin-card');
      expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
      expect(screen.getByTestId('your-coin-edit')).toHaveTextContent('Edit details');
      expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('XF');
      expect(screen.getByTestId('your-coin-copies')).toHaveTextContent('3');
      expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('$1,450.00');
      expect(screen.getByTestId('your-coin-note').textContent).toBe('Bought at the fair\nsecond line');
      expect(screen.getByTestId('your-coin-note').className).toContain('whitespace-pre-wrap');
    });

    it('uses the "best copy" and "all copies" labels at 2 or more copies, and the plain ones at 1', async () => {
      const { unmount } = renderOwnedWith({ quantity: 2, grade: 'F' });
      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-grade-label')).toHaveTextContent('Grade, best copy');
      expect(screen.getByTestId('your-coin-paid-label')).toHaveTextContent('Total paid, all copies');
      unmount();

      renderOwnedWith({ quantity: 1, grade: 'F' });
      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-grade-label')).toHaveTextContent(/^Grade$/);
      expect(screen.getByTestId('your-coin-paid-label')).toHaveTextContent(/^Total paid$/);
    });

    it('shows "Not set" for a missing grade and a missing price, and leaves the note block out', async () => {
      renderOwnedWith({ quantity: 2 });

      await screen.findByTestId('your-coin-card');
      expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
      expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('Not set');
      expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('Not set');
      expect(screen.queryByTestId('your-coin-note')).not.toBeInTheDocument();
    });

    it('shows a price of 0 as "$0.00", not as missing', async () => {
      renderOwnedWith({ pricePaid: '0.00', currency: 'USD' });

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-paid')).toHaveTextContent('$0.00');
      expect(screen.getByTestId('your-coin-paid')).not.toHaveTextContent('Not set');
      expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
    });

    it('a grade alone is not details: no empty state, the grade shows, copies read 1', async () => {
      renderOwnedWith({ grade: 'AU' });

      await screen.findByTestId('your-coin-card');
      expect(screen.queryByTestId('your-coin-empty')).not.toBeInTheDocument();
      expect(screen.getByTestId('your-coin-grade')).toHaveTextContent('AU');
      expect(screen.getByTestId('your-coin-copies')).toHaveTextContent('1');
    });

    it('works with an API that does not send the new fields yet (defaults fill in)', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: OWNED_COLLECTION as never }));
      renderPage();

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-empty')).toBeInTheDocument();
    });
  });

  describe('run_20261212_220243: editing and saving in the phone sheet (R10, R11, R14, R15)', () => {
    async function openSheet(values: Partial<OwnershipItem> = {}) {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith(values) as never }));
      const user = userEvent.setup();
      renderPage();
      await user.click(await screen.findByTestId('your-coin-edit'));
      return user;
    }

    it('opens a bottom sheet titled "Your {title}" with the form holding the stored values', async () => {
      await openSheet({ grade: 'VF', quantity: 3, pricePaid: '1450.00', currency: 'EUR', note: 'my note' });

      expect(screen.getByTestId('sheet')).toBeInTheDocument();
      expect(screen.getByTestId('coin-details-sheet-title')).toHaveTextContent('Your Type 2');
      expect(screen.getByTestId('coin-detail-grade-select')).toHaveValue('VF');
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('3');
      expect(screen.getByTestId('coin-details-amount')).toHaveValue('1,450.00');
      expect(screen.getByTestId('coin-details-currency')).toHaveValue('EUR');
      expect(screen.getByTestId('coin-details-note')).toHaveValue('my note');
    });

    it('sends only the changed field in one request, with the coin id', async () => {
      const user = await openSheet({ quantity: 3, note: 'keep' });
      const copies = screen.getByTestId('coin-details-copies');

      await user.clear(copies);
      await user.type(copies, '5');
      await user.click(screen.getByTestId('coin-details-save'));

      expect(saveAsyncMock).toHaveBeenCalledTimes(1);
      expect(saveAsyncMock).toHaveBeenCalledWith({ coinId: 'coin-1', patch: { quantity: 5 } });
    });

    it('a different edit sends a different patch (note, then grade and price together)', async () => {
      const user = await openSheet({ quantity: 2 });
      await user.type(screen.getByTestId('coin-details-note'), 'hello');
      await user.selectOptions(screen.getByTestId('coin-detail-grade-select'), 'AU');
      await user.type(screen.getByTestId('coin-details-amount'), '12,5');
      await user.selectOptions(screen.getByTestId('coin-details-currency'), 'GBP');

      await user.click(screen.getByTestId('coin-details-save'));

      expect(saveAsyncMock).toHaveBeenCalledTimes(1);
      expect(saveAsyncMock).toHaveBeenCalledWith({
        coinId: 'coin-1',
        patch: { grade: 'AU', pricePaid: '12.50', currency: 'GBP', note: 'hello' },
      });
    });

    it('Save with nothing changed closes the form without a request', async () => {
      const user = await openSheet({ quantity: 3 });

      await user.click(screen.getByTestId('coin-details-save'));

      expect(saveAsyncMock).not.toHaveBeenCalled();
      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
    });

    it('Save with an invalid field sends nothing, shows the error and moves focus to the first field with one', async () => {
      const user = await openSheet({ quantity: 3 });
      const copies = screen.getByTestId('coin-details-copies');
      await user.clear(copies);
      await user.type(copies, '0');
      await user.type(screen.getByTestId('coin-details-amount'), '1.450,005');

      await user.click(screen.getByTestId('coin-details-save'));

      expect(saveAsyncMock).not.toHaveBeenCalled();
      expect(screen.getByTestId('coin-details-copies-error')).toHaveTextContent('Enter a number from 1 to 9,999.');
      expect(screen.getByTestId('coin-details-amount-error')).toBeInTheDocument();
      expect(screen.getByTestId('coin-details-copies')).toHaveFocus();
      expect(screen.getByTestId('coin-details-copies')).toHaveAttribute('aria-invalid', 'true');
    });

    it('success closes the sheet, returns focus to "Edit details" and announces "Details saved for {title}."', async () => {
      const user = await openSheet({ quantity: 3 });
      const copies = screen.getByTestId('coin-details-copies');
      await user.clear(copies);
      await user.type(copies, '4');

      await user.click(screen.getByTestId('coin-details-save'));
      act(() => {
        lastSaveOptions().onSettled?.(null, { coinId: 'coin-1', patch: { quantity: 4 } });
      });

      await waitFor(() => {
        expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
      });
      await waitFor(() => {
        expect(screen.getByTestId('your-coin-edit')).toHaveFocus();
      });
      expect(screen.getByTestId('coin-detail-live')).toHaveTextContent('Details saved for Type 2.');
    });

    it('a failed save keeps the form open with the typed values, shows the alert and offers "Try again"', async () => {
      saveAsyncMock.mockRejectedValue(new Error('network'));
      const user = await openSheet({ quantity: 3 });
      const copies = screen.getByTestId('coin-details-copies');
      await user.clear(copies);
      await user.type(copies, '8');

      await user.click(screen.getByTestId('coin-details-save'));
      act(() => {
        lastSaveOptions().onSettled?.(new Error('network'), { coinId: 'coin-1', patch: { quantity: 8 } });
      });

      const failed = await screen.findByTestId('coin-details-failed');
      expect(failed).toHaveAttribute('role', 'alert');
      expect(failed).toHaveTextContent('Couldn’t save. Your changes are still here. Check your connection and try again.');
      expect(screen.getByTestId('sheet')).toBeInTheDocument();
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('8');
      expect(screen.getByTestId('coin-details-save')).toHaveTextContent('Try again');
      expect(screen.getByTestId('coin-detail-live')).not.toHaveTextContent('Details saved');
    });

    it('closing the sheet with changes asks "Discard your changes?"; Keep editing leaves the form as it was', async () => {
      const user = await openSheet({ quantity: 3 });
      const copies = screen.getByTestId('coin-details-copies');
      await user.clear(copies);
      await user.type(copies, '6');

      await user.click(screen.getByTestId('sheet-close'));

      expect(screen.getByTestId('coin-details-discard-panel')).toHaveTextContent('Discard your changes?');
      await user.click(screen.getByTestId('coin-details-discard-cancel'));
      expect(screen.queryByTestId('coin-details-discard-panel')).not.toBeInTheDocument();
      expect(screen.getByTestId('sheet')).toBeInTheDocument();
      expect(screen.getByTestId('coin-details-copies')).toHaveValue('6');
      expect(saveAsyncMock).not.toHaveBeenCalled();
    });

    it('Discard closes the sheet, drops the changes and sends nothing', async () => {
      const user = await openSheet({ quantity: 3 });
      const copies = screen.getByTestId('coin-details-copies');
      await user.clear(copies);
      await user.type(copies, '6');
      await user.click(screen.getByTestId('sheet-close'));

      await user.click(screen.getByTestId('coin-details-discard-confirm'));

      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
      expect(saveAsyncMock).not.toHaveBeenCalled();
      expect(screen.getByTestId('your-coin-copies')).toHaveTextContent('3');
    });

    it('closing the sheet without changes just closes it', async () => {
      const user = await openSheet({ quantity: 3 });

      await user.click(screen.getByTestId('sheet-close'));

      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-details-discard-panel')).not.toBeInTheDocument();
    });
  });

  describe('run_20261212_220243: editing in place on desktop (R15)', () => {
    afterEach(() => {
      Reflect.deleteProperty(window, 'matchMedia');
    });

    function stubDesktop() {
      Object.defineProperty(window, 'matchMedia', {
        configurable: true,
        writable: true,
        value: (query: string) => ({
          matches: query.includes('min-width: 900px'),
          media: query,
          onchange: null,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
          addListener: vi.fn(),
          removeListener: vi.fn(),
          dispatchEvent: vi.fn(),
        }),
      });
    }

    async function openInPlace() {
      stubDesktop();
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith({ quantity: 2, grade: 'F' }) as never }));
      const user = userEvent.setup();
      renderPage();
      await user.click(await screen.findByTestId('your-coin-edit'));
      return user;
    }

    it('turns the card itself into the form and moves focus to Grade, with no sheet', async () => {
      await openInPlace();

      const card = screen.getByTestId('your-coin-card');
      expect(within(card).getByTestId('coin-details-form')).toBeInTheDocument();
      expect(screen.queryByTestId('sheet')).not.toBeInTheDocument();
      expect(screen.getByTestId('coin-detail-grade-select')).toHaveFocus();
    });

    it('Cancel discards at once, with no dialog and no request', async () => {
      const user = await openInPlace();
      await user.type(screen.getByTestId('coin-details-note'), 'draft');

      await user.click(screen.getByTestId('coin-details-cancel'));

      expect(screen.queryByTestId('coin-details-form')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-details-discard-panel')).not.toBeInTheDocument();
      expect(saveAsyncMock).not.toHaveBeenCalled();
      expect(screen.getByTestId('your-coin-edit')).toBeInTheDocument();
    });

    it('Save sends the changed fields from the in-place form', async () => {
      const user = await openInPlace();
      await user.selectOptions(screen.getByTestId('coin-detail-grade-select'), 'UNC');

      await user.click(screen.getByTestId('coin-details-save'));

      expect(saveAsyncMock).toHaveBeenCalledWith({ coinId: 'coin-1', patch: { grade: 'UNC' } });
    });
  });

  describe('run_20261212_220243: while something is running (R16)', () => {
    function ownedPage() {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith({ quantity: 2 }) as never }));
    }

    it('disables Remove in the panel and the bar while a details save runs', async () => {
      ownedPage();
      useSaveCoinDetailsMock.mockReturnValue(saveResult({ isPending: true }));
      renderPage();

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('coin-detail-owned-toggle')).toBeDisabled();
      expect(screen.getByTestId('coin-detail-mobile-bar-toggle')).toBeDisabled();
    });

    it('leaves Remove enabled when no save runs', async () => {
      ownedPage();
      renderPage();

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('coin-detail-owned-toggle')).toBeEnabled();
      expect(screen.getByTestId('coin-detail-mobile-bar-toggle')).toBeEnabled();
    });

    it('disables Edit details while an ownership change runs', async () => {
      ownedPage();
      useSetOwnershipMock.mockReturnValue(ownershipResult({ isPending: true }));
      renderPage();

      await screen.findByTestId('your-coin-card');
      expect(screen.getByTestId('your-coin-edit')).toBeDisabled();
    });

    it('keeps the card, disabled, while a removal is pending and the item has left the cache, and drops it once the removal is done', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith({ quantity: 2 }) as never }));
      const user = userEvent.setup();
      const first = renderPage();
      await screen.findByTestId('your-coin-card');
      await user.click(screen.getByTestId('coin-detail-owned-toggle')); // asks first: quantity 2 is a detail
      await user.click(screen.getByTestId('remove-details-confirm'));
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
      first.unmount();

      // The optimistic removal: the cache no longer has the coin, the mutation is still running.
      // A fresh view starts without history, so the pending state is checked on the same mounted tree below.
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith({ quantity: 2 }) as never }));
      useSetOwnershipMock.mockReturnValue(ownershipResult({ isPending: true }));
      const second = renderPage();
      await screen.findByTestId('your-coin-card');
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      second.rerender(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <CoinDetailView coinId="coin-1" />
        </QueryClientProvider>,
      );

      expect(screen.getByTestId('your-coin-card')).toBeInTheDocument();
      expect(screen.getByTestId('your-coin-edit')).toBeDisabled();

      useSetOwnershipMock.mockReturnValue(ownershipResult({ isPending: false }));
      second.rerender(
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <CoinDetailView coinId="coin-1" />
        </QueryClientProvider>,
      );

      await waitFor(() => {
        expect(screen.queryByTestId('your-coin-card')).not.toBeInTheDocument();
      });
    });
  });

  describe('run_20261212_220243: confirm before removing a coin with details (R24)', () => {
    function ownedWithDetails(values: Partial<OwnershipItem> = { quantity: 2 }) {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith(values) as never }));
      return userEvent.setup();
    }

    it('the panel asks first, sends nothing until Remove is confirmed, and never shows the amount or the note', async () => {
      const user = ownedWithDetails({ quantity: 2, pricePaid: '1450.00', currency: 'USD', note: 'secret provenance' });
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      const panel = screen.getByTestId('remove-details-panel');
      expect(panel).toHaveTextContent('Remove Type 2?');
      expect(panel).toHaveTextContent('The copies, price and note you saved for this coin are deleted too.');
      expect(panel.textContent).not.toContain('secret provenance');
      expect(panel.textContent).not.toMatch(/1,?450/);
      expect(mutateMock).not.toHaveBeenCalled();

      await user.click(screen.getByTestId('remove-details-confirm'));

      expect(mutateMock).toHaveBeenCalledTimes(1);
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
    });

    it('Cancel changes nothing', async () => {
      const user = ownedWithDetails();
      renderPage();
      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      await user.click(screen.getByTestId('remove-details-cancel'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
      expect(screen.getByTestId('your-coin-card')).toBeInTheDocument();
    });

    it('the bar asks first too', async () => {
      const user = ownedWithDetails({ note: 'a note' });
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-mobile-bar-toggle'));

      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
      await user.click(screen.getByTestId('remove-details-confirm'));
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
    });

    it('"Try again" after a failed removal asks first too, from the panel and from the bar', async () => {
      const user = ownedWithDetails({ pricePaid: '0.00', currency: 'USD' });
      useSetOwnershipMock.mockReturnValue(ownershipResult({ failedCoinIds: new Set(['coin-1']) }));
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));
      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
      await user.click(screen.getByTestId('remove-details-cancel'));

      await user.click(screen.getByTestId('coin-detail-mobile-bar-toggle'));
      expect(screen.getByTestId('remove-details-panel')).toBeInTheDocument();
      expect(mutateMock).not.toHaveBeenCalled();
    });

    it('a coin with only a grade is removed in one tap, with no dialog', async () => {
      const user = ownedWithDetails({ grade: 'VF' });
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
    });

    it('a coin with nothing recorded is removed in one tap, with no dialog', async () => {
      const user = ownedWithDetails({});
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-mobile-bar-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: false });
    });

    it('marking a coin owned never asks', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: [] }));
      const user = userEvent.setup();
      renderPage();

      await user.click(await screen.findByTestId('coin-detail-owned-toggle'));

      expect(screen.queryByTestId('remove-details-panel')).not.toBeInTheDocument();
      expect(mutateMock).toHaveBeenCalledWith({ coinId: 'coin-1', owned: true });
    });
  });

  describe('run_20261212_220243: live region for details', () => {
    async function renderForLive() {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useCollectionMock.mockReturnValue(collectionResult({ data: ownedWith({ quantity: 2 }) as never }));
      renderPage();
      return screen.findByTestId('coin-detail-live');
    }

    it('passes an onSettled option to useSaveCoinDetails', async () => {
      await renderForLive();

      expect(typeof lastSaveOptions().onSettled).toBe('function');
    });

    it('announces "Details saved for {title}." after a successful save', async () => {
      const live = await renderForLive();
      expect(live).toHaveTextContent(/^$/);

      act(() => {
        lastSaveOptions().onSettled?.(null, { coinId: 'coin-1', patch: { quantity: 3 } });
      });

      expect(live).toHaveTextContent('Details saved for Type 2.');
    });

    it('announces nothing for a failed save (the form has its own alert)', async () => {
      const live = await renderForLive();

      act(() => {
        lastSaveOptions().onSettled?.(new Error('boom'), { coinId: 'coin-1', patch: { quantity: 3 } });
      });

      expect(live).toHaveTextContent(/^$/);
    });

    it('does not use the old grade messages', async () => {
      const live = await renderForLive();

      act(() => {
        lastSaveOptions().onSettled?.(null, { coinId: 'coin-1', patch: { grade: 'XF' } });
      });

      expect(live).not.toHaveTextContent('Grade saved');
      expect(live).toHaveTextContent('Details saved for Type 2.');
    });
  });

  describe('run_20261127_133045: coin id prop and server initial coin', () => {
    it('asks useCoin for the coin id it was given', () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-77');

      expect(useCoinMock.mock.calls[0][0]).toBe('coin-77');
      expect(useCoinMock.mock.calls.at(-1)?.[0]).toBe('coin-77');
    });

    it('renders the coin page shell on the first render (no params wait)', () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage();

      expect(screen.getByTestId('coin-detail-page')).toBeInTheDocument();
      expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument();
    });

    it('passes the server coin to useCoin as initialData', () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', { initialCoin: COIN_NO_IMAGE });

      expect(useCoinMock.mock.calls.at(-1)?.[1]).toEqual({ initialData: COIN_NO_IMAGE });
    });

    it('passes no options to useCoin without a server coin', () => {
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage();

      expect(useCoinMock.mock.calls.at(-1)?.[1]).toBeUndefined();
    });
  });

  describe('run_20261127_133045 criterion 2: checklists that contain the coin', () => {
    const CHECKLISTS: CoinChecklistLink[] = [
      { id: 'list-a', name: 'Lincoln Wheat Cents' },
      { id: 'list-b', name: 'Key Dates' },
    ];

    it('renders one link per checklist, in order, with the checklist name and the canonical set URL', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', { checklists: CHECKLISTS });

      const section = await screen.findByTestId('coin-detail-checklists');
      expect(within(section).getByRole('heading', { name: 'In checklists' })).toBeInTheDocument();
      expect(within(section).getByTestId('coin-detail-checklists-list')).toBeInTheDocument();
      expect(within(section).getAllByTestId('coin-detail-checklist-item')).toHaveLength(2);
      const links = within(section).getAllByTestId('coin-detail-checklist-link');
      expect(links.map((l) => l.getAttribute('href'))).toEqual(['/sets/canonical/list-a', '/sets/canonical/list-b']);
      expect(links.map((l) => l.textContent)).toEqual(['Lincoln Wheat Cents', 'Key Dates']);
    });

    it('follows the checklists it is given (another list, another links)', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', { checklists: [{ id: 'list-z', name: 'Morgan Dollars' }] });

      const links = await screen.findAllByTestId('coin-detail-checklist-link');
      expect(links).toHaveLength(1);
      expect(links[0]).toHaveAttribute('href', '/sets/canonical/list-z');
      expect(links[0]).toHaveTextContent('Morgan Dollars');
    });

    it('sits after the specifications table', async () => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', { checklists: CHECKLISTS });

      const section = await screen.findByTestId('coin-detail-checklists');
      const specs = screen.getByTestId('coin-detail-specs');
      expect(specs.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    });

    it('is the same for a signed-in visitor (it does not depend on the token)', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', { checklists: CHECKLISTS });

      await screen.findByTestId('coin-detail-ownership-panel');
      const links = screen.getAllByTestId('coin-detail-checklist-link');
      expect(links.map((l) => l.getAttribute('href'))).toEqual(['/sets/canonical/list-a', '/sets/canonical/list-b']);
    });

    it('is separate from the signed-in "In your sets" section', async () => {
      signIn();
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      useUserSetsMock.mockReturnValue(userSetsResult({ data: USER_SETS as never }));
      mockGapsSetAOnly();
      renderPage('coin-1', { checklists: CHECKLISTS });

      const sets = await screen.findByTestId('coin-detail-sets');
      const checklists = screen.getByTestId('coin-detail-checklists');
      expect(sets).not.toContainElement(checklists);
      expect(checklists).not.toContainElement(sets);
      expect(within(sets).getAllByTestId('coin-detail-set-link').map((l) => l.getAttribute('href'))).toEqual([
        '/sets/set-a',
      ]);
    });

    it.each([
      ['an empty list', { checklists: [] }],
      ['no list', {}],
    ])('renders no section, heading or links with %s', async (_label, extra) => {
      useCoinMock.mockReturnValue(queryResult({ data: COIN_NO_IMAGE as never }));
      renderPage('coin-1', extra);

      await screen.findByTestId('coin-detail-label');
      expect(screen.queryByTestId('coin-detail-checklists')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-detail-checklist-link')).not.toBeInTheDocument();
      expect(screen.queryByText('In checklists')).not.toBeInTheDocument();
    });

    it('does not render the section while the coin is still loading', async () => {
      useCoinMock.mockReturnValue(queryResult({ isLoading: true }));
      renderPage('coin-1', { checklists: CHECKLISTS });

      await screen.findByTestId('coin-detail-loading');
      expect(screen.queryByTestId('coin-detail-checklists')).not.toBeInTheDocument();
    });
  });
});
