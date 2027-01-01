/**
 * Tests for: PublicSetDetailView with the owner's shared progress (summary, card marks, "Missing only")
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract → OwnerProgress, SetDetailAlbum,
 *                  SetAlbum/SetYearGroup/CoinCard, PublicSetDetailView
 * Covers criteria: #17, #18, #19, #20, #21, #22, #23, #24, #25, #26
 *
 * CONTRACT_GAPs: none
 */

import { renderToString } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';
import type { SharedCoinStatus, SharedSetProgress } from '@coin-collector/shared';
import { PublicSetDetailView } from '@/components/sets/public-set-detail-view';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSetGaps } from '@/lib/hooks/use-user-sets';
import { I18nProvider } from '@/lib/i18n/i18n-context';
import { getPublicSetProgress } from '@/lib/public-sets-api';

vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/public-sets-api', () => ({ getPublicSetProgress: vi.fn() }));

const progressMock = vi.mocked(getPublicSetProgress);

function makeCoin(id: string, year: number) {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year,
    mintMark: '',
    variety: `Variety ${id}`,
    name: 'Lincoln Wheat Cent',
    isKeyDate: false,
    ...NO_COIN_PHOTOS,
    material: null,
  };
}

// Two coins in 1909, one in 1910, one in 1911.
const COINS = [makeCoin('c1', 1909), makeCoin('c2', 1909), makeCoin('c3', 1910), makeCoin('c4', 1911)];

const detail = (coins = COINS) => ({
  id: 'set-1',
  userId: 'user-1',
  name: "Alice's Wheat Cents",
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date(0),
  updatedAt: new Date(0),
  coins: coins.map((coin, position) => ({ id: `usc-${coin.id}`, position, coin })),
});

/** Statuses by coin id, in order; the counts follow from them unless overridden. */
function shared(
  statuses: Record<string, SharedCoinStatus>,
  overrides: Partial<SharedSetProgress> = {},
): SharedSetProgress {
  const values = Object.values(statuses);
  return {
    ownedCount: values.filter((s) => s === 'owned').length,
    totalCount: values.filter((s) => s !== 'notCounted').length,
    notCountedCount: values.filter((s) => s === 'notCounted').length,
    coins: Object.entries(statuses).map(([coinId, status]) => ({ coinId, status })),
    ...overrides,
  };
}

// The owner has c1 and c3, misses c2; c4 does not count.
const PROGRESS = shared({ c1: 'owned', c2: 'missing', c3: 'owned', c4: 'notCounted' });

// The viewer owns only c2.
const VIEWER_GAPS = {
  setId: 'set-1',
  ownedCount: 1,
  totalCount: 4,
  completionPercent: 25,
  minGrade: null,
  slots: COINS.map((coin, position) => ({
    id: `usc-${coin.id}`,
    position,
    coin,
    owned: coin.id === 'c2',
    grade: null,
  })),
};

function gapsResult(data?: unknown) {
  return { data, isLoading: false, isError: false, isSuccess: data !== undefined } as ReturnType<typeof useSetGaps>;
}

function load({ coins = COINS, signedIn = false }: { coins?: typeof COINS; signedIn?: boolean } = {}) {
  vi.mocked(usePublicSet).mockReturnValue({
    data: detail(coins),
    isLoading: false,
    isError: false,
  } as unknown as ReturnType<typeof usePublicSet>);
  vi.mocked(getStoredToken).mockReturnValue(signedIn ? 'tok-abc' : null);
  vi.mocked(useSetGaps).mockReturnValue(gapsResult(signedIn ? VIEWER_GAPS : undefined));
}

async function renderShared(progress: SharedSetProgress = PROGRESS, options?: Parameters<typeof load>[0]) {
  load(options);
  progressMock.mockResolvedValue(progress);
  const user = userEvent.setup();
  render(<PublicSetDetailView id="set-1" />);
  await screen.findByTestId('public-set-owner-progress');
  return user;
}

const albumItems = () => within(screen.getByTestId('public-set-album')).queryAllByTestId('set-album-item');
const cardIds = () => albumItems().map((item) => within(item).getByTestId('coin-card').getAttribute('data-coin-id'));
const ownerMarks = () =>
  albumItems().map(
    (item) => within(item).queryByTestId('coin-card-owner-status')?.getAttribute('data-owner-status') ?? null,
  );
const years = () => screen.queryAllByTestId('set-year-group').map((group) => group.getAttribute('data-year'));
const summaries = () => screen.queryAllByTestId('set-year-group-summary').map((el) => el.textContent);
const statusTexts = () => screen.queryAllByTestId('coin-card-status').map((el) => el.textContent);
const missingOnly = () => screen.getByTestId('public-set-owner-missing-only');

function expectNoOwnerParts() {
  for (const testId of [
    'public-set-owner-progress',
    'public-set-owner-summary',
    'public-set-owner-missing-only',
    'public-set-owner-no-counted',
    'public-set-owner-missing-empty',
    'coin-card-owner-status',
  ]) {
    expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
  }
}

beforeEach(() => {
  vi.mocked(usePublicSet).mockReset();
  vi.mocked(useSetGaps).mockReset();
  vi.mocked(getStoredToken).mockReset();
  progressMock.mockReset();
  window.history.replaceState(null, '', '/sets/public/set-1');
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('without owner progress', () => {
  it.each([
    ['sharing is off', new ApiError(404, 'Progress not found')],
    ['the server fails', new ApiError(500, 'boom')],
    ['the network fails', new TypeError('Failed to fetch')],
  ])('looks as before when %s', async (_label, error) => {
    load({ signedIn: true });
    progressMock.mockRejectedValue(error);

    render(<PublicSetDetailView id="set-1" />);
    await waitFor(() => expect(progressMock).toHaveBeenCalledWith('set-1'));
    await act(async () => {});

    expectNoOwnerParts();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-set-detail-error')).not.toBeInTheDocument();
    expect(statusTexts()).toEqual(['Missing', 'In collection', 'Missing', 'Missing']);
    expect(summaries()).toEqual(['1 of 2 owned', '0 of 1 owned', '0 of 1 owned']);
  });

  it('does not wait for it: the buttons, the album and your own progress are there at once', async () => {
    load({ signedIn: true });
    progressMock.mockReturnValue(new Promise(() => {}));

    render(<PublicSetDetailView id="set-1" />);

    expect(await screen.findByTestId('public-set-clone-cta')).toBeInTheDocument();
    expect(screen.getByTestId('public-set-print-button')).toBeInTheDocument();
    expect(screen.getByTestId('public-set-detail-owned-count').textContent).toBe('You own 1 of 4');
    expect(cardIds()).toEqual(['c1', 'c2', 'c3', 'c4']);
    expectNoOwnerParts();
  });

  it('asks for nothing and shows nothing of it in the server HTML', () => {
    load();
    progressMock.mockResolvedValue(PROGRESS);

    const html = renderToString(<PublicSetDetailView id="set-1" />);

    expect(html).toContain('public-set-album');
    expect(html).not.toContain('public-set-owner');
    expect(html).not.toContain('coin-card-owner-status');
    expect(progressMock).not.toHaveBeenCalled();
  });
});

describe('the summary', () => {
  it('says what the owner has and how many coins are not counted', async () => {
    await renderShared();

    expect(screen.getByRole('region', { name: 'Owner’s progress' })).toBe(
      screen.getByTestId('public-set-owner-progress'),
    );
    expect(screen.getByTestId('public-set-owner-summary').textContent).toBe('The owner has 2 of 3 coins (67%)');
    expect(screen.getByTestId('public-set-owner-not-counted').textContent).toBe('1 collector-only coin isn’t counted');
  });

  it.each([
    [0, 8, 'The owner has 0 of 8 coins (0%)'],
    [1, 8, 'The owner has 1 of 8 coins (13%)'],
    [23, 50, 'The owner has 23 of 50 coins (46%)'],
    [1, 1, 'The owner has 1 of 1 coin (100%)'],
    [0, 1, 'The owner has 0 of 1 coin (0%)'],
  ])('takes %i of %i from the response', async (ownedCount, totalCount, text) => {
    await renderShared(shared({ c1: 'missing' }, { ownedCount, totalCount }));

    expect(screen.getByTestId('public-set-owner-summary').textContent).toBe(text);
    expect(screen.queryByTestId('public-set-owner-not-counted')).not.toBeInTheDocument();
  });

  it('uses the plural for two coins left out', async () => {
    await renderShared(shared({ c1: 'owned', c3: 'notCounted', c4: 'notCounted' }));

    expect(screen.getByTestId('public-set-owner-not-counted').textContent).toBe('2 collector-only coins aren’t counted');
  });

  it('is shown in Spanish', async () => {
    load();
    progressMock.mockResolvedValue(PROGRESS);

    render(
      <I18nProvider initialLocale="es">
        <PublicSetDetailView id="set-1" />
      </I18nProvider>,
    );

    expect((await screen.findByTestId('public-set-owner-summary')).textContent).toBe(
      'El propietario tiene 2 de 3 monedas (67%)',
    );
  });
});

describe('owner marks for a signed-out visitor', () => {
  it('marks every card in words, with a hidden icon, outside the coin link', async () => {
    await renderShared();

    expect(ownerMarks()).toEqual(['owned', 'missing', 'owned', 'notCounted']);
    const marks = screen.getAllByTestId('coin-card-owner-status');
    const texts = ['Owner has it', 'Owner is missing it', 'Owner has it', 'Owner: collector only, not counted'];
    expect(marks).toHaveLength(texts.length);
    albumItems().forEach((item, index) => {
      expect(marks[index]).toHaveTextContent(texts[index]);
      expect(within(item).getByTestId('coin-card-link').contains(marks[index])).toBe(false);
      expect(marks[index].querySelector('[aria-hidden="true"]')).not.toBeNull();
      expect(within(item).getByTestId('coin-card')).toHaveAttribute('data-state', 'visitor');
    });
    expect(screen.queryByTestId('coin-card-status')).not.toBeInTheDocument();
    expect(screen.queryByTestId('coin-card-not-counted')).not.toBeInTheDocument();
    expect(years()).toEqual(['1909', '1910', '1911']);
    expect(summaries()).toEqual([]);
  });
});

describe('a signed-in visitor', () => {
  it('keeps their own numbers, labelled "You", apart from the owner’s', async () => {
    await renderShared(PROGRESS, { signedIn: true });

    expect(screen.getByTestId('public-set-detail-owned-count').textContent).toBe('You own 1 of 4');
    expect(screen.getByTestId('public-set-owner-summary').textContent).toBe('The owner has 2 of 3 coins (67%)');
    expect(statusTexts()).toEqual(['You don’t own it', 'You own it', 'You don’t own it', 'You don’t own it']);
    expect(summaries()).toEqual(['You own 1 of 2', 'You own 0 of 1', 'You own 0 of 1']);
    expect(ownerMarks()).toEqual(['owned', 'missing', 'owned', 'notCounted']);
    expect(
      albumItems().map((item) => within(item).getByTestId('coin-card').getAttribute('data-state')),
    ).toEqual(['missing', 'owned', 'missing', 'missing']);
    expect(screen.getByTestId('public-set-clone-cta')).toHaveTextContent('Start this set · 1 of 4 already owned');
  });
});

describe('"Missing only"', () => {
  it('shows only what the owner misses, hides empty years and leaves every number alone', async () => {
    const user = await renderShared(PROGRESS, { signedIn: true });
    expect(missingOnly()).toHaveTextContent('Missing only');
    expect(missingOnly()).toHaveAttribute('aria-pressed', 'false');

    await user.click(missingOnly());

    expect(missingOnly()).toHaveAttribute('aria-pressed', 'true');
    expect(cardIds()).toEqual(['c2']);
    expect(years()).toEqual(['1909']);
    expect(summaries()).toEqual(['You own 1 of 2']);
    expect(screen.getByTestId('public-set-owner-summary').textContent).toBe('The owner has 2 of 3 coins (67%)');
    expect(screen.getByTestId('public-set-detail-owned-count').textContent).toBe('You own 1 of 4');
    expect(screen.queryByTestId('public-set-owner-missing-empty')).not.toBeInTheDocument();
    expect(window.location.search).toBe('');

    await user.click(missingOnly());

    expect(missingOnly()).toHaveAttribute('aria-pressed', 'false');
    expect(cardIds()).toEqual(['c1', 'c2', 'c3', 'c4']);
  });

  it('leaves the print list with every coin and no owner progress', async () => {
    const user = await renderShared();

    await user.click(missingOnly());

    const print = screen.getByTestId('set-print-list');
    for (const text of ['1909', '1910', '1911', 'Variety c1', 'Variety c3', 'Variety c4']) {
      expect(print).toHaveTextContent(text);
    }
    expect(print).not.toHaveTextContent('Owner');
  });

  it('says so when the owner misses nothing, and keeps the toggle', async () => {
    const user = await renderShared(shared({ c1: 'owned', c2: 'owned', c3: 'owned', c4: 'notCounted' }));

    await user.click(missingOnly());

    const message = screen.getByTestId('public-set-owner-missing-empty');
    expect(message).toHaveAttribute('role', 'status');
    expect(message.textContent).toBe('The owner isn’t missing any coins in this set.');
    expect(albumItems()).toHaveLength(0);
    expect(missingOnly()).toBeInTheDocument();
  });

  it('says the missing coins are not listed yet when the list on screen is older', async () => {
    const user = await renderShared(shared({ c1: 'owned', c2: 'owned', c3: 'owned', c4: 'owned', c9: 'missing' }));
    expect(screen.getByTestId('public-set-owner-summary').textContent).toBe('The owner has 4 of 5 coins (80%)');
    expect(albumItems()).toHaveLength(4);

    await user.click(missingOnly());

    expect(screen.getByTestId('public-set-owner-missing-empty').textContent).toBe(
      'The coins the owner is missing aren’t in this list yet. Try again later.',
    );
    expect(albumItems()).toHaveLength(0);
  });

  it('gives a card with no entry no mark, and hides it', async () => {
    const user = await renderShared(shared({ c1: 'missing', c3: 'owned' }));

    expect(ownerMarks()).toEqual(['missing', null, 'owned', null]);
    await user.click(missingOnly());

    expect(cardIds()).toEqual(['c1']);
  });
});

describe('sets with nothing to count', () => {
  it('explains a set where no coin counts, with no percentage and no filter', async () => {
    await renderShared(shared({ c1: 'notCounted', c2: 'notCounted', c3: 'notCounted', c4: 'notCounted' }));

    expect(screen.getByTestId('public-set-owner-no-counted').textContent).toBe(
      'All coins in this set are collector only, so none of them count toward the owner’s progress.',
    );
    for (const testId of [
      'public-set-owner-summary',
      'public-set-owner-not-counted',
      'public-set-owner-missing-only',
    ]) {
      expect(screen.queryByTestId(testId)).not.toBeInTheDocument();
    }
    expect(screen.getByTestId('public-set-owner-progress')).not.toHaveTextContent('%');
    expect(ownerMarks()).toEqual(['notCounted', 'notCounted', 'notCounted', 'notCounted']);
  });

  it('shows no owner summary or filter for an empty set', async () => {
    load({ coins: [] });
    progressMock.mockResolvedValue(shared({}));

    render(<PublicSetDetailView id="set-1" />);
    await waitFor(() => expect(progressMock).toHaveBeenCalledWith('set-1'));
    await act(async () => {});

    expectNoOwnerParts();
    expect(screen.getByTestId('public-set-detail-name')).toHaveTextContent("Alice's Wheat Cents");
    expect(screen.getByTestId('public-set-signup-cta')).toBeInTheDocument();
  });
});
