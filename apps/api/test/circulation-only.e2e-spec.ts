/**
 * Tests for: the "Circulation coins only" switch against a real database (e2e)
 * Contract source: runs/run_20261226_085325/plan.md § Interface Contract, Test notes
 * Covers criteria: #1, #6, #7, #8, #9, #10, #11, #12, #13, #32, #33
 *
 * CONTRACT_GAPs: none
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB). Users are registered
 * through the real /auth endpoints; coins (unique country), sets, ownership and one checklist are created through
 * PrismaService and everything is deleted in afterAll. Both users belong to this suite, so their totals are exact.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const SETS = '/api/v1/sets';

interface Slot {
  coin: { id: string; collectorOnly?: boolean };
  owned: boolean;
  needsUpgrade?: boolean;
  notCounted?: boolean;
}

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Circulation coins only (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Circulation ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const emailA = `e2e-circ-a-${stamp}@example.com`;
  const emailB = `e2e-circ-b-${stamp}@example.com`;
  const mixedName = `E2E Circ Mixed ${stamp}`;

  let tokenA: string;
  let tokenB: string;
  let userA: string;
  let userB: string;
  // Circulation coins c1-c3 and collector-only coins k1-k3.
  let c1: string;
  let c2: string;
  let c3: string;
  let k1: string;
  let k2: string;
  let k3: string;
  let mixedId: string; // k1, c1, c2, c3, k2; minimum VF
  let plainId: string; // k1 only, the switch stays off
  let collectorsId: string; // k1, k3
  let canonicalId: string;

  const auth = (value: string) => ({ Authorization: `Bearer ${value}` });
  const server = () => app.getHttpServer();

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await request(server()).post('/api/v1/auth/register').send({ email: address, password }).expect(201);
    const login = await request(server()).post('/api/v1/auth/login').send({ email: address, password }).expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  const setSwitch = (setId: string, value: boolean) =>
    request(server()).patch(`${SETS}/${setId}`).set(auth(tokenA)).send({ circulationOnly: value }).expect(200);

  async function switches(mixed: boolean, collectors: boolean): Promise<void> {
    await setSwitch(mixedId, mixed);
    await setSwitch(collectorsId, collectors);
  }

  const gaps = async (setId: string, token = tokenA) =>
    (await request(server()).get(`${SETS}/${setId}/gaps`).set(auth(token)).expect(200)).body;

  const notCountedIds = (slots: Slot[]) => slots.filter((s) => s.notCounted === true).map((s) => s.coin.id);

  async function listed(setId: string) {
    const res = await request(server()).get(SETS).set(auth(tokenA)).expect(200);
    return (res.body as Array<Record<string, unknown>>).find((set) => set.id === setId);
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    ({ token: tokenA, userId: userA } = await register(emailA));
    ({ token: tokenB, userId: userB } = await register(emailB));

    const coin = async (year: number, name: string, collectorOnly: boolean) =>
      (
        await prisma.coin.create({
          data: { country, denomination: 'Dollar', year, mintMark: '', variety: '', name, collectorOnly },
        })
      ).id;
    c1 = await coin(2001, 'Piece One', false);
    c2 = await coin(2002, 'Piece Two', false);
    c3 = await coin(2003, 'Piece Three', false);
    k1 = await coin(2012, 'Collectors One', true);
    k2 = await coin(2013, 'Collectors Two', true);
    k3 = await coin(2014, 'Collectors Three', true);

    await prisma.ownership.createMany({
      data: [
        { userId: userA, coinId: c1, grade: 'F' },
        { userId: userA, coinId: c3, grade: 'XF' },
        { userId: userA, coinId: k2 },
      ],
    });

    const set = async (name: string, coinIds: string[], minGrade?: 'VF') =>
      (
        await prisma.userSet.create({
          data: {
            userId: userA,
            name,
            minGrade,
            coins: { create: coinIds.map((coinId, index) => ({ coinId, position: index + 1 })) },
          },
        })
      ).id;
    mixedId = await set(mixedName, [k1, c1, c2, c3, k2], 'VF');
    plainId = await set(`E2E Circ Plain ${stamp}`, [k1]);
    collectorsId = await set(`E2E Circ Collectors ${stamp}`, [k1, k3]);

    canonicalId = (
      await prisma.canonicalSet.create({
        data: {
          name: `E2E Circ Checklist ${stamp}`,
          source: 'seed-template',
          templateVersion: 'e2e',
          coins: { create: [c1, k1, k3].map((coinId, index) => ({ coinId, position: index + 1 })) },
        },
      })
    ).id;
  });

  afterAll(async () => {
    const users = [userA, userB];
    await prisma.ownership.deleteMany({ where: { userId: { in: users } } });
    await prisma.userSet.deleteMany({ where: { userId: { in: users } } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalId } });
    await prisma.coin.deleteMany({ where: { country: { startsWith: country } } });
    await prisma.user.deleteMany({ where: { email: { in: [emailA, emailB] } } });
    await app.close();
  });

  describe('switch off', () => {
    it('counts every coin and sends no new key on a slot, list item or membership', async () => {
      await switches(false, false);

      const view = await gaps(mixedId);
      expect(view).toMatchObject({
        circulationOnly: false,
        ownedCount: 3,
        totalCount: 5,
        completionPercent: 60,
        upgradeCount: 2,
      });
      expect(view).not.toHaveProperty('notCountedCount');
      for (const slot of view.slots as Slot[]) expect(slot).not.toHaveProperty('notCounted');

      const item = await listed(mixedId);
      expect(item).toMatchObject({ ownedCount: 3, totalCount: 5, firstMissing: 'Collectors One' });
      expect(item).not.toHaveProperty('notCountedCount');

      const memberships = await request(server()).get(`${SETS}/memberships`).set(auth(tokenA)).expect(200);
      for (const entry of memberships.body) expect(entry).not.toHaveProperty('notCountedCoinIds');

      const summary = await request(server()).get(`${SETS}/summary`).set(auth(tokenA)).expect(200);
      expect(summary.body.uniqueMissingCount).toBe(3); // c2, k1, k3
    });
  });

  describe('switch on', () => {
    it("leaves collector-only coins out of the owner's gap view, owned or not", async () => {
      await switches(true, true);

      const view = await gaps(mixedId);
      expect(view).toMatchObject({
        circulationOnly: true,
        notCountedCount: 2,
        ownedCount: 2,
        totalCount: 3,
        completionPercent: 67,
        upgradeCount: 1,
      });
      expect(view.slots).toHaveLength(5);
      expect(notCountedIds(view.slots)).toEqual([k1, k2]);
      const ownedCollector = (view.slots as Slot[]).find((s) => s.coin.id === k2);
      expect(ownedCollector).toMatchObject({ owned: true, needsUpgrade: false });
    });

    it('uses the same rules in the set list, with the next missing coin that counts', async () => {
      await switches(true, true);

      expect(await listed(mixedId)).toMatchObject({
        circulationOnly: true,
        ownedCount: 2,
        totalCount: 3,
        notCountedCount: 2,
        firstMissing: 'Piece Two',
      });
    });

    it('reports a set with only collector-only coins as 0 of 0 with its not-counted number', async () => {
      await switches(true, true);

      expect(await listed(collectorsId)).toMatchObject({
        ownedCount: 0,
        totalCount: 0,
        notCountedCount: 2,
        firstMissing: null,
      });
      const view = await gaps(collectorsId);
      expect(view).toMatchObject({ totalCount: 0, completionPercent: 0, notCountedCount: 2 });
      expect(notCountedIds(view.slots)).toEqual([k1, k3]);
    });

    it('counts a coin in two sets as missing only where the set still counts it', async () => {
      await switches(true, true);

      const summary = await request(server()).get(`${SETS}/summary`).set(auth(tokenA)).expect(200);
      // c2 (mixed) and k1 (still counted by the plain set). k3 is only in a set that leaves it out.
      expect(summary.body.uniqueMissingCount).toBe(2);
      expect(summary.body.collectionCount).toBe(3);

      const wants = await request(server()).get(`${SETS}/wants`).set(auth(tokenA)).expect(200);
      expect(wants.body.setCount).toBe(3);
      expect(wants.body.missing.map((m: { coin: { id: string } }) => m.coin.id)).toEqual([c2, k1]);
      expect(wants.body.missing[1].sets.map((s: { id: string }) => s.id)).toEqual([plainId]);
      expect(wants.body.upgrades.map((u: { coin: { id: string } }) => u.coin.id)).toEqual([c1]);
    });

    it("lists each on set's not-counted coins in memberships and keeps coinIds complete", async () => {
      await switches(true, false);

      const res = await request(server()).get(`${SETS}/memberships`).set(auth(tokenA)).expect(200);
      const byId = new Map(
        (res.body as Array<{ id: string; coinIds: string[]; notCountedCoinIds?: string[] }>).map((s) => [s.id, s]),
      );
      expect(byId.get(mixedId)?.coinIds).toHaveLength(5);
      expect([...(byId.get(mixedId)?.notCountedCoinIds ?? [])].sort()).toEqual([k1, k2].sort());
      expect(byId.get(collectorsId)).not.toHaveProperty('notCountedCoinIds');
    });

    it('counts every coin on a checklist and in checklist progress', async () => {
      await switches(true, true);

      const view = await gaps(`canonical/${canonicalId}`);
      expect(view).toMatchObject({ totalCount: 3, ownedCount: 1 });
      expect(view).not.toHaveProperty('circulationOnly');
      for (const slot of view.slots as Slot[]) expect(slot).not.toHaveProperty('notCounted');

      const progress = await request(server()).get(`${SETS}/checklist-progress`).set(auth(tokenA)).expect(200);
      expect(progress.body.find((p: { id: string }) => p.id === canonicalId)).toMatchObject({
        ownedCount: 1,
        coinCount: 3,
      });
    });
  });

  describe("other people and the owner's preference", () => {
    it("gives another signed-in user every coin and never the owner's switch", async () => {
      await switches(true, true);

      const view = await gaps(mixedId, tokenB);
      expect(view).toMatchObject({ totalCount: 5, ownedCount: 0, upgradeCount: 0 });
      expect(view).not.toHaveProperty('circulationOnly');
      expect(view).not.toHaveProperty('notCountedCount');
      for (const slot of view.slots as Slot[]) expect(slot).not.toHaveProperty('notCounted');
    });

    it('keeps circulationOnly off the public set routes', async () => {
      await switches(true, true);

      const detail = await request(server()).get(`${SETS}/public/${mixedId}`).expect(200);
      expect(detail.body).not.toHaveProperty('circulationOnly');
      expect(detail.body.coins).toHaveLength(5);
      expect(detail.body.coins[0].coin.collectorOnly).toBe(true);

      const list = await request(server()).get(`${SETS}/public?q=${encodeURIComponent(mixedName)}`).expect(200);
      expect(list.body.items).toHaveLength(1);
      expect(list.body.items[0]).toMatchObject({ id: mixedId, coinCount: 5 });
      expect(list.body.items[0]).not.toHaveProperty('circulationOnly');
    });

    it.each([
      ['another user clones the set', 'user'],
      ['the owner clones the set', 'user'],
      ['a checklist is cloned', 'canonical'],
    ] as const)('starts with the switch off when %s', async (label, type) => {
      await switches(true, true);
      const token = label === 'another user clones the set' ? tokenB : tokenA;

      const res = await request(server())
        .post(SETS)
        .set(auth(token))
        .send({ name: `Clone ${label}`, cloneFrom: { type, id: type === 'user' ? mixedId : canonicalId } })
        .expect(201);
      try {
        expect(res.body.circulationOnly).toBe(false);
        const stored = await prisma.userSet.findUniqueOrThrow({ where: { id: res.body.id } });
        expect(stored.circulationOnly).toBe(false);
      } finally {
        await prisma.userSet.delete({ where: { id: res.body.id } });
      }
    });
  });

  describe('PATCH /sets/:id', () => {
    it('refuses a non-owner with 403 and changes nothing', async () => {
      await switches(false, false);

      await request(server()).patch(`${SETS}/${mixedId}`).set(auth(tokenB)).send({ circulationOnly: true }).expect(403);

      expect((await prisma.userSet.findUniqueOrThrow({ where: { id: mixedId } })).circulationOnly).toBe(false);
    });

    it.each([null, 'true', 1])('rejects circulationOnly %j with 400 and changes nothing', async (value) => {
      await switches(true, false);

      await request(server()).patch(`${SETS}/${mixedId}`).set(auth(tokenA)).send({ circulationOnly: value }).expect(400);

      expect((await prisma.userSet.findUniqueOrThrow({ where: { id: mixedId } })).circulationOnly).toBe(true);
    });

    it('rejects an empty body with 400 and an unknown set with 404', async () => {
      await request(server()).patch(`${SETS}/${mixedId}`).set(auth(tokenA)).send({}).expect(400);
      await request(server())
        .patch(`${SETS}/3fa85f64-5717-4562-b3fc-2c963f66afa6`)
        .set(auth(tokenA))
        .send({ circulationOnly: true })
        .expect(404);
    });

    it('saves it together with name and minGrade', async () => {
      const res = await request(server())
        .patch(`${SETS}/${plainId}`)
        .set(auth(tokenA))
        .send({ name: `E2E Circ Plain ${stamp}`, minGrade: null, circulationOnly: false })
        .expect(200);

      expect(res.body).toMatchObject({ id: plainId, circulationOnly: false, minGrade: null });
    });
  });

  describe('submitted coins', () => {
    it('stores false for a submitted coin, whatever the body says', async () => {
      await request(server())
        .post('/api/v1/catalog')
        .set(auth(tokenA))
        .send({ country: `${country} form`, denomination: 'Dollar', name: 'Sent Piece', year: 2015, collectorOnly: true })
        .expect(201);

      const stored = await prisma.coin.findFirstOrThrow({ where: { country: `${country} form` } });
      expect(stored.collectorOnly).toBe(false);
    });

    it('stores false for a coin created from a CSV import row', async () => {
      const res = await request(server())
        .post('/api/v1/collection/import/confirm')
        .set(auth(tokenB))
        .send({
          coinIds: [],
          submissions: [
            {
              line: 2,
              country: `${country} import`,
              denomination: 'Franc',
              year: 1960,
              mintMark: '',
              variety: '',
              collectorOnly: true,
            },
          ],
        })
        .expect(200);
      expect(res.body.submitted).toBe(1);

      const stored = await prisma.coin.findFirstOrThrow({ where: { country: `${country} import` } });
      expect(stored.collectorOnly).toBe(false);
    });
  });
});
