/**
 * Tests for: the public cache against a real Postgres (ADR 2026-12-25-public-reads-served-from-api-memory).
 *
 * The whole app (AppModule) with the cache on, its PrismaService wrapped by a Prisma query extension that counts
 * every query. Covers:
 * - after warm-up, 200 mixed anonymous requests, including 120 coin pages never opened before, run 0 queries
 * - cached answers equal an app with PUBLIC_CACHE=off, for filters, sorts and pages (real ILIKE and collation)
 * - signed-in requests always query
 * - writes through the API clear the cache: a set created, renamed and deleted; a submitted coin approved
 * - POST /cache/clear: 401 with a wrong secret, 204 and fresh data with the right one
 *
 * Every other e2e suite runs with the cache off (support/public-cache-off.js); this one turns it on. Suites run in
 * parallel against one database, so every exact check is scoped to this suite's own rows (a unique country and set
 * name token), table-wide values (`counts` on GET /sets/public, the facets' `countries`) are left out of the comparisons, and so is
 * `melt` (another suite's spot price rows can become the latest between two reads; the unit spec
 * public-routes-cache.spec.ts compares melt). Rows are deleted in afterAll.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const SECRET = 'e2e-cache-refresh-secret-0123456789';

interface CountingApp {
  app: NestExpressApplication;
  base: PrismaService;
  queries: () => number;
}

async function buildApp(cache: 'on' | 'off'): Promise<CountingApp> {
  process.env.PUBLIC_CACHE = cache;
  // Distinct X-Forwarded-For values below keep the 100-per-minute default limit out of the way.
  process.env.TRUST_PROXY_HOPS = '1';
  process.env.CACHE_REFRESH_SECRET = SECRET;
  const base = new PrismaService();
  let count = 0;
  const counted = base.$extends({
    query: {
      async $allOperations({ args, query }) {
        count += 1;
        return query(args);
      },
    },
  });
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(PrismaService)
    .useValue(counted)
    .compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>({ logger: ['error'] });
  configureApp(app);
  await app.init();
  return { app, base, queries: () => count };
}

let ip = 0;
const nextIp = () => {
  ip += 1;
  return `10.77.${Math.floor(ip / 250) % 250}.${(ip % 250) + 1}`;
};

function get(app: NestExpressApplication, path: string, headers: Record<string, string> = {}) {
  return request(app.getHttpServer())
    .get(`${API}${path}`)
    .set({ 'X-Forwarded-For': nextIp(), ...headers });
}

// Other suites' rows come and go in these between two reads: `counts` (GET /sets/public) and the
// facets' `countries` cover every row; `melt` follows the latest spot price row.
const TABLE_WIDE_KEYS = new Set(['melt', 'counts', 'countries']);

/** The body without what other suites can change between two reads (see the header). */
function comparable(body: unknown): unknown {
  return JSON.parse(JSON.stringify(body), (key, value) => (TABLE_WIDE_KEYS.has(key) ? undefined : value));
}

describe('Public cache (e2e)', () => {
  let cached: CountingApp;
  let uncached: CountingApp;

  const stamp = Date.now();
  const country = `E2E Cache ${stamp}`;
  const token = `cachetok${stamp}`;
  const email = `e2e-cache-${stamp}@example.com`;
  const adminEmail = `e2e-cache-admin-${stamp}@example.com`;
  const password = 'correct-horse-battery-staple';

  let userToken: string;
  let adminToken: string;
  let coinIds: string[] = [];
  let canonicalId: string;
  const setIds: string[] = [];

  async function register(app: NestExpressApplication, address: string): Promise<string> {
    await request(app.getHttpServer())
      .post(`${API}/auth/register`)
      .set('X-Forwarded-For', nextIp())
      .send({ email: address, password })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', nextIp())
      .send({ email: address, password })
      .expect(200);
    return login.body.accessToken as string;
  }

  beforeAll(async () => {
    cached = await buildApp('on');
    uncached = await buildApp('off');
    const prisma = cached.base;

    const denominations = ['Cent', 'Dime', 'Dollar'];
    await prisma.coin.createMany({
      data: Array.from({ length: 150 }, (_, i) => ({
        country,
        denomination: denominations[i % 3],
        year: 1800 + i,
        mintMark: i % 4 === 0 ? 'D' : '',
        variety: '',
        name: `${['Wheat', 'Mercury', 'morgan', 'Ärmel'][i % 4]} ${token}`,
        status: 'approved' as const,
        isKeyDate: i % 11 === 0,
        metal: i % 3 === 2 ? ('silver' as const) : ('none' as const),
        pureMetalOzt: i % 3 === 2 ? 0.7734 : null,
      })),
    });
    coinIds = (await prisma.coin.findMany({ where: { country }, select: { id: true }, orderBy: { year: 'asc' } })).map(
      (c) => c.id,
    );
    canonicalId = (
      await prisma.canonicalSet.create({
        data: {
          name: `Checklist ${token}`,
          source: 'seed-template',
          templateVersion: 'v1',
          coins: { create: coinIds.slice(0, 12).map((coinId, i) => ({ coinId, position: i + 1 })) },
        },
      })
    ).id;

    userToken = await register(cached.app, email);
    adminToken = await register(cached.app, adminEmail);
    await prisma.user.update({ where: { email: adminEmail }, data: { role: 'admin' } });
    const user = await prisma.user.findUniqueOrThrow({ where: { email } });
    for (const [i, name] of ['alpha', 'Beta', 'gamma'].entries()) {
      const set = await prisma.userSet.create({
        data: {
          userId: user.id,
          name: `${name} ${token}`,
          clonedFromCanonicalId: i === 0 ? canonicalId : null,
          coins: { create: coinIds.slice(i * 5, i * 5 + 3 + i).map((coinId, k) => ({ coinId, position: k + 1 })) },
        },
      });
      setIds.push(set.id);
    }
  }, 60_000);

  afterAll(async () => {
    const prisma = cached.base;
    await prisma.userSet.deleteMany({ where: { user: { email: { in: [email, adminEmail] } } } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalId } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: [email, adminEmail] } } });
    await cached.app.close();
    await uncached.app.close();
    await cached.base.$disconnect();
    await uncached.base.$disconnect();
    delete process.env.CACHE_REFRESH_SECRET;
    process.env.PUBLIC_CACHE = 'off';
  });

  const enc = encodeURIComponent;
  const catalogQueries = () => [
    `/catalog?country=${enc(country)}`,
    `/catalog?country=${enc(country.toLowerCase())}&page=2`,
    `/catalog?country=${enc(country)}&sort=year_desc&page=3&limit=10`,
    `/catalog?country=${enc(country)}&sort=name_asc&limit=100`,
    `/catalog?country=${enc(country)}&denomination=Dime&denomination=dollar`,
    `/catalog?name=${enc(`MORGAN ${token}`)}`,
    `/catalog?name=${enc(token)}&yearMin=1850&yearMax=1900`,
    `/catalog?country=${enc(country)}&keyDateOnly=true`,
    `/catalog?name=${enc(`ärmel ${token}`)}&sort=name_asc`,
    `/catalog?country=${enc(country)}&page=99`,
  ];
  const facetQueries = () => [`/catalog/facets?country=${enc(country)}`, `/catalog/facets?country=${enc(` ${country} `)}`];
  const publicSetQueries = () => [
    `/sets/public?q=${token}`,
    `/sets/public?q=${token}&sort=name_asc`,
    `/sets/public?q=${token}&sort=coins_desc&limit=2`,
    `/sets/public?q=${token}&sort=name_asc&page=2&limit=2`,
    `/sets/public?q=${token.toUpperCase()}&origin=checklist`,
    `/sets/public?q=${token}&origin=blank`,
  ];

  it('runs 0 queries for 200 mixed anonymous requests after warm-up, including coin pages never opened before', async () => {
    const lists = [
      ...catalogQueries(),
      ...facetQueries(),
      '/catalog',
      '/catalog/facets',
      '/sets/canonical',
      `/sets/canonical/${canonicalId}`,
      ...publicSetQueries(),
      ...setIds.map((id) => `/sets/public/${id}`),
    ];
    for (const path of [...lists, `/catalog/${coinIds[0]}`]) {
      expect({ path, status: (await get(cached.app, path)).status }).toEqual({ path, status: 200 });
    }

    const neverOpened = coinIds.slice(1, 121);
    const mixed: string[] = [];
    for (let i = 0; mixed.length < 200; i++) {
      mixed.push(i % 5 < 3 && neverOpened.length > 0 ? `/catalog/${neverOpened.shift() as string}` : lists[i % lists.length]);
    }
    expect(mixed.filter((p) => p.startsWith('/catalog/') && !p.includes('?') && !p.endsWith('facets'))).toHaveLength(120);

    const before = cached.queries();
    for (let i = 0; i < mixed.length; i += 20) {
      const statuses = await Promise.all(mixed.slice(i, i + 20).map(async (path) => (await get(cached.app, path)).status));
      expect(statuses.every((s) => s === 200)).toBe(true);
    }
    expect(cached.queries() - before).toBe(0);
  });

  it('answers like the uncached app for filters, sorts and pages', async () => {
    const paths = [
      ...catalogQueries(),
      ...facetQueries(),
      `/sets/canonical/${canonicalId}`,
      ...publicSetQueries(),
      ...setIds.map((id) => `/sets/public/${id}`),
      ...coinIds.slice(0, 15).map((id) => `/catalog/${id}`),
    ];
    for (let round = 0; round < 2; round++) {
      for (const path of paths) {
        const a = await get(cached.app, path);
        const b = await get(uncached.app, path);
        expect({ path, status: a.status, body: comparable(a.body) }).toEqual({ path, status: b.status, body: comparable(b.body) });
      }
    }
    // A coin page from memory has the same keys as from the database, melt included.
    const silver = coinIds[2];
    const a = await get(cached.app, `/catalog/${silver}`);
    const b = await get(uncached.app, `/catalog/${silver}`);
    expect(Object.keys(a.body).sort()).toEqual(Object.keys(b.body).sort());
  });

  it('always queries for a signed-in request', async () => {
    for (const path of [`/catalog?country=${enc(country)}`, `/catalog/${coinIds[3]}`, `/sets/public?q=${token}`, '/sets/canonical']) {
      await get(cached.app, path);
      for (let i = 0; i < 2; i++) {
        const before = cached.queries();
        expect((await get(cached.app, path, { Authorization: `Bearer ${userToken}` })).status).toBe(200);
        expect({ path, queried: cached.queries() > before }).toEqual({ path, queried: true });
      }
    }
  });

  it('shows set changes made through the API at once', async () => {
    const list = `/sets/public?q=${token}`;
    const total = async () => (await get(cached.app, list)).body.total as number;
    expect(await total()).toBe(3);

    const created = await request(cached.app.getHttpServer())
      .post(`${API}/sets`)
      .set({ Authorization: `Bearer ${userToken}`, 'X-Forwarded-For': nextIp() })
      .send({ name: `delta ${token}`, cloneFrom: { type: 'user', id: setIds[1] } })
      .expect(201);
    setIds.push(created.body.id);
    expect(await total()).toBe(4);

    await request(cached.app.getHttpServer())
      .patch(`${API}/sets/${created.body.id}`)
      .set({ Authorization: `Bearer ${userToken}`, 'X-Forwarded-For': nextIp() })
      .send({ name: `renamed ${token}` })
      .expect(200);
    expect((await get(cached.app, `/sets/public/${created.body.id}`)).body.name).toBe(`renamed ${token}`);

    await request(cached.app.getHttpServer())
      .delete(`${API}/sets/${created.body.id}`)
      .set({ Authorization: `Bearer ${userToken}`, 'X-Forwarded-For': nextIp() })
      .expect(200);
    expect(await total()).toBe(3);
    expect((await get(cached.app, `/sets/public/${created.body.id}`)).status).toBe(404);
  });

  it('shows a coin approved in review at once, in the list and on its page', async () => {
    const list = `/catalog?country=${enc(country)}&denomination=Crown`;
    expect((await get(cached.app, list)).body.total).toBe(0);
    await get(cached.app, `/catalog/${coinIds[0]}`); // the snapshot is loaded

    const submitted = await request(cached.app.getHttpServer())
      .post(`${API}/catalog`)
      .set({ Authorization: `Bearer ${userToken}`, 'X-Forwarded-For': nextIp() })
      .send({ country, denomination: 'Crown', year: 1999, name: `Crown ${token}` })
      .expect(201);
    expect((await get(cached.app, list)).body.total).toBe(0);
    expect((await get(cached.app, `/catalog/${submitted.body.id}`)).body.status).toBe('pending');

    await request(cached.app.getHttpServer())
      .patch(`${API}/admin/coins/${submitted.body.id}`)
      .set({ Authorization: `Bearer ${adminToken}`, 'X-Forwarded-For': nextIp() })
      .send({ status: 'approved' })
      .expect(200);

    expect((await get(cached.app, list)).body.total).toBe(1);
    const before = cached.queries();
    expect((await get(cached.app, `/catalog/${submitted.body.id}`)).body.status).toBe('approved');
    // Served from the reloaded snapshot: one query to load it, then none.
    await get(cached.app, `/catalog/${submitted.body.id}`);
    expect(cached.queries() - before).toBe(1);
  });

  it('POST /cache/clear refuses a wrong secret and clears everything with the right one', async () => {
    const page = `/catalog/${coinIds[4]}`;
    await get(cached.app, page);
    await cached.base.coin.update({ where: { id: coinIds[4] }, data: { obverseImageUrl: `https://img.example/${token}.jpg` } });
    expect((await get(cached.app, page)).body.obverseImageUrl).toBeNull();

    await request(cached.app.getHttpServer())
      .post(`${API}/cache/clear`)
      .set({ Authorization: 'Bearer wrong', 'X-Forwarded-For': nextIp() })
      .expect(401);
    expect((await get(cached.app, page)).body.obverseImageUrl).toBeNull();

    await request(cached.app.getHttpServer())
      .post(`${API}/cache/clear`)
      .set({ Authorization: `Bearer ${SECRET}`, 'X-Forwarded-For': nextIp() })
      .expect(204);
    expect((await get(cached.app, page)).body.obverseImageUrl).toBe(`https://img.example/${token}.jpg`);
  });
});
