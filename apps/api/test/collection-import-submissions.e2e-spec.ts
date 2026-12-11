/**
 * Tests for: confirm with submissions, own pending re-match and admin group approval (e2e)
 * Contract source: runs/run_20261211_063437/plan.md § Interface Contract (API: endpoints, Test notes)
 * Covers criteria: #2, #5, #8, #11, #12, #15, #16, #17, #30 (from runs/run_20261211_063437/prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL (Verify's `api e2e` step, throwaway DB). All coins use a country that is unique to this
 * run and are deleted in afterAll. Throttle budget per app instance: register 3, login 3 (limit 5 each), preview 2
 * (limit 10), confirm 4 (limit 5). The large-body check uses its own app instance.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PREVIEW = '/api/v1/collection/import/preview';
const CONFIRM = '/api/v1/collection/import/confirm';
const ADMIN_COINS = '/api/v1/admin/coins';

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Collection import own coins (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Own ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const emails = {
    first: `e2e-own-first-${stamp}@example.com`,
    second: `e2e-own-second-${stamp}@example.com`,
    admin: `e2e-own-admin-${stamp}@example.com`,
  };
  const tokens = { first: '', second: '', admin: '' };
  const ids = { first: '', second: '', admin: '' };

  const auth = (who: keyof typeof tokens) => ({ Authorization: `Bearer ${tokens[who]}` });

  const csv = () =>
    Buffer.from(
      'Year,Country,Denomination,Mint Mark,Title\n' +
        `1960,${country},Franc,,Secret title one\n` +
        `1961,${country},Franc,B,Secret title two\n`,
      'utf8',
    );

  const submissions = () => [
    { line: 2, country, denomination: 'Franc', year: 1960, mintMark: '', variety: '', grade: 'VF' },
    { line: 3, country, denomination: 'Franc', year: 1961, mintMark: 'B', variety: '' },
  ];

  const preview = (who: keyof typeof tokens) =>
    request(app.getHttpServer())
      .post(PREVIEW)
      .set(auth(who))
      .attach('file', csv(), { filename: 'own.csv', contentType: 'text/csv' })
      .expect(200);

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);

    for (const who of ['first', 'second', 'admin'] as const) {
      const email = emails[who];
      await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, password }).expect(201);
      const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password }).expect(200);
      tokens[who] = login.body.accessToken;
      ids[who] = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId: { in: Object.values(ids) } } });
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await app.close();
  });

  it('creates pending import coins with identity facts only and marks them owned', async () => {
    const first = await preview('first');
    expect(first.body.rows.map((r: { status: string }) => r.status)).toEqual(['unmatched', 'unmatched']);
    expect(first.body.rows[1].parsed).toEqual({
      country: null,
      countryRaw: country,
      denomination: null,
      denominationRaw: 'Franc',
      year: 1961,
      mintMark: 'B',
      variety: '',
    });

    const res = await request(app.getHttpServer())
      .post(CONFIRM)
      .set(auth('first'))
      .send({ coinIds: [], submissions: submissions() })
      .expect(200);

    expect(res.body).toEqual({
      requested: 0,
      created: 0,
      alreadyOwned: 0,
      submitted: 2,
      ownedExisting: 0,
      skipped: [],
    });

    const coins = await prisma.coin.findMany({ where: { country }, orderBy: { year: 'asc' } });
    expect(coins).toHaveLength(2);
    for (const coin of coins) {
      expect(coin).toMatchObject({
        name: `${country} Franc`,
        status: 'pending',
        submissionSource: 'import',
        submittedByUserId: ids.first,
        material: null,
        mintage: null,
        obverseImageUrl: null,
      });
      expect(coin.submittedAt).not.toBeNull();
      expect(JSON.stringify(coin)).not.toContain('Secret title');
    }
    const owned = await prisma.ownership.findMany({ where: { userId: ids.first }, include: { coin: true } });
    expect(owned.map((o) => [o.coin.year, o.grade]).sort()).toEqual([
      [1960, 'VF'],
      [1961, null],
    ]);

    // My submissions carries the source; the public catalog does not list pending coins.
    const mine = await request(app.getHttpServer())
      .get('/api/v1/catalog')
      .query({ submittedByMe: 'true', country })
      .set(auth('first'))
      .expect(200);
    expect(mine.body.items.map((c: { submissionSource: string }) => c.submissionSource)).toEqual(['import', 'import']);
    const publicList = await request(app.getHttpServer()).get('/api/v1/catalog').query({ country }).expect(200);
    expect(publicList.body.total).toBe(0);
  });

  it('matches the own pending coins on a second preview', async () => {
    const res = await preview('first');
    expect(
      res.body.rows.map((r: { status: string; alreadyOwned: boolean; coin: { status: string } }) => ({
        status: r.status,
        alreadyOwned: r.alreadyOwned,
        coinStatus: r.coin.status,
      })),
    ).toEqual([
      { status: 'matched', alreadyOwned: true, coinStatus: 'pending' },
      { status: 'matched', alreadyOwned: true, coinStatus: 'pending' },
    ]);
  });

  it("skips another user's same rows without creating or exposing anything", async () => {
    const res = await request(app.getHttpServer())
      .post(CONFIRM)
      .set(auth('second'))
      .send({ coinIds: [], submissions: submissions() })
      .expect(200);

    expect(res.body).toEqual({
      requested: 0,
      created: 0,
      alreadyOwned: 0,
      submitted: 0,
      ownedExisting: 0,
      skipped: [
        { line: 2, reason: 'already_submitted' },
        { line: 3, reason: 'already_submitted' },
      ],
    });
    expect(await prisma.coin.count({ where: { country } })).toBe(2);
    expect(await prisma.ownership.count({ where: { userId: ids.second } })).toBe(0);
  });

  it('rejects coinIds [] without submissions and an omitted coinIds with 400', async () => {
    await request(app.getHttpServer()).post(CONFIRM).set(auth('second')).send({ coinIds: [] }).expect(400);
    await request(app.getHttpServer()).post(CONFIRM).set(auth('second')).send({ submissions: submissions() }).expect(400);
  });

  it('keeps the admin routes admin-only', async () => {
    await request(app.getHttpServer()).get(`${ADMIN_COINS}/import-groups`).set(auth('first')).expect(403);
    await request(app.getHttpServer())
      .post(`${ADMIN_COINS}/approve-group`)
      .set(auth('first'))
      .send({ country, denomination: 'Franc' })
      .expect(403);
    expect(await prisma.coin.count({ where: { country, status: 'pending' } })).toBe(2);
  });

  it('lists the group, filters by source and approves the group into the public catalog', async () => {
    const groups = await request(app.getHttpServer())
      .get(`${ADMIN_COINS}/import-groups`)
      .set(auth('admin'))
      .expect(200);
    expect(groups.body.filter((g: { country: string }) => g.country === country)).toEqual([
      { country, denomination: 'Franc', count: 2 },
    ]);

    await request(app.getHttpServer()).get(ADMIN_COINS).query({ source: 'nope' }).set(auth('admin')).expect(400);

    const otherSpelling = await request(app.getHttpServer())
      .post(`${ADMIN_COINS}/approve-group`)
      .set(auth('admin'))
      .send({ country: country.toLowerCase(), denomination: 'Franc' })
      .expect(200);
    expect(otherSpelling.body).toEqual({ count: 0 });

    const approved = await request(app.getHttpServer())
      .post(`${ADMIN_COINS}/approve-group`)
      .set(auth('admin'))
      .send({ country, denomination: 'Franc' })
      .expect(200);
    expect(approved.body).toEqual({ count: 2 });

    const publicList = await request(app.getHttpServer()).get('/api/v1/catalog').query({ country }).expect(200);
    expect(publicList.body.total).toBe(2);
    expect(JSON.stringify(publicList.body)).not.toContain('submissionSource');
  });
});

describe('Collection import confirm body size (e2e)', () => {
  let app: NestExpressApplication;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
  });

  it('does not reject a confirm body of about 250 kB with 413', async () => {
    const res = await request(app.getHttpServer())
      .post(CONFIRM)
      .send({ coinIds: [], padding: 'x'.repeat(250_000) });

    // Unauthenticated, so the request stops at the auth guard once the body has been accepted.
    expect(res.status).toBe(401);
  });
});
