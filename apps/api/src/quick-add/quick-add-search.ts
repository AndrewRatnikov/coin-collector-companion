import { type CatalogCoin, coinTypeKey, compareMintMarks } from '@coin-collector/shared';

/**
 * Letters that NFD leaves alone or that Postgres `lower()` may not fold, mapped to plain a-z.
 * The SQL twin runs `translate(lower(x), FOLD_FROM, FOLD_TO)`, so both upper and lower case
 * accented letters are listed. Equal length: one letter in, one letter out.
 */
export const FOLD_FROM =
  'àáâãäåāăąçćĉċčďđèéêëēĕėęěĝğġģĥħìíîïĩīĭįıĵķĺļľŀłñńņňòóôõöøōŏőŕŗřśŝşšșţťŧțùúûüũūŭůűųŵýÿŷźżž' +
  'ÀÁÂÃÄÅĀĂĄÇĆĈĊČĎĐÈÉÊËĒĔĖĘĚĜĞĠĢĤĦÌÍÎÏĨĪĬĮİĴĶĹĻĽĿŁÑŃŅŇÒÓÔÕÖØŌŎŐŔŖŘŚŜŞŠȘŢŤŦȚÙÚÛÜŨŪŬŮŰŲŴÝŸŶŹŻŽ';
export const FOLD_TO =
  'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiiijklllllnnnnooooooooorrrsssssttttuuuuuuuuuuwyyyzzz' +
  'aaaaaaaaacccccddeeeeeeeeegggghhiiiiiiiiijklllllnnnnooooooooorrrsssssttttuuuuuuuuuuwyyyzzz';

const FOLD_MAP: ReadonlyMap<string, string> = new Map(
  Array.from(FOLD_FROM).map((letter, i) => [letter, FOLD_TO[i]]),
);

/** Mint marks the search reads (R6, R7). Any other letters are words. */
export const QUICK_ADD_MINT_MARKS: readonly string[] = ['P', 'D', 'S', 'O', 'CC', 'W'];

const MARK_PATTERN = '(p|d|s|o|cc|w)';
const YEAR_ONLY = /^(\d{4})$/;
const YEAR_AND_MARK = new RegExp(`^(\\d{4})-?${MARK_PATTERN}$`);
const MARK_ONLY = new RegExp(`^${MARK_PATTERN}$`);

export interface ParsedQuickSearch {
  years: number[];
  mintMarks: string[];
  words: string[];
}

/** Lower case, no accents, every run of other characters than a-z and 0-9 as one space, trimmed. */
export function foldSearchText(text: string): string {
  const mapped = Array.from(text.toLowerCase(), (letter) => FOLD_MAP.get(letter) ?? letter).join(
    '',
  );
  return mapped
    .normalize('NFD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Reads years, mint marks (alone or joined to a year) and words, in any order (R5, R6). */
export function parseQuickSearch(text: string): ParsedQuickSearch {
  const parsed: ParsedQuickSearch = { years: [], mintMarks: [], words: [] };
  for (const token of text.split(/\s+/)) {
    if (token === '') continue;
    const lower = token.toLowerCase();
    const yearOnly = YEAR_ONLY.exec(lower);
    if (yearOnly) {
      parsed.years.push(Number(yearOnly[1]));
      continue;
    }
    const joined = YEAR_AND_MARK.exec(lower);
    if (joined) {
      parsed.years.push(Number(joined[1]));
      parsed.mintMarks.push(joined[2].toUpperCase());
      continue;
    }
    const mark = MARK_ONLY.exec(lower);
    if (mark) {
      parsed.mintMarks.push(mark[1].toUpperCase());
      continue;
    }
    for (const word of foldSearchText(token).split(' ')) {
      if (word !== '') parsed.words.push(word);
    }
  }
  return parsed;
}

/** Two years or two mint marks can never match one coin (R6). */
export function matchesNothing(parsed: ParsedQuickSearch): boolean {
  return parsed.years.length > 1 || parsed.mintMarks.length > 1;
}

/** P also finds coins with no mint mark, in every country (R7). */
export function mintMarksFor(mark: string): string[] {
  return mark === 'P' ? ['P', ''] : [mark];
}

type WordFields = Pick<CatalogCoin, 'name' | 'denomination' | 'variety' | 'country'>;

/** Every word starts a word of the folded name, denomination, variety or country. */
export function coinMatchesWords(coin: WordFields, words: readonly string[]): boolean {
  const haystack = ` ${[coin.name, coin.denomination, coin.variety, coin.country].map(foldSearchText).join(' ')}`;
  return words.every((word) => haystack.includes(` ${word}`));
}

type SortFields = Pick<
  CatalogCoin,
  'id' | 'country' | 'denomination' | 'name' | 'year' | 'mintMark' | 'variety'
>;

function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/**
 * R10 and R17: coins of a recent type first, in the recents' order; then name, country,
 * denomination, year, mint mark order, variety (none first) and id.
 */
export function compareQuickAddCoins(
  a: SortFields,
  b: SortFields,
  recentTypeKeys: readonly string[],
): number {
  if (recentTypeKeys.length > 0) {
    const ra = recentTypeKeys.indexOf(coinTypeKey(a));
    const rb = recentTypeKeys.indexOf(coinTypeKey(b));
    if (ra !== rb) {
      if (ra === -1) return 1;
      if (rb === -1) return -1;
      return ra - rb;
    }
  }
  return (
    compareText(a.name, b.name) ||
    compareText(a.country, b.country) ||
    compareText(a.denomination, b.denomination) ||
    a.year - b.year ||
    compareMintMarks(a.mintMark, b.mintMark) ||
    compareText(a.variety, b.variety) ||
    compareCodeUnits(a.id, b.id)
  );
}
