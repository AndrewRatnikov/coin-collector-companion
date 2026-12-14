/**
 * Tests for: CollectionImportPage (/collection/import), including ImportPreviewTable through the page
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract
 *                   (Page: /collection/import, Component: ImportPreviewTable, Component: ImportMappingForm)
 *                   and runs/run_20261104_064643/plan.md § Interface Contract
 *                   (Page: app/collection/import/page.tsx, ImportWarnings, ImportPreviewTable, ImportMappingForm)
 *                   and runs/run_20261211_063437/plan.md § Interface Contract
 *                   (Page: CollectionImportPage, ImportStepper, ImportSelectionBar, ImportPreviewTable)
 *                   and runs/run_20261212_220243/plan.md § Interface Contract
 *                   (Page: /collection/import, Web lib: import comparison, Components: import, IMPORT_MAX_FILE_BYTES)
 * Covers criteria: #1, #3, #9 (web side), #13, #21, #24, #25, #26 (from runs/run_20261005_212015/prd.md);
 *                  #3, #6, #7, #8, #9, #10, #11 (grades, from runs/run_20261104_064643/prd.md);
 *                  #13, #20, #21, #23, #24 (step 1 and done screen, from runs/run_20261211_063437/prd.md);
 *                  R6, R33, R34, R35, R36, R39, R40 (from runs/run_20261212_220243/prd.md): the 5 MB limit, counts,
 *                  the notice, the fallback without the collection, the default currency, confirm and the Done hints
 * Fixture-only change (run_20261203_215929): catalogCoin() spreads NO_COIN_PHOTOS.
 * The step 2 flow itself is covered in own-coins.test.tsx.
 *
 * CONTRACT_GAP: none.
 *
 * Mocks: @/lib/collection-import-api (previewImport, confirmImport), @/lib/collection-api (getCollection),
 * @/lib/catalog-api (getCatalog, getCatalogFacets), @/lib/auth-token (getStoredToken), next/navigation. Mocked
 * preview rows use `line` values 2..7. The summary counts in the mocked server responses are deliberately
 * different from each other, and the server's own `toImport` is deliberately inconsistent with the rows, to
 * prove that import-summary-to-import is computed live on the client. getCollection resolves an empty
 * collection by default (loaded, nothing stored).
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  IMPORT_MAX_FILE_BYTES,
  NO_COIN_PHOTOS,
  type CatalogCoin,
  type ImportCoinSummary,
  type ImportConfirmResponse,
  type ImportPreviewResponse,
  type ImportPreviewRow,
  type ImportRowDetails,
  type OwnershipItem,
} from '@coin-collector/shared';
import CollectionImportPage from '@/app/collection/import/page';
import { ApiError } from '@/lib/api-client';
import { getCatalog, getCatalogFacets } from '@/lib/catalog-api';
import { getCollection } from '@/lib/collection-api';
import { confirmImport, previewImport } from '@/lib/collection-import-api';
import { getStoredToken } from '@/lib/auth-token';
import { LAST_CURRENCY_STORAGE_KEY } from '@/lib/last-currency';

const replaceMock = vi.fn();

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: replaceMock }),
}));

vi.mock('@/lib/auth-token', () => ({
  getStoredToken: vi.fn(),
  setStoredToken: vi.fn(),
  clearStoredToken: vi.fn(),
}));

vi.mock('@/lib/collection-import-api', () => ({
  previewImport: vi.fn(),
  confirmImport: vi.fn(),
}));

vi.mock('@/lib/collection-api', () => ({
  getCollection: vi.fn(),
}));

vi.mock('@/lib/catalog-api', () => ({
  getCatalog: vi.fn(),
  getCatalogFacets: vi.fn(),
}));

const getStoredTokenMock = vi.mocked(getStoredToken);
const previewImportMock = vi.mocked(previewImport);
const confirmImportMock = vi.mocked(confirmImport);
const getCatalogMock = vi.mocked(getCatalog);
const getCatalogFacetsMock = vi.mocked(getCatalogFacets);
const getCollectionMock = vi.mocked(getCollection);

function coinSummary(id: string, overrides: Partial<ImportCoinSummary> = {}): ImportCoinSummary {
  return {
    id,
    country: 'USA',
    denomination: 'Cent',
    year: 1950,
    mintMark: 'D',
    variety: '',
    name: `Coin ${id}`,
    owned: false,
    status: 'approved',
    ...overrides,
  };
}

const COIN_A = coinSummary('coin-a'); // USA Cent (1950 D)
const COIN_OWNED = coinSummary('coin-owned', { year: 1951, mintMark: 'S', owned: true }); // USA Cent (1951 S)
const COIN_OWNED_2 = coinSummary('coin-owned-2', { year: 1952, mintMark: 'S', owned: true }); // USA Cent (1952 S)
const CAND_1 = coinSummary('cand-1', { year: 1955, mintMark: '', variety: '' }); // USA Cent (1955)
const CAND_2 = coinSummary('cand-2', { year: 1955, mintMark: '', variety: 'Doubled Die' }); // USA Cent (1955), Doubled Die

function row(overrides: Partial<ImportPreviewRow> & Pick<ImportPreviewRow, 'line'>): ImportPreviewRow {
  return {
    values: ['x'],
    status: 'matched',
    reason: null,
    coin: null,
    candidates: [],
    alreadyOwned: false,
    duplicateOfLine: null,
    grade: null,
    parsed: null,
    ...overrides,
  };
}

function confirmResponse(overrides: Partial<ImportConfirmResponse> = {}): ImportConfirmResponse {
  return { requested: 2, created: 1, alreadyOwned: 1, submitted: 0, ownedExisting: 0, skipped: [], ...overrides };
}

const ROW_MATCHED = row({ line: 2, values: ['1950', 'USA', 'Cent', 'D'], coin: COIN_A });
const ROW_OWNED = row({
  line: 3,
  values: ['1951', 'USA', 'Cent', 'S'],
  coin: COIN_OWNED,
  alreadyOwned: true,
});
const ROW_DUPLICATE = row({ line: 4, values: ['1950', 'USA', 'penny', 'D'], coin: COIN_A, duplicateOfLine: 2 });
const ROW_AMBIGUOUS = row({
  line: 5,
  values: ['1955', 'USA', 'Cent', ''],
  status: 'ambiguous',
  reason: 'multiple_matches',
  candidates: [CAND_1, CAND_2],
});
const ROW_UNMATCHED = row({
  line: 6,
  values: ['1960', 'USA', 'Cent', 'D'],
  status: 'unmatched',
  reason: 'no_such_coin',
  parsed: {
    country: 'USA',
    countryRaw: 'USA',
    denomination: 'Cent',
    denominationRaw: 'Cent',
    year: 1960,
    mintMark: 'D',
    variety: '',
  },
});
const ROW_INVALID = row({
  line: 7,
  values: ['', 'USA', 'Cent', 'D'],
  status: 'invalid',
  reason: 'year_missing',
});

function previewResponse(
  rows: ImportPreviewRow[],
  overrides: Partial<ImportPreviewResponse> = {},
): ImportPreviewResponse {
  return {
    headers: ['Year', 'Country', 'Denomination', 'Mint'],
    delimiter: ',',
    mapping: { year: 0, country: 1, denomination: 2 },
    rows,
    summary: {
      total: 60,
      matched: 7,
      alreadyOwned: 2,
      duplicateInFile: 3,
      ambiguous: 4,
      unmatched: 5,
      invalid: 6,
      toImport: 99,
    },
    warnings: [],
    ...overrides,
  };
}

const MIXED_ROWS = [ROW_MATCHED, ROW_OWNED, ROW_DUPLICATE, ROW_AMBIGUOUS, ROW_UNMATCHED, ROW_INVALID];
// Same rows without the duplicate of coin-a, so skipping row 2 really removes coin-a from the import.
const ROWS_WITHOUT_DUPLICATE = [ROW_MATCHED, ROW_OWNED, ROW_AMBIGUOUS, ROW_UNMATCHED, ROW_INVALID];

// Grade fixtures: the Grade column is the 5th header (index 4) and is mapped.
const GRADE_HEADERS = ['Year', 'Country', 'Denomination', 'Mint', 'Grade'];
const GRADE_MAPPING = { year: 0, country: 1, denomination: 2, grade: 4 };

function gradeResponse(rows: ImportPreviewRow[], overrides: Partial<ImportPreviewResponse> = {}) {
  return previewResponse(rows, { headers: GRADE_HEADERS, mapping: GRADE_MAPPING, ...overrides });
}

// Detail fixtures: Copies, Total paid, Currency and Notes are columns 4 to 7 and all mapped.
const DETAIL_HEADERS = ['Year', 'Country', 'Denomination', 'Mint', 'Copies', 'Total paid', 'Currency', 'Notes'];
const DETAIL_MAPPING = { year: 0, country: 1, denomination: 2, copies: 4, totalPaid: 5, currency: 6, note: 7 };

function detailResponse(rows: ImportPreviewRow[], overrides: Partial<ImportPreviewResponse> = {}) {
  return previewResponse(rows, { headers: DETAIL_HEADERS, mapping: DETAIL_MAPPING, ...overrides });
}

function details(
  quantity: number | null,
  pricePaid: string | null = null,
  currency: ImportRowDetails['currency'] = null,
  note: string | null = null,
): ImportRowDetails {
  return { quantity, pricePaid, currency, note };
}

function withDetails(base: ImportPreviewRow, value: ImportRowDetails, grade: ImportPreviewRow['grade'] = base.grade) {
  return { ...base, details: value, grade };
}

function csvFile(name = 'c.csv') {
  return new File(['Year,Country,Denomination,Mint\n1950,USA,Cent,D\n'], name, { type: 'text/csv' });
}

function catalogCoin(overrides: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'found-1',
    country: 'USA',
    denomination: 'Cent',
    year: 1960,
    mintMark: 'D',
    variety: '',
    name: 'Lincoln Memorial Cent',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...overrides,
  };
}

function stored(coinId: string, values: Partial<OwnershipItem> = {}): OwnershipItem {
  return {
    coinId,
    coin: catalogCoin({ id: coinId }),
    ownedAt: new Date('2026-01-02T00:00:00.000Z'),
    grade: null,
    ...values,
  };
}

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CollectionImportPage />
    </QueryClientProvider>,
  );
  return { queryClient, user: userEvent.setup() };
}

type User = ReturnType<typeof userEvent.setup>;

async function uploadAndPreview(user: User, file: File = csvFile()) {
  await user.upload(await screen.findByTestId('import-file-input'), file);
  await user.click(screen.getByTestId('import-upload-submit'));
}

async function reachPreview(user: User, rows: ImportPreviewRow[] = MIXED_ROWS) {
  previewImportMock.mockResolvedValue(previewResponse(rows));
  await uploadAndPreview(user);
  await screen.findByTestId('import-summary');
}

async function reachPreviewWith(user: User, response: ImportPreviewResponse) {
  previewImportMock.mockResolvedValue(response);
  await uploadAndPreview(user);
  await screen.findByTestId('import-summary');
}

/** Goes through step 2 when the file has rows for it, then presses Confirm import. */
async function confirmFromBar(user: User) {
  const next = screen.queryByTestId('import-next');
  if (next) await user.click(next);
  await user.click(screen.getByTestId('import-confirm'));
}

function rowEl(line: number): HTMLElement {
  return screen.getByTestId(`import-row-${line}`);
}

function textOf(testId: string): string | null {
  return screen.getByTestId(testId).textContent;
}

function captureDownloads() {
  const blobs: Blob[] = [];
  const names: string[] = [];
  Object.defineProperty(URL, 'createObjectURL', {
    configurable: true,
    writable: true,
    value: (blob: Blob) => {
      blobs.push(blob);
      return 'blob:rows';
    },
  });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, writable: true, value: () => undefined });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download);
  });
  return { blobs, names, restore: () => click.mockRestore() };
}

function readBlob(blob: Blob): Promise<string> {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.readAsText(blob);
  });
}

describe('CollectionImportPage', () => {
  beforeEach(() => {
    localStorage.clear();
    replaceMock.mockClear();
    previewImportMock.mockReset();
    confirmImportMock.mockReset();
    getCatalogMock.mockReset();
    getCatalogMock.mockResolvedValue({ items: [], page: 1, limit: 50, total: 0 });
    getCatalogFacetsMock.mockReset();
    getCatalogFacetsMock.mockResolvedValue({ countries: ['USA'], denominations: ['Cent'] });
    getCollectionMock.mockReset();
    getCollectionMock.mockResolvedValue([]);
    getStoredTokenMock.mockReset();
    getStoredTokenMock.mockReturnValue('tok-abc');
  });

  describe('auth gating (criterion #1)', () => {
    it('redirects an anonymous visitor to /login and does not render the page', async () => {
      getStoredTokenMock.mockReturnValue(null);
      renderPage();

      await waitFor(() => {
        expect(replaceMock).toHaveBeenCalledWith('/login');
      });
      expect(screen.getByTestId('require-auth-pending')).toBeInTheDocument();
      expect(screen.queryByTestId('collection-import-page')).not.toBeInTheDocument();
    });

    it('renders the upload step for a logged-in user without redirecting', async () => {
      renderPage();

      expect(await screen.findByTestId('collection-import-page')).toBeInTheDocument();
      expect(replaceMock).not.toHaveBeenCalled();
      expect(screen.getByTestId('import-file-input')).toBeInTheDocument();
      expect(screen.getByTestId('import-upload-submit')).toBeInTheDocument();
      expect(screen.queryByTestId('import-summary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-result')).not.toBeInTheDocument();
    });
  });

  describe('upload step (criterion #9)', () => {
    it('shows the limits hint and a CSV-only file input', async () => {
      renderPage();
      await screen.findByTestId('collection-import-page');

      expect(screen.getByTestId('import-limits-hint')).toHaveTextContent('CSV only, up to 5 MB and 2,000 rows.');
      const input = screen.getByTestId('import-file-input');
      expect(input).toHaveAttribute('type', 'file');
      expect(input).toHaveAttribute('accept', '.csv,text/csv');
    });

    it('shows "Choose a CSV file first." and sends no request when no file is selected', async () => {
      const { user } = renderPage();
      await user.click(await screen.findByTestId('import-upload-submit'));

      expect(screen.getByTestId('import-upload-error')).toHaveTextContent('Choose a CSV file first.');
      expect(previewImportMock).not.toHaveBeenCalled();
    });

    it('the client limit is 5 MB', () => {
      expect(IMPORT_MAX_FILE_BYTES).toBe(5 * 1024 * 1024);
    });

    it('rejects a file over 5 MB on the client without sending a request', async () => {
      const { user } = renderPage();
      const big = new File([new Uint8Array(IMPORT_MAX_FILE_BYTES + 1)], 'big.csv', { type: 'text/csv' });

      await uploadAndPreview(user, big);

      expect(screen.getByTestId('import-upload-error')).toHaveTextContent('The file is larger than 5 MB.');
      expect(previewImportMock).not.toHaveBeenCalled();
    });

    it('accepts a file of 2 MB, which the old 1 MB limit refused', async () => {
      const { user } = renderPage();
      const twoMb = new File([new Uint8Array(2 * 1024 * 1024)], 'notes.csv', { type: 'text/csv' });
      previewImportMock.mockResolvedValue(previewResponse([ROW_MATCHED]));

      await uploadAndPreview(user, twoMb);

      await waitFor(() => {
        expect(previewImportMock).toHaveBeenCalledTimes(1);
      });
      expect(screen.queryByTestId('import-upload-error')).not.toBeInTheDocument();
    });

    it('sends the chosen file with no mapping on the first preview', async () => {
      const { user } = renderPage();
      const file = csvFile('my-coins.csv');
      previewImportMock.mockResolvedValue(previewResponse([ROW_MATCHED]));

      await uploadAndPreview(user, file);

      await waitFor(() => {
        expect(previewImportMock).toHaveBeenCalledTimes(1);
      });
      const [sentFile, sentMapping] = previewImportMock.mock.calls[0];
      expect((sentFile as File).name).toBe('my-coins.csv');
      expect(sentMapping).toBeUndefined();
      expect(await screen.findByTestId('import-summary')).toBeInTheDocument();
    });

    it('shows the loading indicator while the preview request is pending', async () => {
      const { user } = renderPage();
      let resolve: (value: ImportPreviewResponse) => void = () => undefined;
      previewImportMock.mockReturnValue(new Promise((r) => (resolve = r)));

      await uploadAndPreview(user);
      expect(await screen.findByTestId('import-loading')).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('import-loading-skeleton')).toBeInTheDocument();

      resolve(previewResponse([ROW_MATCHED]));
      await screen.findByTestId('import-summary');
      expect(screen.queryByTestId('import-loading')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-loading-skeleton')).not.toBeInTheDocument();
    });

    it.each([
      [new ApiError(400, 'IMPORT_NOT_UTF8'), 'The file is not UTF-8 text. Save it as "CSV UTF-8" and try again.'],
      [new ApiError(400, 'IMPORT_EMPTY'), 'The file is empty.'],
      [new ApiError(400, 'IMPORT_TOO_MANY_ROWS'), 'The file has more than 2,000 rows.'],
      [new ApiError(413, 'Payload Too Large'), 'The file is larger than 5 MB.'],
      [new ApiError(429, 'Too Many Requests'), 'Too many attempts. Please wait a minute and try again.'],
    ])('shows the translated server error for %j', async (error, message) => {
      const { user } = renderPage();
      previewImportMock.mockRejectedValue(error);

      await uploadAndPreview(user);

      expect(await screen.findByTestId('import-upload-error')).toHaveTextContent(message);
      expect(screen.queryByTestId('import-summary')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-file-input')).toBeInTheDocument();
    });

    it('shows a generic error for an unknown failure', async () => {
      const { user } = renderPage();
      previewImportMock.mockRejectedValue(new Error('network down'));

      await uploadAndPreview(user);

      expect(await screen.findByTestId('import-upload-error')).toHaveTextContent(
        'Something went wrong. Please try again.',
      );
    });
  });

  describe('preview step: summary and rows (criteria #21, #24)', () => {
    it('shows each server count in its own element', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      expect(textOf('import-summary-matched')).toBe('7');
      expect(textOf('import-summary-already-owned')).toBe('2');
      expect(textOf('import-summary-duplicate')).toBe('3');
      expect(textOf('import-summary-ambiguous')).toBe('4');
      expect(textOf('import-summary-unmatched')).toBe('5');
      expect(textOf('import-summary-invalid')).toBe('6');
    });

    it('computes "to be imported" live from the rows (unique, not owned), not from the server summary', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      // coin-a (rows 2 and 4, duplicate) counts once; coin-owned is owned; the rest are unresolved.
      expect(textOf('import-summary-to-import')).toBe('1');
    });

    it('renders every row with status, original values, matched coin, reason and flags', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      expect(screen.getByTestId('import-preview-table')).toBeInTheDocument();

      const matched = rowEl(2);
      expect(matched).toHaveAttribute('data-status', 'matched');
      expect(matched).toHaveAttribute('data-decision', 'auto');
      expect(within(matched).getByTestId('import-row-status')).toHaveTextContent('Matched');
      expect(within(matched).getByTestId('import-row-values')).toHaveTextContent('1950 · USA · Cent · D');
      expect(within(matched).getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1950 D)');
      expect(within(matched).queryByTestId('import-row-reason')).not.toBeInTheDocument();
      expect(within(matched).queryByTestId('import-row-flag-owned')).not.toBeInTheDocument();
      expect(within(matched).queryByTestId('import-row-flag-duplicate')).not.toBeInTheDocument();

      const owned = rowEl(3);
      expect(within(owned).getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1951 S)');
      expect(within(owned).getByTestId('import-row-flag-owned')).toBeInTheDocument();
      expect(within(owned).queryByTestId('import-row-flag-duplicate')).not.toBeInTheDocument();

      const duplicate = rowEl(4);
      expect(within(duplicate).getByTestId('import-row-flag-duplicate')).toBeInTheDocument();
      expect(within(duplicate).getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1950 D)');

      const ambiguous = rowEl(5);
      expect(ambiguous).toHaveAttribute('data-status', 'ambiguous');
      expect(within(ambiguous).getByTestId('import-row-status')).toHaveTextContent('Ambiguous');
      expect(within(ambiguous).getByTestId('import-row-reason')).toHaveTextContent('Several coins match; pick one');
      expect(within(ambiguous).queryByTestId('import-row-coin')).not.toBeInTheDocument();

      const unmatched = rowEl(6);
      expect(unmatched).toHaveAttribute('data-status', 'unmatched');
      expect(within(unmatched).getByTestId('import-row-status')).toHaveTextContent('Not in catalog');
      expect(within(unmatched).getByTestId('import-row-add-in-step2')).toHaveTextContent('Add it in step 2');
      expect(within(unmatched).queryByTestId('import-row-reason')).not.toBeInTheDocument();

      const invalid = rowEl(7);
      expect(invalid).toHaveAttribute('data-status', 'invalid');
      expect(within(invalid).getByTestId('import-row-status')).toHaveTextContent('Invalid');
      expect(within(invalid).getByTestId('import-row-reason')).toHaveTextContent('Year is missing');
      expect(within(invalid).queryByTestId('import-row-add-in-step2')).not.toBeInTheDocument();
    });

    it('offers the right controls per row type', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      // matched: skip only
      expect(within(rowEl(2)).getByTestId('import-row-skip')).toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-candidates')).not.toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-search-toggle')).not.toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-reset')).not.toBeInTheDocument();
      // ambiguous: candidates + search + skip
      expect(within(rowEl(5)).getByTestId('import-row-candidates')).toBeInTheDocument();
      expect(within(rowEl(5)).getByTestId('import-row-search-toggle')).toBeInTheDocument();
      expect(within(rowEl(5)).getByTestId('import-row-skip')).toBeInTheDocument();
      // unmatched and invalid: search + skip, no candidates
      for (const line of [6, 7]) {
        expect(within(rowEl(line)).getByTestId('import-row-search-toggle')).toBeInTheDocument();
        expect(within(rowEl(line)).getByTestId('import-row-skip')).toBeInTheDocument();
        expect(within(rowEl(line)).queryByTestId('import-row-candidates')).not.toBeInTheDocument();
      }
    });

    it('lists the candidates of an ambiguous row in a select, after a "choose" placeholder option', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      const select = within(rowEl(5)).getByTestId('import-row-candidates');
      const options = within(select).getAllByRole('option');
      expect(options.map((o) => o.getAttribute('value'))).toEqual(['', 'cand-1', 'cand-2']);
      expect(options[0]).toHaveTextContent('Choose a coin…');
      expect(options[1]).toHaveTextContent('USA Cent (1955)');
      expect(options[2]).toHaveTextContent('USA Cent (1955), Doubled Die');
    });

    it("flags a match on the user's own pending coin, next to Already owned when both apply", async () => {
      const { user } = renderPage();
      const pending = coinSummary('coin-pending', { status: 'pending' });
      const pendingOwned = coinSummary('coin-pending-owned', { year: 1952, status: 'pending', owned: true });
      await reachPreview(user, [
        row({ line: 2, coin: pending }),
        row({ line: 3, coin: pendingOwned, alreadyOwned: true }),
        row({ line: 4, coin: COIN_A }),
      ]);

      expect(within(rowEl(2)).getByTestId('import-row-flag-own-submission')).toHaveTextContent(
        'Your submission, waiting for review',
      );
      expect(within(rowEl(3)).getByTestId('import-row-flag-own-submission')).toBeInTheDocument();
      expect(within(rowEl(3)).getByTestId('import-row-flag-owned')).toBeInTheDocument();
      expect(within(rowEl(4)).queryByTestId('import-row-flag-own-submission')).not.toBeInTheDocument();
    });
  });

  describe('preview step: resolve and skip (criterion #25)', () => {
    it('picking a candidate resolves an ambiguous row and raises the to-import count', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      expect(textOf('import-summary-to-import')).toBe('1');

      await user.selectOptions(within(rowEl(5)).getByTestId('import-row-candidates'), 'cand-2');

      expect(rowEl(5)).toHaveAttribute('data-decision', 'pick');
      expect(within(rowEl(5)).getByTestId('import-row-status')).toHaveTextContent('Resolved');
      expect(within(rowEl(5)).getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1955), Doubled Die');
      expect(within(rowEl(5)).queryByTestId('import-row-reason')).not.toBeInTheDocument();
      expect(within(rowEl(5)).getByTestId('import-row-reset')).toBeInTheDocument();
      expect(textOf('import-summary-to-import')).toBe('2');
    });

    it('skipping a matched row lowers the count, marks the row skipped and hides its coin', async () => {
      const { user } = renderPage();
      await reachPreview(user, ROWS_WITHOUT_DUPLICATE);
      expect(textOf('import-summary-to-import')).toBe('1');

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));

      expect(rowEl(2)).toHaveAttribute('data-decision', 'skip');
      expect(within(rowEl(2)).getByTestId('import-row-status')).toHaveTextContent('Skipped');
      expect(within(rowEl(2)).queryByTestId('import-row-coin')).not.toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-skip')).not.toBeInTheDocument();
      expect(within(rowEl(2)).getByTestId('import-row-reset')).toBeInTheDocument();
      expect(textOf('import-summary-to-import')).toBe('0');
    });

    it('skipping a row hides its duplicate flag and reason (only shown for auto decisions)', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      await user.click(within(rowEl(4)).getByTestId('import-row-skip'));
      expect(within(rowEl(4)).queryByTestId('import-row-flag-duplicate')).not.toBeInTheDocument();

      await user.click(within(rowEl(7)).getByTestId('import-row-skip'));
      expect(within(rowEl(7)).queryByTestId('import-row-reason')).not.toBeInTheDocument();
      expect(within(rowEl(7)).getByTestId('import-row-status')).toHaveTextContent('Skipped');

      await user.click(within(rowEl(6)).getByTestId('import-row-skip'));
      expect(within(rowEl(6)).queryByTestId('import-row-add-in-step2')).not.toBeInTheDocument();
      expect(within(rowEl(6)).getByTestId('import-row-status')).toHaveTextContent('Skipped');
    });

    it('Undo returns a skipped row to its original state and restores the count', async () => {
      const { user } = renderPage();
      await reachPreview(user, ROWS_WITHOUT_DUPLICATE);

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));
      expect(textOf('import-summary-to-import')).toBe('0');
      await user.click(within(rowEl(2)).getByTestId('import-row-reset'));

      expect(rowEl(2)).toHaveAttribute('data-decision', 'auto');
      expect(within(rowEl(2)).getByTestId('import-row-status')).toHaveTextContent('Matched');
      expect(within(rowEl(2)).getByTestId('import-row-coin')).toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-reset')).not.toBeInTheDocument();
      expect(textOf('import-summary-to-import')).toBe('1');
    });

    it('an unmatched row can be resolved by searching the catalog and picking a coin', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      getCatalogMock.mockResolvedValue({ items: [catalogCoin()], page: 1, limit: 50, total: 1 });

      await user.click(within(rowEl(6)).getByTestId('import-row-search-toggle'));
      const picker = within(rowEl(6)).getByTestId('coin-search-picker');
      expect((within(picker).getByTestId('coin-search-year') as HTMLInputElement).value).toBe('1960');
      expect(getCatalogMock).not.toHaveBeenCalled();

      await user.click(within(picker).getByTestId('coin-search-submit'));
      await waitFor(() => {
        expect(getCatalogMock).toHaveBeenCalledWith(expect.objectContaining({ yearMin: 1960, yearMax: 1960, limit: 50 }));
      });
      const result = await within(picker).findByTestId('coin-search-result');
      await user.click(result.tagName === 'BUTTON' ? result : within(result).getByRole('button'));

      expect(rowEl(6)).toHaveAttribute('data-decision', 'pick');
      expect(within(rowEl(6)).getByTestId('import-row-status')).toHaveTextContent('Resolved');
      expect(within(rowEl(6)).getByTestId('import-row-coin')).toHaveTextContent('USA Cent (1960 D)');
      expect(within(rowEl(6)).queryByTestId('coin-search-picker')).not.toBeInTheDocument();
      expect(textOf('import-summary-to-import')).toBe('2');
    });

    it('cancelling the catalog search closes the picker and leaves the row unresolved', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      await user.click(within(rowEl(7)).getByTestId('import-row-search-toggle'));
      await user.click(within(rowEl(7)).getByTestId('coin-search-cancel'));

      expect(within(rowEl(7)).queryByTestId('coin-search-picker')).not.toBeInTheDocument();
      expect(rowEl(7)).toHaveAttribute('data-decision', 'auto');
      expect(textOf('import-summary-to-import')).toBe('1');
    });

    it('a coin picked from the catalog search counts as one coin to import', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_UNMATCHED]);
      getCatalogMock.mockResolvedValue({ items: [catalogCoin({ id: 'found-2' })], page: 1, limit: 50, total: 1 });

      expect(textOf('import-summary-to-import')).toBe('0');
      await user.click(within(rowEl(6)).getByTestId('import-row-search-toggle'));
      await user.click(within(rowEl(6)).getByTestId('coin-search-submit'));
      const result = await within(rowEl(6)).findByTestId('coin-search-result');
      await user.click(result.tagName === 'BUTTON' ? result : within(result).getByRole('button'));

      // toImportCoinSummary() marks the picked coin as not owned, so it counts as one to import.
      expect(textOf('import-summary-to-import')).toBe('1');
      expect(rowEl(6)).toHaveAttribute('data-decision', 'pick');
    });
  });

  describe('step 1: stepper and selection bar', () => {
    it('shows three steps and Next while rows are missing from the catalog', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED, ROW_UNMATCHED]);

      expect(screen.getByTestId('import-step-matches')).toHaveAttribute('aria-current', 'step');
      expect(screen.getByTestId('import-step-own')).toBeInTheDocument();
      expect(screen.getByTestId('import-step-done')).toBeInTheDocument();
      expect(screen.queryByTestId('import-step-matches-link')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-next')).toBeEnabled();
      expect(screen.queryByTestId('import-confirm')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-none-unmatched')).not.toBeInTheDocument();
      const bar = screen.getByTestId('import-bar');
      expect(within(bar).getByTestId('import-bar-status')).toHaveTextContent('1 coin ready to import');
      expect(within(bar).getByTestId('import-bar-status')).toHaveTextContent('1 row not in the catalog');
    });

    it('shows two steps, the note and Confirm when no row is missing from the catalog', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED]);

      expect(screen.queryByTestId('import-step-own')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-step-done')).toBeInTheDocument();
      expect(screen.getByTestId('import-none-unmatched')).toHaveTextContent(
        'No row is missing from the catalog, so there is nothing to add as your own coins.',
      );
      expect(screen.getByTestId('import-confirm')).toBeEnabled();
      expect(screen.queryByTestId('import-next')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-bar-status')).not.toHaveTextContent('not in the catalog');
    });

    it('switches from Next to Confirm once the last missing row is skipped, and back on Undo', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED, ROW_UNMATCHED]);

      await user.click(within(rowEl(6)).getByTestId('import-row-skip'));
      expect(screen.getByTestId('import-confirm')).toBeEnabled();
      expect(screen.queryByTestId('import-next')).not.toBeInTheDocument();

      await user.click(within(rowEl(6)).getByTestId('import-row-reset'));
      expect(screen.getByTestId('import-next')).toBeInTheDocument();
    });
  });

  describe('all rows already owned', () => {
    function ownedResponse(rows: ImportPreviewRow[], alreadyOwned: number, invalid: number) {
      return previewResponse(rows, {
        summary: {
          total: rows.length,
          matched: alreadyOwned,
          alreadyOwned,
          duplicateInFile: 0,
          ambiguous: 0,
          unmatched: 0,
          invalid,
          toImport: 0,
        },
      });
    }

    it('says there is nothing to import, with no stepper and no confirm button', async () => {
      const { user } = renderPage();
      previewImportMock.mockResolvedValue(ownedResponse([ROW_OWNED], 1, 0));
      await uploadAndPreview(user);

      const card = await screen.findByTestId('import-all-owned');
      expect(card).toHaveAttribute('role', 'status');
      expect(screen.getByTestId('import-all-owned-title')).toHaveTextContent(
        'The only row is already in your collection',
      );
      expect(screen.getByTestId('import-all-owned-collection-link')).toHaveAttribute('href', '/collection');
      expect(screen.queryByTestId('import-all-owned-invalid')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-all-owned-download')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-stepper')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-confirm')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-bar-status')).toHaveTextContent('Nothing to import');

      await user.click(screen.getByTestId('import-bar-import-another'));
      expect(screen.getByTestId('import-file-input')).toBeInTheDocument();
    });

    it('offers the invalid rows as a download', async () => {
      const downloads = captureDownloads();
      const { user } = renderPage();
      const second = row({ line: 4, coin: coinSummary('coin-owned-2', { owned: true }), alreadyOwned: true });
      previewImportMock.mockResolvedValue(ownedResponse([ROW_OWNED, second, ROW_INVALID], 2, 1));
      await uploadAndPreview(user);

      expect(await screen.findByTestId('import-all-owned-title')).toHaveTextContent(
        'All 2 rows are already in your collection',
      );
      expect(screen.getByTestId('import-all-owned-invalid')).toHaveTextContent("1 row can't be imported");

      await user.click(screen.getByTestId('import-all-owned-download'));

      expect(downloads.names).toEqual(['rows-not-imported.csv']);
      const text = await readBlob(downloads.blobs[0]);
      expect(text).toContain('Year,Country,Denomination,Mint,Reason');
      expect(text).toContain(',USA,Cent,D,Year is missing');
      expect(text).not.toContain('1951');
      downloads.restore();
    });
  });

  describe('confirm (criteria #3, #26)', () => {
    it('is disabled when nothing is importable', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_INVALID, ROW_AMBIGUOUS]);

      expect(textOf('import-summary-to-import')).toBe('0');
      expect(screen.getByTestId('import-confirm')).toBeDisabled();
    });

    it('is enabled when something is importable and disabled again after skipping everything', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED, ROW_AMBIGUOUS]);
      expect(screen.getByTestId('import-confirm')).toBeEnabled();

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));
      expect(screen.getByTestId('import-confirm')).toBeDisabled();
    });

    it('sends the unique ids of every selected coin in row order, including owned ones, and no submissions', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      confirmImportMock.mockResolvedValue(confirmResponse());

      await confirmFromBar(user);

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-a', 'coin-owned']);
      expect(confirmImportMock.mock.calls[0][2] ?? []).toEqual([]);
    });

    it('leaves out skipped rows and includes resolved ones', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      confirmImportMock.mockResolvedValue(confirmResponse({ created: 2, alreadyOwned: 0 }));

      await user.click(within(rowEl(2)).getByTestId('import-row-skip')); // skip coin-a (rows 2 and 4 -> row 4 still counts)
      await user.click(within(rowEl(4)).getByTestId('import-row-skip')); // now coin-a is fully skipped
      await user.selectOptions(within(rowEl(5)).getByTestId('import-row-candidates'), 'cand-1');
      await confirmFromBar(user);

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-owned', 'cand-1']);
    });

    it('disables the button and reads "Importing…" while the request is pending', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED]);
      let resolve: (value: ImportConfirmResponse) => void = () => undefined;
      confirmImportMock.mockReturnValue(new Promise((r) => (resolve = r)));

      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(screen.getByTestId('import-confirm')).toBeDisabled();
      });
      expect(screen.getByTestId('import-confirm')).toHaveTextContent('Importing…');
      resolve(confirmResponse());
      await screen.findByTestId('import-result');
    });

    it('shows a translated error and stays on the preview when confirm fails', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED]);
      confirmImportMock.mockRejectedValue(new ApiError(400, 'IMPORT_UNKNOWN_COIN'));

      await user.click(screen.getByTestId('import-confirm'));

      const alert = await screen.findByTestId('import-confirm-error');
      expect(alert).toHaveAttribute('role', 'alert');
      expect(alert).toHaveTextContent('Some selected coins are no longer in the catalog. Preview the file again.');
      expect(alert).toHaveTextContent('Nothing was imported.');
      expect(screen.getByTestId('import-summary')).toBeInTheDocument();
      expect(screen.queryByTestId('import-result')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-pending-cap-link')).not.toBeInTheDocument();
    });
  });

  describe('result step (criterion #26)', () => {
    it('shows imported, submitted, already owned and skipped counts with the links', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      confirmImportMock.mockResolvedValue(confirmResponse({ created: 1, ownedExisting: 2, alreadyOwned: 1 }));

      await confirmFromBar(user);

      expect(await screen.findByTestId('import-result')).toBeInTheDocument();
      expect(screen.getByTestId('import-result-title')).toBeInTheDocument();
      expect(textOf('import-result-imported')).toBe('3');
      expect(textOf('import-result-submitted')).toBe('0');
      expect(textOf('import-result-already-owned')).toBe('1');
      expect(textOf('import-result-skipped-others')).toBe('0');
      expect(screen.queryByTestId('import-result-skipped-text')).not.toBeInTheDocument();
      expect(screen.getByTestId('import-result-collection-link')).toHaveAttribute('href', '/collection');
      expect(screen.getByTestId('import-result-my-submissions-link')).toHaveAttribute('href', '/catalog/mine');
      expect(screen.queryByTestId('import-summary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-step-matches-link')).not.toBeInTheDocument();
    });

    it('lets the user download the rows that were not imported', async () => {
      const downloads = captureDownloads();
      const { user } = renderPage();
      await reachPreview(user);
      confirmImportMock.mockResolvedValue(confirmResponse());

      await user.click(within(rowEl(3)).getByTestId('import-row-skip')); // user skip
      await confirmFromBar(user);

      await screen.findByTestId('import-result');
      // row 3 (skipped), 5 (ambiguous), 6 (not selected), 7 (invalid)
      expect(screen.getByTestId('import-result-not-imported-title')).toHaveTextContent('4 rows were not imported');

      await user.click(screen.getByTestId('import-result-download'));

      expect(downloads.names).toEqual(['rows-not-imported.csv']);
      const text = await readBlob(downloads.blobs[0]);
      expect(text).toContain('Year,Country,Denomination,Mint,Reason');
      expect(text).toContain('1951,USA,Cent,S,Skipped');
      expect(text).toContain('1955,USA,Cent,,Several coins match; pick one');
      expect(text).toContain('1960,USA,Cent,D,Not selected');
      expect(text).toContain(',USA,Cent,D,Year is missing');
      expect(text).not.toContain('penny');
      downloads.restore();
    });

    it('shows no not-imported card when every row was imported', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED]);
      confirmImportMock.mockResolvedValue(confirmResponse({ requested: 1, created: 1, alreadyOwned: 0 }));

      await user.click(screen.getByTestId('import-confirm'));

      await screen.findByTestId('import-result');
      expect(screen.queryByTestId('import-result-not-imported')).not.toBeInTheDocument();
    });

    it('"Import another file" returns to a clean upload step', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      confirmImportMock.mockResolvedValue(confirmResponse());
      await confirmFromBar(user);
      await screen.findByTestId('import-result');

      await user.click(screen.getByTestId('import-result-again'));

      expect(screen.getByTestId('import-file-input')).toBeInTheDocument();
      expect(screen.getByTestId('import-upload-submit')).toBeInTheDocument();
      expect(screen.queryByTestId('import-result')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-summary')).not.toBeInTheDocument();
    });
  });

  describe('start over and re-mapping (criterion #13)', () => {
    afterEach(() => {
      previewImportMock.mockReset();
    });

    it('"Start over" returns to the upload step and clears the preview', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      await user.click(screen.getByTestId('import-start-over'));

      expect(screen.getByTestId('import-file-input')).toBeInTheDocument();
      expect(screen.queryByTestId('import-summary')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-preview-table')).not.toBeInTheDocument();
    });

    it('shows the mapping form initialised with the mapping the server used', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      expect(screen.getByTestId('import-mapping-form')).toBeInTheDocument();
      expect((screen.getByTestId('import-mapping-year') as HTMLSelectElement).value).toBe('0');
      expect((screen.getByTestId('import-mapping-country') as HTMLSelectElement).value).toBe('1');
      expect((screen.getByTestId('import-mapping-denomination') as HTMLSelectElement).value).toBe('2');
      expect((screen.getByTestId('import-mapping-mint-mark') as HTMLSelectElement).value).toBe('');
      expect((screen.getByTestId('import-mapping-grade') as HTMLSelectElement).value).toBe('');
      const options = within(screen.getByTestId('import-mapping-year')).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual(['Not mapped', 'Year', 'Country', 'Denomination', 'Mint']);
    });

    it('applying a new mapping re-previews the same file with that mapping and resets all row decisions', async () => {
      const { user } = renderPage();
      const file = csvFile('same.csv');
      previewImportMock.mockResolvedValueOnce(previewResponse(MIXED_ROWS));
      await uploadAndPreview(user, file);
      await screen.findByTestId('import-summary');

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));
      expect(rowEl(2)).toHaveAttribute('data-decision', 'skip');

      previewImportMock.mockResolvedValueOnce(
        previewResponse([ROW_MATCHED, ROW_OWNED], {
          mapping: { year: 0, country: 1, denomination: 2, mintMark: 3 },
          summary: {
            total: 2,
            matched: 2,
            alreadyOwned: 1,
            duplicateInFile: 0,
            ambiguous: 0,
            unmatched: 0,
            invalid: 0,
            toImport: 1,
          },
        }),
      );
      await user.selectOptions(screen.getByTestId('import-mapping-mint-mark'), '3');
      await user.click(screen.getByTestId('import-mapping-apply'));

      await waitFor(() => {
        expect(previewImportMock).toHaveBeenCalledTimes(2);
      });
      const [sentFile, sentMapping] = previewImportMock.mock.calls[1];
      expect((sentFile as File).name).toBe('same.csv');
      expect(sentMapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3 });

      await waitFor(() => {
        expect(textOf('import-summary-matched')).toBe('2');
      });
      expect(rowEl(2)).toHaveAttribute('data-decision', 'auto');
      expect(textOf('import-summary-to-import')).toBe('1');
      expect(screen.queryByTestId('import-row-5')).not.toBeInTheDocument();
      expect((screen.getByTestId('import-mapping-mint-mark') as HTMLSelectElement).value).toBe('3');
    });

    it('shows a translated error in the upload error element when re-previewing fails, keeping the preview', async () => {
      const { user } = renderPage();
      await reachPreview(user);
      previewImportMock.mockRejectedValueOnce(new ApiError(400, 'IMPORT_INVALID_MAPPING'));

      await user.selectOptions(screen.getByTestId('import-mapping-mint-mark'), '3');
      await user.click(screen.getByTestId('import-mapping-apply'));

      expect(await screen.findByTestId('import-upload-error')).toHaveTextContent('The column mapping is not valid.');
      expect(screen.getByTestId('import-summary')).toBeInTheDocument();
    });

    it('does not allow applying an incomplete mapping', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      await user.selectOptions(screen.getByTestId('import-mapping-country'), '');

      expect(screen.getByTestId('import-mapping-apply')).toBeDisabled();
      expect(screen.getByTestId('import-mapping-required-hint')).toBeInTheDocument();
    });
  });

  describe('grades: mapping form', () => {
    it('preselects the Grade column the server suggested', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([ROW_MATCHED]));

      const select = screen.getByTestId('import-mapping-grade') as HTMLSelectElement;
      expect(select.value).toBe('4');
      const options = within(select).getAllByRole('option');
      expect(options.map((o) => o.textContent)).toEqual(['Not mapped', 'Year', 'Country', 'Denomination', 'Mint', 'Grade']);
      expect(screen.getByTestId('import-mapping-apply')).toBeEnabled();
    });

    it('applying a mapping with the Grade column re-previews with grade in the mapping', async () => {
      const { user } = renderPage();
      previewImportMock.mockResolvedValueOnce(
        previewResponse([ROW_MATCHED], { headers: GRADE_HEADERS, mapping: { year: 0, country: 1, denomination: 2 } }),
      );
      await uploadAndPreview(user);
      await screen.findByTestId('import-summary');

      previewImportMock.mockResolvedValueOnce(gradeResponse([ROW_MATCHED]));
      await user.selectOptions(screen.getByTestId('import-mapping-grade'), '4');
      await user.click(screen.getByTestId('import-mapping-apply'));

      await waitFor(() => {
        expect(previewImportMock).toHaveBeenCalledTimes(2);
      });
      expect(previewImportMock.mock.calls[1][1]).toEqual({ year: 0, country: 1, denomination: 2, grade: 4 });
    });
  });

  describe('grades: preview chips, flags and warnings', () => {
    it('shows a grade chip on rows with a grade and none on rows without', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([{ ...ROW_MATCHED, grade: 'VF' }, { ...ROW_OWNED, grade: null }, { ...ROW_UNMATCHED, grade: 'G' }]),
      );

      expect(within(rowEl(2)).getByTestId('import-row-grade')).toHaveTextContent(/^VF$/);
      expect(within(rowEl(3)).queryByTestId('import-row-grade')).not.toBeInTheDocument();
      expect(within(rowEl(6)).getByTestId('import-row-grade')).toHaveTextContent(/^G$/);
      expect(within(rowEl(2)).getByTestId('import-row-grade')).toHaveAttribute('data-grade', 'VF');
    });

    it('shows the warnings list and a flag on the warned rows', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([ROW_MATCHED, ROW_OWNED, ROW_UNMATCHED], {
          warnings: [
            { line: 3, code: 'grade_not_recognised', value: 'AG' },
            { line: 6, code: 'grade_not_recognised', value: 'MS-65' },
          ],
        }),
      );

      const section = screen.getByTestId('import-warnings');
      expect(section).toHaveTextContent('Grades not recognised (2)');
      expect(within(screen.getByTestId('import-warning-3')).getByTestId('import-warning-value').textContent).toBe('AG');
      expect(within(screen.getByTestId('import-warning-6')).getByTestId('import-warning-line')).toHaveTextContent(
        'Line 6',
      );
      expect(within(rowEl(3)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
      expect(within(rowEl(6)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
      expect(within(rowEl(2)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
      // a warning never changes the match status
      expect(rowEl(3)).toHaveAttribute('data-status', 'matched');
      expect(rowEl(6)).toHaveAttribute('data-status', 'unmatched');
    });

    it('does not render the warnings list when there are no warnings', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_MATCHED, grade: 'F' }]));

      expect(screen.queryByTestId('import-warnings')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
    });

    it('does not change the existing UI when Grade is not mapped', async () => {
      const { user } = renderPage();
      await reachPreview(user);

      expect(screen.queryByTestId('import-warnings')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-grade')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-summary-grades')).not.toBeInTheDocument();
    });
  });

  describe('grades: summary count', () => {
    it('shows the number of grades that confirm will send when Grade is mapped', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([
          { ...ROW_MATCHED, grade: 'VF' },
          { ...ROW_OWNED, grade: 'G' },
          { ...ROW_UNMATCHED, grade: 'F' },
          { ...ROW_INVALID, grade: null },
        ]),
      );

      // unmatched row 6 has no coin, so its grade is not sent
      expect(textOf('import-summary-grades')).toBe('2');
    });

    it('counts the first graded row per coin only', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([
          { ...ROW_MATCHED, grade: 'VF' },
          { ...ROW_DUPLICATE, grade: 'UNC' },
        ]),
      );
      expect(textOf('import-summary-grades')).toBe('1');
    });

    it('updates live when rows are skipped or resolved', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([{ ...ROW_MATCHED, grade: 'VF' }, { ...ROW_AMBIGUOUS, grade: 'XF' }, { ...ROW_UNMATCHED }]),
      );
      expect(textOf('import-summary-grades')).toBe('1');

      await user.selectOptions(within(rowEl(5)).getByTestId('import-row-candidates'), 'cand-1');
      expect(textOf('import-summary-grades')).toBe('2');

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));
      expect(textOf('import-summary-grades')).toBe('1');
    });

    it('does not count a grade equal to the stored one, and counts a different one', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { grade: 'VF' })]);
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: 'VF' }, ROW_AMBIGUOUS]));

      await waitFor(() => {
        expect(textOf('import-summary-grades')).toBe('0');
      });
    });

    it('counts a grade that differs from the stored one', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { grade: 'VF' })]);
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: 'XF' }, ROW_AMBIGUOUS]));

      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalled();
      });
      expect(textOf('import-summary-grades')).toBe('1');
    });
  });

  describe('grades: confirm', () => {
    it('sends the grades of the selected coins next to the coin ids', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([{ ...ROW_MATCHED, grade: 'VF' }, { ...ROW_OWNED, grade: 'AU' }, { ...ROW_UNMATCHED, grade: 'G' }]),
      );
      confirmImportMock.mockResolvedValue(confirmResponse());

      await confirmFromBar(user);

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-a', 'coin-owned']);
      expect(confirmImportMock.mock.calls[0][1]).toEqual([
        { coinId: 'coin-a', grade: 'VF' },
        { coinId: 'coin-owned', grade: 'AU' },
      ]);
    });

    it('sends the first graded row of a duplicated coin', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([
          { ...ROW_MATCHED, grade: null },
          { ...ROW_DUPLICATE, grade: 'XF' },
        ]),
      );
      confirmImportMock.mockResolvedValue(confirmResponse({ requested: 1, created: 1, alreadyOwned: 0 }));

      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][1]).toEqual([{ coinId: 'coin-a', grade: 'XF' }]);
    });

    it('does not send the grade of a skipped row, and gives a picked coin the row grade', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([{ ...ROW_MATCHED, grade: 'VF' }, { ...ROW_OWNED, grade: 'AU' }, { ...ROW_AMBIGUOUS, grade: 'F' }]),
      );
      confirmImportMock.mockResolvedValue(confirmResponse());

      await user.click(within(rowEl(2)).getByTestId('import-row-skip'));
      await user.selectOptions(within(rowEl(5)).getByTestId('import-row-candidates'), 'cand-2');
      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-owned', 'cand-2']);
      expect(confirmImportMock.mock.calls[0][1]).toEqual([
        { coinId: 'coin-owned', grade: 'AU' },
        { coinId: 'cand-2', grade: 'F' },
      ]);
    });

    it('sends no grades when no row has a recognised grade (unmapped, blank or unknown values)', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        gradeResponse([ROW_MATCHED, ROW_OWNED], {
          warnings: [{ line: 3, code: 'grade_not_recognised', value: 'shiny' }],
        }),
      );
      confirmImportMock.mockResolvedValue(confirmResponse());

      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-a', 'coin-owned']);
      expect(confirmImportMock.mock.calls[0][1] ?? []).toEqual([]);
    });

    it('is enabled when the only selected coins are owned but have a grade to set', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: 'VG' }]));

      expect(textOf('import-summary-to-import')).toBe('0');
      expect(textOf('import-summary-grades')).toBe('1');
      expect(screen.getByTestId('import-confirm')).toBeEnabled();
    });

    it('stays disabled when the only selected coins are owned and have no grade', async () => {
      const { user } = renderPage();
      // The unresolved ambiguous row keeps this from being the "all already owned" state.
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: null }, ROW_AMBIGUOUS]));

      expect(textOf('import-summary-grades')).toBe('0');
      expect(screen.getByTestId('import-confirm')).toBeDisabled();
    });

    it('becomes disabled again when the grade-only row is skipped', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: 'VG' }, ROW_AMBIGUOUS]));
      expect(screen.getByTestId('import-confirm')).toBeEnabled();

      await user.click(within(rowEl(3)).getByTestId('import-row-skip'));

      expect(textOf('import-summary-grades')).toBe('0');
      expect(screen.getByTestId('import-confirm')).toBeDisabled();
    });

    it('shows the translated IMPORT_INVALID_GRADES error and stays on the preview', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_MATCHED, grade: 'VF' }]));
      confirmImportMock.mockRejectedValue(new ApiError(400, 'IMPORT_INVALID_GRADES'));

      await user.click(screen.getByTestId('import-confirm'));

      expect(await screen.findByTestId('import-confirm-error')).toHaveTextContent(
        'The grades sent with the import are not valid. Preview the file again.',
      );
      expect(screen.getByTestId('import-summary')).toBeInTheDocument();
      expect(screen.queryByTestId('import-result')).not.toBeInTheDocument();
    });
  });

  describe('details: columns, rows and warnings', () => {
    it('shows no details summary, notice, currency select or values when no detail column is mapped', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED, ROW_OWNED]);

      expect(screen.queryByTestId('import-summary-details')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-copies')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-price')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-note')).not.toBeInTheDocument();
    });

    it('offers the four detail columns in the mapping form, preselected as the server suggested', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse([ROW_MATCHED]));

      expect((screen.getByTestId('import-mapping-copies') as HTMLSelectElement).value).toBe('4');
      expect((screen.getByTestId('import-mapping-total-paid') as HTMLSelectElement).value).toBe('5');
      expect((screen.getByTestId('import-mapping-currency') as HTMLSelectElement).value).toBe('6');
      expect((screen.getByTestId('import-mapping-note') as HTMLSelectElement).value).toBe('7');
    });

    it('applying a mapping with a detail column re-previews with it in the mapping', async () => {
      const { user } = renderPage();
      previewImportMock.mockResolvedValueOnce(
        previewResponse([ROW_MATCHED], { headers: DETAIL_HEADERS, mapping: { year: 0, country: 1, denomination: 2 } }),
      );
      await uploadAndPreview(user);
      await screen.findByTestId('import-summary');

      previewImportMock.mockResolvedValueOnce(detailResponse([ROW_MATCHED]));
      await user.selectOptions(screen.getByTestId('import-mapping-copies'), '4');
      await user.click(screen.getByTestId('import-mapping-apply'));

      await waitFor(() => {
        expect(previewImportMock).toHaveBeenCalledTimes(2);
      });
      expect(previewImportMock.mock.calls[1][1]).toEqual({ year: 0, country: 1, denomination: 2, copies: 4 });
    });

    it('shows the values read from the file on each row', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([
          withDetails(ROW_MATCHED, details(3, '1450.00', 'USD', 'from my uncle')),
          withDetails(ROW_OWNED, details(1)),
        ]),
      );

      expect(within(rowEl(2)).getByTestId('import-row-copies')).toHaveTextContent('×3');
      expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('$1,450.00');
      expect(within(rowEl(2)).getByTestId('import-row-note')).toBeInTheDocument();
      expect(within(rowEl(3)).getByTestId('import-row-copies')).toHaveTextContent('×1');
      expect(within(rowEl(3)).queryByTestId('import-row-price')).not.toBeInTheDocument();
      expect(within(rowEl(3)).queryByTestId('import-row-note')).not.toBeInTheDocument();
    });

    it('lists unreadable cells under "Details not recognised", marks the rows, and keeps grade warnings in their own list', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([ROW_MATCHED, ROW_OWNED], {
          warnings: [
            { line: 2, code: 'price_not_recognised', value: 'abc' },
            { line: 3, code: 'note_too_long', value: '' },
            { line: 3, code: 'grade_not_recognised', value: 'shiny' },
          ],
        }),
      );

      const list = screen.getByTestId('import-detail-warnings');
      expect(list).toHaveTextContent('Details not recognised');
      const items = within(list).getAllByTestId('import-detail-warning-item');
      expect(items.map((el) => el.getAttribute('data-line'))).toEqual(['2', '3']);
      expect(within(items[0]).getByTestId('import-detail-warning-value')).toHaveTextContent('abc');
      expect(within(items[1]).queryByTestId('import-detail-warning-value')).not.toBeInTheDocument();
      expect(within(items[1]).queryByTestId('import-detail-warning-value') ?? null).toBeNull();

      expect(within(rowEl(2)).getAllByTestId('import-row-detail-warning')).toHaveLength(1);
      expect(within(rowEl(3)).getAllByTestId('import-row-detail-warning')).toHaveLength(1);
      expect(within(rowEl(2)).queryByTestId('import-row-grade-warning')).not.toBeInTheDocument();
      expect(within(rowEl(3)).getByTestId('import-row-grade-warning')).toBeInTheDocument();
      expect(screen.getByTestId('import-warnings')).toHaveTextContent('Grades not recognised (1)');
    });

    it('does not render the details list when there are no detail warnings', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse([withDetails(ROW_MATCHED, details(2))]));

      expect(screen.queryByTestId('import-detail-warnings')).not.toBeInTheDocument();
    });
  });

  describe('details: counts and the notice against the collection (R36)', () => {
    it('counts a new coin with a value other than 1 copy, and not a new coin with 1 copy', async () => {
      const { user } = renderPage();
      const second = row({ line: 3, values: ['1952', 'USA', 'Cent', 'S'], coin: coinSummary('coin-b', { year: 1952 }) });
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_MATCHED, details(3)), withDetails(second, details(1))]),
      );

      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('1');
      });
    });

    it('counts a new coin with 2 copies, a price or a note, each on its own', async () => {
      const { user } = renderPage();
      const second = row({ line: 3, values: ['1952', 'USA', 'Cent', 'S'], coin: coinSummary('coin-b', { year: 1952 }) });
      const third = row({ line: 8, values: ['1953', 'USA', 'Cent', 'S'], coin: coinSummary('coin-c', { year: 1953 }) });
      await reachPreviewWith(
        user,
        detailResponse([
          withDetails(ROW_MATCHED, details(2)),
          withDetails(second, details(null, '5.00', 'USD')),
          withDetails(third, details(null, null, null, 'a note')),
        ]),
      );

      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('3');
      });
    });

    it('shows 0 and no notice when the file equals what is stored, and no "Will change" mark', async () => {
      getCollectionMock.mockResolvedValue([
        stored('coin-owned', { quantity: 3, pricePaid: '10.00', currency: 'USD', note: null }),
      ]);
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_OWNED, details(3, '10.00', 'USD')), ROW_AMBIGUOUS]),
      );

      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('0');
      });
      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
      expect(within(rowEl(3)).queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('shows the singular notice and marks the row when a stored price differs', async () => {
      getCollectionMock.mockResolvedValue([
        stored('coin-owned', { quantity: 3, pricePaid: '10.00', currency: 'USD', note: null }),
      ]);
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_OWNED, details(3, '12.00', 'USD')), ROW_AMBIGUOUS]),
      );

      const notice = await screen.findByTestId('import-will-change');
      expect(notice).toHaveTextContent(
        '1 coin you already own will change: its details are replaced by the ones in the file. Blank cells change nothing.',
      );
      expect(textOf('import-summary-details')).toBe('1');
      expect(within(rowEl(3)).getByTestId('import-row-flag-will-change')).toBeInTheDocument();
      expect(within(rowEl(5)).queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('treats a different currency with the same amount as a change', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { pricePaid: '10.00', currency: 'USD' })]);
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse([withDetails(ROW_OWNED, details(null, '10.00', 'EUR')), ROW_AMBIGUOUS]));

      expect(await screen.findByTestId('import-will-change')).toBeInTheDocument();
    });

    it('shows the plural notice with the count for two coins', async () => {
      getCollectionMock.mockResolvedValue([
        stored('coin-owned', { quantity: 1 }),
        stored('coin-owned-2', { quantity: 1 }),
      ]);
      const { user } = renderPage();
      const second = row({ line: 4, values: ['1952', 'USA', 'Cent', 'S'], coin: COIN_OWNED_2, alreadyOwned: true });
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_OWNED, details(5)), withDetails(second, details(2)), ROW_AMBIGUOUS]),
      );

      const notice = await screen.findByTestId('import-will-change');
      expect(notice).toHaveTextContent(
        '2 coins you already own will change: their details are replaced by the ones in the file. Blank cells change nothing.',
      );
    });

    it('a blank or unreadable cell never counts as a change', async () => {
      getCollectionMock.mockResolvedValue([
        stored('coin-owned', { quantity: 4, pricePaid: '10.00', currency: 'USD', note: 'keep me' }),
      ]);
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse([withDetails(ROW_OWNED, details(null)), ROW_AMBIGUOUS]));

      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('0');
      });
      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
    });

    it('follows the row choices live: skipping the changing row drops the notice and the count', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 1 })]);
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse([withDetails(ROW_OWNED, details(5)), ROW_AMBIGUOUS]));
      await screen.findByTestId('import-will-change');

      await user.click(within(rowEl(3)).getByTestId('import-row-skip'));

      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
      expect(textOf('import-summary-details')).toBe('0');

      await user.click(within(rowEl(3)).getByTestId('import-row-reset'));
      expect(await screen.findByTestId('import-will-change')).toBeInTheDocument();
    });

    it('does not show the notice when no detail column is mapped, even if the file differs', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 3 })]);
      const { user } = renderPage();
      await reachPreview(user, [ROW_OWNED, ROW_AMBIGUOUS]);

      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalled();
      });
      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-summary-details')).not.toBeInTheDocument();
    });

    it('without the collection (it could not be loaded) leaves out the notice and the marks, and counts every coin with a value other than 1 copy', async () => {
      getCollectionMock.mockRejectedValue(new ApiError(500, 'boom'));
      const { user } = renderPage();
      const second = row({ line: 4, values: ['1952', 'USA', 'Cent', 'S'], coin: COIN_OWNED_2, alreadyOwned: true });
      await reachPreviewWith(
        user,
        detailResponse([
          withDetails(ROW_OWNED, details(3)), // would equal a stored 3, but nothing to compare with: counted
          withDetails(second, details(1)), // 1 copy: not counted
          withDetails(ROW_MATCHED, details(null, '5.00', 'USD')),
          ROW_AMBIGUOUS,
        ]),
      );

      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalled();
      });
      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('2');
      });
      expect(screen.queryByTestId('import-will-change')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-row-flag-will-change')).not.toBeInTheDocument();
    });

    it('without the collection, still counts a grade that is there', async () => {
      getCollectionMock.mockRejectedValue(new ApiError(500, 'boom'));
      const { user } = renderPage();
      await reachPreviewWith(user, gradeResponse([{ ...ROW_OWNED, grade: 'VF' }, ROW_AMBIGUOUS]));

      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalled();
      });
      expect(textOf('import-summary-grades')).toBe('1');
    });
  });

  describe('details: the default currency (R6)', () => {
    const PRICE_ROWS = () => [withDetails(ROW_MATCHED, details(null, '45.00', null)), ROW_AMBIGUOUS];

    it('is shown only when Total paid is mapped', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        previewResponse([ROW_MATCHED], {
          headers: DETAIL_HEADERS,
          mapping: { year: 0, country: 1, denomination: 2, copies: 4 },
        }),
      );

      expect(screen.queryByTestId('import-default-currency')).not.toBeInTheDocument();
    });

    it('is shown with all ten codes, defaulting to USD when nothing is stored and nothing was used', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse(PRICE_ROWS()));

      const select = screen.getByTestId('import-default-currency') as HTMLSelectElement;
      expect(select.value).toBe('USD');
      expect(within(select).getAllByRole('option').map((o) => o.getAttribute('value'))).toEqual([
        'USD',
        'EUR',
        'GBP',
        'UAH',
        'CAD',
        'AUD',
        'CHF',
        'MXN',
        'PLN',
        'SEK',
      ]);
    });

    it('defaults to the currency most used in the collection', async () => {
      getCollectionMock.mockResolvedValue([
        stored('c1', { pricePaid: '1.00', currency: 'EUR' }),
        stored('c2', { pricePaid: '2.00', currency: 'EUR' }),
        stored('c3', { pricePaid: '3.00', currency: 'USD' }),
      ]);
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse(PRICE_ROWS()));

      await waitFor(() => {
        expect((screen.getByTestId('import-default-currency') as HTMLSelectElement).value).toBe('EUR');
      });
    });

    it('prefers the last currency saved in this browser', async () => {
      localStorage.setItem(LAST_CURRENCY_STORAGE_KEY, 'GBP');
      getCollectionMock.mockResolvedValue([
        stored('c1', { pricePaid: '1.00', currency: 'EUR' }),
        stored('c2', { pricePaid: '2.00', currency: 'EUR' }),
      ]);
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse(PRICE_ROWS()));

      await waitFor(() => {
        expect((screen.getByTestId('import-default-currency') as HTMLSelectElement).value).toBe('GBP');
      });
    });

    it('applies at once to a price with no currency, without Apply mapping and without a new preview', async () => {
      const { user } = renderPage();
      await reachPreviewWith(user, detailResponse(PRICE_ROWS()));
      expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('$45.00');

      await user.selectOptions(screen.getByTestId('import-default-currency'), 'CHF');

      expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent(/CHF\s45\.00/);
      expect(previewImportMock).toHaveBeenCalledTimes(1);
    });

    it('leaves a price that names its own currency alone', async () => {
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_MATCHED, details(null, '45.00', 'GBP')), ROW_AMBIGUOUS]),
      );

      await user.selectOptions(screen.getByTestId('import-default-currency'), 'CHF');

      expect(within(rowEl(2)).getByTestId('import-row-price')).toHaveTextContent('£45.00');
    });
  });

  describe('details: confirm and the Done step (R35, R37, R39)', () => {
    it('sends the details of every selected coin, first valid value per field, with the chosen default currency', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 3 })]);
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([
          withDetails(ROW_MATCHED, details(3, '1450.00', null, 'first')),
          withDetails(ROW_OWNED, details(1)),
          withDetails(ROW_DUPLICATE, details(9, '1.00', 'GBP', 'second')),
        ]),
      );
      confirmImportMock.mockResolvedValue(confirmResponse());
      await user.selectOptions(screen.getByTestId('import-default-currency'), 'EUR');

      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][0]).toEqual(['coin-a', 'coin-owned']);
      expect(confirmImportMock.mock.calls[0][3]).toEqual([
        { coinId: 'coin-a', quantity: 3, pricePaid: '1450.00', currency: 'EUR', note: 'first' },
        { coinId: 'coin-owned', quantity: 1 },
      ]);
    });

    it('sends no details when no detail column is mapped', async () => {
      const { user } = renderPage();
      await reachPreview(user, [ROW_MATCHED]);
      confirmImportMock.mockResolvedValue(confirmResponse({ requested: 1, created: 1, alreadyOwned: 0 }));

      await user.click(screen.getByTestId('import-confirm'));

      await waitFor(() => {
        expect(confirmImportMock).toHaveBeenCalledTimes(1);
      });
      expect(confirmImportMock.mock.calls[0][3] ?? []).toEqual([]);
    });

    it('enables Confirm when the only change is a detail of a coin already owned, and does not say "Nothing to import"', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 1 })]);
      const { user } = renderPage();
      previewImportMock.mockResolvedValue(detailResponse([withDetails(ROW_OWNED, details(4))]));
      await uploadAndPreview(user);

      await screen.findByTestId('import-summary');
      await waitFor(() => {
        expect(screen.getByTestId('import-confirm')).toBeEnabled();
      });
      expect(screen.queryByTestId('import-all-owned')).not.toBeInTheDocument();
    });

    it('shows "Nothing to import" when every row is owned and the file equals the stored values (the app’s own export)', async () => {
      getCollectionMock.mockResolvedValue([
        stored('coin-owned', { quantity: 3, pricePaid: '10.00', currency: 'USD', note: 'n' }),
      ]);
      const { user } = renderPage();
      previewImportMock.mockResolvedValue(
        detailResponse([withDetails(ROW_OWNED, details(3, '10.00', 'USD', 'n'))]),
      );
      await uploadAndPreview(user);

      expect(await screen.findByTestId('import-all-owned')).toBeInTheDocument();
      expect(screen.queryByTestId('import-confirm')).not.toBeInTheDocument();
    });

    it('says how many owned coins changed on the Done step, as counted when Confirm was pressed', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 1 })]);
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_MATCHED, details(2)), withDetails(ROW_OWNED, details(5))]),
      );
      await screen.findByTestId('import-will-change');
      confirmImportMock.mockResolvedValue(confirmResponse({ created: 1, alreadyOwned: 1 }));

      await user.click(screen.getByTestId('import-confirm'));

      await screen.findByTestId('import-result');
      expect(screen.getByTestId('import-result-updated-hint')).toHaveTextContent('1 updated from the file');
      expect(screen.queryByTestId('import-result-already-owned-hint')).not.toBeInTheDocument();
    });

    it('says "Nothing changed" when no owned coin changed', async () => {
      getCollectionMock.mockResolvedValue([stored('coin-owned', { quantity: 3 })]);
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_MATCHED, details(2)), withDetails(ROW_OWNED, details(3))]),
      );
      await waitFor(() => {
        expect(textOf('import-summary-details')).toBe('1');
      });
      confirmImportMock.mockResolvedValue(confirmResponse({ created: 1, alreadyOwned: 1 }));

      await user.click(screen.getByTestId('import-confirm'));

      await screen.findByTestId('import-result');
      expect(screen.getByTestId('import-result-already-owned-hint')).toHaveTextContent('Nothing changed');
      expect(screen.queryByTestId('import-result-updated-hint')).not.toBeInTheDocument();
    });

    it('shows neither hint when there was nothing to compare with', async () => {
      getCollectionMock.mockRejectedValue(new ApiError(500, 'boom'));
      const { user } = renderPage();
      await reachPreviewWith(
        user,
        detailResponse([withDetails(ROW_MATCHED, details(2)), withDetails(ROW_OWNED, details(5))]),
      );
      await waitFor(() => {
        expect(getCollectionMock).toHaveBeenCalled();
      });
      confirmImportMock.mockResolvedValue(confirmResponse({ created: 1, alreadyOwned: 1 }));

      await user.click(screen.getByTestId('import-confirm'));

      await screen.findByTestId('import-result');
      expect(screen.queryByTestId('import-result-already-owned-hint')).not.toBeInTheDocument();
      expect(screen.queryByTestId('import-result-updated-hint')).not.toBeInTheDocument();
    });
  });
});
