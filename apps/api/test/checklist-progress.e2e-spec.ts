/**
 * Tests for: GET /api/v1/sets/checklist-progress (e2e)
 * Contract source: runs/run_20261225_123215/plan.md § Interface Contract (API: GET /api/v1/sets/checklist-progress)
 * Covers criteria: #12, #13 (none, some, full, already cloned, another user's data)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL (Verify's `api e2e` step). Users, coins (unique country), canonical sets and
 * user sets are this suite's own and are deleted in afterAll. Only these users own these coins, so the
 * response can be compared exactly.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PROGRESS = '/api/v1/sets/checklist-progress';

describe('Checklist progress (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Checklist ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const emails = ['none', 'mine', 'other'].map((who) => `e2e-checklist-${who}-${stamp}@example.com`);

  let tokens: string[] = [];
  let userIds: string[] = [];
  let coins: string[] = [];
  let partialId: string;
  let fullId: string;
  let tieId: string;
  let othersId: string;
  let newestCloneId: string;

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email: address, password }).expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: address, password })
      .expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  async function checklist(name: string, coinIds: string[]): Promise<string> {
    const set = await prisma.canonicalSet.create({
      data: {
        name: `${country} ${name}`,
        source: 'admin',
        templateVersion: 'e2e',
        coins: { create: coinIds.map((coinId, index) => ({ coinId, position: index + 1 })) },
      },
    });
    return set.id;
  }

  async function cloneOf(userId: string, canonicalId: string, createdAt: string): Promise<string> {
    const set = await prisma.userSet.create({
      data: { userId, name: 'E2E clone', clonedFromCanonicalId: canonicalId, createdAt: new Date(createdAt) },
    });
    return set.id;
  }

  const get = (token: string) => request(app.getHttpServer()).get(PROGRESS).set({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    const registered = [];
    for (const email of emails) registered.push(await register(email));
    tokens = registered.map((entry) => entry.token);
    userIds = registered.map((entry) => entry.userId);

    coins = [];
    for (const year of [1901, 1902, 1903, 1904, 1905]) {
      const coin = await prisma.coin.create({
        data: { country, denomination: 'Cent', year, mintMark: '', variety: '', name: `Coin ${year}`, status: 'approved' },
      });
      coins.push(coin.id);
    }

    partialId = await checklist('Partial', [coins[0], coins[1], coins[2]]);
    fullId = await checklist('Zulu Full', [coins[3]]);
    tieId = await checklist('Alpha Tie', [coins[0]]);
    othersId = await checklist('Others Only', [coins[4]]);

    const [, me, other] = userIds;
    await prisma.ownership.createMany({
      data: [
        { userId: me, coinId: coins[0], quantity: 5 },
        { userId: me, coinId: coins[1] },
        { userId: me, coinId: coins[3] },
        { userId: other, coinId: coins[2] },
        { userId: other, coinId: coins[4] },
      ],
    });

    await cloneOf(me, partialId, '2026-01-01T00:00:00.000Z');
    newestCloneId = await cloneOf(me, partialId, '2026-02-01T00:00:00.000Z');
    await cloneOf(other, partialId, '2026-03-01T00:00:00.000Z');
    await cloneOf(other, fullId, '2026-03-01T00:00:00.000Z');
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userSet.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.canonicalSet.deleteMany({ where: { id: { in: [partialId, fullId, tieId, othersId] } } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
    await app.close();
  });

  it('returns 401 without a token', async () => {
    await request(app.getHttpServer()).get(PROGRESS).expect(401);
  });

  it('returns an empty list for a user who owns no coins', async () => {
    const res = await get(tokens[0]).expect(200);
    expect(res.body).toEqual([]);
  });

  it('counts distinct owned coins, orders them, marks the newest clone and never shows another user\'s data', async () => {
    const res = await get(tokens[1]).expect(200);

    expect(res.body).toEqual([
      { id: partialId, name: `${country} Partial`, ownedCount: 2, coinCount: 3, yourSetId: newestCloneId },
      { id: tieId, name: `${country} Alpha Tie`, ownedCount: 1, coinCount: 1, yourSetId: null },
      { id: fullId, name: `${country} Zulu Full`, ownedCount: 1, coinCount: 1, yourSetId: null },
    ]);
  });
});
