/**
 * Tests for: scripts/import-catalog/lib/metal.ts (melt value, run_20261221_212338)
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → Import: scripts/import-catalog/lib/metal.ts
 * Covers criteria: #3 (parser, pure weight), #4 (overrides), #15 (parser unit tests) (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * The parser, the pure weight and the override table are pure functions. The last block reads the checked-in
 * fixture files with fs.readFileSync (no network, no database) and runs toMetalFields over every coin.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import {
  GRAMS_PER_TROY_OUNCE,
  NO_METAL,
  findMetalOverride,
  parseMaterial,
  pureWeightOzt,
  toMetalFields,
} from '../../../scripts/import-catalog/lib/metal';
import type { MetalSource } from '../../../scripts/import-catalog/lib/metal';
import { toSpecFields } from '../../../scripts/import-catalog/lib/specs';
import type { RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');

function source(overrides: Partial<MetalSource> = {}): MetalSource {
  return {
    country: 'USA',
    denomination: 'Dime',
    name: 'Roosevelt Dime',
    year: 1950,
    material: null,
    weightG: null,
    ...overrides,
  };
}

describe('GRAMS_PER_TROY_OUNCE and NO_METAL', () => {
  it('uses the exact grams per troy ounce', () => {
    expect(GRAMS_PER_TROY_OUNCE).toBe(31.1034768);
  });

  it('NO_METAL has no purity and no pure weight', () => {
    expect(NO_METAL).toEqual({ metal: 'none', purity: null, pureMetalOzt: null });
  });
});

describe('parseMaterial', () => {
  it('reads the silver percentage from a 90% silver coin', () => {
    expect(parseMaterial('Silver (90% silver, 10% copper)')).toEqual({ metal: 'silver', purity: 0.9 });
  });

  it('reads a different percentage and a different position of the metal in the text', () => {
    expect(parseMaterial('Silver alloy (56% copper, 35% silver, 9% manganese)')).toEqual({
      metal: 'silver',
      purity: 0.35,
    });
    expect(parseMaterial('Silver (40% silver, 60% copper)')).toEqual({ metal: 'silver', purity: 0.4 });
  });

  it('reads gold and keeps four decimals', () => {
    expect(parseMaterial('Gold (91.67% gold, 8.33% copper)')).toEqual({ metal: 'gold', purity: 0.9167 });
    expect(parseMaterial('Gold (90% gold, 10% copper)')).toEqual({ metal: 'gold', purity: 0.9 });
  });

  it('is case-insensitive', () => {
    expect(parseMaterial('SILVER (90% SILVER, 10% COPPER)')).toEqual({ metal: 'silver', purity: 0.9 });
    expect(parseMaterial('silver (92.5% Silver, 7.5% copper)')).toEqual({ metal: 'silver', purity: 0.925 });
  });

  it('accepts 100% and rejects 0% and anything above 100%', () => {
    expect(parseMaterial('Silver (100% silver)')).toEqual({ metal: 'silver', purity: 1 });
    expect(parseMaterial('Silver (0% silver, 100% copper)')).toBeNull();
    expect(parseMaterial('Silver (120% silver)')).toBeNull();
  });

  it('gives null for a metal with no percentage', () => {
    expect(parseMaterial('Silver')).toBeNull();
    expect(parseMaterial('Gold')).toBeNull();
    expect(parseMaterial('Silver alloy')).toBeNull();
  });

  it('gives null for non-precious materials', () => {
    expect(parseMaterial('Bronze')).toBeNull();
    expect(parseMaterial('Copper-nickel clad copper (91.67% copper, 8.33% nickel)')).toBeNull();
    expect(parseMaterial('Cupronickel (75% copper, 25% nickel)')).toBeNull();
  });

  it('gives null for empty and missing text', () => {
    expect(parseMaterial('')).toBeNull();
    expect(parseMaterial(null)).toBeNull();
  });

  it('gives null for a plated coin, even with a percentage', () => {
    expect(parseMaterial('Gold-plated copper')).toBeNull();
    expect(parseMaterial('Copper (99% copper), gold plated, 24% gold')).toBeNull();
    expect(parseMaterial('Silver (90% silver, 10% copper), plated')).toBeNull();
  });

  it('gives null when one metal has more than one percentage', () => {
    expect(parseMaterial('Clad (80% silver layers, 21% silver core)')).toBeNull();
    expect(parseMaterial('Silver (80% silver, 20% silver)')).toBeNull();
  });

  it('with both metals, uses the one the text starts with', () => {
    expect(parseMaterial('Gold (90% gold, 10% silver)')).toEqual({ metal: 'gold', purity: 0.9 });
    expect(parseMaterial('Silver (60% silver, 40% gold)')).toEqual({ metal: 'silver', purity: 0.6 });
  });

  it('with both metals and a text that starts with neither, gives null', () => {
    expect(parseMaterial('Alloy (90% gold, 10% silver)')).toBeNull();
  });
});

describe('pureWeightOzt', () => {
  it('is weight x purity / grams per troy ounce, rounded to 4 decimals', () => {
    expect(pureWeightOzt(2.5, 0.9)).toBe(0.0723);
    expect(pureWeightOzt(6.25, 0.9)).toBe(0.1808);
    expect(pureWeightOzt(5, 0.35)).toBe(0.0563);
  });

  it('gives exactly 1 for one troy ounce of pure metal', () => {
    expect(pureWeightOzt(GRAMS_PER_TROY_OUNCE, 1)).toBe(1);
  });

  it('derives 0.7735 from the rounded 26.73 g, which is why the dollar value is an explicit override', () => {
    expect(pureWeightOzt(26.73, 0.9)).toBe(0.7735);
  });

  it('gives different results for different weights and purities', () => {
    expect(pureWeightOzt(10, 0.9)).not.toBe(pureWeightOzt(10, 0.5));
    expect(pureWeightOzt(10, 0.9)).not.toBe(pureWeightOzt(20, 0.9));
    expect(pureWeightOzt(16, 0.72)).toBe(0.3704);
  });
});

describe('findMetalOverride', () => {
  const dime = (year: number) => findMetalOverride(source({ denomination: 'Dime', year }));

  it('covers 90% dimes from 1874 to 1964, and nothing outside', () => {
    expect(dime(1874)).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.0723 });
    expect(dime(1964)).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.0723 });
    expect(dime(1873)).toBeNull();
    expect(dime(1965)).toBeNull();
  });

  it('covers 90% quarters with their own pure weight', () => {
    const quarter = (year: number) => findMetalOverride(source({ denomination: 'Quarter', year }));
    expect(quarter(1932)).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.1808 });
    expect(quarter(1964)).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.1808 });
    expect(quarter(1965)).toBeNull();
    expect(quarter(1873)).toBeNull();
  });

  it('covers 90% half dollars to 1964 and 40% Kennedy halves from 1965 to 1970', () => {
    const half = (year: number) => findMetalOverride(source({ denomination: 'Half Dollar', year }));
    expect(half(1964)).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.3617 });
    expect(half(1965)).toEqual({ metal: 'silver', purity: 0.4, pureMetalOzt: 0.1479 });
    expect(half(1970)).toEqual({ metal: 'silver', purity: 0.4, pureMetalOzt: 0.1479 });
    expect(half(1971)).toBeNull();
    expect(half(1873)).toBeNull();
  });

  it('covers the 1942-1945 nickel only when the material is the 35% silver alloy', () => {
    const wartime = 'Silver alloy (56% copper, 35% silver, 9% manganese)';
    const nickel = (year: number, material: string | null) =>
      findMetalOverride(source({ denomination: 'Nickel', name: 'Jefferson Nickel', year, material }));
    expect(nickel(1942, wartime)).toEqual({ metal: 'silver', purity: 0.35, pureMetalOzt: 0.0563 });
    expect(nickel(1945, wartime)).toEqual({ metal: 'silver', purity: 0.35, pureMetalOzt: 0.0563 });
    expect(nickel(1942, 'Cupronickel (75% copper, 25% nickel)')).toBeNull();
    expect(nickel(1942, null)).toBeNull();
    expect(nickel(1941, wartime)).toBeNull();
    expect(nickel(1946, wartime)).toBeNull();
    expect(nickel(1943, 'Silver alloy (56% copper, 40% silver, 4% manganese)')).toBeNull();
  });

  it('covers Morgan and Peace dollars from 1878 to 1935 with the statutory 0.7734', () => {
    const dollar = (year: number, name: string) =>
      findMetalOverride(source({ denomination: 'Dollar', name, year }));
    expect(dollar(1921, 'Morgan Dollar')).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 });
    expect(dollar(1922, 'Peace Dollar')).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 });
    expect(dollar(1878, 'Morgan Dollar')).not.toBeNull();
    expect(dollar(1935, 'Peace Dollar')).not.toBeNull();
    expect(dollar(1877, 'Morgan Dollar')).toBeNull();
    expect(dollar(1936, 'Peace Dollar')).toBeNull();
  });

  it('does not claim other dollars or names that only contain the word', () => {
    const dollar = (year: number, name: string) =>
      findMetalOverride(source({ denomination: 'Dollar', name, year }));
    expect(dollar(1971, 'Eisenhower Dollars')).toBeNull();
    expect(dollar(1900, 'Trade Dollar')).toBeNull();
    expect(dollar(1900, 'Morganite Dollar')).toBeNull();
  });

  it('needs country USA and the exact denomination', () => {
    expect(findMetalOverride(source({ country: 'Canada', denomination: 'Dime', year: 1950 }))).toBeNull();
    expect(findMetalOverride(source({ country: 'Ukraine', denomination: 'Dime', year: 1950 }))).toBeNull();
    expect(findMetalOverride(source({ denomination: 'dime', year: 1950 }))).toBeNull();
    expect(findMetalOverride(source({ denomination: '10 Cents', year: 1950 }))).toBeNull();
    expect(findMetalOverride(source({ denomination: 'Cent', year: 1950 }))).toBeNull();
  });
});

describe('toMetalFields', () => {
  it('uses the override, which wins over the material text and needs no weight', () => {
    expect(
      toMetalFields(source({ denomination: 'Dime', year: 1950, material: 'Bronze', weightG: null })),
    ).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.0723 });
    expect(
      toMetalFields(
        source({ denomination: 'Dollar', name: 'Morgan Dollar', year: 1921, material: 'Silver', weightG: 26.73 }),
      ),
    ).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 });
  });

  it('parses the material and the weight when there is no override', () => {
    expect(
      toMetalFields(
        source({
          country: 'Mexico',
          denomination: '1 Peso',
          name: 'Peso',
          year: 1950,
          material: 'Silver (72% silver, 28% copper)',
          weightG: 16,
        }),
      ),
    ).toEqual({ metal: 'silver', purity: 0.72, pureMetalOzt: 0.3704 });
    expect(
      toMetalFields(
        source({
          country: 'Mexico',
          denomination: '1 Peso',
          name: 'Peso',
          year: 1950,
          material: 'Gold (90% gold, 10% copper)',
          weightG: 10,
        }),
      ),
    ).toEqual({ metal: 'gold', purity: 0.9, pureMetalOzt: 0.2894 });
  });

  it('gives NO_METAL for a parsed metal when the weight is null, zero or negative', () => {
    const base = { country: 'Mexico', denomination: '1 Peso', name: 'Peso', year: 1950 };
    const material = 'Silver (72% silver, 28% copper)';
    expect(toMetalFields(source({ ...base, material, weightG: null }))).toEqual(NO_METAL);
    expect(toMetalFields(source({ ...base, material, weightG: 0 }))).toEqual(NO_METAL);
    expect(toMetalFields(source({ ...base, material, weightG: -3 }))).toEqual(NO_METAL);
  });

  it('gives NO_METAL for copper, nickel and clad coins', () => {
    expect(
      toMetalFields(
        source({
          denomination: 'Dime',
          year: 1965,
          material: 'Copper-nickel clad copper (91.67% copper, 8.33% nickel)',
          weightG: 2.268,
        }),
      ),
    ).toEqual(NO_METAL);
    expect(
      toMetalFields(
        source({ denomination: 'Cent', name: 'Lincoln Cent', year: 1909, material: 'Bronze', weightG: 3.11 }),
      ),
    ).toEqual(NO_METAL);
  });
});

describe('toMetalFields over the checked-in fixture files', () => {
  const SILVER_FILES = [
    'us-dimes-roosevelt-silver.json',
    'us-quarters-washington-silver.json',
    'us-nickels-jefferson-wartime-silver.json',
    'us-dollars-morgan.json',
    'us-dollars-peace.json',
  ];

  function load(file: string): RawFixtureFile {
    return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, file), 'utf8')) as RawFixtureFile;
  }

  function fieldsOf(file: RawFixtureFile) {
    return file.coins.map((entry) => {
      const specs = toSpecFields(file, entry);
      return {
        year: entry.year,
        fields: toMetalFields({
          country: file.country,
          denomination: file.denomination,
          name: file.name,
          year: entry.year,
          material: specs.material,
          weightG: specs.weightG,
        }),
      };
    });
  }

  const allFiles = fs.readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'));

  it('finds the fixture files', () => {
    expect(allFiles.length).toBeGreaterThan(30);
    for (const file of SILVER_FILES) expect(allFiles).toContain(file);
  });

  it('gives every coin in the five silver files silver with a purity and a pure weight', () => {
    for (const file of SILVER_FILES) {
      const rows = fieldsOf(load(file));
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect({ file, year: row.year, metal: row.fields.metal }).toEqual({
          file,
          year: row.year,
          metal: 'silver',
        });
        expect(row.fields.purity).toBeGreaterThan(0);
        expect(row.fields.purity).toBeLessThanOrEqual(1);
        expect(row.fields.pureMetalOzt).toBeGreaterThan(0);
      }
    }
  });

  it('gives Morgan and Peace dollars 0.9 and 0.7734 for every coin', () => {
    for (const file of ['us-dollars-morgan.json', 'us-dollars-peace.json']) {
      for (const row of fieldsOf(load(file))) {
        expect(row.fields).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 });
      }
    }
  });

  it('gives the silver dimes and quarters their table weights, and the war nickels 0.35 and 0.0563', () => {
    for (const row of fieldsOf(load('us-dimes-roosevelt-silver.json'))) {
      expect(row.fields).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.0723 });
    }
    for (const row of fieldsOf(load('us-quarters-washington-silver.json'))) {
      expect(row.fields).toEqual({ metal: 'silver', purity: 0.9, pureMetalOzt: 0.1808 });
    }
    for (const row of fieldsOf(load('us-nickels-jefferson-wartime-silver.json'))) {
      expect(row.fields).toEqual({ metal: 'silver', purity: 0.35, pureMetalOzt: 0.0563 });
    }
  });

  it('gives every other fixture file metal none, with no purity and no pure weight', () => {
    const others = allFiles.filter((f) => !SILVER_FILES.includes(f));
    expect(others.length).toBeGreaterThan(20);
    for (const file of others) {
      for (const row of fieldsOf(load(file))) {
        expect({ file, year: row.year, fields: row.fields }).toEqual({ file, year: row.year, fields: NO_METAL });
      }
    }
  });
});
