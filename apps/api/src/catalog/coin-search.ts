import { Prisma } from '../generated/prisma/client';

/**
 * The one coin text search, shared by `GET /catalog?name=` and quick add. Every coin text search
 * uses `parseCoinSearch` + `coinSearchWhere`; don't write a second one.
 */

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

/** Mint marks the search reads. Any other letters are words. */
export const SEARCH_MINT_MARKS: readonly string[] = ['P', 'D', 'S', 'O', 'CC', 'W'];

const MARK_PATTERN = '(p|d|s|o|cc|w)';
const YEAR_ONLY = /^(\d{4})$/;
const YEAR_AND_MARK = new RegExp(`^(\\d{4})-?${MARK_PATTERN}$`);
const MARK_ONLY = new RegExp(`^${MARK_PATTERN}$`);
const TOKEN_ENDS = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const DOTTED_INITIALS = /^(?:\p{L}\.)+\p{L}$/u;
/** Words shorter than this keep a final "s" ("us", "bus"). */
const PLURAL_MIN_LENGTH = 4;

export interface ParsedCoinSearch {
  /** Four-digit tokens, in order, duplicates kept. */
  years: number[];
  /** Upper case, duplicates kept. */
  mintMarks: string[];
  /** Folded a-z0-9 word prefixes, after the plural and penny rules. */
  words: string[];
  /** Dotted initials, e.g. "V.D.B." -> [['v','d','b']]. */
  initials: string[][];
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

/** "penny"/"pennies" mean cent; a word of 4+ characters loses one final "s". */
function normaliseWord(word: string): string {
  if (word === 'penny' || word === 'pennies') return 'cent';
  if (word.length >= PLURAL_MIN_LENGTH && word.endsWith('s')) return word.slice(0, -1);
  return word;
}

/** The letters of "V.D.B", each folded to one a-z letter, or null when one can't be. */
function readInitials(token: string): string[] | null {
  const letters = token.split('.').map(foldSearchText);
  return letters.every((letter) => /^[a-z]$/.test(letter)) ? letters : null;
}

/**
 * Reads years, mint marks (alone or joined to a year), dotted initials and words, in any order.
 * Punctuation is trimmed from both ends of each token first; a token with nothing readable adds
 * nothing.
 */
export function parseCoinSearch(text: string): ParsedCoinSearch {
  const parsed: ParsedCoinSearch = { years: [], mintMarks: [], words: [], initials: [] };
  for (const raw of text.split(/\s+/)) {
    const token = raw.replace(TOKEN_ENDS, '');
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
    if (DOTTED_INITIALS.test(token)) {
      const letters = readInitials(token);
      if (letters) parsed.initials.push(letters);
      continue;
    }
    for (const word of foldSearchText(token).split(' ')) {
      if (word !== '') parsed.words.push(normaliseWord(word));
    }
  }
  return parsed;
}

/**
 * True when no coin can match: two years or two mint marks, or nothing readable at all.
 * Call it only for non-blank text (a blank search means no search).
 */
export function matchesNothing(parsed: ParsedCoinSearch): boolean {
  return (
    parsed.years.length > 1 ||
    parsed.mintMarks.length > 1 ||
    (parsed.years.length === 0 &&
      parsed.mintMarks.length === 0 &&
      parsed.words.length === 0 &&
      parsed.initials.length === 0)
  );
}

/** P also finds coins with no mint mark, in every country. */
export function mintMarksFor(mark: string): string[] {
  return mark === 'P' ? ['P', ''] : [mark];
}

/** SQL twin of `foldSearchText` for one column (no `unaccent` extension). */
function foldColumn(column: string): Prisma.Sql {
  return Prisma.sql`regexp_replace(translate(lower(${Prisma.raw(`"${column}"`)}), ${FOLD_FROM}::text, ${FOLD_TO}::text), '[^a-z0-9]+', ' ', 'g')`;
}

// Every field's folded words, joined by spaces, with a leading space so ' word' finds a word start
// and a trailing space so ' v d b ' finds whole words.
const HAYSTACK = Prisma.sql`(' ' || ${foldColumn('name')} || ' ' || ${foldColumn('denomination')} || ' ' || ${foldColumn('variety')} || ' ' || ${foldColumn('country')} || ' ')`;

/**
 * The search as one condition on unqualified `"Coin"` columns. Check `matchesNothing` first;
 * a parse with no conditions gives `TRUE`.
 */
export function coinSearchWhere(parsed: ParsedCoinSearch): Prisma.Sql {
  const conditions: Prisma.Sql[] = [];
  if (parsed.years.length === 1) conditions.push(Prisma.sql`"year" = ${parsed.years[0]}`);
  if (parsed.mintMarks.length === 1) {
    conditions.push(Prisma.sql`"mintMark" IN (${Prisma.join(mintMarksFor(parsed.mintMarks[0]))})`);
  }
  for (const word of parsed.words) {
    conditions.push(Prisma.sql`${HAYSTACK} LIKE ${`% ${word}%`}`);
  }
  for (const letters of parsed.initials) {
    conditions.push(
      Prisma.sql`(${HAYSTACK} LIKE ${`% ${letters.join('')}%`} OR ${HAYSTACK} LIKE ${`% ${letters.join(' ')} %`})`,
    );
  }
  if (conditions.length === 0) return Prisma.sql`TRUE`;
  return Prisma.sql`(${Prisma.join(conditions, ' AND ')})`;
}
