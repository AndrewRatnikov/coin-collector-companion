// v2 catalog contracts (docs/system-design_v2.md §3–§4.1). Populated as real v2 DTOs/enums
// are authored — keep this the single source of truth shared by both apps (CLAUDE.md).

export type CoinStatus = 'approved' | 'pending' | 'rejected';

// Coin grade (condition): adjectival only, worst to best. Stored and sent as these neutral
// values; only the web UI translates them.
export const COIN_GRADES = ['G', 'VG', 'F', 'VF', 'XF', 'AU', 'UNC'] as const;
export type CoinGrade = (typeof COIN_GRADES)[number];

/** Negative when `a` is a lower grade than `b`, 0 when equal, positive when higher (COIN_GRADES order). */
export function compareGrades(a: CoinGrade, b: CoinGrade): number {
  return COIN_GRADES.indexOf(a) - COIN_GRADES.indexOf(b);
}

/** True when there is no minimum, or `grade` is at least `min`. An ungraded coin never meets a minimum. */
export function meetsMinGrade(grade: CoinGrade | null, min: CoinGrade | null): boolean {
  if (min === null) return true;
  if (grade === null) return false;
  return compareGrades(grade, min) >= 0;
}

// Any of these (case-insensitive, whitespace-trimmed) means "no value" — they all
// must collapse to the same '' before reaching Prisma, or the Coin natural-key
// unique constraint silently stops deduping (system-design_v2.md §4.1/§4.3).
const NONE_PLACEHOLDERS = new Set(['', 'none', 'n/a', 'na']);

export function sanitizeIdentityField(value: string | null | undefined): string {
  if (value == null) return '';
  const trimmed = value.trim();
  return NONE_PLACEHOLDERS.has(trimmed.toLowerCase()) ? '' : trimmed;
}

// The two faces of a coin. `defaultSide` says which one a coin shows first.
export const COIN_SIDES = ['obverse', 'reverse'] as const;
export type CoinSide = (typeof COIN_SIDES)[number];
// Which half of a combined two-sided photo holds the obverse.
export type CoinImageHalf = 'left' | 'right';

// What a coin's melt value is based on; 'none' means no silver or gold.
export const COIN_METALS = ['silver', 'gold', 'none'] as const;
export type CoinMetal = (typeof COIN_METALS)[number];
// The metals with a spot price.
export const PRECIOUS_METALS = ['silver', 'gold'] as const;
export type PreciousMetal = (typeof PRECIOUS_METALS)[number];

/** 72 hours. A price is stale only when it is older than this, not at exactly 72 h. */
export const SPOT_PRICE_STALE_AFTER_MS = 259_200_000;

/** True when a spot price is too old to show without a mark. */
export function isSpotPriceStale(fetchedAt: Date | string, now: Date): boolean {
  return now.getTime() - new Date(fetchedAt).getTime() > SPOT_PRICE_STALE_AFTER_MS;
}

export interface SpotPriceInfo {
  pricePerOztUsd: number;
  fetchedAt: string; // ISO 8601
  stale: boolean;
}

/** One coin's metal value: pure weight x latest spot price, computed on read and never stored. */
export interface CoinMelt {
  metal: PreciousMetal;
  valueUsd: number; // rounded to cents
  spot: SpotPriceInfo;
}

export interface CollectionMeltMetal {
  totalUsd: number | null; // 0 when none owned; null when owned but no price
  spot: SpotPriceInfo | null;
}

/** GET /collection/melt: metal value of the caller's owned coins, counting every copy. */
export interface CollectionMelt {
  silver: CollectionMeltMetal;
  gold: CollectionMeltMetal;
  totalUsd: number | null; // null when either metal's total is null
}

export interface CatalogCoin {
  id: string;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  name: string;
  obverseImageUrl: string | null;
  obverseImageSource: string | null;
  obverseImageLicense: string | null;
  reverseImageUrl: string | null;
  reverseImageSource: string | null;
  reverseImageLicense: string | null;
  // The year and mint mark of the coin a side's photo shows, when the catalog records it (a
  // design's shared example photo always does). Null or absent year: the photo is taken to show
  // this coin. Mint mark '' = no mark. Optional, so a response from an API without them fits.
  obverseImageYear?: number | null;
  obverseImageMintMark?: string | null;
  reverseImageYear?: number | null;
  reverseImageMintMark?: string | null;
  // One photo showing both sides; counts only when the coin has no per-side photo.
  combinedImageUrl: string | null;
  combinedImageSource: string | null;
  combinedImageLicense: string | null;
  combinedObverseHalf: CoinImageHalf;
  defaultSide: CoinSide;
  diameterMm: number | null;
  weightG: number | null;
  thicknessMm: number | null;
  material: string | null;
  mintage: number | null;
  // Optional, so a response from an API without these fields still fits.
  metal?: CoinMetal;
  purity?: number | null; // 0.9 = 90%
  pureMetalOzt?: number | null; // pure metal weight in troy ounces
  // Absent: no silver or gold, or a route without melt values. null: no spot price stored yet.
  melt?: CoinMelt | null;
  isKeyDate: boolean;
  status: CoinStatus;
  submittedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  // Never issued for circulation, only sold to collectors. Absent = false. Optional, so a
  // response from an API without it fits.
  collectorOnly?: boolean;
}

/** The photo fields of a coin: per-side and combined photos, the combined half, and the default side. */
export type CoinPhotoFields = Pick<
  CatalogCoin,
  | 'obverseImageUrl'
  | 'obverseImageSource'
  | 'obverseImageLicense'
  | 'reverseImageUrl'
  | 'reverseImageSource'
  | 'reverseImageLicense'
  | 'combinedImageUrl'
  | 'combinedImageSource'
  | 'combinedImageLicense'
  | 'combinedObverseHalf'
  | 'defaultSide'
>;

/** A coin with no photo at all, shown obverse first (the database defaults). */
export const NO_COIN_PHOTOS: CoinPhotoFields = {
  obverseImageUrl: null,
  obverseImageSource: null,
  obverseImageLicense: null,
  reverseImageUrl: null,
  reverseImageSource: null,
  reverseImageLicense: null,
  combinedImageUrl: null,
  combinedImageSource: null,
  combinedImageLicense: null,
  combinedObverseHalf: 'left',
  defaultSide: 'obverse',
};

export type Role = 'user' | 'admin';

// GET /catalog?submittedByMe=true items (the caller's own coins only). The rejection reason
// is never part of CatalogCoin, so it can't leak through public reads.
export interface SubmittedCoin extends CatalogCoin {
  rejectionReason: string | null;
  submissionSource: SubmissionSource;
}

// Where a submitted coin came from: the submit form or the CSV import. Never on public reads.
export type SubmissionSource = 'form' | 'import';
export const SUBMISSION_SOURCES: readonly SubmissionSource[] = ['form', 'import'];
// GET /admin/coins?source=; 'form' is the default.
export type AdminCoinSource = SubmissionSource | 'all';
export const ADMIN_COIN_SOURCES: readonly AdminCoinSource[] = ['form', 'import', 'all'];

// GET /catalog list item. `owned` and `inSetsCount` are present only when the caller is
// signed in (signed-in redesign Phase 8); an anonymous response omits both keys.
export interface CatalogListItem extends CatalogCoin {
  owned?: boolean;
  inSetsCount?: number;
}

// GET /admin/coins item minus duplicate info; also the PATCH /admin/coins/:id response.
export interface AdminCoin extends CatalogCoin {
  rejectionReason: string | null;
  // null when the submitter account was deleted (FK SetNull)
  submitterEmail: string | null;
  submissionSource: SubmissionSource;
}

// GET /admin/coins/import-groups item: pending import coins grouped by exact country and denomination.
export interface AdminImportGroup {
  country: string;
  denomination: string;
  count: number;
}

// POST /admin/coins/approve-group
export interface ApproveImportGroupRequest {
  country: string;
  denomination: string;
}

export interface ApproveImportGroupResponse {
  count: number; // coins approved
}

export interface AdminCoinDuplicate {
  id: string;
  name: string;
}

export interface AdminCoinListItem extends AdminCoin {
  possibleDuplicate: AdminCoinDuplicate | null;
}

export interface ReviewCoinRequest {
  status: 'approved' | 'rejected';
  rejectionReason?: string;
  country?: string;
  denomination?: string;
  name?: string;
  year?: number;
  mintMark?: string;
  variety?: string;
}

export interface CreateCoinRequest {
  country: string;
  denomination: string;
  name: string;
  year: number;
  mintMark?: string;
  variety?: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
}

// GET /catalog?sort=. The default keeps the historical order (year, then id).
export type CatalogSort = 'year_asc' | 'year_desc' | 'name_asc';
export const CATALOG_SORTS: readonly CatalogSort[] = ['year_asc', 'year_desc', 'name_asc'];
export const DEFAULT_CATALOG_SORT: CatalogSort = 'year_asc';

// GET /catalog/facets?country= — the option lists for the catalog filter sidebar.
export interface CatalogFacets {
  countries: string[]; // distinct country of approved coins, A–Z
  denominations: string[]; // distinct denomination of approved coins, scoped to ?country= when given
}

// US coin words with no number, matched against the whole (trimmed, lower-cased) string only,
// so "Half Dollar" is never read as "Dollar". hundredths = face value in hundredths of a dollar.
const US_DENOMINATION_WORDS: Record<string, { hundredths: number; numeral: string }> = {
  cent: { hundredths: 1, numeral: '1' },
  nickel: { hundredths: 5, numeral: '5' },
  dime: { hundredths: 10, numeral: '10' },
  quarter: { hundredths: 25, numeral: '25' },
  'half dollar': { hundredths: 50, numeral: '50' },
  dollar: { hundredths: 100, numeral: '1' },
};

// Checked before the main-unit words, so "50 Euro Cent" is minor even though it contains "euro".
const MINOR_UNIT_WORD = /\b(?:kopiyka|kopiyky|kopiyok|euro cents?|cents?)\b/i;

function usDenominationWord(denomination: string) {
  const key = denomination.trim().replace(/\s+/g, ' ').toLowerCase();
  return Object.prototype.hasOwnProperty.call(US_DENOMINATION_WORDS, key)
    ? US_DENOMINATION_WORDS[key]
    : undefined;
}

/** The leading number as written, else the first number anywhere, else null. */
function firstDenominationNumber(denomination: string): string | null {
  const leading = /^\s*(\d+(?:[.,]\d+)?)/.exec(denomination);
  if (leading) return leading[1];
  const anywhere = /(\d+(?:[.,]\d+)?)/.exec(denomination);
  if (anywhere) return anywhere[1];
  return null;
}

/**
 * The number shown in a coin placeholder, the coin's own number: "10 Hryvnias" -> "10",
 * "50 Kopiyok" -> "50", "Nickel" -> "5", "Cent" -> "1".
 */
export function getDenominationNumeral(denomination: string): string {
  const word = usDenominationWord(denomination);
  if (word) return word.numeral;
  return firstDenominationNumber(denomination) ?? '1';
}

// Face value in hundredths of the main unit, so ties such as "Dime" vs "10 Kopiyok" are exact.
// Main-unit words (hryvnia, euro, dollar) and unrecognised words keep the plain number.
function denominationHundredths(denomination: string): number {
  const word = usDenominationWord(denomination);
  if (word) return word.hundredths;
  const numeral = firstDenominationNumber(denomination);
  if (numeral === null) return 100;
  const value = parseFloat(numeral.replace(',', '.'));
  if (Number.isNaN(value)) return 0;
  return MINOR_UNIT_WORD.test(denomination) ? value : value * 100;
}

/** Face value in the currency's main unit: "50 Kopiyok" -> 0.5, "Quarter" -> 0.25, "2 Euro" -> 2. */
export function getDenominationFaceValue(denomination: string): number {
  return denominationHundredths(denomination) / 100;
}

/** Facet order: face value in the main unit, then by name. */
export function compareDenominations(a: string, b: string): number {
  const diff = denominationHundredths(a) - denominationHundredths(b);
  if (diff !== 0) return diff;
  return a.localeCompare(b, 'en');
}

export interface UserSetSummary {
  id: string;
  userId: string;
  name: string;
  clonedFromCanonicalId: string | null;
  clonedFromUserSetId: string | null;
  minGrade: CoinGrade | null; // owner's goal; null = none. Never copied by a clone.
  // "Circulation coins only": collector-only coins don't count in the owner's numbers. Sent to
  // the owner only, never on public responses. Never copied by a clone.
  circulationOnly?: boolean;
  // "Show my progress": anyone with the link sees the owner's SharedSetProgress. The switch itself
  // is sent to the owner only, never on public responses. Never copied by a clone.
  shareProgress?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/** Body of `PATCH /sets/:id`. At least one key; `minGrade: null` clears it. */
export interface UpdateSetRequest {
  name?: string;
  minGrade?: CoinGrade | null;
  circulationOnly?: boolean; // null is a 400
  shareProgress?: boolean; // null is a 400
}

/** One coin of GET /sets/public/:id/progress, about the set's owner. */
export type SharedCoinStatus = 'owned' | 'missing' | 'notCounted';

/** GET /sets/public/:id/progress: exactly these keys. Never add owner data here. */
export interface SharedSetProgress {
  ownedCount: number;
  totalCount: number; // counted coins only
  notCountedCount: number;
  coins: { coinId: string; status: SharedCoinStatus }[]; // set position order
}

export interface CloneFromRequest {
  type: 'canonical' | 'user';
  id: string;
}

export interface CreateSetRequestBody {
  name: string;
  cloneFrom?: CloneFromRequest;
}

export interface CanonicalSetSummary {
  id: string;
  name: string;
  description: string | null;
  source: string;
  templateVersion: string;
  // GET /sets/canonical list only: the number of coins in the checklist (Prisma _count).
  coinCount: number;
}

export interface CanonicalSetCoinItem {
  id: string;
  position: number;
  coin: CatalogCoin;
}

// The detail endpoint carries no coinCount; clients count `coins`.
export interface CanonicalSetDetail extends Omit<CanonicalSetSummary, 'coinCount'> {
  coins: CanonicalSetCoinItem[];
}

// GET /sets/public list item. UserSetSummary itself stays count-free (own-sets list,
// create and rename responses don't carry it).
export interface PublicSetSummary extends UserSetSummary {
  coinCount: number;
}

// GET /sets/public?origin=&sort=. The default lists the newest sets first.
export type PublicSetOrigin = 'checklist' | 'collector' | 'blank';
export const PUBLIC_SET_ORIGINS: readonly PublicSetOrigin[] = ['checklist', 'collector', 'blank'];
export type PublicSetSort = 'newest' | 'coins_desc' | 'name_asc';
export const PUBLIC_SET_SORTS: readonly PublicSetSort[] = ['newest', 'coins_desc', 'name_asc'];
export const DEFAULT_PUBLIC_SET_SORT: PublicSetSort = 'newest';

/** Query of GET /sets/public. Every key optional. */
export interface PublicSetsQuery {
  page?: number;
  limit?: number;
  q?: string;
  origin?: PublicSetOrigin;
  sort?: PublicSetSort;
}

/** Origin counts over every public set; unaffected by q and origin. all = unfiltered total. */
export interface PublicSetOriginCounts {
  all: number;
  checklist: number;
  collector: number;
  blank: number;
}

/** GET /sets/public response. `total` is the count after q and origin. */
export interface PublicSetsResponse extends PaginatedResponse<PublicSetSummary> {
  counts: PublicSetOriginCounts;
}

// GET /sets list item: the caller's own set with its progress. UserSetSummary itself stays
// count-free (create and rename responses don't carry these fields). With the set's
// `circulationOnly` on, ownedCount, totalCount and firstMissing cover counted coins only.
export interface UserSetListItem extends UserSetSummary {
  ownedCount: number; // set coins the caller owns
  totalCount: number; // coins in the set
  firstMissing: string | null; // getCoinName(coin).title of the lowest-position unowned coin; null when none is missing
  notCountedCount?: number; // collector-only coins left out; only when circulationOnly is on (may be 0)
}

// GET /sets/summary: the curated checklist suggested to a collector (used by the one-set state).
export interface SuggestedCanonicalSet {
  id: string; // CanonicalSet id
  name: string;
  coinCount: number; // coins in the checklist
  ownedCount: number; // of those, coins the caller owns (> 0)
}

// GET /sets/checklist-progress item: a curated checklist the caller owns at least one coin of.
export interface ChecklistProgressItem {
  id: string; // CanonicalSet id
  name: string;
  ownedCount: number; // distinct checklist coins the caller owns (> 0)
  coinCount: number; // coins in the checklist
  yourSetId: string | null; // the caller's newest UserSet cloned from it (createdAt desc, then id desc), else null
}

export interface UserSetsSummaryResponse {
  uniqueMissingCount: number; // distinct coins missing across all the caller's sets (a coin missing from 2 sets counts once)
  collectionCount: number; // Ownership rows of the caller
  suggestedSet: SuggestedCanonicalSet | null;
}

// GET /sets/wants: every coin the caller still wants across all their sets, each coin once.
export interface WantCoin {
  coin: CatalogCoin; // CATALOG_COIN_SELECT fields only
  sets: { id: string; name: string }[]; // the caller's sets this entry applies to, ordered by name
}

export type UpgradeWant = WantCoin & {
  grade: CoinGrade | null; // the caller's recorded grade; null when ungraded
  targetGrade: CoinGrade; // the highest minGrade among the sets the coin fails
};

export interface WantListResponse {
  setCount: number; // every set the caller owns, including sets with no coins
  missing: WantCoin[];
  upgrades: UpgradeWant[];
}

// GET /sets/memberships: which coins each of the caller's sets holds. Ids only.
export interface SetMembership {
  id: string;
  name: string;
  minGrade: CoinGrade | null;
  coinIds: string[]; // [] for a set with no coins; always every coin, not-counted ones included
  notCountedCoinIds?: string[]; // the coinIds that don't count; only when the set's circulationOnly is on
}

export interface UserSetCoinItem {
  id: string;
  position: number;
  coin: CatalogCoin;
}

export interface UserSetDetail extends UserSetSummary {
  coins: UserSetCoinItem[];
}

export interface UserSetCoinSummary {
  id: string;
  userSetId: string;
  coinId: string;
  position: number;
}

export interface PatchSetCoinsRequest {
  add?: string[];
  remove?: string[];
}

/** The set a clone was made from (GET/PATCH /sets/:id/source-updates). `name` as stored. */
export interface SetSource {
  type: 'canonical' | 'user';
  id: string;
  name: string;
}

/** Coins added to a cloned set's source since the clone: in the source, not in the set, not
 *  dismissed, approved or the caller's own pending submission; source position order.
 *  `source` is null for a blank set or when the source was deleted (then `coins` is []). */
export interface SetSourceUpdates {
  source: SetSource | null;
  coins: CatalogCoin[];
}

/** Body of PATCH /sets/:id/source-updates: at least one non-empty array; every id must be in
 *  the current `coins` list. */
export interface ApplySetSourceUpdatesRequest {
  add?: string[];
  dismiss?: string[];
}

// Ownership details: copies, total price paid with its currency, and a private note.
export const OWNERSHIP_CURRENCIES = ['USD', 'EUR', 'GBP', 'UAH', 'CAD', 'AUD', 'CHF', 'MXN', 'PLN', 'SEK'] as const;
export type OwnershipCurrency = (typeof OWNERSHIP_CURRENCIES)[number];
export const MAX_COPIES = 9999;
export const NOTE_MAX_LENGTH = 1000;
/** A price on the wire: '0.00' to '99999999.99', always 2 decimals, no leading zeros. */
export const PRICE_PATTERN = /^(?:0|[1-9]\d{0,7})\.\d{2}$/;

export interface OwnershipValues {
  grade: CoinGrade | null;
  quantity: number;
  pricePaid: string | null; // total for all copies
  currency: OwnershipCurrency | null; // set exactly when pricePaid is set
  note: string | null;
}

/** Absent = keep; null clears (quantity can't be null). */
export interface OwnershipPatch {
  grade?: CoinGrade | null;
  quantity?: number;
  pricePaid?: string | null;
  currency?: OwnershipCurrency | null;
  note?: string | null;
}

/** R2: quantity > 1, or a price (0 counts), or a note. A grade alone is not details. */
export function hasOwnershipDetails(v: Pick<OwnershipValues, 'quantity' | 'pricePaid' | 'note'>): boolean {
  return v.quantity > 1 || v.pricePaid !== null || (v.note !== null && v.note !== '');
}

/** R8: CRLF and CR become LF, then trim. Also drops NUL and unpaired surrogates. Returns '' for an empty note. */
export function cleanOwnershipNote(text: string): string {
  let kept = '';
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code === 0) {
      continue;
    }
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = text.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        kept += text[i] + text[i + 1];
        i += 1;
      }
      continue;
    }
    if (code >= 0xdc00 && code <= 0xdfff) {
      continue;
    }
    kept += text[i];
  }
  return kept.replace(/\r\n?/g, '\n').trim();
}

export type ParsedAmount = { kind: 'amount'; value: string } | { kind: 'invalid' } | { kind: 'tooLarge' };

const AMOUNT_MAX_INTEGER_DIGITS = 8;

function amountFrom(integerDigits: string, fractionDigits: string): ParsedAmount {
  const integer = integerDigits.replace(/^0+/, '') || '0';
  if (integer.length > AMOUNT_MAX_INTEGER_DIGITS) {
    return { kind: 'tooLarge' };
  }
  return { kind: 'amount', value: `${integer}.${fractionDigits.padEnd(2, '0')}` };
}

function escapeMark(mark: string): string {
  return mark === '.' ? '\\.' : mark;
}

/** First group of 1 to 3 digits not starting with 0, then 3-digit groups separated by `mark`. */
function groupedDigits(text: string, mark: string, minGroups: number): string | null {
  const m = escapeMark(mark);
  const pattern = new RegExp(`^[1-9]\\d{0,2}(?:${m}\\d{3}){${minGroups},}$`);
  return pattern.test(text) ? text.split(mark).join('') : null;
}

/** R13: reads an amount typed with either decimal mark and optional thousands separators. */
export function parseAmount(text: string): ParsedAmount {
  const compact = text.replace(/\s/g, '');
  if (compact === '' || !/^[\d.,]+$/.test(compact)) {
    return { kind: 'invalid' };
  }
  const hasComma = compact.includes(',');
  const hasPoint = compact.includes('.');

  if (hasComma && hasPoint) {
    const decimalMark = compact.lastIndexOf(',') > compact.lastIndexOf('.') ? ',' : '.';
    const thousandsMark = decimalMark === ',' ? '.' : ',';
    const parts = compact.split(decimalMark);
    if (parts.length !== 2 || !/^\d{1,2}$/.test(parts[1])) {
      return { kind: 'invalid' };
    }
    const integer = groupedDigits(parts[0], thousandsMark, 1);
    return integer === null ? { kind: 'invalid' } : amountFrom(integer, parts[1]);
  }

  if (hasComma || hasPoint) {
    const mark = hasComma ? ',' : '.';
    const parts = compact.split(mark);
    if (parts.length === 2) {
      const [before, after] = parts;
      if (/^\d{1,2}$/.test(after)) {
        return amountFrom(before, after);
      }
      if (after.length === 3) {
        const integer = groupedDigits(compact, mark, 1);
        return integer === null ? { kind: 'invalid' } : amountFrom(integer, '');
      }
      return { kind: 'invalid' };
    }
    const integer = groupedDigits(compact, mark, 2);
    return integer === null ? { kind: 'invalid' } : amountFrom(integer, '');
  }

  return amountFrom(compact, '');
}

export interface OwnershipItem {
  coinId: string;
  coin: CatalogCoin;
  ownedAt: Date;
  grade: CoinGrade | null;
  // Optional (D2): an older API may not send them. Read through the web's ownershipValuesOf.
  quantity?: number;
  pricePaid?: string | null;
  currency?: OwnershipCurrency | null;
  note?: string | null;
}

export interface SetOwnershipRequest extends OwnershipPatch {
  owned: boolean; // with owned false the patch is ignored
}

export interface SetOwnershipResponse {
  coinId: string;
  owned: boolean;
  ownedAt: Date | null;
  grade: CoinGrade | null; // always null when owned is false
  // Only when owned is true.
  quantity?: number;
  pricePaid?: string | null;
  currency?: OwnershipCurrency | null;
  note?: string | null;
  removed?: OwnershipValues | null; // only when owned is false: the deleted values, null when no row existed
}

/** A deleted ownership row's values (bulk removal). */
export interface RemovedOwnership extends OwnershipValues {
  coinId: string;
}

/** Body of `PATCH /collection`: set the same owned state for many coins in one request. */
export interface BulkSetOwnershipRequest {
  coinIds: string[];
  owned: boolean;
}

/** Response of `PATCH /collection`: the de-duplicated ids, in first-seen order. */
export interface BulkSetOwnershipResponse {
  coinIds: string[];
  owned: boolean;
  removed?: RemovedOwnership[]; // only when owned is false: the deleted rows' values
}

// Grade fields in the gap view: `grade` (per slot) and `minGrade` (per response) are always
// present and nullable, like every nullable column. `needsUpgrade` (per slot) and `upgradeCount`
// (per response) are present only when the set has a `minGrade`; otherwise both keys are absent
// (not false/0), as with CatalogListItem's conditional `owned?`/`inSetsCount?`.
// In the owner's own view of a set with `circulationOnly` on, collector-only coins stay in
// `slots` marked `notCounted`, and `ownedCount`, `totalCount`, `completionPercent` and
// `upgradeCount` cover counted coins only. The API decides this; the web only reads the mark.
export interface GapSlot {
  id: string;
  position: number;
  coin: CatalogCoin;
  owned: boolean;
  grade: CoinGrade | null; // the caller's grade; null when not owned or ungraded
  needsUpgrade?: boolean; // only when the set has a minGrade: owned && !meetsMinGrade(grade, minGrade)
  // GET /sets/:id/gaps only, owned slots only. Price, currency and note are never sent here.
  quantity?: number;
  hasDetails?: boolean;
  notCounted?: true; // only on a slot that doesn't count; the key is absent otherwise
}

export interface GapViewResponse {
  setId: string;
  ownedCount: number;
  totalCount: number;
  completionPercent: number; // grades never affect the counts or completion
  minGrade: CoinGrade | null; // the set's minGrade
  upgradeCount?: number; // only when minGrade is non-null: slots with needsUpgrade === true
  circulationOnly?: boolean; // the owner's own view only (true or false)
  notCountedCount?: number; // slots with notCounted; only when circulationOnly is true (may be 0)
  shareProgress?: boolean; // the owner's own view only (true or false)
  slots: GapSlot[];
}

export interface SubmitFeedbackRequest {
  text: string;
}

export interface FeedbackResponse {
  id: string;
  userId: string;
  text: string;
  createdAt: Date;
}

// Compact coin label, SD §3.1: "{country} {denomination} ({year} {mintMark})" — drops the
// mint mark from the parenthetical when it's empty. One formatter so both apps render a
// coin's display label identically wherever it appears (catalog rows, coin detail header,
// set editor picker, gap-view slot cards).
export function formatCoinLabel(coin: CatalogCoin): string {
  return coin.mintMark
    ? `${coin.country} ${coin.denomination} (${coin.year} ${coin.mintMark})`
    : `${coin.country} ${coin.denomination} (${coin.year})`;
}

// The redesign's naming rule: one eyebrow / title / subtitle block for every place a coin
// is named (cards, rows, headings). Pure; every text input is trimmed first.
export interface CoinName {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export type CoinNameInput = Pick<CatalogCoin, 'country' | 'denomination' | 'year' | 'mintMark' | 'variety' | 'name'> & {
  isKeyDate?: boolean;
};

const COIN_NAME_VARIETY_SEPARATOR = ': ';
const COIN_NAME_SUBTITLE_SEPARATOR = ' · ';

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Whole word: bounded by the string edge or a character that is not a letter or digit.
function wholeWordPattern(part: string): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])${escapeRegExp(part)}(?![\\p{L}\\p{N}])`, 'giu');
}

function containsWholeWord(text: string, part: string): boolean {
  if (part === '') return false;
  return wholeWordPattern(part).test(text);
}

function removeWholeWord(text: string, part: string): string {
  if (part === '') return text;
  return text.replace(wholeWordPattern(part), ' ');
}

// Trims; a missing value (loosely typed callers, partial API data) counts as ''.
function cleanText(value: string | null | undefined): string {
  return (value ?? '').trim();
}

/** Splits a "Series: Design" variety into its parts; without the separator the whole variety is the design. */
export function splitCoinVariety(variety: string): { series: string; design: string } {
  const index = variety.indexOf(COIN_NAME_VARIETY_SEPARATOR);
  if (index === -1) return { series: '', design: variety };
  const left = variety.slice(0, index).trim();
  const right = variety.slice(index + COIN_NAME_VARIETY_SEPARATOR.length).trim();
  if (left === '' || right === '') return { series: '', design: left || right };
  return { series: left, design: right };
}

/**
 * Eyebrow, title and subtitle for a coin, e.g. Donetsk Oblast:
 * { eyebrow: "We Are Strong. We Are Together", title: "Donetsk Oblast", subtitle: "Ukraine · 10 Hryvnias · 2025" }.
 */
export function getCoinName(coin: CoinNameInput): CoinName {
  const country = cleanText(coin.country);
  const denomination = cleanText(coin.denomination);
  const mintMark = cleanText(coin.mintMark);
  const name = cleanText(coin.name);
  const year = String(coin.year);

  const { series, design } = splitCoinVariety(cleanText(coin.variety));
  const notation = mintMark ? `${year}-${mintMark}` : year;

  const remainder = removeWholeWord(removeWholeWord(name, country), denomination);
  const typeName = /[\p{L}\p{N}]/u.test(remainder) ? name : '';

  let title: string;
  if (coin.isKeyDate === true && series === '') {
    if (design === '') title = notation;
    else if (containsWholeWord(design, year)) title = design;
    else title = `${notation} ${design}`;
  } else if (design !== '') {
    title = design;
  } else if (typeName !== '') {
    title = typeName;
  } else {
    title = denomination;
  }

  let eyebrow = '';
  if (series !== '') eyebrow = series;
  else if (typeName !== '' && title !== typeName) eyebrow = typeName;

  const subtitleParts: string[] = [];
  if (country !== '' && !containsWholeWord(title, country)) subtitleParts.push(country);
  if (denomination !== '' && !containsWholeWord(title, denomination)) subtitleParts.push(denomination);
  if (!containsWholeWord(title, year)) subtitleParts.push(notation);

  return { eyebrow, title, subtitle: subtitleParts.join(COIN_NAME_SUBTITLE_SEPARATOR) };
}

// CSV collection import (POST /collection/import/preview and /confirm). The preview parses and
// matches an uploaded CSV in memory and writes nothing; only confirm writes: it creates Ownership
// rows, sets the grades it was sent (never clearing an existing grade), and creates the submitted
// rows as the caller's own pending coins (identity facts only, submissionSource 'import').
export const IMPORT_MAX_FILE_BYTES = 5_242_880;
export const IMPORT_MAX_ROWS = 2000;
// At most this many submissions per confirm.
export const IMPORT_MAX_SUBMISSIONS = 200;
// A user may have at most this many pending coins (checked by confirm before any write).
export const MAX_PENDING_PER_USER = 1000;

export type ImportField =
  | 'year'
  | 'country'
  | 'denomination'
  | 'mintMark'
  | 'variety'
  | 'combined'
  | 'grade'
  | 'copies'
  | 'totalPaid'
  | 'currency'
  | 'note';
export const IMPORT_FIELDS: readonly ImportField[] = [
  'year',
  'country',
  'denomination',
  'mintMark',
  'variety',
  'combined',
  'grade',
  'copies',
  'totalPaid',
  'currency',
  'note',
];
// Field -> 0-based column index. Unmapped fields are absent.
export type ImportColumnMapping = Partial<Record<ImportField, number>>;

// Country and Denomination are required, plus either Year or the combined "Coin" column.
export function isImportMappingComplete(mapping: ImportColumnMapping): boolean {
  return (
    mapping.country !== undefined &&
    mapping.denomination !== undefined &&
    (mapping.year !== undefined || mapping.combined !== undefined)
  );
}

// Where the imported list comes from (the Start page's radios, in this order). Sent as the
// preview's optional `source`; a missing or unknown value is treated as 'spreadsheet'.
export type ImportSource = 'spreadsheet' | 'openNumismat' | 'colnect' | 'ucoin';
export const IMPORT_SOURCES: readonly ImportSource[] = ['spreadsheet', 'openNumismat', 'colnect', 'ucoin'];

// Exact, case-sensitive match.
export function isImportSource(value: unknown): value is ImportSource {
  return typeof value === 'string' && (IMPORT_SOURCES as readonly string[]).includes(value);
}

export type ImportDelimiter = ',' | ';' | '\t';
export type ImportRowStatus = 'matched' | 'ambiguous' | 'unmatched' | 'invalid';
export type ImportReasonCode =
  | 'year_missing'
  | 'year_invalid'
  | 'country_missing'
  | 'denomination_missing'
  | 'country_not_recognised'
  | 'denomination_not_recognised'
  | 'mint_mark_not_recognised'
  | 'no_such_coin'
  | 'multiple_matches'
  | 'variety_not_recognised';
export type ImportErrorCode =
  | 'IMPORT_FILE_REQUIRED'
  | 'IMPORT_FILE_TOO_LARGE'
  | 'IMPORT_TOO_MANY_ROWS'
  | 'IMPORT_NOT_UTF8'
  | 'IMPORT_NOT_CSV'
  | 'IMPORT_EMPTY'
  | 'IMPORT_NO_DATA_ROWS'
  | 'IMPORT_INVALID_MAPPING'
  | 'IMPORT_UNKNOWN_COIN'
  | 'IMPORT_INVALID_GRADES'
  | 'IMPORT_TOO_MANY_PENDING'
  | 'IMPORT_INVALID_DETAILS';

export interface ImportCoinSummary {
  id: string;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  name: string;
  owned: boolean; // the user already owns it
  status: CoinStatus; // 'pending' only for the caller's own submissions
}

// Identity facts read from an unmatched row, used to prefill the "add as own coins" step.
export interface ImportParsedRow {
  country: string | null; // approved catalog country the raw cell resolves to
  countryRaw: string;
  denomination: string | null; // the one approved denomination of `country` the raw cell matches
  denominationRaw: string;
  year: number;
  mintMark: string;
  variety: string;
}

export interface ImportPreviewRow {
  line: number; // 1-based physical line where the record starts
  values: string[]; // trimmed original cells, all columns
  status: ImportRowStatus;
  reason: ImportReasonCode | null; // null iff status === 'matched'
  coin: ImportCoinSummary | null; // non-null iff status === 'matched'
  candidates: ImportCoinSummary[]; // non-empty only for 'ambiguous'
  alreadyOwned: boolean; // matched && coin.owned
  duplicateOfLine: number | null; // matched rows only: line of the first row with the same coin
  grade: CoinGrade | null; // normalised Grade cell; null when unmapped, empty or not recognised
  parsed: ImportParsedRow | null; // non-null iff status === 'unmatched'
  details?: ImportRowDetails; // present only when one of the four detail columns is mapped
}

// The copies, total paid, currency and note cells of a row; null when blank or not recognised.
export interface ImportRowDetails {
  quantity: number | null;
  pricePaid: string | null;
  currency: OwnershipCurrency | null; // null with a price = the file names none; the web applies its select
  note: string | null;
}

export interface ImportPreviewSummary {
  total: number;
  matched: number;
  alreadyOwned: number;
  duplicateInFile: number;
  ambiguous: number;
  unmatched: number;
  invalid: number;
  toImport: number;
}

export interface ImportPreviewResponse {
  headers: string[];
  delimiter: ImportDelimiter;
  mapping: ImportColumnMapping; // the mapping actually used
  rows: ImportPreviewRow[];
  summary: ImportPreviewSummary;
  warnings: ImportPreviewWarning[]; // preview-only; [] when none or when grade is unmapped
}

export type ImportWarningCode =
  | 'grade_not_recognised'
  | 'copies_not_recognised'
  | 'price_not_recognised'
  | 'currency_not_recognised'
  | 'note_too_long';

export interface ImportPreviewWarning {
  line: number; // the row's line
  code: ImportWarningCode;
  value: string; // trimmed original cell text
}

export interface ImportConfirmGrade {
  coinId: string;
  grade: CoinGrade;
}

// Detail values written by the import confirm. Absent = leave as stored; nothing is ever cleared.
export interface ImportDetailValues {
  quantity?: number;
  pricePaid?: string; // always with currency
  currency?: OwnershipCurrency;
  note?: string;
}

export interface ImportConfirmDetails extends ImportDetailValues {
  coinId: string;
}

// An unmatched row the user adds as their own pending coin (identity facts only, plus details).
export interface ImportConfirmSubmission extends ImportDetailValues {
  line: number;
  country: string;
  denomination: string;
  year: number;
  mintMark: string;
  variety: string;
  grade?: CoinGrade;
}

export interface ImportConfirmRequest {
  coinIds: string[]; // may be [] only when submissions are sent
  grades?: ImportConfirmGrade[]; // omitted or [] = no grades are written
  submissions?: ImportConfirmSubmission[]; // at most IMPORT_MAX_SUBMISSIONS; omitted or [] = none
  details?: ImportConfirmDetails[]; // one per coinId at most; omitted or [] = none
}

export type ImportSkipReason = 'already_submitted';

export interface ImportSkippedSubmission {
  line: number;
  reason: ImportSkipReason;
}

export interface ImportConfirmResponse {
  requested: number; // unique coinIds received
  created: number; // new Ownership rows for coinIds
  alreadyOwned: number; // coins (from coinIds or submissions) the user already owned
  submitted: number; // submissions now owned as the caller's pending coins
  ownedExisting: number; // submissions that matched an approved coin, now owned
  skipped: ImportSkippedSubmission[]; // submissions not added, by line
}

// CSV export (missing list, collection export)

export const CSV_BOM = '﻿';

const CSV_FORMULA_PREFIX = /^[=+\-@]/;
const CSV_NEEDS_QUOTING = /[",\r\n]/;

/** Formula-injection prefix first (`'` before a leading = + - @), then RFC 4180 quoting (", comma, CR, LF). */
export function csvCell(value: string): string {
  let cell = String(value);
  if (CSV_FORMULA_PREFIX.test(cell)) {
    cell = `'${cell}`;
  }
  if (CSV_NEEDS_QUOTING.test(cell)) {
    cell = `"${cell.replace(/"/g, '""')}"`;
  }
  return cell;
}

/** Each cell through csvCell, joined with ','. */
export function csvRow(cells: readonly string[]): string {
  return cells.map(csvCell).join(',');
}

/** CSV_BOM + lines joined with CRLF. Lines are used verbatim (headers are not escaped). No trailing CRLF. */
export function csvDocument(lines: readonly string[]): string {
  return CSV_BOM + lines.join('\r\n');
}

/** 'YYYY-MM-DD' in local time. */
export function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// No "Name" column: the import maps name/coin/title/description/item to its combined field.
export const COLLECTION_CSV_HEADER =
  'Country,Denomination,Year,Mint mark,Variety,Grade,Series,Key date,Mintage,Owned since,Quantity,Price paid,Currency,Notes';

export interface CollectionCsvItem {
  coin: Pick<CatalogCoin, 'country' | 'denomination' | 'year' | 'mintMark' | 'variety' | 'name' | 'isKeyDate' | 'mintage'>;
  grade: CoinGrade | null;
  ownedAt: Date | string; // GET /collection sends an ISO string over JSON; OwnershipItem types it as Date
  quantity?: number;
  pricePaid?: string | null;
  currency?: OwnershipCurrency | null;
  note?: string | null;
}

function compareCodeUnits(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function compareCollectionCsvItems(a: CollectionCsvItem, b: CollectionCsvItem): number {
  return (
    compareCodeUnits(a.coin.country, b.coin.country) ||
    compareDenominations(a.coin.denomination, b.coin.denomination) ||
    compareCodeUnits(a.coin.denomination, b.coin.denomination) ||
    a.coin.year - b.coin.year ||
    compareCodeUnits(a.coin.mintMark, b.coin.mintMark) ||
    compareCodeUnits(a.coin.variety, b.coin.variety)
  );
}

/** The whole collection as CSV that the CSV import reads back with no manual mapping. Pure; never mutates `items`. */
export function buildCollectionCsv(items: readonly CollectionCsvItem[]): string {
  const rows = [...items].sort(compareCollectionCsvItems).map(({ coin, grade, ownedAt, quantity, pricePaid, currency, note }) =>
    csvRow([
      coin.country,
      coin.denomination,
      String(coin.year),
      coin.mintMark,
      coin.variety,
      grade ?? '',
      coin.name,
      coin.isKeyDate ? 'yes' : 'no',
      coin.mintage === null ? '' : String(coin.mintage),
      formatLocalDate(new Date(ownedAt)),
      String(quantity ?? 1),
      pricePaid ?? '',
      pricePaid === null || pricePaid === undefined ? '' : (currency ?? ''),
      note ?? '',
    ]),
  );
  return csvDocument([COLLECTION_CSV_HEADER, ...rows]);
}

// Sign-in providers besides email/password (mirrors the api's IdentityProvider enum).
export const AUTH_PROVIDERS = ['google'] as const;
export type AuthProvider = (typeof AUTH_PROVIDERS)[number];

// GET /auth/me additions: how the account can sign in.
export interface AccountSignInMethods {
  hasPassword: boolean;
  providers: AuthProvider[];
}

// The only error codes GET /auth/google/callback puts in `/login?error=<code>`.
export const GOOGLE_SIGN_IN_ERROR_CODES = ['cancelled', 'state', 'unverified', 'failed'] as const;
export type GoogleSignInErrorCode = (typeof GOOGLE_SIGN_IN_ERROR_CODES)[number];

export const DEFAULT_RETURN_TO = '/dashboard';
export const RETURN_TO_MAX_LENGTH = 512;

// The WHATWG URL, typed here because this package compiles with no DOM and no Node types.
type UrlLike = { protocol: string; hostname: string; origin: string; pathname: string };
const UrlConstructor = (globalThis as unknown as { URL: new (input: string, base?: string) => UrlLike }).URL;

/** A fixed origin that return-to values are resolved against; `.invalid` never resolves. */
const RETURN_TO_BASE = 'https://return-to.invalid';

/**
 * The in-app path to land on after sign-in, or DEFAULT_RETURN_TO. Accepts only a string of at
 * most RETURN_TO_MAX_LENGTH characters that starts with "/", whose second character is not "/"
 * or "\", and that contains no "\", no ASCII control character (0-31, 127) and no whitespace
 * (/\s/). Percent-encoded sequences are not decoded. Then the value is resolved against a fixed
 * dummy origin, the way a browser would: it is rejected when that fails, when the origin changes or
 * when the normalised path starts with "//" (e.g. "/.//evil.com", "/..//evil.com"). An accepted
 * value is returned exactly as passed, query and hash included. Used by the API and the web app alike.
 */
export function sanitizeReturnTo(raw: unknown): string {
  if (typeof raw !== 'string' || raw.length > RETURN_TO_MAX_LENGTH || !raw.startsWith('/')) {
    return DEFAULT_RETURN_TO;
  }
  if (raw[1] === '/' || raw[1] === '\\' || raw.includes('\\')) {
    return DEFAULT_RETURN_TO;
  }
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i);
    if (code <= 31 || code === 127) {
      return DEFAULT_RETURN_TO;
    }
  }
  if (/\s/.test(raw)) {
    return DEFAULT_RETURN_TO;
  }
  let url: UrlLike;
  try {
    url = new UrlConstructor(raw, RETURN_TO_BASE);
  } catch {
    return DEFAULT_RETURN_TO;
  }
  if (url.origin !== RETURN_TO_BASE || url.pathname.startsWith('//')) {
    return DEFAULT_RETURN_TO;
  }
  return raw;
}

// ---------------------------------------------------------------------------------------------
// Data reports: a collector's report of a data issue on one catalog coin. Everything here is
// language-free (no words, no locale); the web app adds the labels and number formats.
// ---------------------------------------------------------------------------------------------

/** R2 order. */
export const DATA_REPORT_CATEGORIES = [
  'photo',
  'photo_licence',
  'mintage',
  'key_date',
  'year',
  'mint_mark',
  'specs',
  'duplicate',
  'other',
] as const;
export type DataReportCategory = (typeof DATA_REPORT_CATEGORIES)[number];
export const DATA_REPORT_STATUSES = ['open', 'fixed', 'wont_fix', 'duplicate'] as const;
export type DataReportStatus = (typeof DATA_REPORT_STATUSES)[number];
export const DATA_REPORT_STATUS_FILTERS = ['open', 'fixed', 'wont_fix', 'duplicate', 'all'] as const;
export type DataReportStatusFilter = (typeof DATA_REPORT_STATUS_FILTERS)[number];
export type DataReportCategoryFilter = DataReportCategory | 'all';
/** Categories with an R3 current value, in R2 order. */
export const DATA_REPORT_VALUE_CATEGORIES = ['mintage', 'key_date', 'year', 'mint_mark', 'specs'] as const;
/** Categories with an R4 correct-value field, in R2 order. */
export const DATA_REPORT_FIELD_CATEGORIES = ['mintage', 'key_date', 'year', 'mint_mark', 'specs', 'duplicate'] as const;
export const DATA_REPORT_LIMITS = {
  mintageMax: 10_000_000_000,
  yearMin: 1700,
  mintMarkMaxLength: 60,
  specsMaxLength: 120,
  duplicateMaxLength: 500,
  sourceUrlMaxLength: 500,
  noteMaxLength: 1000,
  replyMaxLength: 1000,
  adminListCap: 200,
  cardResolvedDays: 30,
} as const;

/** The current year plus 1 (R4), from `now` (default new Date()), local time. */
export function dataReportMaxYear(now: Date = new Date()): number {
  return now.getFullYear() + 1;
}

// The shared lib targets ES2022 without DOM or Node types, so URL is reached through globalThis
// (every runtime that loads this package, Node and the browser, has it).
/** R6 shape only (no length check): parses with `new URL`, protocol http: or https:, hostname contains a dot. Trims first. */
export function isDataReportSourceUrl(value: string): boolean {
  const text = value.trim();
  if (text === '') return false;
  let url: UrlLike;
  try {
    url = new UrlConstructor(text);
  } catch {
    return false;
  }
  return (url.protocol === 'http:' || url.protocol === 'https:') && url.hostname.includes('.');
}

export type DataReportValueSource = Pick<
  CatalogCoin,
  'mintage' | 'isKeyDate' | 'year' | 'mintMark' | 'variety' | 'diameterMm' | 'weightG' | 'thicknessMm' | 'material'
>;

/** Structured R3 value: numbers, booleans and raw text; null = not recorded / empty. */
export type DataReportValue =
  | { category: 'mintage'; mintage: number | null }
  | { category: 'key_date'; isKeyDate: boolean | null }
  | { category: 'year'; year: number | null }
  | { category: 'mint_mark'; mintMark: string | null; variety: string | null }
  | {
      category: 'specs';
      diameterMm: number | null;
      weightG: number | null;
      thicknessMm: number | null;
      material: string | null;
    };

function trimmedOrNull(value: string | null | undefined): string | null {
  const text = (value ?? '').trim();
  return text === '' ? null : text;
}

/** R5: the raw text stored as shownValue. null for a category without an R3 value, and when nothing is recorded. */
export function dataReportShownValue(category: DataReportCategory, coin: DataReportValueSource): string | null {
  switch (category) {
    case 'mintage':
      return coin.mintage === null ? null : String(coin.mintage);
    case 'key_date':
      return coin.isKeyDate ? 'yes' : 'no';
    case 'year':
      return String(coin.year);
    case 'mint_mark': {
      const parts: { mintMark?: string; variety?: string } = {};
      const mintMark = trimmedOrNull(coin.mintMark);
      const variety = trimmedOrNull(coin.variety);
      if (mintMark !== null) parts.mintMark = mintMark;
      if (variety !== null) parts.variety = variety;
      return Object.keys(parts).length === 0 ? null : JSON.stringify(parts);
    }
    case 'specs': {
      const parts: { diameterMm?: number; weightG?: number; thicknessMm?: number; material?: string } = {};
      if (coin.diameterMm !== null) parts.diameterMm = coin.diameterMm;
      if (coin.weightG !== null) parts.weightG = coin.weightG;
      if (coin.thicknessMm !== null) parts.thicknessMm = coin.thicknessMm;
      const material = trimmedOrNull(coin.material);
      if (material !== null) parts.material = material;
      return Object.keys(parts).length === 0 ? null : JSON.stringify(parts);
    }
    default:
      return null;
  }
}

function parseDigits(text: string | null): number | null {
  return text !== null && /^\d+$/.test(text) ? Number(text) : null;
}

function parseJsonObject(text: string | null): Record<string, unknown> {
  if (text === null) return {};
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function stringOrNull(value: unknown): string | null {
  return typeof value === 'string' && value !== '' ? value : null;
}

function numberOrNull(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Parses a stored shownValue back into parts. null for a category without an R3 value; for a value
 *  category always an object (all-null fields when shownValue is null or malformed). */
export function parseDataReportShownValue(
  category: DataReportCategory,
  shownValue: string | null,
): DataReportValue | null {
  switch (category) {
    case 'mintage':
      return { category, mintage: parseDigits(shownValue) };
    case 'key_date':
      return { category, isKeyDate: shownValue === 'yes' ? true : shownValue === 'no' ? false : null };
    case 'year':
      return { category, year: parseDigits(shownValue) };
    case 'mint_mark': {
      const parts = parseJsonObject(shownValue);
      return { category, mintMark: stringOrNull(parts.mintMark), variety: stringOrNull(parts.variety) };
    }
    case 'specs': {
      const parts = parseJsonObject(shownValue);
      return {
        category,
        diameterMm: numberOrNull(parts.diameterMm),
        weightG: numberOrNull(parts.weightG),
        thicknessMm: numberOrNull(parts.thicknessMm),
        material: stringOrNull(parts.material),
      };
    }
    default:
      return null;
  }
}

/** = parseDataReportShownValue(category, dataReportShownValue(category, coin)). */
export function dataReportCurrentValue(
  category: DataReportCategory,
  coin: DataReportValueSource,
): DataReportValue | null {
  return parseDataReportShownValue(category, dataReportShownValue(category, coin));
}

/** The getCoinName input of a reported coin. */
export type DataReportCoinRef = Pick<CatalogCoin, 'id' | 'country' | 'denomination' | 'year' | 'mintMark' | 'variety' | 'name'>;

export interface CreateDataReportRequest {
  category: DataReportCategory;
  suggestedValue?: string;
  sourceUrl?: string;
  note?: string;
}

export interface ResolveDataReportRequest {
  status: DataReportStatus;
  reply?: string;
}

/** The reporter's view: POST /catalog/:id/reports (201) and GET /reports/mine items. */
export interface MyDataReport {
  id: string;
  coinId: string;
  coin: DataReportCoinRef;
  category: DataReportCategory;
  suggestedValue: string | null;
  shownValue: string | null;
  sourceUrl: string | null;
  note: string | null;
  status: DataReportStatus;
  reply: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
}

export interface AdminDataReportCoin
  extends DataReportCoinRef,
    Omit<DataReportValueSource, 'year' | 'mintMark' | 'variety'> {
  /** Which image URLs are non-null; the URLs themselves are never returned. */
  photos: { obverse: boolean; reverse: boolean; combined: boolean };
  /** The coin has a submitter (a user submitted it); who it was is never returned. */
  userSubmitted: boolean;
}

export interface AdminDataReport {
  id: string;
  category: DataReportCategory;
  suggestedValue: string | null;
  shownValue: string | null;
  sourceUrl: string | null;
  note: string | null;
  status: DataReportStatus;
  reply: string | null;
  createdAt: Date;
  resolvedAt: Date | null;
  reporterEmail: string;
}

export interface AdminDataReportGroup {
  coin: AdminDataReportCoin;
  reports: AdminDataReport[];
}

export interface AdminDataReportsResponse {
  openCount: number;
  total: number;
  truncated: boolean;
  groups: AdminDataReportGroup[];
}

export interface AdminDataReportsOpenCount {
  open: number;
}

// Quick add (brief 2026-12-22_fast-coin-entry): search, coin types and adding copies.

/** Mint mark order (R10, R23): none first, then P, D, S, O, CC, W, then any other mark A to Z. */
export const MINT_MARK_ORDER: readonly string[] = ['', 'P', 'D', 'S', 'O', 'CC', 'W'];

export function compareMintMarks(a: string, b: string): number {
  const ia = MINT_MARK_ORDER.indexOf(a);
  const ib = MINT_MARK_ORDER.indexOf(b);
  if (ia !== -1 || ib !== -1) {
    if (ia === -1) return 1;
    if (ib === -1) return -1;
    return ia - ib;
  }
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Results shown at most for a search (R8, R9). */
export const QUICK_ADD_RESULT_LIMIT = 20;
/** Different coins in one addition. */
export const MAX_ADDITION_COINS = 1000;

/** A coin type (R21): country, denomination and name. */
export interface CoinTypeRef {
  country: string;
  denomination: string;
  name: string;
}

/** Stable string for a coin type, for React keys and recents. */
export function coinTypeKey(ref: CoinTypeRef): string {
  return `${ref.country}\u001f${ref.denomination}\u001f${ref.name}`;
}

/** A catalog coin with the caller's copies (0 = not owned). Pending own coins have status 'pending'. */
export type QuickAddCoin = CatalogCoin & { quantity: number };

export interface QuickAddSearchResponse {
  total: number; // coins matching every part of the text
  items: QuickAddCoin[]; // the first QUICK_ADD_RESULT_LIMIT, in R10 order
  year: number | null; // the one year typed; null with none or two or more
  sameYear: QuickAddCoin[]; // total 1: other coins of `year` (R8 "More from"); total 0: coins of `year` (R9); else []
}

export interface QuickAddCoinType extends CoinTypeRef {
  key: string; // coinTypeKey(...)
  ownedCount: number; // different approved coins of the type the caller owns (not copies)
  totalCount: number; // approved coins of the type
  byDesign: boolean; // every coin of the type has a variety (R22)
}

export interface QuickAddTypesResponse {
  recent: QuickAddCoinType[]; // at most 3, newest "owned since" first (R17)
  types: QuickAddCoinType[]; // every type with an approved coin, by name A to Z, then country, denomination
}

export interface QuickAddTypeCoinsResponse {
  type: QuickAddCoinType;
  coins: QuickAddCoin[]; // every approved coin of the type: year, then variety A to Z, then compareMintMarks
}

export interface CollectionAdditionItemRequest {
  coinId: string;
  copies: number; // 1..MAX_COPIES
}

export interface CollectionAdditionRequest {
  id: string; // client-generated UUID v4: the retry identity (R26)
  items: CollectionAdditionItemRequest[]; // 1..MAX_ADDITION_COINS, each coinId once
}

/** `quantity` is the copies owned now. */
export interface CollectionAdditionResultItem extends OwnershipValues {
  coinId: string;
  added: number; // copies this addition added
  wasOwned: boolean; // owned before this addition (R15, R29)
  ownedAt: Date;
}

export interface CollectionAdditionResponse {
  id: string;
  replayed: boolean; // true when this id was already saved: nothing was added this time
  items: CollectionAdditionResultItem[]; // in request order
}

export interface UndoCollectionAdditionRequest {
  removeDetails?: boolean; // default false
}

export interface UndoCollectionAdditionResponse {
  id: string;
  items: { coinId: string; owned: boolean; quantity: number }[]; // quantity 0 when not owned
}
