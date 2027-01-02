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
/** "1909-S-VDB", "1909-SVDB", "1909S-VDB", "1909svdb": read like "1909-S VDB". */
const YEAR_MARK_VDB = new RegExp(`^(\\d{4})-?${MARK_PATTERN}-?vdb$`);
/** "No-D", "no.d": one token for the variety phrase "no d". */
const NO_AND_MARK = new RegExp(`^no[-.]${MARK_PATTERN}$`);
const TOKEN_ENDS = /^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu;
const DOTTED_INITIALS = /^(?:\p{L}\.)+\p{L}$/u;
/** Words shorter than this keep a final "s" ("us", "bus"). */
const PLURAL_MIN_LENGTH = 4;

/** Country names typed as an alias of the country stored on the coin. */
export interface CountryAlias {
  /** The typed words, folded and normalised like `words` (e.g. ['united', 'state']). */
  words: string[];
  /** The stored country they also match. */
  country: string;
}

/**
 * Runs of words that also match the stored country, as `words` would read them ("states" -> "state").
 * An alias only adds results: anything its words match as plain words still matches.
 */
export const SEARCH_COUNTRY_ALIASES: readonly { words: readonly string[]; country: string }[] = [
  { words: ['united', 'state'], country: 'USA' },
  { words: ['us'], country: 'USA' },
  { words: ['america'], country: 'USA' },
];

export interface ParsedCoinSearch {
  /** Four-digit tokens, in order, duplicates kept. */
  years: number[];
  /** Upper case, duplicates kept. */
  mintMarks: string[];
  /** Folded a-z0-9 word prefixes, after the plural and penny rules. */
  words: string[];
  /** Dotted initials, e.g. "V.D.B." -> [['v','d','b']]. */
  initials: string[][];
  /** Whole-word phrases matched together, folded: "No D" -> 'no d'. */
  phrases: string[];
  /** Country names typed as an alias, in typed order. */
  countries: CountryAlias[];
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
 * Takes the country aliases out of runs of consecutive words, in typed order. A run is broken by
 * any other token (year, mint mark, initials, phrase), so "united 1909 states" stays two words.
 */
function readCountryAliases(runs: string[][], parsed: ParsedCoinSearch): void {
  for (const run of runs) {
    let i = 0;
    while (i < run.length) {
      const alias = SEARCH_COUNTRY_ALIASES.find((candidate) =>
        candidate.words.every((word, offset) => run[i + offset] === word),
      );
      if (alias) {
        parsed.countries.push({ words: [...alias.words], country: alias.country });
        i += alias.words.length;
      } else {
        parsed.words.push(run[i]);
        i += 1;
      }
    }
  }
}

/**
 * Reads years, mint marks (alone or joined to a year), "No" + mint letter phrases, dotted
 * initials, words and US country names, in any order. Punctuation is trimmed from both ends of
 * each token first; a token with nothing readable adds nothing.
 */
export function parseCoinSearch(text: string): ParsedCoinSearch {
  const parsed: ParsedCoinSearch = {
    years: [],
    mintMarks: [],
    words: [],
    initials: [],
    phrases: [],
    countries: [],
  };
  const tokens = text
    .split(/\s+/)
    .map((raw) => raw.replace(TOKEN_ENDS, ''))
    .filter((token) => token !== '');
  const runs: string[][] = [[]];
  const breakRun = () => {
    if (runs[runs.length - 1].length > 0) runs.push([]);
  };
  for (let index = 0; index < tokens.length; index += 1) {
    const token = tokens[index];
    const lower = token.toLowerCase();
    const yearOnly = YEAR_ONLY.exec(lower);
    if (yearOnly) {
      parsed.years.push(Number(yearOnly[1]));
      breakRun();
      continue;
    }
    const withVdb = YEAR_MARK_VDB.exec(lower);
    if (withVdb) {
      parsed.years.push(Number(withVdb[1]));
      parsed.mintMarks.push(withVdb[2].toUpperCase());
      breakRun();
      runs[runs.length - 1].push('vdb');
      breakRun();
      continue;
    }
    const joined = YEAR_AND_MARK.exec(lower);
    if (joined) {
      parsed.years.push(Number(joined[1]));
      parsed.mintMarks.push(joined[2].toUpperCase());
      breakRun();
      continue;
    }
    if (lower === 'no' && index + 1 < tokens.length) {
      const next = MARK_ONLY.exec(tokens[index + 1].toLowerCase());
      if (next) {
        parsed.phrases.push(`no ${next[1]}`);
        index += 1;
        breakRun();
        continue;
      }
    }
    const noMark = NO_AND_MARK.exec(lower);
    if (noMark) {
      parsed.phrases.push(`no ${noMark[1]}`);
      breakRun();
      continue;
    }
    const mark = MARK_ONLY.exec(lower);
    if (mark) {
      parsed.mintMarks.push(mark[1].toUpperCase());
      breakRun();
      continue;
    }
    if (DOTTED_INITIALS.test(token)) {
      const letters = readInitials(token);
      if (letters) parsed.initials.push(letters);
      breakRun();
      continue;
    }
    for (const word of foldSearchText(token).split(' ')) {
      if (word !== '') runs[runs.length - 1].push(normaliseWord(word));
    }
  }
  readCountryAliases(runs, parsed);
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
      parsed.initials.length === 0 &&
      parsed.phrases.length === 0 &&
      parsed.countries.length === 0)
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

/** A word start anywhere in the coin's folded fields. */
function wordStart(word: string): Prisma.Sql {
  return Prisma.sql`${HAYSTACK} LIKE ${`% ${word}%`}`;
}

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
    conditions.push(wordStart(word));
  }
  for (const letters of parsed.initials) {
    conditions.push(
      Prisma.sql`(${HAYSTACK} LIKE ${`% ${letters.join('')}%`} OR ${HAYSTACK} LIKE ${`% ${letters.join(' ')} %`})`,
    );
  }
  for (const phrase of parsed.phrases) {
    conditions.push(Prisma.sql`${HAYSTACK} LIKE ${`% ${phrase} %`}`);
  }
  for (const alias of parsed.countries) {
    conditions.push(
      Prisma.sql`((${Prisma.join(alias.words.map(wordStart), ' AND ')}) OR "country" = ${alias.country})`,
    );
  }
  if (conditions.length === 0) return Prisma.sql`TRUE`;
  return Prisma.sql`(${Prisma.join(conditions, ' AND ')})`;
}
