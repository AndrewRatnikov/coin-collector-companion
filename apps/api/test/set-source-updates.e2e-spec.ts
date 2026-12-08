/**
 * Tests for: GET / PATCH /sets/:id/source-updates (e2e), plus the dismissal side effects of
 *            PATCH /sets/:id/coins
 * Contract source: runs/run_20261207_224401/plan.md § Interface Contract (HTTP: GET/PATCH
 *                  /api/v1/sets/:id/source-updates, PATCH /api/v1/sets/:id/coins changed behaviour,
 *                  Prisma: UserSetDismissedCoin)
 * Covers criteria: #6, #7, #8, #9, #10, #11, #12, #13, #14, #15, #17 (from runs/run_20261207_224401/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB).
 * e2e suites share one database in parallel (.claude/rules/api.md): every row here is the suite's own
 * (unique `stamp`, coins under a unique `country`), and only those rows are asserted.
 * No test deletes a set over HTTP mid-run: GET /sets/public origin counts are table-wide, and a mid-run delete
 * of a checklist or collector set made public-sets.e2e-spec.ts's count deltas fail. The deleted-source case
 * uses its own source and keeps every origin count from dropping (see that test).
 * The `it` blocks run in file order and build on each other (one clone, growing source).
 * afterAll deletes user sets before coins: the dismissal FK to Coin is RESTRICT, and the set cascade
 * removes the dismissal rows.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const SETS = '/api/v1/sets';

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

interface CoinBody {
  id: string;
}

describe('Set source updates (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Source Updates ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const email = `e2e-source-updates-${stamp}@example.com`;
  const otherEmail = `e2e-source-updates-other-${stamp}@example.com`;
  const canonicalName = `E2E Source Canonical ${stamp}`;
  const cloneName = `E2E Source Clone ${stamp}`;
  const unknownId = '3fa85f64-5717-4562-b3fc-2c963f66afa6';

  let token: string;
  let userId: string;
  let otherToken: string;
  let otherUserId: string;
  let canonicalId: string;
  let cloneId: string;
  let blankSetId: string;
  let coinA: string;
  let coinB: string;
  let coinC: string;

  const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
  const http = () => request(app.getHttpServer());
  const ids = (coins: CoinBody[]) => coins.map((c) => c.id);

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await http().post('/api/v1/auth/register').send({ email: address, password }).expect(201);
    const login = await http().post('/api/v1/auth/login').send({ email: address, password }).expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  async function createCoin(year: number, name: string, extra: Record<string, unknown> = {}): Promise<string> {
    const coin = await prisma.coin.create({
      data: { country, denomination: 'Cent', variety: '', mintMark: '', status: 'approved', year, name, ...extra },
    });
    return coin.id;
  }

  async function addToCanonical(coinId: string, position: number): Promise<void> {
    await prisma.canonicalSetCoin.create({ data: { canonicalSetId: canonicalId, coinId, position } });
  }

  async function setCoins(setId: string): Promise<{ coinId: string; position: number }[]> {
    return prisma.userSetCoin.findMany({
      where: { userSetId: setId },
      orderBy: { position: 'asc' },
      select: { coinId: true, position: true },
    });
  }

  function getUpdates(setId: string, bearer = token) {
    return http().get(`${SETS}/${setId}/source-updates`).set(auth(bearer));
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    ({ token, userId } = await register(email));
    ({ token: otherToken, userId: otherUserId } = await register(otherEmail));

    coinA = await createCoin(1950, 'Alpha Piece');
    coinB = await createCoin(1951, 'Bravo Piece');
    coinC = await createCoin(1952, 'Charlie Piece');

    canonicalId = (
      await prisma.canonicalSet.create({
        data: {
          name: canonicalName,
          source: 'admin',
          templateVersion: 'e2e',
          coins: {
            create: [
              { coinId: coinA, position: 1 },
              { coinId: coinB, position: 2 },
              { coinId: coinC, position: 3 },
            ],
          },
        },
      })
    ).id;

    const cloneRes = await http()
      .post(SETS)
      .set(auth(token))
      .send({ name: cloneName, cloneFrom: { type: 'canonical', id: canonicalId } })
      .expect(201);
    cloneId = cloneRes.body.id;

    const blankRes = await http().post(SETS).set(auth(token)).send({ name: `E2E Source Blank ${stamp}` }).expect(201);
    blankSetId = blankRes.body.id;
  });

  afterAll(async () => {
    // Sets first (cascade removes their coins and dismissals), then the checklist, coins and users.
    await prisma.userSet.deleteMany({ where: { userId: { in: [userId, otherUserId] } } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalId } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: [email, otherEmail] } } });
    await app.close();
  });

  describe('errors (criteria #6, #10)', () => {
    it('GET returns 401 without a token', async () => {
      await http().get(`${SETS}/${cloneId}/source-updates`).expect(401);
    });

    it('PATCH returns 401 without a token', async () => {
      await http().patch(`${SETS}/${cloneId}/source-updates`).send({ add: [coinA] }).expect(401);
    });

    it('GET and PATCH return 400 for a non-UUID id', async () => {
      await http().get(`${SETS}/not-a-uuid/source-updates`).set(auth(token)).expect(400);
      await http().patch(`${SETS}/not-a-uuid/source-updates`).set(auth(token)).send({ add: [coinA] }).expect(400);
    });

    it('GET and PATCH return 404 for an unknown set', async () => {
      await http().get(`${SETS}/${unknownId}/source-updates`).set(auth(token)).expect(404);
      await http().patch(`${SETS}/${unknownId}/source-updates`).set(auth(token)).send({ add: [coinA] }).expect(404);
    });

    it('GET and PATCH return 403 for another user’s set', async () => {
      await http().get(`${SETS}/${cloneId}/source-updates`).set(auth(otherToken)).expect(403);
      await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(otherToken))
        .send({ add: [coinA] })
        .expect(403);
    });

    it('PATCH returns 400 for a non-UUID coin id in the body', async () => {
      await http().patch(`${SETS}/${cloneId}/source-updates`).set(auth(token)).send({ add: ['nope'] }).expect(400);
    });
  });

  describe('no source', () => {
    it('a blank set returns source: null and no coins', async () => {
      const res = await getUpdates(blankSetId).expect(200);
      expect(res.body).toEqual({ source: null, coins: [] });
    });

    it('a blank set returns 400 for any id', async () => {
      await http()
        .patch(`${SETS}/${blankSetId}/source-updates`)
        .set(auth(token))
        .send({ add: [coinA] })
        .expect(400);
      expect(await setCoins(blankSetId)).toEqual([]);
    });
  });

  describe('canonical source: the required flow (criterion #17)', () => {
    it('a fresh clone has its canonical source and nothing new', async () => {
      const res = await getUpdates(cloneId).expect(200);
      expect(res.body).toEqual({ source: { type: 'canonical', id: canonicalId, name: canonicalName }, coins: [] });
    });

    it('clone → coin added to the canonical set → GET offers it → PATCH add → it is last → GET empty', async () => {
      const coinD = await createCoin(1953, 'Delta Piece');
      await addToCanonical(coinD, 4);

      const first = await getUpdates(cloneId).expect(200);
      expect(first.body.source).toEqual({ type: 'canonical', id: canonicalId, name: canonicalName });
      expect(ids(first.body.coins)).toEqual([coinD]);
      expect(first.body.coins[0]).toMatchObject({ id: coinD, name: 'Delta Piece', year: 1953, country });
      expect(first.body.coins[0]).not.toHaveProperty('submittedByUserId');
      expect(first.body.coins[0]).not.toHaveProperty('rejectionReason');

      const before = await setCoins(cloneId);
      const maxBefore = Math.max(...before.map((r) => r.position));

      const patch = await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ add: [coinD] })
        .expect(200);
      expect(patch.body).toEqual({ source: { type: 'canonical', id: canonicalId, name: canonicalName }, coins: [] });

      const after = await setCoins(cloneId);
      expect(after).toHaveLength(before.length + 1);
      expect(after[after.length - 1]).toEqual({ coinId: coinD, position: maxBefore + 1 });
      // Existing coins keep their positions.
      expect(after.slice(0, before.length)).toEqual(before);

      const second = await getUpdates(cloneId).expect(200);
      expect(second.body.coins).toEqual([]);
    });
  });

  describe('visibility and dismissals (criteria #8, #11, #12, #14)', () => {
    let pendingOther: string;
    let pendingOwn: string;
    let rejected: string;

    it('offers approved coins and the caller’s own pending coin, never another user’s pending or a rejected coin', async () => {
      pendingOther = await createCoin(1954, 'Other Pending Piece', {
        status: 'pending',
        submittedByUserId: otherUserId,
        submittedAt: new Date(),
      });
      pendingOwn = await createCoin(1955, 'Own Pending Piece', {
        status: 'pending',
        submittedByUserId: userId,
        submittedAt: new Date(),
      });
      rejected = await createCoin(1956, 'Rejected Piece', { status: 'rejected' });
      await addToCanonical(pendingOther, 5);
      await addToCanonical(pendingOwn, 6);
      await addToCanonical(rejected, 7);

      const res = await getUpdates(cloneId).expect(200);
      expect(ids(res.body.coins)).toEqual([pendingOwn]);
      expect(res.body.coins[0]).not.toHaveProperty('submittedByUserId');
    });

    it('PATCH add of another user’s pending coin (not in the list) is 400 and writes nothing', async () => {
      const before = await setCoins(cloneId);
      await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ add: [pendingOther] })
        .expect(400);
      expect(await setCoins(cloneId)).toEqual(before);
    });

    it('PATCH with both arrays empty, or the same id in add and dismiss, is 400 and writes nothing', async () => {
      const before = await setCoins(cloneId);
      await http().patch(`${SETS}/${cloneId}/source-updates`).set(auth(token)).send({}).expect(400);
      await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ add: [], dismiss: [] })
        .expect(400);
      await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ add: [pendingOwn], dismiss: [pendingOwn] })
        .expect(400);
      expect(await setCoins(cloneId)).toEqual(before);
      const still = await getUpdates(cloneId).expect(200);
      expect(ids(still.body.coins)).toEqual([pendingOwn]);
    });

    it('PATCH dismiss hides the coin without adding it to the set', async () => {
      const before = await setCoins(cloneId);
      const res = await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ dismiss: [pendingOwn] })
        .expect(200);
      expect(res.body.coins).toEqual([]);
      expect(await setCoins(cloneId)).toEqual(before);

      const again = await getUpdates(cloneId).expect(200);
      expect(again.body.coins).toEqual([]);
    });

    it('a coin removed by hand with PATCH /sets/:id/coins is not offered back', async () => {
      await http().patch(`${SETS}/${cloneId}/coins`).set(auth(token)).send({ remove: [coinA] }).expect(200);

      expect((await setCoins(cloneId)).map((r) => r.coinId)).not.toContain(coinA);
      const res = await getUpdates(cloneId).expect(200);
      expect(ids(res.body.coins)).not.toContain(coinA);
      expect(res.body.coins).toEqual([]);
    });

    it('re-adding a coin by hand clears its dismissal; removing it again re-dismisses it', async () => {
      await http().patch(`${SETS}/${cloneId}/coins`).set(auth(token)).send({ add: [coinA] }).expect(200);
      expect(await prisma.userSetDismissedCoin.findMany({ where: { userSetId: cloneId, coinId: coinA } })).toEqual(
        [],
      );

      await http().patch(`${SETS}/${cloneId}/coins`).set(auth(token)).send({ remove: [coinA] }).expect(200);
      expect(
        await prisma.userSetDismissedCoin.count({ where: { userSetId: cloneId, coinId: coinA } }),
      ).toBe(1);
      const res = await getUpdates(cloneId).expect(200);
      expect(res.body.coins).toEqual([]);
    });

    it('a coin removed from the source stays in the copy (add-only)', async () => {
      await prisma.canonicalSetCoin.deleteMany({ where: { canonicalSetId: canonicalId, coinId: coinB } });

      await getUpdates(cloneId).expect(200);
      expect((await setCoins(cloneId)).map((r) => r.coinId)).toContain(coinB);
    });
  });

  describe('source order and appending (criterion #12)', () => {
    it('adds in the source’s position order whatever order the ids are sent in', async () => {
      const coinE = await createCoin(1957, 'Echo Piece');
      const coinF = await createCoin(1958, 'Foxtrot Piece');
      // F sits before E in the source.
      await addToCanonical(coinE, 9);
      await addToCanonical(coinF, 8);

      const res = await getUpdates(cloneId).expect(200);
      expect(ids(res.body.coins)).toEqual([coinF, coinE]);

      const before = await setCoins(cloneId);
      const maxBefore = Math.max(...before.map((r) => r.position));

      await http()
        .patch(`${SETS}/${cloneId}/source-updates`)
        .set(auth(token))
        .send({ add: [coinE, coinF, coinE] })
        .expect(200);

      const after = await setCoins(cloneId);
      expect(after.slice(-2)).toEqual([
        { coinId: coinF, position: maxBefore + 1 },
        { coinId: coinE, position: maxBefore + 2 },
      ]);
      expect(after).toHaveLength(before.length + 2);
    });
  });

  describe('user-set source and deleted source (criteria #7, #8)', () => {
    let otherCloneId: string;
    let coinG: string;
    let ownPendingInSource: string;

    it('a clone of another user’s set names that set as its source', async () => {
      const res = await http()
        .post(SETS)
        .set(auth(otherToken))
        .send({ name: `E2E Source Other Clone ${stamp}`, cloneFrom: { type: 'user', id: cloneId } })
        .expect(201);
      otherCloneId = res.body.id;

      const updates = await getUpdates(otherCloneId, otherToken).expect(200);
      expect(updates.body).toEqual({ source: { type: 'user', id: cloneId, name: cloneName }, coins: [] });
    });

    it('offers coins the source owner added later, but not the source owner’s pending coin', async () => {
      coinG = await createCoin(1959, 'Golf Piece');
      ownPendingInSource = await createCoin(1960, 'Owner Pending Piece', {
        status: 'pending',
        submittedByUserId: userId,
        submittedAt: new Date(),
      });
      await http()
        .patch(`${SETS}/${cloneId}/coins`)
        .set(auth(token))
        .send({ add: [coinG, ownPendingInSource] })
        .expect(200);

      const res = await getUpdates(otherCloneId, otherToken).expect(200);
      expect(res.body.source).toEqual({ type: 'user', id: cloneId, name: cloneName });
      expect(ids(res.body.coins)).toEqual([coinG]);
    });

    it('returns source: null once the source set is deleted, and the copy keeps its coins', async () => {
      // A dedicated blank source and its clone, so the shared clone/canonical rows above are never deleted
      // mid-run. GET /sets/public origin counts are table-wide and other suites read them in parallel
      // (.claude/rules/api.md): the delete runs in one transaction with a compensating collector set, so
      // no origin count ever drops (blank: -1 source, +1 clone turned blank; collector: -1 clone, +1 new).
      const deletedSource = await prisma.userSet.create({
        data: {
          userId,
          name: `E2E Source Deleted ${stamp}`,
          coins: { create: [{ coinId: coinC, position: 1 }] },
        },
      });
      const cloneRes = await http()
        .post(SETS)
        .set(auth(otherToken))
        .send({ name: `E2E Source Orphan ${stamp}`, cloneFrom: { type: 'user', id: deletedSource.id } })
        .expect(201);
      const orphanId: string = cloneRes.body.id;

      const linked = await getUpdates(orphanId, otherToken).expect(200);
      expect(linked.body.source).toEqual({ type: 'user', id: deletedSource.id, name: `E2E Source Deleted ${stamp}` });

      const before = await setCoins(orphanId);
      expect(before.map((r) => r.coinId)).toEqual([coinC]);

      await prisma.$transaction([
        prisma.userSet.create({
          data: { userId: otherUserId, name: `E2E Source Count Keeper ${stamp}`, clonedFromUserSetId: blankSetId },
        }),
        prisma.userSet.delete({ where: { id: deletedSource.id } }),
      ]);

      const res = await getUpdates(orphanId, otherToken).expect(200);
      expect(res.body).toEqual({ source: null, coins: [] });
      expect(await setCoins(orphanId)).toEqual(before);
    });
  });
});
