/**
 * Tests for: melt value on GET /catalog/:id, GET /collection, GET /collection/melt, GET /sets/canonical/:id
 * and GET /sets/canonical/:id/gaps, and the daily spot price job's registration in the running app (e2e)
 * Contract source: runs/run_20261221_212338/plan.md § Interface Contract → API: melt.ts, GET /collection/melt,
 *                  API: spot-prices.service.ts (the 'spot-prices' cron job), Tester notes (API)
 * Covers criteria: #5, #7 (the job is scheduled daily), #9, #10, #11, #12 (from prd.md)
 *
 * CONTRACT_GAPs: none
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB). The suite creates its own
 * coins (unique country) and its own SpotPrice rows, and deletes both in afterAll. No METALS_DEV_API_KEY is set,
 * so the job never makes a request. Silver is priced now, gold ten days ago (stale).
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { SchedulerRegistry } from '@nestjs/schedule';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const DAY_MS = 86_400_000;

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Melt value (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Melt ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const email = `e2e-melt-${stamp}@example.com`;
  const otherEmail = `e2e-melt-other-${stamp}@example.com`;
  const centOnlyEmail = `e2e-melt-cents-${stamp}@example.com`;

  let token: string;
  let otherToken: string;
  let centOnlyToken: string;
  let userIds: string[] = [];
  let morganId: string;
  let eagleId: string;
  let centId: string;
  let canonicalId: string;
  const priceIds: string[] = [];

  const auth = (value: string) => ({ Authorization: `Bearer ${value}` });

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await request(app.getHttpServer()).post(`${API}/auth/register`).send({ email: address, password }).expect(201);
    const login = await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .send({ email: address, password })
      .expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    const first = await register(email);
    const second = await register(otherEmail);
    const third = await register(centOnlyEmail);
    token = first.token;
    otherToken = second.token;
    centOnlyToken = third.token;
    userIds = [first.userId, second.userId, third.userId];

    const base = { country, denomination: 'Dollar', variety: '', status: 'approved' as const, mintMark: '' };
    morganId = (
      await prisma.coin.create({
        data: { ...base, year: 1921, name: 'Melt Morgan', metal: 'silver', purity: 0.9, pureMetalOzt: 0.7734 },
      })
    ).id;
    eagleId = (
      await prisma.coin.create({
        data: {
          ...base,
          denomination: 'Half Eagle',
          year: 1909,
          name: 'Melt Half Eagle',
          metal: 'gold',
          purity: 0.9,
          pureMetalOzt: 0.2419,
        },
      })
    ).id;
    centId = (
      await prisma.coin.create({
        data: { ...base, denomination: 'Cent', year: 1950, name: 'Melt Cent' },
      })
    ).id;

    canonicalId = (
      await prisma.canonicalSet.create({
        data: {
          name: `E2E Melt Canonical ${stamp}`,
          source: 'admin',
          templateVersion: 'e2e',
          coins: {
            create: [
              { coinId: morganId, position: 1 },
              { coinId: centId, position: 2 },
            ],
          },
        },
      })
    ).id;

    // The caller owns 3 Morgans, 1 Half Eagle and a cent. Another user owns 2 Morgans; a third only a cent.
    await prisma.ownership.createMany({
      data: [
        { userId: first.userId, coinId: morganId, quantity: 3 },
        { userId: first.userId, coinId: eagleId, quantity: 1 },
        { userId: first.userId, coinId: centId, quantity: 4 },
        { userId: second.userId, coinId: morganId, quantity: 2 },
        { userId: third.userId, coinId: centId, quantity: 1 },
      ],
    });

    const now = Date.now();
    const silver = await prisma.spotPrice.create({
      data: { metal: 'silver', pricePerOztUsd: '30', fetchedAt: new Date(now), source: 'e2e' },
    });
    const gold = await prisma.spotPrice.create({
      data: { metal: 'gold', pricePerOztUsd: '4000', fetchedAt: new Date(now - 10 * DAY_MS), source: 'e2e' },
    });
    priceIds.push(silver.id, gold.id);
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalId } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.spotPrice.deleteMany({ where: { id: { in: priceIds } } });
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail, centOnlyEmail] } } });
    await app.close();
  });

  describe('the daily spot price job', () => {
    // getCronJob throws when the job isn't registered: no @Cron, no ScheduleModule or no SpotPricesModule in AppModule.
    it('is registered in the running app and next runs at 06:00 UTC, within a day', () => {
      const job = app.get(SchedulerRegistry).getCronJob('spot-prices');

      const next = job.nextDate().toUTC();
      expect([next.hour, next.minute]).toEqual([6, 0]);
      expect(next.toMillis() - Date.now()).toBeLessThanOrEqual(DAY_MS);
    });
  });

  describe('GET /catalog/:id', () => {
    it('returns the metal fields and a melt value for a silver coin: 0.7734 oz at 30 is 23.20', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/catalog/${morganId}`).expect(200);

      expect(res.body.metal).toBe('silver');
      expect(res.body.purity).toBe(0.9);
      expect(res.body.pureMetalOzt).toBe(0.7734);
      expect(res.body.melt.metal).toBe('silver');
      expect(res.body.melt.valueUsd).toBe(23.2);
      expect(res.body.melt.spot.pricePerOztUsd).toBe(30);
      expect(res.body.melt.spot.stale).toBe(false);
      expect(new Date(res.body.melt.spot.fetchedAt).getTime()).not.toBeNaN();
    });

    it('marks a gold price that is ten days old as stale and still shows the value', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/catalog/${eagleId}`).expect(200);

      expect(res.body.melt.metal).toBe('gold');
      expect(res.body.melt.valueUsd).toBe(967.6);
      expect(res.body.melt.spot.pricePerOztUsd).toBe(4000);
      expect(res.body.melt.spot.stale).toBe(true);
    });

    it('has no melt key for a coin with no precious metal', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/catalog/${centId}`).expect(200);

      expect(res.body.metal).toBe('none');
      expect(res.body.purity).toBeNull();
      expect(res.body.pureMetalOzt).toBeNull();
      expect(Object.keys(res.body)).not.toContain('melt');
    });
  });

  describe('GET /collection', () => {
    it('adds melt to the silver and gold coins and none to the cent', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/collection`).set(auth(token)).expect(200);

      const byCoin = Object.fromEntries(
        (res.body as { coinId: string; coin: Record<string, unknown> }[]).map((item) => [item.coinId, item.coin]),
      );
      expect((byCoin[morganId].melt as { valueUsd: number }).valueUsd).toBe(23.2);
      expect((byCoin[eagleId].melt as { valueUsd: number }).valueUsd).toBe(967.6);
      expect(Object.keys(byCoin[centId])).not.toContain('melt');
    });
  });

  describe('GET /collection/melt', () => {
    it('answers 401 without a token', async () => {
      await request(app.getHttpServer()).get(`${API}/collection/melt`).expect(401);
    });

    it('sums every copy: 3 Morgans and 1 Half Eagle, split by metal, rounded once', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/collection/melt`).set(auth(token)).expect(200);

      expect(res.body.silver.totalUsd).toBe(69.61);
      expect(res.body.silver.spot.pricePerOztUsd).toBe(30);
      expect(res.body.silver.spot.stale).toBe(false);
      expect(res.body.gold.totalUsd).toBe(967.6);
      expect(res.body.gold.spot.pricePerOztUsd).toBe(4000);
      expect(res.body.gold.spot.stale).toBe(true);
      // 69.606 + 967.6 = 1037.206, rounded once.
      expect(res.body.totalUsd).toBe(1037.21);
    });

    it('counts only the caller: another user with 2 Morgans gets 46.40, not the sum of both', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/collection/melt`).set(auth(otherToken)).expect(200);

      expect(res.body.silver.totalUsd).toBe(46.4);
      expect(res.body.gold.totalUsd).toBe(0);
      expect(res.body.totalUsd).toBe(46.4);
    });

    it('gives zero totals to a user who owns only cents', async () => {
      const res = await request(app.getHttpServer())
        .get(`${API}/collection/melt`)
        .set(auth(centOnlyToken))
        .expect(200);

      expect(res.body.silver.totalUsd).toBe(0);
      expect(res.body.gold.totalUsd).toBe(0);
      expect(res.body.totalUsd).toBe(0);
    });
  });

  describe('canonical set reads', () => {
    it('GET /sets/canonical/:id adds melt to the silver coin only', async () => {
      const res = await request(app.getHttpServer()).get(`${API}/sets/canonical/${canonicalId}`).expect(200);

      const coins = (res.body.coins as { coin: Record<string, unknown> }[]).map((slot) => slot.coin);
      expect(coins).toHaveLength(2);
      expect((coins[0].melt as { valueUsd: number }).valueUsd).toBe(23.2);
      expect(Object.keys(coins[1])).not.toContain('melt');
    });

    it('GET /sets/canonical/:id/gaps adds melt to the slot coins', async () => {
      const res = await request(app.getHttpServer())
        .get(`${API}/sets/canonical/${canonicalId}/gaps`)
        .set(auth(token))
        .expect(200);

      const slots = res.body.slots as { coin: Record<string, unknown> }[];
      expect(slots).toHaveLength(2);
      expect((slots[0].coin.melt as { valueUsd: number }).valueUsd).toBe(23.2);
      expect(Object.keys(slots[1].coin)).not.toContain('melt');
    });
  });
});
