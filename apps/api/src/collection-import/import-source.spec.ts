/**
 * Tests for: the optional `source` of the import preview (presets, importSourceOf, suggestMapping, service)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §1, §2 and § Interface Contract
 *                  (Shared; API: POST /api/v1/collection/import/preview)
 * Covers criteria: #2, #3, #11, #13 (source handling)
 *
 * CONTRACT_GAP: none.
 *
 * PrismaService is mocked. No database or network.
 */

import { IMPORT_FIELDS, IMPORT_SOURCES, isImportSource, type ImportSource } from '@coin-collector/shared';
import { importSourceOf, SOURCE_HEADER_PRESETS, suggestMapping } from './column-mapping';
import { CollectionImportService, type UploadedCsvFile } from './collection-import.service';

type Presets = typeof SOURCE_HEADER_PRESETS;

const EMPTY_PRESETS: Presets = { spreadsheet: {}, openNumismat: {}, colnect: {}, ucoin: {} };

describe('shared import sources', () => {
  it('lists the four sources in the order of the radios', () => {
    expect(IMPORT_SOURCES).toEqual(['spreadsheet', 'openNumismat', 'colnect', 'ucoin']);
  });

  it.each(['spreadsheet', 'openNumismat', 'colnect', 'ucoin'])('accepts %s', (value) => {
    expect(isImportSource(value)).toBe(true);
  });

  it.each([undefined, null, '', 'numista', 'Colnect', 'opennumismat', ' ucoin', 1, {}])(
    'rejects %j (exact, case-sensitive match)',
    (value) => {
      expect(isImportSource(value)).toBe(false);
    },
  );
});

describe('importSourceOf', () => {
  it.each(['openNumismat', 'colnect', 'ucoin', 'spreadsheet'] as const)('keeps %s', (source) => {
    expect(importSourceOf(source)).toBe(source);
  });

  it.each([undefined, '', 'numista', 'COLNECT', 'x'.repeat(5000)])('falls back to spreadsheet for %j', (raw) => {
    expect(importSourceOf(raw)).toBe('spreadsheet');
  });
});

describe('SOURCE_HEADER_PRESETS', () => {
  it('has an empty preset for every source until a real export file is in the repo', () => {
    expect(SOURCE_HEADER_PRESETS).toEqual(EMPTY_PRESETS);
  });
});

describe('suggestMapping with a source', () => {
  const HEADER_SETS = [
    ['Year', 'Country', 'Denomination', 'Mint mark', 'Variety', 'Grade', 'Quantity', 'Price paid', 'Currency', 'Notes'],
    ['Land', 'Wert', 'Jahr'],
    ['Title', 'Issuer', 'Face value', 'Condition', 'Comments', 'Qty'],
  ];

  it.each(IMPORT_SOURCES.flatMap((source) => HEADER_SETS.map((headers) => [source, headers] as const)))(
    'maps %s exactly as no source does for %j',
    (source, headers) => {
      expect(suggestMapping(headers, source)).toEqual(suggestMapping(headers));
    },
  );

  const presets: Presets = {
    ...EMPTY_PRESETS,
    colnect: { country: ['land'], variety: ['title'] },
  };

  it('gives a preset header name priority over a synonym in an earlier column', () => {
    expect(suggestMapping(['Country', 'Land'], 'colnect', presets)).toEqual({ country: 1 });
  });

  it('uses the preset field for a header that is also a synonym of another field', () => {
    expect(suggestMapping(['Title'], 'colnect', presets)).toEqual({ variety: 0 });
  });

  it('matches preset names ignoring case and then fills the other fields from the synonyms', () => {
    expect(suggestMapping(['LAND', 'Year', 'Denomination'], 'colnect', presets)).toEqual({
      country: 0,
      year: 1,
      denomination: 2,
    });
  });

  it('applies a preset only to its own source', () => {
    for (const source of ['spreadsheet', 'openNumismat', 'ucoin'] as ImportSource[]) {
      expect(suggestMapping(['Country', 'Land'], source, presets)).toEqual({ country: 0 });
    }
  });

  it('never maps two fields to one column', () => {
    const both: Presets = { ...EMPTY_PRESETS, ucoin: { country: ['x'], denomination: ['x'] } };
    const mapping = suggestMapping(['x', 'Year'], 'ucoin', both);
    const columns = IMPORT_FIELDS.map((field) => mapping[field]).filter((column) => column !== undefined);
    expect(columns).toHaveLength(new Set(columns).size);
    expect(mapping).toEqual({ country: 0, year: 1 });
  });
});

describe('CollectionImportService.preview with a source', () => {
  const COIN = {
    id: 'coin-a',
    country: 'USA',
    denomination: 'Cent',
    year: 1950,
    mintMark: 'D',
    variety: '',
    name: 'Lincoln Cent',
    status: 'approved',
  };

  const csv = 'Year,Country,Denomination,Mint mark,Grade\n1950,USA,Cent,D,VF\n1951,USA,Cent,,\n';
  const file: UploadedCsvFile = {
    buffer: Buffer.from(csv),
    size: csv.length,
    originalname: 'coins.csv',
    mimetype: 'text/csv',
  };

  function makeService() {
    const prisma = {
      coin: { findMany: jest.fn().mockResolvedValue([COIN]) },
      ownership: { findMany: jest.fn().mockResolvedValue([]) },
    };
    return new CollectionImportService(prisma as never);
  }

  it.each([undefined, '', 'spreadsheet', 'openNumismat', 'colnect', 'ucoin', 'numista', 'Colnect'])(
    'returns the same response as without a source for %j',
    async (source) => {
      const service = makeService();
      const expected = await service.preview('user-1', file, undefined);

      const result = await service.preview('user-1', file, undefined, source);

      expect(result).toEqual(expected);
      expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3, grade: 4 });
      expect(result.rows.map((row) => row.status)).toEqual(['matched', 'unmatched']);
    },
  );

  it('lets an explicit mapping win over the source', async () => {
    const mapping = JSON.stringify({ year: 0, country: 1, denomination: 2 });

    const result = await makeService().preview('user-1', file, mapping, 'colnect');

    expect(result.mapping).toEqual({ year: 0, country: 1, denomination: 2 });
  });
});
