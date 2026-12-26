/**
 * Tests for: the collector-only marks in scripts/import-catalog/fixtures and toCollectorOnly
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract (Import)
 * Covers criteria: #2, #3, #4, #5
 *
 * CONTRACT_GAPs: none
 *
 * Reads the committed fixtures and saved source responses from the repo; no network.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { toCollectorOnly } from '../../../scripts/import-catalog/lib/specs';
import type { RawCoinEntry, RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

const ROOT = join(__dirname, '../../../scripts/import-catalog');
const FIXTURES = join(ROOT, 'fixtures');

const FILES = readdirSync(FIXTURES)
  .filter((file) => file.endsWith('.json'))
  .sort();

function fixture(file: string): RawFixtureFile {
  return JSON.parse(readFileSync(join(FIXTURES, file), 'utf-8')) as RawFixtureFile;
}

const keyOf = (coin: RawCoinEntry) => `${coin.year}|${coin.mintMark ?? ''}|${coin.variety ?? ''}`;

const markedKeys = (file: string): string[] => {
  const raw = fixture(file);
  return raw.coins.filter((coin) => toCollectorOnly(raw, coin)).map(keyOf);
};

const perYear = (keys: string[]): Record<string, number> =>
  keys.reduce<Record<string, number>>((counts, key) => {
    const year = key.split('|')[0];
    return { ...counts, [year]: (counts[year] ?? 0) + 1 };
  }, {});

const BRASS = 'Brass-plated steel';
const VOLODYMYR = 'Volodymyr the Great';
const plain = (...years: number[]) => years.map((year) => `${year}||`);
const variety = (name: string, ...years: number[]) => years.map((year) => `${year}||${name}`);

const UKRAINE: Record<string, string[]> = {
  'ukraine-1-kopiyka.json': plain(1996, 2013, 2014, 2015, 2016, 2018),
  'ukraine-2-kopiyky.json': plain(1996, 2003, 2013, 2014, 2015, 2016, 2018),
  'ukraine-5-kopiyok.json': plain(1996, 2001, 2014, 2015, 2016, 2018),
  'ukraine-10-kopiyok.json': [...plain(2001), ...variety(BRASS, 2018, 2020, 2021)],
  'ukraine-25-kopiyok.json': [...plain(2001), ...variety(BRASS, 2018)],
  'ukraine-50-kopiyok.json': [...plain(2001, 2011, 2012), ...variety(BRASS, 2019, 2020, 2021)],
  'ukraine-1-hryvnia.json': variety(VOLODYMYR, 2008, 2014, 2015, 2016),
};

const US_FILES = [
  'us-dollars-presidential.json',
  'us-dollars-sacagawea-and-native-american.json',
  'us-dollars-susan-b-anthony.json',
  'us-dollars-american-innovation.json',
  'us-dollars-eisenhower.json',
];

const MARKED_FILES = [...US_FILES, ...Object.keys(UKRAINE)];

describe('toCollectorOnly', () => {
  const entry = (collectorOnly?: boolean): RawCoinEntry => ({
    year: 2012,
    mintMark: 'P',
    variety: null,
    ...(collectorOnly === undefined ? {} : { collectorOnly }),
  });

  it.each([
    [undefined, undefined, false],
    [true, undefined, true],
    [false, undefined, false],
    [undefined, true, true],
    [undefined, false, false],
    [true, false, false],
    [false, true, true],
  ] as const)('file %j and coin %j give %j', (file, coin, expected) => {
    expect(toCollectorOnly({ collectorOnly: file }, entry(coin))).toBe(expected);
  });
});

describe('collector-only marks: US dollars', () => {
  const expectedWhere = (file: string, rule: (year: number) => boolean) =>
    fixture(file)
      .coins.filter((coin) => rule(coin.year))
      .map(keyOf);

  it('marks the 40 Presidential dollars of 2012 and later and no earlier one', () => {
    const marked = markedKeys('us-dollars-presidential.json');

    expect(marked).toEqual(expectedWhere('us-dollars-presidential.json', (year) => year >= 2012));
    expect(perYear(marked)).toEqual({ 2012: 8, 2013: 8, 2014: 8, 2015: 8, 2016: 6, 2020: 2 });
  });

  it('marks the 44 Sacagawea and Native American dollars of 2002-2008 and 2012 onward', () => {
    const file = 'us-dollars-sacagawea-and-native-american.json';
    const marked = markedKeys(file);

    expect(marked).toEqual(expectedWhere(file, (year) => (year >= 2002 && year <= 2008) || year >= 2012));
    expect(marked).toHaveLength(44);
    expect(Object.keys(perYear(marked)).map(Number)).toEqual([
      2002, 2003, 2004, 2005, 2006, 2007, 2008, 2012, 2013, 2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022,
      2023, 2024, 2025, 2026,
    ]);
    expect(new Set(Object.values(perYear(marked)))).toEqual(new Set([2]));
  });

  it('marks exactly the three 1981 Susan B. Anthony dollars', () => {
    const file = 'us-dollars-susan-b-anthony.json';
    const marked = markedKeys(file);

    expect(marked).toEqual(expectedWhere(file, (year) => year === 1981));
    expect(marked.map((key) => key.split('|').slice(0, 2).join(' ')).sort()).toEqual(['1981 D', '1981 P', '1981 S']);
  });

  it('marks every American Innovation dollar, at file level', () => {
    const file = 'us-dollars-american-innovation.json';
    const raw = fixture(file);

    expect(raw.collectorOnly).toBe(true);
    expect(raw.coins.filter((coin) => coin.collectorOnly === false)).toEqual([]);
    expect(markedKeys(file)).toHaveLength(66);
    expect(markedKeys(file)).toHaveLength(raw.coins.length);
  });

  it('marks exactly the 1973 and 1973-D Eisenhower dollars, not the 1976 Type I', () => {
    expect(markedKeys('us-dollars-eisenhower.json')).toEqual(['1973||', '1973|D|']);
  });

  it('adds up to 155 coins', () => {
    expect(US_FILES.flatMap(markedKeys)).toHaveLength(155);
  });
});

describe('collector-only marks: Ukrainian circulation coins', () => {
  it.each(Object.keys(UKRAINE))('marks exactly the set-only coins in %s', (file) => {
    expect(markedKeys(file).sort()).toEqual([...UKRAINE[file]].sort());
  });

  it('adds up to 35 coins', () => {
    expect(Object.keys(UKRAINE).flatMap(markedKeys)).toHaveLength(35);
  });
});

describe('collector-only marks: everything else', () => {
  it('marks nothing in any other fixture, and gives it no citation', () => {
    const others = FILES.filter((file) => !MARKED_FILES.includes(file));
    expect(others).toContain('ukraine-2-hryvni.json');
    expect(others).toContain('ukraine-commemorative-1-hryvnia.json');
    expect(others).toContain('us-quarters-semiquincentennial.json');

    for (const file of others) {
      expect({ file, marked: markedKeys(file) }).toEqual({ file, marked: [] });
      expect({ file, source: fixture(file).collectorOnlySource }).toEqual({ file, source: undefined });
    }
  });
});

interface SavedResponse {
  parse: { revid: number; wikitext: string };
}

const US_QUOTES: Record<string, string> = {
  'us-dollars-presidential.json': '2007–2011 (circulation)<br />2012–2016; 2020 (collectors only)',
  'us-dollars-sacagawea-and-native-american.json':
    '2000–2001; 2009-2011 (circulation)<br />2002–2008; 2012–present (collectors only)',
  'us-dollars-susan-b-anthony.json': 'The 1981 coins, having been issued only to collectors',
  'us-dollars-american-innovation.json':
    'these coins are not being released into circulation, and are only available at a premium in bags and rolls directly from the [[United States Mint]]',
  'us-dollars-eisenhower.json':
    'The 1973 and 1973-D were the first Eisenhower dollars struck for inclusion in mint sets, and were, in theory, only available that way.',
};

const UKRAINE_SOURCE = {
  source: 'sources/Monety_ukrainskoi_hryvni.2026-12-26.json',
  url: 'https://uk.wikipedia.org/wiki/Монети_української_гривні',
  revisionId: 49234678,
  fetchedAt: '2026-12-26',
  quote: '**||— тиражі монет для колекційних наборів',
};

describe('collector-only citations', () => {
  function cited(file: string) {
    const citation = fixture(file).collectorOnlySource;
    if (!citation) throw new Error(`${file} has no collectorOnlySource`);
    expect(existsSync(join(ROOT, citation.source))).toBe(true);
    const saved = JSON.parse(readFileSync(join(ROOT, citation.source), 'utf-8')) as SavedResponse;
    return { citation, saved };
  }

  it.each(US_FILES)('%s quotes the saved Wikipedia response it already cites', (file) => {
    const { citation, saved } = cited(file);
    const first = fixture(file).sources?.[0];

    expect(citation.source).toBe(first?.rawResponse);
    expect(citation.url).toBe(first?.url);
    expect(citation.revisionId).toBe(first?.revisionId);
    expect(citation.fetchedAt).toBe(first?.fetchedAt);
    expect(citation.revisionId).toBe(saved.parse.revid);
    expect(citation.quote).toBe(US_QUOTES[file]);
    expect(saved.parse.wikitext).toContain(citation.quote);
  });

  it.each(Object.keys(UKRAINE))('%s cites the newly saved Ukrainian article', (file) => {
    const { citation, saved } = cited(file);

    expect(citation).toMatchObject(UKRAINE_SOURCE);
    expect(saved.parse.revid).toBe(UKRAINE_SOURCE.revisionId);
    expect(saved.parse.wikitext).toContain(citation.quote);
  });

  it('records why the 1976 Type I Eisenhower dollar is not marked', () => {
    expect(fixture('us-dollars-eisenhower.json').collectorOnlySource?.note).toContain('1976');
  });
});
