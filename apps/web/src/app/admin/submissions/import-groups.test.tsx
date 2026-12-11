/**
 * Tests for: admin source filter and import groups on AdminSubmissionsPage
 *            (AdminSourceFilter, AdminImportGroups)
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract → Admin web and § Approach 9
 * Covers criteria: #28, #29, #30 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * fetch is stubbed with a small in-memory backend, so the real hooks (and their invalidation) run.
 * jsdom has no matchMedia, so Approve all opens the dialog unless a test stubs a desktop width.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import AdminSubmissionsPage from '@/app/admin/submissions/page';
import { setStoredToken } from '@/lib/auth-token';

const replaceMock = vi.fn();
let search = '';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
  useSearchParams: () => new URLSearchParams(search),
}));

interface Group {
  country: string;
  denomination: string;
  count: number;
}

function item(id: string, country: string, denomination: string, submissionSource: 'form' | 'import') {
  return {
    id,
    country,
    denomination,
    name: `${country} ${denomination}`,
    year: 1967,
    mintMark: '',
    variety: '',
    isKeyDate: false,
    status: 'pending',
    rejectionReason: null,
    submitterEmail: 'submitter@example.com',
    possibleDuplicate: null,
    submissionSource,
  };
}

const ITEMS = [
  item('coin-1', 'Canada', '1 Cent', 'import'),
  item('coin-2', 'Canada', '1 Cent', 'import'),
  item('coin-3', 'Canada', '1 Cent', 'form'),
  item('coin-4', 'Mexico', '1 Peso', 'import'),
];

const GROUPS: Group[] = [
  { country: 'Canada', denomination: '1 Cent', count: 2 },
  { country: 'Mexico', denomination: '1 Peso', count: 1 },
];

function installBackend(options: { groups?: Group[]; groupsStatus?: number; approveStatus?: number } = {}) {
  let groups = options.groups ?? GROUPS;
  const approvals: unknown[] = [];
  const urls: string[] = [];
  const respond = (status: number, body: unknown) => ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      urls.push(url);
      if (url.includes('/admin/coins/approve-group')) {
        const body = JSON.parse(init?.body as string) as { country: string; denomination: string };
        approvals.push(body);
        if (options.approveStatus) return respond(options.approveStatus, { message: 'error' });
        const approved = groups.find((g) => g.country === body.country)?.count ?? 0;
        groups = groups.filter((g) => g.country !== body.country);
        return respond(200, { count: approved });
      }
      if (url.includes('/admin/coins/import-groups')) {
        return options.groupsStatus ? respond(options.groupsStatus, { message: 'error' }) : respond(200, groups);
      }
      return respond(200, { items: ITEMS, page: 1, limit: 50, total: ITEMS.length });
    }),
  );
  return { approvals, urls };
}

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <AdminSubmissionsPage />
    </QueryClientProvider>,
  );
  return userEvent.setup();
}

function stubDesktop() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: true,
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  );
}

const findGroups = () => screen.findAllByTestId('admin-import-group');

describe('AdminSubmissionsPage source filter and import groups', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    search = '';
    setStoredToken('tok-admin');
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it.each([
    ['', 'admin-source-form'],
    ['source=import', 'admin-source-import'],
    ['source=all', 'admin-source-all'],
    ['source=bogus', 'admin-source-form'],
  ])('reads the source from the URL %j', async (query, checked) => {
    search = query;
    installBackend();

    renderPage();

    const filter = await screen.findByTestId('admin-source-filter');
    expect(filter).toHaveAttribute('role', 'radiogroup');
    for (const id of ['admin-source-form', 'admin-source-import', 'admin-source-all']) {
      expect(screen.getByTestId(id)).toHaveAttribute('role', 'radio');
      expect(screen.getByTestId(id)).toHaveAttribute('aria-checked', String(id === checked));
    }
  });

  it('writes the chosen source to the URL, by click and by arrow key', async () => {
    installBackend();
    const user = renderPage();

    await user.click(await screen.findByTestId('admin-source-import'));
    expect(replaceMock.mock.calls.at(-1)?.[0]).toBe('/admin/submissions?source=import');

    replaceMock.mockClear();
    screen.getByTestId('admin-source-form').focus();
    await user.keyboard('{ArrowRight}');
    expect(replaceMock.mock.calls.at(-1)?.[0]).toBe('/admin/submissions?source=import');
  });

  it('goes back to the bare URL for Form', async () => {
    search = 'source=all';
    installBackend();
    const user = renderPage();

    await user.click(await screen.findByTestId('admin-source-form'));

    expect(replaceMock.mock.calls.at(-1)?.[0]).toBe('/admin/submissions');
  });

  it('shows no groups for the Form source', async () => {
    const { urls } = installBackend();
    renderPage();

    await screen.findAllByTestId('admin-submission-item');

    expect(screen.queryByTestId('admin-import-groups')).not.toBeInTheDocument();
    expect(urls.some((url) => url.includes('import-groups'))).toBe(false);
  });

  it('lists the groups with their counts for the Import source', async () => {
    search = 'source=import';
    const { urls } = installBackend();
    renderPage();

    const groups = await findGroups();

    expect(groups).toHaveLength(2);
    expect(within(groups[0]).getByTestId('admin-import-group-label')).toHaveTextContent('Canada · 1 Cent');
    expect(within(groups[0]).getByTestId('admin-import-group-count')).toHaveTextContent('2');
    expect(within(groups[1]).getByTestId('admin-import-group-label')).toHaveTextContent('Mexico · 1 Peso');
    expect(screen.getByTestId('admin-import-groups-title')).toBeInTheDocument();
    expect(urls.some((url) => url.includes('source=import'))).toBe(true);
  });

  it('shows the empty state of the groups', async () => {
    search = 'source=all';
    installBackend({ groups: [] });
    renderPage();

    expect(await screen.findByTestId('admin-import-groups-empty')).toHaveTextContent(
      'No import submissions are waiting for review.',
    );
  });

  it('shows an error when the groups cannot be loaded', async () => {
    search = 'source=import';
    installBackend({ groupsStatus: 500 });
    renderPage();

    expect(await screen.findByTestId('admin-import-groups-error')).toBeInTheDocument();
    expect(screen.queryByTestId('admin-import-group')).not.toBeInTheDocument();
  });

  it('shows ten groups, then the rest on request', async () => {
    search = 'source=import';
    installBackend({
      groups: Array.from({ length: 11 }, (_, i) => ({ country: `Land ${i}`, denomination: 'Unit', count: 1 })),
    });
    const user = renderPage();

    expect(await findGroups()).toHaveLength(10);
    await user.click(screen.getByTestId('admin-import-groups-show-more'));
    expect(screen.getAllByTestId('admin-import-group')).toHaveLength(11);
  });

  it("filters the list to the import coins of the shown group", async () => {
    search = 'source=all';
    installBackend();
    const user = renderPage();
    const groups = await findGroups();
    await waitFor(() => expect(screen.getAllByTestId('admin-submission-item')).toHaveLength(4));

    await user.click(within(groups[0]).getByTestId('admin-import-group-show'));

    expect(screen.getAllByTestId('admin-submission-item')).toHaveLength(2);
    expect(screen.getByTestId('admin-submissions-list-heading')).toHaveTextContent('Canada · 1 Cent · 2 pending');
  });

  it('asks in a dialog on a phone and approves only after confirming', async () => {
    search = 'source=import';
    const { approvals } = installBackend();
    const user = renderPage();
    const groups = await findGroups();

    await user.click(within(groups[0]).getByTestId('admin-import-group-approve'));
    const dialog = screen.getByTestId('admin-approve-group-dialog');
    expect(dialog).toHaveTextContent('Approve 2 coins?');
    await user.click(screen.getByTestId('admin-approve-group-dialog-cancel'));
    expect(screen.queryByTestId('admin-approve-group-dialog')).not.toBeInTheDocument();
    expect(approvals).toEqual([]);

    await user.click(within(groups[0]).getByTestId('admin-import-group-approve'));
    expect(screen.getByTestId('admin-approve-group-dialog-confirm')).toHaveTextContent('Approve 2 coins');
    await user.click(screen.getByTestId('admin-approve-group-dialog-confirm'));

    await waitFor(() => expect(approvals).toEqual([{ country: 'Canada', denomination: '1 Cent' }]));
    expect(await screen.findByTestId('admin-import-groups-status')).toHaveTextContent('Approved 2 coins.');
    await waitFor(() => expect(screen.getAllByTestId('admin-import-group')).toHaveLength(1));
  });

  it('asks inline on a desktop, with focus on Cancel and back to Approve all', async () => {
    stubDesktop();
    search = 'source=import';
    const { approvals } = installBackend();
    const user = renderPage();
    const groups = await findGroups();
    const approve = within(groups[1]).getByTestId('admin-import-group-approve');

    await user.click(approve);

    const panel = screen.getByTestId('admin-import-group-panel');
    expect(panel).toHaveAttribute('role', 'group');
    expect(panel).toHaveTextContent('Approve 1 coin?');
    expect(panel).toHaveTextContent('Mexico · 1 Peso');
    expect(screen.queryByTestId('admin-approve-group-dialog')).not.toBeInTheDocument();
    expect(screen.getByTestId('admin-import-group-panel-cancel')).toHaveFocus();

    await user.click(screen.getByTestId('admin-import-group-panel-cancel'));
    expect(screen.queryByTestId('admin-import-group-panel')).not.toBeInTheDocument();
    expect(within(groups[1]).getByTestId('admin-import-group-approve')).toHaveFocus();
    expect(approvals).toEqual([]);

    await user.click(within(groups[1]).getByTestId('admin-import-group-approve'));
    await user.click(screen.getByTestId('admin-import-group-panel-confirm'));

    await waitFor(() => expect(approvals).toEqual([{ country: 'Mexico', denomination: '1 Peso' }]));
    expect(await screen.findByTestId('admin-import-groups-status')).toHaveTextContent('Approved 1 coin.');
  });

  it('keeps the question open with an error when approving fails', async () => {
    stubDesktop();
    search = 'source=import';
    installBackend({ approveStatus: 500 });
    const user = renderPage();
    const groups = await findGroups();

    await user.click(within(groups[0]).getByTestId('admin-import-group-approve'));
    await user.click(screen.getByTestId('admin-import-group-panel-confirm'));

    const error = await screen.findByTestId('admin-import-group-approve-error');
    expect(error).toHaveAttribute('role', 'alert');
    expect(error).toHaveTextContent('Something went wrong. Please try again.');
    expect(screen.getByTestId('admin-import-group-panel')).toBeInTheDocument();
    expect(screen.getByTestId('admin-import-group-panel-confirm')).toBeEnabled();
  });
});
