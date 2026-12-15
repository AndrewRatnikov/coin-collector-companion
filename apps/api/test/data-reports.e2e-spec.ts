/**
 * Tests for: POST /catalog/:id/reports, GET /reports/mine, GET /admin/reports, GET /admin/reports/open-count,
 *            PATCH /admin/reports/:id (e2e)
 * Contract source: runs/run_20261215_071823/plan.md § Interface Contract → API module (status codes, privacy)
 * Covers criteria: #1, #2, #3, #4, #5, #6, #24 (from prd.md)
 *
 * CONTRACT_GAP: none.
 *
 * Hits the real test database via AppModule/PrismaService, like the other e2e specs. The app is built with
 * TRUST_PROXY_HOPS=1 and every request group sends its own X-Forwarded-For (pattern: rate-limit.e2e-spec.ts),
 * so the 5-per-hour report limit and the 5-per-minute register/login limits never trip by accident.
 * Coins and most reports are created through Prisma with unique stamps; users are registered through the API and
 * promoted with prisma.user.update. Table-wide numbers (openCount, total) are only asserted as "at least my rows",
 * and exact checks are scoped to my own coins (e2e suites run in parallel against one database). Everything created
 * here is removed in afterAll, scoped to the ids and emails this spec created.
 */

import { NestExpressApplication } from '@nestjs/platform-express';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import type { DataReportCategory, DataReportStatus } from '@coin-collector/shared';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const UNKNOWN_ID = '3fa85f64-5717-4562-b3fc-2c963f66afa6';
const IMAGE_URL = 'https://img.example.com/e2e-reports-secret.jpg';

describe('data reports (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  const originalHops = process.env.TRUST_PROXY_HOPS;

  const stamp = Date.now();
  const password = 'correct-horse-battery-staple';
  const emails = {
    a: `e2e-reports-a-${stamp}@example.com`,
    b: `e2e-reports-b-${stamp}@example.com`,
    admin: `e2e-reports-admin-${stamp}@example.com`,
    f: `e2e-reports-f-${stamp}@example.com`,
    admin2: `e2e-reports-admin2-${stamp}@example.com`,
  };
  const tokens = {} as Record<keyof typeof emails, string>;
  const ids = {} as Record<keyof typeof emails, string>;
  const createdCoinIds: string[] = [];
  const coins = {} as Record<
    'main' | 'pending' | 'submitted' | 'flow' | 'mineA' | 'mineB' | 'adminA' | 'adminB' | 'del',
    string
  >;

  let ipCounter = 0;
  const nextIp = () => `203.0.113.${(ipCounter += 1)}`;
  const http = () => request(app.getHttpServer());
  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });

  function postReport(coinId: string, token: string, body: unknown, ip: string = nextIp()) {
    return http()
      .post(`/api/v1/catalog/${coinId}/reports`)
      .set('X-Forwarded-For', ip)
      .set(bearer(token))
      .send(body as object);
  }

  async function createCoin(
    tag: string,
    year: number,
    status: 'approved' | 'pending',
    submittedByUserId: string | null,
    extra: Record<string, unknown> = {},
  ): Promise<string> {
    const coin = await prisma.coin.create({
      data: {
        country: 'USA',
        denomination: `E2E Reports ${stamp}`,
        year,
        mintMark: 'D',
        variety: `e2e-reports-${stamp}-${tag}`,
        name: `E2E Reports ${stamp} ${tag}`,
        status,
        submittedByUserId,
        submittedAt: submittedByUserId ? new Date() : null,
        mintage: 484000,
        isKeyDate: true,
        diameterMm: 19.05,
        weightG: 3.11,
        thicknessMm: 1.55,
        material: 'Bronze',
        ...extra,
      },
    });
    createdCoinIds.push(coin.id);
    return coin.id;
  }

  async function seedReport(data: {
    userId: string;
    coinId: string;
    category: DataReportCategory;
    status?: DataReportStatus;
    suggestedValue?: string;
    shownValue?: string;
    note?: string;
    reply?: string;
    createdAt?: Date;
    resolvedAt?: Date;
    resolvedById?: string;
  }): Promise<string> {
    return (await prisma.dataReport.create({ data })).id;
  }

  async function registerAndLogin(email: string): Promise<string> {
    const ip = nextIp();
    await http().post('/api/v1/auth/register').set('X-Forwarded-For', ip).send({ email, password }).expect(201);
    const login = await http().post('/api/v1/auth/login').set('X-Forwarded-For', ip).send({ email, password }).expect(200);
    return login.body.accessToken as string;
  }

  function messagesOf(res: request.Response): string[] {
    const message: unknown = res.body.message;
    return Array.isArray(message) ? message.map(String) : [String(message)];
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    process.env.TRUST_PROXY_HOPS = '1';
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    for (const key of Object.keys(emails) as (keyof typeof emails)[]) {
      tokens[key] = await registerAndLogin(emails[key]);
      ids[key] = (await prisma.user.findUniqueOrThrow({ where: { email: emails[key] } })).id;
    }
    await prisma.user.update({ where: { id: ids.admin }, data: { role: 'admin' } });
    await prisma.user.update({ where: { id: ids.admin2 }, data: { role: 'admin' } });

    coins.main = await createCoin('main', 1901, 'approved', null, { obverseImageUrl: IMAGE_URL });
    coins.pending = await createCoin('pending', 1902, 'pending', ids.a);
    coins.submitted = await createCoin('submitted', 1903, 'approved', ids.a);
    coins.flow = await createCoin('flow', 1904, 'approved', null);
    coins.mineA = await createCoin('mine-a', 1905, 'approved', null);
    coins.mineB = await createCoin('mine-b', 1906, 'approved', null);
    coins.adminA = await createCoin('admin-a', 1907, 'approved', null, { obverseImageUrl: IMAGE_URL });
    coins.adminB = await createCoin('admin-b', 1908, 'approved', ids.a);
    coins.del = await createCoin('del', 1909, 'approved', null);
  });

  afterAll(async () => {
    // Guard id-keyed cleanup: Prisma ignores `undefined` filters, so an empty list must never widen the delete.
    if (createdCoinIds.length > 0) {
      await prisma.coin.deleteMany({ where: { id: { in: createdCoinIds } } });
    }
    await prisma.user.deleteMany({ where: { email: { in: Object.values(emails) } } });
    await app.close();
    if (originalHops === undefined) {
      delete process.env.TRUST_PROXY_HOPS;
    } else {
      process.env.TRUST_PROXY_HOPS = originalHops;
    }
  });

  describe('POST /catalog/:id/reports', () => {
    it('rejects a missing token with 401', async () => {
      await http()
        .post(`/api/v1/catalog/${coins.main}/reports`)
        .set('X-Forwarded-For', nextIp())
        .send({ category: 'photo' })
        .expect(401);
    });

    it('answers 400 for a malformed coin id', async () => {
      await postReport('not-a-uuid', tokens.a, { category: 'photo' }).expect(400);
    });

    it('answers 404 for a coin that does not exist', async () => {
      await postReport(UNKNOWN_ID, tokens.a, { category: 'photo' }).expect(404);
    });

    it('answers 404 for a pending coin, even for its own submitter', async () => {
      await postReport(coins.pending, tokens.a, { category: 'photo' }).expect(404);
      expect(await prisma.dataReport.count({ where: { coinId: coins.pending } })).toBe(0);
    });

    it('creates a report: 201, the reporter view, the shown value saved, the coin untouched (R1, R5)', async () => {
      const before = await prisma.coin.findUniqueOrThrow({ where: { id: coins.main } });

      const res = await postReport(coins.main, tokens.a, {
        category: 'mintage',
        suggestedValue: '0500000',
        sourceUrl: 'https://example.com/mintage',
        note: '  The mint report says 500,000.  ',
      }).expect(201);

      expect(res.body).toMatchObject({
        coinId: coins.main,
        category: 'mintage',
        suggestedValue: '500000',
        shownValue: '484000',
        sourceUrl: 'https://example.com/mintage',
        note: 'The mint report says 500,000.',
        status: 'open',
        reply: null,
        resolvedAt: null,
      });
      expect(res.body.coin).toMatchObject({ id: coins.main, country: 'USA', year: 1901, mintMark: 'D' });
      expect(res.body).not.toHaveProperty('userId');
      expect(res.body).not.toHaveProperty('resolvedById');
      expect(JSON.stringify(res.body)).not.toContain('submittedByUserId');

      const row = await prisma.dataReport.findUniqueOrThrow({ where: { id: res.body.id as string } });
      expect(row.userId).toBe(ids.a);
      expect(row.shownValue).toBe('484000');

      const after = await prisma.coin.findUniqueOrThrow({ where: { id: coins.main } });
      expect(after.mintage).toBe(before.mintage);
      expect(after.updatedAt.getTime()).toBe(before.updatedAt.getTime());
    });

    it('answers 409 for a second open report on the same coin and category, and writes nothing', async () => {
      const before = await prisma.dataReport.count({ where: { userId: ids.a, coinId: coins.main } });

      await postReport(coins.main, tokens.a, { category: 'mintage', suggestedValue: '600000' }).expect(409);

      expect(await prisma.dataReport.count({ where: { userId: ids.a, coinId: coins.main } })).toBe(before);
    });

    it('lets another user report the same coin and category', async () => {
      await postReport(coins.main, tokens.b, { category: 'mintage' }).expect(201);
    });

    it('lets the same user report another category, saving that category shown value', async () => {
      const keyDate = await postReport(coins.main, tokens.a, { category: 'key_date', suggestedValue: 'no' }).expect(201);
      const mintMark = await postReport(coins.main, tokens.a, { category: 'mint_mark' }).expect(201);
      const photo = await postReport(coins.main, tokens.a, { category: 'photo' }).expect(201);

      expect(keyDate.body.shownValue).toBe('yes');
      expect(keyDate.body.suggestedValue).toBe('no');
      expect(mintMark.body.shownValue).toBe(JSON.stringify({ mintMark: 'D', variety: `e2e-reports-${stamp}-main` }));
      expect(photo.body.shownValue).toBeNull();
      expect(photo.body.suggestedValue).toBeNull();
    });

    it.each([
      ['an unknown category', { category: 'bogus' }, 'category'],
      ['a missing category', {}, 'category'],
      ['a mintage with separators', { category: 'mintage', suggestedValue: '484,000' }, 'suggestedValue'],
      ['a mintage over the ceiling', { category: 'mintage', suggestedValue: '10000000001' }, 'suggestedValue'],
      ['a year before 1700', { category: 'year', suggestedValue: '1699' }, 'suggestedValue'],
      ['a key date that is neither yes nor no', { category: 'key_date', suggestedValue: 'maybe' }, 'suggestedValue'],
      ['a value for a category with no field', { category: 'photo', suggestedValue: 'x' }, 'suggestedValue'],
      ['a mint mark over 60 characters', { category: 'mint_mark', suggestedValue: 'a'.repeat(61) }, 'suggestedValue'],
      ['a link that is not http or https', { category: 'photo', sourceUrl: 'ftp://example.com/x' }, 'sourceUrl'],
      ['a link whose host has no dot', { category: 'photo', sourceUrl: 'https://localhost/x' }, 'sourceUrl'],
      ['a note over 1,000 characters', { category: 'mintage', note: 'a'.repeat(1001) }, 'note'],
      ['a missing note for other', { category: 'other' }, 'note'],
    ])('answers 400 for %s, with a message that starts with the field name', async (_label, body, field) => {
      const res = await postReport(coins.main, tokens.a, body).expect(400);

      expect(messagesOf(res).some((m) => m.startsWith(field))).toBe(true);
    });

    it('creates nothing for the rejected bodies above', async () => {
      const rows = await prisma.dataReport.findMany({ where: { userId: ids.a, coinId: coins.main } });

      expect(rows.map((r) => r.category).sort()).toEqual(['key_date', 'mint_mark', 'mintage', 'photo']);
    });

    it('answers 429 on the sixth request from one client, whatever the earlier answers were', async () => {
      const ip = nextIp();
      for (let i = 0; i < 5; i += 1) {
        const res = await postReport(coins.main, tokens.b, { category: 'bogus' }, ip);
        expect(res.status).toBe(400);
      }

      await postReport(coins.main, tokens.b, { category: 'bogus' }, ip).expect(429);
      // another client is not affected
      await postReport(coins.main, tokens.b, { category: 'bogus' }, nextIp()).expect(400);
    });

    it('allows a new open report once the earlier one is resolved (the unique rule covers open reports only)', async () => {
      const open = await prisma.dataReport.findFirstOrThrow({
        where: { userId: ids.a, coinId: coins.main, category: 'mintage', status: 'open' },
      });
      await http()
        .patch(`/api/v1/admin/reports/${open.id}`)
        .set(bearer(tokens.admin))
        .send({ status: 'fixed', reply: 'Updated' })
        .expect(200);

      await postReport(coins.main, tokens.a, { category: 'mintage', suggestedValue: '510000' }).expect(201);

      expect(
        await prisma.dataReport.count({ where: { userId: ids.a, coinId: coins.main, category: 'mintage' } }),
      ).toBe(2);
    });
  });

  describe('GET /reports/mine', () => {
    it('rejects a missing token with 401', async () => {
      await http().get('/api/v1/reports/mine').expect(401);
    });

    it('answers 400 for a coinId that is not a uuid', async () => {
      await http().get('/api/v1/reports/mine?coinId=nope').set(bearer(tokens.a)).expect(400);
    });

    it('returns only the caller reports, with the private fields and no ids of people', async () => {
      const mineA = await http().get('/api/v1/reports/mine').set(bearer(tokens.a)).expect(200);
      const mineB = await http().get('/api/v1/reports/mine').set(bearer(tokens.b)).expect(200);

      expect(Array.isArray(mineA.body)).toBe(true);
      const withNote = (mineA.body as { note: string | null; coinId: string }[]).find(
        (r) => r.coinId === coins.main && r.note !== null,
      );
      expect(withNote?.note).toBe('The mint report says 500,000.');
      for (const item of mineA.body as Record<string, unknown>[]) {
        expect(item).not.toHaveProperty('userId');
        expect(item).not.toHaveProperty('resolvedById');
      }
      // user B never sees the note A wrote on the same coin
      expect(JSON.stringify(mineB.body)).not.toContain('The mint report says');
      expect((mineB.body as { coinId: string }[]).every((r) => r.coinId === coins.main)).toBe(true);
    });

    it('orders newest first and narrows with coinId', async () => {
      const r1 = await seedReport({
        userId: ids.b,
        coinId: coins.mineA,
        category: 'year',
        createdAt: new Date('2001-01-01T00:00:00Z'),
      });
      const r2 = await seedReport({
        userId: ids.b,
        coinId: coins.mineB,
        category: 'other',
        note: 'Something else',
        createdAt: new Date('2001-01-02T00:00:00Z'),
      });
      const r3 = await seedReport({
        userId: ids.b,
        coinId: coins.mineA,
        category: 'mintage',
        createdAt: new Date('2001-01-03T00:00:00Z'),
      });

      const all = await http().get('/api/v1/reports/mine').set(bearer(tokens.b)).expect(200);
      const narrowed = await http().get(`/api/v1/reports/mine?coinId=${coins.mineA}`).set(bearer(tokens.b)).expect(200);
      const seeded = new Set([r1, r2, r3]);

      expect((all.body as { id: string }[]).map((r) => r.id).filter((id) => seeded.has(id))).toEqual([r3, r2, r1]);
      expect((narrowed.body as { id: string }[]).map((r) => r.id)).toEqual([r3, r1]);
    });
  });

  describe('GET /admin/reports and GET /admin/reports/open-count', () => {
    let reportA1: string;
    let reportA2: string;
    let reportA3: string;
    let reportB1: string;

    beforeAll(async () => {
      reportB1 = await seedReport({
        userId: ids.b,
        coinId: coins.adminB,
        category: 'other',
        note: 'Plain text <b>not markup</b>',
        createdAt: new Date('2000-01-01T00:00:00Z'),
      });
      reportA1 = await seedReport({
        userId: ids.a,
        coinId: coins.adminA,
        category: 'mintage',
        suggestedValue: '1000',
        shownValue: '484000',
        createdAt: new Date('2000-01-02T00:00:00Z'),
      });
      reportA3 = await seedReport({
        userId: ids.a,
        coinId: coins.adminA,
        category: 'specs',
        status: 'fixed',
        reply: 'Fixed',
        createdAt: new Date('2000-01-03T00:00:00Z'),
        resolvedAt: new Date('2000-02-01T00:00:00Z'),
        resolvedById: ids.admin,
      });
      reportA2 = await seedReport({
        userId: ids.b,
        coinId: coins.adminA,
        category: 'year',
        note: 'multi\nline',
        createdAt: new Date('2000-01-04T00:00:00Z'),
      });
    });

    const mineOnly = <T extends { coin: { id: string } }>(groups: T[]): T[] =>
      groups.filter((g) => g.coin.id === coins.adminA || g.coin.id === coins.adminB);

    it.each(['/api/v1/admin/reports', '/api/v1/admin/reports/open-count'])('%s rejects a missing token with 401', async (path) => {
      await http().get(path).expect(401);
    });

    it.each(['/api/v1/admin/reports', '/api/v1/admin/reports/open-count'])('%s rejects a plain user with 403', async (path) => {
      await http().get(path).set(bearer(tokens.a)).expect(403);
    });

    it('lists open reports grouped by coin: groups oldest first, reports oldest first, emails for the admin', async () => {
      const res = await http().get('/api/v1/admin/reports').set(bearer(tokens.admin)).expect(200);

      expect(typeof res.body.openCount).toBe('number');
      expect(typeof res.body.total).toBe('number');
      expect(typeof res.body.truncated).toBe('boolean');
      const groups = mineOnly(res.body.groups as { coin: { id: string }; reports: { id: string }[] }[]);
      expect(groups.map((g) => g.coin.id)).toEqual([coins.adminB, coins.adminA]);
      expect(groups[1].reports.map((r) => r.id)).toEqual([reportA1, reportA2]);
      const reporters = (res.body.groups as { coin: { id: string }; reports: { reporterEmail: string }[] }[])
        .filter((g) => g.coin.id === coins.adminA)
        .flatMap((g) => g.reports.map((r) => r.reporterEmail));
      expect(reporters).toEqual([emails.a, emails.b]);
    });

    it('never returns the submitter id, an image URL, a user id or a resolver id', async () => {
      const res = await http().get('/api/v1/admin/reports?status=all').set(bearer(tokens.admin)).expect(200);
      const text = JSON.stringify(mineOnly(res.body.groups as { coin: { id: string } }[]));

      expect(text).not.toContain(ids.a);
      expect(text).not.toContain(ids.admin);
      expect(text).not.toContain(IMAGE_URL);
      expect(text).not.toContain('submittedByUserId');
      expect(text).not.toContain('obverseImageUrl');
      expect(text).not.toContain('resolvedById');
    });

    it('describes each coin with its photos and whether a user submitted it', async () => {
      const res = await http().get('/api/v1/admin/reports').set(bearer(tokens.admin)).expect(200);
      const groups = mineOnly(res.body.groups as { coin: { id: string } }[]) as {
        coin: { id: string; userSubmitted: boolean; photos: Record<string, boolean>; mintage: number };
      }[];
      const a = groups.find((g) => g.coin.id === coins.adminA);
      const b = groups.find((g) => g.coin.id === coins.adminB);

      expect(a?.coin.userSubmitted).toBe(false);
      expect(a?.coin.photos).toEqual({ obverse: true, reverse: false, combined: false });
      expect(a?.coin.mintage).toBe(484000);
      expect(b?.coin.userSubmitted).toBe(true);
      expect(b?.coin.photos).toEqual({ obverse: false, reverse: false, combined: false });
    });

    it('filters by status and category, and an unknown filter is not an error', async () => {
      const fixed = await http().get('/api/v1/admin/reports?status=fixed').set(bearer(tokens.admin)).expect(200);
      const open = await http().get('/api/v1/admin/reports?status=open').set(bearer(tokens.admin)).expect(200);
      const all = await http().get('/api/v1/admin/reports?status=all').set(bearer(tokens.admin)).expect(200);
      const bogusStatus = await http().get('/api/v1/admin/reports?status=bogus').set(bearer(tokens.admin)).expect(200);
      const bogusCategory = await http().get('/api/v1/admin/reports?category=bogus').set(bearer(tokens.admin)).expect(200);
      const year = await http().get('/api/v1/admin/reports?status=all&category=year').set(bearer(tokens.admin)).expect(200);

      const idsOf = (body: { groups: { coin: { id: string }; reports: { id: string }[] }[] }) =>
        mineOnly(body.groups).flatMap((g) => g.reports.map((r) => r.id));
      expect(idsOf(fixed.body)).toEqual([reportA3]);
      expect(idsOf(open.body)).toEqual([reportB1, reportA1, reportA2]);
      expect(idsOf(all.body)).toEqual([reportB1, reportA1, reportA3, reportA2]);
      expect(idsOf(bogusStatus.body)).toEqual(idsOf(open.body));
      expect(idsOf(bogusCategory.body)).toEqual(idsOf(open.body));
      expect(idsOf(year.body)).toEqual([reportA2]);
    });

    it('counts open reports: at least my three, and the number matches open-count in shape', async () => {
      const list = await http().get('/api/v1/admin/reports').set(bearer(tokens.admin)).expect(200);
      const count = await http().get('/api/v1/admin/reports/open-count').set(bearer(tokens.admin)).expect(200);

      expect(list.body.openCount).toBeGreaterThanOrEqual(3);
      expect(typeof count.body.open).toBe('number');
      expect(count.body.open).toBeGreaterThanOrEqual(3);
      expect(Object.keys(count.body)).toEqual(['open']);
    });
  });

  describe('PATCH /admin/reports/:id', () => {
    let toFix: string;
    let toWontFix: string;
    let toDuplicate: string;
    let otherUser: string;

    beforeAll(async () => {
      toFix = await seedReport({ userId: ids.a, coinId: coins.flow, category: 'year' });
      toWontFix = await seedReport({ userId: ids.a, coinId: coins.flow, category: 'mint_mark' });
      toDuplicate = await seedReport({ userId: ids.a, coinId: coins.flow, category: 'duplicate' });
      otherUser = await seedReport({ userId: ids.b, coinId: coins.flow, category: 'other', note: 'Other' });
    });

    const patch = (id: string, token: string, body: unknown) =>
      http()
        .patch(`/api/v1/admin/reports/${id}`)
        .set(bearer(token))
        .send(body as object);

    it('rejects a missing token with 401 and a plain user with 403', async () => {
      await http().patch(`/api/v1/admin/reports/${toFix}`).send({ status: 'fixed' }).expect(401);
      await patch(toFix, tokens.a, { status: 'fixed' }).expect(403);
      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toFix } })).status).toBe('open');
    });

    it('answers 400 for a malformed id and 404 for an unknown one', async () => {
      await patch('not-a-uuid', tokens.admin, { status: 'fixed' }).expect(400);
      await patch(UNKNOWN_ID, tokens.admin, { status: 'fixed' }).expect(404);
    });

    it('answers 400 for a bad status, a reply over 1,000 characters, and a reply with status open', async () => {
      const badStatus = await patch(toFix, tokens.admin, { status: 'closed' }).expect(400);
      const longReply = await patch(toFix, tokens.admin, { status: 'fixed', reply: 'a'.repeat(1001) }).expect(400);
      const openWithEmpty = await patch(toFix, tokens.admin, { status: 'open', reply: '' }).expect(400);
      const openWithReply = await patch(toFix, tokens.admin, { status: 'open', reply: 'x' }).expect(400);

      expect(messagesOf(badStatus).some((m) => m.startsWith('status'))).toBe(true);
      expect(messagesOf(longReply).some((m) => m.startsWith('reply'))).toBe(true);
      expect(openWithEmpty.status).toBe(400);
      expect(openWithReply.status).toBe(400);
      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toFix } })).status).toBe('open');
    });

    it('marks a report fixed: trimmed reply, resolution time and resolver saved, admin view returned', async () => {
      const res = await patch(toFix, tokens.admin, { status: 'fixed', reply: '  Fixed in fixtures  ' }).expect(200);

      expect(res.body).toMatchObject({
        id: toFix,
        category: 'year',
        status: 'fixed',
        reply: 'Fixed in fixtures',
        reporterEmail: emails.a,
      });
      expect(typeof res.body.resolvedAt).toBe('string');
      expect(res.body).not.toHaveProperty('resolvedById');
      expect(res.body).not.toHaveProperty('userId');
      const row = await prisma.dataReport.findUniqueOrThrow({ where: { id: toFix } });
      expect(row.status).toBe('fixed');
      expect(row.resolvedById).toBe(ids.admin);
      expect(row.resolvedAt).not.toBeNull();
    });

    it('answers 409 when resolving a resolved report', async () => {
      await patch(toFix, tokens.admin, { status: 'wont_fix' }).expect(409);

      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toFix } })).status).toBe('fixed');
    });

    it('stores a blank or omitted reply as null', async () => {
      const blank = await patch(toWontFix, tokens.admin, { status: 'wont_fix', reply: '   ' }).expect(200);
      const omitted = await patch(toDuplicate, tokens.admin, { status: 'duplicate' }).expect(200);

      expect(blank.body.reply).toBeNull();
      expect(omitted.body.reply).toBeNull();
      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toWontFix } })).reply).toBeNull();
      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toDuplicate } })).status).toBe('duplicate');
    });

    it('answers 409 when reopening an open report', async () => {
      await patch(otherUser, tokens.admin, { status: 'open' }).expect(409);
    });

    it('reopens a resolved report: status open, reply, resolution time and resolver cleared', async () => {
      const res = await patch(toFix, tokens.admin, { status: 'open' }).expect(200);

      expect(res.body).toMatchObject({ id: toFix, status: 'open', reply: null, resolvedAt: null });
      const row = await prisma.dataReport.findUniqueOrThrow({ where: { id: toFix } });
      expect(row.reply).toBeNull();
      expect(row.resolvedAt).toBeNull();
      expect(row.resolvedById).toBeNull();
    });

    it('answers 400 when reopening with a reply, and leaves the report resolved', async () => {
      await patch(toDuplicate, tokens.admin, { status: 'open', reply: '' }).expect(400);

      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toDuplicate } })).status).toBe('duplicate');
    });

    it('answers 409 when reopening would give the reporter two open reports on one coin and category', async () => {
      await seedReport({ userId: ids.a, coinId: coins.flow, category: 'mint_mark' });

      await patch(toWontFix, tokens.admin, { status: 'open' }).expect(409);

      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: toWontFix } })).status).toBe('wont_fix');
    });
  });

  describe('account deletion (criterion #24)', () => {
    it("deletes a reporter's reports, and keeps a resolved report when its resolver is deleted", async () => {
      const reporterReport = await seedReport({ userId: ids.f, coinId: coins.del, category: 'year' });
      const aReport = await seedReport({ userId: ids.a, coinId: coins.del, category: 'other', note: 'Note' });
      await http()
        .patch(`/api/v1/admin/reports/${aReport}`)
        .set(bearer(tokens.admin2))
        .send({ status: 'fixed', reply: 'Done' })
        .expect(200);
      expect((await prisma.dataReport.findUniqueOrThrow({ where: { id: aReport } })).resolvedById).toBe(ids.admin2);

      const deleteF = await http()
        .delete('/api/v1/auth/account')
        .set('X-Forwarded-For', nextIp())
        .set(bearer(tokens.f))
        .send({ password });
      expect(deleteF.status).toBeLessThan(300);
      expect(await prisma.dataReport.count({ where: { id: reporterReport } })).toBe(0);

      const deleteAdmin2 = await http()
        .delete('/api/v1/auth/account')
        .set('X-Forwarded-For', nextIp())
        .set(bearer(tokens.admin2))
        .send({ password });
      expect(deleteAdmin2.status).toBeLessThan(300);
      const kept = await prisma.dataReport.findUniqueOrThrow({ where: { id: aReport } });
      expect(kept.status).toBe('fixed');
      expect(kept.resolvedById).toBeNull();
    });
  });
});
