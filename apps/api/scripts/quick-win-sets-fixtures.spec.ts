/**
 * Tests for: the 2026 Semiquincentennial nickel, dime and half dollar fixtures, and five
 * checklists built from them and from existing fixtures: "Semiquincentennial Coins 2026",
 * "Westward Journey Nickels", "Lincoln Bicentennial Cents", "Silver Roosevelt Dimes 1946-1964"
 * and "Silver Washington Quarters 1932-1964".
 *
 * Reads checked-in files only with fs.readFileSync; no network, no database, no mocks.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { sanitizeIdentityField } from '@coin-collector/shared';
import { toSpecFields } from '../../../scripts/import-catalog/lib/specs';
import type { RawCoinEntry, RawFixtureFile } from '../../../scripts/import-catalog/lib/types';
import { resolveTemplatePaths } from './seed-canonical-sets';
import type { SeedTemplate } from './seed-canonical-sets';

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');
const TEMPLATES_DIR = path.resolve(__dirname, '../../../seed/templates');

type Fixture = RawFixtureFile & { defaultSide?: string; yearRange?: number[] };

function readJson<T>(file: string): T {
  return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
}
const fixture = (name: string) => readJson<Fixture>(path.join(FIXTURES_DIR, name));
const template = (name: string) => readJson<SeedTemplate>(path.join(TEMPLATES_DIR, name));

function fixtureKey(file: Pick<RawFixtureFile, 'country' | 'denomination'>, c: RawCoinEntry): string {
  return `${file.country}|${file.denomination}|${c.year}|${sanitizeIdentityField(c.mintMark)}|${sanitizeIdentityField(c.variety)}`;
}
function templateKey(c: SeedTemplate['coins'][number]): string {
  return `${c.country}|${c.denomination}|${c.year}|${c.mintMark}|${c.variety}`;
}
function asTemplateCoins(file: Fixture, coins: RawCoinEntry[] = file.coins): SeedTemplate['coins'] {
  return coins.map((c) => ({
    country: file.country,
    denomination: file.denomination,
    year: c.year,
    mintMark: sanitizeIdentityField(c.mintMark),
    variety: sanitizeIdentityField(c.variety),
  }));
}

const allFixtures = fs
  .readdirSync(FIXTURES_DIR)
  .filter((f) => f.endsWith('.json'))
  .map((f) => fixture(f));
const allFixtureKeys = allFixtures.flatMap((f) => f.coins.map((c) => fixtureKey(f, c)));

const NEW_2026 = [
  {
    file: 'us-nickels-semiquincentennial.json',
    denomination: 'Nickel',
    name: 'Jefferson Nickel',
    specs: { diameterMm: 21.21, weightG: 5, thicknessMm: null, material: 'Copper-nickel (75% copper, 25% nickel)' },
  },
  {
    file: 'us-dimes-emerging-liberty.json',
    denomination: 'Dime',
    name: 'Emerging Liberty Dime',
    specs: {
      diameterMm: 17.91,
      weightG: 2.268,
      thicknessMm: 1.35,
      material: 'Copper-nickel clad copper (91.67% copper, 8.33% nickel)',
    },
  },
  {
    file: 'us-half-dollars-enduring-liberty.json',
    denomination: 'Half Dollar',
    name: 'Enduring Liberty Half Dollar',
    specs: {
      diameterMm: 30.61,
      weightG: 11.34,
      thicknessMm: 2.15,
      material: 'Copper-nickel clad copper (91.67% copper, 8.33% nickel)',
    },
  },
];

describe('2026 Semiquincentennial nickel, dime and half dollar fixtures', () => {
  it.each(NEW_2026)('$file: USA, $denomination, $name, 2026 P and D, no variety, null mintage', (spec) => {
    const f = fixture(spec.file);
    expect(f.country).toBe('USA');
    expect(f.denomination).toBe(spec.denomination);
    expect(f.name).toBe(spec.name);
    expect(f.yearRange).toEqual([2026, 2026]);
    expect(f.defaultSide).toBeUndefined();
    expect(f.coins.map((c) => [c.year, c.mintMark, c.variety, c.mintage, c.isKeyDate])).toEqual([
      [2026, 'P', null, null, false],
      [2026, 'D', null, null, false],
    ]);
  });

  it.each(NEW_2026)('$file: specs from the file-level block', (spec) => {
    const f = fixture(spec.file);
    for (const c of f.coins) {
      const s = toSpecFields(f, c);
      expect({
        diameterMm: s.diameterMm,
        weightG: s.weightG,
        thicknessMm: s.thicknessMm ?? null,
        material: s.material,
      }).toEqual(spec.specs);
    }
  });

  it.each(NEW_2026)('$file: cites the Wikipedia article, the mint production figures and the specs', (spec) => {
    const sources = JSON.stringify(fixture(spec.file).sources);
    expect(sources).toContain('United_States_Semiquincentennial_coinage.2026-11-21.json');
    expect(sources).toContain('coinnews.net');
    expect(sources).toContain('physical specs');
  });

  it('adds six keys that no other fixture has', () => {
    const newKeys = NEW_2026.flatMap((s) => {
      const f = fixture(s.file);
      return f.coins.map((c) => fixtureKey(f, c));
    });
    expect(newKeys).toHaveLength(6);
    for (const k of newKeys) expect(allFixtureKeys.filter((x) => x === k)).toHaveLength(1);
  });

  it('leaves the Jefferson nickel files ending at 2025', () => {
    const cn = fixture('us-nickels-jefferson-copper-nickel.json');
    expect(Math.max(...cn.coins.map((c) => c.year))).toBe(2025);
  });
});

describe('new checklists', () => {
  const CHECKLISTS: Array<[string, string, number]> = [
    ['semiquincentennial-coins-2026.v1.json', 'Semiquincentennial Coins 2026', 16],
    ['westward-journey-nickels.v1.json', 'Westward Journey Nickels', 8],
    ['lincoln-bicentennial-cents.v1.json', 'Lincoln Bicentennial Cents', 8],
    ['roosevelt-dimes-silver-1946-1964.v1.json', 'Silver Roosevelt Dimes 1946-1964', 48],
    ['washington-quarters-silver-1932-1964.v1.json', 'Silver Washington Quarters 1932-1964', 83],
  ];

  it.each(CHECKLISTS)('%s: "%s", %i coins, each resolving to exactly one fixture row', (file, name, count) => {
    const t = template(file);
    expect(t.name).toBe(name);
    expect((t.description ?? '').trim().length).toBeGreaterThan(0);
    expect(t.coins).toHaveLength(count);
    const keys = t.coins.map(templateKey);
    expect(new Set(keys).size).toBe(count);
    for (const k of keys) expect(allFixtureKeys.filter((x) => x === k)).toHaveLength(1);
  });

  it('Semiquincentennial Coins 2026: nickel, dime, the quarters in release order, then the half dollar', () => {
    expect(template('semiquincentennial-coins-2026.v1.json').coins).toEqual([
      ...asTemplateCoins(fixture('us-nickels-semiquincentennial.json')),
      ...asTemplateCoins(fixture('us-dimes-emerging-liberty.json')),
      ...asTemplateCoins(fixture('us-quarters-semiquincentennial.json')),
      ...asTemplateCoins(fixture('us-half-dollars-enduring-liberty.json')),
    ]);
  });

  it('Westward Journey Nickels: the Jefferson coins with a variety, in fixture order', () => {
    const cn = fixture('us-nickels-jefferson-copper-nickel.json');
    const ww = template('westward-journey-nickels.v1.json');
    expect(ww.coins).toEqual(asTemplateCoins(cn, cn.coins.filter((c) => c.variety)));
    expect(new Set(ww.coins.map((c) => c.year))).toEqual(new Set([2004, 2005]));
  });

  it.each([
    ['lincoln-bicentennial-cents.v1.json', 'us-cents-lincoln-bicentennial.json'],
    ['roosevelt-dimes-silver-1946-1964.v1.json', 'us-dimes-roosevelt-silver.json'],
    ['washington-quarters-silver-1932-1964.v1.json', 'us-quarters-washington-silver.json'],
  ])('%s lists every coin of %s in order', (file, fx) => {
    expect(template(file).coins).toEqual(asTemplateCoins(fixture(fx)));
  });

  it('are all seeded by default, under names no other template uses', () => {
    const resolved = resolveTemplatePaths([]);
    for (const [file] of CHECKLISTS) expect(resolved.some((p) => p.endsWith(file))).toBe(true);
    const names = resolved.map((p) => readJson<SeedTemplate>(p).name);
    expect(new Set(names).size).toBe(names.length);
  });
});
