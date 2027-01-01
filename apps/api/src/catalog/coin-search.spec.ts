/**
 * Tests for: the shared coin search (folding, parsing, matches-nothing, SQL condition parameters)
 * Contract source: runs/run_20270101_162136/plan.md § Interface Contract → API module: coin-search.ts
 * Covers criteria: #1, #2, #4, #5, #7, #8
 *
 * CONTRACT_GAP: none.
 *
 * The SQL itself is run against Postgres in test/catalog-search.e2e-spec.ts. Here only the parameters
 * and the shape of the returned Prisma.Sql are checked.
 */

import {
  FOLD_FROM,
  FOLD_TO,
  SEARCH_MINT_MARKS,
  coinSearchWhere,
  foldSearchText,
  matchesNothing,
  mintMarksFor,
  parseCoinSearch,
} from './coin-search';

const parsed = (years: number[], mintMarks: string[], words: string[], initials: string[][] = []) => ({
  years,
  mintMarks,
  words,
  initials,
});

/** The values bound by the condition for a search text. */
const valuesFor = (text: string): unknown[] => coinSearchWhere(parseCoinSearch(text)).values;

describe('foldSearchText', () => {
  it('lower-cases, removes accents and collapses punctuation into single spaces', () => {
    expect(foldSearchText('  Pétain -- MÉDAILLE!  ')).toBe('petain medaille');
    expect(foldSearchText('St. Louis, 1904')).toBe('st louis 1904');
  });

  it('folds the letters that NFD leaves alone', () => {
    expect(foldSearchText('Łódź')).toBe('lodz');
    expect(foldSearchText('Øre')).toBe('ore');
  });

  it('has equal-length translation strings for the SQL twin', () => {
    expect(FOLD_FROM.length).toBeGreaterThan(0);
    expect(FOLD_TO).toHaveLength(FOLD_FROM.length);
  });
});

describe('parseCoinSearch', () => {
  it('lists the known mint marks', () => {
    expect(SEARCH_MINT_MARKS).toEqual(['P', 'D', 'S', 'O', 'CC', 'W']);
  });

  it.each(['1921 D', '1921-D', '1921d', 'd 1921', '  1921   d  '])('reads year and mint mark from "%s"', (text) => {
    expect(parseCoinSearch(text)).toEqual(parsed([1921], ['D'], []));
  });

  it.each([
    ['1878-CC', 1878, 'CC'],
    ['2019w', 2019, 'W'],
    ['1900 o', 1900, 'O'],
    ['s 1909', 1909, 'S'],
    ['2022 P', 2022, 'P'],
  ])('reads "%s"', (text, year, mark) => {
    expect(parseCoinSearch(text as string)).toEqual(parsed([year as number], [mark as string], []));
  });

  it.each(['1909-S,', '(1909-S)', '"1909-S"', '1909-S.', '[1909-S];'])(
    'trims punctuation from the ends of "%s" before reading it',
    (text) => {
      expect(parseCoinSearch(text)).toEqual(parsed([1909], ['S'], []));
    },
  );

  it('trims the ends of years, mint marks and words alike', () => {
    expect(parseCoinSearch('1878-CC.')).toEqual(parsed([1878], ['CC'], []));
    expect(parseCoinSearch('(1921), [D] morgan!')).toEqual(parsed([1921], ['D'], ['morgan']));
  });

  it('reads "1909-S, VDB" as a year, a mint mark and a word', () => {
    expect(parseCoinSearch('1909-S, VDB')).toEqual(parsed([1909], ['S'], ['vdb']));
  });

  it('does not depend on the order of the tokens', () => {
    expect(parseCoinSearch('vdb s 1909')).toEqual(parseCoinSearch('1909 s vdb'));
  });

  it('does not join a year and a mint mark over other punctuation inside a token', () => {
    expect(parseCoinSearch('1909,S')).toEqual(parsed([], [], ['1909', 's']));
  });

  it('treats everything else as words, whatever the order', () => {
    expect(parseCoinSearch('morgan 1921')).toEqual(parsed([1921], [], ['morgan']));
    expect(parseCoinSearch('1921 Morgan d')).toEqual(parsed([1921], ['D'], ['morgan']));
    expect(parseCoinSearch('MÉDAILLE St.Louis')).toEqual(parsed([], [], ['medaille', 'st', 'louis']));
  });

  it('does not take a number that is not four digits for a year', () => {
    expect(parseCoinSearch('50 cents')).toEqual(parsed([], [], ['50', 'cent']));
    expect(parseCoinSearch('19210').years).toEqual([]);
  });

  it('keeps duplicates, so a repeated year or mint mark counts as two', () => {
    expect(parseCoinSearch('1921 1921').years).toEqual([1921, 1921]);
    expect(parseCoinSearch('S S').mintMarks).toEqual(['S', 'S']);
  });

  it.each([
    ['wheat cents', ['wheat', 'cent']],
    ['Morgan dollars', ['morgan', 'dollar']],
    ['dies', ['die']],
    ['glass', ['glas']],
    ['us bus', ['us', 'bus']],
  ])('drops one final "s" only from words of four or more characters: "%s"', (text, words) => {
    expect(parseCoinSearch(text as string).words).toEqual(words);
  });

  it.each(['penny', 'pennies', 'PENNIES', 'Pennies.'])('reads "%s" as "cent"', (text) => {
    expect(parseCoinSearch(text).words).toEqual(['cent']);
  });

  it('reads "wheat penny" as wheat cent', () => {
    expect(parseCoinSearch('wheat penny')).toEqual(parsed([], [], ['wheat', 'cent']));
  });

  it.each([
    ['V.D.B.', [['v', 'd', 'b']]],
    ['V.D.B', [['v', 'd', 'b']]],
    ['D.C', [['d', 'c']]],
    ['(D.C.),', [['d', 'c']]],
    ['É.A.', [['e', 'a']]],
  ])('reads the dotted initials "%s"', (text, initials) => {
    expect(parseCoinSearch(text as string)).toEqual(parsed([], [], [], initials as string[][]));
  });

  it('reads initials next to a year and words', () => {
    expect(parseCoinSearch('1909 V.D.B. cent')).toEqual(parsed([1909], [], ['cent'], [['v', 'd', 'b']]));
  });

  it('reads one letter with a dot as a mint mark, not as initials', () => {
    expect(parseCoinSearch('D.')).toEqual(parsed([], ['D'], []));
  });

  it.each(['Одеса', '...', '— !', 'О.Д.'])('reads nothing from "%s"', (text) => {
    expect(parseCoinSearch(text)).toEqual(parsed([], [], []));
  });

  it('ignores an unreadable token beside a readable one', () => {
    expect(parseCoinSearch('Одеса 2025')).toEqual(parsed([2025], [], []));
  });
});

describe('matchesNothing', () => {
  it.each(['1921 1922', '1921 1921', '1909 1909-S', 'd s', 'S S', '1921 D S', '1921-D 1922', 'Одеса', '...'])(
    'is true for "%s"',
    (text) => {
      expect(matchesNothing(parseCoinSearch(text))).toBe(true);
    },
  );

  it.each(['1921 D', 'morgan dollar', '1921', 'd', 'V.D.B.', 'Одеса 2025'])('is false for "%s"', (text) => {
    expect(matchesNothing(parseCoinSearch(text))).toBe(false);
  });
});

describe('mintMarksFor', () => {
  it('makes P also find coins with no mint mark, and only P', () => {
    expect(mintMarksFor('P')).toEqual(['P', '']);
    expect(mintMarksFor('D')).toEqual(['D']);
    expect(mintMarksFor('CC')).toEqual(['CC']);
  });
});

describe('coinSearchWhere', () => {
  it('binds the year, the mint mark and a word-start pattern for each word', () => {
    const values = valuesFor('1909-S wheat vdb');

    expect(values).toContain(1909);
    expect(values).toContain('S');
    expect(values).toContain('% wheat%');
    expect(values).toContain('% vdb%');
  });

  it('binds another search differently', () => {
    const values = valuesFor('1878 morgan');

    expect(values).toContain(1878);
    expect(values).toContain('% morgan%');
    expect(values).not.toContain(1909);
    expect(values).not.toContain('% wheat%');
  });

  it('binds P together with the empty mint mark', () => {
    const values = valuesFor('P');

    expect(values).toContain('P');
    expect(values).toContain('');
    expect(valuesFor('D')).not.toContain('');
  });

  it('searches "penny" as "cent"', () => {
    const values = valuesFor('penny');

    expect(values).toContain('% cent%');
    expect(values).not.toContain('% penny%');
  });

  it('matches initials as the joined letters or as the same letters as whole words', () => {
    const where = coinSearchWhere(parseCoinSearch('V.D.B.'));

    expect(where.values).toContain('% vdb%');
    expect(where.values).toContain('% v d b %');
    expect(where.sql).toContain(' OR ');
  });

  it('is TRUE, with nothing bound, for a parse with no conditions', () => {
    const where = coinSearchWhere(parsed([], [], []));

    expect(where.sql.trim()).toBe('TRUE');
    expect(where.values).toEqual([]);
  });
});
