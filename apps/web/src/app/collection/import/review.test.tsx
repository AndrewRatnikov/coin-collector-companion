/**
 * Tests for: CollectionImportPage, Review and Done
 * Contract source: runs/run_20261225_123215/plan.md § Approach §7 and § Interface Contract (Page)
 * Covers criteria: #12, #14, #16, #17, #21, #26, #27, #28, #31, #34, #37, #40
 *
 * CONTRACT_GAP: none.
 *
 * collection-import-api, collection-api, user-sets-api, analytics, auth-token and next/navigation are mocked.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ImportCoinSummary, ImportPreviewResponse, ImportPreviewRow } from '@coin-collector/shared';
import CollectionImportPage from '@/app/collection/import/page';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { getCollection } from '@/lib/collection-api';
import { confirmImport, previewImport } from '@/lib/collection-import-api';
import { getChecklistProgress } from '@/lib/user-sets-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));
vi.mock('@/lib/analytics', () => ({ track: vi.fn() }));
vi.mock('@/lib/auth-token', () => ({ getStoredToken: vi.fn(), setStoredToken: vi.fn(), clearStoredToken: vi.fn() }));
vi.mock('@/lib/collection-api', () => ({ getCollection: vi.fn() }));
vi.mock('@/lib/collection-import-api', () => ({ previewImport: vi.fn(), confirmImport: vi.fn() }));
vi.mock('@/lib/catalog-api', () => ({
  getCatalog: vi.fn(),
  getCatalogFacets: vi.fn(async () => ({ countries: ['USA'], denominations: ['Cent'] })),
}));
vi.mock('@/lib/user-sets-api', () => ({ getChecklistProgress: vi.fn(), createSet: vi.fn() }));

const previewMock = vi.mocked(previewImport);
const confirmMock = vi.mocked(confirmImport);
const progressMock = vi.mocked(getChecklistProgress);

function coin(id: string, owned = false): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1922,
    mintMark: '',
    variety: '',
    name: id,
    owned,
    status: 'approved',
  };
}

function row(line: number, overrides: Partial<ImportPreviewRow> = {}): ImportPreviewRow {
  return {
    line,
    values: ['1922', 'USA', 'Cent'],
    status: 'matched',
    reason: null,
    coin: coin(`coin-${line}`),
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

const MATCHED = row(2);
const AMBIGUOUS = row(3, {
  status: 'ambiguous',
  reason: 'multiple_matches',
  coin: null,
  candidates: [coin('cand-1'), coin('cand-2')],
});
const UNMATCHED = row(4, {
  status: 'unmatched',
  reason: 'no_such_coin',
  coin: null,
  parsed: {
    country: 'USA',
    countryRaw: 'USA',
    denomination: 'Cent',
    denominationRaw: 'Cent',
    year: 1922,
    mintMark: '',
    variety: '',
  },
});

function response(rows: ImportPreviewRow[], overrides: Partial<ImportPreviewResponse> = {}): ImportPreviewResponse {
  return {
    headers: ['Year', 'Country', 'Denomination'],
    delimiter: ',',
    mapping: { year: 0, country: 1, denomination: 2 },
    rows,
    summary: {
      total: rows.length,
      matched: rows.filter((r) => r.status === 'matched').length,
      alreadyOwned: rows.filter((r) => r.alreadyOwned).length,
      duplicateInFile: 0,
      ambiguous: 0,
      unmatched: 0,
      invalid: 0,
      toImport: 0,
    },
    warnings: [],
    ...overrides,
  };
}

const UNKNOWN_COLUMNS = response(
  [row(2, { values: ['USA', 'Cent', '1922'], status: 'invalid', reason: 'denomination_missing', coin: null })],
  {
    headers: ['Land', 'Wert', 'Jahr'],
    mapping: { country: 0 },
    warnings: [{ line: 2, code: 'grade_not_recognised', value: 'AG' }],
  },
);

function stubDesktop() {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: true,
    media,
    onchange: null,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    addListener: () => undefined,
    removeListener: () => undefined,
    dispatchEvent: () => false,
  }));
}

async function reach(preview: ImportPreviewResponse, fileName = 'coins.csv') {
  previewMock.mockResolvedValueOnce(preview);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <CollectionImportPage />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  await user.upload(await screen.findByTestId('import-file-input'), new File(['a\n'], fileName, { type: 'text/csv' }));
  await user.click(screen.getByTestId('import-upload-submit'));
  await screen.findByTestId('import-file-line');
  return user;
}

const status = () => screen.getByTestId('import-bar-status');
const section = (name: string) => screen.getByTestId(`import-section-${name}`);
const sectionToggle = (name: string) => within(section(name)).getByTestId('import-section-toggle');
const after = (first: HTMLElement, second: HTMLElement) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING);

beforeEach(() => {
  localStorage.clear();
  vi.unstubAllGlobals();
  previewMock.mockReset();
  confirmMock.mockReset();
  confirmMock.mockResolvedValue({ requested: 1, created: 1, alreadyOwned: 0, submitted: 0, ownedExisting: 0, skipped: [] });
  progressMock.mockReset();
  progressMock.mockResolvedValue([{ id: 'c1', name: 'Wheat Cents', ownedCount: 1, coinCount: 142, yourSetId: null }]);
  vi.mocked(getStoredToken).mockReturnValue('tok-abc');
  vi.mocked(getCollection).mockResolvedValue([]);
});

describe('file line', () => {
  it.each([
    [[MATCHED], 'first.csv', '1 row'],
    [[MATCHED, AMBIGUOUS, UNMATCHED], 'second.csv', '3 rows'],
  ])('names the file, its row count and source', async (rows, fileName, count) => {
    await reach(response(rows), fileName);

    expect(screen.getByTestId('import-file-name')).toHaveTextContent(fileName);
    expect(screen.getByTestId('import-file-rows')).toHaveTextContent(count);
    expect(screen.getByTestId('import-file-source')).toHaveTextContent('A spreadsheet');
    expect(screen.queryByTestId('import-file-duplicates')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-choose-another')).toHaveTextContent('Choose another file');
    expect(screen.getByTestId('import-step-matches')).toHaveTextContent('Review');
  });

  it('says "from {app}" for an app source and counts one duplicate', async () => {
    previewMock.mockResolvedValueOnce(
      response([MATCHED], { summary: { ...response([MATCHED]).summary, duplicateInFile: 1 } }),
    );
    const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <CollectionImportPage />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId('import-source-colnect'));
    await user.upload(screen.getByTestId('import-file-input'), new File(['a\n'], 'c.csv', { type: 'text/csv' }));
    await user.click(screen.getByTestId('import-upload-submit'));

    expect(await screen.findByTestId('import-file-source')).toHaveTextContent('from Colnect');
    expect(screen.getByTestId('import-file-duplicates')).toHaveTextContent('1 duplicate');
  });

  it('comes before the columns card, the warnings, the sections and the bar', async () => {
    await reach(
      response([MATCHED, AMBIGUOUS], { warnings: [{ line: 2, code: 'grade_not_recognised', value: 'AG' }] }),
    );

    const order = [
      'import-file-line',
      'import-columns-card',
      'import-warnings',
      'import-review-sections',
      'import-bar',
    ].map((id) => screen.getByTestId(id));
    for (let i = 1; i < order.length; i += 1) expect(after(order[i - 1], order[i])).toBe(true);
  });
});

describe('missing columns', () => {
  it('shows only the open card, no sections or warnings, and a bar with Start over', async () => {
    await reach(UNKNOWN_COLUMNS);

    expect(screen.getByTestId('import-columns-missing-alert')).toHaveTextContent(
      'Still needed: Denomination and Year or Coin.',
    );
    expect(screen.queryByTestId('import-review-sections')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-warnings')).not.toBeInTheDocument();
    expect(status()).toHaveTextContent('2 fields still needed');
    expect(screen.getByTestId('import-start-over')).toBeInTheDocument();
    expect(screen.queryByTestId('import-next')).not.toBeInTheDocument();
    expect(screen.queryByTestId('import-confirm')).not.toBeInTheDocument();
  });

  it('re-reads with the chosen columns and source, shows the sections and focuses the first heading', async () => {
    const user = await reach(UNKNOWN_COLUMNS);
    previewMock.mockResolvedValueOnce(response([MATCHED, AMBIGUOUS]));

    await user.selectOptions(screen.getByTestId('import-mapping-denomination'), '1');
    await user.selectOptions(screen.getByTestId('import-mapping-year'), '2');
    await user.click(screen.getByTestId('import-columns-use'));

    await screen.findByTestId('import-review-sections');
    expect(previewMock.mock.calls[1][1]).toEqual({ country: 0, denomination: 1, year: 2 });
    expect(previewMock.mock.calls[1][2]).toBe('spreadsheet');
    await waitFor(() => {
      expect(within(section('decisions')).getByTestId('import-section-heading')).toHaveFocus();
    });
  });
});

describe('focus', () => {
  it('goes to the title after reading, then to each step heading', async () => {
    const user = await reach(response([MATCHED, UNMATCHED]));
    await waitFor(() => {
      expect(screen.getByTestId('import-title')).toHaveFocus();
    });

    await user.click(screen.getByTestId('import-next'));
    expect(screen.getByTestId('import-own-heading')).toHaveFocus();
    await user.click(screen.getByTestId('import-back'));
    expect(screen.getByTestId('import-title')).toHaveFocus();
    await user.click(screen.getByTestId('import-next'));
    await user.click(screen.getByTestId('import-confirm'));

    expect(await screen.findByTestId('import-result-title')).toHaveFocus();
  });

  it('tabs through Review in the order of the page, the bar last', async () => {
    const user = await reach(response([MATCHED, AMBIGUOUS, UNMATCHED]));
    const picked = within(section('decisions')).getAllByTestId('import-row-candidate')[0];
    await user.click(picked);
    screen.getByTestId('import-choose-another').focus();

    const expected = [
      screen.getByTestId('import-columns-toggle'),
      sectionToggle('decisions'),
      picked,
      within(section('decisions')).getByTestId('import-row-skip'),
      within(section('decisions')).getByTestId('import-row-reset'),
      sectionToggle('not-in-catalog'),
      sectionToggle('ready'),
      screen.getByTestId('import-start-over'),
      screen.getByTestId('import-next'),
    ];
    for (const element of expected) {
      await user.tab();
      expect(element).toHaveFocus();
    }
  });

  it('keeps sections open across step 2 and back', async () => {
    const user = await reach(response([MATCHED, UNMATCHED]));
    await user.click(sectionToggle('ready'));

    await user.click(screen.getByTestId('import-next'));
    await user.click(screen.getByTestId('import-back'));

    expect(sectionToggle('ready')).toHaveAttribute('aria-expanded', 'true');
  });
});

describe('bar and confirm', () => {
  it('counts ready, not in the catalog and undecided, in the phone form', async () => {
    const user = await reach(response([MATCHED, AMBIGUOUS, UNMATCHED]));
    expect(status()).toHaveTextContent('1 coin ready to import · 1 row not in the catalog · 1 need a decision');

    await user.click(within(section('decisions')).getAllByTestId('import-row-candidate')[1]);

    await waitFor(() => {
      expect(status()).toHaveTextContent(/^2 coins ready to import · 1 row not in the catalog$/);
    });
  });

  it('uses the long form on desktop', async () => {
    stubDesktop();
    await reach(response([MATCHED, AMBIGUOUS]));

    expect(status()).toHaveTextContent('1 coin ready to import · 1 still needs a decision');
  });

  it('confirms with rows left undecided, which are not sent and nothing is saved before', async () => {
    const user = await reach(response([MATCHED, AMBIGUOUS]));
    expect(confirmMock).not.toHaveBeenCalled();
    expect(progressMock).not.toHaveBeenCalled();

    await user.click(screen.getByTestId('import-confirm'));

    await screen.findByTestId('import-result');
    expect(confirmMock).toHaveBeenCalledTimes(1);
    expect(confirmMock.mock.calls[0][0]).toEqual(['coin-2']);
    expect(screen.getByTestId('import-result-not-imported-title')).toHaveTextContent('1 row was not imported');
  });

  it('keeps the Nothing to import card with Already owned closed below it', async () => {
    await reach(response([row(2, { coin: coin('mine', true), alreadyOwned: true })]));

    expect(screen.getByTestId('import-all-owned')).toBeInTheDocument();
    expect(sectionToggle('owned')).toHaveAttribute('aria-expanded', 'false');
    expect(after(screen.getByTestId('import-all-owned'), section('owned'))).toBe(true);
    expect(status()).toHaveTextContent('Nothing to import');
    expect(screen.getByTestId('import-bar-import-another')).toBeInTheDocument();
  });

  it('notes that nothing matched', async () => {
    await reach(response([UNMATCHED]));

    expect(screen.getByTestId('import-none-matched')).toHaveTextContent('None of your rows matched a catalog coin.');
    expect(screen.getByTestId('import-next')).toBeInTheDocument();
  });
});

describe('Done', () => {
  async function toDone() {
    const user = await reach(response([MATCHED, AMBIGUOUS]));
    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-result');
    return user;
  }

  it('shows the counts, then the checklists, then the rows not imported', async () => {
    await toDone();

    const checklists = await screen.findByTestId('import-checklists');
    expect(progressMock).toHaveBeenCalledTimes(1);
    expect(after(screen.getByTestId('import-result-counts'), checklists)).toBe(true);
    expect(after(checklists, screen.getByTestId('import-result-not-imported'))).toBe(true);
    expect(checklists).toHaveTextContent('You own 1 of 142');
  });

  it('shows skeletons while the checklists load, with the rest of Done already there', async () => {
    progressMock.mockReturnValue(new Promise(() => undefined));
    await toDone();

    expect(screen.getAllByTestId('import-checklists-skeleton').length).toBeGreaterThan(0);
    expect(screen.getByTestId('import-result-collection-link')).toBeInTheDocument();
  });

  it('leaves the section out when the request fails, keeping the rest', async () => {
    progressMock.mockRejectedValue(new ApiError(404, 'Not Found'));
    await toDone();

    await waitFor(() => {
      expect(screen.queryByTestId('import-checklists-skeleton')).not.toBeInTheDocument();
    });
    expect(screen.queryByTestId('import-checklists')).not.toBeInTheDocument();
    expect(screen.getByTestId('import-result-counts')).toBeInTheDocument();
    expect(screen.getByTestId('import-result-not-imported')).toBeInTheDocument();
    expect(screen.getByTestId('import-result-again')).toBeInTheDocument();
  });
});
