/**
 * Tests for: CanonicalSetDetailView, visitor sign-up button and signed-in button
 * Contract source: runs/run_20270101_144731/plan.md § Interface Contract → Component: CanonicalSetDetailView
 * Covers criteria: #1, #2, #4, #5, #6, #7, #17, #18 (from prd.md)
 *
 * CONTRACT_GAPs: none
 */

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderToString } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CanonicalSetDetailView } from '@/components/sets/canonical-set-detail-view';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { useCanonicalSet } from '@/lib/hooks/use-canonical-sets';
import { useCanonicalSetGaps } from '@/lib/hooks/use-user-sets';
import { I18nProvider } from '@/lib/i18n/i18n-context';

vi.mock('@/lib/hooks/use-canonical-sets', () => ({ useCanonicalSet: vi.fn() }));
vi.mock('@/lib/hooks/use-user-sets', () => ({ useCanonicalSetGaps: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn() }));
vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));

const useSetMock = vi.mocked(useCanonicalSet);
const useGapsMock = vi.mocked(useCanonicalSetGaps);
const getStoredTokenMock = vi.mocked(getStoredToken);
const trackMock = vi.mocked(track);

const COIN = {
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

const DETAIL = {
  id: 'set-1',
  name: 'Lincoln Wheat Cents',
  description: null,
  source: 'seed-template',
  templateVersion: 'v1',
  coins: [{ id: 'usc-1', position: 0, coin: COIN }],
};

function setResult(overrides: Record<string, unknown>) {
  return { data: undefined, isLoading: false, isError: false, ...overrides } as ReturnType<typeof useCanonicalSet>;
}

function gapsResult(overrides: Record<string, unknown> = {}) {
  return {
    data: undefined,
    isLoading: false,
    isError: false,
    isSuccess: false,
    ...overrides,
  } as ReturnType<typeof useCanonicalSetGaps>;
}

function gapsWith(ownedCount: number, totalCount: number) {
  return gapsResult({
    isSuccess: true,
    data: { setId: 'set-1', ownedCount, totalCount, completionPercent: 0, minGrade: null, slots: [] },
  });
}

const ENCODED = '%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dset-1';

beforeEach(() => {
  useSetMock.mockReset();
  useGapsMock.mockReset();
  getStoredTokenMock.mockReset();
  trackMock.mockReset();
  useSetMock.mockReturnValue(setResult({ data: DETAIL }));
  useGapsMock.mockReturnValue(gapsResult());
  getStoredTokenMock.mockReturnValue(null);
});

describe('checklist page, signed out', () => {
  it('offers "Start this checklist, free" and a log-in link with the create-step returnTo', () => {
    render(<CanonicalSetDetailView id="set-1" />);

    expect(screen.getByTestId('canonical-set-signup-cta').textContent).toBe('Start this checklist, free');
    expect(screen.getByTestId('canonical-set-signup-cta')).toHaveAttribute('href', `/signup?returnTo=${ENCODED}`);
    expect(screen.getByTestId('canonical-set-login-link')).toHaveAttribute('href', `/login?returnTo=${ENCODED}`);
    expect(screen.getByTestId('canonical-set-visitor-cta')).toBeInTheDocument();
    expect(screen.queryByTestId('canonical-set-clone-cta')).not.toBeInTheDocument();
    expect(screen.queryByText(/log in to clone/i)).not.toBeInTheDocument();
  });

  it('uses the id of the page in the target', () => {
    render(<CanonicalSetDetailView id="other-7" />);

    expect(screen.getByTestId('canonical-set-signup-cta')).toHaveAttribute(
      'href',
      '/signup?returnTo=%2Fsets%2Fnew%3FcloneFrom%3Dcanonical%26cloneFromId%3Dother-7',
    );
  });

  it('counts the click as page "checklist"', async () => {
    const user = userEvent.setup();
    render(<CanonicalSetDetailView id="set-1" />);

    await user.click(screen.getByTestId('canonical-set-signup-cta'));

    expect(trackMock.mock.calls).toStrictEqual([['signup_cta_clicked', { page: 'checklist' }]]);
  });

  it('keeps the button on a checklist with no coins', () => {
    useSetMock.mockReturnValue(setResult({ data: { ...DETAIL, coins: [] } }));
    render(<CanonicalSetDetailView id="set-1" />);

    expect(screen.getByTestId('canonical-set-signup-cta')).toBeInTheDocument();
  });

  it('shows the eyebrow and button from the dictionary, in both languages', () => {
    const english = render(<CanonicalSetDetailView id="set-1" />);
    expect(screen.getByTestId('canonical-set-eyebrow').textContent).toBe('Checklist');
    english.unmount();

    render(
      <I18nProvider initialLocale="es">
        <CanonicalSetDetailView id="set-1" />
      </I18nProvider>,
    );
    expect(screen.getByTestId('canonical-set-eyebrow').textContent).toBe('Lista de control');
    expect(screen.getByTestId('canonical-set-signup-cta').textContent).toBe('Empezar esta lista, gratis');
  });

  it('renders the visitor version on the server without reading the token', () => {
    getStoredTokenMock.mockReturnValue('tok-abc');

    const html = renderToString(<CanonicalSetDetailView id="set-1" />);

    expect(html).toContain('canonical-set-signup-cta');
    expect(html).toContain('Start this checklist, free');
    expect(html).not.toContain('canonical-set-clone-cta');
    expect(getStoredTokenMock).not.toHaveBeenCalled();
  });
});

describe('checklist page without a loaded set', () => {
  it('shows no button while loading', () => {
    useSetMock.mockReturnValue(setResult({ isLoading: true }));
    render(<CanonicalSetDetailView id="set-1" />);

    expect(screen.getByTestId('canonical-set-detail-loading')).toBeInTheDocument();
    expect(screen.queryByTestId('canonical-set-signup-cta')).not.toBeInTheDocument();
  });

  it('shows no button on an error', () => {
    useSetMock.mockReturnValue(setResult({ isError: true, error: new Error('down') }));
    render(<CanonicalSetDetailView id="set-1" />);

    expect(screen.getByTestId('canonical-set-detail-error')).toHaveTextContent(
      'Something went wrong loading this checklist. Please try again.',
    );
    expect(screen.queryByTestId('canonical-set-signup-cta')).not.toBeInTheDocument();
  });

  it('shows no button when the checklist is not found', () => {
    useSetMock.mockReturnValue(setResult({ isError: true, error: new ApiError(404, 'nf', ['nf']) }));
    render(<CanonicalSetDetailView id="set-1" />);

    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(screen.queryByTestId('canonical-set-signup-cta')).not.toBeInTheDocument();
  });
});

describe('checklist page, signed in', () => {
  beforeEach(() => {
    getStoredTokenMock.mockReturnValue('tok-abc');
  });

  it('shows "Start this checklist" and no visitor button or log-in link', async () => {
    render(<CanonicalSetDetailView id="set-1" />);

    const cta = await screen.findByTestId('canonical-set-clone-cta');
    expect(cta.textContent).toBe('Start this checklist');
    expect(cta).toHaveAttribute('href', '/sets/new?cloneFrom=canonical&cloneFromId=set-1');
    expect(cta).toHaveClass('bg-accent-700', 'text-on-accent', 'hover:bg-accent-800');
    expect(screen.queryByTestId('canonical-set-signup-cta')).not.toBeInTheDocument();
    expect(screen.queryByTestId('canonical-set-login-link')).not.toBeInTheDocument();
  });

  it.each([
    [3, 15, 'Start this checklist · 3 of 15 already owned'],
    [1, 2, 'Start this checklist · 1 of 2 already owned'],
  ])('says how many of the coins are owned (%i of %i)', async (owned, total, label) => {
    useGapsMock.mockReturnValue(gapsWith(owned, total));
    render(<CanonicalSetDetailView id="set-1" />);

    await waitFor(() => expect(screen.getByTestId('canonical-set-clone-cta').textContent).toBe(label));
  });
});
