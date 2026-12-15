/**
 * Tests for: /catalog/[coinId] server page, the data-report additions (server HTML)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: coin page and § Interface Contract →
 *                  Component: CoinDetailView, CoinPlate, ReportIssueLink
 * Covers criteria: #4 (privacy of the HTML), #7 (from prd.md), R11 and R27 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * Built like server-render.test.tsx: the page is rendered with renderToString, the data hooks are real, and only the
 * server fetch helper is mocked (with the real ServerApiError). The server HTML must contain the two new links and
 * nothing else from reports: no card, no drawer, no reports request, no private field names, nothing in the metadata
 * or the JSON-LD. The token is read only after mount, so the links are plain /login links in the HTML.
 */

import { act } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import { within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NO_COIN_PHOTOS } from '@coin-collector/shared';

vi.mock('server-only', () => ({}));

vi.mock('@/lib/server-api', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/server-api')>()),
  serverApiGet: vi.fn(),
}));

vi.mock('@/lib/auth-token', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/auth-token')>()),
  getStoredToken: vi.fn(),
}));

vi.mock('@/lib/hooks/use-collection', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hooks/use-collection')>();
  return { ...actual, useCollection: vi.fn(actual.useCollection) };
});

vi.mock('@/lib/hooks/use-user-sets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/hooks/use-user-sets')>();
  return { ...actual, useUserSets: vi.fn(actual.useUserSets) };
});

vi.mock('@/lib/data-reports-api', () => ({
  createDataReport: vi.fn(),
  getMyDataReports: vi.fn(),
  getAdminDataReports: vi.fn(),
  getAdminDataReportsOpenCount: vi.fn(),
  resolveDataReport: vi.fn(),
}));

import CoinDetailPage, { generateMetadata } from '@/app/catalog/[coinId]/page';
import { QueryProvider } from '@/components/providers/query-provider';
import { getStoredToken } from '@/lib/auth-token';
import { getMyDataReports } from '@/lib/data-reports-api';
import { useCollection } from '@/lib/hooks/use-collection';
import { useUserSets } from '@/lib/hooks/use-user-sets';
import { serverApiGet } from '@/lib/server-api';

const serverApiGetMock = vi.mocked(serverApiGet);
const getStoredTokenMock = vi.mocked(getStoredToken);
const useCollectionMock = vi.mocked(useCollection);
const useUserSetsMock = vi.mocked(useUserSets);
const getMyDataReportsMock = vi.mocked(getMyDataReports);

const ORIGIN = 'https://site.example';
const ID = '7e57c011-0000-4000-8000-000000000001';

function makeCoin(overrides: Record<string, unknown> = {}) {
  return {
    id: ID,
    country: 'USA',
    denomination: '1 Cent',
    year: 1941,
    mintMark: 'D',
    variety: '',
    name: 'Lincoln Wheat Cent',
    ...NO_COIN_PHOTOS,
    obverseImageUrl: 'https://upload.wikimedia.org/obverse.jpg',
    obverseImageSource: 'Wikimedia Commons',
    obverseImageLicense: 'CC BY-SA 4.0',
    reverseImageUrl: 'https://upload.wikimedia.org/reverse.jpg',
    reverseImageSource: 'Wikimedia Commons',
    reverseImageLicense: 'CC BY-SA 4.0',
    diameterMm: 19.05,
    weightG: 3.11,
    thicknessMm: 1.55,
    material: 'Bronze',
    mintage: 128700000,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

const NO_PHOTOS = {
  obverseImageUrl: null,
  obverseImageSource: null,
  obverseImageLicense: null,
  reverseImageUrl: null,
  reverseImageSource: null,
  reverseImageLicense: null,
};

function mockApi(coin: unknown) {
  serverApiGetMock.mockImplementation(async (path: string) => {
    if (path.startsWith('/catalog/')) return coin as never;
    if (path === '/sets/canonical') return [] as never;
    throw new Error(`unexpected path ${path}`);
  });
}

let fetchSpy: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.stubEnv('NEXT_PUBLIC_SITE_URL', ORIGIN);
  serverApiGetMock.mockReset();
  getStoredTokenMock.mockReset();
  getStoredTokenMock.mockReturnValue(null);
  useCollectionMock.mockReset();
  useUserSetsMock.mockReset();
  getMyDataReportsMock.mockReset();
  getMyDataReportsMock.mockResolvedValue([]);
  fetchSpy = vi.spyOn(globalThis, 'fetch');
});

afterEach(() => {
  vi.unstubAllEnvs();
  fetchSpy.mockRestore();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

function params() {
  return { params: Promise.resolve({ coinId: ID }) };
}

async function buildTree() {
  return <QueryProvider>{await CoinDetailPage(params())}</QueryProvider>;
}

function dom(html: string) {
  const container = document.createElement('div');
  container.innerHTML = html;
  document.body.appendChild(container);
  return container;
}

async function renderHtml() {
  return renderToString(await buildTree());
}

describe('the report links in the server HTML (criterion #7)', () => {
  it('has the data link after the Specifications attribution and the photo link at the end of the caption, both to /login', async () => {
    mockApi(makeCoin());

    const container = dom(await renderHtml());

    const link = within(container).getByTestId('coin-detail-report-link');
    expect(link.tagName).toBe('A');
    expect(link).toHaveAttribute('href', '/login');
    expect(link).toHaveTextContent('Report a data issue');
    const attribution = within(container).getByTestId('coin-detail-specs-attribution');
    expect(attribution.compareDocumentPosition(link) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(container).getByTestId('coin-detail-specs').closest('section')).toContainElement(link);

    const photoLink = within(container).getByTestId('coin-detail-report-photo-link');
    expect(photoLink).toHaveAttribute('href', '/login');
    expect(photoLink).toHaveTextContent('Report a photo issue');
    const caption = within(container).getByTestId('coin-detail-attribution');
    expect(caption).toContainElement(photoLink);
    expect(caption.textContent?.endsWith(' · Report a photo issue')).toBe(true);
  });

  it('omits the photo link when the caption says there is no photo of this side, and keeps the data link', async () => {
    mockApi(makeCoin(NO_PHOTOS));

    const container = dom(await renderHtml());

    expect(within(container).getByTestId('coin-detail-no-photo')).toBeInTheDocument();
    expect(within(container).queryByTestId('coin-detail-report-photo-link')).not.toBeInTheDocument();
    expect(container.innerHTML).not.toContain('Report a photo issue');
    expect(within(container).getByTestId('coin-detail-report-link')).toBeInTheDocument();
  });

  it('is the anonymous render: no token read, no reports request, no card, no drawer', async () => {
    mockApi(makeCoin());
    getStoredTokenMock.mockReturnValue('tok-abc');

    const container = dom(await renderHtml());

    expect(getStoredTokenMock).not.toHaveBeenCalled();
    expect(getMyDataReportsMock).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(within(container).queryByTestId('coin-detail-reports-card')).not.toBeInTheDocument();
    expect(within(container).queryByTestId('report-drawer')).not.toBeInTheDocument();
    expect(within(container).queryByTestId('sheet')).not.toBeInTheDocument();
  });
});

describe('nothing else from reports reaches the HTML, the metadata or the JSON-LD (R27)', () => {
  it('the HTML has no private report field, no reports URL and no drawer markup', async () => {
    mockApi(makeCoin());

    const html = await renderHtml();

    for (const forbidden of ['shownValue', 'suggestedValue', 'reports/mine', 'report-drawer', 'report-form', 'coin-detail-reports-card']) {
      expect(html).not.toContain(forbidden);
    }
  });

  it('adds only the two links: the words "Report a" appear exactly twice', async () => {
    mockApi(makeCoin());

    const html = await renderHtml();

    expect(html.match(/Report a /g)).toHaveLength(2);
  });

  it('the metadata never mentions reports', async () => {
    mockApi(makeCoin());

    const meta = await generateMetadata(params());

    expect(JSON.stringify(meta)).not.toMatch(/report/i);
  });

  it('the JSON-LD never mentions reports', async () => {
    mockApi(makeCoin());

    const container = dom(await renderHtml());

    const scripts = Array.from(container.querySelectorAll('script[type="application/ld+json"]'));
    expect(scripts.length).toBeGreaterThan(0);
    expect(scripts.map((script) => script.textContent).join(' ')).not.toMatch(/report/i);
  });
});

describe('hydration with a stored token (R11)', () => {
  it('hydrates the same HTML without a mismatch, and the links keep their /login href', async () => {
    mockApi(makeCoin());
    const tree = await buildTree();
    getStoredTokenMock.mockReturnValue(null);
    const html = renderToString(tree);

    getStoredTokenMock.mockReturnValue('tok-abc');
    useCollectionMock.mockImplementation(
      () => ({ data: [], isLoading: false, isError: false }) as unknown as ReturnType<typeof useCollection>,
    );
    useUserSetsMock.mockImplementation(
      () => ({ data: [], isLoading: false, isError: false }) as unknown as ReturnType<typeof useUserSets>,
    );
    const container = dom(html);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onRecoverableError = vi.fn();

    await act(async () => {
      hydrateRoot(container, tree, { onRecoverableError });
    });

    expect(consoleError).not.toHaveBeenCalled();
    expect(onRecoverableError).not.toHaveBeenCalled();
    expect(within(container).getByTestId('coin-detail-report-link')).toHaveAttribute('href', '/login');
    expect(within(container).getByTestId('coin-detail-report-photo-link')).toHaveAttribute('href', '/login');
    await vi.waitFor(() => expect(getMyDataReportsMock).toHaveBeenCalledWith(ID));
  });
});
