/**
 * Tests for: collection_import_confirmed, sent by CollectionImportPage
 * Contract source: runs/run_20261211_063437/plan.md § Approach 7 and § Interface Contract
 *                  and runs/run_20261212_220243/plan.md § Page: /collection/import ("The analytics event keeps exactly its current properties")
 * Covers criteria: #26 (from runs/run_20261211_063437/prd.md); R29, no new analytics properties (from runs/run_20261212_220243/prd.md);
 *                  #36 (from runs/run_20261225_123215/prd.md): the event also carries the preview's `source`
 *
 * CONTRACT_GAP: none.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ImportConfirmResponse, ImportPreviewResponse, ImportPreviewRow } from '@coin-collector/shared';
import CollectionImportPage from '@/app/collection/import/page';
import { track } from '@/lib/analytics';
import { ApiError } from '@/lib/api-client';
import { getStoredToken } from '@/lib/auth-token';
import { getCatalogFacets } from '@/lib/catalog-api';
import { getCollection } from '@/lib/collection-api';
import { confirmImport, previewImport } from '@/lib/collection-import-api';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock('@/lib/analytics', () => ({
  track: vi.fn(),
  getFirstTouchChannel: vi.fn(() => 'direct'),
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

vi.mock('@/lib/user-sets-api', () => ({
  getChecklistProgress: vi.fn(async () => []),
  createSet: vi.fn(),
}));

const trackMock = vi.mocked(track);
const previewImportMock = vi.mocked(previewImport);
const confirmImportMock = vi.mocked(confirmImport);

const MATCHED: ImportPreviewRow = {
  line: 2,
  values: ['1950', 'USA', 'Cent', 'secret note'],
  status: 'matched',
  reason: null,
  coin: {
    id: 'coin-a',
    country: 'USA',
    denomination: 'Cent',
    year: 1950,
    mintMark: '',
    variety: '',
    name: 'USA Cent',
    owned: false,
    status: 'approved',
  },
  candidates: [],
  alreadyOwned: false,
  duplicateOfLine: null,
  grade: null,
  parsed: null,
};

const UNMATCHED: ImportPreviewRow = {
  line: 3,
  values: ['1967', 'Canada', '1 Cent', 'bought from Ana'],
  status: 'unmatched',
  reason: 'country_not_recognised',
  coin: null,
  candidates: [],
  alreadyOwned: false,
  duplicateOfLine: null,
  grade: null,
  parsed: {
    country: 'Canada',
    countryRaw: 'Canada',
    denomination: '1 Cent',
    denominationRaw: '1 Cent',
    year: 1967,
    mintMark: '',
    variety: '',
  },
};

function previewResponse(rows: ImportPreviewRow[]): ImportPreviewResponse {
  return {
    headers: ['Year', 'Country', 'Denomination', 'Notes'],
    delimiter: ',',
    mapping: { year: 0, country: 1, denomination: 2 },
    rows,
    summary: {
      total: rows.length,
      matched: 1,
      alreadyOwned: 0,
      duplicateInFile: 0,
      ambiguous: 0,
      unmatched: rows.length - 1,
      invalid: 0,
      toImport: 1,
    },
    warnings: [],
  };
}

function confirmResponse(overrides: Partial<ImportConfirmResponse> = {}): ImportConfirmResponse {
  return { requested: 1, created: 1, alreadyOwned: 0, submitted: 0, ownedExisting: 0, skipped: [], ...overrides };
}

async function reachPreview(rows: ImportPreviewRow[], response: ImportPreviewResponse = previewResponse(rows)) {
  previewImportMock.mockResolvedValue(response);
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <CollectionImportPage />
    </QueryClientProvider>,
  );
  const user = userEvent.setup();
  const file = new File(['Year\n'], 'my-private-file.csv', { type: 'text/csv' });
  await user.upload(await screen.findByTestId('import-file-input'), file);
  await user.click(screen.getByTestId('import-upload-submit'));
  await screen.findByTestId('import-file-line');
  return user;
}

const importEvents = () => trackMock.mock.calls.filter(([name]) => name === 'collection_import_confirmed');

describe('collection_import_confirmed', () => {
  beforeEach(() => {
    trackMock.mockClear();
    previewImportMock.mockReset();
    confirmImportMock.mockReset();
    vi.mocked(getStoredToken).mockReturnValue('tok-abc');
    vi.mocked(getCatalogFacets).mockResolvedValue({ countries: ['Canada'], denominations: ['1 Cent'] });
    vi.mocked(getCollection).mockReset();
    vi.mocked(getCollection).mockResolvedValue([]);
  });

  it('is sent once from the one-step flow, with no countries', async () => {
    confirmImportMock.mockResolvedValue(confirmResponse());
    const user = await reachPreview([MATCHED]);
    expect(importEvents()).toEqual([]);

    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-result');

    expect(importEvents()).toEqual([
      ['collection_import_confirmed', { matched: 1, submitted: 0, unmatched: 0, skipped: 0, countries: [], source: 'spreadsheet' }],
    ]);
  });

  it.each([
    ['import-source-colnect', 'colnect'],
    ['import-source-open-numismat', 'openNumismat'],
  ])('carries the source chosen on Start (%s)', async (testId, source) => {
    confirmImportMock.mockResolvedValue(confirmResponse());
    previewImportMock.mockResolvedValue(previewResponse([MATCHED]));
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <CollectionImportPage />
      </QueryClientProvider>,
    );
    const user = userEvent.setup();
    await user.click(await screen.findByTestId(testId));
    await user.upload(screen.getByTestId('import-file-input'), new File(['Year\n'], 'c.csv', { type: 'text/csv' }));
    await user.click(screen.getByTestId('import-upload-submit'));
    await user.click(await screen.findByTestId('import-confirm'));
    await screen.findByTestId('import-result');

    expect(previewImportMock.mock.calls[0][2]).toBe(source);
    expect(importEvents()).toEqual([
      ['collection_import_confirmed', { matched: 1, submitted: 0, unmatched: 0, skipped: 0, countries: [], source }],
    ]);
  });

  it('is sent once from the two-step flow, with counts and chosen country names only', async () => {
    confirmImportMock.mockResolvedValue(confirmResponse({ submitted: 1 }));
    const user = await reachPreview([MATCHED, UNMATCHED]);
    await user.click(screen.getByTestId('import-next'));
    await user.click(screen.getByTestId('import-own-group-checkbox'));

    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-result');

    expect(importEvents()).toEqual([
      ['collection_import_confirmed', { matched: 1, submitted: 1, unmatched: 0, skipped: 0, countries: ['Canada'], source: 'spreadsheet' }],
    ]);
    const sent = JSON.stringify(trackMock.mock.calls);
    expect(sent).not.toContain('bought from Ana');
    expect(sent).not.toContain('my-private-file');
  });

  it('counts the rows left unmatched when nothing was selected', async () => {
    confirmImportMock.mockResolvedValue(confirmResponse());
    const user = await reachPreview([MATCHED, UNMATCHED]);
    await user.click(screen.getByTestId('import-next'));

    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-result');

    expect(importEvents()).toEqual([
      ['collection_import_confirmed', { matched: 1, submitted: 0, unmatched: 1, skipped: 0, countries: [], source: 'spreadsheet' }],
    ]);
  });

  it('is not sent when confirm fails', async () => {
    confirmImportMock.mockRejectedValue(new ApiError(400, 'IMPORT_TOO_MANY_PENDING'));
    const user = await reachPreview([MATCHED]);

    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-confirm-error');

    expect(importEvents()).toEqual([]);
  });

  it('keeps exactly its six properties when copies, a price and a note are imported, and never carries them', async () => {
    const withDetails: ImportPreviewRow = {
      ...MATCHED,
      values: ['1950', 'USA', 'Cent', '3', '$1,450.00', 'private provenance note'],
      details: { quantity: 3, pricePaid: '1450.00', currency: 'USD', note: 'private provenance note' },
    };
    confirmImportMock.mockResolvedValue(confirmResponse());
    const response: ImportPreviewResponse = {
      ...previewResponse([withDetails]),
      headers: ['Year', 'Country', 'Denomination', 'Copies', 'Total paid', 'Notes'],
      mapping: { year: 0, country: 1, denomination: 2, copies: 3, totalPaid: 4, note: 5 },
    };
    const user = await reachPreview([withDetails], response);

    await user.click(screen.getByTestId('import-confirm'));
    await screen.findByTestId('import-result');

    expect(confirmImportMock).toHaveBeenCalledTimes(1);
    const events = importEvents();
    expect(events).toHaveLength(1);
    const [, properties] = events[0];
    expect(Object.keys(properties as Record<string, unknown>).sort()).toEqual(
      ['countries', 'matched', 'skipped', 'source', 'submitted', 'unmatched'].sort(),
    );
    const sent = JSON.stringify(trackMock.mock.calls);
    expect(sent).not.toContain('private provenance note');
    expect(sent).not.toContain('1450');
    expect(sent).not.toContain('USD');
  });
});
