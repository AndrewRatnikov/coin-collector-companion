import {
  COIN_GRADES,
  OWNERSHIP_CURRENCIES,
  getCoinName,
  meetsMinGrade,
  type CatalogCoin,
  type CoinGrade,
  type OwnershipCurrency,
  type OwnershipItem,
  type SetMembership,
} from '@coin-collector/shared';
import { countedCoinIds } from '@/lib/not-counted';

// Every statistic of /dashboard/stats. Pure: no React, no copy, no locale, and `now` is always a
// parameter. A "day" is a Date at local midnight; everything uses local getters, never UTC ones.

export const SMALL_COLLECTION_LIMIT = 10;
export const BIG_DAY_MIN = 20;
export const MIN_DAYS_FOR_AVERAGE = 28;
export const STATS_SECTIONS = ['progress', 'countries', 'metals', 'grades', 'spending'] as const;
export type StatsSection = (typeof STATS_SECTIONS)[number];

const DAY_MS = 86_400_000;

function compareNames(a: string, b: string): number {
  return a.localeCompare(b, 'en');
}

/** Missing, unknown, or 'spending' without prices -> 'progress'. */
export function parseStatsSection(value: string | null, hasPrices: boolean): StatsSection {
  const section = STATS_SECTIONS.find((known) => known === value);
  if (!section || (section === 'spending' && !hasPrices)) return 'progress';
  return section;
}

/** The search string with `section` set and every other parameter kept, starting with '?'. */
export function buildStatsSectionSearch(search: string, section: StatsSection): string {
  const params = new URLSearchParams(search);
  params.set('section', section);
  return `?${params.toString()}`;
}

// ---------- days ----------

function startOfDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

/** Local calendar day of ownedAt (local midnight); a day after `now`'s day becomes that day. */
export function coinDay(item: OwnershipItem, now: Date): Date {
  // GET /collection sends ownedAt as an ISO string, although the type says Date.
  const day = startOfDay(new Date(item.ownedAt));
  const today = startOfDay(now);
  return day.getTime() > today.getTime() ? today : day;
}

/** Whole calendar days from `from` to `to`, from the calendar parts so daylight saving can't shift it. */
function daysBetween(from: Date, to: Date): number {
  const utc = (date: Date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.round((utc(to) - utc(from)) / DAY_MS);
}

function monthIndex(date: Date): number {
  return date.getFullYear() * 12 + date.getMonth();
}

function daysOf(items: readonly OwnershipItem[], now: Date): Date[] {
  return items.map((item) => coinDay(item, now)).sort((a, b) => a.getTime() - b.getTime());
}

/** True when the sorted days fall in at least two calendar months (R16). */
function spansTwoMonths(sortedDays: readonly Date[]): boolean {
  const last = sortedDays.at(-1);
  return last !== undefined && monthIndex(sortedDays[0]) !== monthIndex(last);
}

/** Days with BIG_DAY_MIN or more coins, earliest first. */
function getBigDays(sortedDays: readonly Date[]): DayCount[] {
  const counts = new Map<number, DayCount>();
  for (const date of sortedDays) {
    const entry = counts.get(date.getTime());
    if (entry) entry.count += 1;
    else counts.set(date.getTime(), { date, count: 1 });
  }
  return [...counts.values()].filter((day) => day.count >= BIG_DAY_MIN);
}

/** The entry with the highest value; ties go to the latest entry. */
function maxLatest<T>(entries: readonly T[], valueOf: (entry: T) => number): T | null {
  let best: T | null = null;
  for (const entry of entries) {
    if (best === null || valueOf(entry) >= valueOf(best)) best = entry;
  }
  return best;
}

// ---------- headline (R7, R8) ----------

export interface CurrencyTotal {
  currency: OwnershipCurrency;
  coins: number;
  cents: number;
}

export interface Headline {
  coins: number;
  addedThisYear: number;
  weightG: number | null; // null when no coin has a weight (0 and null are "no weight")
  coinsWithoutWeight: number;
  paid: CurrencyTotal[]; // most priced coins first, ties by OWNERSHIP_CURRENCIES; [] without prices
}

/** '1450.50' -> 145050, without floating point drift. */
export function priceToCents(price: string): number {
  const [whole, fraction = ''] = price.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0').slice(0, 2));
}

/** 145050 -> '1450.50', the form formatMoney takes. */
export function centsToPrice(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

function paidOf(item: OwnershipItem): { currency: OwnershipCurrency; cents: number } | null {
  if (item.pricePaid == null || item.currency == null) return null;
  return { currency: item.currency, cents: priceToCents(item.pricePaid) };
}

export function getHeadline(items: readonly OwnershipItem[], now: Date): Headline {
  let addedThisYear = 0;
  let weightG = 0;
  let coinsWithoutWeight = 0;
  const totals = new Map<OwnershipCurrency, CurrencyTotal>();

  for (const item of items) {
    if (coinDay(item, now).getFullYear() === now.getFullYear()) addedThisYear += 1;

    if (item.coin.weightG) weightG += item.coin.weightG * (item.quantity ?? 1);
    else coinsWithoutWeight += 1;

    const paid = paidOf(item);
    if (paid) {
      const total = totals.get(paid.currency) ?? { currency: paid.currency, coins: 0, cents: 0 };
      total.coins += 1;
      total.cents += paid.cents;
      totals.set(paid.currency, total);
    }
  }

  return {
    coins: items.length,
    addedThisYear,
    weightG: coinsWithoutWeight === items.length ? null : weightG,
    coinsWithoutWeight,
    paid: [...totals.values()].sort(
      (a, b) =>
        b.coins - a.coins ||
        OWNERSHIP_CURRENCIES.indexOf(a.currency) - OWNERSHIP_CURRENCIES.indexOf(b.currency),
    ),
  };
}

// ---------- periods (R13) ----------

export type PeriodUnit = 'month' | 'quarter' | 'year';

export interface StatsPeriod {
  unit: PeriodUnit;
  year: number;
  index: number; // month 0-11, quarter 1-4, year 0
  key: string; // '2026-09', '2026-Q3', '2026'
}

const MAX_MONTH_COLUMNS = 12;
const MAX_QUARTER_MONTHS = 36;

function periodOf(date: Date, unit: PeriodUnit): StatsPeriod {
  const year = date.getFullYear();
  const month = date.getMonth();
  if (unit === 'month') {
    return { unit, year, index: month, key: `${year}-${String(month + 1).padStart(2, '0')}` };
  }
  if (unit === 'quarter') {
    const quarter = Math.floor(month / 3) + 1;
    return { unit, year, index: quarter, key: `${year}-Q${quarter}` };
  }
  return { unit, year, index: 0, key: String(year) };
}

/** Every period from the one of `first` to the current one, empty ones included. */
export function buildPeriods(first: Date, now: Date): StatsPeriod[] {
  const start = monthIndex(first);
  const end = monthIndex(now);
  const months = end - start + 1;
  let unit: PeriodUnit = 'year';
  if (months <= MAX_MONTH_COLUMNS) unit = 'month';
  else if (months <= MAX_QUARTER_MONTHS) unit = 'quarter';

  const periods: StatsPeriod[] = [];
  for (let index = start; index <= end; index += 1) {
    const period = periodOf(new Date(Math.floor(index / 12), index % 12, 1), unit);
    if (periods.at(-1)?.key !== period.key) periods.push(period);
  }
  return periods;
}

// ---------- progress (R14 to R17) ----------

export interface ProgressPoint {
  period: StatsPeriod;
  added: number;
  total: number;
}

export interface DayCount {
  date: Date;
  count: number;
}

export interface CollectionProgress {
  count: number;
  points: ProgressPoint[] | null; // null = no chart (R16)
  biggest: ProgressPoint | null; // most added, ties to the latest; null without a chart
  single: { kind: 'day' | 'month'; date: Date } | null; // set only without a chart
  bigDay: DayCount | null; // biggest day of 20+, ties to the latest; null without a chart
}

function buildPoints(sortedDays: readonly Date[], now: Date): ProgressPoint[] {
  const periods = buildPeriods(sortedDays[0], now);
  const unit = periods[0].unit;
  const added = new Map<string, number>();
  for (const day of sortedDays) {
    const { key } = periodOf(day, unit);
    added.set(key, (added.get(key) ?? 0) + 1);
  }
  let total = 0;
  return periods.map((period) => {
    const count = added.get(period.key) ?? 0;
    total += count;
    return { period, added: count, total };
  });
}

export function getCollectionProgress(
  items: readonly OwnershipItem[],
  now: Date,
): CollectionProgress {
  const days = daysOf(items, now);
  const count = items.length;

  if (!spansTwoMonths(days)) {
    const first = days[0];
    const oneDay = first !== undefined && days.at(-1)?.getTime() === first.getTime();
    return {
      count,
      points: null,
      biggest: null,
      single: first ? { kind: oneDay ? 'day' : 'month', date: first } : null,
      bigDay: null,
    };
  }

  const points = buildPoints(days, now);
  return {
    count,
    points,
    biggest: maxLatest(points, (point) => point.added),
    single: null,
    bigDay: maxLatest(getBigDays(days), (day) => day.count),
  };
}

// ---------- set progress (R18 to R20) ----------

export const MILESTONES = [25, 50, 75, 100] as const;

export interface SetProgressPoint extends ProgressPoint {
  percent: number; // Math.round(total / set total * 100)
  milestone: boolean; // at least one milestone was reached in this period
}

export interface SetMilestone {
  percent: (typeof MILESTONES)[number];
  date: Date | null;
}

export interface SetProgressStats {
  id: string;
  name: string;
  owned: number;
  total: number;
  percent: number;
  points: SetProgressPoint[] | null; // null = no chart (the set's owned coins share one month, or none)
  milestones: SetMilestone[]; // always four, ascending; exact share, not rounded
}

/** Sets with at least one coin that counts, in the given order (the page sorts by localized name). */
export function getPickableSets(sets: readonly SetMembership[]): SetMembership[] {
  return sets.filter((set) => countedCoinIds(set).length > 0);
}

export function getSetProgress(
  items: readonly OwnershipItem[],
  set: SetMembership,
  now: Date,
): SetProgressStats {
  const coinIds = new Set(countedCoinIds(set));
  const total = coinIds.size;
  const days = daysOf(
    items.filter((item) => coinIds.has(item.coinId)),
    now,
  );
  const percentOf = (owned: number) => (total === 0 ? 0 : Math.round((owned / total) * 100));

  // A milestone is reached with the nth owned coin, n being the first count with that exact share.
  const milestones = MILESTONES.map((percent): SetMilestone => {
    const needed = Math.max(1, Math.ceil((percent * total) / 100));
    return { percent, date: days[needed - 1] ?? null };
  });

  let points: SetProgressPoint[] | null = null;
  if (spansTwoMonths(days)) {
    points = buildPoints(days, now).map((point) => ({
      ...point,
      percent: percentOf(point.total),
      milestone: milestones.some(
        ({ date }) => date !== null && periodOf(date, point.period.unit).key === point.period.key,
      ),
    }));
  }

  return {
    id: set.id,
    name: set.name,
    owned: days.length,
    total,
    percent: percentOf(days.length),
    points,
    milestones,
  };
}

// ---------- recent activity (R22, R23) ----------

export interface RecentActivity {
  thisMonth: number;
  thisYear: number;
  perWeek: number | null; // unrounded; null when hidden
  bigDays: DayCount[]; // days left out of the average; [] when perWeek is null
}

export function getRecentActivity(items: readonly OwnershipItem[], now: Date): RecentActivity {
  const days = daysOf(items, now);
  const thisMonth = days.filter((day) => monthIndex(day) === monthIndex(now)).length;
  const thisYear = days.filter((day) => day.getFullYear() === now.getFullYear()).length;

  const bigDays = getBigDays(days);
  const counted = days.length - bigDays.reduce((sum, day) => sum + day.count, 0);
  const age = days.length > 0 ? daysBetween(days[0], now) : 0;
  if (age < MIN_DAYS_FOR_AVERAGE || counted === 0) {
    return { thisMonth, thisYear, perWeek: null, bigDays: [] };
  }
  return { thisMonth, thisYear, perWeek: counted / ((age + 1) / 7), bigDays };
}

/** Latest ownedAt first (the instant, not the day); ties by year, name, id. */
export function getLastCoins(items: readonly OwnershipItem[], limit = 5): OwnershipItem[] {
  return [...items]
    .sort(
      (a, b) =>
        new Date(b.ownedAt).getTime() - new Date(a.ownedAt).getTime() ||
        a.coin.year - b.coin.year ||
        compareNames(coinShortName(a.coin), coinShortName(b.coin)) ||
        compareNames(a.coinId, b.coinId),
    )
    .slice(0, limit);
}

/** '1926-S' / '1944' */
export function coinNotation(coin: CatalogCoin): string {
  const mintMark = coin.mintMark.trim();
  return mintMark ? `${coin.year}-${mintMark}` : String(coin.year);
}

/** The coin's title; a key date titled only by its notation gets its type name, else the denomination. */
export function coinShortName(coin: CatalogCoin): string {
  const { title, eyebrow } = getCoinName(coin);
  return title === coinNotation(coin) ? eyebrow || coin.denomination : title;
}

/** '1914-D Lincoln Wheat Cent'; a name that already has the notation stays as it is. */
export function coinFullName(coin: CatalogCoin): string {
  const notation = coinNotation(coin);
  const name = coinShortName(coin);
  return name.split(/[\s(),:;]+/).includes(notation) ? name : `${notation} ${name}`;
}

// ---------- breakdowns (R24 to R30) ----------

export interface CountRow {
  name: string;
  count: number;
}

export interface Limited<T> {
  rows: T[];
  other: { items: number; total: number } | null;
}

/** The first `max` rows; the rest as `other`, unless the rest is one row, which is kept. */
export function limitRows<T>(
  rows: readonly T[],
  max: number,
  valueOf: (row: T) => number,
): Limited<T> {
  if (rows.length <= max + 1) return { rows: [...rows], other: null };
  const rest = rows.slice(max);
  return {
    rows: rows.slice(0, max),
    other: { items: rest.length, total: rest.reduce((sum, row) => sum + valueOf(row), 0) },
  };
}

export const TOP_COUNTRIES = 5;
export const TOP_METALS = 6;
export const TOP_DENOMINATIONS = 8;

function compareCountRows(a: CountRow, b: CountRow): number {
  return b.count - a.count || compareNames(a.name, b.name);
}

/** How often each name occurs, most frequent first, then by name. */
function countNames(names: readonly string[]): CountRow[] {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => ({ name, count })).sort(compareCountRows);
}

export function countCountries(items: readonly OwnershipItem[]): CountRow[] {
  return countNames(items.map((item) => item.coin.country));
}

export function countDenominations(items: readonly OwnershipItem[], country: string): CountRow[] {
  return countNames(
    items.filter((item) => item.coin.country === country).map((item) => item.coin.denomination),
  );
}

/** 'Bronze (95% copper, 5% zinc)' -> 'Bronze'; null when nothing is left. */
export function normalizeMetal(material: string | null): string | null {
  const metal = (material ?? '').split('(')[0].replace(/\s+/g, ' ').trim();
  return metal === '' ? null : metal;
}

/** Coins per metal. Values that differ only in case are one metal, in its most frequent spelling. */
export function countMetals(items: readonly OwnershipItem[]): {
  rows: CountRow[];
  without: number;
} {
  const spellings = new Map<string, string[]>();
  let without = 0;
  for (const item of items) {
    const metal = normalizeMetal(item.coin.material);
    if (metal === null) {
      without += 1;
      continue;
    }
    const key = metal.toLowerCase();
    const seen = spellings.get(key);
    if (seen) seen.push(metal);
    else spellings.set(key, [metal]);
  }
  const rows = [...spellings.values()]
    .map((seen) => ({ name: countNames(seen)[0].name, count: seen.length }))
    .sort(compareCountRows);
  return { rows, without };
}

export const MAX_DECADE_COLUMNS = 14;

export interface DecadeColumn {
  kind: 'decade' | 'before';
  year: number; // the decade's first year, or N for "Before N"
  count: number;
  key: string; // '1940' or 'before-1890'
  href: string;
}

export interface DecadeStats {
  columns: DecadeColumn[];
  top: { decade: number; count: number };
}

/** Collection reads only four-digit years from its link. */
function linkYear(year: number): string {
  return String(year).padStart(4, '0');
}

/** Coins per decade of issue, earliest to latest, empty decades included. `items` is never empty. */
export function getDecades(items: readonly OwnershipItem[]): DecadeStats {
  const counts = new Map<number, number>();
  for (const item of items) {
    const decade = Math.floor(item.coin.year / 10) * 10;
    counts.set(decade, (counts.get(decade) ?? 0) + 1);
  }
  const decades = [...counts.keys()].sort((a, b) => a - b);
  const first = decades[0];
  const last = decades[decades.length - 1];

  let top = { decade: first, count: 0 };
  for (const decade of decades) {
    const count = counts.get(decade) ?? 0;
    if (count > top.count) top = { decade, count };
  }

  const columns: DecadeColumn[] = [];
  let start = first;
  if ((last - first) / 10 + 1 > MAX_DECADE_COLUMNS) {
    start = last - (MAX_DECADE_COLUMNS - 2) * 10;
    const count = decades
      .filter((decade) => decade < start)
      .reduce((sum, decade) => sum + (counts.get(decade) ?? 0), 0);
    columns.push({
      kind: 'before',
      year: start,
      count,
      key: `before-${start}`,
      href: `/collection?yearTo=${linkYear(start - 1)}`,
    });
  }
  for (let decade = start; decade <= last; decade += 10) {
    columns.push({
      kind: 'decade',
      year: decade,
      count: counts.get(decade) ?? 0,
      key: String(decade),
      href: `/collection?yearFrom=${linkYear(decade)}&yearTo=${linkYear(decade + 9)}`,
    });
  }
  return { columns, top };
}

export function countryHref(country: string): string {
  return `/collection?country=${encodeURIComponent(country)}`;
}

// ---------- grades (R31, R32) ----------

export interface GradeStats {
  rows: { grade: CoinGrade; count: number }[]; // always seven, COIN_GRADES order
  ungraded: number;
  graded: number;
  total: number;
  top: CoinGrade | null; // ties to the better grade; null when none is graded
  belowMin: number;
  belowMinHasUngraded: boolean;
}

export function getGradeStats(
  items: readonly OwnershipItem[],
  sets: readonly SetMembership[],
): GradeStats {
  const rows = COIN_GRADES.map((grade) => ({
    grade,
    count: items.filter((item) => item.grade === grade).length,
  }));
  const graded = rows.reduce((sum, row) => sum + row.count, 0);

  const byId = new Map(items.map((item) => [item.coinId, item]));
  const below = new Map<string, OwnershipItem>();
  for (const set of sets) {
    for (const coinId of countedCoinIds(set)) {
      const item = byId.get(coinId);
      if (item && !meetsMinGrade(item.grade, set.minGrade)) below.set(coinId, item);
    }
  }

  return {
    rows,
    ungraded: items.length - graded,
    graded,
    total: items.length,
    // Worst to best, so the latest of a tie is the better grade.
    top: graded === 0 ? null : (maxLatest(rows, (row) => row.count)?.grade ?? null),
    belowMin: below.size,
    belowMinHasUngraded: [...below.values()].some((item) => item.grade === null),
  };
}

// ---------- spending (R34 to R37) ----------

export const TOP_SPENDING_SETS = 10;

export interface SpendingPoint {
  period: StatsPeriod;
  cents: number;
}

export interface SpendingStats {
  currency: OwnershipCurrency;
  coins: number;
  totalCents: number;
  averageCents: number; // Math.round
  mostExpensive: OwnershipItem; // ties: the latest ownedAt
  points: SpendingPoint[] | null; // whole-collection periods (R13); null when one calendar month
  highest: SpendingPoint | null; // ties to the latest; null without points
  byCountry: Limited<{ name: string; cents: number }>; // top 5
  bySet: { rows: { id: string; name: string; cents: number }[]; more: number } | null;
}

function compareAmountRows(
  a: { name: string; cents: number },
  b: { name: string; cents: number },
): number {
  return b.cents - a.cents || compareNames(a.name, b.name);
}

/** `currency` must be one of getHeadline(...).paid. */
export function getSpending(
  items: readonly OwnershipItem[],
  sets: readonly SetMembership[],
  currency: OwnershipCurrency,
  now: Date,
): SpendingStats {
  const priced = items.flatMap((item) => {
    const paid = paidOf(item);
    return paid?.currency === currency ? [{ item, cents: paid.cents }] : [];
  });
  const totalCents = priced.reduce((sum, { cents }) => sum + cents, 0);

  const mostExpensive = priced.reduce((best, entry) => {
    const difference =
      entry.cents - best.cents ||
      new Date(entry.item.ownedAt).getTime() - new Date(best.item.ownedAt).getTime();
    return difference > 0 ? entry : best;
  }).item;

  let points: SpendingPoint[] | null = null;
  if (
    spansTwoMonths(
      daysOf(
        priced.map(({ item }) => item),
        now,
      ),
    )
  ) {
    const periods = buildPeriods(daysOf(items, now)[0], now);
    const centsByPeriod = new Map<string, number>();
    for (const { item, cents } of priced) {
      const { key } = periodOf(coinDay(item, now), periods[0].unit);
      centsByPeriod.set(key, (centsByPeriod.get(key) ?? 0) + cents);
    }
    points = periods.map((period) => ({ period, cents: centsByPeriod.get(period.key) ?? 0 }));
  }

  const countryCents = new Map<string, number>();
  for (const { item, cents } of priced) {
    const { country } = item.coin;
    countryCents.set(country, (countryCents.get(country) ?? 0) + cents);
  }
  const countries = [...countryCents]
    .map(([name, cents]) => ({ name, cents }))
    .sort(compareAmountRows);

  const centsByCoin = new Map(priced.map(({ item, cents }) => [item.coinId, cents]));
  // Money spent on a set covers every coin in it, also the ones its progress doesn't count.
  const setRows = sets
    .flatMap(({ id, name, coinIds }) => {
      const amounts = [...new Set(coinIds)].flatMap((coinId) => centsByCoin.get(coinId) ?? []);
      if (amounts.length === 0) return [];
      return [{ id, name, cents: amounts.reduce((sum, cents) => sum + cents, 0) }];
    })
    .sort(compareAmountRows);

  return {
    currency,
    coins: priced.length,
    totalCents,
    averageCents: Math.round(totalCents / priced.length),
    mostExpensive,
    points,
    highest: points && maxLatest(points, (point) => point.cents),
    byCountry: limitRows(countries, TOP_COUNTRIES, (row) => row.cents),
    bySet:
      setRows.length === 0
        ? null
        : {
            rows: setRows.slice(0, TOP_SPENDING_SETS),
            more: Math.max(0, setRows.length - TOP_SPENDING_SETS),
          },
  };
}

// ---------- small state ----------

export interface SmallSummary {
  countries: CountRow[];
  yearFrom: number;
  yearTo: number;
  metals: CountRow[]; // [] when no coin has a metal
  graded: number;
  total: number;
}

export function getSmallSummary(items: readonly OwnershipItem[]): SmallSummary {
  const years = items.map((item) => item.coin.year);
  return {
    countries: countCountries(items),
    yearFrom: Math.min(...years),
    yearTo: Math.max(...years),
    metals: countMetals(items).rows,
    graded: items.filter((item) => item.grade !== null).length,
    total: items.length,
  };
}
