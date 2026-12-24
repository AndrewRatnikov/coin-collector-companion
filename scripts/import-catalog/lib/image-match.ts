import { stripHtml, toRawCoinImage } from './commons';
import type { CommonsFile, CommonsImageInfo } from './commons';
import { toImageFields } from './image';
import type { RawCoinEntry, RawCoinImage, RawFixtureFile } from './types';

// Pure matching rules for `pnpm run find-images` (README "Finding images", rules M1-M10).
// A wrong picture is worse than none: a coin only gets a file that names its
// denomination, year and (where needed) subject, names no other country and no subject
// the coin doesn't have, is a single side, and passes the licence gate in ./image.
// Everything else is listed for a human.

export const MIN_ASPECT = 0.8;
export const MAX_ASPECT = 1.25;

const COMMONS_UPLOAD_PREFIX = 'https://upload.wikimedia.org/';
// Scaled thumbnails moved here in 2026; originals, and files too small to scale, stay on upload.
const COMMONS_THUMB_PREFIX = 'https://thumb.wikimedia.org/';

export type CoinSide = 'reverse' | 'obverse' | 'both' | 'unknown';
export type DenominationUnit = 'hryvnia' | 'kopiyka';

export interface ParsedDenomination {
  value: number;
  unit: DenominationUnit;
}

export interface LoadedFixture {
  file: string;
  data: RawFixtureFile;
}

export interface CoinQuery {
  file: string;
  index: number;
  country: string;
  denomination: string;
  year: number;
  variety: string | null;
  titleUk: string | null;
  commemorative: boolean;
  hasImage: boolean;
  siblingSubjects: string[];
  sameKindSiblings: number;
}

export type TextMatch = { kind: 'candidates'; titles: string[] } | { kind: 'ambiguous'; titles: string[] };

export type NoneReason = 'no-match' | 'licence-gate' | 'not-single-side' | 'other-country' | 'unknown-host';

export type MatchOutcome =
  | { kind: 'matched'; title: string; image: RawCoinImage }
  | { kind: 'ambiguous'; candidates: string[] }
  | { kind: 'none'; reason: NoneReason; candidates: string[] };

function compareStrings(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function sortedTitles(titles: Iterable<string>): string[] {
  return [...titles].sort(compareStrings);
}

// M1
export function normalizeText(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/['’ʼ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenize(text: string): string[] {
  const normalized = normalizeText(text);
  return normalized === '' ? [] : normalized.split(' ');
}

// M3
const HRYVNIA_PREFIXES = ['hryvn', 'hrivn', 'гривн', 'гривен'];
const KOPIYKA_PREFIXES = ['kopiy', 'kopii', 'kopik', 'kopek', 'kopec', 'копі'];

function unitOf(token: string): DenominationUnit | null {
  if (token === 'грн' || HRYVNIA_PREFIXES.some((p) => token.startsWith(p))) return 'hryvnia';
  if (token === 'коп' || KOPIYKA_PREFIXES.some((p) => token.startsWith(p))) return 'kopiyka';
  return null;
}

function parseDenominations(text: string): ParsedDenomination[] {
  const tokens = tokenize(text);
  const found: ParsedDenomination[] = [];
  for (let i = 0; i < tokens.length; i += 1) {
    const token = tokens[i];
    if (/^\d+$/.test(token)) {
      const unit = i + 1 < tokens.length ? unitOf(tokens[i + 1]) : null;
      if (unit) found.push({ value: Number(token), unit });
      continue;
    }
    const glued = /^(\d+)(\D+)$/.exec(token);
    if (glued) {
      const unit = unitOf(glued[2]);
      if (unit) found.push({ value: Number(glued[1]), unit });
    }
  }
  return found;
}

export function parseDenomination(text: string): ParsedDenomination | null {
  return parseDenominations(text)[0] ?? null;
}

function sameDenomination(a: ParsedDenomination, b: ParsedDenomination): boolean {
  return a.value === b.value && a.unit === b.unit;
}

// M5
const STOPWORDS = new Set(['the', 'and', 'for', 'with', 'from', 'of', 'in', 'on', 'to']);

export function subjectTokens(subject: string): string[] {
  return tokenize(subject).filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

// M6
const COMMEMORATIVE_PREFIXES = ['commemorat', 'anniversar', 'памятн', 'ювілейн', 'річчя', 'роковин'];

export function hasCommemorativeMarker(text: string): boolean {
  return tokenize(text).some((t) => COMMEMORATIVE_PREFIXES.some((p) => t.startsWith(p)));
}

// M8
const REVERSE_WORDS = new Set(['reverse', 'rev', 'revers', 'реверс']);
const OBVERSE_WORDS = new Set(['obverse', 'obv', 'avers', 'аверс']);

export function detectSide(text: string): CoinSide {
  const tokens = tokenize(text);
  const reverse = tokens.some((t) => REVERSE_WORDS.has(t));
  const obverse = tokens.some((t) => OBVERSE_WORDS.has(t));
  if (reverse && obverse) return 'both';
  if (reverse) return 'reverse';
  if (obverse) return 'obverse';
  return 'unknown';
}

function titleText(title: string): string {
  return title.replace(/^File:/i, '').replace(/\.[^.\s]+$/, '');
}

// M2
export function fileText(file: CommonsFile): string {
  return [titleText(file.title), ...file.categories.map(categoryName)].join(' ');
}

// M9: another country. Two sources, since neither is enough alone: every country's name in
// English, Ukrainian and Russian (as written, so nominative only), and word stems for the
// issuers whose coins share the kopeck and hryvnia words or turn up near Ukrainian coins, which
// also cover case endings and adjectives ("Білорусі", "Belarusian").
const OTHER_COUNTRY_STEMS = [
  'belarus', 'byelorus', 'беларус', 'белорус', 'білорус',
  'russia', 'росія', 'росії', 'російськ', 'росси', 'soviet', 'ussr', 'срср', 'ссср', 'радянськ', 'советск',
  'transnistria', 'pridnestrov', 'придністров', 'приднестров',
  'poland', 'polish', 'польщ', 'польськ', 'польш', 'польск',
  'moldova', 'молдов', 'молдав', 'romania', 'румун', 'румын',
];
// Codes Intl knows that aren't a country, and Ukraine itself.
const NOT_OTHER_COUNTRY = new Set(['UA', 'EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ']);

function buildCountryNames(): string[] {
  const names = new Set<string>();
  const letters = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
  for (const locale of ['en', 'uk', 'ru']) {
    const display = new Intl.DisplayNames([locale], { type: 'region', fallback: 'none' });
    for (const a of letters) {
      for (const b of letters) {
        const name = NOT_OTHER_COUNTRY.has(a + b) ? undefined : display.of(a + b);
        if (name) names.add(normalizeText(name));
      }
    }
  }
  return [...names];
}

let countryNames: string[] | undefined;

export function namesOtherCountry(text: string): boolean {
  countryNames ??= buildCountryNames();
  const normalized = ` ${normalizeText(text)} `;
  return (
    OTHER_COUNTRY_STEMS.some((stem) => normalized.includes(` ${stem}`)) ||
    countryNames.some((name) => normalized.includes(` ${name} `))
  );
}

// A category that names Ukraine as well is about both (a war, a joint event), not about
// whose coin it is.
function categoryNamesOtherCountry(category: string): boolean {
  return namesOtherCountry(category) && !tokenize(category).some((t) => /^(ukrain|украї|украин)/.test(t));
}

function categoryName(category: string): string {
  return category.replace(/^Category:/i, '');
}

// M10: the words a photo of a plain circulation coin may carry. Any other word may be the
// subject of a collector coin (an event, a person, an animal), so the file goes to a human.
// An allowlist, because the subjects of collector coins can't be listed in advance.
const GENERIC_WORDS = new Set([
  ...STOPWORDS,
  ...REVERSE_WORDS,
  ...OBVERSE_WORDS,
  'by', 'grn', 'uah', 'hrywnia', 'грн', 'коп',
  'averse', 'front', 'back', 'side', 'image', 'photo', 'cropped', 'crop', 'scan', 'year', 'рік', 'року', 'год', 'года',
  'national', 'bank', 'nbu', 'нбу', 'банк', 'банку', 'банка', 'національний', 'національного',
  'money', 'moneys', 'currency', 'circulation', 'circulating',
  // Commons' "1 Hryvnia сirculation coins" categories start that word with a Cyrillic "с".
  '\u0441irculation',
]);
const GENERIC_PREFIXES = ['ukrain', 'украї', 'украин', 'coin', 'монет', 'обіг', 'розмінн'];

function isGenericWord(token: string): boolean {
  // One letter or digit is a counter ("a", "(2)"), never a subject.
  if (/^[\p{L}\d]$/u.test(token)) return true;
  // The digits of "10hryvnias" or "1uah".
  const word = token.replace(/^\d+/, '');
  return GENERIC_WORDS.has(word) || unitOf(word) !== null || GENERIC_PREFIXES.some((p) => token.startsWith(p));
}

const PRECIOUS_METAL = /^(gold|silver|platinum|золот|срібл|срібн|серебр|платин)/;

type CoinWithTitle = RawCoinEntry & { titleUk?: string | null };

function denominationKey(denomination: string): string {
  const parsed = parseDenomination(denomination);
  return parsed ? `${parsed.value} ${parsed.unit}` : normalizeText(denomination);
}

// Siblings are computed across every loaded fixture, so a circulation coin and a
// commemorative of the same face value and year see each other.
export function buildCoinQueries(fixtures: readonly LoadedFixture[]): CoinQuery[] {
  const queries: CoinQuery[] = [];
  for (const { file, data } of fixtures) {
    const commemorative = /commemorative/i.test(data.name ?? '');
    (data.coins ?? []).forEach((raw, index) => {
      const coin = raw as CoinWithTitle;
      queries.push({
        file,
        index,
        country: data.country,
        denomination: data.denomination,
        year: coin.year,
        variety: coin.variety ?? null,
        titleUk: typeof coin.titleUk === 'string' && coin.titleUk.trim() !== '' ? coin.titleUk : null,
        commemorative,
        hasImage: [coin.image, coin.obverseImage, coin.reverseImage, coin.combinedImage].some(
          (image) => image !== null && typeof image === 'object',
        ),
        siblingSubjects: [],
        sameKindSiblings: 0,
      });
    });
  }

  for (const q of queries) {
    const key = denominationKey(q.denomination);
    const subjects = new Set<string>();
    let sameKind = 0;
    for (const other of queries) {
      if (other === q) continue;
      if (other.country !== q.country || other.year !== q.year || denominationKey(other.denomination) !== key) continue;
      if (other.variety === q.variety) continue;
      if (other.commemorative === q.commemorative) sameKind += 1;
      if (other.variety !== null) {
        subjects.add(other.variety);
        if (other.titleUk !== null) subjects.add(other.titleUk);
      }
    }
    q.siblingSubjects = [...subjects];
    q.sameKindSiblings = sameKind;
  }
  return queries;
}

// A subject with no meaningful token never matches (it would match every file).
function fullyMatches(subject: string | null, tokens: ReadonlySet<string>): boolean {
  if (subject === null) return false;
  const wanted = subjectTokens(subject);
  return wanted.length > 0 && wanted.every((t) => tokens.has(t));
}

// Does the file name something this circulation coin is not? In the title, any word that is
// neither generic nor the coin's own. In the categories the same, unless the file already
// names the coin's own type; a precious metal always counts, since gold and silver
// versions of a circulation design carry its name too.
function namesForeignSubject(query: CoinQuery, file: CommonsFile, namesOwnType: boolean): boolean {
  const own = new Set([
    ...tokenize(query.variety ?? ''),
    ...tokenize(query.titleUk ?? ''),
    ...tokenize(query.denomination),
    String(query.year),
  ]);
  const foreign = (token: string) => !own.has(token) && !isGenericWord(token);
  const categoryTokens = file.categories.flatMap((c) => tokenize(categoryName(c)));
  return (
    tokenize(titleText(file.title)).some(foreign) ||
    categoryTokens.some((t) => PRECIOUS_METAL.test(t)) ||
    (!namesOwnType && categoryTokens.some(foreign))
  );
}

export function findTextCandidates(query: CoinQuery, files: readonly CommonsFile[]): TextMatch {
  const coinDenomination = parseDenomination(query.denomination);
  if (!coinDenomination) return { kind: 'candidates', titles: [] };
  const year = String(query.year);

  const base: Array<{ file: CommonsFile; title: string; tokens: Set<string> }> = [];
  for (const file of files) {
    const text = fileText(file);
    const tokens = new Set(tokenize(text));
    if (!tokens.has(year)) continue;
    if (!parseDenominations(text).some((d) => sameDenomination(d, coinDenomination))) continue;
    if (!query.commemorative && hasCommemorativeMarker(text)) continue;
    if (namesOtherCountry(titleText(file.title)) || file.categories.some(categoryNamesOtherCountry)) continue;
    base.push({ file, title: file.title, tokens });
  }

  const ownMatch = (tokens: Set<string>) => fullyMatches(query.variety, tokens) || fullyMatches(query.titleUk, tokens);

  const remaining = base.filter(
    ({ tokens }) => ownMatch(tokens) || !query.siblingSubjects.some((s) => fullyMatches(s, tokens)),
  );
  const strong = remaining.filter(({ tokens }) => ownMatch(tokens));

  // One doubtful file makes the whole coin a human's call: leaving just that file out could
  // turn a tie into a match.
  const pool = strong.length > 0 ? strong : remaining;
  if (!query.commemorative && pool.some(({ file }) => namesForeignSubject(query, file, strong.length > 0))) {
    return { kind: 'ambiguous', titles: sortedTitles(pool.map((f) => f.title)) };
  }

  if (strong.length > 0) return { kind: 'candidates', titles: sortedTitles(strong.map((f) => f.title)) };
  if (query.commemorative) return { kind: 'candidates', titles: [] };
  const titles = sortedTitles(remaining.map((f) => f.title));
  if (query.sameKindSiblings > 0) {
    return titles.length > 0 ? { kind: 'ambiguous', titles } : { kind: 'candidates', titles: [] };
  }
  return { kind: 'candidates', titles };
}

type Check = 'ok' | 'country' | 'missing' | 'host' | 'gate' | 'shape' | 'several';

function checkFile(info: CommonsImageInfo | undefined): Check {
  if (!info) return 'missing';
  // The crawl only knows the categories it came through; these are all of them, and the author.
  const { Artist = '', Credit = '', Categories = '' } = info.extmetadata;
  if (
    namesOtherCountry(stripHtml(Artist)) ||
    namesOtherCountry(stripHtml(Credit)) ||
    Categories.split('|').some(categoryNamesOtherCountry)
  ) {
    return 'country';
  }
  const image = toRawCoinImage(info);
  const hostOk =
    info.url.startsWith(COMMONS_UPLOAD_PREFIX) &&
    [COMMONS_UPLOAD_PREFIX, COMMONS_THUMB_PREFIX].some((prefix) => image.url.startsWith(prefix));
  const aspect = info.height > 0 ? info.width / info.height : Number.NaN;
  const shapeOk = aspect >= MIN_ASPECT && aspect <= MAX_ASPECT;
  const gateOk = toImageFields(image).imageUrl !== null;
  if (!hostOk) return 'host';
  if (shapeOk && gateOk) return 'ok';
  if (shapeOk) return 'gate';
  if (gateOk) return 'shape';
  return 'several';
}

export function chooseImage(titles: readonly string[], infos: ReadonlyMap<string, CommonsImageInfo>): MatchOutcome {
  const eligible: CommonsImageInfo[] = [];
  const failures = new Set<Check>();
  for (const title of titles) {
    const info = infos.get(title);
    const check = checkFile(info);
    if (check === 'ok' && info) eligible.push(info);
    else failures.add(check);
  }

  if (eligible.length === 0) {
    const reason: NoneReason = failures.has('gate')
      ? 'licence-gate'
      : failures.has('shape')
        ? 'not-single-side'
        : failures.has('country')
          ? 'other-country'
          : failures.has('host')
            ? 'unknown-host'
            : 'no-match';
    return { kind: 'none', reason, candidates: [...titles] };
  }

  const reverses = eligible.filter((info) => detectSide(titleText(info.title)) === 'reverse');
  const pool = reverses.length > 0 ? reverses : eligible;
  if (pool.length === 1) {
    return { kind: 'matched', title: pool[0].title, image: toRawCoinImage(pool[0]) };
  }
  return { kind: 'ambiguous', candidates: sortedTitles(pool.map((info) => info.title)) };
}
