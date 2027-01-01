/**
 * Tests for: PublicSetDetailView, visitor sign-up button and signed-in button
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Component: PublicSetDetailView
 * Covers criteria: #1, #2, #4, #5, #6, #7, #17 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PublicSetDetailView } from '@/components/sets/public-set-detail-view';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { usePublicSet } from '@/lib/hooks/use-public-sets';
import { useSetGaps } from '@/lib/hooks/use-user-sets';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/hooks/use-public-sets', () => ({ usePublicSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

const useSetMock = vi.mocked(usePublicSet);
const useGapsMock = vi.mocked(useSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);
const trackMock = vi.mocked(track);

const COIN_1 = {
  id: 'coin-1',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: '',
  variety: '',
  name: 'Lincoln Wheat Cent',
  material: null,
  isKeyDate: false,
};
const COIN_2 = { ...COIN_1, id: 'coin-2', year: 1910 };

const DETAIL = {
  id: 'set-1',
  userId: 'user-1',
  name: "Alice's Wheat Cents",
  clonedFromCanonicalId: null,
  clonedFromUserSetId: null,
  createdAt: new Date('2026-11-01T10:00:00.000Z'),
  updatedAt: new Date('2026-11-01T10:00:00.000Z'),
  coins: [
    { id: 'usc-1', position: 0, coin: COIN_1 },
    { id: 'usc-2', position: 1, coin: COIN_2 },
  ],
};

function setResult(overrides: Record<string, unknown>) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as ReturnType<typeof usePublicSet>;
}

function gapsResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    isSuccess: false,
    ...overrides,
  } as ReturnType<typeof useSetGaps>;
}

const ENCODED = '%2Fsets%2Fnew%3FcloneFrom%3Duser%26cloneFromId%3Dset-1';

beforeEach(() => {
  useSetMock.mockReset();
  useGapsMock.mockReset();
  getStoredTokenMock.mockReset();
  trackMock.mockReset();
  useSetMock.mockReturnValue(setResult({ data: DETAIL }));
  useGapsMock.mockReturnValue(gapsResult());
  getStoredTokenMock.mockReturnValue(null);
});

describe("collector's set page, signed out", () => {
  it('offers "Start this set, free" and a log-in link with the create-step returnTo', () => {
    render(<PublicSetDetailView id="set-1" />);

    expect(screen.getByTestId('public-set-signup-cta').textContent).toBe('Start this set, free');
    expect(screen.getByTestId('public-set-signup-cta')).toHaveAttribute('href', `/signup?returnTo=${ENCODED}`);
    expect(screen.getByTestId('public-set-login-link')).toHaveAttribute('href', `/login?returnTo=${ENCODED}`);
    expect(screen.getByTestId('public-set-visitor-cta')).toBeInTheDocument();
    expect(screen.queryByTestId('public-set-clone-cta')).not.toBeInTheDocument();
  });

  it('counts the click as page "public_set"', async () => {
    const user = userEvent.setup();
    render(<PublicSetDetailView id="set-1" />);

    await user.click(screen.getByTestId('public-set-signup-cta'));

    expect(trackMock.mock.calls).toStrictEqual([['signup_cta_clicked', { page: 'public_set' }]]);
  });

  it('keeps the button on a set with no coins', () => {
    useSetMock.mockReturnValue(setResult({ data: { ...DETAIL, coins: [] } }));
    render(<PublicSetDetailView id="set-1" />);

    expect(screen.getByTestId('public-set-signup-cta')).toBeInTheDocument();
  });

  it('is in Spanish too', () => {
    render(
      <I18nProvider initialLocale="es">
        <PublicSetDetailView id="set-1" />
      </I18nProvider>,
    );

    expect(screen.getByTestId('public-set-signup-cta').textContent).toBe('Empezar esta colección, gratis');
  });

  it('renders the visitor version on the server without reading the token', () => {
    getStoredTokenMock.mockReturnValue('tok-abc');

    const html = renderToString(<PublicSetDetailView id="set-1" />);

    expect(html).toContain('public-set-signup-cta');
    expect(html).toContain('Start this set, free');
    expect(html).not.toContain('public-set-clone-cta');
    expect(getStoredTokenMock).not.toHaveBeenCalled();
  });
});

describe("collector's set page without a loaded set", () => {
  it('shows no button while loading', () => {
    useSetMock.mockReturnValue(setResult({ isLoading: true }));
    render(<PublicSetDetailView id="set-1" />);

    expect(screen.getByTestId('public-set-detail-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('public-set-signup-cta')).not.toBeInTheDocument();
  });

  it('shows no button on an error', () => {
    useSetMock.mockReturnValue(setResult({ isError: true, error: new Error('down') }));
    render(<PublicSetDetailView id="set-1" />);

    expect(screen.getByTestId('public-set-detail-error')).toBeInTheDocument();
    expect(screen.queryByTestId('public-set-signup-cta')).not.toBeInTheDocument();
  });

  it('shows no button when the set is not found', () => {
    useSetMock.mockReturnValue(setResult({ isError: true, error: new ApiError(404, 'nf', ['nf']) }));
    render(<PublicSetDetailView id="set-1" />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByTestId('public-set-signup-cta')).not.toBeInTheDocument();
  });
});

describe("collector's set page, signed in", () => {
  beforeEach(() => {
    getStoredTokenMock.mockReturnValue('tok-abc');
  });

  it('shows "Start this set" and no visitor button or log-in link', async () => {
    render(<PublicSetDetailView id="set-1" />);

    const cta = await screen.findByTestId('public-set-clone-cta');
    expect(cta.textContent).toBe('Start this set');
    expect(cta).toHaveAttribute('href', '/sets/new?cloneFrom=user&cloneFromId=set-1');
    expect(cta).toHaveClass('bg-accent-700', 'text-on-accent', 'hover:bg-accent-800');
    expect(screen.queryByTestId('public-set-signup-cta')).not.toBeInTheDocument();
    expect(screen.queryByTestId('public-set-login-link')).not.toBeInTheDocument();
  });

  it('says how many coins are already owned', async () => {
    useGapsMock.mockReturnValue(
      gapsResult({
        isSuccess: true,
        data: {
          setId: 'set-1',
          ownedCount: 1,
          totalCount: 2,
          completionPercent: 50,
          minGrade: null,
          slots: [
            { id: 'usc-1', position: 0, coin: COIN_1, owned: true, grade: null },
            { id: 'usc-2', position: 1, coin: COIN_2, owned: false, grade: null },
          ],
        },
      }),
    );
    render(<PublicSetDetailView id="set-1" />);

    await waitFor(() =>
      expect(screen.getByTestId('public-set-clone-cta').textContent).toBe('Start this set · 1 of 2 already owned'),
    );
  });
});
