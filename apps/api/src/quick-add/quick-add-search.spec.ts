/**
 * Tests for: quick-add-search (pure parsing, folding, word matching, ordering) and the shared mint mark order
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract (API: pure search helpers; Shared)
 * Covers criteria: #6, #8, #32
 *
 * CONTRACT_GAP: none.
 */

import { MINT_MARK_ORDER, coinTypeKey, compareMintMarks } from '@coin-collector/shared';
import {
  FOLD_FROM,
  FOLD_TO,
  QUICK_ADD_MINT_MARKS,
  coinMatchesWords,
  compareQuickAddCoins,
  foldSearchText,
  matchesNothing,
  mintMarksFor,
  parseQuickSearch,
} from './quick-add-search';

type SortCoin = Parameters<typeof compareQuickAddCoins>[0];

function coin(over: Partial<SortCoin> = {}): SortCoin {
  return {
    id: 'a',
    country: 'USA',
    denomination: 'Dollar',
    name: 'Morgan Dollar',
    year: 1921,
    mintMark: '',
    variety: '',
    ...over,
  };
}

function ordered(coins: SortCoin[], recent: string[] = []): string[] {
  return [...coins].sort((a, b) => compareQuickAddCoins(a, b, recent)).map((c) => c.id);
}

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

describe('parseQuickSearch', () => {
  it('lists the known mint marks', () => {
    expect(QUICK_ADD_MINT_MARKS).toEqual(['P', 'D', 'S', 'O', 'CC', 'W']);
  });

  it.each(['1921 D', '1921-D', '1921d', 'd 1921', '  1921   d  '])('reads year and mint mark from "%s"', (text) => {
    expect(parseQuickSearch(text)).toEqual({ years: [1921], mintMarks: ['D'], words: [] });
  });

  it.each([
    ['1878-CC', 1878, 'CC'],
    ['2019w', 2019, 'W'],
    ['1900 o', 1900, 'O'],
    ['s 1909', 1909, 'S'],
    ['2022 P', 2022, 'P'],
  ])('reads "%s"', (text, year, mark) => {
    expect(parseQuickSearch(text as string)).toEqual({ years: [year], mintMarks: [mark], words: [] });
  });

  it('treats everything else as words, whatever the order', () => {
    expect(parseQuickSearch('morgan 1921')).toEqual({ years: [1921], mintMarks: [], words: ['morgan'] });
    expect(parseQuickSearch('1921 Morgan d')).toEqual({ years: [1921], mintMarks: ['D'], words: ['morgan'] });
    expect(parseQuickSearch('MÉDAILLE St.Louis')).toEqual({
      years: [],
      mintMarks: [],
      words: ['medaille', 'st', 'louis'],
    });
  });

  it('does not take a number that is not four digits for a year', () => {
    expect(parseQuickSearch('50 cents')).toEqual({ years: [], mintMarks: [], words: ['50', 'cents'] });
    expect(parseQuickSearch('19210').years).toEqual([]);
  });

  it('keeps duplicates, so a repeated year counts as two', () => {
    expect(parseQuickSearch('1921 1921').years).toEqual([1921, 1921]);
  });
});

describe('matchesNothing', () => {
  it.each(['1921 1922', '1921 1921', 'd s', '1921 D S', '1921-D 1922'])('is true for "%s"', (text) => {
    expect(matchesNothing(parseQuickSearch(text))).toBe(true);
  });

  it.each(['1921 D', 'morgan dollar', '1921', 'd'])('is false for "%s"', (text) => {
    expect(matchesNothing(parseQuickSearch(text))).toBe(false);
  });
});

describe('mintMarksFor', () => {
  it('makes P also find coins with no mint mark, and only P', () => {
    expect(mintMarksFor('P')).toEqual(['P', '']);
    expect(mintMarksFor('D')).toEqual(['D']);
    expect(mintMarksFor('CC')).toEqual(['CC']);
  });
});

describe('coinMatchesWords', () => {
  const target = { name: 'Morgan Dollar', denomination: 'Dollar', variety: 'Series of Łódź', country: 'United States' };

  it('matches the start of a word in name, denomination, variety or country', () => {
    expect(coinMatchesWords(target, ['morg'])).toBe(true);
    expect(coinMatchesWords(target, ['doll'])).toBe(true);
    expect(coinMatchesWords(target, ['lodz'])).toBe(true);
    expect(coinMatchesWords(target, ['unit', 'stat'])).toBe(true);
  });

  it('does not match inside a word', () => {
    expect(coinMatchesWords(target, ['organ'])).toBe(false);
    expect(coinMatchesWords(target, ['tates'])).toBe(false);
  });

  it('needs every word', () => {
    expect(coinMatchesWords(target, ['morgan', 'peace'])).toBe(false);
  });
});

describe('mint mark order (shared)', () => {
  it('is none, P, D, S, O, CC, W, then other marks A to Z', () => {
    expect(MINT_MARK_ORDER).toEqual(['', 'P', 'D', 'S', 'O', 'CC', 'W']);
    expect(['M', 'W', 'S', '', 'A', 'CC', 'P', 'O', 'D'].sort(compareMintMarks)).toEqual([
      '',
      'P',
      'D',
      'S',
      'O',
      'CC',
      'W',
      'A',
      'M',
    ]);
  });
});

describe('compareQuickAddCoins', () => {
  it('orders by name, then year, then mint mark order, then variety with none first', () => {
    const coins = [
      coin({ id: 'peace', name: 'Peace Dollar', year: 1900 }),
      coin({ id: 'm1922', year: 1922 }),
      coin({ id: 'm1921s', mintMark: 'S' }),
      coin({ id: 'm1921d-b', mintMark: 'D', variety: 'B' }),
      coin({ id: 'm1921d', mintMark: 'D' }),
      coin({ id: 'm1921', mintMark: '' }),
    ];
    expect(ordered(coins)).toEqual(['m1921', 'm1921d', 'm1921d-b', 'm1921s', 'm1922', 'peace']);
  });

  it('puts recent types first, in the order of the recent list', () => {
    const coins = [
      coin({ id: 'buffalo', name: 'Buffalo Nickel', denomination: 'Nickel' }),
      coin({ id: 'morgan' }),
      coin({ id: 'peace', name: 'Peace Dollar' }),
    ];
    const peace = coinTypeKey({ country: 'USA', denomination: 'Dollar', name: 'Peace Dollar' });
    const morgan = coinTypeKey({ country: 'USA', denomination: 'Dollar', name: 'Morgan Dollar' });

    expect(ordered(coins)).toEqual(['buffalo', 'morgan', 'peace']);
    expect(ordered(coins, [peace, morgan])).toEqual(['peace', 'morgan', 'buffalo']);
    expect(ordered(coins, [morgan])).toEqual(['morgan', 'buffalo', 'peace']);
  });

  it('falls back to country, denomination and id for otherwise equal coins', () => {
    expect(ordered([coin({ id: 'b' }), coin({ id: 'a' })])).toEqual(['a', 'b']);
    expect(ordered([coin({ id: 'a', country: 'Zed' }), coin({ id: 'b', country: 'Aaa' })])).toEqual(['b', 'a']);
  });
});
