import {
  OWNERSHIP_CURRENCIES,
  compareDenominations,
  getCoinName,
  type CatalogCoin,
  type OwnershipCurrency,
  type OwnershipItem,
} from '@coin-collector/shared';

// Pure view logic for /collection: search, country chips, year range, Spares, totals, grouping,
// which subgroups start open, and keeping coins removed this session on screen. No React.

export interface CollectionViewFilters {
  query: string;
  country: string | null;
  yearFrom: string;
  yearTo: string;
  sparesOnly: boolean; // only coins with more than one copy
}

export const EMPTY_COLLECTION_FILTERS: CollectionViewFilters = {
  query: '',
  country: null,
  yearFrom: '',
  yearTo: '',
  sparesOnly: false,
};

export type CollectionLayout = 'cards' | 'rows';

/** With no filter active, this many subgroups (in page order) start open. */
export const DEFAULT_OPEN_SUBGROUPS = 3;

export type CollectionSubgroupKind = 'series' | 'denomination';

export interface CollectionSubgroup {
  key: string;
  name: string;
  kind: CollectionSubgroupKind;
  items: OwnershipItem[];
}

export interface CollectionCountryGroup {
  country: string;
  count: number;
  subgroups: CollectionSubgroup[];
}

export interface CountryChip {
  country: string;
  count: number;
}

export interface CountryChips {
  allCount: number;
  chips: CountryChip[];
}

const YEAR_MAX_DIGITS = 4;

/** Digits only, at most 4: '19a0' -> '190', '20255' -> '2025'. */
export function sanitizeYearInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, YEAR_MAX_DIGITS);
}

export function hasActiveFilters(filters: CollectionViewFilters): boolean {
  return (
    filters.query.trim() !== '' ||
    filters.country !== null ||
    filters.yearFrom !== '' ||
    filters.yearTo !== '' ||
    filters.sparesOnly
  );
}

const LINK_YEAR_PATTERN = /^\d{4}$/;
const LINK_FILTER_PARAMS: readonly string[] = ['country', 'yearFrom', 'yearTo'];

/**
 * Filters from ?country=, ?yearFrom= and ?yearTo= (links from the stats page). The country must be
 * in `countries` exactly and a year must be exactly four digits. Each parameter is judged on its
 * own; a bad value is ignored, not repaired.
 */
export function filtersFromSearch(search: string, countries: readonly string[]): CollectionViewFilters {
  const params = new URLSearchParams(search);
  const country = params.get('country');
  const year = (key: 'yearFrom' | 'yearTo'): string => {
    const value = params.get(key) ?? '';
    return LINK_YEAR_PATTERN.test(value) ? value : '';
  };
  return {
    ...EMPTY_COLLECTION_FILTERS,
    country: country !== null && countries.includes(country) ? country : null,
    yearFrom: year('yearFrom'),
    yearTo: year('yearTo'),
  };
}

/** `search` without those three parameters ('' when nothing is left). The rest keeps its exact text. */
export function stripFilterParams(search: string): string {
  const kept = search
    .replace(/^\?/, '')
    .split('&')
    .filter((part) => part !== '' && ![...new URLSearchParams(part).keys()].some((key) => LINK_FILTER_PARAMS.includes(key)));
  return kept.length === 0 ? '' : `?${kept.join('&')}`;
}

/** More than one copy. A missing quantity (older API) is one copy. */
export function isSpare(item: OwnershipItem): boolean {
  return (item.quantity ?? 1) > 1;
}

function subgroupOf(coin: CatalogCoin): { name: string; kind: CollectionSubgroupKind } {
  const { eyebrow, title } = getCoinName(coin);
  if (eyebrow !== '') return { name: eyebrow, kind: 'series' };
  // A plain coin titled by its type name ("Lincoln Wheat Cent") groups with the key dates
  // whose eyebrow is that same type name.
  if (title !== '' && title === (coin.name ?? '').trim()) return { name: title, kind: 'series' };
  return { name: (coin.denomination ?? '').trim(), kind: 'denomination' };
}

/** The series (eyebrow), else the type name when it is the title, else the denomination. */
export function getSubgroupName(coin: CatalogCoin): string {
  return subgroupOf(coin).name;
}

export function getSubgroupKind(coin: CatalogCoin): CollectionSubgroupKind {
  return subgroupOf(coin).kind;
}

/** Case-insensitive substring match on title, series, denomination and subgroup name. */
export function matchesCollectionSearch(coin: CatalogCoin, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle === '') return true;
  const { eyebrow, title } = getCoinName(coin);
  const haystack = [title, eyebrow, coin.denomination, getSubgroupName(coin)].join(' ').toLowerCase();
  return haystack.includes(needle);
}

function matchesFilters(item: OwnershipItem, filters: CollectionViewFilters): boolean {
  const { coin } = item;
  if (filters.sparesOnly && !isSpare(item)) return false;
  if (filters.country !== null && coin.country !== filters.country) return false;
  if (filters.yearFrom !== '' && coin.year < parseInt(filters.yearFrom, 10)) return false;
  if (filters.yearTo !== '' && coin.year > parseInt(filters.yearTo, 10)) return false;
  return matchesCollectionSearch(coin, filters.query);
}

/** Search, country, inclusive year range and Spares. Keeps the input order; never mutates. */
export function filterCollection(
  items: readonly OwnershipItem[],
  filters: CollectionViewFilters,
): OwnershipItem[] {
  return items.filter((item) => matchesFilters(item, filters));
}

/** The spares matching every other filter (sparesOnly itself is ignored). */
export function getSparesCount(items: readonly OwnershipItem[], filters: CollectionViewFilters): number {
  const others: CollectionViewFilters = { ...filters, sparesOnly: false };
  return items.filter((item) => isSpare(item) && matchesFilters(item, others)).length;
}

export interface CollectionTotals {
  copies: number | null; // null when every coin has 1 copy
  paid: { currency: OwnershipCurrency; amount: string }[];
}

/** '1450.50' -> 145050. Prices on the wire always have 2 decimals. */
function priceToCents(price: string): number {
  const [whole, fraction = ''] = price.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}

function centsToAmount(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

/**
 * The totals line: all copies (null when every coin has one), and the total paid per currency,
 * summed in whole cents, ordered by number of priced coins, then by the currency list.
 * Pass the owned items only.
 */
export function getCollectionTotals(items: readonly OwnershipItem[]): CollectionTotals {
  let copies = 0;
  let anySpare = false;
  const byCurrency = new Map<OwnershipCurrency, { cents: number; coins: number }>();
  for (const item of items) {
    const quantity = item.quantity ?? 1;
    copies += quantity;
    if (quantity > 1) anySpare = true;
    const { pricePaid, currency } = item;
    if (pricePaid === null || pricePaid === undefined || currency === null || currency === undefined) continue;
    const entry = byCurrency.get(currency) ?? { cents: 0, coins: 0 };
    entry.cents += priceToCents(pricePaid);
    entry.coins += 1;
    byCurrency.set(currency, entry);
  }
  const paid = [...byCurrency.entries()]
    .sort(
      ([a, x], [b, y]) =>
        y.coins - x.coins || OWNERSHIP_CURRENCIES.indexOf(a) - OWNERSHIP_CURRENCIES.indexOf(b),
    )
    .map(([currency, { cents }]) => ({ currency, amount: centsToAmount(cents) }));
  return { copies: anySpare ? copies : null, paid };
}

function compareText(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/**
 * One chip per country in `items` (sorted), each counting the items that match every filter
 * except the country; `allCount` is the same count across all countries.
 */
export function getCountryChips(items: readonly OwnershipItem[], filters: CollectionViewFilters): CountryChips {
  const withoutCountry: CollectionViewFilters = { ...filters, country: null };
  const counts = new Map<string, number>();
  let allCount = 0;
  for (const item of items) {
    const country = item.coin.country;
    const matches = matchesFilters(item, withoutCountry);
    counts.set(country, (counts.get(country) ?? 0) + (matches ? 1 : 0));
    if (matches) allCount += 1;
  }
  const chips = [...counts.entries()]
    .map(([country, count]) => ({ country, count }))
    .sort((a, b) => compareText(a.country, b.country));
  return { allCount, chips };
}

function compareItems(a: OwnershipItem, b: OwnershipItem): number {
  const year = a.coin.year - b.coin.year;
  if (year !== 0) return year;
  const mint = compareText(a.coin.mintMark ?? '', b.coin.mintMark ?? '');
  if (mint !== 0) return mint;
  const title = compareText(getCoinName(a.coin).title, getCoinName(b.coin).title);
  if (title !== 0) return title;
  if (a.coinId < b.coinId) return -1;
  if (a.coinId > b.coinId) return 1;
  return 0;
}

function compareSubgroups(a: CollectionSubgroup, b: CollectionSubgroup): number {
  if (a.kind !== b.kind) return a.kind === 'series' ? -1 : 1;
  return a.kind === 'series' ? compareText(a.name, b.name) : compareDenominations(a.name, b.name);
}

/**
 * Country sections (sorted), each with series subgroups (by name) then denomination subgroups
 * (by value). Coins sort by year, mint mark, title, id: never by ownedAt, so a card never moves.
 */
export function groupCollection(items: readonly OwnershipItem[]): CollectionCountryGroup[] {
  const byCountry = new Map<string, Map<string, CollectionSubgroup>>();
  for (const item of items) {
    const country = item.coin.country;
    const { name, kind } = subgroupOf(item.coin);
    let subgroups = byCountry.get(country);
    if (!subgroups) {
      subgroups = new Map();
      byCountry.set(country, subgroups);
    }
    const key = `${country}|${name}`;
    let subgroup = subgroups.get(key);
    if (!subgroup) {
      subgroup = { key, name, kind, items: [] };
      subgroups.set(key, subgroup);
    }
    subgroup.items.push(item);
  }

  return [...byCountry.entries()]
    .sort(([a], [b]) => compareText(a, b))
    .map(([country, subgroupMap]) => {
      const subgroups = [...subgroupMap.values()].sort(compareSubgroups);
      for (const subgroup of subgroups) subgroup.items.sort(compareItems);
      const count = subgroups.reduce((sum, subgroup) => sum + subgroup.items.length, 0);
      return { country, count, subgroups };
    });
}

/** `items` plus the removed items it no longer holds (the `items` copy wins). Same array when nothing is added. */
export function mergeSessionRemoved(
  items: readonly OwnershipItem[],
  removed: readonly OwnershipItem[],
): OwnershipItem[] {
  const present = new Set(items.map((item) => item.coinId));
  const extra = removed.filter((item) => !present.has(item.coinId));
  if (extra.length === 0) return items as OwnershipItem[];
  return [...items, ...extra];
}

/** A manual toggle wins; otherwise everything is open while filtering, else the first 3 on the page. */
export function isSubgroupOpen(
  index: number,
  key: string,
  filtersActive: boolean,
  overrides: Readonly<Record<string, boolean>>,
): boolean {
  return overrides[key] ?? (filtersActive || index < DEFAULT_OPEN_SUBGROUPS);
}
