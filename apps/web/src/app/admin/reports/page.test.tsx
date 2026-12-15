/**
 * Tests for: AdminReportsPage (with AdminTabs, AdminReportStatusFilter, AdminReportCoinCard and AdminReportRow inside it)
 * Contract source: runs/run_20261215_071823/plan.md § Approach › Web: Admin and § Interface Contract →
 *                  Page: Admin › Reports, Component: AdminTabs, AdminReportStatusFilter, AdminReportCoinCard, AdminReportRow
 * Covers criteria: #17, #18, #19, #20 (from prd.md), R21 to R26 of the brief
 *
 * CONTRACT_GAP: none.
 *
 * Approach (like page.test.tsx of the submissions page): a real QueryClientProvider with `fetch` stubbed by a small
 * in-memory "backend". GET /admin/reports records its URL and answers the current list (optionally held back by a
 * gate, to prove the row stays disabled until the refetch is done); GET /admin/reports/open-count answers the open
 * number; PATCH /admin/reports/:id records the body and lets the test decide what the next list looks like. The URL
 * filters come from a mocked useSearchParams; changing a filter must call router.replace with the new href.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { getCoinName } from '@coin-collector/shared';
import type {
  AdminDataReport,
  AdminDataReportCoin,
  AdminDataReportGroup,
  AdminDataReportsResponse,
} from '@coin-collector/shared';
import AdminReportsPage from '@/app/admin/reports/page';
import { setStoredToken } from '@/lib/auth-token';
import { formatAdminCoinValues } from '@/lib/data-reports';
import en from '@/lib/i18n/locales/en';

const replaceMock = vi.fn();
let search = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(search),
}));

function makeCoin(id: string, overrides: Partial<AdminDataReportCoin> = {}): AdminDataReportCoin {
  return {
    id,
    country: 'USA',
    denomination: '1 Cent',
    year: 1943,
    mintMark: 'D',
    variety: 'Steel',
    name: 'Lincoln Wheat Cent',
    mintage: 484000,
    isKeyDate: true,
    diameterMm: 19.05,
    weightG: 3.11,
    thicknessMm: null,
    material: 'Bronze',
    photos: { obverse: true, reverse: false, combined: false },
    userSubmitted: false,
    ...overrides,
  };
}

function makeReport(id: string, overrides: Partial<AdminDataReport> = {}): AdminDataReport {
  return {
    id,
    category: 'mintage',
    suggestedValue: '500000',
    shownValue: '484000',
    sourceUrl: null,
    note: null,
    status: 'open',
    reply: null,
    createdAt: new Date('2026-12-01T10:00:00Z'),
    resolvedAt: null,
    reporterEmail: `${id}@example.com`,
    ...overrides,
  };
}

function group(coin: AdminDataReportCoin, ...reports: AdminDataReport[]): AdminDataReportGroup {
  return { coin, reports };
}

function list(groups: AdminDataReportGroup[], overrides: Partial<AdminDataReportsResponse> = {}): AdminDataReportsResponse {
  const reports = groups.reduce((sum, g) => sum + g.reports.length, 0);
  return { openCount: reports, total: reports, truncated: false, groups, ...overrides };
}

interface Backend {
  list: AdminDataReportsResponse;
  listStatus: number;
  openCount: number;
  patchStatus: number;
  patchBody?: unknown;
  /** Answers the second and later list requests only after this resolves. */
  refetchGate?: Promise<void>;
  /** Runs when a PATCH succeeds; the test changes `backend.list` here to simulate the server. */
  onPatch?: (id: string, body: Record<string, unknown>) => void;
  listUrls: string[];
  patches: { url: string; body: Record<string, unknown> }[];
}

let backend: Backend;

function respond(status: number, body: unknown) {
  return { ok: status >= 200 && status < 300, status, json: async () => body };
}

function installBackend(overrides: Partial<Backend> = {}) {
  backend = {
    list: list([]),
    listStatus: 200,
    openCount: 0,
    patchStatus: 200,
    listUrls: [],
    patches: [],
    ...overrides,
  };
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (init?.method === 'PATCH') {
      const body = JSON.parse(init.body as string) as Record<string, unknown>;
      backend.patches.push({ url, body });
      if (backend.patchStatus !== 200) return respond(backend.patchStatus, backend.patchBody ?? { message: 'error' });
      backend.onPatch?.(url.split('/').pop() ?? '', body);
      return respond(200, backend.patchBody ?? makeReport(url.split('/').pop() ?? '', { status: 'fixed' }));
    }
    if (url.includes('/admin/reports/open-count')) return respond(200, { open: backend.openCount });
    backend.listUrls.push(url);
    if (backend.listStatus !== 200) return respond(backend.listStatus, { message: 'error' });
    if (backend.refetchGate && backend.listUrls.length > 1) await backend.refetchGate;
    return respond(200, backend.list);
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AdminReportsPage />
    </QueryClientProvider>,
  );
}

const t = (key: keyof typeof en) => en[key];

describe('AdminReportsPage', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    search = '';
    setStoredToken('tok-admin');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  describe('auth gating and the page frame (criterion #17)', () => {
    it('does not render the page and redirects to /login when no token is present', async () => {
      localStorage.clear();
      installBackend();

      renderPage();

      await waitFor(() => expect(replaceMock).toHaveBeenCalledWith('/login'));
      expect(screen.queryByTestId('admin-reports-page')).not.toBeInTheDocument();
    });

    it('has the Admin heading and the two tabs, with Reports active and its open pill from the list', async () => {
      installBackend({ list: list([group(makeCoin('c1'), makeReport('r1'))], { openCount: 3 }) });

      renderPage();

      expect(await screen.findByTestId('admin-reports-page')).toBeInTheDocument();
      expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Admin');
      expect(screen.getByTestId('admin-tabs')).toBeInTheDocument();
      expect(screen.getByTestId('admin-tab-submissions')).toHaveAttribute('href', '/admin/submissions');
      expect(screen.getByTestId('admin-tab-submissions')).toHaveTextContent('Submissions');
      expect(screen.getByTestId('admin-tab-reports')).toHaveAttribute('href', '/admin/reports');
      expect(screen.getByTestId('admin-tab-reports')).toHaveAttribute('aria-current', 'page');
      expect(screen.getByTestId('admin-tab-submissions')).not.toHaveAttribute('aria-current');
      await waitFor(() => expect(screen.getByTestId('admin-tab-reports-open-pill')).toHaveTextContent('3 open'));
    });

    it('hides the open pill when there are no open reports', async () => {
      installBackend({ list: list([], { openCount: 0 }) });

      renderPage();

      await screen.findByTestId('admin-reports-empty');
      expect(screen.queryByTestId('admin-tab-reports-open-pill')).not.toBeInTheDocument();
    });
  });

  describe('page states (R25, States table)', () => {
    it('shows the loading skeleton while the list loads', async () => {
      vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));

      renderPage();

      expect(await screen.findByTestId('admin-reports-loading')).toBeInTheDocument();
      expect(screen.queryByTestId('admin-reports-list')).not.toBeInTheDocument();
    });

    it('shows the generic error text on a non-403 failure', async () => {
      installBackend({ listStatus: 500 });

      renderPage();

      expect(await screen.findByTestId('admin-reports-error')).toHaveTextContent(
        'Something went wrong loading submissions. Please try again.',
      );
      expect(screen.queryByTestId('admin-reports-forbidden')).not.toBeInTheDocument();
    });

    it('shows only the permission text on a 403, under the tabs and with no filters', async () => {
      installBackend({ listStatus: 403 });

      renderPage();

      expect(await screen.findByTestId('admin-reports-forbidden')).toHaveTextContent(
        "You don't have permission to view this page.",
      );
      expect(screen.getByTestId('admin-tabs')).toBeInTheDocument();
      expect(screen.queryByTestId('admin-tab-reports-open-pill')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-report-status-filter')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-report-category-select')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-reports-error')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-reports-list')).not.toBeInTheDocument();
    });

    it('shows "No open reports" under Open with no category, and hides the notice and the summary', async () => {
      installBackend({ list: list([]) });

      renderPage();

      const empty = await screen.findByTestId('admin-reports-empty');
      expect(within(empty).getByTestId('admin-reports-empty-title')).toHaveTextContent('No open reports');
      expect(within(empty).getByTestId('admin-reports-empty-body')).toHaveTextContent(
        'When a collector reports a data issue, it shows up here, grouped by coin.',
      );
      expect(screen.queryByTestId('admin-reports-notice')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-reports-summary')).not.toBeInTheDocument();
    });

    it.each(['status=fixed', 'category=year', 'status=all&category=mintage'])(
      'shows only "No reports match these filters." for ?%s',
      async (query) => {
        search = query;
        installBackend({ list: list([]) });

        renderPage();

        const empty = await screen.findByTestId('admin-reports-empty');
        expect(within(empty).getByTestId('admin-reports-empty-body')).toHaveTextContent('No reports match these filters.');
        expect(within(empty).queryByTestId('admin-reports-empty-title')).not.toBeInTheDocument();
        expect(screen.queryByTestId('admin-reports-notice')).not.toBeInTheDocument();
        expect(screen.queryByTestId('admin-reports-summary')).not.toBeInTheDocument();
      },
    );
  });

  describe('filters in the URL (criterion #18, R21)', () => {
    it('asks for open reports in every category by default', async () => {
      const fetchMock = installBackend();

      renderPage();
      await screen.findByTestId('admin-reports-empty');

      const urls = fetchMock.mock.calls.map(([url]) => url).filter((url) => !url.includes('open-count'));
      expect(urls[0]).toContain('/admin/reports?');
      expect(urls[0]).toContain('status=open');
      expect(urls[0]).toContain('category=all');
    });

    it('takes both filters from the URL', async () => {
      search = 'status=wont_fix&category=photo_licence';
      installBackend();

      renderPage();
      await screen.findByTestId('admin-reports-empty');

      expect(backend.listUrls[0]).toContain('status=wont_fix');
      expect(backend.listUrls[0]).toContain('category=photo_licence');
    });

    it('treats an unknown status as open and an unknown category as all', async () => {
      search = 'status=bogus&category=bogus';
      installBackend();

      renderPage();
      await screen.findByTestId('admin-reports-empty');

      expect(backend.listUrls[0]).toContain('status=open');
      expect(backend.listUrls[0]).toContain('category=all');
      expect(screen.getByTestId('admin-report-status-open')).toHaveAttribute('aria-checked', 'true');
      expect(screen.getByTestId('admin-report-category-select')).toHaveValue('all');
    });

    it('shows the five status chips as a radio group with the current one checked', async () => {
      search = 'status=fixed';
      installBackend();

      renderPage();

      const filter = await screen.findByTestId('admin-report-status-filter');
      expect(filter).toHaveAttribute('role', 'radiogroup');
      expect(filter).toHaveAttribute('aria-label', 'Status');
      const chips = within(filter).getAllByRole('radio');
      expect(chips.map((chip) => chip.getAttribute('data-testid'))).toEqual([
        'admin-report-status-open',
        'admin-report-status-fixed',
        'admin-report-status-wont_fix',
        'admin-report-status-duplicate',
        'admin-report-status-all',
      ]);
      expect(chips.map((chip) => chip.textContent)).toEqual(['Open', 'Fixed', "Won't fix", 'Duplicate', 'All']);
      expect(chips.map((chip) => chip.getAttribute('aria-checked'))).toEqual(['false', 'true', 'false', 'false', 'false']);
    });

    it('replaces the URL when a status chip is chosen, keeping the category', async () => {
      const user = userEvent.setup();
      search = 'category=mintage';
      installBackend();
      renderPage();
      await screen.findByTestId('admin-report-status-filter');

      await user.click(screen.getByTestId('admin-report-status-fixed'));

      expect(replaceMock).toHaveBeenCalledWith('/admin/reports?status=fixed&category=mintage');
    });

    it('drops a filter from the URL when it goes back to its default', async () => {
      const user = userEvent.setup();
      search = 'status=fixed';
      installBackend();
      renderPage();
      await screen.findByTestId('admin-report-status-filter');

      await user.click(screen.getByTestId('admin-report-status-open'));

      expect(replaceMock).toHaveBeenCalledWith('/admin/reports');
    });

    it('moves and selects the next chip with the arrow keys', async () => {
      const user = userEvent.setup();
      installBackend();
      renderPage();
      await screen.findByTestId('admin-report-status-filter');
      screen.getByTestId('admin-report-status-open').focus();

      await user.keyboard('{ArrowRight}');

      expect(replaceMock).toHaveBeenLastCalledWith('/admin/reports?status=fixed');

      screen.getByTestId('admin-report-status-open').focus();
      await user.keyboard('{ArrowLeft}');

      expect(replaceMock).toHaveBeenLastCalledWith('/admin/reports?status=all');
    });

    it('has a labelled category select with "All categories" and the nine long labels in order', async () => {
      installBackend();
      renderPage();

      const select = await screen.findByTestId('admin-report-category-select');
      expect(screen.getByLabelText('Category')).toBe(select);
      const options = within(select).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual([
        'All categories',
        'Wrong photo or wrong side',
        'Photo licence or attribution',
        'Mintage',
        'Key-date flag',
        'Year',
        'Mint mark or variety',
        'Specs (diameter, weight, thickness, material)',
        'Duplicate of another coin',
        'Something else',
      ]);
      expect(options.map((o) => o.getAttribute('value'))).toEqual([
        'all',
        'photo',
        'photo_licence',
        'mintage',
        'key_date',
        'year',
        'mint_mark',
        'specs',
        'duplicate',
        'other',
      ]);
    });

    it('replaces the URL when a category is chosen, keeping the status, and drops it for All categories', async () => {
      search = 'status=all';
      installBackend();
      renderPage();
      const select = await screen.findByTestId('admin-report-category-select');

      fireEvent.change(select, { target: { value: 'mintage' } });
      expect(replaceMock).toHaveBeenLastCalledWith('/admin/reports?status=all&category=mintage');

      fireEvent.change(select, { target: { value: 'all' } });
      expect(replaceMock).toHaveBeenLastCalledWith('/admin/reports?status=all');
    });

    it('selects the category from the URL', async () => {
      search = 'category=key_date';
      installBackend();

      renderPage();

      expect(await screen.findByTestId('admin-report-category-select')).toHaveValue('key_date');
    });
  });

  describe('the queue (criterion #18, R22 to R24)', () => {
    it('shows the notice, the summary line and one card per coin in the order the API gives', async () => {
      installBackend({
        list: list([
          group(makeCoin('c1'), makeReport('r1'), makeReport('r2', { category: 'year' })),
          group(makeCoin('c2', { year: 1955, variety: '', name: 'Lincoln Wheat Cent' }), makeReport('r3')),
        ]),
      });

      renderPage();

      expect(await screen.findByTestId('admin-reports-notice')).toHaveTextContent(
        'Reports never change the catalog. To fix one, correct the coin in its fixture file (and its saved source), run the import, then mark the report Fixed.',
      );
      expect(screen.getByTestId('admin-reports-summary')).toHaveTextContent('2 coins · 3 reports · oldest first');
      const cards = within(screen.getByTestId('admin-reports-list')).getAllByTestId('admin-report-coin');
      expect(cards.map((card) => card.getAttribute('data-coin-id'))).toEqual(['c1', 'c2']);
      expect(within(cards[0]).getAllByTestId('admin-report-row')).toHaveLength(2);
      expect(within(cards[1]).getAllByTestId('admin-report-row')).toHaveLength(1);
    });

    it.each([
      [[group(makeCoin('c1'), makeReport('r1'))], '1 coin · 1 report · oldest first'],
      [[group(makeCoin('c1'), makeReport('r1'), makeReport('r2'), makeReport('r3'))], '1 coin · 3 reports · oldest first'],
      [[group(makeCoin('c1'), makeReport('r1')), group(makeCoin('c2'), makeReport('r2'))], '2 coins · 2 reports · oldest first'],
    ])('words the summary for %#', async (groups, text) => {
      installBackend({ list: list(groups) });

      renderPage();

      expect(await screen.findByTestId('admin-reports-summary')).toHaveTextContent(new RegExp(`^${text}$`));
    });

    it('counts what was returned and adds "showing the oldest 200" when the list is truncated', async () => {
      installBackend({ list: list([group(makeCoin('c1'), makeReport('r1'))], { total: 450, truncated: true }) });

      renderPage();

      const summary = await screen.findByTestId('admin-reports-summary');
      expect(summary).toHaveTextContent('1 coin · 1 report · oldest first · showing the oldest 200');
      expect(summary).not.toHaveTextContent('450');
    });

    it('does not add that text when the list is not truncated', async () => {
      installBackend({ list: list([group(makeCoin('c1'), makeReport('r1'))]) });

      renderPage();

      expect(await screen.findByTestId('admin-reports-summary')).not.toHaveTextContent('showing the oldest');
    });

    it('shows the coin title, eyebrow, subtitle, link to the coin page and the current values (R23)', async () => {
      const coin = makeCoin('coin-9');
      installBackend({ list: list([group(coin, makeReport('r1'))]) });

      renderPage();

      const card = await screen.findByTestId('admin-report-coin');
      const name = getCoinName(coin);
      expect(within(card).getByTestId('admin-report-coin-title')).toHaveTextContent(name.title);
      expect(within(card).getByTestId('admin-report-coin-subtitle')).toHaveTextContent(name.subtitle);
      if (name.eyebrow !== '') {
        expect(within(card).getByTestId('admin-report-coin-eyebrow')).toHaveTextContent(name.eyebrow);
      }
      const open = within(card).getByTestId('admin-report-coin-open-link');
      expect(open).toHaveAttribute('href', '/catalog/coin-9');
      expect(open).toHaveAttribute('target', '_blank');
      expect(open.getAttribute('rel')).toContain('noopener');
      expect(open).toHaveTextContent('Open coin page');
      const values = within(card).getByTestId('admin-report-coin-values');
      expect(values.textContent).toBe(formatAdminCoinValues(coin, (key) => en[key], 'en'));
      expect(values).toHaveTextContent('484,000');
      expect(values).toHaveTextContent('Photos: obverse');
    });

    it('omits the eyebrow when the coin name has none', async () => {
      const coin = makeCoin('c1', { variety: '', isKeyDate: false });
      installBackend({ list: list([group(coin, makeReport('r1'))]) });

      renderPage();

      const card = await screen.findByTestId('admin-report-coin');
      expect(getCoinName(coin).eyebrow).toBe('');
      expect(within(card).queryByTestId('admin-report-coin-eyebrow')).not.toBeInTheDocument();
    });

    it('tags a coin from fixtures, and a user-submitted coin with the warning note (R24)', async () => {
      installBackend({
        list: list([
          group(makeCoin('c1', { userSubmitted: false }), makeReport('r1')),
          group(makeCoin('c2', { userSubmitted: true }), makeReport('r2')),
        ]),
      });

      renderPage();

      const [fixtures, submitted] = await screen.findAllByTestId('admin-report-coin');
      expect(within(fixtures).getByTestId('admin-report-coin-source')).toHaveTextContent('From fixtures');
      expect(within(fixtures).queryByTestId('admin-report-coin-user-note')).not.toBeInTheDocument();
      expect(within(submitted).getByTestId('admin-report-coin-source')).toHaveTextContent('User-submitted');
      expect(within(submitted).getByTestId('admin-report-coin-user-note')).toHaveTextContent(
        "This coin came from a user submission. If no fixture file has it, the import can't correct it",
      );
    });

    it('words the count pill by filter: "{n} open" under Open, "{n} reports" or "1 report" otherwise (R22)', async () => {
      installBackend({
        list: list([
          group(makeCoin('c1'), makeReport('r1'), makeReport('r2')),
          group(makeCoin('c2'), makeReport('r3')),
        ]),
      });
      const { unmount } = renderPage();
      let counts = (await screen.findAllByTestId('admin-report-coin-count')).map((el) => el.textContent);
      expect(counts).toEqual(['2 open', '1 open']);
      unmount();

      search = 'status=all';
      installBackend({
        list: list([
          group(makeCoin('c1'), makeReport('r1'), makeReport('r2')),
          group(makeCoin('c2'), makeReport('r3')),
        ]),
      });
      renderPage();
      counts = (await screen.findAllByTestId('admin-report-coin-count')).map((el) => el.textContent);
      expect(counts).toEqual(['2 reports', '1 report']);
    });

    it('passes the status filter to the cards: a fixed report shows its reply and a Reopen button', async () => {
      search = 'status=fixed';
      installBackend({
        list: list([
          group(makeCoin('c1'), makeReport('r1', { status: 'fixed', reply: 'Done', resolvedAt: new Date('2026-12-03T00:00:00Z') })),
        ]),
      });

      renderPage();

      const row = await screen.findByTestId('admin-report-row');
      expect(within(row).getByTestId('admin-report-reply')).toHaveTextContent('Done');
      expect(within(row).getByTestId('admin-report-reopen')).toBeInTheDocument();
    });
  });

  describe('resolving (criterion #19, R25)', () => {
    function twoReportsOnOneCoin() {
      const coin = makeCoin('c1');
      return list([group(coin, makeReport('r1'), makeReport('r2', { category: 'year' }))], { openCount: 2 });
    }

    async function markFixed(user: ReturnType<typeof userEvent.setup>, rowIndex = 0, reply = 'Fixed in fixtures') {
      const rows = await screen.findAllByTestId('admin-report-row');
      await user.click(within(rows[rowIndex]).getByTestId('admin-report-mark-fixed'));
      fireEvent.change(within(rows[rowIndex]).getByTestId('admin-report-reply-input'), { target: { value: reply } });
      await user.click(within(rows[rowIndex]).getByTestId('admin-report-reply-confirm'));
    }

    it('sends the PATCH with the status and the reply to the report id', async () => {
      const user = userEvent.setup();
      installBackend({ list: twoReportsOnOneCoin(), openCount: 2 });
      renderPage();

      await markFixed(user, 1, 'Corrected');

      await waitFor(() => expect(backend.patches).toHaveLength(1));
      expect(backend.patches[0].url.endsWith('/admin/reports/r2')).toBe(true);
      expect(backend.patches[0].body).toEqual({ status: 'fixed', reply: 'Corrected' });
    });

    it('keeps the row disabled until the list has refetched, then shows the fresh numbers and announces the result', async () => {
      const user = userEvent.setup();
      let release: () => void = () => {};
      const refetchGate = new Promise<void>((resolve) => {
        release = resolve;
      });
      installBackend({
        list: twoReportsOnOneCoin(),
        openCount: 2,
        refetchGate,
        onPatch: () => {
          backend.list = list([group(makeCoin('c1'), makeReport('r2', { category: 'year' }))], { openCount: 1 });
          backend.openCount = 1;
        },
      });
      renderPage();
      await waitFor(() => expect(screen.getByTestId('admin-tab-reports-open-pill')).toHaveTextContent('2 open'));

      await markFixed(user, 0);

      await waitFor(() => expect(backend.patches).toHaveLength(1));
      await waitFor(() => expect(backend.listUrls.length).toBeGreaterThan(1));
      const rows = screen.getAllByTestId('admin-report-row');
      expect(rows).toHaveLength(2);
      expect(within(rows[0]).getByTestId('admin-report-reply-confirm')).toBeDisabled();
      expect(within(rows[0]).getByTestId('admin-report-reply-input')).toBeDisabled();
      expect(screen.getByTestId('admin-reports-summary')).toHaveTextContent('1 coin · 2 reports · oldest first');
      expect(screen.getByTestId('admin-reports-live')).toBeEmptyDOMElement();

      release();

      await waitFor(() => expect(screen.getAllByTestId('admin-report-row')).toHaveLength(1));
      expect(screen.getByTestId('admin-report-row')).toHaveAttribute('data-report-id', 'r2');
      expect(screen.getByTestId('admin-reports-summary')).toHaveTextContent('1 coin · 1 report · oldest first');
      expect(screen.getByTestId('admin-report-coin-count')).toHaveTextContent('1 open');
      await waitFor(() => expect(screen.getByTestId('admin-tab-reports-open-pill')).toHaveTextContent('1 open'));
      expect(screen.getByTestId('admin-reports-live')).toHaveTextContent('Report marked fixed.');
    });

    it('has a polite live region', async () => {
      installBackend({ list: twoReportsOnOneCoin() });

      renderPage();

      const live = await screen.findByTestId('admin-reports-live');
      expect(live).toHaveAttribute('role', 'status');
      expect(live).toHaveAttribute('aria-live', 'polite');
    });

    it('drops the coin card and shows the empty state once its last report is resolved', async () => {
      const user = userEvent.setup();
      installBackend({
        list: list([group(makeCoin('c1'), makeReport('r1'))], { openCount: 1 }),
        openCount: 1,
        onPatch: () => {
          backend.list = list([], { openCount: 0 });
          backend.openCount = 0;
        },
      });
      renderPage();

      await markFixed(user);

      expect(await screen.findByTestId('admin-reports-empty')).toBeInTheDocument();
      expect(screen.queryByTestId('admin-report-coin')).not.toBeInTheDocument();
      expect(screen.queryByTestId('admin-reports-summary')).not.toBeInTheDocument();
      await waitFor(() => expect(screen.queryByTestId('admin-tab-reports-open-pill')).not.toBeInTheDocument());
    });

    it.each([
      ['admin-report-mark-wont-fix', 'wont_fix', "Report marked won't fix."],
      ['admin-report-mark-duplicate', 'duplicate', 'Report marked duplicate.'],
    ])('%s sends %s and announces it', async (button, status, message) => {
      const user = userEvent.setup();
      installBackend({
        list: twoReportsOnOneCoin(),
        onPatch: () => {
          backend.list = list([group(makeCoin('c1'), makeReport('r2', { category: 'year' }))]);
        },
      });
      renderPage();
      const rows = await screen.findAllByTestId('admin-report-row');

      await user.click(within(rows[0]).getByTestId(button));
      await user.click(within(rows[0]).getByTestId('admin-report-reply-confirm'));

      await waitFor(() => expect(backend.patches).toHaveLength(1));
      expect(backend.patches[0].body).toMatchObject({ status });
      await waitFor(() => expect(screen.getByTestId('admin-reports-live')).toHaveTextContent(message));
    });

    it('reopens from the Fixed filter and announces it', async () => {
      const user = userEvent.setup();
      search = 'status=fixed';
      installBackend({
        list: list([group(makeCoin('c1'), makeReport('r1', { status: 'fixed', reply: 'Done', resolvedAt: new Date('2026-12-03T00:00:00Z') }))]),
        onPatch: () => {
          backend.list = list([]);
        },
      });
      renderPage();

      await user.click(await screen.findByTestId('admin-report-reopen'));

      await waitFor(() => expect(backend.patches).toHaveLength(1));
      expect(backend.patches[0].body).toEqual({ status: 'open' });
      await waitFor(() => expect(screen.getByTestId('admin-reports-live')).toHaveTextContent('Report reopened.'));
      expect(await screen.findByTestId('admin-reports-empty')).toBeInTheDocument();
    });

    it('keeps the form and shows the error on a failed PATCH, and leaves the list as it was', async () => {
      const user = userEvent.setup();
      installBackend({ list: twoReportsOnOneCoin(), patchStatus: 409, patchBody: { message: 'This report has already been resolved' } });
      renderPage();

      await markFixed(user, 0, 'Typed reply');

      const rows = screen.getAllByTestId('admin-report-row');
      expect(await within(rows[0]).findByTestId('admin-report-error')).toHaveTextContent(t('admin.errorConflict'));
      expect(within(rows[0]).getByTestId('admin-report-reply-input')).toHaveValue('Typed reply');
      expect(screen.getAllByTestId('admin-report-row')).toHaveLength(2);
      expect(screen.getByTestId('admin-reports-live')).toBeEmptyDOMElement();
    });
  });
});
