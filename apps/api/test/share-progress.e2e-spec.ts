/**
 * Tests for: an owner's shared progress against a real database, with the public cache on (e2e)
 * Contract source: runs/run_20270101_222806/plan.md § Interface Contract, Test notes
 * Covers criteria: #1, #2, #3, #4, #5, #6, #7, #8, #9, #10
 *
 * CONTRACT_GAPs: none
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB). Coins have a unique
 * country and sets are this suite's own; everything is deleted in afterAll. Every request has its own
 * X-Forwarded-For. A set is shared only through PATCH, because that is what clears the cached list of
 * shared ids. Each write is preceded by a request that warms the route, so a stale answer would show.
 */

import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const SECRET = 'e2e-share-progress-secret-0123456789';
const NOT_FOUND = { statusCode: 404, error: 'Not Found', message: 'Progress not found' };

type Status = 'owned' | 'missing' | 'notCounted';

let ip = 0;
const nextIp = () => {
  ip += 1;
  return `10.88.${Math.floor(ip / 250) % 250}.${(ip % 250) + 1}`;
};

describe('Shared progress (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const savedEnv = {
    PUBLIC_CACHE: process.env.PUBLIC_CACHE,
    TRUST_PROXY_HOPS: process.env.TRUST_PROXY_HOPS,
    CACHE_REFRESH_SECRET: process.env.CACHE_REFRESH_SECRET,
  };
  const stamp = Date.now();
  const country = `E2E Share ${stamp}`;
  const token = `sharetok${stamp}`;
  const password = 'correct-horse-battery-staple';
  const emails = {
    owner: `e2e-share-owner-${stamp}@example.com`,
    other: `e2e-share-other-${stamp}@example.com`,
    admin: `e2e-share-admin-${stamp}@example.com`,
    leaver: `e2e-share-leaver-${stamp}@example.com`,
  };
  const tokens = { owner: '', other: '', admin: '', leaver: '' };
  const userIds = { owner: '', other: '', admin: '', leaver: '' };
  let coinCounter = 0;

  function call(method: 'get' | 'post' | 'patch' | 'delete', path: string, bearer?: string) {
    const req = request(app.getHttpServer())
      [method](`${API}${path}`)
      .set('X-Forwarded-For', nextIp());
    return bearer ? req.set('Authorization', `Bearer ${bearer}`) : req;
  }

  async function makeCoin(options: { collectorOnly?: boolean; status?: 'approved' | 'pending' } = {}) {
    coinCounter += 1;
    const created = await prisma.coin.create({
      data: {
        country,
        denomination: 'Cent',
        mintMark: '',
        variety: '',
        year: 1800 + coinCounter,
        name: `Share Piece ${coinCounter}`,
        collectorOnly: options.collectorOnly ?? false,
        status: options.status ?? 'approved',
        ...(options.status === 'pending' ? { submittedByUserId: userIds.owner, submittedAt: new Date() } : {}),
      },
    });
    return created.id;
  }

  const makeCoins = async (count: number) => {
    const ids: string[] = [];
    for (let i = 0; i < count; i++) ids.push(await makeCoin());
    return ids;
  };

  const own = (userId: string, ...coinIds: string[]) =>
    prisma.ownership.createMany({ data: coinIds.map((coinId) => ({ userId, coinId })) });

  async function makeSet(coinIds: string[], userId = userIds.owner) {
    const set = await prisma.userSet.create({
      data: {
        userId,
        name: `${token} ${randomUUID()}`,
        coins: { create: coinIds.map((coinId, index) => ({ coinId, position: index + 1 })) },
      },
    });
    return set.id;
  }

  const patchSet = (setId: string, body: object, bearer = tokens.owner) =>
    call('patch', `/sets/${setId}`, bearer).send(body);

  const share = (setId: string, value: boolean, bearer = tokens.owner) =>
    patchSet(setId, { shareProgress: value }, bearer).expect(200);

  async function makeSharedSet(coinIds: string[]) {
    const setId = await makeSet(coinIds);
    await share(setId, true);
    return setId;
  }

  const progress = (setId: string, bearer?: string) => call('get', `/sets/public/${setId}/progress`, bearer);

  async function answer(setId: string, bearer?: string) {
    const res = await progress(setId, bearer).expect(200);
    return res.body as {
      ownedCount: number;
      totalCount: number;
      notCountedCount: number;
      coins: { coinId: string; status: Status }[];
    };
  }

  const statuses = async (setId: string) => (await answer(setId)).coins.map((coin) => coin.status);

  const shaped = (res: request.Response) => ({ status: res.status, body: res.body as unknown });

  const stored = async (setId: string) =>
    (await prisma.userSet.findUniqueOrThrow({ where: { id: setId } })).shareProgress;

  async function register(who: keyof typeof emails) {
    await call('post', '/auth/register').send({ email: emails[who], password }).expect(201);
    const login = await call('post', '/auth/login').send({ email: emails[who], password }).expect(200);
    tokens[who] = login.body.accessToken as string;
    userIds[who] = (await prisma.user.findUniqueOrThrow({ where: { email: emails[who] } })).id;
  }

  beforeAll(async () => {
    process.env.PUBLIC_CACHE = 'on';
    process.env.TRUST_PROXY_HOPS = '1';
    process.env.CACHE_REFRESH_SECRET = SECRET;
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>({ logger: ['error'] });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    for (const who of ['owner', 'other', 'admin', 'leaver'] as const) await register(who);
    await prisma.user.update({ where: { id: userIds.admin }, data: { role: 'admin' } });
  }, 60_000);

  afterAll(async () => {
    const ids = Object.values(userIds).filter((id) => Boolean(id));
    if (ids.length > 0) {
      await prisma.userSet.deleteMany({ where: { userId: { in: ids } } });
      await prisma.ownership.deleteMany({ where: { userId: { in: ids } } });
    }
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await app.close();
    for (const [key, value] of Object.entries(savedEnv)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  describe('the switch', () => {
    it('is off on a new set: the owner reads false and there is no progress', async () => {
      const created = await call('post', '/sets', tokens.owner)
        .send({ name: `${token} new` })
        .expect(201);
      const setId = created.body.id as string;

      expect(await stored(setId)).toBe(false);
      const gaps = await call('get', `/sets/${setId}/gaps`, tokens.owner).expect(200);
      expect(gaps.body.shareProgress).toBe(false);
      expect(shaped(await progress(setId))).toEqual({ status: 404, body: NOT_FOUND });
    });

    it('is changed only by the owner, and only with a boolean', async () => {
      const setId = await makeSet(await makeCoins(1));

      await patchSet(setId, { shareProgress: true }, tokens.other).expect(403);
      await call('patch', `/sets/${setId}`).send({ shareProgress: true }).expect(401);
      await patchSet(randomUUID(), { shareProgress: true }).expect(404);
      await patchSet(setId, { shareProgress: null }).expect(400);
      await patchSet(setId, { shareProgress: 'true' }).expect(400);
      expect(await stored(setId)).toBe(false);

      await share(setId, true);
      expect(await stored(setId)).toBe(true);
    });

    it('is read back from the gap view by the owner only', async () => {
      const setId = await makeSharedSet(await makeCoins(1));

      const owner = await call('get', `/sets/${setId}/gaps`, tokens.owner).expect(200);
      const other = await call('get', `/sets/${setId}/gaps`, tokens.other).expect(200);

      expect(owner.body.shareProgress).toBe(true);
      expect(other.body.setId).toBe(setId);
      expect(other.body).not.toHaveProperty('shareProgress');
    });

    it('is not copied by a clone, whoever clones', async () => {
      const source = await makeSharedSet(await makeCoins(2));

      for (const bearer of [tokens.owner, tokens.other]) {
        const clone = await call('post', '/sets', bearer)
          .send({ name: `${token} clone`, cloneFrom: { type: 'user', id: source } })
          .expect(201);

        expect(await stored(clone.body.id as string)).toBe(false);
        expect((await progress(clone.body.id as string)).status).toBe(404);
      }
    });

    it('never appears on the public list or set, cached or not', async () => {
      const setId = await makeSharedSet(await makeCoins(2));

      for (const bearer of [undefined, undefined, tokens.other]) {
        const list = await call('get', `/sets/public?q=${token}&limit=100`, bearer).expect(200);
        const detail = await call('get', `/sets/public/${setId}`, bearer).expect(200);

        const items = list.body.items as Array<Record<string, unknown>>;
        expect(items.some((item) => item.id === setId)).toBe(true);
        for (const item of items) expect(item).not.toHaveProperty('shareProgress');
        expect(detail.body.id).toBe(setId);
        expect(detail.body).not.toHaveProperty('shareProgress');
      }
    });
  });

  describe('GET /sets/public/:id/progress', () => {
    it("answers with exactly the contract keys, about the owner's coins, for every caller", async () => {
      const [a, b, c, outside] = await makeCoins(4);
      await prisma.ownership.create({
        data: {
          userId: userIds.owner,
          coinId: a,
          grade: 'VF',
          quantity: 3,
          pricePaid: '123.45',
          currency: 'EUR',
          note: 'very private note',
        },
      });
      await own(userIds.owner, c, outside);
      await own(userIds.other, b);
      // Set order differs from creation order.
      const setId = await makeSharedSet([c, b, a]);
      const expected = {
        ownedCount: 2,
        totalCount: 3,
        notCountedCount: 0,
        coins: [
          { coinId: c, status: 'owned' },
          { coinId: b, status: 'missing' },
          { coinId: a, status: 'owned' },
        ],
      };

      for (const bearer of [undefined, tokens.other, tokens.owner]) {
        const res = await progress(setId, bearer).expect(200);
        expect(res.body).toStrictEqual(expected);
        expect(res.headers['cache-control']).toBe('no-store');
        for (const secret of [emails.owner, userIds.owner, 'very private note', '123.45', 'EUR', outside]) {
          expect(res.text).not.toContain(secret);
        }
      }
    });

    it('answers "off" and "no such set" with the same 404', async () => {
      const off = await makeSet(await makeCoins(1));

      for (const bearer of [undefined, tokens.other, tokens.owner]) {
        const a = await progress(off, bearer);
        const b = await progress(randomUUID(), bearer);

        expect(shaped(a)).toEqual({ status: 404, body: NOT_FOUND });
        expect(shaped(b)).toEqual(shaped(a));
        expect(a.headers['cache-control']).toBe('no-store');
        expect(b.headers['cache-control']).toBe('no-store');
      }
      expect((await call('get', '/sets/public/not-a-uuid/progress')).status).toBe(400);
    });

    it('is a 404 on the very next request after the switch goes off', async () => {
      const setId = await makeSharedSet(await makeCoins(2));
      for (const bearer of [undefined, tokens.other]) await progress(setId, bearer).expect(200);

      await share(setId, false);

      for (const bearer of [undefined, tokens.other]) {
        expect(shaped(await progress(setId, bearer))).toEqual({ status: 404, body: NOT_FOUND });
      }
    });

    it("follows the owner's circulation switch and matches the owner's own numbers", async () => {
      const [a, b] = await makeCoins(2);
      const k = await makeCoin({ collectorOnly: true });
      await own(userIds.owner, a, k);
      const setId = await makeSharedSet([a, b, k]);
      const ownNumbers = async () => {
        const res = await call('get', `/sets/${setId}/gaps`, tokens.owner).expect(200);
        return { ownedCount: res.body.ownedCount, totalCount: res.body.totalCount };
      };

      const off = await answer(setId);
      expect(off).toMatchObject({ ownedCount: 2, totalCount: 3, notCountedCount: 0 });
      expect(off.coins.map((coin) => coin.status)).toEqual(['owned', 'missing', 'owned']);

      await patchSet(setId, { circulationOnly: true }).expect(200);
      const on = await answer(setId);
      expect(on).toMatchObject({ ownedCount: 1, totalCount: 2, notCountedCount: 1 });
      expect(on.coins.map((coin) => coin.status)).toEqual(['owned', 'missing', 'notCounted']);
      expect(await ownNumbers()).toEqual({ ownedCount: 1, totalCount: 2 });

      await patchSet(setId, { circulationOnly: false }).expect(200);
      expect(await answer(setId)).toMatchObject({ ownedCount: 2, totalCount: 3, notCountedCount: 0 });
    });

    it('answers an empty set, and a set where no coin counts', async () => {
      const empty = await makeSharedSet([]);
      expect(await answer(empty)).toStrictEqual({ ownedCount: 0, totalCount: 0, notCountedCount: 0, coins: [] });

      const k1 = await makeCoin({ collectorOnly: true });
      const k2 = await makeCoin({ collectorOnly: true });
      await own(userIds.owner, k1);
      const collectors = await makeSharedSet([k1, k2]);
      await patchSet(collectors, { circulationOnly: true }).expect(200);

      expect(await answer(collectors)).toStrictEqual({
        ownedCount: 0,
        totalCount: 0,
        notCountedCount: 2,
        coins: [
          { coinId: k1, status: 'notCounted' },
          { coinId: k2, status: 'notCounted' },
        ],
      });
    });
  });

  describe('the first request after a write reflects it', () => {
    it('single and bulk ownership', async () => {
      const [a, b] = await makeCoins(2);
      const setId = await makeSharedSet([a, b]);
      expect(await statuses(setId)).toEqual(['missing', 'missing']);

      await call('patch', `/collection/${a}`, tokens.owner).send({ owned: true }).expect(200);
      expect(await statuses(setId)).toEqual(['owned', 'missing']);

      await call('patch', '/collection', tokens.owner)
        .send({ coinIds: [a, b], owned: true })
        .expect(200);
      expect(await statuses(setId)).toEqual(['owned', 'owned']);

      await call('patch', `/collection/${a}`, tokens.owner).send({ owned: false }).expect(200);
      expect(await statuses(setId)).toEqual(['missing', 'owned']);
    });

    it('a CSV import confirm', async () => {
      const [a, b] = await makeCoins(2);
      const setId = await makeSharedSet([a, b]);
      expect(await statuses(setId)).toEqual(['missing', 'missing']);

      await call('post', '/collection/import/confirm', tokens.owner)
        .send({ coinIds: [b] })
        .expect(200);

      expect(await statuses(setId)).toEqual(['missing', 'owned']);
    });

    it('a quick add and its undo', async () => {
      const [a, b] = await makeCoins(2);
      const setId = await makeSharedSet([a, b]);
      expect(await statuses(setId)).toEqual(['missing', 'missing']);
      const id = randomUUID();

      await call('post', '/collection/additions', tokens.owner)
        .send({ id, items: [{ coinId: a, copies: 1 }] })
        .expect(201);
      expect(await statuses(setId)).toEqual(['owned', 'missing']);

      await call('post', `/collection/additions/${id}/undo`, tokens.owner).send({}).expect(200);
      expect(await statuses(setId)).toEqual(['missing', 'missing']);
    });

    it("coins added to and removed from the set", async () => {
      const [a, b] = await makeCoins(2);
      await own(userIds.owner, b);
      const setId = await makeSharedSet([a]);
      expect(await answer(setId)).toMatchObject({ ownedCount: 0, totalCount: 1 });

      await call('patch', `/sets/${setId}/coins`, tokens.owner)
        .send({ add: [b] })
        .expect(200);
      expect(await answer(setId)).toMatchObject({ ownedCount: 1, totalCount: 2 });

      await call('patch', `/sets/${setId}/coins`, tokens.owner)
        .send({ remove: [a] })
        .expect(200);
      expect((await answer(setId)).coins).toEqual([{ coinId: b, status: 'owned' }]);
    });

    it("a source update applied to a clone", async () => {
      const [a, b] = await makeCoins(2);
      const source = await makeSet([a], userIds.other);
      const clone = await call('post', '/sets', tokens.owner)
        .send({ name: `${token} from source`, cloneFrom: { type: 'user', id: source } })
        .expect(201);
      const setId = clone.body.id as string;
      await share(setId, true);
      await prisma.userSetCoin.create({ data: { userSetId: source, coinId: b, position: 2 } });
      expect((await answer(setId)).totalCount).toBe(1);

      await call('patch', `/sets/${setId}/source-updates`, tokens.owner)
        .send({ add: [b] })
        .expect(200);

      expect((await answer(setId)).coins.map((coin) => coin.coinId)).toEqual([a, b]);
    });

    it('a set deletion', async () => {
      const setId = await makeSharedSet(await makeCoins(1));
      await progress(setId).expect(200);

      await call('delete', `/sets/${setId}`, tokens.owner).expect(200);

      expect(shaped(await progress(setId))).toEqual({ status: 404, body: NOT_FOUND });
    });

    it("the owner's account deletion", async () => {
      const setId = await makeSet(await makeCoins(1), userIds.leaver);
      await share(setId, true, tokens.leaver);
      await progress(setId).expect(200);

      await call('delete', '/auth/account', tokens.leaver).send({ password }).expect(204);

      expect(shaped(await progress(setId))).toEqual({ status: 404, body: NOT_FOUND });
    });

    it('an admin review of a coin in the set', async () => {
      const pending = await makeCoin({ status: 'pending' });
      await own(userIds.owner, pending);
      const setId = await makeSharedSet([pending]);
      expect(await statuses(setId)).toEqual(['owned']);

      await call('patch', `/admin/coins/${pending}`, tokens.admin).send({ status: 'approved' }).expect(200);

      expect((await answer(setId)).coins).toEqual([{ coinId: pending, status: 'owned' }]);
    });

    it('a coin changed outside the API, once POST /cache/clear has run', async () => {
      const [a, b] = await makeCoins(2);
      const setId = await makeSharedSet([a, b]);
      await patchSet(setId, { circulationOnly: true }).expect(200);
      expect((await answer(setId)).totalCount).toBe(2);

      await prisma.coin.update({ where: { id: b }, data: { collectorOnly: true } });
      await call('post', '/cache/clear', SECRET).expect(204);

      expect(await answer(setId)).toMatchObject({ totalCount: 1, notCountedCount: 1 });
      expect(await statuses(setId)).toEqual(['missing', 'notCounted']);
    });
  });
});
