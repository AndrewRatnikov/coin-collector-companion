/**
 * Tests for: GET /sets/public with q, origin, sort and counts (e2e)
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract (API: GET /api/v1/sets/public, Test notes)
 * Covers criteria: #1, #2, #3, #4, #5, #6 (from runs/run_20261130_224602/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB shared with other suites).
 * The rows are isolated with a unique name token passed in `q`. Origin counts are asserted as deltas (before and
 * after inserting) and as "identical with and without q / origin", never as absolute values. Everything created
 * here is deleted in afterAll.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PUBLIC = '/api/v1/sets/public';

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

const pause = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 10);
  });

describe('Public sets search, origin, sort and counts (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const token = `E2EPub${stamp}`;
  const country = `E2E Public Sets ${stamp}`;
  const email = `e2e-public-sets-${stamp}@example.com`;
  const password = 'correct-horse-battery-staple';

  let userId: string;
  let canonicalId: string;
  let before: { all: number; checklist: number; collector: number; blank: number };

  const names = {
    zebra: `${token} Zebra`,
    apple: `${token} apple`,
    banana: `${token} Banana`,
    cherry: `${token} Cherry`,
  };

  function list(query: string) {
    return request(app.getHttpServer()).get(`${PUBLIC}${query}`);
  }

  async function createSet(
    name: string,
    coinIds: string[],
    extra: { clonedFromCanonicalId?: string; clonedFromUserSetId?: string } = {},
  ) {
    const created = await prisma.userSet.create({
      data: {
        userId,
        name,
        ...extra,
        coins: { create: coinIds.map((coinId, index) => ({ coinId, position: index + 1 })) },
      },
    });
    await pause();
    return created.id;
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, password }).expect(201);
    userId = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

    before = (await list('?limit=1').expect(200)).body.counts;

    const base = { country, denomination: 'Cent', variety: '', status: 'approved' as const, mintMark: '' };
    const coins: string[] = [];
    for (let i = 0; i < 3; i += 1) {
      coins.push((await prisma.coin.create({ data: { ...base, year: 1950 + i, name: `E2E Public Coin ${i}` } })).id);
    }
    canonicalId = (
      await prisma.canonicalSet.create({
        data: { name: `${token} Checklist`, description: null, source: 'admin', templateVersion: '1' },
      })
    ).id;

    // Created in this order, so newest first is Cherry, Banana, apple, Zebra.
    const zebraId = await createSet(names.zebra, [coins[0], coins[1], coins[2]]); // blank, 3 coins
    await createSet(names.apple, [coins[0]]); // blank, 1 coin
    await createSet(names.banana, [coins[0], coins[1]], { clonedFromCanonicalId: canonicalId }); // checklist, 2 coins
    await createSet(names.cherry, [], { clonedFromUserSetId: zebraId }); // collector, 0 coins
  });

  afterAll(async () => {
    await prisma.userSet.deleteMany({ where: { userId } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalId } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  describe('q (criteria #1, #2)', () => {
    it('matches the unique token and reports the filtered total', async () => {
      const res = await list(`?q=${token}`).expect(200);

      expect(res.body.total).toBe(4);
      expect(res.body.items).toHaveLength(4);
    });

    it('is case-insensitive and trims the text', async () => {
      const res = await list(`?q=%20%20${token.toLowerCase()}%20`).expect(200);

      expect(res.body.total).toBe(4);
    });

    it('narrows to one set with a longer text', async () => {
      const res = await list(`?q=${encodeURIComponent(names.banana)}`).expect(200);

      expect(res.body.items.map((item: { name: string }) => item.name)).toEqual([names.banana]);
      expect(res.body.total).toBe(1);
    });

    it('returns an empty page with total 0 when nothing matches', async () => {
      const res = await list(`?q=${token}NoSuchSet`).expect(200);

      expect(res.body.items).toEqual([]);
      expect(res.body.total).toBe(0);
    });

    it('ignores a whitespace-only q', async () => {
      const res = await list('?q=%20%20%20&limit=1').expect(200);

      expect(res.body.total).toBe(res.body.counts.all);
    });
  });

  describe('origin (criterion #3)', () => {
    it.each([
      ['checklist', ['Banana']],
      ['collector', ['Cherry']],
      ['blank', ['apple', 'Zebra']],
    ])('origin=%s returns only its sets', async (origin, suffixes) => {
      const res = await list(`?q=${token}&origin=${origin}&sort=name_asc`).expect(200);

      expect(res.body.items.map((item: { name: string }) => item.name)).toEqual(
        suffixes.map((suffix) => `${token} ${suffix}`),
      );
      expect(res.body.total).toBe(suffixes.length);
    });
  });

  describe('sort (criterion #5)', () => {
    const order = async (sort: string, extra = '') => {
      const res = await list(`?q=${token}&sort=${sort}${extra}`).expect(200);
      return res.body.items.map((item: { name: string }) => item.name.replace(`${token} `, ''));
    };

    it('defaults to newest first', async () => {
      const res = await list(`?q=${token}`).expect(200);

      expect(res.body.items.map((item: { name: string }) => item.name.replace(`${token} `, ''))).toEqual([
        'Cherry',
        'Banana',
        'apple',
        'Zebra',
      ]);
    });

    it('sorts by name regardless of case: apple before Zebra', async () => {
      expect(await order('name_asc')).toEqual(['apple', 'Banana', 'Cherry', 'Zebra']);
    });

    it('sorts by most coins first, with flat coinCount on each item', async () => {
      const res = await list(`?q=${token}&sort=coins_desc`).expect(200);

      expect(res.body.items.map((item: { coinCount: number }) => item.coinCount)).toEqual([3, 2, 1, 0]);
      expect(res.body.items[0]).not.toHaveProperty('_count');
    });

    it.each(['newest', 'coins_desc', 'name_asc'])('keeps %s pages stable and disjoint', async (sort) => {
      const first = await list(`?q=${token}&sort=${sort}&limit=2&page=1`).expect(200);
      const second = await list(`?q=${token}&sort=${sort}&limit=2&page=2`).expect(200);
      const ids = [...first.body.items, ...second.body.items].map((item: { id: string }) => item.id);

      expect(first.body.items).toHaveLength(2);
      expect(second.body.items).toHaveLength(2);
      expect(new Set(ids).size).toBe(4);
      expect(first.body.total).toBe(4);
    });

    it('returns an empty page past the last page, with the total intact', async () => {
      const res = await list(`?q=${token}&sort=name_asc&limit=2&page=9`).expect(200);

      expect(res.body.items).toEqual([]);
      expect(res.body.total).toBe(4);
    });

    it('caps limit at 100', async () => {
      const res = await list('?limit=1000').expect(200);

      expect(res.body.limit).toBe(100);
    });
  });

  describe('counts (criterion #6)', () => {
    // Other e2e suites run in parallel against the same database, so deltas are lower bounds, not exact.
    it('grew by at least the sets this suite inserted', async () => {
      const res = await list('?limit=1').expect(200);

      expect(res.body.counts.all - before.all).toBeGreaterThanOrEqual(4);
      expect(res.body.counts.checklist - before.checklist).toBeGreaterThanOrEqual(1);
      expect(res.body.counts.collector - before.collector).toBeGreaterThanOrEqual(1);
      expect(res.body.counts.blank - before.blank).toBeGreaterThanOrEqual(2);
    });

    it('ignore q and origin, while total follows the filter exactly', async () => {
      const searched = await list(`?limit=1&q=${token}`).expect(200);
      const filtered = await list(`?limit=1&q=${token}&origin=blank`).expect(200);
      // A q that matches nothing: total is 0, but counts must still include every set inserted here.
      // Counts filtered by q would give 0 here on any database, so these fail for that implementation
      // and still hold while parallel suites add rows.
      const none = await list(`?limit=1&q=${token}NoSuchSet`).expect(200);

      // Filtered by origin=blank and q, counts still include the checklist and collector sets inserted here.
      expect(filtered.body.counts.checklist - before.checklist).toBeGreaterThanOrEqual(1);
      expect(filtered.body.counts.collector - before.collector).toBeGreaterThanOrEqual(1);
      expect(searched.body.counts.all - before.all).toBeGreaterThanOrEqual(4);
      expect(none.body.total).toBe(0);
      expect(none.body.counts.all - before.all).toBeGreaterThanOrEqual(4);
      expect(none.body.counts.blank - before.blank).toBeGreaterThanOrEqual(2);
      expect(none.body.counts.checklist - before.checklist).toBeGreaterThanOrEqual(1);
      expect(none.body.counts.collector - before.collector).toBeGreaterThanOrEqual(1);
      // total is scoped by the unique token, so it is exact even with parallel suites.
      expect(searched.body.total).toBe(4);
      expect(filtered.body.total).toBe(2);
    });
  });

  describe('validation (criterion #4)', () => {
    it.each(['origin=bogus', 'origin=Blank', 'sort=oldest', 'sort=NEWEST'])('answers 400 for %s', async (query) => {
      await list(`?${query}`).expect(400);
    });
  });
});
