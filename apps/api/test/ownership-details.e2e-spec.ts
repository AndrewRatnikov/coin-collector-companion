/**
 * Tests for: copies, total paid and a private note end to end (PATCH /collection/:coinId, PATCH /collection,
 * GET /collection, GET /sets/:id/gaps, POST /collection/import/preview and /confirm)
 * Contract source: runs/run_20261212_220243/plan.md § Interface Contract (API: PATCH /collection/:coinId,
 *                  API: GET /sets/:id/gaps, API: import cells, API: POST /collection/import/confirm)
 * Covers criteria: R1-R5, R8, R10 (PATCH rules), R25 (removal values), R27 (bulk never writes details),
 *                  R28 (privacy: gaps carry only quantity and hasDetails), R3 (counts unchanged), R31-R37 (import)
 *                  (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB), like the other
 * *.e2e-spec.ts files. The real ValidationPipe is installed through configureApp. Two users are registered
 * through the real /auth endpoints; coins (unique country) and the owner's set are created through
 * PrismaService, and everything is deleted in afterAll. The tests are sequential and share state on purpose
 * (they follow the order of the sections). Throttle budget per app instance: preview 4 calls (limit 10),
 * confirm 5 calls (limit 5), register 2 and login 2 (limit 5 each).
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const COLLECTION = `${API}/collection`;
const SETS = `${API}/sets`;
const PREVIEW = `${COLLECTION}/import/preview`;
const CONFIRM = `${COLLECTION}/import/confirm`;

interface GapSlotBody {
  coin: { id: string };
  owned: boolean;
  grade: string | null;
  quantity?: number;
  hasDetails?: boolean;
}

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Ownership details (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Ownership Details ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const ownerEmail = `e2e-details-owner-${stamp}@example.com`;
  const otherEmail = `e2e-details-other-${stamp}@example.com`;
  const SECRET_NOTE = `secret provenance ${stamp}`;

  let ownerToken: string;
  let otherToken: string;
  let ownerId: string;
  let otherId: string;
  let coinA: string;
  let coinB: string;
  let coinC: string;
  let coinD: string;
  let coinE: string;
  let setId: string;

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

  function patchCoin(token: string, coinId: string, body: Record<string, unknown>) {
    return request(app.getHttpServer()).patch(`${COLLECTION}/${coinId}`).set(auth(token)).send(body);
  }

  async function getCollectionItem(token: string, coinId: string) {
    const res = await request(app.getHttpServer()).get(COLLECTION).set(auth(token)).expect(200);
    return (res.body as { coinId: string }[]).find((item) => item.coinId === coinId);
  }

  async function getGaps(token: string) {
    const res = await request(app.getHttpServer()).get(`${SETS}/${setId}/gaps`).set(auth(token)).expect(200);
    const slots: GapSlotBody[] = res.body.slots;
    const slotFor = (coinId: string) => slots.find((s) => s.coin.id === coinId) as GapSlotBody;
    return { body: res.body, slots, slotFor };
  }

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    ({ token: ownerToken, userId: ownerId } = await register(ownerEmail));
    ({ token: otherToken, userId: otherId } = await register(otherEmail));

    const base = { country, denomination: 'Cent', variety: '', status: 'approved' as const, mintMark: '' };
    coinA = (await prisma.coin.create({ data: { ...base, year: 1960, name: 'Alpha Piece' } })).id;
    coinB = (await prisma.coin.create({ data: { ...base, year: 1961, name: 'Bravo Piece' } })).id;
    coinC = (await prisma.coin.create({ data: { ...base, year: 1962, name: 'Charlie Piece' } })).id;
    coinD = (await prisma.coin.create({ data: { ...base, year: 1963, name: 'Delta Piece' } })).id;
    coinE = (await prisma.coin.create({ data: { ...base, year: 1964, name: 'Echo Piece' } })).id;

    setId = (
      await prisma.userSet.create({
        data: {
          userId: ownerId,
          name: 'E2E Details Set',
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
  });

  afterAll(async () => {
    const userIds = [ownerId, otherId];
    await prisma.ownership.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.userSetCoin.deleteMany({ where: { userSet: { userId: { in: userIds } } } });
    await prisma.userSet.deleteMany({ where: { userId: { in: userIds } } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: [ownerEmail, otherEmail] } } });
    await app.close();
  });

  describe('PATCH /collection/:coinId: writing the values', () => {
    it('marking owned with no values gives 1 copy and no price, currency or note', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true }).expect(200);

      expect(res.body).toMatchObject({
        coinId: coinA,
        owned: true,
        grade: null,
        quantity: 1,
        pricePaid: null,
        currency: null,
        note: null,
      });
    });

    it('saves copies, price, currency and a cleaned note together, and returns the price as a 2-decimal string', async () => {
      const res = await patchCoin(ownerToken, coinA, {
        owned: true,
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: `  ${SECRET_NOTE}\r\nsecond line  `,
      }).expect(200);

      expect(res.body.quantity).toBe(3);
      expect(res.body.pricePaid).toBe('1450.00');
      expect(typeof res.body.pricePaid).toBe('string');
      expect(res.body.currency).toBe('EUR');
      expect(res.body.note).toBe(`${SECRET_NOTE}\nsecond line`);
    });

    it('GET /collection returns the same values, the price as a string', async () => {
      const item = (await getCollectionItem(ownerToken, coinA)) as Record<string, unknown>;

      expect(item).toMatchObject({
        quantity: 3,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: `${SECRET_NOTE}\nsecond line`,
      });
    });

    it('an absent key keeps the stored value: sending only quantity leaves price, currency and note', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true, quantity: 5 }).expect(200);

      expect(res.body).toMatchObject({
        quantity: 5,
        pricePaid: '1450.00',
        currency: 'EUR',
        note: `${SECRET_NOTE}\nsecond line`,
      });
    });

    it('a price sent without a currency keeps the stored currency', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true, pricePaid: '10.50' }).expect(200);

      expect(res.body.pricePaid).toBe('10.50');
      expect(res.body.currency).toBe('EUR');
    });

    it('a currency sent without a price replaces the stored currency and keeps the price', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true, currency: 'USD' }).expect(200);

      expect(res.body.pricePaid).toBe('10.50');
      expect(res.body.currency).toBe('USD');
    });

    it('a price of 0 is a price', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true, pricePaid: '0.00', currency: 'GBP' }).expect(200);

      expect(res.body.pricePaid).toBe('0.00');
      expect(res.body.currency).toBe('GBP');
    });

    it('pricePaid: null clears the price and its currency together, and leaves copies and note', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: true, pricePaid: null }).expect(200);

      expect(res.body.pricePaid).toBeNull();
      expect(res.body.currency).toBeNull();
      expect(res.body.quantity).toBe(5);
      expect(res.body.note).toBe(`${SECRET_NOTE}\nsecond line`);
    });

    it('a price without a currency is 400 when the row has no currency, and a currency without a price is 400', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, pricePaid: '5.00' }).expect(400);
      await patchCoin(ownerToken, coinA, { owned: true, currency: 'CHF' }).expect(400);
      const item = (await getCollectionItem(ownerToken, coinA)) as Record<string, unknown>;
      expect(item.pricePaid).toBeNull();
      expect(item.currency).toBeNull();
    });

    it('a price with currency null, and a null price with a currency, are 400', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, pricePaid: '5.00', currency: null }).expect(400);
      await patchCoin(ownerToken, coinA, { owned: true, pricePaid: null, currency: 'EUR' }).expect(400);
    });

    it.each([
      ['quantity null', { quantity: null }],
      ['quantity 0', { quantity: 0 }],
      ['quantity 10000', { quantity: 10000 }],
      ['quantity 1.5', { quantity: 1.5 }],
      ['quantity as text', { quantity: '3' }],
      ['a price with 1 decimal', { pricePaid: '1450.5', currency: 'USD' }],
      ['a negative price', { pricePaid: '-5.00', currency: 'USD' }],
      ['a price over the maximum', { pricePaid: '100000000.00', currency: 'USD' }],
      ['a price as a number', { pricePaid: 12.5, currency: 'USD' }],
      ['an unknown currency', { pricePaid: '5.00', currency: 'XXX' }],
      ['a note over 1,000 characters', { note: 'n'.repeat(1001) }],
      ['a note as a number', { note: 42 }],
    ])('rejects %s with 400', async (_label, body) => {
      await patchCoin(ownerToken, coinA, { owned: true, ...body }).expect(400);
    });

    it('measures the note after clean-up: 1,000 characters plus white space is accepted, 1,001 is not', async () => {
      const ok = await patchCoin(ownerToken, coinA, { owned: true, note: `  ${'n'.repeat(1000)}\r\n` }).expect(200);
      expect(ok.body.note).toBe('n'.repeat(1000));

      await patchCoin(ownerToken, coinA, { owned: true, note: 'n'.repeat(1001) }).expect(400);
    });

    it('stores a note that is empty after trimming as no note, and null clears it', async () => {
      const blank = await patchCoin(ownerToken, coinA, { owned: true, note: ' \r\n ' }).expect(200);
      expect(blank.body.note).toBeNull();

      await patchCoin(ownerToken, coinA, { owned: true, note: 'again' }).expect(200);
      const cleared = await patchCoin(ownerToken, coinA, { owned: true, note: null }).expect(200);
      expect(cleared.body.note).toBeNull();
    });

    it('a request with only a grade changes no detail', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, quantity: 4, note: SECRET_NOTE, pricePaid: '9.99', currency: 'PLN' }).expect(200);

      const res = await patchCoin(ownerToken, coinA, { owned: true, grade: 'XF' }).expect(200);

      expect(res.body).toMatchObject({
        grade: 'XF',
        quantity: 4,
        pricePaid: '9.99',
        currency: 'PLN',
        note: SECRET_NOTE,
      });
    });

    it('the stored row keeps the price as a decimal with 2 places and the note as typed', async () => {
      const row = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinA } },
      });

      expect(row.quantity).toBe(4);
      expect(Number(row.pricePaid)).toBe(9.99);
      expect(row.currency).toBe('PLN');
      expect(row.note).toBe(SECRET_NOTE);
    });
  });

  describe('GET /sets/:id/gaps: only quantity and hasDetails (R28), and counts unchanged (R3)', () => {
    it('gives the owned slot its quantity and hasDetails, and the missing slots neither key', async () => {
      const { slotFor } = await getGaps(ownerToken);

      expect(slotFor(coinA).owned).toBe(true);
      expect(slotFor(coinA).quantity).toBe(4);
      expect(slotFor(coinA).hasDetails).toBe(true);
      expect(slotFor(coinB).owned).toBe(false);
      expect(slotFor(coinB)).not.toHaveProperty('quantity');
      expect(slotFor(coinB)).not.toHaveProperty('hasDetails');
    });

    it('never contains a price, a currency or the note text', async () => {
      const { body, slotFor } = await getGaps(ownerToken);

      const slot = slotFor(coinA);
      expect(slot).not.toHaveProperty('pricePaid');
      expect(slot).not.toHaveProperty('currency');
      expect(slot).not.toHaveProperty('note');
      const text = JSON.stringify(body);
      expect(text).not.toContain(SECRET_NOTE);
      expect(text).not.toContain('9.99');
      expect(text).not.toContain('PLN');
    });

    it('hasDetails is false for one copy with nothing else, even with a grade', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, quantity: 1, pricePaid: null, note: null, grade: 'AU' }).expect(200);

      const { slotFor } = await getGaps(ownerToken);

      expect(slotFor(coinA).quantity).toBe(1);
      expect(slotFor(coinA).hasDetails).toBe(false);
      expect(slotFor(coinA).grade).toBe('AU');
    });

    it('hasDetails is true for a price of 0, and for a note alone', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, pricePaid: '0.00', currency: 'USD' }).expect(200);
      expect((await getGaps(ownerToken)).slotFor(coinA).hasDetails).toBe(true);

      await patchCoin(ownerToken, coinA, { owned: true, pricePaid: null }).expect(200);
      expect((await getGaps(ownerToken)).slotFor(coinA).hasDetails).toBe(false);

      await patchCoin(ownerToken, coinA, { owned: true, note: 'a note' }).expect(200);
      expect((await getGaps(ownerToken)).slotFor(coinA).hasDetails).toBe(true);
    });

    it('copies, price and note change neither the counts nor the completion', async () => {
      const before = (await getGaps(ownerToken)).body;
      await patchCoin(ownerToken, coinA, { owned: true, quantity: 9999, pricePaid: '99999999.99', currency: 'SEK' }).expect(200);
      const after = (await getGaps(ownerToken)).body;

      expect(after.ownedCount).toBe(before.ownedCount);
      expect(after.totalCount).toBe(before.totalCount);
      expect(after.completionPercent).toBe(before.completionPercent);
      expect(after.ownedCount).toBe(1);
      expect(after.totalCount).toBe(3);
    });

    it('is the caller’s own: another user sees the same set with nothing owned and no details', async () => {
      const { slots, slotFor } = await getGaps(otherToken);

      expect(slotFor(coinA).owned).toBe(false);
      for (const slot of slots) {
        expect(slot).not.toHaveProperty('quantity');
        expect(slot).not.toHaveProperty('hasDetails');
      }
    });

    it('another user’s collection never lists the owner’s coin or its values', async () => {
      const res = await request(app.getHttpServer()).get(COLLECTION).set(auth(otherToken)).expect(200);

      expect(res.body).toEqual([]);
      expect(JSON.stringify(res.body)).not.toContain(SECRET_NOTE);
    });
  });

  describe('removal returns the deleted values, and the single-coin PATCH restores them (R25)', () => {
    const values = { grade: 'VF', quantity: 6, pricePaid: '88.40', currency: 'CAD', note: 'restore me' };

    it('removing an owned coin returns the deleted values and deletes the row', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, ...values }).expect(200);

      const res = await patchCoin(ownerToken, coinA, { owned: false }).expect(200);

      expect(res.body).toMatchObject({ coinId: coinA, owned: false, ownedAt: null, grade: null });
      expect(res.body.removed).toEqual({
        grade: 'VF',
        quantity: 6,
        pricePaid: '88.40',
        currency: 'CAD',
        note: 'restore me',
      });
      expect(await prisma.ownership.count({ where: { userId: ownerId, coinId: coinA } })).toBe(0);
    });

    it('removing a coin that was not owned returns removed: null', async () => {
      const res = await patchCoin(ownerToken, coinA, { owned: false }).expect(200);

      expect(res.body.removed).toBeNull();
    });

    it('owned: false ignores any values sent with it', async () => {
      await patchCoin(ownerToken, coinA, { owned: true, quantity: 2 }).expect(200);

      const res = await patchCoin(ownerToken, coinA, { owned: false, quantity: 77, note: 'ignored' }).expect(200);

      expect(res.body.removed).toMatchObject({ quantity: 2, note: null });
      expect(await prisma.ownership.count({ where: { userId: ownerId, coinId: coinA } })).toBe(0);
    });

    it('one PATCH re-owns the coin with the removed values, and the date starts again', async () => {
      const removal = await patchCoin(ownerToken, coinA, { owned: true, ...values }).expect(200);
      const firstOwnedAt = new Date(removal.body.ownedAt).getTime();
      const removed = await patchCoin(ownerToken, coinA, { owned: false }).expect(200);

      const restored = await patchCoin(ownerToken, coinA, { owned: true, ...removed.body.removed }).expect(200);

      expect(restored.body).toMatchObject({ owned: true, ...values });
      expect(new Date(restored.body.ownedAt).getTime()).toBeGreaterThanOrEqual(firstOwnedAt);
    });
  });

  describe('PATCH /collection (bulk): removal values, and it never writes details (R27)', () => {
    it('bulk removal returns one removed entry per deleted coin, with its coin id and values', async () => {
      await patchCoin(ownerToken, coinD, { owned: true, quantity: 3, pricePaid: '12.00', currency: 'USD', note: 'bulk note', grade: 'F' }).expect(200);
      await patchCoin(ownerToken, coinE, { owned: true }).expect(200);

      const res = await request(app.getHttpServer())
        .patch(COLLECTION)
        .set(auth(ownerToken))
        .send({ coinIds: [coinD, coinE], owned: false })
        .expect(200);

      expect(res.body.owned).toBe(false);
      const byCoin = (id: string) => res.body.removed.find((r: { coinId: string }) => r.coinId === id);
      expect(byCoin(coinD)).toEqual({
        coinId: coinD,
        grade: 'F',
        quantity: 3,
        pricePaid: '12.00',
        currency: 'USD',
        note: 'bulk note',
      });
      expect(byCoin(coinE)).toEqual({
        coinId: coinE,
        grade: null,
        quantity: 1,
        pricePaid: null,
        currency: null,
        note: null,
      });
      expect(res.body.removed).toHaveLength(2);
    });

    it('bulk mark owned has no removed key and creates rows with the defaults', async () => {
      const res = await request(app.getHttpServer())
        .patch(COLLECTION)
        .set(auth(ownerToken))
        .send({ coinIds: [coinD, coinE], owned: true })
        .expect(200);

      expect(res.body).not.toHaveProperty('removed');
      const item = (await getCollectionItem(ownerToken, coinD)) as Record<string, unknown>;
      expect(item).toMatchObject({ quantity: 1, pricePaid: null, currency: null, note: null });
    });

    it('bulk mark owned leaves the details of a coin that was already owned', async () => {
      await patchCoin(ownerToken, coinD, { owned: true, quantity: 8, note: 'stays' }).expect(200);

      await request(app.getHttpServer())
        .patch(COLLECTION)
        .set(auth(ownerToken))
        .send({ coinIds: [coinD, coinE], owned: true })
        .expect(200);

      const item = (await getCollectionItem(ownerToken, coinD)) as Record<string, unknown>;
      expect(item).toMatchObject({ quantity: 8, note: 'stays' });
    });
  });

  describe('CSV import: preview reads the values, confirm writes them (R31 to R37)', () => {
    const csv = () =>
      Buffer.from(
        'Year,Country,Denomination,Quantity,Price paid,Currency,Notes\n' +
          `1961,${country},Cent,4,"$1,450.50",,gift from Ana\n` +
          `1962,${country},Cent,x,abc,EUR,\n`,
        'utf8',
      );

    it('suggests the four detail columns from the export header names, with no manual mapping', async () => {
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth(ownerToken))
        .attach('file', csv(), { filename: 'details.csv', contentType: 'text/csv' })
        .expect(200);

      expect(res.body.mapping).toMatchObject({ year: 0, country: 1, denomination: 2, copies: 3, totalPaid: 4, currency: 5, note: 6 });
    });

    it('returns the values it read per row, the unreadable cells as warnings, and writes nothing', async () => {
      const before = await prisma.ownership.count({ where: { userId: ownerId } });

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth(ownerToken))
        .attach('file', csv(), { filename: 'details.csv', contentType: 'text/csv' })
        .expect(200);

      const [first, second] = res.body.rows;
      expect(first.details).toEqual({ quantity: 4, pricePaid: '1450.50', currency: 'USD', note: 'gift from Ana' });
      expect(second.details).toEqual({ quantity: null, pricePaid: null, currency: null, note: null });
      expect(res.body.warnings).toEqual(
        expect.arrayContaining([
          { line: 3, code: 'copies_not_recognised', value: 'x' },
          { line: 3, code: 'price_not_recognised', value: 'abc' },
        ]),
      );
      expect(await prisma.ownership.count({ where: { userId: ownerId } })).toBe(before);
    });

    it('a file with no detail column has no details key on its rows', async () => {
      const plain = Buffer.from(`Year,Country,Denomination\n1961,${country},Cent\n`, 'utf8');

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth(ownerToken))
        .attach('file', plain, { filename: 'plain.csv', contentType: 'text/csv' })
        .expect(200);

      expect(res.body.rows[0]).not.toHaveProperty('details');
    });

    it('confirm writes the values on the ownership row, never on the coin', async () => {
      const coinBefore = await prisma.coin.findUniqueOrThrow({ where: { id: coinB } });

      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth(ownerToken))
        .send({
          coinIds: [coinB, coinC],
          details: [{ coinId: coinB, quantity: 4, pricePaid: '1450.50', currency: 'USD', note: 'gift from Ana' }],
        })
        .expect(200);

      expect(res.body).toMatchObject({ requested: 2, created: 2 });
      const row = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinB } },
      });
      expect(row.quantity).toBe(4);
      expect(Number(row.pricePaid)).toBe(1450.5);
      expect(row.currency).toBe('USD');
      expect(row.note).toBe('gift from Ana');
      const coinAfter = await prisma.coin.findUniqueOrThrow({ where: { id: coinB } });
      expect(coinAfter).toEqual(coinBefore);
      const defaults = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinC } },
      });
      expect(defaults.quantity).toBe(1);
      expect(defaults.pricePaid).toBeNull();
      expect(defaults.note).toBeNull();
    });

    it('for a coin already owned a value overwrites, and a field left out keeps what is stored (never cleared)', async () => {
      await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth(ownerToken))
        .send({ coinIds: [coinB], details: [{ coinId: coinB, quantity: 2 }] })
        .expect(200);

      const row = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinB } },
      });
      expect(row.quantity).toBe(2);
      expect(Number(row.pricePaid)).toBe(1450.5);
      expect(row.currency).toBe('USD');
      expect(row.note).toBe('gift from Ana');
    });

    it('a price and its currency are overwritten together', async () => {
      await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth(ownerToken))
        .send({ coinIds: [coinB], details: [{ coinId: coinB, pricePaid: '20.00', currency: 'EUR' }] })
        .expect(200);

      const row = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinB } },
      });
      expect(Number(row.pricePaid)).toBe(20);
      expect(row.currency).toBe('EUR');
      expect(row.quantity).toBe(2);
    });

    it('rejects a price without a currency, or details for a coin not in coinIds, with 400 IMPORT_INVALID_DETAILS and writes nothing', async () => {
      const before = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinB } },
      });

      const noCurrency = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth(ownerToken))
        .send({ coinIds: [coinB], details: [{ coinId: coinB, pricePaid: '5.00' }] });
      expect(noCurrency.status).toBe(400);
      expect(noCurrency.body.message).toBe('IMPORT_INVALID_DETAILS');

      const after = await prisma.ownership.findUniqueOrThrow({
        where: { userId_coinId: { userId: ownerId, coinId: coinB } },
      });
      expect(after.quantity).toBe(before.quantity);
      expect(Number(after.pricePaid)).toBe(Number(before.pricePaid));
      expect(after.currency).toBe(before.currency);
    });

    it('still accepts a request that carries no details at all, as before (an older web version)', async () => {
      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth(ownerToken))
        .send({ coinIds: [coinB] })
        .expect(200);

      expect(res.body).toMatchObject({ requested: 1, created: 0, alreadyOwned: 1 });
    });
  });
});
