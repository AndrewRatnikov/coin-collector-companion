/**
 * Tests for: CanonicalSetDetailView, signed-in progress, marks, grade chips and clone label
 * Contract source: runs/run_20261109_220451/plan.md § Interface Contract → Page: CanonicalSetDetailPage
 *                   runs/run_20261127_120807/plan.md § Approach §8 (render the view, not the async server page)
 * Covers criteria: #3, #4, #5, #6, #7, #8, #9, #11, #12 (from run_20261109_220451's prd.md)
 *
 * Mock setup mirrors page.test.tsx (no QueryClientProvider, so the gaps hook is mocked). Signed in/out
 * comes from the mocked getStoredToken, read in an effect, so assertions use waitFor / findBy.
 * run_20261127_120807: only the import and the renderPage helper change (the page is now a server component).
 * run_20270101_192626: the text rows became read-only album cards. Owned/missing is the card's data-state and
 * status text, the grade is coin-card-grade, and each year header counts what is owned.
 *
 * CONTRACT_GAPS: none
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import { CanonicalSetDetailView } from '@/components/sets/canonical-set-detail-view';
import { useCanonicalSet } from '@/lib/hooks/use-canonical-sets';
import { useCanonicalSetGaps } from '@/lib/hooks/use-user-sets';
import { getStoredToken } from '@/lib/auth-token';

vi.mock('@/lib/hooks/use-canonical-sets', () => ({
  useCanonicalSet: vi.fn(),
}));

vi.mock('@/lib/hooks/use-user-sets', () => ({
  useCanonicalSetGaps: vi.fn(),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
}));

const useCanonicalSetMock = vi.mocked(useCanonicalSet);
const useCanonicalSetGapsMock = vi.mocked(useCanonicalSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);

function setResult(overrides: Partial<ReturnType<typeof useCanonicalSet>> = {}) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as ReturnType<typeof useCanonicalSet>;
}

function gapsResult(overrides: Partial<ReturnType<typeof useCanonicalSetGaps>> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    isSuccess: false,
    ...overrides,
  } as ReturnType<typeof useCanonicalSetGaps>;
}

function renderPage(id = 'set-1') {
  return render(<CanonicalSetDetailView id={id} />);
}

function makeCoin(id: string, year: number) {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: '',
    variety: '',
    name: 'Lincoln Wheat Cent',
    isKeyDate: false,
    ...NO_COIN_PHOTOS,
    material: null,
  };
}

const COIN_1 = makeCoin('coin-1', 1909);
const COIN_2 = makeCoin('coin-2', 1910);
const COIN_3 = makeCoin('coin-3', 1911);

// Positions: coin-1, coin-2, coin-3
const DETAIL = {
  id: 'set-1',
  name: 'Lincoln Wheat Cents',
  description: 'Every wheat cent year',
  source: 'seed-template',
  templateVersion: 'v1',
  coins: [
    { id: 'usc-1', position: 0, coin: COIN_1 },
    { id: 'usc-2', position: 1, coin: COIN_2 },
    { id: 'usc-3', position: 2, coin: COIN_3 },
  ],
};

const EMPTY_DETAIL = { ...DETAIL, coins: [] };

// coin-1 owned with grade VF, coin-2 missing, coin-3 owned without a grade
const GAPS = {
  setId: 'set-1',
  ownedCount: 2,
  totalCount: 3,
  completionPercent: 67,
  minGrade: null,
  slots: [
    { id: 'usc-1', position: 0, coin: COIN_1, owned: true, grade: 'VF' },
    { id: 'usc-2', position: 1, coin: COIN_2, owned: false, grade: null },
    { id: 'usc-3', position: 2, coin: COIN_3, owned: true, grade: null },
  ],
};

const NONE_OWNED_GAPS = {
  ...GAPS,
  ownedCount: 0,
  completionPercent: 0,
  slots: GAPS.slots.map((slot) => ({ ...slot, owned: false, grade: null })),
};

function signIn() {
  getStoredTokenMock.mockReturnValue('tok-abc');
}

const items = () => within(screen.getByTestId('canonical-set-album')).getAllByTestId('set-album-item');
const cardStates = () => items().map((item) => within(item).getByTestId('coin-card').getAttribute('data-state'));
const summaries = () => screen.queryAllByTestId('set-year-group-summary').map((el) => el.textContent);

describe('CanonicalSetDetailView: your own progress', () => {
  beforeEach(() => {
    useCanonicalSetMock.mockReset();
    useCanonicalSetGapsMock.mockReset();
    getStoredTokenMock.mockReset();
    getStoredTokenMock.mockReturnValue(null);
    useCanonicalSetMock.mockReturnValue(setResult({ data: DETAIL as never }));
    useCanonicalSetGapsMock.mockReturnValue(gapsResult());
  });

  describe('criterion 3: signed out', () => {
    it('shows no progress block, no marks, no chips and no skeleton, even if the hook returned data', async () => {
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findAllByTestId('coin-card');
      expect(screen.queryByTestId('canonical-set-detail-progress')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-detail-progress-loading')).not.toBeInTheDocument();
      expect(cardStates()).toEqual(['visitor', 'visitor', 'visitor']);
      expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-card-check')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-card-grade')).not.toBeInTheDocument();
      expect(summaries()).toEqual([]);
      expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    });

    it('asks for no gaps (the hook is only ever called with enabled: false)', async () => {
      renderPage('set-1');

      await screen.findAllByTestId('coin-card');
      expect(useCanonicalSetGapsMock).toHaveBeenCalledWith('set-1', { enabled: false });
      const enabledCalls = useCanonicalSetGapsMock.mock.calls.filter(([, options]) => options?.enabled === true);
      expect(enabledCalls).toHaveLength(0);
    });

    it('has no clone CTA at all (the page is unchanged for visitors)', async () => {
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findAllByTestId('coin-card');
      expect(screen.queryByTestId('canonical-set-clone-cta')).not.toBeInTheDocument();
    });
  });

  describe('criterion 2/4: signed in, the progress block', () => {
    it('enables the gaps hook for the set id once signed in', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await waitFor(() => {
        expect(useCanonicalSetGapsMock).toHaveBeenCalledWith('set-1', { enabled: true });
      });
    });

    it('shows "You own X of Y", the percent and the progress bar from the gaps response', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      const owned = await screen.findByTestId('canonical-set-detail-owned-count');
      expect(owned.textContent).toBe('You own 2 of 3');
      expect(screen.getByTestId('canonical-set-detail-completion')).toHaveTextContent('67%');
      expect(screen.getByRole('progressbar', { name: 'Set completion' })).toHaveAttribute('aria-valuenow', '67');
    });

    it('shows other numbers for another response (derived, not hardcoded)', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: NONE_OWNED_GAPS as never, isSuccess: true }));
      renderPage('set-1');

      const owned = await screen.findByTestId('canonical-set-detail-owned-count');
      expect(owned.textContent).toBe('You own 0 of 3');
      expect(screen.getByTestId('canonical-set-detail-completion')).toHaveTextContent('0%');
      expect(screen.getByRole('progressbar', { name: 'Set completion' })).toHaveAttribute('aria-valuenow', '0');
    });

    it('keeps the title and description on the page next to the progress block', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(screen.getByTestId('canonical-set-detail-name')).toHaveTextContent('Lincoln Wheat Cents');
      expect(screen.getByTestId('canonical-set-detail-description')).toHaveTextContent('Every wheat cent year');
    });

    it('counts what is owned in each year header', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(summaries()).toEqual(['1 of 1 owned', '0 of 1 owned', '1 of 1 owned']);
    });
  });

  describe('criterion 5: no upgrade count and no upgrade state', () => {
    it('renders no upgrade count, badge or upgrade text', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(screen.queryByTestId('set-editor-upgrade-count')).not.toBeInTheDocument();
      expect(screen.queryByTestId('upgrade-badge')).not.toBeInTheDocument();
      expect(screen.queryByText(/upgrade/i)).not.toBeInTheDocument();
    });
  });

  describe('criterion 6: loading', () => {
    it('shows the progress skeleton instead of the block while gaps load, with visitor-look cards', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ isLoading: true }));
      renderPage('set-1');

      const loading = await screen.findByTestId('canonical-set-detail-progress-loading');
      expect(within(loading).getAllByTestId('skeleton').length).toBeGreaterThanOrEqual(1);
      expect(screen.queryByTestId('canonical-set-detail-progress')).not.toBeInTheDocument();
      expect(cardStates()).toEqual(['visitor', 'visitor', 'visitor']);
      expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
      expect(summaries()).toEqual([]);
    });

    it('keeps the old clone label while loading', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ isLoading: true }));
      renderPage('set-1');

      const cta = await screen.findByTestId('canonical-set-clone-cta');
      expect(cta).toHaveTextContent(/^Start this checklist$/);
    });
  });

  describe('criterion 7: error', () => {
    it('renders the page as today: no progress, no skeleton, no marks, no banner', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ isError: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-clone-cta');
      expect(cardStates()).toEqual(['visitor', 'visitor', 'visitor']);
      expect(summaries()).toEqual([]);
      expect(screen.queryByTestId('canonical-set-detail-progress')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-detail-progress-loading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-detail-error')).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('keeps the old clone label', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ isError: true }));
      renderPage('set-1');

      expect(await screen.findByTestId('canonical-set-clone-cta')).toHaveTextContent(/^Start this checklist$/);
    });
  });

  describe('criterion 8: a set with 0 coins', () => {
    it('hides the progress block, even when gaps report a total of 0', async () => {
      signIn();
      useCanonicalSetMock.mockReturnValue(setResult({ data: EMPTY_DETAIL as never }));
      useCanonicalSetGapsMock.mockReturnValue(
        gapsResult({
          data: { ...GAPS, ownedCount: 0, totalCount: 0, completionPercent: 0, slots: [] } as never,
          isSuccess: true,
        }),
      );
      renderPage('set-1');

      await screen.findByTestId('canonical-set-clone-cta');
      expect(screen.queryByTestId('canonical-set-detail-progress')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-album')).not.toBeInTheDocument();
    });

    it('shows no skeleton either while gaps load', async () => {
      signIn();
      useCanonicalSetMock.mockReturnValue(setResult({ data: EMPTY_DETAIL as never }));
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ isLoading: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-clone-cta');
      expect(screen.queryByTestId('canonical-set-detail-progress-loading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('canonical-set-detail-progress')).not.toBeInTheDocument();
    });

    it('keeps the old clone label', async () => {
      signIn();
      useCanonicalSetMock.mockReturnValue(setResult({ data: EMPTY_DETAIL as never }));
      useCanonicalSetGapsMock.mockReturnValue(
        gapsResult({
          data: { ...GAPS, ownedCount: 0, totalCount: 0, completionPercent: 0, slots: [] } as never,
          isSuccess: true,
        }),
      );
      renderPage('set-1');

      expect(await screen.findByTestId('canonical-set-clone-cta')).toHaveTextContent(/^Start this checklist$/);
    });
  });

  describe('criterion 9: marks and grade chips', () => {
    it('marks every coin owned or missing, with text, outside the coin link', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(items()).toHaveLength(3);
      expect(cardStates()).toEqual(['owned', 'missing', 'owned']);

      const statuses = items().map((item) => within(item).getByTestId('coin-card-status'));
      expect(statuses[0]).toHaveTextContent('In collection');
      expect(statuses[1]).toHaveTextContent('Missing');
      expect(statuses[2]).toHaveTextContent('In collection');

      items().forEach((item, index) => {
        expect(within(item).getByTestId('coin-card-link').contains(statuses[index])).toBe(false);
        expect(within(item).getByTestId('coin-card-check')).toHaveAttribute('aria-hidden', 'true');
      });
    });

    it('shows the grade chip only on an owned coin that has a grade', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      const chip = within(items()[0]).getByTestId('coin-card-grade');
      expect(chip).toHaveTextContent(/^VF$/);
      expect(within(items()[0]).getByTestId('coin-card-link').contains(chip)).toBe(false);
      expect(within(items()[1]).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
      expect(within(items()[2]).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
      expect(screen.getAllByTestId('coin-card-grade')).toHaveLength(1);
    });

    it('shows no chip on a missing coin even if the slot carries a grade', async () => {
      signIn();
      const odd = {
        ...GAPS,
        slots: GAPS.slots.map((slot) => (slot.id === 'usc-2' ? { ...slot, grade: 'F' } : slot)),
      };
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: odd as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(within(items()[1]).queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    });

    it('marks every card missing, with no chips, when nothing is owned', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: NONE_OWNED_GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(cardStates()).toEqual(['missing', 'missing', 'missing']);
      expect(screen.queryByTestId('coin-card-grade')).not.toBeInTheDocument();
    });
  });

  describe('criterion 11: clone label', () => {
    it('says how many coins are already owned when at least one is', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(
        gapsResult({
          data: { ...GAPS, ownedCount: 1, totalCount: 2, completionPercent: 50 } as never,
          isSuccess: true,
        }),
      );
      renderPage('set-1');

      const cta = await screen.findByTestId('canonical-set-clone-cta');
      await waitFor(() => {
        expect(cta).toHaveTextContent('Start this checklist · 1 of 2 already owned');
      });
      expect(cta.getAttribute('href')).toBe('/sets/new?cloneFrom=canonical&cloneFromId=set-1');
    });

    it('uses the numbers of the response (another fixture, another label)', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(
        gapsResult({
          data: { ...GAPS, ownedCount: 3, totalCount: 3, completionPercent: 100 } as never,
          isSuccess: true,
        }),
      );
      renderPage('set-1');

      const cta = await screen.findByTestId('canonical-set-clone-cta');
      await waitFor(() => {
        expect(cta).toHaveTextContent('Start this checklist · 3 of 3 already owned');
      });
      expect(cta).not.toHaveTextContent('1 of 2');
    });

    it('keeps today\'s label and the same link when nothing is owned', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: NONE_OWNED_GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      const cta = screen.getByTestId('canonical-set-clone-cta');
      expect(cta).toHaveTextContent(/^Start this checklist$/);
      expect(cta).not.toHaveTextContent('already owned');
      expect(cta.getAttribute('href')).toBe('/sets/new?cloneFrom=canonical&cloneFromId=set-1');
    });
  });

  describe('criterion 12: read-only', () => {
    it('renders no ownership toggles, row menus, selection bar or Missing filter', async () => {
      signIn();
      useCanonicalSetGapsMock.mockReturnValue(gapsResult({ data: GAPS as never, isSuccess: true }));
      renderPage('set-1');

      await screen.findByTestId('canonical-set-detail-progress');
      expect(screen.queryByTestId('status-toggle')).not.toBeInTheDocument();
      expect(screen.queryByTestId('set-year-group-mark-all')).not.toBeInTheDocument();
      // The only buttons are the photo swaps and Print.
      const otherButtons = screen
        .queryAllByRole('button')
        .filter(
          (button) =>
            !['coin-pair-swap', 'canonical-set-print-button'].includes(button.getAttribute('data-testid') ?? ''),
        );
      expect(otherButtons).toHaveLength(0);
      expect(screen.queryByRole('checkbox')).not.toBeInTheDocument();
    });
  });
});
