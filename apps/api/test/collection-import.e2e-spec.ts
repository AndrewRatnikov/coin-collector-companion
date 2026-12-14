/**
 * Tests for: POST /collection/import/preview and POST /collection/import/confirm (e2e)
 * Contract source: runs/run_20261005_212015/plan.md § Interface Contract (API endpoints) and § Test notes (E2E)
 *                  and runs/run_20261211_063437/plan.md § Interface Contract (API: endpoints, Test notes)
 *                  and runs/run_20261212_220243/plan.md § Interface Contract (API: body limits, IMPORT_MAX_FILE_BYTES)
 * Covers criteria: #1, #2, #3, #4, #5, #6, #9, #10, #11, #22 (from runs/run_20261005_212015/prd.md);
 *                  #5, #6, #7 (from runs/run_20261211_063437/prd.md);
 *                  R40, the 5 MB file and confirm limits (from runs/run_20261212_220243/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step (throwaway DB), like the other
 * *.e2e-spec.ts files. One real user is registered through the real /auth endpoints; approved, pending and
 * rejected coins with a unique country are created directly through PrismaService and everything is deleted in
 * afterAll. Throttle budget per app instance: preview 8 calls (limit 10), confirm 5 calls (limit 5),
 * register 1 and login 1 (limit 5 each). The 429 checks and the body-limit checks use their own app instances.
 */

import { randomUUID } from 'node:crypto';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { IMPORT_MAX_FILE_BYTES } from '@coin-collector/shared';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PREVIEW = '/api/v1/collection/import/preview';
const CONFIRM = '/api/v1/collection/import/confirm';
const LOGIN = '/api/v1/auth/login';

// What a confirm without submissions adds to the response.
const NO_SUBMISSIONS = { submitted: 0, ownedExisting: 0, skipped: [] };

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

function csvBuffer(text: string): Buffer {
  return Buffer.from(text, 'utf8');
}

describe('Collection import (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Import ${stamp}`;
  const email = `e2e-collection-import-${stamp}@example.com`;
  const password = 'correct-horse-battery-staple';

  let token: string;
  let userId: string;
  let coinA: string; // 1950 D, approved
  let coinB: string; // 1951 S, approved
  let coinC: string; // 1952 (no mint mark), approved, already owned before the import
  let pendingCoin: string; // 1953, the user's own pending submission
  let strayPendingCoin: string; // 1954, pending, not submitted by this user
  let preexistingOwnedAt: Date;

  const auth = () => ({ Authorization: `Bearer ${token}` });

  const countState = async () => ({
    ownership: await prisma.ownership.count({ where: { userId } }),
    coins: await prisma.coin.count({ where: { country } }),
    userSets: await prisma.userSet.count({ where: { userId } }),
    userSetCoins: await prisma.userSetCoin.count({ where: { userSet: { userId } } }),
  });

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, password }).expect(201);
    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password }).expect(200);
    token = login.body.accessToken;
    userId = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

    const base = { country, denomination: 'Cent', variety: '' };
    coinA = (
      await prisma.coin.create({ data: { ...base, year: 1950, mintMark: 'D', name: 'E2E Import A', status: 'approved' } })
    ).id;
    coinB = (
      await prisma.coin.create({ data: { ...base, year: 1951, mintMark: 'S', name: 'E2E Import B', status: 'approved' } })
    ).id;
    coinC = (
      await prisma.coin.create({ data: { ...base, year: 1952, mintMark: '', name: 'E2E Import C', status: 'approved' } })
    ).id;
    pendingCoin = (
      await prisma.coin.create({
        data: {
          ...base,
          year: 1953,
          mintMark: '',
          name: 'E2E Import Pending',
          status: 'pending',
          submittedByUserId: userId,
          submittedAt: new Date(),
        },
      })
    ).id;
    strayPendingCoin = (
      await prisma.coin.create({
        data: { ...base, year: 1954, mintMark: '', name: 'E2E Import Stray', status: 'pending', submittedAt: new Date() },
      })
    ).id;
    await prisma.coin.create({
      data: {
        ...base,
        year: 1955,
        mintMark: '',
        name: 'E2E Import Rejected',
        status: 'rejected',
        submittedByUserId: userId,
        submittedAt: new Date(),
      },
    });

    const owned = await prisma.ownership.create({ data: { userId, coinId: coinC } });
    preexistingOwnedAt = owned.ownedAt;
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  const importCsv = () =>
    csvBuffer(
      'Year,Country,Denomination,Mint Mark\n' +
        `1950,${country},Cent,D\n` +
        `1951,${country},1 cent,S\n` +
        `1952,${country},Cent,\n` +
        `1953,${country},Cent,\n` +
        `1999,${country},Cent,\n` +
        `1954,${country},Cent,\n` +
        `1955,${country},Cent,\n`,
    );

  describe('authentication (criterion #1)', () => {
    it('POST /preview without a token returns 401', async () => {
      await request(app.getHttpServer())
        .post(PREVIEW)
        .attach('file', importCsv(), { filename: 'c.csv', contentType: 'text/csv' })
        .expect(401);
    });

    it('POST /confirm without a token returns 401 and writes nothing', async () => {
      const before = await countState();
      await request(app.getHttpServer()).post(CONFIRM).send({ coinIds: [coinA] }).expect(401);
      expect(await countState()).toEqual(before);
    });
  });

  describe('preview (criteria #2, #22)', () => {
    it('matches rows including the own pending coin, never another pending or rejected coin, and writes nothing', async () => {
      const before = await countState();

      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .attach('file', importCsv(), { filename: 'c.csv', contentType: 'text/csv' })
        .expect(200);

      expect(res.body.delimiter).toBe(',');
      expect(res.body.headers).toEqual(['Year', 'Country', 'Denomination', 'Mint Mark']);
      expect(res.body.mapping).toEqual({ year: 0, country: 1, denomination: 2, mintMark: 3 });
      expect(res.body.rows).toHaveLength(7);

      const [rowA, rowB, rowC, rowPending, rowUnknown, rowStray, rowRejected] = res.body.rows;
      expect(rowA).toMatchObject({ line: 2, status: 'matched', alreadyOwned: false, parsed: null });
      expect(rowA.coin).toMatchObject({ id: coinA, status: 'approved' });
      expect(rowB).toMatchObject({ line: 3, status: 'matched', alreadyOwned: false });
      expect(rowB.coin.id).toBe(coinB);
      expect(rowC).toMatchObject({ line: 4, status: 'matched', alreadyOwned: true });
      expect(rowC.coin.id).toBe(coinC);
      expect(rowPending).toMatchObject({ line: 5, status: 'matched', alreadyOwned: false });
      expect(rowPending.coin).toMatchObject({ id: pendingCoin, status: 'pending' });
      expect(rowUnknown).toMatchObject({ line: 6, status: 'unmatched', reason: 'no_such_coin' });
      expect(rowUnknown.parsed).toMatchObject({ countryRaw: country, denominationRaw: 'Cent', year: 1999 });
      expect(rowStray).toMatchObject({ line: 7, status: 'unmatched', coin: null, candidates: [] });
      expect(rowRejected).toMatchObject({ line: 8, status: 'unmatched', coin: null, candidates: [] });
      expect(res.body.summary).toMatchObject({
        total: 7,
        matched: 4,
        alreadyOwned: 1,
        unmatched: 3,
        toImport: 3,
      });

      const body = JSON.stringify(res.body);
      expect(body).not.toContain('submittedByUserId');
      expect(body).not.toContain('submissionSource');
      expect(body).not.toContain(strayPendingCoin);

      expect(await countState()).toEqual(before);
    });

    it('rejects a request without a file with 400 IMPORT_FILE_REQUIRED', async () => {
      const res = await request(app.getHttpServer()).post(PREVIEW).set(auth()).field('mapping', '{}').expect(400);
      expect(res.body.message).toBe('IMPORT_FILE_REQUIRED');
    });

    it('rejects an empty file with 400', async () => {
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .attach('file', Buffer.alloc(0), { filename: 'empty.csv', contentType: 'text/csv' });
      expect(res.status).toBe(400);
    });

    it('the file limit is 5 MB', () => {
      expect(IMPORT_MAX_FILE_BYTES).toBe(5 * 1024 * 1024);
    });

    it('accepts a file of about 2 MB, which the old 1 MB limit refused (R40)', async () => {
      const bigNote = 'n'.repeat(2 * 1024 * 1024);
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .attach('file', csvBuffer(`Year,Country,Denomination,Notes\n1950,${country},Cent,${bigNote}\n`), {
          filename: 'notes.csv',
          contentType: 'text/csv',
        });

      expect(res.status).toBe(200);
      expect(res.body.rows).toHaveLength(1);
      expect(res.body.rows[0]).toMatchObject({ line: 2, status: 'matched' });
      expect(res.body.rows[0].details).toMatchObject({ note: null });
      expect(res.body.warnings).toContainEqual({ line: 2, code: 'note_too_long', value: '' });
    });

    it('rejects a file over 5 MB with 413', async () => {
      const big = Buffer.concat([csvBuffer('Year,Country,Denomination\n'), Buffer.alloc(IMPORT_MAX_FILE_BYTES + 1024, 'a')]);
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .attach('file', big, { filename: 'big.csv', contentType: 'text/csv' });
      expect(res.status).toBe(413);
    });

    it('rejects 2,001 data rows with 400 IMPORT_TOO_MANY_ROWS', async () => {
      const rows = Array.from({ length: 2001 }, () => `1950,${country},Cent,D`).join('\n');
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .attach('file', csvBuffer(`Year,Country,Denomination,Mint Mark\n${rows}\n`), {
          filename: 'many.csv',
          contentType: 'text/csv',
        })
        .expect(400);
      expect(res.body.message).toBe('IMPORT_TOO_MANY_ROWS');
    });
  });

  describe('confirm (criteria #3, #4, #5, #6)', () => {
    it('creates Ownership for new coins only, leaving Coin, UserSet, UserSetCoin and the existing ownership untouched', async () => {
      const before = await countState();

      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth())
        .send({ coinIds: [coinA, coinB, coinC, coinA] })
        .expect(200);

      expect(res.body).toEqual({ requested: 3, created: 2, alreadyOwned: 1, ...NO_SUBMISSIONS });

      const after = await countState();
      expect(after.ownership).toBe(before.ownership + 2);
      expect(after.coins).toBe(before.coins);
      expect(after.userSets).toBe(before.userSets);
      expect(after.userSetCoins).toBe(before.userSetCoins);

      const owned = await prisma.ownership.findMany({ where: { userId } });
      expect(owned.map((o) => o.coinId).sort()).toEqual([coinA, coinB, coinC].sort());
      const preexisting = owned.find((o) => o.coinId === coinC);
      expect(preexisting?.ownedAt.getTime()).toBe(preexistingOwnedAt.getTime());
    });

    it('re-confirming the same ids creates nothing and reports everything as already owned', async () => {
      const before = await countState();
      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth())
        .send({ coinIds: [coinA, coinB, coinC] })
        .expect(200);
      expect(res.body).toEqual({ requested: 3, created: 0, alreadyOwned: 3, ...NO_SUBMISSIONS });
      expect(await countState()).toEqual(before);
    });

    it("accepts the user's own pending coin id", async () => {
      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth())
        .send({ coinIds: [coinA, pendingCoin] })
        .expect(200);
      expect(res.body).toEqual({ requested: 2, created: 1, alreadyOwned: 1, ...NO_SUBMISSIONS });
      expect(await prisma.ownership.count({ where: { userId, coinId: pendingCoin } })).toBe(1);
    });

    it("rejects a pending coin that isn't the user's with 400 IMPORT_UNKNOWN_COIN and writes nothing", async () => {
      const before = await countState();
      const res = await request(app.getHttpServer())
        .post(CONFIRM)
        .set(auth())
        .send({ coinIds: [coinA, strayPendingCoin] })
        .expect(400);
      expect(res.body.message).toBe('IMPORT_UNKNOWN_COIN');
      expect(await countState()).toEqual(before);
    });
  });

  describe('re-preview after confirm (criterion #5)', () => {
    it('reports every matched row as already owned and nothing to import, honouring an explicit mapping', async () => {
      const mapping = { year: 0, country: 1, denomination: 2, mintMark: 3 };
      const res = await request(app.getHttpServer())
        .post(PREVIEW)
        .set(auth())
        .field('mapping', JSON.stringify(mapping))
        .attach('file', importCsv(), { filename: 'c.csv', contentType: 'text/csv' })
        .expect(200);

      expect(res.body.mapping).toEqual(mapping);
      const matched = res.body.rows.filter((r: { status: string }) => r.status === 'matched');
      expect(matched).toHaveLength(4);
      expect(matched.every((r: { alreadyOwned: boolean }) => r.alreadyOwned)).toBe(true);
      expect(res.body.summary).toMatchObject({ matched: 4, alreadyOwned: 4, toImport: 0 });
    });
  });
});

describe('Collection import body limits (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const email = `e2e-import-limits-${stamp}@example.com`;
  const password = 'correct-horse-battery-staple';
  let token: string;

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);
    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, password }).expect(201);
    const login = await request(app.getHttpServer()).post(LOGIN).send({ email, password }).expect(200);
    token = login.body.accessToken;
  });

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
  });

  it('the confirm path takes a JSON body of about 2 MB: it is judged on its content, not refused with 413', async () => {
    // 2,000 coins, each with a note of 1,000 characters: just over 2 MB, above the 1 MB limit of every other route.
    const coinIds = Array.from({ length: 2000 }, () => randomUUID());
    const details = coinIds.map((coinId) => ({ coinId, note: 'n'.repeat(1000) }));
    const body = JSON.stringify({ coinIds, details });
    expect(body.length).toBeGreaterThan(1_048_576);

    const res = await request(app.getHttpServer())
      .post(CONFIRM)
      .set({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })
      .send(body);

    expect(res.status).not.toBe(413);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe('IMPORT_UNKNOWN_COIN');
  });

  it('the confirm path still refuses a JSON body over 5 MB with 413', async () => {
    const body = JSON.stringify({ coinIds: [randomUUID()], details: [{ coinId: randomUUID(), note: 'n'.repeat(5 * 1024 * 1024 + 1024) }] });
    const res = await request(app.getHttpServer())
      .post(CONFIRM)
      .set({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })
      .send(body);
    expect(res.status).toBe(413);
  });

  it('every other JSON route keeps 1 MB: a 1.2 MB login body is refused with 413 before authentication', async () => {
    const res = await request(app.getHttpServer())
      .post(LOGIN)
      .set('Content-Type', 'application/json')
      .send(JSON.stringify({ email, password: 'p'.repeat(1_200_000) }));
    expect(res.status).toBe(413);
  });

  it('a query string on the confirm path does not change which limit applies', async () => {
    const body = JSON.stringify({ coinIds: [randomUUID()], note: 'n'.repeat(1_200_000) });
    const res = await request(app.getHttpServer())
      .post(`${CONFIRM}?x=1`)
      .set({ Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' })
      .send(body);
    expect(res.status).not.toBe(413);
  });
});

describe('Collection import rate limits (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('POST /preview: the 11th request within the window returns 429', async () => {
    for (let i = 0; i < 10; i++) {
      const res = await request(app.getHttpServer()).post(PREVIEW);
      expect(res.status).toBe(401);
    }
    const res = await request(app.getHttpServer()).post(PREVIEW);
    expect(res.status).toBe(429);
  });

  it('POST /confirm: the 6th request within the window returns 429', async () => {
    for (let i = 0; i < 5; i++) {
      const res = await request(app.getHttpServer()).post(CONFIRM).send({ coinIds: [] });
      expect(res.status).toBe(401);
    }
    const res = await request(app.getHttpServer()).post(CONFIRM).send({ coinIds: [] });
    expect(res.status).toBe(429);
  });
});
