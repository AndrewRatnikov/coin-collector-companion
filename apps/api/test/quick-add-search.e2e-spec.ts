/**
 * Tests for: GET /quick-add/search, GET /quick-add/types, GET /quick-add/types/coins
 * Contract source: runs/run_20261223_071218/plan.md § Interface Contract
 * Covers criteria: #6, #7, #8, #15, #17, #31, #32
 *                  and #5, #6, #7 of run_20270101_162136 (the search shared with the catalog)
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step. Suites share one database: every
 * coin's country carries a unique token, and the years used (1703 to 1709) are used by no other suite, so
 * year-only searches see only this suite's coins.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';
const SEARCH = `${API}/quick-add/search`;
const TYPES = `${API}/quick-add/types`;

interface CoinBody {
  id: string;
  quantity: number;
  status: string;
}

interface TypeBody {
  key: string;
  country: string;
  denomination: string;
  name: string;
  ownedCount: number;
  totalCount: number;
  byDesign: boolean;
}

async function buildApp(): Promise<NestExpressApplication> {
  const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = moduleFixture.createNestApplication<NestExpressApplication>();
  configureApp(app);
  await app.init();
  return app;
}

describe('Quick add search and coin types (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const token = `zq${stamp}`;
  const usa = `E2E Quick USA ${token}`;
  const ukraine = `E2E Quick Ukraine ${token}`;
  const password = 'correct-horse-battery-staple';
  const ownerEmail = `e2e-quick-owner-${stamp}@example.com`;
  const otherEmail = `e2e-quick-other-${stamp}@example.com`;

  let ownerToken: string;
  let ownerId: string;
  let otherId: string;
  const ids: Record<string, string> = {};

  const auth = () => ({ Authorization: `Bearer ${ownerToken}` });

  async function register(address: string): Promise<{ token: string; userId: string }> {
    await request(app.getHttpServer()).post(`${API}/auth/register`).send({ email: address, password }).expect(201);
    const login = await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .send({ email: address, password })
      .expect(200);
    const user = await prisma.user.findUniqueOrThrow({ where: { email: address } });
    return { token: login.body.accessToken, userId: user.id };
  }

  async function makeCoin(
    key: string,
    data: { name: string; year: number; country?: string; denomination?: string; mintMark?: string; variety?: string },
    status: 'approved' | 'pending' | 'rejected' = 'approved',
    submittedByUserId?: string,
  ) {
    const created = await prisma.coin.create({
      data: {
        country: usa,
        denomination: 'Dollar',
        mintMark: '',
        variety: '',
        ...data,
        status,
        ...(submittedByUserId ? { submittedByUserId } : {}),
      },
    });
    ids[key] = created.id;
  }

  async function search(q: string) {
    const res = await request(app.getHttpServer()).get(SEARCH).query({ q }).set(auth()).expect(200);
    return res.body as {
      total: number;
      year: number | null;
      items: CoinBody[];
      sameYear: CoinBody[];
    };
  }

  const idsOf = (coins: CoinBody[]) => coins.map((c) => c.id);
  const pick = (...keys: string[]) => keys.map((key) => ids[key]);

  beforeAll(async () => {
    app = await buildApp();
    prisma = app.get(PrismaService);
    ({ token: ownerToken, userId: ownerId } = await register(ownerEmail));
    ({ userId: otherId } = await register(otherEmail));

    await makeCoin('morgan', { name: 'Morgan Dollar', year: 1703 });
    await makeCoin('morganD', { name: 'Morgan Dollar', year: 1703, mintMark: 'D' });
    await makeCoin('morganS', { name: 'Morgan Dollar', year: 1703, mintMark: 'S' });
    await makeCoin('peace', { name: 'Peace Dollar', denomination: 'Silver Dollar', year: 1703 });
    await makeCoin('centP', { name: 'Lincoln Cent', denomination: 'Cent', year: 1704, mintMark: 'P' });
    await makeCoin('centPlain', { name: 'Lincoln Cent', denomination: 'Cent', year: 1704 });
    await makeCoin('centD', { name: 'Lincoln Cent', denomination: 'Cent', year: 1704, mintMark: 'D' });
    await makeCoin('uaPlain', { name: 'Kopiyka Piece', denomination: 'Kopiyka', country: ukraine, year: 1704 });
    await makeCoin('accent', { name: 'Pétain Łódź Piece', year: 1705 });
    await makeCoin('ownPending', { name: 'Waiting Piece', year: 1706 }, 'pending', ownerId);
    await makeCoin('otherPending', { name: 'Waiting Piece', year: 1706, mintMark: 'D' }, 'pending', otherId);
    await makeCoin('rejected', { name: 'Waiting Piece', year: 1706, mintMark: 'S' }, 'rejected', ownerId);
    for (let i = 0; i < 23; i += 1) {
      await makeCoin(`bulk${i}`, { name: 'Bulk Piece', year: 1707, variety: `V${String(i).padStart(2, '0')}` });
    }
    await makeCoin('dotted', { name: 'Washington D.C. Piece', year: 1708 });
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId: { in: [ownerId, otherId] } } });
    await prisma.coin.deleteMany({ where: { country: { in: [usa, ukraine] } } });
    await prisma.user.deleteMany({ where: { email: { in: [ownerEmail, otherEmail] } } });
    await app.close();
  });

  describe('GET /quick-add/search', () => {
    it('needs a signed-in user and a text of 1 to 100 characters', async () => {
      await request(app.getHttpServer()).get(SEARCH).query({ q: 'morgan' }).expect(401);
      await request(app.getHttpServer()).get(SEARCH).query({ q: '   ' }).set(auth()).expect(400);
      await request(app.getHttpServer()).get(SEARCH).query({ q: 'a'.repeat(101) }).set(auth()).expect(400);
    });

    it('finds one best match and lists the other coins of the typed year', async () => {
      const res = await search('1703 D');

      expect(res.total).toBe(1);
      expect(res.year).toBe(1703);
      expect(idsOf(res.items)).toEqual(pick('morganD'));
      expect(res.items[0].quantity).toBe(0);
      expect(idsOf(res.sameYear)).toEqual(pick('morgan', 'morganS', 'peace'));
    });

    it.each(['1703-D', '1703d', `d 1703 MORGAN ${token}`, '1703-D,', '(1703-D).'])(
      'reads "%s" the same way',
      async (q) => {
        expect(idsOf((await search(q)).items)).toEqual(pick('morganD'));
      },
    );

    it.each(['Одеса', '...'])('finds nothing for "%s", which has nothing readable', async (q) => {
      expect(await search(q)).toEqual({ total: 0, items: [], year: null, sameYear: [] });
    });

    it('reads plurals and "penny" as the catalog does', async () => {
      expect(idsOf((await search(`morgan dollars ${token}`)).items)).toEqual(pick('morgan', 'morganD', 'morganS'));
      expect(idsOf((await search(`1704 pennies ${token}`)).items)).toEqual(pick('centPlain', 'centP', 'centD'));
    });

    it('reads dotted initials', async () => {
      expect(idsOf((await search(`D.C. ${token}`)).items)).toEqual(pick('dotted'));
    });

    it('orders by name, year and mint mark, with no best match and no same-year list for several', async () => {
      const res = await search(`1703 ${token}`);

      expect(res.total).toBe(4);
      expect(idsOf(res.items)).toEqual(pick('morgan', 'morganD', 'morganS', 'peace'));
      expect(res.sameYear).toEqual([]);
    });

    it('makes P also find unmarked coins of every country', async () => {
      const res = await search('1704 P');

      expect(res.total).toBe(3);
      expect(idsOf(res.items).sort()).toEqual(pick('centP', 'centPlain', 'uaPlain').sort());
    });

    it('matches nothing for two years or two mint marks', async () => {
      const years = await search('1703 1704');
      expect(years).toMatchObject({ total: 0, items: [], year: null, sameYear: [] });

      const marks = await search('1703 D S');
      expect(marks.total).toBe(0);
      expect(marks.items).toEqual([]);
    });

    it('offers the other coins of the year when exactly one year matches nothing', async () => {
      const res = await search('1703 CC');

      expect(res.total).toBe(0);
      expect(res.year).toBe(1703);
      expect(idsOf(res.sameYear)).toEqual(pick('morgan', 'morganD', 'morganS', 'peace'));
    });

    it('ignores case and accents and matches the start of a word only', async () => {
      expect(idsOf((await search(`petain lodz ${token}`)).items)).toEqual(pick('accent'));
      expect(idsOf((await search(`PÉT ${token}`)).items)).toEqual(pick('accent'));
      expect((await search(`etain ${token}`)).total).toBe(0);
    });

    it('matches words against the country and the denomination', async () => {
      expect(idsOf((await search(`ukraine kopiy ${token}`)).items)).toEqual(pick('uaPlain'));
    });

    it('shows the caller’s pending coin, never others’ pending or rejected coins', async () => {
      const res = await search(`waiting ${token}`);

      expect(res.total).toBe(1);
      expect(idsOf(res.items)).toEqual(pick('ownPending'));
      expect(res.items[0].status).toBe('pending');
      expect(res.items[0]).not.toHaveProperty('submittedByUserId');
      expect(res.items[0]).not.toHaveProperty('rejectionReason');
    });

    it('returns the first 20 of a longer list with the full total', async () => {
      const res = await search(`bulk ${token}`);

      expect(res.total).toBe(23);
      expect(res.items).toHaveLength(20);
      expect(idsOf(res.items)).toEqual(Array.from({ length: 20 }, (_, i) => ids[`bulk${i}`]));
    });

    it('leaves the catalog name search as it was', async () => {
      const res = await request(app.getHttpServer())
        .get(`${API}/catalog`)
        .query({ country: usa, name: 'Peace' })
        .expect(200);
      expect(res.body.total).toBe(1);
    });
  });

  describe('coin types', () => {
    beforeAll(async () => {
      await prisma.ownership.createMany({
        data: [
          { userId: ownerId, coinId: ids.morganD, quantity: 5, ownedAt: new Date('2026-01-01T00:00:00.000Z') },
          { userId: ownerId, coinId: ids.morganS, quantity: 1, ownedAt: new Date('2026-01-02T00:00:00.000Z') },
          { userId: ownerId, coinId: ids.centD, quantity: 1, ownedAt: new Date('2026-03-01T00:00:00.000Z') },
          { userId: ownerId, coinId: ids.uaPlain, quantity: 1, ownedAt: new Date('2026-02-01T00:00:00.000Z') },
          { userId: ownerId, coinId: ids.peace, quantity: 1, ownedAt: new Date('2025-01-01T00:00:00.000Z') },
        ],
      });
    });

    async function getTypes() {
      const res = await request(app.getHttpServer()).get(TYPES).set(auth()).expect(200);
      return res.body as { recent: TypeBody[]; types: TypeBody[] };
    }

    it('counts different owned coins, not copies, and only approved coins', async () => {
      const { types } = await getTypes();
      const mine = types.filter((t) => t.country === usa);
      const morgan = mine.find((t) => t.name === 'Morgan Dollar');

      expect(morgan).toMatchObject({ ownedCount: 2, totalCount: 3, byDesign: false });
      expect(mine.find((t) => t.name === 'Bulk Piece')).toMatchObject({ ownedCount: 0, totalCount: 23, byDesign: true });
      expect(mine.find((t) => t.name === 'Waiting Piece')).toBeUndefined();
    });

    it('returns the three newest owned types, newest first', async () => {
      const { recent } = await getTypes();
      expect(recent.map((t) => t.name)).toEqual(['Lincoln Cent', 'Kopiyka Piece', 'Morgan Dollar']);
    });

    it('puts coins of recent types first in search results', async () => {
      // By name alone the Kopiyka piece would come first; the newer Lincoln Cent type overtakes it.
      const res = await search(`1704 ${token}`);
      expect(idsOf(res.items)).toEqual(pick('centPlain', 'centP', 'centD', 'uaPlain'));
    });

    it('returns every approved coin of one type with the caller’s copies', async () => {
      const res = await request(app.getHttpServer())
        .get(`${TYPES}/coins`)
        .query({ country: usa, denomination: 'Dollar', name: 'Morgan Dollar' })
        .set(auth())
        .expect(200);

      expect(res.body.type).toMatchObject({ name: 'Morgan Dollar', ownedCount: 2, totalCount: 3 });
      expect(idsOf(res.body.coins)).toEqual(pick('morgan', 'morganD', 'morganS'));
      expect(res.body.coins.map((c: CoinBody) => c.quantity)).toEqual([0, 5, 1]);
    });

    it('answers 404 for an unknown type and 400 for a missing field', async () => {
      const unknown = await request(app.getHttpServer())
        .get(`${TYPES}/coins`)
        .query({ country: usa, denomination: 'Dollar', name: 'Waiting Piece' })
        .set(auth())
        .expect(404);
      expect(unknown.body.message).toBe('Coin type not found');

      await request(app.getHttpServer())
        .get(`${TYPES}/coins`)
        .query({ country: usa, denomination: 'Dollar' })
        .set(auth())
        .expect(400);
    });
  });
});
