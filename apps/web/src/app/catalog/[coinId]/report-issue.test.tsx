/**
 * Tests for: CoinDetailView, the data-report additions (links, card, drawer opening)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: coin page and § Interface Contract →
 *                  Component: CoinDetailView, CoinPlate, ReportIssueLink, YourReportsCard
 * Covers criteria: #7, #8, #9, #15 (from prd.md), R11 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * New file: the existing coin page tests are not modified. It mocks the same modules as page.test.tsx (the coin
 * query, the collection and set hooks, the stored token) and, for the new feature, only the API wrapper module
 * `@/lib/data-reports-api` (no network), so the real `useMyDataReports` hook, the real card and the real drawer run.
 * The signed-in state is the mocked stored token, read after mount like the page does.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { CatalogCoin, MyDataReport } from '@coin-collector/shared';
import { CoinDetailView } from '@/components/catalog/coin-detail-view';
import { getStoredToken } from '@/lib/auth-token';
import { getMyDataReports } from '@/lib/data-reports-api';
import { useCoin } from '@/lib/hooks/use-catalog';
import { useCollection, useSaveCoinDetails, useSetOwnership } from '@/lib/hooks/use-collection';
import { useAddCoinsToSet, useUserSets } from '@/lib/hooks/use-user-sets';
import { getSetGaps } from '@/lib/user-sets-api';

vi.mock('@/lib/hooks/use-catalog', () => ({ useCoin: vi.fn() }));
vi.mock('@/lib/hooks/use-collection', () => ({
  useCollection: vi.fn(),
  useSetOwnership: vi.fn(),
  useSaveCoinDetails: vi.fn(),
}));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useUserSets: vi.fn(), useAddCoinsToSet: vi.fn() }));
vi.mock('@/lib/user-sets-api', () => ({ getSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn(), getFirstTouchChannel: vi.fn(() => 'direct') }));
vi.mock('@/lib/data-reports-api', () => ({
  createDataReport: vi.fn(),
  getMyDataReports: vi.fn(),
  getAdminDataReports: vi.fn(),
  getAdminDataReportsOpenCount: vi.fn(),
  resolveDataReport: vi.fn(),
}));

const useCoinMock = vi.mocked(useCoin);
const useCollectionMock = vi.mocked(useCollection);
const useSetOwnershipMock = vi.mocked(useSetOwnership);
const useSaveCoinDetailsMock = vi.mocked(useSaveCoinDetails);
const useUserSetsMock = vi.mocked(useUserSets);
const useAddCoinsToSetMock = vi.mocked(useAddCoinsToSet);
const getSetGapsMock = vi.mocked(getSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);
const getMyDataReportsMock = vi.mocked(getMyDataReports);

const COIN: CatalogCoin = {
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
  diameterMm: 19.05,
  weightG: 3.11,
  thicknessMm: 1.55,
  material: 'Bronze',
  mintage: 484000,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date('2026-01-01T00:00:00Z'),
  updatedAt: new Date('2026-01-01T00:00:00Z'),
};

const NO_PHOTO_COIN: CatalogCoin = { ...COIN, obverseImageUrl: null, obverseImageSource: null, obverseImageLicense: null };

function report(overrides: Partial<MyDataReport> = {}): MyDataReport {
  return {
    id: 'report-1',
    coinId: 'coin-1',
    coin: { id: 'coin-1', country: 'USA', denomination: '1 Cent', year: 1984, mintMark: 'D', variety: 'Type 2', name: 'Lincoln Memorial Cent' },
    category: 'mintage',
    suggestedValue: '500000',
    shownValue: '484000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    ...overrides,
  };
}

const dayAgo = () => new Date(Date.now() - 86_400_000);

function renderView(options: { checklists?: { id: string; name: string }[] } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <CoinDetailView coinId="coin-1" checklists={options.checklists} />
    </QueryClientProvider>,
  );
}

function showCoin(coin: CatalogCoin) {
  useCoinMock.mockReturnValue({ data: coin, isLoading: false, isError: false } as ReturnType<typeof useCoin>);
}

function signIn() {
  getStoredTokenMock.mockReturnValue('tok-abc');
}

const LINK = 'coin-detail-report-link';
const PHOTO_LINK = 'coin-detail-report-photo-link';

beforeEach(() => {
  for (const mock of [
    useCoinMock,
    useCollectionMock,
    useSetOwnershipMock,
    useSaveCoinDetailsMock,
    useUserSetsMock,
    useAddCoinsToSetMock,
    getSetGapsMock,
    getStoredTokenMock,
    getMyDataReportsMock,
  ]) {
    mock.mockReset();
  }
  getStoredTokenMock.mockReturnValue(null);
  useCollectionMock.mockReturnValue({ data: [], isLoading: false, isError: false } as unknown as ReturnType<typeof useCollection>);
  useSetOwnershipMock.mockReturnValue({
    mutate: vi.fn(),
    isPending: false,
    failedCoinIds: new Set<string>(),
  } as unknown as ReturnType<typeof useSetOwnership>);
  useSaveCoinDetailsMock.mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as unknown as ReturnType<typeof useSaveCoinDetails>);
  useUserSetsMock.mockReturnValue({ data: [], isLoading: false, isError: false } as unknown as ReturnType<typeof useUserSets>);
  useAddCoinsToSetMock.mockReturnValue({ mutateAsync: vi.fn(), isPending: false } as unknown as ReturnType<typeof useAddCoinsToSet>);
  getSetGapsMock.mockResolvedValue({
    setId: '',
    ownedCount: 0,
    totalCount: 0,
    completionPercent: 0,
    minGrade: null,
    slots: [],
  });
  getMyDataReportsMock.mockResolvedValue([]);
  showCoin(COIN);
});

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.style.overflow = '';
});

describe('the links (criterion #7)', () => {
  it('shows both as /login links for a signed-out visitor, with no reports request, card or drawer', async () => {
    renderView();

    await waitFor(() => expect(screen.getByTestId(LINK)).toBeInTheDocument());
    expect(screen.getByTestId(LINK)).toHaveAttribute('href', '/login');
    expect(screen.getByTestId(PHOTO_LINK)).toHaveAttribute('href', '/login');
    expect(getMyDataReportsMock).not.toHaveBeenCalled();
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument();
  });

  it('puts the data link at the end of the Specifications section, after the attribution line', () => {
    renderView();

    const link = screen.getByTestId(LINK);
    const attribution = screen.getByTestId('coin-detail-specs-attribution');
    const section = screen.getByTestId('coin-detail-specs').closest('section');
    expect(section).not.toBeNull();
    expect(section).toContainElement(link);
    expect(attribution.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(link).toHaveTextContent('Report a data issue');
  });

  it('puts the photo link at the end of the photo caption after " · "', () => {
    renderView();

    const caption = screen.getByTestId('coin-detail-attribution');
    const link = screen.getByTestId(PHOTO_LINK);
    expect(caption).toContainElement(link);
    expect(link).toHaveTextContent('Report a photo issue');
    expect(caption.textContent?.endsWith(' · Report a photo issue')).toBe(true);
    expect(caption.textContent).toContain('Wikimedia Commons');
  });

  it('leaves the photo link out when the caption says there is no photo of this side', () => {
    showCoin(NO_PHOTO_COIN);
    renderView();

    expect(screen.getByTestId('coin-detail-no-photo')).toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-attribution')).not.toBeInTheDocument();
    expect(screen.queryByTestId(PHOTO_LINK)).not.toBeInTheDocument();
    expect(screen.getByTestId('coin-detail-no-photo')).not.toHaveTextContent('Report a photo issue');
    expect(screen.getByTestId(LINK)).toBeInTheDocument();
  });

  it.each(['pending', 'rejected'] as const)('shows nothing of the feature on a %s coin, even signed in', async (status) => {
    signIn();
    showCoin({ ...COIN, status });
    getMyDataReportsMock.mockResolvedValue([report()]);

    renderView();

    await waitFor(() => expect(screen.getByTestId('coin-detail-label')).toBeInTheDocument());
    expect(screen.queryByTestId(LINK)).not.toBeInTheDocument();
    expect(screen.queryByTestId(PHOTO_LINK)).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument();
    expect(getMyDataReportsMock).not.toHaveBeenCalled();
  });

  it('shows no link while the coin is loading or failed to load', () => {
    useCoinMock.mockReturnValue({ data: undefined, isLoading: true, isError: false } as ReturnType<typeof useCoin>);
    const { unmount } = renderView();
    expect(screen.queryByTestId(LINK)).not.toBeInTheDocument();
    unmount();

    useCoinMock.mockReturnValue({ data: undefined, isLoading: false, isError: true } as ReturnType<typeof useCoin>);
    renderView();
    expect(screen.queryByTestId(LINK)).not.toBeInTheDocument();
  });
});

describe('opening the drawer (criteria #8, #9)', () => {
  it('fetches the reports of this coin once the visitor is known to be signed in', async () => {
    signIn();

    renderView();

    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalledWith('coin-1'));
  });

  it('a signed-in click on the data link opens the drawer with no category chosen, and does not navigate', async () => {
    const user = userEvent.setup();
    signIn();
    renderView();

    await user.click(screen.getByTestId(LINK));

    expect(await screen.findByTestId('report-form')).toBeInTheDocument();
    expect(screen.getByRole('dialog', { name: 'Report a data issue' })).toBeInTheDocument();
    expect(screen.getByTestId('report-category-radio-photo')).not.toBeChecked();
    expect(screen.getByTestId('report-category-radio-mintage')).not.toBeChecked();
  });

  it('a signed-in click on the photo link opens the drawer with "Wrong photo or wrong side" chosen', async () => {
    const user = userEvent.setup();
    signIn();
    renderView();

    await user.click(screen.getByTestId(PHOTO_LINK));

    expect(await screen.findByTestId('report-form')).toBeInTheDocument();
    expect(screen.getByTestId('report-category-radio-photo')).toBeChecked();
  });

  it('shows the skeleton while the user reports load, then the form', async () => {
    const user = userEvent.setup();
    signIn();
    let release: (reports: MyDataReport[]) => void = () => {};
    getMyDataReportsMock.mockReturnValue(
      new Promise<MyDataReport[]>((resolve) => {
        release = resolve;
      }),
    );
    renderView();

    await user.click(screen.getByTestId(LINK));

    expect(await screen.findByTestId('report-drawer-skeleton')).toBeInTheDocument();
    release([]);
    expect(await screen.findByTestId('report-form')).toBeInTheDocument();
  });

  it('opens the form when the reports fail to load', async () => {
    const user = userEvent.setup();
    signIn();
    getMyDataReportsMock.mockRejectedValue(new Error('network'));
    renderView();

    await user.click(screen.getByTestId(LINK));

    expect(await screen.findByTestId('report-form')).toBeInTheDocument();
  });

  it('opens on the already-reported view when the user has an open report on this coin', async () => {
    const user = userEvent.setup();
    signIn();
    getMyDataReportsMock.mockResolvedValue([report({ category: 'mintage' })]);
    renderView();
    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalled());

    await user.click(screen.getByTestId(LINK));

    expect(await screen.findByTestId('report-existing')).toBeInTheDocument();
    expect(screen.getByTestId('report-drawer')).toHaveAttribute('data-view', 'existing');
  });

  it('a signed-out click does not open anything (it follows the /login link)', async () => {
    renderView();
    document.addEventListener('click', (event) => event.preventDefault(), { once: true });

    await userEvent.setup().click(screen.getByTestId(LINK));

    expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument();
  });

  it('returns focus to the link that opened it when the drawer closes', async () => {
    const user = userEvent.setup();
    signIn();
    renderView();
    const link = screen.getByTestId(LINK);
    await user.click(link);
    await screen.findByTestId('report-form');

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId(LINK)).toHaveFocus());
  });

  it('returns focus to the photo link when it was the opener', async () => {
    const user = userEvent.setup();
    signIn();
    renderView();
    await user.click(screen.getByTestId(PHOTO_LINK));
    await screen.findByTestId('report-form');

    await user.keyboard('{Escape}');

    await waitFor(() => expect(screen.queryByTestId('report-drawer')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByTestId(PHOTO_LINK)).toHaveFocus());
  });
});

describe('the "Your reports on this coin" card (criterion #15)', () => {
  it('appears for a signed-in user with a report, between the Specifications section and "In checklists"', async () => {
    signIn();
    getMyDataReportsMock.mockResolvedValue([
      report({ id: 'a', status: 'fixed', resolvedAt: dayAgo(), reply: 'Corrected in fixtures' }),
    ]);

    renderView({ checklists: [{ id: 'set-1', name: 'Lincoln Memorial Cents' }] });

    const card = await screen.findByTestId('coin-detail-reports-card');
    const specs = screen.getByTestId('coin-detail-specs');
    const checklists = screen.getByTestId('coin-detail-checklists');
    expect(specs.compareDocumentPosition(card) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(card.compareDocumentPosition(checklists) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(card).getByTestId('coin-detail-reports-reply')).toHaveTextContent('“Corrected in fixtures”');
    expect(within(card).getByTestId('coin-detail-reports-fixed-hint')).toBeInTheDocument();
  });

  it('shows one block per qualifying report, open or resolved in the last 30 days, and hides older ones', async () => {
    signIn();
    getMyDataReportsMock.mockResolvedValue([
      report({ id: 'open', category: 'year' }),
      report({ id: 'recent', category: 'mintage', status: 'wont_fix', resolvedAt: dayAgo() }),
      report({ id: 'stale', category: 'photo', status: 'fixed', resolvedAt: new Date(Date.now() - 45 * 86_400_000) }),
    ]);

    renderView();

    await screen.findByTestId('coin-detail-reports-card');
    const labels = screen.getAllByTestId('coin-detail-reports-item-label').map((el) => el.textContent);
    expect(labels).toHaveLength(2);
    expect(labels).toContain('Your report: Year');
    expect(labels).toContain('Your report: Mintage');
    expect(labels).not.toContain('Your report: Wrong photo or wrong side');
  });

  it('is not shown for a signed-out visitor', async () => {
    getMyDataReportsMock.mockResolvedValue([report()]);

    renderView();

    await waitFor(() => expect(screen.getByTestId(LINK)).toBeInTheDocument());
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
  });

  it('is not shown while the reports load, when they fail, or when none qualifies', async () => {
    signIn();
    getMyDataReportsMock.mockReturnValue(new Promise<MyDataReport[]>(() => {}));
    const loading = renderView();
    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalled());
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    loading.unmount();

    getMyDataReportsMock.mockReset();
    getMyDataReportsMock.mockRejectedValue(new Error('network'));
    const failed = renderView();
    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalled());
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    failed.unmount();

    getMyDataReportsMock.mockReset();
    getMyDataReportsMock.mockResolvedValue([report({ status: 'fixed', resolvedAt: new Date(Date.now() - 60 * 86_400_000) })]);
    renderView();
    await waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalled());
    await waitFor(() => expect(screen.getByTestId(LINK)).toBeInTheDocument());
    expect(screen.queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
  });
});
