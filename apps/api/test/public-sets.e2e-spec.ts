/**
 * Tests for: GET /sets/public with q, origin, sort and counts (e2e)
 * Contract source: runs/run_20261130_224602/plan.md § Interface Contract (API: GET /api/v1/sets/public, Test notes)
 * Covers criteria: #1, #2, #3, #4, #5, #6 (from runs/run_20261130_224602/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB shared with other suites).
 * The rows are isolated with a unique name token passed in `q`. Origin counts cover the whole table, which other
 * suites add to and delete from at the same time, so they are only asserted as "at least the sets this suite has
 * right now": never as exact values, and never against an earlier reading. Everything created here is deleted in
 * afterAll.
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

      // No name contains three spaces, so a q that was not trimmed would give 0. Not compared with counts.all:
      // the two are separate queries, and a parallel suite can write between them.
      expect(res.body.total).toBeGreaterThanOrEqual(4);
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
    // This suite's sets exist for the whole run: 2 blank, 1 checklist, 1 collector. Whatever parallel suites add or
    // delete, the table-wide counts can't be lower than that.
    const expectOwnSetsCounted = (counts: { all: number; checklist: number; collector: number; blank: number }) => {
      expect(counts.all).toBeGreaterThanOrEqual(4);
      expect(counts.checklist).toBeGreaterThanOrEqual(1);
      expect(counts.collector).toBeGreaterThanOrEqual(1);
      expect(counts.blank).toBeGreaterThanOrEqual(2);
    };

    it('include at least the sets this suite inserted', async () => {
      const res = await list('?limit=1').expect(200);

      expectOwnSetsCounted(res.body.counts);
    });

    it('ignore q and origin, while total follows the filter exactly', async () => {
      const searched = await list(`?limit=1&q=${token}`).expect(200);
      const filtered = await list(`?limit=1&q=${token}&origin=blank`).expect(200);
      const none = await list(`?limit=1&q=${token}NoSuchSet`).expect(200);

      // Counts filtered by origin=blank would give 0 checklist and 0 collector here, on any database.
      expectOwnSetsCounted(filtered.body.counts);
      // This q matches nothing, so counts filtered by q would all be 0, on any database.
      expectOwnSetsCounted(none.body.counts);
      // total is scoped by the unique token, so it is exact even with parallel suites.
      expect(none.body.total).toBe(0);
      expect(searched.body.total).toBe(4);
      expect(filtered.body.total).toBe(2);
    });
  });

  // Named without `token`, so the q/sort/count checks above never see this set.
  describe('coin fields on public set pages', () => {
    const LEAKY_FIELDS = ['submittedByUserId', 'rejectionReason', 'submissionSource'];

    it("never shows a coin's submitter id, rejection reason or submission source", async () => {
      const rejected = await prisma.coin.create({
        data: {
          country,
          denomination: 'Dime',
          year: 1999,
          mintMark: '',
          variety: '',
          name: 'E2E Public Rejected Coin',
          status: 'rejected',
          rejectionReason: 'Not a real coin',
          submissionSource: 'import',
          submittedByUserId: userId,
          submittedAt: new Date(),
        },
      });
      const set = await prisma.userSet.create({
        data: { userId, name: `Leak check ${stamp}`, coins: { create: [{ coinId: rejected.id, position: 1 }] } },
      });
      await prisma.canonicalSetCoin.create({ data: { canonicalSetId: canonicalId, coinId: rejected.id, position: 1 } });

      for (const path of [`${PUBLIC}/${set.id}`, `/api/v1/sets/canonical/${canonicalId}`]) {
        const res = await request(app.getHttpServer()).get(path).expect(200);
        const coin = res.body.coins.find((slot: { coin: { id: string } }) => slot.coin.id === rejected.id)?.coin;
        expect({ path, found: Boolean(coin) }).toEqual({ path, found: true });
        for (const field of LEAKY_FIELDS) {
          expect({ path, field, present: field in coin }).toEqual({ path, field, present: false });
        }
      }
    });
  });

  describe('validation (criterion #4)', () => {
    it.each(['origin=bogus', 'origin=Blank', 'sort=oldest', 'sort=NEWEST'])('answers 400 for %s', async (query) => {
      await list(`?${query}`).expect(400);
    });
  });
});
