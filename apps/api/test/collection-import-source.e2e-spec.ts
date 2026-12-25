/**
 * Tests for: the optional `source` field of POST /api/v1/collection/import/preview (e2e)
 * Contract source: runs/run_20261225_123215/plan.md § Interface Contract (API: POST /collection/import/preview)
 * Covers criteria: #11, #13
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL (Verify's `api e2e` step). The route is throttled (10/min per IP), so every
 * request sends its own X-Forwarded-For with TRUST_PROXY_HOPS=1.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PREVIEW = '/api/v1/collection/import/preview';

describe('Collection import preview source (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E Source ${stamp}`;
  const password = 'correct-horse-battery-staple';
  const email = `e2e-import-source-${stamp}@example.com`;
  const previousHops = process.env.TRUST_PROXY_HOPS;

  let token: string;
  let sent = 0;

  const csv = () => Buffer.from(`Year,Country,Denomination\n1950,${country},Cent\n1951,${country},Cent\n`);

  function preview(fields: Record<string, string> = {}) {
    sent += 1;
    let req = request(app.getHttpServer())
      .post(PREVIEW)
      .set({ Authorization: `Bearer ${token}`, 'X-Forwarded-For': `203.0.113.${sent}` });
    for (const [name, value] of Object.entries(fields)) req = req.field(name, value);
    return req.attach('file', csv(), { filename: 'c.csv', contentType: 'text/csv' });
  }

  beforeAll(async () => {
    process.env.TRUST_PROXY_HOPS = '1';
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await request(app.getHttpServer()).post('/api/v1/auth/register').send({ email, password }).expect(201);
    const login = await request(app.getHttpServer()).post('/api/v1/auth/login').send({ email, password }).expect(200);
    token = login.body.accessToken;
    await prisma.coin.create({
      data: { country, denomination: 'Cent', year: 1950, mintMark: '', variety: '', name: 'Source Coin', status: 'approved' },
    });
  });

  afterAll(async () => {
    await prisma.coin.deleteMany({ where: { country } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    if (previousHops === undefined) delete process.env.TRUST_PROXY_HOPS;
    else process.env.TRUST_PROXY_HOPS = previousHops;
  });

  it.each(['spreadsheet', 'openNumismat', 'colnect', 'ucoin', 'numista', '', 'x'.repeat(500)])(
    'answers source %j like a request without one',
    async (source) => {
      const without = await preview().expect(200);
      const withSource = await preview({ source }).expect(200);

      expect(withSource.body).toEqual(without.body);
      expect(withSource.body.rows.map((row: { status: string }) => row.status)).toEqual(['matched', 'unmatched']);
    },
  );

  it('accepts a mapping and a source together', async () => {
    const mapping = JSON.stringify({ year: 0, country: 1, denomination: 2 });

    const res = await preview({ mapping, source: 'colnect' }).expect(200);

    expect(res.body.mapping).toEqual({ year: 0, country: 1, denomination: 2 });
  });
});
