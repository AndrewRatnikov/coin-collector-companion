/**
 * Tests for: GET /sets/memberships (e2e)
 * Contract source: runs/run_20261219_180632/plan.md § Interface Contract (Endpoint: GET /api/v1/sets/memberships, Test notes)
 * Covers criteria: #4 (from runs/run_20261219_180632/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB), like the other
 * *.e2e-spec.ts files. Users are registered through the real /auth endpoints; coins, sets and ownership are
 * created through PrismaService and everything is deleted in afterAll. Coin ids are compared in any order.
 * Pattern: test/want-list.e2e-spec.ts.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const MEMBERSHIPS = '/api/v1/sets/memberships';
const SETS = '/api/v1/sets';

interface Membership {
  id: string;
  name: string;
  minGrade: string | null;
  coinIds: string[];
}

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Set memberships (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Memberships ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const emailA = `e2e-memberships-a-${stamp}@example.com`;
  const emailB = `e2e-memberships-b-${stamp}@example.com`;
  const emailFresh = `e2e-memberships-fresh-${stamp}@example.com`;

  let tokenA: string;
  let tokenB: string;
  let tokenFresh: string;
  let userA: string;
  let userB: string;
  let userFresh: string;
  let coinOne: string;
  let coinTwo: string;
  let coinThree: string;
  let setWithCoinsId: string;
  let setSecondId: string;
  let setEmptyId: string;
  let setBId: string;

  const auth = (value: string) => ({ Authorization: `Bearer ${value}` });

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email: address, password }).expect(201);
    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: address, password })
      .expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  const byId = (list: Membership[], id: string): Membership | undefined => list.find((m) => m.id === id);

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    ({ token: tokenA, userId: userA } = await register(emailA));
    ({ token: tokenB, userId: userB } = await register(emailB));
    ({ token: tokenFresh, userId: userFresh } = await register(emailFresh));

    const base = { country, denomination: 'Cent', variety: '', mintMark: '', status: 'approved' as const };
    coinOne = (await prisma.coin.create({ data: { ...base, year: 1950, name: 'Piece One' } })).id;
    coinTwo = (await prisma.coin.create({ data: { ...base, year: 1951, name: 'Piece Two' } })).id;
    coinThree = (await prisma.coin.create({ data: { ...base, year: 1952, name: 'Piece Three' } })).id;

    setWithCoinsId = (
      await prisma.userSet.create({
        data: {
          userId: userA,
          name: 'E2E Memberships Wheat',
          minGrade: 'VF',
          coins: {
            create: [
              { coinId: coinOne, position: 1 },
              { coinId: coinTwo, position: 2 },
            ],
          },
        },
      })
    ).id;
    setSecondId = (
      await prisma.userSet.create({
        data: {
          userId: userA,
          name: 'E2E Memberships Second',
          coins: { create: [{ coinId: coinTwo, position: 1 }] },
        },
      })
    ).id;
    setEmptyId = (await prisma.userSet.create({ data: { userId: userA, name: 'E2E Memberships Empty' } })).id;
    setBId = (
      await prisma.userSet.create({
        data: {
          userId: userB,
          name: 'E2E Memberships B',
          coins: { create: [{ coinId: coinThree, position: 1 }] },
        },
      })
    ).id;
  });

  afterAll(async () => {
    const users = [userA, userB, userFresh];
    await prisma.userSet.deleteMany({ where: { userId: { in: users } } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB, emailFresh] } } });
    await app.close();
  });

  describe('authentication', () => {
    it('GET /sets/memberships without a token returns 401', async () => {
      await request(app.getHttpServer()).get(MEMBERSHIPS).expect(401);
    });

    it('GET /sets/memberships with an invalid token returns 401', async () => {
      await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth('not-a-token')).expect(401);
    });
  });

  describe('response', () => {
    it("lists the caller's sets with their coin ids, in any order", async () => {
      const res = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenA)).expect(200);
      const list = res.body as Membership[];

      expect(list).toHaveLength(3);
      const wheat = byId(list, setWithCoinsId);
      expect(wheat?.name).toBe('E2E Memberships Wheat');
      expect(wheat?.minGrade).toBe('VF');
      expect([...(wheat?.coinIds ?? [])].sort()).toEqual([coinOne, coinTwo].sort());

      const second = byId(list, setSecondId);
      expect(second?.minGrade).toBeNull();
      expect(second?.coinIds).toEqual([coinTwo]);
    });

    it('includes a set with no coins as an empty coinIds list', async () => {
      const res = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenA)).expect(200);
      const empty = byId(res.body as Membership[], setEmptyId);

      expect(empty).toEqual({ id: setEmptyId, name: 'E2E Memberships Empty', minGrade: null, coinIds: [] });
    });

    it('returns exactly the keys id, name, minGrade and coinIds, and nothing about coins', async () => {
      const res = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenA)).expect(200);

      for (const entry of res.body as Membership[]) {
        expect(Object.keys(entry).sort()).toEqual(['coinIds', 'id', 'minGrade', 'name']);
        for (const coinId of entry.coinIds) expect(typeof coinId).toBe('string');
      }
    });

    it('returns [] for a user with no sets', async () => {
      const res = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenFresh)).expect(200);

      expect(res.body).toEqual([]);
    });
  });

  describe('isolation', () => {
    it("never includes another user's set, and each caller sees only their own", async () => {
      const a = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenA)).expect(200);
      const b = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenB)).expect(200);

      expect((a.body as Membership[]).map((m) => m.id)).not.toContain(setBId);
      expect((b.body as Membership[]).map((m) => m.id)).toEqual([setBId]);
      expect((b.body as Membership[])[0].coinIds).toEqual([coinThree]);
    });
  });

  describe('no route shadowing', () => {
    it('GET /sets/memberships resolves to the list, not a UUID validation error', async () => {
      const res = await request(app.getHttpServer()).get(MEMBERSHIPS).set(auth(tokenA)).expect(200);
      expect(Array.isArray(res.body)).toBe(true);
    });

    it('GET /sets/:id/gaps still returns the set', async () => {
      const res = await request(app.getHttpServer())
        .get(`${SETS}/${setWithCoinsId}/gaps`)
        .set(auth(tokenA))
        .expect(200);
      expect(res.body.setId).toBe(setWithCoinsId);
    });
  });
});
