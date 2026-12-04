/**
 * Tests for: defaultSide in the catalog fixtures and in the migration (R4, decision D4)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → Catalog import, § Test notes
 * Covers criteria: #4 (from prd.md), #2 (migration sets defaultSide for the design series)
 *
 * CONTRACT_GAPS: none
 *
 * Reads checked-in files only with fs.readFileSync. No network, no database.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { toCoinImageFields, toDefaultSide } from '../../../scripts/import-catalog/lib/image';
import type { RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');
const MIGRATION = path.resolve(__dirname, '../prisma/migrations/20261203230000_add_coin_sides/migration.sql');

const REVERSE_FILES = [
  'us-quarters-50-state.json',
  'us-quarters-dc-and-territories.json',
  'us-quarters-america-the-beautiful.json',
  'us-quarters-american-women.json',
  'us-quarters-semiquincentennial.json',
  'us-quarters-crossing-the-delaware.json',
  'us-dollars-presidential.json',
  'us-dollars-american-innovation.json',
  'us-dollars-sacagawea-and-native-american.json',
  'us-cents-lincoln-bicentennial.json',
  'ukraine-commemorative-1-hryvnia.json',
  'ukraine-commemorative-10-hryvnias.json',
];

const REVERSE_TRIPLES: Record<string, [string, string, string]> = {
  'us-quarters-50-state.json': ['USA', 'Quarter', '50 State Quarters'],
  'us-quarters-dc-and-territories.json': ['USA', 'Quarter', 'DC and US Territories Quarters'],
  'us-quarters-america-the-beautiful.json': ['USA', 'Quarter', 'America the Beautiful Quarters'],
  'us-quarters-american-women.json': ['USA', 'Quarter', 'American Women Quarters'],
  'us-quarters-semiquincentennial.json': ['USA', 'Quarter', 'Semiquincentennial Quarters'],
  'us-quarters-crossing-the-delaware.json': ['USA', 'Quarter', 'Washington Crossing the Delaware Quarter'],
  'us-dollars-presidential.json': ['USA', 'Dollar', 'Presidential Dollars'],
  'us-dollars-american-innovation.json': ['USA', 'Dollar', 'American Innovation Dollars'],
  'us-dollars-sacagawea-and-native-american.json': ['USA', 'Dollar', 'Sacagawea and Native American Dollars'],
  'us-cents-lincoln-bicentennial.json': ['USA', 'Cent', 'Lincoln Bicentennial Cent'],
  'ukraine-commemorative-1-hryvnia.json': ['Ukraine', '1 Hryvnia', 'Ukraine Commemorative 1 Hryvnia'],
  'ukraine-commemorative-10-hryvnias.json': ['Ukraine', '10 Hryvnias', 'Ukraine Commemorative 10 Hryvnias'],
};

function literal(triple: [string, string, string]): string {
  return `('${triple[0]}', '${triple[1]}', '${triple[2]}')`;
}

const ALL_FILES = fs
  .readdirSync(FIXTURES_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort();

function load(name: string): RawFixtureFile {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8')) as RawFixtureFile;
}

const OBVERSE_FILES = ALL_FILES.filter((name) => !REVERSE_FILES.includes(name));

describe('fixture defaultSide', () => {
  it('knows twelve design-series files, all present', () => {
    expect(REVERSE_FILES).toHaveLength(12);
    for (const name of REVERSE_FILES) {
      expect(ALL_FILES).toContain(name);
    }
  });

  it('has a file-level defaultSide of reverse on the twelve design-series files', () => {
    for (const name of REVERSE_FILES) {
      expect(load(name).defaultSide, name).toBe('reverse');
    }
  });

  it('has no defaultSide, or obverse, on every other fixture', () => {
    expect(OBVERSE_FILES.length).toBeGreaterThan(0);
    for (const name of OBVERSE_FILES) {
      const value = load(name).defaultSide;
      expect(value === undefined || value === 'obverse', `${name}: ${String(value)}`).toBe(true);
    }
  });

  it('matches the triples used in the migration table (country, denomination, name)', () => {
    for (const name of REVERSE_FILES) {
      const fixture = load(name);
      expect([fixture.country, fixture.denomination, fixture.name], name).toEqual(REVERSE_TRIPLES[name]);
    }
  });
});

describe('migration defaultSide update (D4)', () => {
  const sql = fs.readFileSync(MIGRATION, 'utf8');

  it('contains the literal triple of every design-series fixture', () => {
    for (const name of REVERSE_FILES) {
      expect(sql, name).toContain(literal(REVERSE_TRIPLES[name]));
    }
  });

  it('contains no triple of a date-and-mint fixture', () => {
    for (const name of OBVERSE_FILES) {
      const fixture = load(name);
      expect(sql, name).not.toContain(literal([fixture.country, fixture.denomination, fixture.name]));
    }
  });

  it('only adds: it has no DROP COLUMN (expand only)', () => {
    expect(sql).not.toMatch(/DROP\s+COLUMN/i);
  });
});

describe('every fixture coin is accepted by the new import rules', () => {
  it.each(ALL_FILES)('%s: toCoinImageFields and toDefaultSide do not throw', (name) => {
    const fixture = load(name);
    for (const coin of fixture.coins) {
      expect(() => toCoinImageFields(coin)).not.toThrow();
      const side = toDefaultSide(fixture, coin);
      expect(['obverse', 'reverse']).toContain(side);
    }
  });

  it('gives the design-series coins reverse and the others obverse unless a coin says otherwise', () => {
    for (const name of REVERSE_FILES) {
      const fixture = load(name);
      const coin = fixture.coins.find((c) => c.defaultSide === undefined);
      if (coin) expect(toDefaultSide(fixture, coin), name).toBe('reverse');
    }
    for (const name of OBVERSE_FILES) {
      const fixture = load(name);
      const coin = fixture.coins.find((c) => c.defaultSide === undefined);
      if (coin) expect(toDefaultSide(fixture, coin), name).toBe('obverse');
    }
  });
});
