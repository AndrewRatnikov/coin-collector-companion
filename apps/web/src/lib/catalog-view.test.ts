/**
 * Tests for: catalog-view (pure URL/state/pagination/row-text helpers)
 * Contract source: runs/run_20261011_105146/plan.md § Interface Contract → Module: catalog-view.ts (CREATE)
 *                   runs/run_20261123_220432/plan.md § Interface Contract → Function: catalogNoResultsProps
 * Covers criteria: #10, #11, #13, #14, #16 (from prd.md), and #3, #6 of run_20261123_220432
 *                  and #13, #14 of run_20270101_162136 (full result titles)
 *
 * run_20270101_162136: getCatalogRowText returns { title, subtitle } (no yearLabel), so its block
 * is rewritten. The other blocks are unchanged.
 *
 * CONTRACT_GAP: none.
 */

import { describe, expect, it } from 'vitest';
import {
  CATALOG_NAME_MAX_LENGTH,
  CATALOG_NO_RESULTS_NAME_MAX_LENGTH,
  CATALOG_PAGE_SIZE,
  EMPTY_CATALOG_VIEW_STATE,
  catalogNoResultsProps,
  catalogViewStateToFilters,
  catalogViewStateToSearchParams,
  countActiveFilters,
  getCatalogRowText,
  getPaginationItems,
  parseCatalogSearchParams,
  parseYearInput,
  type CatalogViewState,
} from '@/lib/catalog-view';

function state(overrides: Partial<CatalogViewState> = {}): CatalogViewState {
  return { ...EMPTY_CATALOG_VIEW_STATE, ...overrides };
}

describe('CATALOG_PAGE_SIZE / EMPTY_CATALOG_VIEW_STATE', () => {
  it('page size is 20', () => {
    expect(CATALOG_PAGE_SIZE).toBe(20);
  });

  it('the empty state has the documented defaults', () => {
    expect(EMPTY_CATALOG_VIEW_STATE).toMatchObject({
      country: '',
      denominations: [],
      name: '',
      keyDateOnly: false,
      hideOwned: false,
      sort: 'year_asc',
      page: 1,
    });
    expect(EMPTY_CATALOG_VIEW_STATE.yearMin).toBeUndefined();
    expect(EMPTY_CATALOG_VIEW_STATE.yearMax).toBeUndefined();
  });
});

describe('parseYearInput (criterion #10)', () => {
  it.each([
    ['1990', 1990],
    ['  1990  ', 1990],
    ['1', 1],
    ['9999', 9999],
    ['2025', 2025],
  ])('parses %j as %d', (text, expected) => {
    expect(parseYearInput(text)).toBe(expected);
  });

  it.each(['', '   ', 'abc', '0', '10000', '-5', '19.5', '12a', '1,990', '1e3', '+5'])(
    'ignores %j',
    (text) => {
      expect(parseYearInput(text)).toBeUndefined();
    },
  );
});

describe('parseCatalogSearchParams (criterion #11)', () => {
  it('returns the defaults for an empty query string', () => {
    expect(parseCatalogSearchParams(new URLSearchParams())).toEqual(EMPTY_CATALOG_VIEW_STATE);
  });

  it('reads every supported param', () => {
    const params = new URLSearchParams(
      'country=Ukraine&denomination=5%20Kopiyok&denomination=10%20Hryvnias&name=wheat&yearMin=1900&yearMax=1950&keyDateOnly=true&hideOwned=true&sort=year_desc&page=3',
    );

    expect(parseCatalogSearchParams(params)).toEqual({
      country: 'Ukraine',
      denominations: ['5 Kopiyok', '10 Hryvnias'],
      name: 'wheat',
      yearMin: 1900,
      yearMax: 1950,
      keyDateOnly: true,
      hideOwned: true,
      sort: 'year_desc',
      page: 3,
    });
  });

  it('reads a different set of values differently (not hard-coded)', () => {
    const parsed = parseCatalogSearchParams(new URLSearchParams('country=USA&sort=name_asc&page=7'));
    expect(parsed.country).toBe('USA');
    expect(parsed.sort).toBe('name_asc');
    expect(parsed.page).toBe(7);
    expect(parsed.denominations).toEqual([]);
  });

  it('trims country and name', () => {
    const parsed = parseCatalogSearchParams(new URLSearchParams([['country', '  USA '], ['name', '  lincoln  ']]));
    expect(parsed.country).toBe('USA');
    expect(parsed.name).toBe('lincoln');
  });

  it('cuts a name to CATALOG_NAME_MAX_LENGTH characters (run_20270102_091853)', () => {
    expect(CATALOG_NAME_MAX_LENGTH).toBe(100);
    const long = parseCatalogSearchParams(new URLSearchParams([['name', 'x'.repeat(150)]]));
    expect(long.name).toBe('x'.repeat(100));
    const atLimit = parseCatalogSearchParams(new URLSearchParams([['name', 'y'.repeat(100)]]));
    expect(atLimit.name).toBe('y'.repeat(100));
  });

  it('trims before and after the cut (run_20270102_091853)', () => {
    const padded = parseCatalogSearchParams(new URLSearchParams([['name', `   ${'z'.repeat(100)}   `]]));
    expect(padded.name).toBe('z'.repeat(100));
    const spaceAtCut = parseCatalogSearchParams(new URLSearchParams([['name', `${'a'.repeat(99)} bcd`]]));
    expect(spaceAtCut.name).toBe('a'.repeat(99));
  });

  it('trims, drops empty and de-duplicates denominations, keeping first-seen order', () => {
    const parsed = parseCatalogSearchParams(
      new URLSearchParams([
        ['denomination', ' Cent '],
        ['denomination', ''],
        ['denomination', '  '],
        ['denomination', '1 Dime'],
        ['denomination', 'Cent'],
      ]),
    );
    expect(parsed.denominations).toEqual(['Cent', '1 Dime']);
  });

  it('ignores invalid years', () => {
    const parsed = parseCatalogSearchParams(new URLSearchParams('yearMin=abc&yearMax=0'));
    expect(parsed.yearMin).toBeUndefined();
    expect(parsed.yearMax).toBeUndefined();
  });

  it('only treats the literal "true" as true for keyDateOnly and hideOwned', () => {
    const parsed = parseCatalogSearchParams(new URLSearchParams('keyDateOnly=1&hideOwned=false'));
    expect(parsed.keyDateOnly).toBe(false);
    expect(parsed.hideOwned).toBe(false);
  });

  it('falls back to year_asc for an unknown sort', () => {
    expect(parseCatalogSearchParams(new URLSearchParams('sort=bogus')).sort).toBe('year_asc');
  });

  it.each(['abc', '0', '-1', '2.5', ''])('falls back to page 1 for page=%j', (page) => {
    expect(parseCatalogSearchParams(new URLSearchParams([['page', page]])).page).toBe(1);
  });

  it('accepts any plain object exposing get and getAll', () => {
    const parsed = parseCatalogSearchParams({
      get: (name) => (name === 'country' ? 'Canada' : null),
      getAll: () => [],
    });
    expect(parsed.country).toBe('Canada');
  });
});

describe('catalogViewStateToSearchParams (criterion #11)', () => {
  it('writes an empty query string for the default state', () => {
    expect(catalogViewStateToSearchParams(EMPTY_CATALOG_VIEW_STATE).toString()).toBe('');
  });

  it('writes every set value with API param names, in the documented order', () => {
    const params = catalogViewStateToSearchParams(
      state({
        country: 'Ukraine',
        denominations: ['5 Kopiyok', '10 Hryvnias'],
        name: 'wheat',
        yearMin: 1900,
        yearMax: 1950,
        keyDateOnly: true,
        hideOwned: true,
        sort: 'year_desc',
        page: 3,
      }),
    );

    expect(params.toString()).toBe(
      'country=Ukraine&denomination=5+Kopiyok&denomination=10+Hryvnias&name=wheat&yearMin=1900&yearMax=1950&keyDateOnly=true&hideOwned=true&sort=year_desc&page=3',
    );
    expect(params.getAll('denomination')).toEqual(['5 Kopiyok', '10 Hryvnias']);
  });

  it('omits defaults: sort year_asc, page 1, false flags, empty strings', () => {
    const params = catalogViewStateToSearchParams(state({ country: 'USA', sort: 'year_asc', page: 1, name: '' }));
    expect(params.toString()).toBe('country=USA');
  });

  it('writes sort name_asc and page 2 when they differ from the defaults', () => {
    const params = catalogViewStateToSearchParams(state({ sort: 'name_asc', page: 2 }));
    expect(params.get('sort')).toBe('name_asc');
    expect(params.get('page')).toBe('2');
  });

  it('round-trips through parseCatalogSearchParams', () => {
    const original = state({
      country: 'USA',
      denominations: ['1 Cent', '5 Cents'],
      name: 'lincoln wheat',
      yearMin: 1909,
      keyDateOnly: true,
      sort: 'name_asc',
      page: 4,
    });

    const parsed = parseCatalogSearchParams(new URLSearchParams(catalogViewStateToSearchParams(original).toString()));

    expect(parsed).toEqual(original);
  });
});

describe('catalogViewStateToFilters (criteria #10, #11)', () => {
  it('returns only page and limit for the default state', () => {
    const filters = catalogViewStateToFilters(EMPTY_CATALOG_VIEW_STATE, false);
    expect(filters).toEqual({ page: 1, limit: 20 });
    expect(Object.keys(filters).sort()).toEqual(['limit', 'page']);
  });

  it('includes only the set values', () => {
    const filters = catalogViewStateToFilters(
      state({
        country: 'Ukraine',
        denominations: ['5 Kopiyok', '10 Hryvnias'],
        name: 'x',
        yearMin: 1990,
        yearMax: 2000,
        keyDateOnly: true,
        sort: 'year_desc',
        page: 2,
      }),
      false,
    );

    expect(filters).toEqual({
      page: 2,
      limit: 20,
      country: 'Ukraine',
      denomination: ['5 Kopiyok', '10 Hryvnias'],
      name: 'x',
      yearMin: 1990,
      yearMax: 2000,
      keyDateOnly: true,
      sort: 'year_desc',
    });
  });

  it('omits denomination when none are ticked', () => {
    expect(Object.keys(catalogViewStateToFilters(state({ country: 'USA' }), false))).not.toContain('denomination');
  });

  it('omits sort when it is year_asc', () => {
    expect(Object.keys(catalogViewStateToFilters(state({ sort: 'year_asc' }), false))).not.toContain('sort');
  });

  it('sends hideOwned: true only when logged in', () => {
    const view = state({ hideOwned: true });
    expect(catalogViewStateToFilters(view, true)).toMatchObject({ hideOwned: true });
    expect(Object.keys(catalogViewStateToFilters(view, false))).not.toContain('hideOwned');
  });

  it('omits keyDateOnly and hideOwned when false', () => {
    const keys = Object.keys(catalogViewStateToFilters(state(), true));
    expect(keys).not.toContain('keyDateOnly');
    expect(keys).not.toContain('hideOwned');
  });
});

describe('countActiveFilters (criterion #16)', () => {
  it('is 0 for the default state', () => {
    expect(countActiveFilters(EMPTY_CATALOG_VIEW_STATE, true)).toBe(0);
    expect(countActiveFilters(EMPTY_CATALOG_VIEW_STATE, false)).toBe(0);
  });

  it('counts a country as 1', () => {
    expect(countActiveFilters(state({ country: 'Ukraine' }), false)).toBe(1);
  });

  it('counts any number of denominations as 1', () => {
    expect(countActiveFilters(state({ denominations: ['a'] }), false)).toBe(1);
    expect(countActiveFilters(state({ denominations: ['a', 'b', 'c'] }), false)).toBe(1);
  });

  it('counts the year range as 1 whether one or both bounds are set', () => {
    expect(countActiveFilters(state({ yearMin: 1900 }), false)).toBe(1);
    expect(countActiveFilters(state({ yearMax: 1950 }), false)).toBe(1);
    expect(countActiveFilters(state({ yearMin: 1900, yearMax: 1950 }), false)).toBe(1);
  });

  it('counts keyDateOnly as 1', () => {
    expect(countActiveFilters(state({ keyDateOnly: true }), false)).toBe(1);
  });

  it('counts hideOwned only when logged in', () => {
    expect(countActiveFilters(state({ hideOwned: true }), true)).toBe(1);
    expect(countActiveFilters(state({ hideOwned: true }), false)).toBe(0);
  });

  it('does not count search or sort', () => {
    expect(countActiveFilters(state({ name: 'wheat', sort: 'name_asc', page: 4 }), true)).toBe(0);
  });

  it('adds the groups up', () => {
    const view = state({
      country: 'Ukraine',
      denominations: ['a', 'b'],
      yearMin: 1990,
      keyDateOnly: true,
      hideOwned: true,
    });
    expect(countActiveFilters(view, true)).toBe(5);
    expect(countActiveFilters(view, false)).toBe(4);
  });
});

describe('getPaginationItems (criterion #14)', () => {
  it.each<[number, number, (number | 'ellipsis')[]]>([
    [1, 9, [1, 2, 3, 'ellipsis', 9]],
    [5, 9, [1, 'ellipsis', 4, 5, 6, 'ellipsis', 9]],
    [3, 9, [1, 2, 3, 4, 'ellipsis', 9]],
    [9, 9, [1, 'ellipsis', 7, 8, 9]],
    [1, 1, [1]],
    [2, 2, [1, 2]],
    [1, 4, [1, 2, 3, 4]],
    [4, 7, [1, 2, 3, 4, 5, 6, 7]],
  ])('current %d of %d gives %j', (current, total, expected) => {
    expect(getPaginationItems(current, total)).toEqual(expected);
  });

  it('treats totalPages below 1 as 1', () => {
    expect(getPaginationItems(1, 0)).toEqual([1]);
  });
});

type RowCoin = Parameters<typeof getCatalogRowText>[0];

function rowCoin(overrides: Partial<RowCoin>): RowCoin {
  return {
    year: 2000,
    mintMark: '',
    variety: '',
    denomination: 'Cent',
    name: 'Cent',
    country: 'USA',
    defaultSide: 'obverse',
    ...overrides,
  };
}

const morgan = { name: 'Morgan Dollar', denomination: 'Dollar' };
const wheat = { name: 'Lincoln Wheat Cent', denomination: 'Cent' };
const TOGETHER = 'We Are Strong. We Are Together';

describe('getCatalogRowText: type names (run_20270101_162136 criteria #13, #14)', () => {
  it.each<[Partial<RowCoin>, string]>([
    [{ ...morgan, year: 1878, mintMark: 'CC' }, '1878-CC Morgan Dollar'],
    [{ ...morgan, year: 1879 }, '1879 Morgan Dollar'],
    [{ ...wheat, year: 1909, mintMark: 'S', variety: 'VDB' }, '1909-S VDB Lincoln Wheat Cent'],
    [{ ...wheat, year: 1955, variety: 'Doubled Die' }, '1955 Doubled Die Lincoln Wheat Cent'],
    [{ ...wheat, year: 1941, mintMark: 'D' }, '1941-D Lincoln Wheat Cent'],
  ])('%o is titled "%s" with no second line', (coin, title) => {
    expect(getCatalogRowText(rowCoin(coin))).toEqual({ title, subtitle: '' });
  });

  it.each(['Morgan', 'morgan', 'Dollar Morgan'])(
    'leaves out the variety "%s", whose words are all in the name, also from the second line',
    (variety) => {
      expect(getCatalogRowText(rowCoin({ ...morgan, year: 1921, variety }))).toEqual({
        title: '1921 Morgan Dollar',
        subtitle: '',
      });
    },
  );

  it('drops the repeated "Peace" of the 1921 Peace Dollar', () => {
    const coin = rowCoin({ name: 'Peace Dollar', denomination: 'Dollar', year: 1921, variety: 'Peace' });

    expect(getCatalogRowText(coin)).toEqual({ title: '1921 Peace Dollar', subtitle: '' });
  });

  it('keeps a variety with a word the name does not have', () => {
    expect(getCatalogRowText(rowCoin({ ...morgan, year: 1921, variety: 'Morgan Proof' })).title).toBe(
      '1921 Morgan Proof Morgan Dollar',
    );
  });

  it('compares whole words: a variety that is only part of a word in the name is kept', () => {
    expect(getCatalogRowText(rowCoin({ ...wheat, year: 1909, variety: 'Linc' })).title).toBe(
      '1909 Linc Lincoln Wheat Cent',
    );
  });

  it('puts only the design of "Series: Design" in the title and the series on the second line', () => {
    const coin = rowCoin({
      name: 'Presidential Dollars',
      denomination: 'Dollar',
      year: 2007,
      mintMark: 'P',
      variety: 'Presidential Series: John Adams',
    });

    expect(getCatalogRowText(coin)).toEqual({
      title: '2007-P John Adams Presidential Dollars',
      subtitle: 'Presidential Series',
    });
  });

  it('keeps the series when the design only repeats the name', () => {
    const coin = rowCoin({ ...morgan, year: 1921, variety: 'Last Year: Morgan' });

    expect(getCatalogRowText(coin)).toEqual({ title: '1921 Morgan Dollar', subtitle: 'Last Year' });
  });

  it('writes the year once when the name already has it', () => {
    const coin = rowCoin({ name: '1972 Eisenhower Dollars', denomination: 'Dollar', year: 1972, mintMark: 'D' });

    expect(getCatalogRowText(coin).title).toBe('1972-D Eisenhower Dollars');
  });

  it('a name that says more than country and denomination is a type name', () => {
    const coin = rowCoin({
      name: 'Ukraine Independence 10 Hryvnias',
      denomination: '10 Hryvnias',
      country: 'Ukraine',
      year: 2021,
    });

    expect(getCatalogRowText(coin).title).toBe('2021 Ukraine Independence 10 Hryvnias');
  });
});

describe('getCatalogRowText: design series (run_20270101_162136 criteria #13, #14)', () => {
  const design = (overrides: Partial<RowCoin>) =>
    getCatalogRowText(
      rowCoin({
        name: 'Circulation Commemorative',
        denomination: '10 Hryvnias',
        country: 'Ukraine',
        defaultSide: 'reverse',
        ...overrides,
      }),
    );

  it('titles a reverse-side coin by design and year, with the series on the second line', () => {
    expect(design({ year: 2025, variety: `${TOGETHER}: Donetsk Oblast` })).toEqual({
      title: 'Donetsk Oblast, 2025',
      subtitle: TOGETHER,
    });
  });

  it('adds the mint mark to the year and shows no type name', () => {
    expect(design({ name: '50 State Quarters', year: 1999, mintMark: 'P', variety: 'Delaware' })).toEqual({
      title: 'Delaware, 1999-P',
      subtitle: '',
    });
  });

  it('uses the type rule for the same coin when it shows its obverse', () => {
    const coin = design({ name: '50 State Quarters', year: 1999, variety: 'Delaware', defaultSide: 'obverse' });

    expect(coin.title).toBe('1999 Delaware 50 State Quarters');
  });

  it('uses the type rule for a reverse-side coin with no variety', () => {
    const coin = design({ ...wheat, country: 'USA', year: 1909, variety: '' });

    expect(coin.title).toBe('1909 Lincoln Wheat Cent');
  });

  it.each([
    ['UEFA Euro Final Tournament 2012', 2012, 'UEFA Euro Final Tournament, 2012'],
    ['Olympic Games, 2018', 2018, 'Olympic Games, 2018'],
    ['Victory Anniversary (1945)', 1945, 'Victory Anniversary, 1945'],
    ['Battle of 1918', 2018, 'Battle of 1918, 2018'],
    ['Model 19450', 1945, 'Model 19450, 1945'],
  ])('writes the year once for the design "%s" of %i', (variety, year, title) => {
    expect(design({ variety, year }).title).toBe(title);
  });
});

describe('getCatalogRowText: other coins (run_20270101_162136 criteria #13, #14)', () => {
  it.each<[Partial<RowCoin>, string, string]>([
    [{ name: '10 Hryvnias', denomination: '10 Hryvnias', country: 'Ukraine', year: 2021 }, '10 Hryvnias, 2021', ''],
    [
      { name: 'Ukraine 10 Kopiyok', denomination: '10 Kopiyok', country: 'Ukraine', year: 2014, variety: 'Brass-plated steel' },
      '10 Kopiyok, 2014',
      'Brass-plated steel',
    ],
    [{ name: 'USA Cent', year: 1999, mintMark: 'D' }, 'Cent, 1999-D', ''],
    [{ year: 1950, variety: '   ' }, 'Cent, 1950', ''],
    [{ year: 1983, variety: 'Alloy: Copper' }, 'Cent, 1983', 'Alloy: Copper'],
  ])('%o is titled "%s" with second line "%s"', (coin, title, subtitle) => {
    expect(getCatalogRowText(rowCoin(coin))).toEqual({ title, subtitle });
  });
});

describe('catalogNoResultsProps (run_20261123_220432 criteria #3, #6)', () => {
  const KEYS = ['country', 'denomination', 'year_from', 'year_to', 'name'];

  it('the empty state gives five nulls, with exactly the five keys in order', () => {
    const props = catalogNoResultsProps(EMPTY_CATALOG_VIEW_STATE);

    expect(props).toEqual({ country: null, denomination: null, year_from: null, year_to: null, name: null });
    expect(Object.keys(props)).toEqual(KEYS);
  });

  it('builds strings from a fully filtered view and does not mutate the denominations', () => {
    const denominations = ['50 Cents', '1 Cent'];

    const props = catalogNoResultsProps(
      state({
        country: 'Ukraine',
        denominations,
        yearMin: 1900,
        yearMax: 1950,
        name: '  Lincoln WHEAT  ',
      }),
    );

    expect(props).toEqual({
      country: 'Ukraine',
      denomination: '1 Cent,50 Cents',
      year_from: '1900',
      year_to: '1950',
      name: 'lincoln wheat',
    });
    expect(denominations).toEqual(['50 Cents', '1 Cent']);
  });

  it('sends a single denomination as is', () => {
    expect(catalogNoResultsProps(state({ denominations: ['1 Cent'] })).denomination).toBe('1 Cent');
  });

  it('gives the same denomination string whatever the click order', () => {
    const a = catalogNoResultsProps(state({ denominations: ['5 Cents', '1 Cent'] }));
    const b = catalogNoResultsProps(state({ denominations: ['1 Cent', '5 Cents'] }));

    expect(a.denomination).toBe('1 Cent,5 Cents');
    expect(b.denomination).toBe(a.denomination);
  });

  it('only yearMax set gives year_from null and year_to a string', () => {
    const props = catalogNoResultsProps(state({ yearMax: 1999 }));

    expect(props.year_from).toBeNull();
    expect(props.year_to).toBe('1999');
  });

  it('only yearMin set gives year_to null and year_from a string', () => {
    const props = catalogNoResultsProps(state({ yearMin: 1850 }));

    expect(props.year_from).toBe('1850');
    expect(props.year_to).toBeNull();
  });

  it('trims the country, and an all-space country is null', () => {
    expect(catalogNoResultsProps(state({ country: '  USA ' })).country).toBe('USA');
    expect(catalogNoResultsProps(state({ country: '   ' })).country).toBeNull();
  });

  it('cuts a 50-character name to its first 40 characters, lowercased', () => {
    const name = 'AbCdEfGhIj'.repeat(5);

    const props = catalogNoResultsProps(state({ name }));

    expect(CATALOG_NO_RESULTS_NAME_MAX_LENGTH).toBe(40);
    expect(props.name).toHaveLength(40);
    expect(props.name).toBe(name.slice(0, 40).toLowerCase());
  });

  it('keeps a name shorter than the limit whole', () => {
    expect(catalogNoResultsProps(state({ name: 'Wheat' })).name).toBe('wheat');
  });

  it('a whitespace-only name is null', () => {
    expect(catalogNoResultsProps(state({ name: '   ' })).name).toBeNull();
  });

  it('ignores sort, page, hideOwned and keyDateOnly', () => {
    const base = catalogNoResultsProps(state({ country: 'USA', name: 'x' }));

    const withExtras = catalogNoResultsProps(
      state({ country: 'USA', name: 'x', sort: 'name_asc', page: 4, hideOwned: true, keyDateOnly: true }),
    );

    expect(withExtras).toEqual(base);
    expect(Object.keys(withExtras)).toEqual(KEYS);
  });
});
