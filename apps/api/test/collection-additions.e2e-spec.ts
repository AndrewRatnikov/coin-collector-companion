/**
 * Tests for: POST /collection/additions and POST /collection/additions/:id/undo
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract
 * Covers criteria: #10, #12, #19, #20, #22, #23, #30, #31, #32
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step. Coins have a unique country,
 * and everything is deleted in afterAll (additions cascade with their user). Tests are independent:
 * each one uses its own coins.
 */

import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const ADDITIONS = `${API}/collection/additions`;

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Collection additions (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Additions ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const ownerEmail = `e2e-additions-owner-${stamp}@example.com`;
  const otherEmail = `e2e-additions-other-${stamp}@example.com`;

  let ownerToken: string;
  let otherToken: string;
  let ownerId: string;
  let otherId: string;
  let coinCounter = 0;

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

  async function makeCoin(status: 'approved' | 'pending' | 'rejected' = 'approved', submittedBy?: string) {
    coinCounter += 1;
    const created = await prisma.coin.create({
      data: {
        country,
        denomination: 'Cent',
        variety: '',
        mintMark: '',
        year: 1900 + coinCounter,
        name: `Additions Piece ${coinCounter}`,
        status,
        ...(submittedBy ? { submittedByUserId: submittedBy } : {}),
      },
    });
    return created.id;
  }

  function add(token: string, body: Record<string, unknown>) {
    return request(app.getHttpServer()).post(ADDITIONS).set(auth(token)).send(body);
  }

  function undo(token: string, id: string, body: Record<string, unknown> = {}) {
    return request(app.getHttpServer()).post(`${ADDITIONS}/${id}/undo`).set(auth(token)).send(body);
  }

  function row(userId: string, coinId: string) {
    return prisma.ownership.findFirst({ where: { userId, coinId } });
  }

  async function quantity(userId: string, coinId: string) {
    const found = await row(userId, coinId);
    return found ? found.quantity : 0;
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);
    ({ token: ownerToken, userId: ownerId } = await register(ownerEmail));
    ({ token: otherToken, userId: otherId } = await register(otherEmail));
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: [ownerEmail, otherEmail] } } });
    await app.close();
  });

  describe('adding', () => {
    it('needs a signed-in user', async () => {
      await request(app.getHttpServer())
        .post(ADDITIONS)
        .send({ id: randomUUID(), items: [{ coinId: randomUUID(), copies: 1 }] })
        .expect(401);
    });

    it('creates rows with no details and answers in request order', async () => {
      const a = await makeCoin();
      const b = await makeCoin();
      const id = randomUUID();

      const res = await add(ownerToken, {
        id,
        items: [
          { coinId: b, copies: 3 },
          { coinId: a, copies: 1 },
        ],
      }).expect(201);

      expect(res.body.id).toBe(id);
      expect(res.body.replayed).toBe(false);
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0]).toMatchObject({
        coinId: b,
        added: 3,
        wasOwned: false,
        quantity: 3,
        grade: null,
        pricePaid: null,
        currency: null,
        note: null,
      });
      expect(res.body.items[1]).toMatchObject({ coinId: a, added: 1, wasOwned: false, quantity: 1 });
      expect(await quantity(ownerId, a)).toBe(1);
      expect(await quantity(ownerId, b)).toBe(3);
    });

    it('adds to what is owned and keeps grade, price, note and owned-since', async () => {
      const coinId = await makeCoin();
      const ownedAt = new Date('2020-02-02T00:00:00.000Z');
      await prisma.ownership.create({
        data: {
          userId: ownerId,
          coinId,
          quantity: 4,
          grade: 'VF',
          pricePaid: '12.50',
          currency: 'EUR',
          note: 'keep me',
          ownedAt,
        },
      });

      const res = await add(ownerToken, { id: randomUUID(), items: [{ coinId, copies: 2 }] }).expect(201);

      expect(res.body.items[0]).toMatchObject({
        added: 2,
        wasOwned: true,
        quantity: 6,
        grade: 'VF',
        pricePaid: '12.50',
        currency: 'EUR',
        note: 'keep me',
      });
      const stored = await row(ownerId, coinId);
      expect(stored).toMatchObject({ quantity: 6, grade: 'VF', note: 'keep me', ownedAt });
    });

    it('adds the caller’s own pending coin', async () => {
      const coinId = await makeCoin('pending', ownerId);
      await add(ownerToken, { id: randomUUID(), items: [{ coinId, copies: 1 }] }).expect(201);
      expect(await quantity(ownerId, coinId)).toBe(1);
    });

    it.each(['another user’s pending', 'rejected', 'nonexistent'])(
      'answers 404 for a %s coin and saves nothing',
      async (kind) => {
        const good = await makeCoin();
        let bad: string = randomUUID();
        if (kind === 'another user’s pending') bad = await makeCoin('pending', otherId);
        if (kind === 'rejected') bad = await makeCoin('rejected', ownerId);

        const res = await add(ownerToken, {
          id: randomUUID(),
          items: [
            { coinId: good, copies: 1 },
            { coinId: bad, copies: 1 },
          ],
        }).expect(404);

        expect(res.body.message).toBe('Coin not found');
        expect(await quantity(ownerId, good)).toBe(0);
        expect(await quantity(ownerId, bad)).toBe(0);
      },
    );

    it('rejects the whole save when one coin would pass 9999, and accepts exactly 9999', async () => {
      const full = await makeCoin();
      const fresh = await makeCoin();
      await prisma.ownership.create({ data: { userId: ownerId, coinId: full, quantity: 9998 } });

      const res = await add(ownerToken, {
        id: randomUUID(),
        items: [
          { coinId: fresh, copies: 5 },
          { coinId: full, copies: 2 },
        ],
      }).expect(409);

      expect(res.body.message).toBe('Copies limit reached');
      expect(await quantity(ownerId, fresh)).toBe(0);
      expect(await quantity(ownerId, full)).toBe(9998);

      await add(ownerToken, { id: randomUUID(), items: [{ coinId: full, copies: 1 }] }).expect(201);
      expect(await quantity(ownerId, full)).toBe(9999);
    });

    it('answers 400 for an invalid body and saves nothing', async () => {
      const coinId = await makeCoin();
      await add(ownerToken, { id: randomUUID(), items: [] }).expect(400);
      await add(ownerToken, { id: 'x', items: [{ coinId, copies: 1 }] }).expect(400);
      await add(ownerToken, {
        id: randomUUID(),
        items: [
          { coinId, copies: 1 },
          { coinId, copies: 1 },
        ],
      }).expect(400);
      expect(await quantity(ownerId, coinId)).toBe(0);
    });
  });

  describe('safe retry', () => {
    it('does not add twice when the same save is repeated', async () => {
      const coinId = await makeCoin();
      const body = { id: randomUUID(), items: [{ coinId, copies: 3 }] };

      await add(ownerToken, body).expect(201);
      const again = await add(ownerToken, body).expect(201);

      expect(again.body.replayed).toBe(true);
      expect(again.body.items[0]).toMatchObject({ coinId, added: 3, wasOwned: false, quantity: 3 });
      expect(await quantity(ownerId, coinId)).toBe(3);
    });

    it('adds once when the same save arrives twice at the same time', async () => {
      const coinId = await makeCoin();
      const body = { id: randomUUID(), items: [{ coinId, copies: 2 }] };

      const [first, second] = await Promise.all([add(ownerToken, body), add(ownerToken, body)]);

      expect([first.status, second.status]).toEqual([201, 201]);
      expect([first.body.replayed, second.body.replayed].sort()).toEqual([false, true]);
      expect(await quantity(ownerId, coinId)).toBe(2);
    });

    it('answers 422 for a reused id with other items, or from another account', async () => {
      const coinId = await makeCoin();
      const id = randomUUID();
      await add(ownerToken, { id, items: [{ coinId, copies: 1 }] }).expect(201);

      const changed = await add(ownerToken, { id, items: [{ coinId, copies: 2 }] }).expect(422);
      expect(changed.body.message).toBe('Addition id already used for different coins');
      await add(otherToken, { id, items: [{ coinId, copies: 1 }] }).expect(422);

      expect(await quantity(ownerId, coinId)).toBe(1);
      expect(await quantity(otherId, coinId)).toBe(0);
    });
  });

  describe('Undo', () => {
    it('takes back exactly what was added, once, even when repeated', async () => {
      const fresh = await makeCoin();
      const owned = await makeCoin();
      await prisma.ownership.create({ data: { userId: ownerId, coinId: owned, quantity: 2, note: 'mine' } });
      const id = randomUUID();
      await add(ownerToken, {
        id,
        items: [
          { coinId: fresh, copies: 4 },
          { coinId: owned, copies: 3 },
        ],
      }).expect(201);

      const res = await undo(ownerToken, id).expect(200);

      expect(res.body.id).toBe(id);
      expect(res.body.items).toEqual(
        expect.arrayContaining([
          { coinId: fresh, owned: false, quantity: 0 },
          { coinId: owned, owned: true, quantity: 2 },
        ]),
      );
      await undo(ownerToken, id).expect(200);
      expect(await quantity(ownerId, fresh)).toBe(0);
      expect(await quantity(ownerId, owned)).toBe(2);
      expect(await row(ownerId, owned)).toMatchObject({ note: 'mine' });
    });

    it('never takes an already owned coin below 1', async () => {
      const coinId = await makeCoin();
      await prisma.ownership.create({ data: { userId: ownerId, coinId, quantity: 1 } });
      const id = randomUUID();
      await add(ownerToken, { id, items: [{ coinId, copies: 1 }] }).expect(201);
      await prisma.ownership.updateMany({ where: { userId: ownerId, coinId }, data: { quantity: 1 } });

      await undo(ownerToken, id).expect(200);
      expect(await quantity(ownerId, coinId)).toBe(1);
    });

    it.each([
      ['grade', { grade: 'F' as const }],
      ['note', { note: 'saved later' }],
      ['price', { pricePaid: '0.00', currency: 'USD' }],
      ['extra copies', { quantity: 5 }],
    ])('asks before removing a new coin that has a saved %s', async (_label, data) => {
      const coinId = await makeCoin();
      const id = randomUUID();
      await add(ownerToken, { id, items: [{ coinId, copies: 1 }] }).expect(201);
      await prisma.ownership.updateMany({ where: { userId: ownerId, coinId }, data });

      const res = await undo(ownerToken, id).expect(409);
      expect(res.body.message).toBe('Coin has saved details');
      expect(await row(ownerId, coinId)).not.toBeNull();

      await undo(ownerToken, id, { removeDetails: true }).expect(200);
      expect(await row(ownerId, coinId)).toBeNull();
    });

    it('still undoes after the coin’s status changed', async () => {
      const coinId = await makeCoin();
      const id = randomUUID();
      await add(ownerToken, { id, items: [{ coinId, copies: 1 }] }).expect(201);
      await prisma.coin.update({ where: { id: coinId }, data: { status: 'rejected' } });

      await undo(ownerToken, id).expect(200);
      expect(await quantity(ownerId, coinId)).toBe(0);
    });

    it('answers 404 for someone else’s addition and 400 for a bad id', async () => {
      const coinId = await makeCoin();
      const id = randomUUID();
      await add(ownerToken, { id, items: [{ coinId, copies: 1 }] }).expect(201);

      const res = await undo(otherToken, id).expect(404);
      expect(res.body.message).toBe('Addition not found');
      await undo(ownerToken, randomUUID()).expect(404);
      await undo(ownerToken, 'not-a-uuid').expect(400);
      expect(await quantity(ownerId, coinId)).toBe(1);
    });
  });

  describe('existing bulk endpoint', () => {
    it('PATCH /collection still marks owned without changing copies', async () => {
      const coinId = await makeCoin();
      await add(ownerToken, { id: randomUUID(), items: [{ coinId, copies: 3 }] }).expect(201);

      await request(app.getHttpServer())
        .patch(`${API}/collection`)
        .set(auth(ownerToken))
        .send({ coinIds: [coinId], owned: true })
        .expect(200);

      expect(await quantity(ownerId, coinId)).toBe(3);
    });
  });
});
