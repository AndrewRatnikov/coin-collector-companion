/**
 * Tests for: the public cache on the real routes (GET /catalog, /catalog/facets, /catalog/:id, /sets/canonical,
 * /sets/canonical/:id, /sets/public, /sets/public/:id), through HTTP with the real controllers, services and
 * validation pipe, over an in-memory fake database that counts every query.
 *
 * Covers:
 * - after warm-up, 200 mixed anonymous requests, including coins never opened before, run 0 queries
 * - cached and uncached responses are identical for a range of filters, sorts and pages (same fake data, one app
 *   with the cache on, one with PUBLIC_CACHE=off)
 * - signed-in requests (a user, or just an Authorization header) always query, and are never stored in or served
 *   from the cache
 * - melt values in cached responses follow the spot prices in memory
 * - expiry after 24 hours, clearing on writes, simultaneous loads and failed loads at route level
 *
 * The fake database evaluates the where/orderBy/skip/take shapes these routes send, so different queries give
 * different answers and a cache key that mixed two queries up would show as a mismatch. The real Postgres
 * behaviour (collation, ILIKE) is covered by test/public-cache.e2e-spec.ts.
 */

import type { CanActivate, ExecutionContext } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard';
import { CatalogController } from '../catalog/catalog.controller';
import { CATALOG_COIN_SELECT, CatalogService } from '../catalog/catalog.service';
import { configureApp } from '../configure-app';
import { PrismaService } from '../prisma/prisma.service';
import { SetsController } from '../sets/sets.controller';
import { SetsService } from '../sets/sets.service';
import {
  DAY_MS,
  DEFAULT_PUBLIC_CACHE_SETTINGS,
  PUBLIC_CACHE_SETTINGS,
  PublicCacheService,
} from './public-cache.service';
import type { PublicCacheSettings } from './public-cache.service';

const API = '/api/v1';
const USER_TOKEN = 'Bearer signed-in-user';

// ---------------------------------------------------------------------------------------------------------------
// Fake data
// ---------------------------------------------------------------------------------------------------------------

type Row = Record<string, unknown>;

function uuid(prefix: number, n: number): string {
  return `${prefix.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString(16).padStart(12, '0')}`;
}

const BASE_DATE = new Date('2026-01-01T00:00:00.000Z');

function makeCoins(): Row[] {
  const coins: Row[] = [];
  const series = [
    { country: 'USA', denomination: 'Cent', name: 'Lincoln Wheat Cent', metal: 'none' },
    { country: 'USA', denomination: 'Dime', name: 'Mercury Dime', metal: 'silver' },
    { country: 'USA', denomination: 'Dollar', name: 'Morgan Dollar', metal: 'silver' },
    { country: 'Ukraine', denomination: '10 Hryvnias', name: 'Armed Forces', metal: 'none' },
    { country: 'Ukraine', denomination: '5 Kopiyok', name: 'Kopiyka', metal: 'none' },
    { country: 'Canada', denomination: 'Quarter', name: 'Caribou Quarter', metal: 'silver' },
  ];
  let n = 0;
  for (const s of series) {
    for (let year = 1900; year < 1950; year++) {
      n++;
      coins.push({
        id: uuid(1, n),
        country: s.country,
        denomination: s.denomination,
        year,
        mintMark: n % 3 === 0 ? 'D' : '',
        variety: '',
        name: s.name,
        obverseImageUrl: `https://img.example/${n}-o.jpg`,
        obverseImageSource: 'Commons',
        obverseImageLicense: 'CC0',
        reverseImageUrl: null,
        reverseImageSource: null,
        reverseImageLicense: null,
        obverseImageYear: null,
        obverseImageMintMark: null,
        reverseImageYear: null,
        reverseImageMintMark: null,
        combinedImageUrl: null,
        combinedImageSource: null,
        combinedImageLicense: null,
        combinedObverseHalf: null,
        defaultSide: 'obverse',
        diameterMm: 19.05,
        weightG: 3.11,
        thicknessMm: 1.52,
        material: s.metal === 'silver' ? '90% silver' : 'Bronze',
        mintage: 1_000_000 + n,
        metal: s.metal,
        purity: s.metal === 'silver' ? 0.9 : null,
        pureMetalOzt: s.metal === 'silver' ? 0.0723 : null,
        isKeyDate: year % 17 === 0,
        collectorOnly: false,
        status: n % 50 === 0 ? 'pending' : 'approved',
        submittedAt: null,
        createdAt: new Date(BASE_DATE.getTime() + n * 1000),
        updatedAt: new Date(BASE_DATE.getTime() + n * 1000),
        submittedByUserId: n % 50 === 0 ? 'submitter-1' : null,
        rejectionReason: null,
        submissionSource: null,
      });
    }
  }
  return coins;
}

interface FakeData {
  coins: Row[];
  canonicalSets: Row[];
  canonicalSetCoins: Row[];
  userSets: Row[];
  userSetCoins: Row[];
  spotPrices: Row[];
}

function makeData(): FakeData {
  const coins = makeCoins();
  const canonicalSets = [
    { id: uuid(2, 1), name: 'Morgan Dollars', description: null, source: 'seed-template', templateVersion: 'v1' },
    { id: uuid(2, 2), name: 'Lincoln Wheat Cents', description: 'All of them', source: 'seed-template', templateVersion: 'v2' },
  ];
  const byName = (name: string) => coins.filter((c) => c.name === name && c.status === 'approved');
  const canonicalSetCoins = [
    ...byName('Morgan Dollar').map((c, i) => ({ id: uuid(3, i + 1), canonicalSetId: canonicalSets[0].id, coinId: c.id, position: i + 1 })),
    ...byName('Lincoln Wheat Cent').map((c, i) => ({ id: uuid(3, 100 + i), canonicalSetId: canonicalSets[1].id, coinId: c.id, position: i + 1 })),
  ];
  const userSets: Row[] = [];
  const userSetCoins: Row[] = [];
  const names = ['Wheat starter', 'my dimes', 'Ukraine 2022', 'alpha', 'Zeta set', 'beta dollars', 'Wheat full', 'Gamma'];
  for (let i = 0; i < 30; i++) {
    const id = uuid(4, i + 1);
    userSets.push({
      id,
      userId: `user-${i % 4}`,
      name: `${names[i % names.length]} ${i}`,
      minGrade: null,
      circulationOnly: i % 2 === 0,
      shareProgress: i % 4 < 2,
      clonedFromCanonicalId: i % 3 === 0 ? canonicalSets[i % 2].id : null,
      clonedFromUserSetId: i % 3 === 1 && i > 1 ? uuid(4, i - 1) : null,
      createdAt: new Date(BASE_DATE.getTime() + (i % 7) * 86_400_000),
      updatedAt: BASE_DATE,
    });
    const picks = coins.filter((_, k) => (k + i) % (5 + (i % 4)) === 0).slice(0, i % 9);
    picks.forEach((c, k) => userSetCoins.push({ id: uuid(5, i * 100 + k), userSetId: id, coinId: c.id, position: k + 1 }));
  }
  const spotPrices = [
    { metal: 'silver', pricePerOztUsd: '30.0000', fetchedAt: new Date() },
    { metal: 'gold', pricePerOztUsd: '2600.0000', fetchedAt: new Date() },
  ];
  return { coins, canonicalSets, canonicalSetCoins, userSets, userSetCoins, spotPrices };
}

// ---------------------------------------------------------------------------------------------------------------
// A fake Prisma client that understands the shapes these routes send, and counts every call
// ---------------------------------------------------------------------------------------------------------------

function lower(value: unknown): string {
  return String(value).toLowerCase();
}

function matchesString(value: unknown, cond: unknown): boolean {
  if (cond === null || typeof cond !== 'object') return value === cond;
  const c = cond as { equals?: string; contains?: string; mode?: string; not?: unknown; in?: unknown[] };
  if ('not' in c) return c.not === null ? value != null : value !== c.not;
  if (c.in) return c.in.includes(value);
  const insensitive = c.mode === 'insensitive';
  if (c.equals !== undefined) return insensitive ? lower(value) === lower(c.equals) : value === c.equals;
  if (c.contains !== undefined) return insensitive ? lower(value).includes(lower(c.contains)) : String(value).includes(c.contains);
  return true;
}

function matchesWhere(row: Row, where: Row | undefined): boolean {
  if (!where) return true;
  return Object.entries(where).every(([key, cond]) => {
    if (key === 'OR') return (cond as Row[]).some((w) => matchesWhere(row, w));
    if (key === 'AND') return (cond as Row[]).every((w) => matchesWhere(row, w));
    if (key === 'ownerships') return true; // signed-in hideOwned: nobody owns anything in this fake
    if (key === 'year' && cond && typeof cond === 'object') {
      const c = cond as { gte?: number; lte?: number };
      const year = row.year as number;
      return (c.gte === undefined || year >= c.gte) && (c.lte === undefined || year <= c.lte);
    }
    return matchesString(row[key], cond);
  });
}

function compareBy(orderBy: Row[] | Row | undefined, extra: (row: Row, key: string) => unknown) {
  const list = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
  return (a: Row, b: Row): number => {
    for (const entry of list) {
      const [key, dir] = Object.entries(entry)[0];
      const direction = typeof dir === 'object' ? (dir as { _count: string })._count : (dir as string);
      const va = extra(a, key) as number | string | Date;
      const vb = extra(b, key) as number | string | Date;
      const x = va instanceof Date ? va.getTime() : va;
      const y = vb instanceof Date ? vb.getTime() : vb;
      if (x < y) return direction === 'desc' ? 1 : -1;
      if (x > y) return direction === 'desc' ? -1 : 1;
    }
    return 0;
  };
}

function pick(row: Row, select: Row | undefined): Row {
  if (!select) return { ...row };
  const out: Row = {};
  for (const [key, on] of Object.entries(select)) if (on === true) out[key] = row[key];
  return out;
}

function page<T>(rows: T[], args: { skip?: number; take?: number }): T[] {
  const start = args.skip ?? 0;
  return args.take === undefined ? rows.slice(start) : rows.slice(start, start + args.take);
}

function makeFakePrisma(data: FakeData) {
  const coinById = (id: unknown) => data.coins.find((c) => c.id === id);
  const fullCoin = (id: unknown) => {
    const coin = coinById(id);
    return coin ? { ...coin } : coin;
  };
  // `include: { coins: { include: { coin: true | { select } } } }`, as Prisma would answer it.
  const slotCoin = (id: unknown, args: Row) => {
    const coinArg = (((args.include as Row)?.coins as Row)?.include as Row)?.coin;
    const coin = fullCoin(id);
    return coin && typeof coinArg === 'object' ? pick(coin, (coinArg as Row).select as Row) : coin;
  };
  const userSetCoinCount = (set: Row) => data.userSetCoins.filter((s) => s.userSetId === set.id).length;

  const models = {
    coin: {
      findMany: async (args: Row = {}) => {
        let rows = data.coins.filter((c) => matchesWhere(c, args.where as Row));
        if (args.distinct) {
          const field = (args.distinct as string[])[0];
          const seen = new Set<unknown>();
          rows = rows.filter((r) => (seen.has(r[field]) ? false : (seen.add(r[field]), true)));
        }
        rows = [...rows].sort(compareBy(args.orderBy as Row[], (r, k) => r[k]));
        return page(rows, args as { skip?: number; take?: number }).map((r) => pick(r, args.select as Row));
      },
      count: async (args: Row = {}) => data.coins.filter((c) => matchesWhere(c, args.where as Row)).length,
      findUnique: async (args: Row) => {
        const coin = coinById((args.where as Row).id);
        return coin ? pick(coin, args.select as Row) : null;
      },
    },
    canonicalSet: {
      findMany: async (args: Row = {}) =>
        [...data.canonicalSets]
          .sort(compareBy(args.orderBy as Row, (r, k) => r[k]))
          .map((set) => ({
            ...set,
            _count: { coins: data.canonicalSetCoins.filter((s) => s.canonicalSetId === set.id).length },
          })),
      findUnique: async (args: Row) => {
        const set = data.canonicalSets.find((s) => s.id === (args.where as Row).id);
        if (!set) return null;
        const coins = data.canonicalSetCoins
          .filter((s) => s.canonicalSetId === set.id)
          .sort((a, b) => (a.position as number) - (b.position as number))
          .map((slot) => ({ ...slot, coin: slotCoin(slot.coinId, args) }));
        return { ...set, coins };
      },
    },
    userSet: {
      findMany: async (args: Row = {}) => {
        let rows = data.userSets.filter((s) => matchesWhere(s, args.where as Row));
        rows = [...rows].sort(
          compareBy(args.orderBy as Row[], (r, k) => (k === 'coins' ? userSetCoinCount(r) : r[k])),
        );
        rows = page(rows, args as { skip?: number; take?: number });
        if (args.select) return rows.map((r) => pick(r, args.select as Row));
        return rows.map((r) => ({ ...r, _count: { coins: userSetCoinCount(r) } }));
      },
      count: async (args: Row = {}) => data.userSets.filter((s) => matchesWhere(s, args.where as Row)).length,
      findUnique: async (args: Row) => {
        const set = data.userSets.find((s) => s.id === (args.where as Row).id);
        if (!set) return null;
        const coins = data.userSetCoins
          .filter((s) => s.userSetId === set.id)
          .sort((a, b) => (a.position as number) - (b.position as number))
          .map((slot) => ({ ...slot, coin: slotCoin(slot.coinId, args) }));
        return { ...set, coins };
      },
    },
    spotPrice: {
      findFirst: async (args: Row) => {
        const metal = (args.where as Row).metal;
        const row = data.spotPrices.filter((p) => p.metal === metal).sort((a, b) => (b.fetchedAt as Date).getTime() - (a.fetchedAt as Date).getTime())[0];
        return row ? { pricePerOztUsd: row.pricePerOztUsd, fetchedAt: row.fetchedAt } : null;
      },
    },
    // Signed-in viewer fields on GET /catalog.
    ownership: { findMany: async () => [] },
    userSetCoin: { findMany: async () => [] },
  };

  const calls: string[] = [];
  let failNext = 0;
  const counted: Record<string, Record<string, (...args: unknown[]) => Promise<unknown>>> = {};
  for (const [model, methods] of Object.entries(models)) {
    counted[model] = {};
    for (const [name, fn] of Object.entries(methods)) {
      counted[model][name] = async (...args: unknown[]) => {
        calls.push(`${model}.${name}`);
        if (failNext > 0) {
          failNext -= 1;
          throw new Error('database unavailable');
        }
        return (fn as (...a: unknown[]) => Promise<unknown>)(...args);
      };
    }
  }
  // The catalog's name search: `SELECT "id" FROM "Coin" WHERE …`, passed as a Prisma.Sql or as a tagged
  // template. Only the word patterns ('% word%') and the year are honoured, which is enough to tell answers apart.
  const flatten = (value: unknown): unknown[] =>
    typeof value === 'object' && value !== null && 'values' in value
      ? (value as { values: unknown[] }).values.flatMap(flatten)
      : [value];
  const queryRaw = async (first: unknown, ...rest: unknown[]) => {
    calls.push('$queryRaw');
    if (failNext > 0) {
      failNext -= 1;
      throw new Error('database unavailable');
    }
    const values = Array.isArray(first) ? rest.flatMap(flatten) : flatten(first);
    const words = values.flatMap((v) => {
      const match = typeof v === 'string' ? /^% ([a-z0-9]+)%$/.exec(v) : null;
      return match ? [match[1]] : [];
    });
    const years = values.filter((v) => typeof v === 'number');
    return data.coins
      .filter((coin) => {
        const haystack = ` ${lower(coin.name)} ${lower(coin.denomination)} ${lower(coin.country)}`;
        return words.every((w) => haystack.includes(` ${w}`)) && (years.length === 0 || years.some((year) => year === coin.year));
      })
      .map((coin) => ({ id: coin.id }));
  };

  return {
    prisma: { ...counted, $queryRaw: queryRaw },
    calls,
    queryCount: () => calls.length,
    failNextQueries: (n: number) => {
      failNext = n;
    },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The app
// ---------------------------------------------------------------------------------------------------------------

/** Stands in for passport: `Authorization: Bearer signed-in-user` is a valid token, anything else isn't. */
class FakeOptionalJwtGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{ headers: Record<string, string>; user?: unknown }>();
    if (req.headers.authorization === USER_TOKEN) req.user = { userId: 'user-0', email: 'u@example.com', role: 'user' };
    return true;
  }
}

interface TestApp {
  app: NestExpressApplication;
  db: ReturnType<typeof makeFakePrisma>;
  data: FakeData;
  cache: PublicCacheService;
  get: (path: string, headers?: Record<string, string>) => Promise<request.Response>;
}

async function buildApp(settings: Partial<PublicCacheSettings>, data: FakeData = makeData()): Promise<TestApp> {
  const db = makeFakePrisma(data);
  const moduleRef = await Test.createTestingModule({
    controllers: [CatalogController, SetsController],
    providers: [
      CatalogService,
      SetsService,
      PublicCacheService,
      { provide: PUBLIC_CACHE_SETTINGS, useValue: { ...DEFAULT_PUBLIC_CACHE_SETTINGS, ...settings } },
      { provide: PrismaService, useValue: db.prisma },
    ],
  })
    .overrideGuard(OptionalJwtAuthGuard)
    .useClass(FakeOptionalJwtGuard)
    .compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>({ logger: false });
  configureApp(app);
  await app.init();
  const get = async (path: string, headers: Record<string, string> = {}) => {
    const res = await request(app.getHttpServer()).get(`${API}${path}`).set(headers);
    return res;
  };
  return { app, db, data, cache: app.get(PublicCacheService), get };
}

const approvedIds = (data: FakeData) => data.coins.filter((c) => c.status === 'approved').map((c) => c.id as string);

/** Filters, sorts and pages for GET /catalog. */
const CATALOG_QUERIES = [
  '',
  '?page=2',
  '?page=3&limit=50',
  '?limit=500',
  '?sort=year_desc',
  '?sort=name_asc&page=4',
  '?country=USA',
  '?country=usa&sort=year_desc&page=2',
  '?country=Ukraine&denomination=5%20Kopiyok',
  '?denomination=Dime&denomination=Cent',
  '?denomination=Cent&denomination=Dime',
  '?denomination=%20Dime%20&denomination=',
  '?name=wheat',
  '?name=Morgan&yearMin=1920&yearMax=1930',
  '?yearMin=1940',
  '?yearMax=1905&sort=name_asc',
  '?keyDateOnly=true',
  '?keyDateOnly=false&country=Canada',
  '?hideOwned=true&submittedByMe=true',
  '?country=Nowhere',
  '?page=99',
];

const FACETS_QUERIES = ['', '?country=USA', '?country=%20Ukraine%20', '?country=nowhere'];

const PUBLIC_SET_QUERIES = [
  '',
  '?page=2&limit=5',
  '?limit=500',
  '?sort=coins_desc',
  '?sort=name_asc',
  '?sort=name_asc&page=2&limit=7',
  '?q=wheat',
  '?q=%20WHEAT%20&sort=name_asc',
  '?origin=checklist',
  '?origin=collector&sort=coins_desc',
  '?origin=blank&q=a',
  '?q=nothing-matches',
];

function allPublicPaths(data: FakeData): string[] {
  return [
    ...CATALOG_QUERIES.map((q) => `/catalog${q}`),
    ...FACETS_QUERIES.map((q) => `/catalog/facets${q}`),
    '/sets/canonical',
    ...data.canonicalSets.map((s) => `/sets/canonical/${s.id as string}`),
    ...PUBLIC_SET_QUERIES.map((q) => `/sets/public${q}`),
    ...data.userSets.map((s) => `/sets/public/${s.id as string}`),
    ...data.coins.slice(0, 40).map((c) => `/catalog/${c.id as string}`),
  ];
}

describe('public routes served from the cache', () => {
  let cached: TestApp;

  beforeEach(async () => {
    cached = await buildApp({ enabled: true });
  });

  afterEach(async () => {
    await cached.app.close();
  });

  it('after warm-up, 200 mixed anonymous requests, including coins never opened before, run 0 queries', async () => {
    // Warm-up: the list and set routes once each, and one coin page (which loads every approved coin).
    const warmUp = [
      ...CATALOG_QUERIES.map((q) => `/catalog${q}`),
      ...FACETS_QUERIES.map((q) => `/catalog/facets${q}`),
      '/sets/canonical',
      ...cached.data.canonicalSets.map((s) => `/sets/canonical/${s.id as string}`),
      ...PUBLIC_SET_QUERIES.map((q) => `/sets/public${q}`),
      ...cached.data.userSets.map((s) => `/sets/public/${s.id as string}`),
      `/catalog/${approvedIds(cached.data)[0]}`,
    ];
    for (const path of warmUp) expect((await cached.get(path)).status).toBe(200);
    expect(cached.db.queryCount()).toBeGreaterThan(0);

    // 200 requests: every list and set route again, mixed with 120 coin pages that were never opened.
    const neverOpened = approvedIds(cached.data).slice(1, 121);
    const lists = warmUp.slice(0, -1);
    const mixed: string[] = [];
    for (let i = 0; mixed.length < 200; i++) {
      mixed.push(i % 5 < 3 && neverOpened.length > 0 ? `/catalog/${neverOpened.shift() as string}` : lists[i % lists.length]);
    }
    expect(mixed).toHaveLength(200);
    expect(mixed.filter((p) => /^\/catalog\/[0-9a-f-]{36}$/.test(p))).toHaveLength(120);

    const before = cached.db.queryCount();
    const statuses: number[] = [];
    // 20 at a time: concurrent, without running the test server out of sockets.
    for (let i = 0; i < mixed.length; i += 20) {
      statuses.push(...(await Promise.all(mixed.slice(i, i + 20).map(async (path) => (await cached.get(path)).status))));
    }

    expect(statuses.every((status) => status === 200)).toBe(true);
    expect(cached.db.calls.slice(before)).toEqual([]);
  });

  it('answers exactly like the uncached app for a range of filters, sorts and pages', async () => {
    const data = makeData();
    const withCache = await buildApp({ enabled: true }, data);
    const withoutCache = await buildApp({ enabled: false }, data);
    try {
      const paths = allPublicPaths(data);
      // Twice through the cached app: the first answer is computed, the second comes from memory.
      for (let round = 0; round < 2; round++) {
        for (const path of paths) {
          const a = await withCache.get(path);
          const b = await withoutCache.get(path);
          expect({ path, status: a.status, body: a.body }).toEqual({ path, status: b.status, body: b.body });
        }
      }
      // Distinct queries give distinct answers (so equality above means something).
      const pages = new Set(
        await Promise.all(CATALOG_QUERIES.slice(0, 6).map(async (q) => JSON.stringify((await withCache.get(`/catalog${q}`)).body))),
      );
      expect(pages.size).toBe(6);
    } finally {
      await withCache.app.close();
      await withoutCache.app.close();
    }
  });

  it('runs the matcher once for an anonymous name search, then answers from memory', async () => {
    const morgan = await cached.get('/catalog?name=Morgan');
    const caribou = await cached.get('/catalog?name=Caribou');
    expect(cached.db.calls.filter((call) => call === '$queryRaw')).toHaveLength(2);
    expect(new Set((morgan.body.items as Row[]).map((c) => c.name))).toEqual(new Set(['Morgan Dollar']));
    expect(new Set((caribou.body.items as Row[]).map((c) => c.name))).toEqual(new Set(['Caribou Quarter']));

    const before = cached.db.queryCount();
    expect((await cached.get('/catalog?name=Morgan')).body).toEqual(morgan.body);
    // A search with nothing readable is empty and needs no query at all.
    const unreadable = await cached.get('/catalog?name=%D0%9E%D0%B4%D0%B5%D1%81%D0%B0');
    expect(unreadable.body).toEqual({ items: [], page: 1, limit: 20, total: 0 });
    expect(cached.db.queryCount()).toBe(before);
  });

  it('shares one entry between queries that differ only in what the API ignores or normalizes', async () => {
    await cached.get('/catalog?denomination=Dime&denomination=Cent');
    const before = cached.db.queryCount();
    await cached.get('/catalog?denomination=Cent&denomination=Dime&denomination=%20');
    await cached.get('/catalog?denomination=Dime&denomination=Cent&hideOwned=true&submittedByMe=true');
    await cached.get('/catalog?denomination=Dime&denomination=Cent&limit=20&page=1&sort=year_asc');
    expect(cached.db.queryCount()).toBe(before);

    await cached.get('/sets/public?q=wheat');
    const afterSets = cached.db.queryCount();
    await cached.get('/sets/public?q=%20wheat%20&page=1&limit=20&sort=newest');
    expect(cached.db.queryCount()).toBe(afterSets);
  });

  it('runs the queries for a signed-in request and never stores its answer', async () => {
    const paths = allPublicPaths(cached.data);
    for (const path of paths) {
      const before = cached.db.queryCount();
      const res = await cached.get(path, { Authorization: USER_TOKEN });
      expect({ path, status: res.status }).toEqual({ path, status: 200 });
      expect({ path, queried: cached.db.queryCount() > before }).toEqual({ path, queried: true });
    }
    // Nothing was stored for anonymous callers…
    expect(cached.cache.stats().responses.entries).toBe(0);
    expect(cached.cache.stats().pinned.entries).toBe(0);
    // …so the first anonymous request still queries.
    const before = cached.db.queryCount();
    await cached.get('/catalog');
    expect(cached.db.queryCount()).toBeGreaterThan(before);
  });

  it('never serves a signed-in request from memory, even when the anonymous answer is cached', async () => {
    const paths = allPublicPaths(cached.data);
    for (const path of paths) await cached.get(path);
    for (const path of paths) {
      for (const headers of [{ Authorization: USER_TOKEN }, { Authorization: 'Bearer expired-or-invalid' }]) {
        const before = cached.db.queryCount();
        await cached.get(path, headers);
        expect({ path, headers, queried: cached.db.queryCount() > before }).toEqual({ path, headers, queried: true });
      }
    }
  });

  it('gives a signed-in GET /catalog its viewer fields, and anonymous callers none', async () => {
    const signedIn = await cached.get('/catalog', { Authorization: USER_TOKEN });
    const anonymous = await cached.get('/catalog');
    expect(signedIn.body.items[0]).toHaveProperty('owned', false);
    expect(signedIn.body.items[0]).toHaveProperty('inSetsCount', 0);
    expect(anonymous.body.items[0]).not.toHaveProperty('owned');
    expect(anonymous.body.items[0]).not.toHaveProperty('inSetsCount');
  });

  it('reads a coin that is not approved (or not in memory) from the database, as before', async () => {
    const pending = cached.data.coins.find((c) => c.status === 'pending') as Row;
    await cached.get(`/catalog/${approvedIds(cached.data)[0]}`);

    const before = cached.db.queryCount();
    const res = await cached.get(`/catalog/${pending.id as string}`);
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('pending');
    expect(cached.db.calls.slice(before)).toEqual(['coin.findUnique']);

    const missing = await cached.get('/catalog/3fa85f64-5717-4562-b3fc-2c963f66afa6');
    expect(missing.status).toBe(404);
  });

  it('returns a coin page with exactly the catalog columns plus melt', async () => {
    const silver = cached.data.coins.find((c) => c.metal === 'silver' && c.status === 'approved') as Row;
    const res = await cached.get(`/catalog/${silver.id as string}`);
    expect(Object.keys(res.body).sort()).toEqual([...Object.keys(CATALOG_COIN_SELECT), 'melt'].sort());
    expect(res.body).not.toHaveProperty('submittedByUserId');
    expect(res.body.melt).toEqual({
      metal: 'silver',
      valueUsd: Math.round(0.0723 * 30 * 100) / 100,
      spot: expect.objectContaining({ pricePerOztUsd: 30, stale: false }),
    });
  });

  it('computes melt from the prices in memory, so a cached set shows new prices after the daily reload', async () => {
    const morgans = `/sets/canonical/${cached.data.canonicalSets[0].id as string}`;
    const coinPath = `/catalog/${(cached.data.coins.find((c) => c.metal === 'silver' && c.status === 'approved') as Row).id as string}`;
    expect((await cached.get(morgans)).body.coins[0].coin.melt.spot.pricePerOztUsd).toBe(30);
    expect((await cached.get(coinPath)).body.melt.spot.pricePerOztUsd).toBe(30);

    cached.data.spotPrices.push({ metal: 'silver', pricePerOztUsd: '40.0000', fetchedAt: new Date() });
    await cached.cache.reloadSpotPrices();

    const before = cached.db.queryCount();
    expect((await cached.get(morgans)).body.coins[0].coin.melt.spot.pricePerOztUsd).toBe(40);
    expect((await cached.get(coinPath)).body.melt.spot.pricePerOztUsd).toBe(40);
    expect(cached.db.queryCount()).toBe(before);
  });

  it('marks melt stale at request time once the cached price passes 72 hours', async () => {
    let clock = Date.now();
    const app = await buildApp({ enabled: true, now: () => clock });
    try {
      const priceTime = new Date(clock - 71 * 3_600_000);
      app.data.spotPrices.splice(0, app.data.spotPrices.length, { metal: 'silver', pricePerOztUsd: '30.0000', fetchedAt: priceTime });
      const silver = app.data.coins.find((c) => c.metal === 'silver' && c.status === 'approved') as Row;
      expect((await app.get(`/catalog/${silver.id as string}`)).body.melt.spot.stale).toBe(false);
      clock += 2 * 3_600_000;
      const before = app.db.queryCount();
      expect((await app.get(`/catalog/${silver.id as string}`)).body.melt.spot.stale).toBe(true);
      expect(app.db.queryCount()).toBe(before);
    } finally {
      await app.app.close();
    }
  });

  it('loads again after 24 hours', async () => {
    let clock = Date.now();
    const app = await buildApp({ enabled: true, now: () => clock });
    try {
      const coin = `/catalog/${approvedIds(app.data)[5]}`;
      for (const path of ['/catalog', '/sets/public', coin]) await app.get(path);
      clock += DAY_MS - 1;
      let before = app.db.queryCount();
      for (const path of ['/catalog', '/sets/public', coin]) await app.get(path);
      expect(app.db.queryCount()).toBe(before);

      clock += 1;
      before = app.db.queryCount();
      for (const path of ['/catalog', '/sets/public', coin]) await app.get(path);
      expect(app.db.calls.slice(before)).toEqual(
        expect.arrayContaining(['coin.findMany', 'coin.count', 'userSet.findMany', 'userSet.count']),
      );
    } finally {
      await app.app.close();
    }
  });

  it('shows a changed coin after invalidate("coins") in the list, the coin page and set details', async () => {
    const coin = cached.data.coins.find((c) => c.name === 'Morgan Dollar' && c.status === 'approved') as Row;
    const paths = [`/catalog/${coin.id as string}`, '/catalog?name=Morgan', `/sets/canonical/${cached.data.canonicalSets[0].id as string}`];
    for (const path of paths) await cached.get(path);

    coin.obverseImageUrl = 'https://img.example/new-photo.jpg';
    expect((await cached.get(paths[0])).body.obverseImageUrl).not.toBe('https://img.example/new-photo.jpg');

    cached.cache.invalidate('coins');
    expect((await cached.get(paths[0])).body.obverseImageUrl).toBe('https://img.example/new-photo.jpg');
    expect((await cached.get(paths[1])).body.items.find((c: Row) => c.id === coin.id).obverseImageUrl).toBe(
      'https://img.example/new-photo.jpg',
    );
    expect((await cached.get(paths[2])).body.coins.find((s: Row) => (s.coin as Row).id === coin.id).coin.obverseImageUrl).toBe(
      'https://img.example/new-photo.jpg',
    );
  });

  it('invalidate("user-sets") refreshes the public set list and details but keeps the catalog', async () => {
    const set = cached.data.userSets[0];
    for (const path of ['/catalog', '/sets/public?q=renamed', `/sets/public/${set.id as string}`]) await cached.get(path);

    set.name = 'renamed set';
    cached.cache.invalidate('user-sets');

    const before = cached.db.queryCount();
    await cached.get('/catalog');
    expect(cached.db.queryCount()).toBe(before);
    expect((await cached.get('/sets/public?q=renamed')).body.total).toBe(1);
    expect((await cached.get(`/sets/public/${set.id as string}`)).body.name).toBe('renamed set');
  });

  it('gives simultaneous first requests one load per route', async () => {
    const coins = approvedIds(cached.data).slice(0, 30).map((id) => `/catalog/${id}`);
    await Promise.all([...Array(20).fill('/catalog?country=USA'), ...coins].map((path) => cached.get(path)));
    const counts = cached.db.calls.reduce<Record<string, number>>((acc, call) => ({ ...acc, [call]: (acc[call] ?? 0) + 1 }), {});
    // GET /catalog: one findMany + one count; the 30 coin pages (copper cents, so no spot price): one snapshot findMany.
    expect(counts).toEqual({ 'coin.findMany': 2, 'coin.count': 1 });

    // Simultaneous first requests for silver coins share one spot price load (one query per metal).
    const silver = cached.data.coins.filter((c) => c.metal === 'silver' && c.status === 'approved').slice(0, 20);
    await Promise.all(silver.map((c) => cached.get(`/catalog/${c.id as string}`)));
    expect(cached.db.calls.filter((call) => call === 'spotPrice.findFirst')).toHaveLength(2);
  });

  it('does not keep a failed load: the request fails, the next one queries again and succeeds', async () => {
    cached.db.failNextQueries(1);
    expect((await cached.get('/sets/canonical')).status).toBe(500);
    const before = cached.db.queryCount();
    const res = await cached.get('/sets/canonical');
    expect(res.status).toBe(200);
    expect(cached.db.queryCount()).toBe(before + 1);
    // Now it's kept.
    await cached.get('/sets/canonical');
    expect(cached.db.queryCount()).toBe(before + 1);
  });

  it("never shows a coin's submitter id, rejection reason or submission source on a set page, cached or not", async () => {
    const pending = cached.data.coins.find((c) => c.status === 'pending') as Row;
    Object.assign(pending, { rejectionReason: 'Duplicate', submissionSource: 'import' });
    const set = cached.data.userSets[3];
    cached.data.userSetCoins.push({ id: uuid(5, 99_999), userSetId: set.id, coinId: pending.id, position: 99 });
    const checklist = `/sets/canonical/${cached.data.canonicalSets[0].id as string}`;
    const publicSet = `/sets/public/${set.id as string}`;

    const requests: Array<Record<string, string>> = [{}, {}, { Authorization: USER_TOKEN }];
    for (const headers of requests) {
      for (const path of [checklist, publicSet]) {
        const res = await cached.get(path, headers);
        expect(res.status).toBe(200);
        for (const slot of res.body.coins as Row[]) {
          const coin = slot.coin as Row;
          expect(Object.keys(coin).filter((key) => key !== 'melt').sort()).toEqual(Object.keys(CATALOG_COIN_SELECT).sort());
          expect(coin).not.toHaveProperty('submittedByUserId');
          expect(coin).not.toHaveProperty('rejectionReason');
          expect(coin).not.toHaveProperty('submissionSource');
        }
      }
    }
    const res = await cached.get(publicSet);
    expect((res.body.coins as Row[]).some((slot) => (slot.coin as Row).id === pending.id)).toBe(true);
  });

  it("never sends an owner's circulationOnly on a public set route, cached or not", async () => {
    // Sets with the switch on (even index) and off (odd index).
    expect(cached.data.userSets[0].circulationOnly).toBe(true);
    expect(cached.data.userSets[1].circulationOnly).toBe(false);

    const details = cached.data.userSets.slice(0, 4).map((s) => `/sets/public/${s.id as string}`);
    const paths = ['/sets/public?limit=100', '/sets/public?sort=name_asc&limit=100', ...details];
    // Twice anonymously (computed, then from memory), then as a signed-in caller who owns some of them.
    const requests: Array<Record<string, string>> = [{}, {}, { Authorization: USER_TOKEN }];
    for (const headers of requests) {
      for (const path of paths) {
        const res = await cached.get(path, headers);
        expect({ path, status: res.status }).toEqual({ path, status: 200 });
        const bodies = (res.body.items ?? [res.body]) as Row[];
        expect(bodies.length).toBeGreaterThan(0);
        for (const body of bodies) {
          expect(body).toHaveProperty('name');
          expect(body).not.toHaveProperty('circulationOnly');
        }
      }
    }
  });

  it("never sends an owner's shareProgress on a public set route, cached or not", async () => {
    // Sharing on for the first two sets of every four, off for the other two.
    expect(cached.data.userSets[0].shareProgress).toBe(true);
    expect(cached.data.userSets[2].shareProgress).toBe(false);

    const details = cached.data.userSets.slice(0, 4).map((s) => `/sets/public/${s.id as string}`);
    const paths = [
      '/sets/public?limit=100',
      '/sets/public?sort=name_asc&limit=100',
      '/sets/public?sort=coins_desc&limit=100',
      '/sets/public?origin=blank&limit=100',
      ...details,
    ];
    const requests: Array<Record<string, string>> = [{}, {}, { Authorization: USER_TOKEN }];
    for (const headers of requests) {
      for (const path of paths) {
        const res = await cached.get(path, headers);
        expect({ path, status: res.status }).toEqual({ path, status: 200 });
        const bodies = (res.body.items ?? [res.body]) as Row[];
        expect(bodies.length).toBeGreaterThan(0);
        for (const body of bodies) {
          expect(body).toHaveProperty('name');
          expect(body).not.toHaveProperty('shareProgress');
        }
      }
    }
  });

  it('does not cache a 404', async () => {
    const missing = '/sets/public/3fa85f64-5717-4562-b3fc-2c963f66afa6';
    expect((await cached.get(missing)).status).toBe(404);
    const before = cached.db.queryCount();
    expect((await cached.get(missing)).status).toBe(404);
    expect(cached.db.queryCount()).toBe(before + 1);
  });

  it('with PUBLIC_CACHE=off, every request queries', async () => {
    const off = await buildApp({ enabled: false });
    try {
      for (const path of allPublicPaths(off.data)) {
        const before = off.db.queryCount();
        await off.get(path);
        await off.get(path);
        expect({ path, queries: off.db.queryCount() - before > 0 }).toEqual({ path, queries: true });
      }
      expect(off.cache.stats().responses.entries).toBe(0);
    } finally {
      await off.app.close();
    }
  });
});
