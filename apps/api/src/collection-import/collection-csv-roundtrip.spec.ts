/**
 * Tests for: buildCollectionCsv output through parseCsv -> suggestMapping -> matchRows (import round trip)
 * Contract source: runs/run_20261111_062918/plan.md § Interface Contract (Function: buildCollectionCsv; Existing modules the tests import)
 *                   runs/run_20261212_220243/plan.md § Interface Contract (Export R30; API: import cells)
 * Covers criteria: #11 (from runs/run_20261111_062918/prd.md); #20, #21 (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Test 2 reads checked-in files only (scripts/import-catalog/fixtures/*.json) with fs.readFileSync,
 * the same way import-matcher.fixture.spec.ts does; no network, no database.
 *
 * run_20261212_220243: the export has four more columns; the suggested mapping now maps all of them
 * (copies 10, totalPaid 11, currency 12, note 13), and the quantity, price, currency and note come back unchanged.
 */

import * as fs from 'fs';
import * as path from 'path';
import {
  COIN_GRADES,
  type CoinGrade,
  type CollectionCsvItem,
  type OwnershipCurrency,
  buildCollectionCsv,
  sanitizeIdentityField,
} from '@coin-collector/shared';
import { suggestMapping } from './column-mapping';
import { decodeCsvBuffer, parseCsv } from './csv-parser';
import { collectGradeWarnings } from './import-grades';
import { collectDetailWarnings } from './import-details';
import { type CatalogSnapshotCoin, matchRows } from './import-matcher';

interface Entry {
  coin: CatalogSnapshotCoin;
  grade: CoinGrade | null;
  quantity?: number;
  pricePaid?: string | null;
  currency?: OwnershipCurrency | null;
  note?: string | null;
}

function coinOf(
  id: string,
  country: string,
  denomination: string,
  year: number,
  mintMark: string,
  variety: string,
  name: string,
): CatalogSnapshotCoin {
  return { id, country, denomination, year, mintMark, variety, name };
}

function toItem(entry: Entry): CollectionCsvItem {
  return {
    coin: { ...entry.coin, isKeyDate: false, mintage: null },
    grade: entry.grade,
    ownedAt: new Date(2026, 0, 5, 12),
    ...(entry.quantity === undefined ? {} : { quantity: entry.quantity }),
    ...(entry.pricePaid === undefined ? {} : { pricePaid: entry.pricePaid }),
    ...(entry.currency === undefined ? {} : { currency: entry.currency }),
    ...(entry.note === undefined ? {} : { note: entry.note }),
  };
}

function roundTrip(entries: Entry[], catalog: CatalogSnapshotCoin[]) {
  const csv = buildCollectionCsv(entries.map(toItem));
  const parsed = parseCsv(decodeCsvBuffer(Buffer.from(csv, 'utf8')));
  const mapping = suggestMapping(parsed.headers);
  const results = matchRows({ rows: parsed.rows, mapping, catalog, ownedCoinIds: new Set() });
  const warnings = [...collectGradeWarnings(parsed.rows, mapping), ...collectDetailWarnings(parsed.rows, mapping)];
  return { csv, parsed, mapping, results, warnings };
}

const FULL_MAPPING = {
  country: 0,
  denomination: 1,
  year: 2,
  mintMark: 3,
  variety: 4,
  grade: 5,
  copies: 10,
  totalPaid: 11,
  currency: 12,
  note: 13,
};

describe('collection CSV round trip (inline catalog)', () => {
  // Listed in the order the export sorts them: country (code-unit), denomination (numeric), year, mint, variety.
  const expectedOrder: Entry[] = [
    { coin: coinOf('c-1909-s', 'USA', 'Cent', 1909, 'S', '', 'Lincoln Cent'), grade: 'VF' },
    { coin: coinOf('c-1944', 'USA', 'Cent', 1944, '', '', 'Lincoln Cent'), grade: null },
    { coin: coinOf('c-1955', 'USA', 'Cent', 1955, '', '', 'Lincoln "Wheat", Cent'), grade: 'XF' },
    {
      coin: coinOf('c-1955-dd', 'USA', 'Cent', 1955, '', 'Doubled Die, Obverse', 'Lincoln Cent'),
      grade: 'AU',
    },
    { coin: coinOf('c-1999-wide', 'USA', 'Cent', 1999, '', '"Wide AM"', 'Lincoln Cent'), grade: 'UNC' },
    { coin: coinOf('c-uk-5', 'Ukraine', '5 Kopiyok', 2011, '', '', '5 Kopiyok'), grade: 'VG' },
    { coin: coinOf('c-uk-10', 'Ukraine', '10 Kopiyok', 2011, '', '', '10 Kopiyok'), grade: 'F' },
  ];
  const catalog = expectedOrder.map((e) => e.coin);

  it('maps the export header with no manual mapping and no combined column', () => {
    const { mapping } = roundTrip([...expectedOrder].reverse(), catalog);
    expect(mapping).toEqual(FULL_MAPPING);
    expect(mapping).not.toHaveProperty('combined');
  });

  it('parses one row per exported coin', () => {
    const { parsed } = roundTrip([...expectedOrder].reverse(), catalog);
    expect(parsed.rows).toHaveLength(expectedOrder.length);
  });

  it('matches every row to its original coin with its grade, and raises no warnings', () => {
    // Input is reversed so the export has to sort it back into expectedOrder.
    const { results, warnings } = roundTrip([...expectedOrder].reverse(), catalog);

    expect(results.map((r) => r.status)).toEqual(expectedOrder.map(() => 'matched'));
    expect(results.map((r) => r.coin?.id)).toEqual(expectedOrder.map((e) => e.coin.id));
    expect(results.map((r) => r.grade)).toEqual(expectedOrder.map((e) => e.grade));
    expect(results.every((r) => r.duplicateOfLine === null)).toBe(true);
    expect(warnings).toEqual([]);
  });

  it('keeps the variety coin and the plain coin of the same year apart', () => {
    const { results } = roundTrip([...expectedOrder].reverse(), catalog);
    const plain = results.find((r) => r.coin?.id === 'c-1955');
    const variety = results.find((r) => r.coin?.id === 'c-1955-dd');
    expect(plain?.grade).toBe('XF');
    expect(variety?.grade).toBe('AU');
  });

  it('a different grade assignment comes back differently (the grades are really read from the file)', () => {
    const swapped: Entry[] = expectedOrder.map((e, i) => ({
      ...e,
      grade: i === 1 ? 'G' : e.grade,
    }));
    const { results } = roundTrip(swapped, catalog);
    expect(results[1].grade).toBe('G');
    expect(results[1].coin?.id).toBe('c-1944');
  });
});

describe('collection CSV round trip: quantity, price, currency and note (criteria #20, #21)', () => {
  const a = coinOf('d-a', 'USA', 'Cent', 1909, '', '', 'Lincoln Cent');
  const b = coinOf('d-b', 'USA', 'Cent', 1910, '', '', 'Lincoln Cent');
  const c = coinOf('d-c', 'USA', 'Cent', 1911, '', '', 'Lincoln Cent');
  const d = coinOf('d-d', 'USA', 'Cent', 1912, '', '', 'Lincoln Cent');
  const e = coinOf('d-e', 'USA', 'Cent', 1913, '', '', 'Lincoln Cent');
  const catalog = [a, b, c, d, e];

  const entries: Entry[] = [
    { coin: a, grade: 'F', quantity: 3, pricePaid: '1450.00', currency: 'EUR', note: 'Bought at a fair.\nSecond line, with "quotes"' },
    { coin: b, grade: null, quantity: 1, pricePaid: '0.00', currency: 'USD', note: null },
    { coin: c, grade: null, quantity: 9999, pricePaid: null, currency: null, note: '=SUM(A1)' },
    { coin: d, grade: null, quantity: 2, pricePaid: '99999999.99', currency: 'SEK', note: "'43 steel cent" },
    { coin: e, grade: null, quantity: 1, pricePaid: null, currency: null, note: null },
  ];

  it('returns the same quantity, price, currency and note for every coin', () => {
    const { results } = roundTrip(entries, catalog);

    expect(results.map((r) => r.coin?.id)).toEqual(['d-a', 'd-b', 'd-c', 'd-d', 'd-e']);
    expect(results.map((r) => r.details)).toEqual([
      { quantity: 3, pricePaid: '1450.00', currency: 'EUR', note: 'Bought at a fair.\nSecond line, with "quotes"' },
      { quantity: 1, pricePaid: '0.00', currency: 'USD', note: null },
      { quantity: 9999, pricePaid: null, currency: null, note: '=SUM(A1)' },
      { quantity: 2, pricePaid: '99999999.99', currency: 'SEK', note: "'43 steel cent" },
      { quantity: 1, pricePaid: null, currency: null, note: null },
    ]);
  });

  it('raises no warnings for the app\'s own export', () => {
    expect(roundTrip(entries, catalog).warnings).toEqual([]);
  });

  it('writes the formula prefix on export and removes it again on import', () => {
    const { csv, results } = roundTrip(entries, catalog);
    expect(csv).toContain("'=SUM(A1)");
    expect(results[2].details?.note).toBe('=SUM(A1)');
  });

  it('different values come back different', () => {
    const changed = entries.map((en, i) => (i === 0 ? { ...en, quantity: 4, currency: 'GBP' as const } : en));
    const { results } = roundTrip(changed, catalog);
    expect(results[0].details).toMatchObject({ quantity: 4, currency: 'GBP' });
  });
});

describe('collection CSV round trip (whole fixture catalog)', () => {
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
      const data = JSON.parse(
        fs.readFileSync(path.join(CATALOG_FIXTURES_DIR, file), 'utf8'),
      ) as CatalogFixtureFile;
      for (const c of data.coins) {
        const mintMark = sanitizeIdentityField(c.mintMark);
        const variety = sanitizeIdentityField(c.variety);
        const key = `${data.country}|${data.denomination}|${c.year}|${mintMark}|${variety}`;
        result.push({
          id: key,
          name: key,
          country: data.country,
          denomination: data.denomination,
          year: c.year,
          mintMark,
          variety,
        });
      }
    }
    return result;
  }

  it('exports every catalog coin with a cycling grade and imports each back onto itself', () => {
    const catalog = buildCatalog();
    expect(catalog.length).toBeGreaterThan(300);

    const cycle: Array<CoinGrade | null> = [null, ...COIN_GRADES];
    const entries: Entry[] = catalog.map((coin, i) => ({ coin, grade: cycle[i % cycle.length] }));
    const gradeById = new Map(entries.map((e) => [e.coin.id, e.grade]));

    const { parsed, mapping, results, warnings } = roundTrip(entries, catalog);

    expect(mapping).toEqual(FULL_MAPPING);
    expect(parsed.rows).toHaveLength(catalog.length);

    const notMatched = results.filter((r) => r.status !== 'matched').map((r) => [r.line, r.status, r.values]);
    expect(notMatched).toEqual([]);

    const wrongGrade = results
      .filter((r) => r.grade !== gradeById.get(r.coin?.id ?? ''))
      .map((r) => [r.line, r.coin?.id, r.grade]);
    expect(wrongGrade).toEqual([]);

    expect(new Set(results.map((r) => r.coin?.id))).toEqual(new Set(catalog.map((c) => c.id)));
    expect(results.every((r) => r.duplicateOfLine === null)).toBe(true);
    expect(warnings).toEqual([]);
    expect(new Set(gradeById.values()).size).toBeGreaterThan(1);
  });
});
