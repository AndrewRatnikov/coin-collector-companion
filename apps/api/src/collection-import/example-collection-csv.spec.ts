/**
 * Tests for: apps/web/public/example-collection.csv (served example file)
 * Contract source: runs/run_20261225_123215/plan.md § Approach §10 and § Interface Contract § Test notes
 * Covers criteria: #6
 *
 * CONTRACT_GAP: none.
 *
 * Reads checked-in files only (the example CSV and scripts/import-catalog/fixtures/*.json), like
 * collection-csv-roundtrip.spec.ts; no database, no network.
 */

import * as fs from 'fs';
import * as path from 'path';
import { COLLECTION_CSV_HEADER, isImportMappingComplete, sanitizeIdentityField } from '@coin-collector/shared';
import { suggestMapping } from './column-mapping';
import { decodeCsvBuffer, parseCsv } from './csv-parser';
import { collectDetailWarnings } from './import-details';
import { collectGradeWarnings } from './import-grades';
import { type CatalogSnapshotCoin, matchRows } from './import-matcher';

const EXAMPLE_PATH = path.resolve(__dirname, '../../../web/public/example-collection.csv');
const CATALOG_FIXTURES_DIR = path.resolve(__dirname, '../../../../scripts/import-catalog/fixtures');

interface CatalogFixtureFile {
  country: string;
  denomination: string;
  coins: Array<{ year: number; mintMark: string | null; variety: string | null }>;
}

function buildCatalog(): CatalogSnapshotCoin[] {
  const result: CatalogSnapshotCoin[] = [];
  const files = fs.readdirSync(CATALOG_FIXTURES_DIR).filter((f) => f.endsWith('.json'));
  for (const file of files) {
    const data = JSON.parse(fs.readFileSync(path.join(CATALOG_FIXTURES_DIR, file), 'utf8')) as CatalogFixtureFile;
    for (const c of data.coins) {
      const mintMark = sanitizeIdentityField(c.mintMark);
      const variety = sanitizeIdentityField(c.variety);
      const key = `${data.country}|${data.denomination}|${c.year}|${mintMark}|${variety}`;
      result.push({ id: key, name: key, country: data.country, denomination: data.denomination, year: c.year, mintMark, variety });
    }
  }
  return result;
}

function read() {
  const buffer = fs.readFileSync(EXAMPLE_PATH);
  const parsed = parseCsv(decodeCsvBuffer(buffer));
  const mapping = suggestMapping(parsed.headers);
  return { buffer, parsed, mapping };
}

describe('example-collection.csv', () => {
  it('starts with a UTF-8 byte order mark and has the export header', () => {
    const { buffer } = read();

    expect([...buffer.subarray(0, 3)]).toEqual([0xef, 0xbb, 0xbf]);
    const firstLine = buffer.subarray(3).toString('utf8').split(/\r?\n/)[0];
    expect(firstLine).toBe(COLLECTION_CSV_HEADER);
  });

  it('has five rows', () => {
    expect(read().parsed.rows).toHaveLength(5);
  });

  it('needs no manual mapping', () => {
    expect(isImportMappingComplete(read().mapping)).toBe(true);
  });

  it('matches each row to exactly one, different, catalog coin with no warnings', () => {
    const { parsed, mapping } = read();

    const results = matchRows({ rows: parsed.rows, mapping, catalog: buildCatalog(), ownedCoinIds: new Set() });

    expect(results.map((r) => [r.line, r.status])).toEqual(results.map((r) => [r.line, 'matched']));
    expect(results).toHaveLength(5);
    expect(new Set(results.map((r) => r.coin?.id)).size).toBe(5);
    expect([...collectGradeWarnings(parsed.rows, mapping), ...collectDetailWarnings(parsed.rows, mapping)]).toEqual([]);
  });

  it('carries one grade, one price with its currency and one note', () => {
    const { parsed, mapping } = read();

    const results = matchRows({ rows: parsed.rows, mapping, catalog: buildCatalog(), ownedCoinIds: new Set() });

    expect(results.filter((r) => r.grade !== null)).toHaveLength(1);
    const priced = results.filter((r) => (r.details?.pricePaid ?? null) !== null);
    expect(priced).toHaveLength(1);
    expect(priced[0].details?.currency).not.toBeNull();
    expect(results.filter((r) => (r.details?.note ?? null) !== null)).toHaveLength(1);
  });
});
