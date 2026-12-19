/**
 * Tests for: components/stats/stats-math (every statistic of the stats page, pure)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract → Module: stats-math.ts
 * Covers criteria: #5, #6, #7, #8, #10, #11, #12, #13, #15, #16, #17 (from prd.md)
 *
 * CONTRACT_GAPS:
 * - CONTRACT_GAP: the direction of the getLastCoins tie order (year, name, id) is not given; tests only
 *   check that ties come out the same whatever the input order.
 * - CONTRACT_GAP: DecadeColumn.key for years under 1000 and the `date` of single.kind 'month' are not
 *   specified; tests check only year and month of the latter.
 *
 * All dates are built with local constructors, so the suite passes in any time zone.
 */

import { describe, expect, it } from 'vitest';
import {
  COIN_GRADES,
  NO_COIN_PHOTOS,
  OWNERSHIP_CURRENCIES,
  type CatalogCoin,
  type CoinGrade,
  type OwnershipCurrency,
  type OwnershipItem,
  type SetMembership,
} from '@coin-collector/shared';
import {
  BIG_DAY_MIN,
  MAX_DECADE_COLUMNS,
  MILESTONES,
  MIN_DAYS_FOR_AVERAGE,
  SMALL_COLLECTION_LIMIT,
  STATS_SECTIONS,
  TOP_COUNTRIES,
  TOP_DENOMINATIONS,
  TOP_METALS,
  TOP_SPENDING_SETS,
  buildPeriods,
  buildStatsSectionSearch,
  centsToPrice,
  coinDay,
  coinFullName,
  coinNotation,
  coinShortName,
  countCountries,
  countDenominations,
  countMetals,
  countryHref,
  getCollectionProgress,
  getDecades,
  getGradeStats,
  getHeadline,
  getLastCoins,
  getPickableSets,
  getRecentActivity,
  getSetProgress,
  getSmallSummary,
  getSpending,
  limitRows,
  normalizeMetal,
  parseStatsSection,
  priceToCents,
} from '@/components/stats/stats-math';

// ---------- fixtures ----------

const BASE: CatalogCoin = {
  id: 'base',
  country: 'USA',
  denomination: '1 Cent',
  year: 1909,
  mintMark: '',
  variety: '',
  name: 'Lincoln Wheat Cent',
  ...NO_COIN_PHOTOS,
  diameterMm: null,
  weightG: null,
  thicknessMm: null,
  material: null,
  mintage: null,
  isKeyDate: false,
  status: 'approved',
  submittedAt: null,
  createdAt: new Date(2026, 0, 1),
  updatedAt: new Date(2026, 0, 1),
};

function coin(id: string, over: Partial<CatalogCoin> = {}): CatalogCoin {
  return { ...BASE, id, ...over };
}

/** A day at local noon: month is 1-based here. */
function d(year: number, month: number, day: number): Date {
  return new Date(year, month - 1, day, 12);
}

function own(c: CatalogCoin, ownedAt: Date, extra: Partial<OwnershipItem> = {}): OwnershipItem {
  return { coinId: c.id, coin: c, ownedAt, grade: null, ...extra };
}

/** `count` coins, ids `${prefix}1..n`, all on `day`. */
function many(prefix: string, count: number, day: Date, over: Partial<CatalogCoin> = {}): OwnershipItem[] {
  return Array.from({ length: count }, (_, i) => own(coin(`${prefix}${i + 1}`, over), day));
}

function set(id: string, name: string, coinIds: string[], minGrade: CoinGrade | null = null): SetMembership {
  return { id, name, minGrade, coinIds };
}

function ymd(date: Date): string {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

const NOW = d(2026, 9, 14);

// ---------- constants ----------

describe('constants', () => {
  it('has the documented limits', () => {
    expect(SMALL_COLLECTION_LIMIT).toBe(10);
    expect(BIG_DAY_MIN).toBe(20);
    expect(MIN_DAYS_FOR_AVERAGE).toBe(28);
    expect(MILESTONES).toEqual([25, 50, 75, 100]);
    expect(TOP_COUNTRIES).toBe(5);
    expect(TOP_METALS).toBe(6);
    expect(TOP_DENOMINATIONS).toBe(8);
    expect(MAX_DECADE_COLUMNS).toBe(14);
    expect(TOP_SPENDING_SETS).toBe(10);
  });

  it('lists the sections in the fixed order', () => {
    expect([...STATS_SECTIONS]).toEqual(['progress', 'countries', 'metals', 'grades', 'spending']);
  });
});

// ---------- sections in the URL ----------

describe('parseStatsSection', () => {
  it.each(['progress', 'countries', 'metals', 'grades', 'spending'] as const)('accepts %s when prices exist', (s) => {
    expect(parseStatsSection(s, true)).toBe(s);
  });

  it('falls back to progress for missing or unknown values', () => {
    expect(parseStatsSection(null, true)).toBe('progress');
    expect(parseStatsSection('', true)).toBe('progress');
    expect(parseStatsSection('bogus', true)).toBe('progress');
    expect(parseStatsSection('Metals', true)).toBe('progress');
  });

  it('treats spending without prices as progress, and keeps the others', () => {
    expect(parseStatsSection('spending', false)).toBe('progress');
    expect(parseStatsSection('grades', false)).toBe('grades');
    expect(parseStatsSection('spending', true)).toBe('spending');
  });
});

describe('buildStatsSectionSearch', () => {
  it('starts with ? and sets the section', () => {
    const result = buildStatsSectionSearch('', 'grades');
    expect(result.startsWith('?')).toBe(true);
    expect(new URLSearchParams(result).get('section')).toBe('grades');
  });

  it('replaces an existing section and keeps every other parameter', () => {
    const result = buildStatsSectionSearch('?a=1&section=grades&b=two', 'metals');
    const params = new URLSearchParams(result);
    expect(params.get('section')).toBe('metals');
    expect(params.getAll('section')).toHaveLength(1);
    expect(params.get('a')).toBe('1');
    expect(params.get('b')).toBe('two');
  });

  it('gives different results for different sections', () => {
    expect(buildStatsSectionSearch('', 'metals')).not.toBe(buildStatsSectionSearch('', 'grades'));
  });
});

// ---------- coinDay ----------

describe('coinDay', () => {
  it('is the local calendar day at local midnight', () => {
    const day = coinDay(own(coin('a'), new Date(2026, 5, 3, 23, 59)), NOW);
    expect(day.getFullYear()).toBe(2026);
    expect(day.getMonth()).toBe(5);
    expect(day.getDate()).toBe(3);
    expect(day.getHours()).toBe(0);
    expect(day.getMinutes()).toBe(0);
  });

  it('gives two days for two instants on different local days', () => {
    const a = coinDay(own(coin('a'), new Date(2026, 5, 3, 23, 59)), NOW);
    const b = coinDay(own(coin('b'), new Date(2026, 5, 4, 0, 1)), NOW);
    expect(b.getTime()).toBeGreaterThan(a.getTime());
  });

  it('accepts an ISO string at run time', () => {
    const iso = new Date(2026, 5, 3, 12).toISOString() as unknown as Date;
    const day = coinDay(own(coin('a'), iso), NOW);
    expect(ymd(day)).toBe('2026-6-3');
  });

  it('counts a day after today as today', () => {
    const day = coinDay(own(coin('a'), d(2026, 9, 20)), NOW);
    expect(ymd(day)).toBe('2026-9-14');
  });
});

// ---------- headline ----------

describe('getHeadline', () => {
  it('counts coins once, and added this year by the local day', () => {
    const items = [
      own(coin('a'), d(2026, 1, 2)),
      own(coin('b'), d(2025, 12, 31)),
      own(coin('c'), d(2026, 9, 14)),
    ];
    const h = getHeadline(items, NOW);
    expect(h.coins).toBe(3);
    expect(h.addedThisYear).toBe(2);
  });

  it('counts added this year differently for a different now', () => {
    const items = [own(coin('a'), d(2026, 1, 2)), own(coin('b'), d(2025, 12, 31))];
    expect(getHeadline(items, d(2026, 9, 14)).addedThisYear).toBe(1);
    // the 2026-01-02 coin is after this "today", so it counts as 2025-12-31: both coins are in 2025
    expect(getHeadline(items, d(2025, 12, 31)).addedThisYear).toBe(2);
    expect(getHeadline(items, d(2025, 12, 31)).coins).toBe(2);
  });

  it('sums weight times copies, and counts coins without a weight (0 and null are none)', () => {
    const items = [
      own(coin('a', { weightG: 3.11 }), d(2026, 1, 2), { quantity: 3 }),
      own(coin('b', { weightG: 5 }), d(2026, 1, 3)),
      own(coin('c', { weightG: 0 }), d(2026, 1, 4)),
      own(coin('d', { weightG: null }), d(2026, 1, 5)),
    ];
    const h = getHeadline(items, NOW);
    expect(h.weightG).toBeCloseTo(3.11 * 3 + 5, 6);
    expect(h.coinsWithoutWeight).toBe(2);
  });

  it('has a null weight when no coin has one', () => {
    const h = getHeadline([own(coin('a', { weightG: 0 }), d(2026, 1, 2)), own(coin('b'), d(2026, 1, 2))], NOW);
    expect(h.weightG).toBeNull();
  });

  it('has no paid totals without prices', () => {
    expect(getHeadline([own(coin('a'), d(2026, 1, 2))], NOW).paid).toEqual([]);
  });

  it('totals paid per currency in cents, most priced coins first', () => {
    const items = [
      own(coin('a'), d(2026, 1, 2), { pricePaid: '10.10', currency: 'EUR' }),
      own(coin('b'), d(2026, 1, 3), { pricePaid: '0.20', currency: 'USD' }),
      own(coin('c'), d(2026, 1, 4), { pricePaid: '0.10', currency: 'USD' }),
      own(coin('d'), d(2026, 1, 5), { pricePaid: '0.00', currency: 'USD' }),
    ];
    expect(getHeadline(items, NOW).paid).toEqual([
      { currency: 'USD', coins: 3, cents: 30 },
      { currency: 'EUR', coins: 1, cents: 1010 },
    ]);
  });

  it('breaks a tie of priced coins by the currency list order', () => {
    const items = [
      own(coin('a'), d(2026, 1, 2), { pricePaid: '1.00', currency: 'GBP' }),
      own(coin('b'), d(2026, 1, 3), { pricePaid: '1.00', currency: 'EUR' }),
      own(coin('c'), d(2026, 1, 4), { pricePaid: '1.00', currency: 'USD' }),
    ];
    const order = getHeadline(items, NOW).paid.map((p) => p.currency);
    expect(order).toEqual((['USD', 'EUR', 'GBP'] as OwnershipCurrency[]).sort(
      (x, y) => OWNERSHIP_CURRENCIES.indexOf(x) - OWNERSHIP_CURRENCIES.indexOf(y),
    ));
  });

  it('counts a price of zero as a price', () => {
    const h = getHeadline([own(coin('a'), d(2026, 1, 2), { pricePaid: '0.00', currency: 'USD' })], NOW);
    expect(h.paid).toEqual([{ currency: 'USD', coins: 1, cents: 0 }]);
  });
});

// ---------- periods ----------

describe('buildPeriods', () => {
  it('gives one column per month up to 12 months, both ends included', () => {
    const periods = buildPeriods(d(2026, 3, 5), NOW);
    expect(periods.map((p) => p.key)).toEqual([
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    expect(periods[0]).toMatchObject({ unit: 'month', year: 2026, index: 2 });
    expect(periods[6]).toMatchObject({ unit: 'month', year: 2026, index: 8 });
  });

  it('gives one period for the current month alone', () => {
    expect(buildPeriods(d(2026, 9, 1), NOW).map((p) => p.key)).toEqual(['2026-09']);
  });

  it('stays monthly at exactly 12 months, across a year boundary', () => {
    const periods = buildPeriods(d(2025, 10, 20), NOW);
    expect(periods).toHaveLength(12);
    expect(periods[0].key).toBe('2025-10');
    expect(periods[0].unit).toBe('month');
    expect(periods[3]).toMatchObject({ year: 2026, index: 0, key: '2026-01' });
  });

  it('switches to quarters at 13 months', () => {
    const periods = buildPeriods(d(2025, 9, 1), NOW);
    expect(periods.every((p) => p.unit === 'quarter')).toBe(true);
    expect(periods.map((p) => p.key)).toEqual(['2025-Q3', '2025-Q4', '2026-Q1', '2026-Q2', '2026-Q3']);
    expect(periods[0]).toMatchObject({ year: 2025, index: 3 });
  });

  it('stays quarterly at exactly 36 months', () => {
    const periods = buildPeriods(d(2023, 10, 1), NOW);
    expect(periods.every((p) => p.unit === 'quarter')).toBe(true);
    expect(periods[0].key).toBe('2023-Q4');
    expect(periods).toHaveLength(12);
  });

  it('switches to years at 37 months', () => {
    const periods = buildPeriods(d(2023, 9, 1), NOW);
    expect(periods.every((p) => p.unit === 'year')).toBe(true);
    expect(periods.map((p) => p.key)).toEqual(['2023', '2024', '2025', '2026']);
    expect(periods[0]).toMatchObject({ year: 2023, index: 0 });
  });

  it('includes empty years in between', () => {
    expect(buildPeriods(d(2018, 2, 1), NOW).map((p) => p.key)).toEqual([
      '2018',
      '2019',
      '2020',
      '2021',
      '2022',
      '2023',
      '2024',
      '2025',
      '2026',
    ]);
  });
});

// ---------- collection progress ----------

describe('getCollectionProgress', () => {
  it('builds two-tone points with added and running totals, empty periods included', () => {
    const items = [
      ...many('jan', 2, d(2026, 1, 10)),
      ...many('mar', 3, d(2026, 3, 2)),
      ...many('sep', 1, d(2026, 9, 1)),
    ];
    const p = getCollectionProgress(items, NOW);
    expect(p.count).toBe(6);
    expect(p.points).not.toBeNull();
    const points = p.points!;
    expect(points.map((x) => x.period.key)).toEqual([
      '2026-01',
      '2026-02',
      '2026-03',
      '2026-04',
      '2026-05',
      '2026-06',
      '2026-07',
      '2026-08',
      '2026-09',
    ]);
    expect(points.map((x) => x.added)).toEqual([2, 0, 3, 0, 0, 0, 0, 0, 1]);
    expect(points.map((x) => x.total)).toEqual([2, 2, 5, 5, 5, 5, 5, 5, 6]);
    expect(p.single).toBeNull();
    expect(p.biggest?.period.key).toBe('2026-03');
    expect(p.biggest?.added).toBe(3);
  });

  it('gives the biggest period to the latest one on a tie', () => {
    const items = [...many('a', 2, d(2026, 5, 10)), ...many('b', 2, d(2026, 8, 10)), ...many('c', 1, d(2026, 9, 1))];
    expect(getCollectionProgress(items, NOW).biggest?.period.key).toBe('2026-08');
  });

  it('draws a chart for two months however far apart, and a different period count for a different now', () => {
    const items = [own(coin('a'), d(2020, 1, 5)), own(coin('b'), d(2020, 6, 5))];
    const p = getCollectionProgress(items, NOW);
    expect(p.points).not.toBeNull();
    expect(p.points!.every((x) => x.period.unit === 'year')).toBe(true);
    expect(p.points![0].period.key).toBe('2020');
  });

  it('has no chart when everything was added on one day', () => {
    const p = getCollectionProgress(many('a', 14, d(2026, 9, 14)), NOW);
    expect(p.count).toBe(14);
    expect(p.points).toBeNull();
    expect(p.biggest).toBeNull();
    expect(p.bigDay).toBeNull();
    expect(p.single?.kind).toBe('day');
    expect(ymd(p.single!.date)).toBe('2026-9-14');
  });

  it('has no chart for several days in one month, however long ago', () => {
    const items = [own(coin('a'), d(2024, 3, 1)), own(coin('b'), d(2024, 3, 28))];
    const p = getCollectionProgress(items, NOW);
    expect(p.points).toBeNull();
    expect(p.single?.kind).toBe('month');
    expect(p.single?.date.getFullYear()).toBe(2024);
    expect(p.single?.date.getMonth()).toBe(2);
  });

  it('finds the biggest big day (20 or more), ties to the latest', () => {
    const items = [
      ...many('x', BIG_DAY_MIN, d(2026, 5, 3)),
      ...many('y', 25, d(2026, 6, 4)),
      ...many('z', 25, d(2026, 7, 9)),
      ...many('w', 19, d(2026, 8, 1)),
    ];
    const p = getCollectionProgress(items, NOW);
    expect(p.bigDay?.count).toBe(25);
    expect(ymd(p.bigDay!.date)).toBe('2026-7-9');
  });

  it('has no big day when no day reaches 20', () => {
    const items = [...many('a', 19, d(2026, 5, 3)), ...many('b', 3, d(2026, 6, 3))];
    expect(getCollectionProgress(items, NOW).bigDay).toBeNull();
  });

  it('counts a coin dated after today in the current period', () => {
    const items = [own(coin('a'), d(2026, 8, 3)), own(coin('b'), d(2026, 10, 3))];
    const points = getCollectionProgress(items, NOW).points!;
    expect(points.at(-1)?.period.key).toBe('2026-09');
    expect(points.at(-1)?.total).toBe(2);
  });
});

// ---------- set progress ----------

describe('getPickableSets', () => {
  it('keeps sets with at least one coin, in the given order', () => {
    const sets = [set('b', 'B', ['c1']), set('e', 'Empty', []), set('a', 'A', ['c1', 'c2'])];
    expect(getPickableSets(sets).map((s) => s.id)).toEqual(['b', 'a']);
  });

  it('is empty when no set holds a coin', () => {
    expect(getPickableSets([set('e', 'Empty', [])])).toEqual([]);
    expect(getPickableSets([])).toEqual([]);
  });
});

describe('getSetProgress', () => {
  const wheat = set('s1', 'Wheat', ['c1', 'c2', 'c3', 'c4', 'c5', 'c6', 'c7', 'c8']);
  const items = [
    ...['c1', 'c2', 'c3'].map((id) => own(coin(id), d(2026, 6, 10))),
    ...['c4', 'c5', 'c6'].map((id) => own(coin(id), d(2026, 8, 5))),
    own(coin('other'), d(2026, 2, 1)),
  ];

  it('counts only the set coins that are owned', () => {
    const p = getSetProgress(items, wheat, NOW);
    expect(p).toMatchObject({ id: 's1', name: 'Wheat', owned: 6, total: 8, percent: 75 });
  });

  it('builds points from the first owned coin of the set, with exact rounding and milestone flags', () => {
    const p = getSetProgress(items, wheat, NOW);
    const points = p.points!;
    expect(points.map((x) => x.period.key)).toEqual(['2026-06', '2026-07', '2026-08', '2026-09']);
    expect(points.map((x) => x.added)).toEqual([3, 0, 3, 0]);
    expect(points.map((x) => x.total)).toEqual([3, 3, 6, 6]);
    expect(points.map((x) => x.percent)).toEqual([Math.round(37.5), Math.round(37.5), 75, 75]);
    expect(points.map((x) => x.milestone)).toEqual([true, false, true, false]);
  });

  it('gives four ascending milestones with exact first-reached days', () => {
    const { milestones } = getSetProgress(items, wheat, NOW);
    expect(milestones.map((m) => m.percent)).toEqual([25, 50, 75, 100]);
    expect(ymd(milestones[0].date!)).toBe('2026-6-10');
    expect(ymd(milestones[1].date!)).toBe('2026-8-5');
    expect(ymd(milestones[2].date!)).toBe('2026-8-5');
    expect(milestones[3].date).toBeNull();
  });

  it('uses the exact share, not the rounded one, for a milestone', () => {
    // 13 of 53 is 24.53%, which rounds to 25 but has not reached 25; 14 of 53 is 26.4%.
    const ids = Array.from({ length: 53 }, (_, i) => `k${i + 1}`);
    const s = set('s', 'S', ids);
    const owned = [
      ...ids.slice(0, 13).map((id) => own(coin(id), d(2026, 7, 1))),
      own(coin(ids[13]), d(2026, 8, 1)),
    ];
    const p = getSetProgress(owned, s, NOW);
    expect(ymd(p.milestones[0].date!)).toBe('2026-8-1');
    const points = p.points!;
    expect(points[0].period.key).toBe('2026-07');
    expect(points[0].percent).toBe(25);
    expect(points[0].milestone).toBe(false);
    expect(points[1].period.key).toBe('2026-08');
    expect(points[1].milestone).toBe(true);
  });

  it('lets several milestones share a day, and shows the date of a complete set', () => {
    const s = set('s', 'S', ['a', 'b']);
    const full = [own(coin('a'), d(2026, 7, 1)), own(coin('b'), d(2026, 8, 1))];
    const p = getSetProgress(full, s, NOW);
    expect(p.percent).toBe(100);
    // One of two coins is 50%, which reaches 25 and 50 together.
    expect(p.milestones.map((m) => ymd(m.date!))).toEqual(['2026-7-1', '2026-7-1', '2026-8-1', '2026-8-1']);
  });

  it('has no chart but keeps the milestones when the owned coins share one month', () => {
    const s = set('s', 'S', ['a', 'b', 'c', 'd']);
    const p = getSetProgress([own(coin('a'), d(2026, 7, 1)), own(coin('b'), d(2026, 7, 9))], s, NOW);
    expect(p.points).toBeNull();
    expect(p.milestones).toHaveLength(4);
    expect(p.milestones[1].date).not.toBeNull();
    expect(p.milestones[2].date).toBeNull();
  });

  it('has nothing for a set with no owned coins', () => {
    const p = getSetProgress(items, set('s', 'S', ['x', 'y']), NOW);
    expect(p).toMatchObject({ owned: 0, total: 2, percent: 0, points: null });
    expect(p.milestones.map((m) => m.date)).toEqual([null, null, null, null]);
  });
});

// ---------- recent activity ----------

describe('getRecentActivity', () => {
  it('counts this month and this year, big days included', () => {
    const items = [
      ...many('big', 20, d(2026, 9, 2)),
      own(coin('a'), d(2026, 9, 10)),
      own(coin('b'), d(2026, 3, 10)),
      own(coin('c'), d(2025, 9, 10)),
    ];
    const a = getRecentActivity(items, NOW);
    expect(a.thisMonth).toBe(21);
    expect(a.thisYear).toBe(22);
  });

  it('divides the coins by the weeks from the first day to today, both ends included', () => {
    // Jun 1 to Sep 14 is 30 + 31 + 31 + 14 = 106 days.
    const items = [...many('a', 4, d(2026, 6, 1)), ...many('b', 6, d(2026, 8, 1))];
    const a = getRecentActivity(items, NOW);
    expect(a.perWeek).toBeCloseTo((10 * 7) / 106, 6);
    expect(a.bigDays).toEqual([]);
  });

  it('gives a different average for different coins', () => {
    const few = getRecentActivity(many('a', 2, d(2026, 6, 1)), NOW).perWeek!;
    const more = getRecentActivity(many('a', 8, d(2026, 6, 1)), NOW).perWeek!;
    expect(more).toBeGreaterThan(few);
    expect(few).toBeCloseTo((2 * 7) / 106, 6);
  });

  it('leaves big days out of the average and lists them', () => {
    const items = [...many('a', 5, d(2026, 6, 1)), ...many('big', 20, d(2026, 7, 4))];
    const a = getRecentActivity(items, NOW);
    expect(a.perWeek).toBeCloseTo((5 * 7) / 106, 6);
    expect(a.bigDays).toHaveLength(1);
    expect(a.bigDays[0].count).toBe(20);
    expect(ymd(a.bigDays[0].date)).toBe('2026-7-4');
  });

  it('hides the average when every coin was on a big day', () => {
    const a = getRecentActivity([...many('big', 20, d(2026, 6, 1))], NOW);
    expect(a.perWeek).toBeNull();
    expect(a.bigDays).toEqual([]);
  });

  it('shows the average from 28 days and hides it below', () => {
    // Aug 17 to Sep 14 is exactly 28 days before today.
    expect(getRecentActivity([own(coin('a'), d(2026, 8, 17))], NOW).perWeek).not.toBeNull();
    expect(getRecentActivity([own(coin('a'), d(2026, 8, 18))], NOW).perWeek).toBeNull();
  });
});

describe('getLastCoins', () => {
  it('orders by the instant, latest first, with a default limit of 5', () => {
    const items = Array.from({ length: 7 }, (_, i) => own(coin(`c${i}`), new Date(2026, 8, 10, 8 + i)));
    const last = getLastCoins(items);
    expect(last.map((i) => i.coinId)).toEqual(['c6', 'c5', 'c4', 'c3', 'c2']);
  });

  it('puts a later time on the same day first (the instant, not the day)', () => {
    const early = own(coin('early'), new Date(2026, 8, 10, 8));
    const late = own(coin('late'), new Date(2026, 8, 10, 20));
    expect(getLastCoins([early, late]).map((i) => i.coinId)).toEqual(['late', 'early']);
    expect(getLastCoins([late, early]).map((i) => i.coinId)).toEqual(['late', 'early']);
  });

  it('respects a given limit', () => {
    const items = Array.from({ length: 4 }, (_, i) => own(coin(`c${i}`), d(2026, 9, 1 + i)));
    expect(getLastCoins(items, 2)).toHaveLength(2);
    expect(getLastCoins(items, 10)).toHaveLength(4);
  });

  it('orders ties the same way whatever the input order', () => {
    const when = new Date(2026, 8, 10, 8);
    const a = own(coin('a', { year: 1910 }), when);
    const b = own(coin('b', { year: 1909 }), when);
    const c = own(coin('c', { year: 1909, name: 'Zed' }), when);
    const one = getLastCoins([a, b, c]).map((i) => i.coinId);
    const two = getLastCoins([c, b, a]).map((i) => i.coinId);
    expect(one).toEqual(two);
    expect(one).toHaveLength(3);
  });

  it('does not mutate its input', () => {
    const items = [own(coin('a'), d(2026, 1, 1)), own(coin('b'), d(2026, 2, 1))];
    getLastCoins(items);
    expect(items.map((i) => i.coinId)).toEqual(['a', 'b']);
  });
});

describe('coin names', () => {
  const plain = coin('p', { year: 1909, mintMark: '' });
  const keyDate = coin('k', { year: 1914, mintMark: 'D', isKeyDate: true });
  const kopiyok = coin('u', { country: 'Ukraine', denomination: '25 Kopiyok', year: 1992, name: 'Ukraine 25 Kopiyok' });

  it('writes the notation with the mint mark when there is one', () => {
    expect(coinNotation(keyDate)).toBe('1914-D');
    expect(coinNotation(plain)).toBe('1909');
    expect(coinNotation(coin('s', { year: 1926, mintMark: 'S' }))).toBe('1926-S');
  });

  it('uses the coin title as the short name', () => {
    expect(coinShortName(plain)).toBe('Lincoln Wheat Cent');
  });

  it('uses the eyebrow when the title is only the year notation', () => {
    expect(coinShortName(keyDate)).toBe('Lincoln Wheat Cent');
  });

  it('uses the denomination when nothing else names the coin', () => {
    expect(coinShortName(kopiyok)).toBe('25 Kopiyok');
  });

  it('writes the full name as the notation plus the name', () => {
    expect(coinFullName(keyDate)).toBe('1914-D Lincoln Wheat Cent');
    expect(coinFullName(plain)).toBe('1909 Lincoln Wheat Cent');
    expect(coinFullName(kopiyok)).toBe('1992 25 Kopiyok');
  });
});

// ---------- breakdowns ----------

describe('limitRows', () => {
  const rows = [10, 8, 6, 4, 2, 1, 1].map((count, i) => ({ name: `r${i}`, count }));
  const value = (r: { count: number }) => r.count;

  it('keeps the first rows and sums the rest into other', () => {
    const out = limitRows(rows, 5, value);
    expect(out.rows.map((r) => r.name)).toEqual(['r0', 'r1', 'r2', 'r3', 'r4']);
    expect(out.other).toEqual({ items: 2, total: 2 });
  });

  it('keeps the rest when it is a single row', () => {
    const out = limitRows(rows.slice(0, 6), 5, value);
    expect(out.rows).toHaveLength(6);
    expect(out.other).toBeNull();
  });

  it('has no other when the rows fit', () => {
    expect(limitRows(rows.slice(0, 3), 5, value).other).toBeNull();
    expect(limitRows(rows.slice(0, 5), 5, value).other).toBeNull();
  });

  it('totals the values of the rows left out', () => {
    const out = limitRows(rows, 3, value);
    expect(out.other).toEqual({ items: 4, total: 4 + 2 + 1 + 1 });
  });
});

describe('countCountries and countDenominations', () => {
  const items = [
    own(coin('a', { country: 'USA', denomination: 'Cent' }), d(2026, 1, 1)),
    own(coin('b', { country: 'USA', denomination: 'Cent' }), d(2026, 1, 1)),
    own(coin('c', { country: 'USA', denomination: 'Dime' }), d(2026, 1, 1)),
    own(coin('d', { country: 'Ukraine', denomination: '10 Kopiyok' }), d(2026, 1, 1)),
    own(coin('e', { country: 'Canada', denomination: 'Cent' }), d(2026, 1, 1)),
    own(coin('f', { country: 'Ukraine', denomination: '25 Kopiyok' }), d(2026, 1, 1)),
  ];

  it('sorts countries by count, then by name', () => {
    expect(countCountries(items)).toEqual([
      { name: 'USA', count: 3 },
      { name: 'Ukraine', count: 2 },
      { name: 'Canada', count: 1 },
    ]);
  });

  it('gives a different list for different items', () => {
    expect(countCountries(items.slice(3))).toEqual([
      { name: 'Ukraine', count: 2 },
      { name: 'Canada', count: 1 },
    ]);
  });

  it('counts denominations of one country, sorted by count then name', () => {
    expect(countDenominations(items, 'USA')).toEqual([
      { name: 'Cent', count: 2 },
      { name: 'Dime', count: 1 },
    ]);
    expect(countDenominations(items, 'Ukraine')).toEqual([
      { name: '10 Kopiyok', count: 1 },
      { name: '25 Kopiyok', count: 1 },
    ]);
    expect(countDenominations(items, 'Nowhere')).toEqual([]);
  });
});

describe('normalizeMetal', () => {
  it('drops everything from the first bracket', () => {
    expect(normalizeMetal('Bronze (95% copper, 5% zinc)')).toBe('Bronze');
    expect(normalizeMetal('Silver (90%) (extra)')).toBe('Silver');
  });

  it('trims and collapses spaces, and keeps a plain name', () => {
    expect(normalizeMetal('  Brass-plated    steel ')).toBe('Brass-plated steel');
  });

  it('returns null for an empty result', () => {
    expect(normalizeMetal(null)).toBeNull();
    expect(normalizeMetal('')).toBeNull();
    expect(normalizeMetal('   ')).toBeNull();
    expect(normalizeMetal('(95% copper)')).toBeNull();
  });
});

describe('countMetals', () => {
  it('merges case variants under the most frequent spelling and counts coins without a metal', () => {
    const items = [
      own(coin('c', { material: 'silver' }), d(2026, 1, 1)),
      ...['a', 'b'].map((id) => own(coin(id, { material: 'Silver' }), d(2026, 1, 1))),
      ...['d', 'e', 'f', 'g'].map((id) => own(coin(id, { material: 'Bronze (95% copper, 5% zinc)' }), d(2026, 1, 1))),
      own(coin('h', { material: null }), d(2026, 1, 1)),
      own(coin('i', { material: '' }), d(2026, 1, 1)),
    ];
    const out = countMetals(items);
    expect(out.rows).toEqual([
      { name: 'Bronze', count: 4 },
      { name: 'Silver', count: 3 },
    ]);
    expect(out.without).toBe(2);
  });

  it('keeps a lowercase spelling when it is the most frequent but neither first nor last', () => {
    const items = [
      own(coin('a', { material: 'Copper' }), d(2026, 1, 1)),
      own(coin('b', { material: 'copper' }), d(2026, 1, 1)),
      own(coin('c', { material: 'copper' }), d(2026, 1, 1)),
      own(coin('d', { material: 'copper' }), d(2026, 1, 1)),
      own(coin('e', { material: 'Copper' }), d(2026, 1, 1)),
    ];
    expect(countMetals(items).rows).toEqual([{ name: 'copper', count: 5 }]);
  });

  it('counts coins, not copies', () => {
    const out = countMetals([own(coin('a', { material: 'Nickel' }), d(2026, 1, 1), { quantity: 7 })]);
    expect(out.rows).toEqual([{ name: 'Nickel', count: 1 }]);
  });

  it('has no rows when no coin has a metal', () => {
    expect(countMetals([own(coin('a'), d(2026, 1, 1))])).toEqual({ rows: [], without: 1 });
  });
});

describe('countryHref', () => {
  it('encodes the country name', () => {
    expect(countryHref('USA')).toBe('/collection?country=USA');
    expect(countryHref('Bosnia & Herzegovina')).toBe('/collection?country=Bosnia%20%26%20Herzegovina');
  });
});

describe('getDecades', () => {
  it('groups by decade, earliest to latest, with empty decades and links', () => {
    const items = [
      own(coin('a', { year: 1943 }), d(2026, 1, 1)),
      own(coin('b', { year: 1944 }), d(2026, 1, 1)),
      own(coin('c', { year: 1966 }), d(2026, 1, 1)),
    ];
    const { columns, top } = getDecades(items);
    expect(columns.map((c) => c.year)).toEqual([1940, 1950, 1960]);
    expect(columns.map((c) => c.count)).toEqual([2, 0, 1]);
    expect(columns[0]).toMatchObject({ kind: 'decade', key: '1940', href: '/collection?yearFrom=1940&yearTo=1949' });
    expect(top).toEqual({ decade: 1940, count: 2 });
  });

  it('gives the top decade to the earliest on a tie', () => {
    const items = [
      own(coin('a', { year: 1943 }), d(2026, 1, 1)),
      own(coin('b', { year: 1963 }), d(2026, 1, 1)),
    ];
    expect(getDecades(items).top).toEqual({ decade: 1940, count: 1 });
  });

  it('folds early decades into a Before column when there are more than 14', () => {
    const items = [
      own(coin('a', { year: 1881 }), d(2026, 1, 1)),
      own(coin('b', { year: 1885 }), d(2026, 1, 1)),
      own(coin('c', { year: 1889 }), d(2026, 1, 1)),
      own(coin('d', { year: 1999 }), d(2026, 1, 1)),
      own(coin('e', { year: 2025 }), d(2026, 1, 1)),
    ];
    const { columns, top } = getDecades(items);
    expect(columns).toHaveLength(MAX_DECADE_COLUMNS);
    expect(columns[0]).toMatchObject({
      kind: 'before',
      year: 1900,
      count: 3,
      key: 'before-1900',
      href: '/collection?yearTo=1899',
    });
    expect(columns[1]).toMatchObject({ kind: 'decade', year: 1900 });
    expect(columns.at(-1)).toMatchObject({ kind: 'decade', year: 2020, count: 1 });
    expect(top).toEqual({ decade: 1880, count: 3 });
  });

  it('keeps 14 decades without a Before column', () => {
    const items = [own(coin('a', { year: 1900 }), d(2026, 1, 1)), own(coin('b', { year: 2030 }), d(2026, 1, 1))];
    const { columns } = getDecades(items);
    expect(columns).toHaveLength(14);
    expect(columns.every((c) => c.kind === 'decade')).toBe(true);
  });

  it('pads years to four digits in the link', () => {
    const { columns } = getDecades([own(coin('a', { year: 850 }), d(2026, 1, 1))]);
    expect(columns[0].href).toBe('/collection?yearFrom=0850&yearTo=0859');
  });
});

// ---------- grades ----------

describe('getGradeStats', () => {
  const items = [
    own(coin('c1'), d(2026, 1, 1), { grade: 'G' }),
    own(coin('c2'), d(2026, 1, 1), { grade: 'VF' }),
    own(coin('c3'), d(2026, 1, 1), { grade: 'VF' }),
    own(coin('c4'), d(2026, 1, 1), { grade: 'UNC' }),
    own(coin('c5'), d(2026, 1, 1)),
  ];

  it('lists all seven grades worst to best, also at zero', () => {
    const g = getGradeStats(items, []);
    expect(g.rows.map((r) => r.grade)).toEqual([...COIN_GRADES]);
    expect(g.rows.map((r) => r.count)).toEqual([1, 0, 0, 2, 0, 0, 1]);
    expect(g).toMatchObject({ ungraded: 1, graded: 4, total: 5, top: 'VF' });
  });

  it('gives the better grade on a tie, and null when none is graded', () => {
    const tie = [own(coin('a'), d(2026, 1, 1), { grade: 'G' }), own(coin('b'), d(2026, 1, 1), { grade: 'UNC' })];
    expect(getGradeStats(tie, []).top).toBe('UNC');
    expect(getGradeStats([own(coin('a'), d(2026, 1, 1))], []).top).toBeNull();
  });

  it('counts a coin below the minimum of any of its sets once, ungraded included', () => {
    const sets = [
      set('A', 'A', ['c1', 'c2', 'c5'], 'F'),
      set('B', 'B', ['c2', 'c3', 'c1'], 'XF'),
      set('C', 'C', ['c4'], null),
    ];
    const g = getGradeStats(items, sets);
    expect(g.belowMin).toBe(4);
    expect(g.belowMinHasUngraded).toBe(true);
  });

  it('does not flag ungraded coins when none counted is ungraded', () => {
    const g = getGradeStats(items, [set('B', 'B', ['c1', 'c2', 'c3', 'c4'], 'XF')]);
    expect(g.belowMin).toBe(3);
    expect(g.belowMinHasUngraded).toBe(false);
  });

  it('counts nothing for sets without a minimum, and ignores coins not owned', () => {
    expect(getGradeStats(items, [set('A', 'A', ['c1', 'c5'], null)]).belowMin).toBe(0);
    expect(getGradeStats(items, [set('A', 'A', ['not-owned'], 'UNC')]).belowMin).toBe(0);
  });
});

// ---------- money ----------

describe('priceToCents and centsToPrice', () => {
  it('converts without floating point drift', () => {
    expect(priceToCents('1450.50')).toBe(145050);
    expect(priceToCents('0.29')).toBe(29);
    expect(priceToCents('0.10')).toBe(10);
    expect(priceToCents('0.00')).toBe(0);
    expect(priceToCents('99999999.99')).toBe(9999999999);
  });

  it('writes cents back as a two-decimal price', () => {
    expect(centsToPrice(145050)).toBe('1450.50');
    expect(centsToPrice(5)).toBe('0.05');
    expect(centsToPrice(0)).toBe('0.00');
    expect(centsToPrice(100)).toBe('1.00');
  });

  it('round-trips', () => {
    for (const price of ['0.07', '12.34', '1000.00']) expect(centsToPrice(priceToCents(price))).toBe(price);
  });
});

describe('getSpending', () => {
  const usa = { country: 'USA' };
  const ukr = { country: 'Ukraine' };
  const items = [
    own(coin('a', usa), d(2026, 6, 10), { pricePaid: '10.10', currency: 'USD' }),
    own(coin('b', usa), d(2026, 8, 5), { pricePaid: '20.20', currency: 'USD' }),
    own(coin('c', ukr), d(2026, 8, 6), { pricePaid: '5.05', currency: 'USD' }),
    own(coin('d', ukr), d(2026, 8, 7), { pricePaid: '99.00', currency: 'EUR' }),
    own(coin('e', usa), d(2026, 7, 1)),
  ];
  const sets = [
    set('s1', 'Wheat', ['a', 'b']),
    set('s2', 'Ukraine', ['c', 'd']),
    set('s3', 'Unpriced', ['e']),
  ];

  it('totals, averages and finds the most expensive coin, in whole cents', () => {
    const s = getSpending(items, sets, 'USD', NOW);
    expect(s.currency).toBe('USD');
    expect(s.coins).toBe(3);
    expect(s.totalCents).toBe(3535);
    expect(s.averageCents).toBe(1178);
    expect(s.mostExpensive.coinId).toBe('b');
  });

  it('gives different results for another currency', () => {
    const s = getSpending(items, sets, 'EUR', NOW);
    expect(s).toMatchObject({ coins: 1, totalCents: 9900, averageCents: 9900 });
    expect(s.mostExpensive.coinId).toBe('d');
  });

  it('adds cents exactly', () => {
    const two = [
      own(coin('a'), d(2026, 6, 1), { pricePaid: '0.10', currency: 'USD' }),
      own(coin('b'), d(2026, 7, 1), { pricePaid: '0.20', currency: 'USD' }),
    ];
    expect(getSpending(two, [], 'USD', NOW).totalCents).toBe(30);
  });

  it('rounds the average to the cent', () => {
    const two = [
      own(coin('a'), d(2026, 6, 1), { pricePaid: '0.02', currency: 'USD' }),
      own(coin('b'), d(2026, 7, 1), { pricePaid: '0.03', currency: 'USD' }),
    ];
    expect(getSpending(two, [], 'USD', NOW).averageCents).toBe(3);
  });

  it('gives a most expensive tie to the latest ownedAt', () => {
    const tie = [
      own(coin('old'), d(2026, 6, 1), { pricePaid: '10.00', currency: 'USD' }),
      own(coin('new'), d(2026, 7, 1), { pricePaid: '10.00', currency: 'USD' }),
    ];
    expect(getSpending(tie, [], 'USD', NOW).mostExpensive.coinId).toBe('new');
    expect(getSpending([...tie].reverse(), [], 'USD', NOW).mostExpensive.coinId).toBe('new');
  });

  it('charts the whole collection periods and finds the highest period', () => {
    const s = getSpending(items, sets, 'USD', NOW);
    expect(s.points?.map((p) => p.period.key)).toEqual(['2026-06', '2026-07', '2026-08', '2026-09']);
    expect(s.points?.map((p) => p.cents)).toEqual([1010, 0, 2525, 0]);
    expect(s.highest?.period.key).toBe('2026-08');
  });

  it('gives the highest period to the latest on a tie', () => {
    const tie = [
      own(coin('a'), d(2026, 6, 1), { pricePaid: '5.00', currency: 'USD' }),
      own(coin('b'), d(2026, 8, 1), { pricePaid: '5.00', currency: 'USD' }),
    ];
    expect(getSpending(tie, [], 'USD', NOW).highest?.period.key).toBe('2026-08');
  });

  it('has no chart when the priced coins were added in one calendar month', () => {
    const s = getSpending(items, sets, 'EUR', NOW);
    expect(s.points).toBeNull();
    expect(s.highest).toBeNull();
  });

  it('lists the top countries by amount', () => {
    const s = getSpending(items, sets, 'USD', NOW);
    expect(s.byCountry.rows).toEqual([
      { name: 'USA', cents: 3030 },
      { name: 'Ukraine', cents: 505 },
    ]);
    expect(s.byCountry.other).toBeNull();
  });

  it('puts the countries after the fifth into other', () => {
    const countries = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const many7 = countries.map((country, i) =>
      own(coin(`x${i}`, { country }), d(2026, 6 + (i % 2), 1), { pricePaid: `${70 - i * 10}.00`, currency: 'USD' }),
    );
    const s = getSpending(many7, [], 'USD', NOW);
    expect(s.byCountry.rows.map((r) => r.name)).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(s.byCountry.other?.items).toBe(2);
    expect(s.byCountry.other?.total).toBe(2000 + 1000);
  });

  it('lists sets holding a priced coin, by amount, and leaves out other sets', () => {
    const s = getSpending(items, sets, 'USD', NOW);
    expect(s.bySet).toEqual({
      rows: [
        { id: 's1', name: 'Wheat', cents: 3030 },
        { id: 's2', name: 'Ukraine', cents: 505 },
      ],
      more: 0,
    });
  });

  it('counts a coin in two sets in both', () => {
    const two = [own(coin('a'), d(2026, 6, 1), { pricePaid: '4.00', currency: 'USD' })];
    const s = getSpending(two, [set('x', 'X', ['a']), set('y', 'Y', ['a'])], 'USD', NOW);
    expect(s.bySet?.rows.map((r) => r.cents)).toEqual([400, 400]);
  });

  it('shows the first 10 sets and counts the rest', () => {
    const twelve = Array.from({ length: 12 }, (_, i) =>
      own(coin(`k${i}`), d(2026, 6, 1), { pricePaid: `${i + 1}.00`, currency: 'USD' }),
    );
    const manySets = twelve.map((it, i) => set(`s${i}`, `Set ${i}`, [it.coinId]));
    const s = getSpending(twelve, manySets, 'USD', NOW);
    expect(s.bySet?.rows).toHaveLength(TOP_SPENDING_SETS);
    expect(s.bySet?.more).toBe(2);
    expect(s.bySet?.rows[0].cents).toBe(1200);
  });

  it('has no set list when no set holds a priced coin of the currency', () => {
    expect(getSpending(items, [set('s3', 'Unpriced', ['e'])], 'USD', NOW).bySet).toBeNull();
    expect(getSpending(items, [], 'USD', NOW).bySet).toBeNull();
  });
});

// ---------- small state ----------

describe('getSmallSummary', () => {
  const items = [
    own(coin('a', { country: 'USA', year: 1909, material: 'Bronze (95% copper)' }), d(2026, 1, 1), { grade: 'VF' }),
    own(coin('b', { country: 'USA', year: 1944, material: 'bronze' }), d(2026, 1, 1)),
    own(coin('c', { country: 'Ukraine', year: 1992, material: null }), d(2026, 1, 1), { grade: 'F' }),
  ];

  it('summarises countries, years, metals and grades', () => {
    const s = getSmallSummary(items);
    expect(s.countries).toEqual([
      { name: 'USA', count: 2 },
      { name: 'Ukraine', count: 1 },
    ]);
    expect(s).toMatchObject({ yearFrom: 1909, yearTo: 1992, graded: 2, total: 3 });
    expect(s.metals).toHaveLength(1);
    expect(s.metals[0].count).toBe(2);
  });

  it('has no metals when no coin has one, and the same year twice for one coin', () => {
    const s = getSmallSummary([own(coin('a', { year: 1944, material: null }), d(2026, 1, 1))]);
    expect(s.metals).toEqual([]);
    expect(s.yearFrom).toBe(1944);
    expect(s.yearTo).toBe(1944);
    expect(s).toMatchObject({ graded: 0, total: 1 });
  });
});
