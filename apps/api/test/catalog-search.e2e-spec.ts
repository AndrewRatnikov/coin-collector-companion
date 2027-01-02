/**
 * Tests for: GET /catalog?name= through the shared coin search (e2e)
 * Contract source: runs/run_20270101_162136/plan.md § Interface Contract → API route GET /api/v1/catalog
 * Covers criteria: #2, #3, #4, #5, #7, #8, #9, #11
 *
 * run_20270102_091853: "No D", joined VDB, US country names and the 100-character name limit. Two more
 * wheat cents (1922) join the suite's USA country, so its counts and year orders include them.
 *
 * CONTRACT_GAP: none.
 *
 * Needs a live DATABASE_URL, so it only runs in Verify's `api e2e` step. Suites share one database: every
 * coin's country carries a unique token and every request filters on that country.
 */

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const API = '/api/v1';

interface Item {
  id: string;
  year: number;
  name: string;
  status: string;
  owned?: boolean;
}

interface Page {
  items: Item[];
  total: number;
  page: number;
  limit: number;
}

describe('Catalog name search (e2e)', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;

  const originalHops = process.env.TRUST_PROXY_HOPS;
  const stamp = Date.now();
  const token = `zs${stamp}`;
  const usa = `E2E Search USA ${token}`;
  const ukraine = `E2E Search Ukraine ${token}`;
  // The country ends the searched text, so whole-word initials must still match at its very end.
  const district = `E2E Search ${token} D.C.`;
  const capitol = `E2E Search Capitol ${token}`;
  const password = 'correct-horse-battery-staple';
  const email = `e2e-catalog-search-${stamp}@example.com`;

  let authorization: string;
  let userId: string;
  let requests = 0;
  const ids: Record<string, string> = {};
  // Marks the coins stored with the shared country "USA". It is not in any suite country, so a search for it
  // never matches the coins above.
  const alias = `za${stamp}`;

  const WHEAT = ['w1909', 'w1909vdb', 'w1909s', 'w1909svdb', 'w1922nod', 'w1922d', 'w1955', 'w1955dd'];
  const MORGAN = ['m1878', 'm1878cc', 'm1878s', 'm1921', 'm1921d', 'm1921s'];

  // A new client address per request, so the 100 requests per minute limit never applies.
  const clientAddress = () => {
    requests += 1;
    return `10.20.${Math.floor(requests / 250)}.${(requests % 250) + 1}`;
  };

  async function catalog(query: Record<string, string>, signedIn = false): Promise<Page> {
    const req = request(app.getHttpServer())
      .get(`${API}/catalog`)
      .set('X-Forwarded-For', clientAddress())
      .query({ limit: '100', ...query });
    const res = await (signedIn ? req.set('Authorization', authorization) : req).expect(200);
    return res.body as Page;
  }

  const search = (name: string, extra: Record<string, string> = {}, signedIn = false) =>
    catalog({ country: usa, name, ...extra }, signedIn);

  const sortedIds = (page: Page) => page.items.map((item) => item.id).sort();
  const expected = (keys: string[]) => keys.map((key) => ids[key]).sort();

  async function makeCoin(
    key: string,
    data: {
      name: string;
      year: number;
      denomination: string;
      country?: string;
      mintMark?: string;
      variety?: string;
      isKeyDate?: boolean;
      status?: 'approved' | 'pending';
      submittedByUserId?: string;
    },
  ) {
    const created = await prisma.coin.create({ data: { country: usa, mintMark: '', variety: '', ...data } });
    ids[key] = created.id;
  }

  beforeAll(async () => {
    process.env.TRUST_PROXY_HOPS = '1';
    const moduleFixture = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication<NestExpressApplication>();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);

    await request(app.getHttpServer())
      .post(`${API}/auth/register`)
      .set('X-Forwarded-For', clientAddress())
      .send({ email, password })
      .expect(201);
    const login = await request(app.getHttpServer())
      .post(`${API}/auth/login`)
      .set('X-Forwarded-For', clientAddress())
      .send({ email, password })
      .expect(200);
    authorization = `Bearer ${login.body.accessToken as string}`;
    userId = (await prisma.user.findUniqueOrThrow({ where: { email } })).id;

    const wheat = { name: 'Lincoln Wheat Cent', denomination: 'Cent' };
    await makeCoin('w1909', { ...wheat, year: 1909 });
    await makeCoin('w1909vdb', { ...wheat, year: 1909, variety: 'VDB' });
    await makeCoin('w1909s', { ...wheat, year: 1909, mintMark: 'S' });
    await makeCoin('w1909svdb', { ...wheat, year: 1909, mintMark: 'S', variety: 'VDB', isKeyDate: true });
    await makeCoin('w1955', { ...wheat, year: 1955 });
    await makeCoin('w1955dd', { ...wheat, year: 1955, variety: 'Doubled Die' });
    await makeCoin('memorial', { name: 'Lincoln Memorial Cent', denomination: 'Cent', year: 1959 });
    await makeCoin('shield', { name: 'Lincoln Shield Cent', denomination: 'Cent', year: 2010 });
    await makeCoin('w1922nod', { ...wheat, year: 1922, variety: 'No D' });
    await makeCoin('w1922d', { ...wheat, year: 1922, mintMark: 'D' });

    await makeCoin('us1909', { ...wheat, country: 'USA', year: 1909, variety: `${alias} one` });
    await makeCoin('us1910', { ...wheat, country: 'USA', year: 1910, variety: `${alias} two` });
    const control = { name: 'Control Piece', denomination: 'Token', country: ukraine, year: 1909 };
    await makeCoin('aliasControl', { ...control, variety: `${alias} control` });
    await makeCoin('beautiful', { ...control, variety: `America the Beautiful zb${stamp}` });

    const morgan = { name: 'Morgan Dollar', denomination: 'Dollar' };
    await makeCoin('m1878', { ...morgan, year: 1878 });
    await makeCoin('m1878cc', { ...morgan, year: 1878, mintMark: 'CC', isKeyDate: true });
    await makeCoin('m1878s', { ...morgan, year: 1878, mintMark: 'S' });
    await makeCoin('m1921', { ...morgan, year: 1921, variety: 'Morgan' });
    await makeCoin('m1921d', { ...morgan, year: 1921, mintMark: 'D' });
    await makeCoin('m1921s', { ...morgan, year: 1921, mintMark: 'S' });
    await makeCoin('peace1921', { name: 'Peace Dollar', denomination: 'Dollar', year: 1921, variety: 'Peace' });

    const hryvnias = { name: 'Commemorative Coin', denomination: '10 Hryvnias', country: ukraine, year: 2025 };
    await makeCoin('odesa', { ...hryvnias, variety: 'We Are Strong. We Are Together: Odesa Oblast' });
    await makeCoin('donetsk', { ...hryvnias, variety: 'We Are Strong. We Are Together: Donetsk Oblast' });

    const piece = { denomination: 'Token', year: 1990 };
    await makeCoin('dcDotted', { ...piece, name: 'Federal Piece', country: district });
    await makeCoin('dcJoined', { ...piece, name: 'Washington DC Piece', country: capitol });
    await makeCoin('dcNear', { ...piece, name: 'Plan D Cent Piece', country: capitol, year: 1991 });

    await makeCoin('pending', {
      ...wheat,
      year: 1943,
      variety: 'Steel',
      status: 'pending',
      submittedByUserId: userId,
    });

    await prisma.ownership.create({ data: { userId, coinId: ids.w1909svdb } });
  });

  afterAll(async () => {
    await prisma.ownership.deleteMany({ where: { userId } });
    await prisma.coin.deleteMany({ where: { country: { in: [usa, ukraine, district, capitol] } } });
    await prisma.coin.deleteMany({ where: { country: 'USA', variety: { contains: alias } } });
    await prisma.refreshToken.deleteMany({ where: { userId } });
    await prisma.user.deleteMany({ where: { email } });
    await app.close();
    if (originalHops === undefined) delete process.env.TRUST_PROXY_HOPS;
    else process.env.TRUST_PROXY_HOPS = originalHops;
  });

  describe('what collectors type', () => {
    it.each<[string, string[]]>([
      ['1909-S VDB', ['w1909svdb']],
      ['1909 s vdb', ['w1909svdb']],
      ['1909-S, VDB', ['w1909svdb']],
      ['vdb s 1909', ['w1909svdb']],
      ['1909S', ['w1909s', 'w1909svdb']],
      ['(1909-S)', ['w1909s', 'w1909svdb']],
      ['V.D.B.', ['w1909vdb', 'w1909svdb']],
      ['1878-CC', ['m1878cc']],
      ['1878-CC.', ['m1878cc']],
      ['Morgan 1921', ['m1921', 'm1921d', 'm1921s']],
      ['1955 doubled die', ['w1955dd']],
      ['wheat cents', WHEAT],
      ['wheat penny', WHEAT],
      ['wheat pennies', WHEAT],
      ['Morgan dollars', MORGAN],
      ['Odesa 2025', []],
      ['1922 No D', ['w1922nod']],
      ['1922 no d', ['w1922nod']],
      ['no D', ['w1922nod']],
      ['1922-D', ['w1922d']],
      ['1922 D', ['w1922d']],
      ['1922D', ['w1922d']],
      ['1909-S-VDB', ['w1909svdb']],
      ['1909-SVDB', ['w1909svdb']],
      ['1909S-VDB', ['w1909svdb']],
    ])('"%s" in the USA coins', async (name, keys) => {
      const page = await search(name);

      expect(sortedIds(page)).toEqual(expected(keys));
      expect(page.total).toBe(keys.length);
    });

    it.each(['Odesa', 'ODÉSA', 'odesa oblast 2025'])('"%s" finds only the Odesa Oblast coin', async (name) => {
      expect(sortedIds(await search(name, { country: ukraine }))).toEqual(expected(['odesa']));
    });

    it('finds dotted initials as separate whole words, also at the end of the searched text', async () => {
      expect(sortedIds(await search('D.C.', { country: district }))).toEqual(expected(['dcDotted']));
    });

    it('finds dotted initials as joined letters, but not "d" before a word that only starts with "c"', async () => {
      expect(sortedIds(await search('D.C.', { country: capitol }))).toEqual(expected(['dcJoined']));
    });

    it('matches the start of a word only', async () => {
      expect((await search('incoln')).total).toBe(0);
      expect((await search('Linc')).total).toBe(10);
    });

    it('does not read "1909,S" as a year and a mint mark', async () => {
      expect((await search('1909,S')).total).toBe(0);
    });
  });

  describe('US country names for coins stored as "USA"', () => {
    // No country filter: it would have to be "USA", which other suites share. The token narrows the search.
    const anywhere = (name: string) => catalog({ name });

    it.each(['United States', 'US', 'America'])('"%s" finds the USA coins and not the control', async (name) => {
      expect(sortedIds(await anywhere(`${name} ${alias}`))).toEqual(expected(['us1909', 'us1910']));
    });

    it('combines with a year', async () => {
      expect(sortedIds(await anywhere(`US 1909 ${alias}`))).toEqual(expected(['us1909']));
      expect(sortedIds(await anywhere(`United States 1910 ${alias}`))).toEqual(expected(['us1910']));
    });

    it('only adds results: words that matched before still match', async () => {
      expect(sortedIds(await anywhere(`America the Beautiful zb${stamp}`))).toEqual(expected(['beautiful']));
    });
  });

  describe('the name length limit', () => {
    const get = (name: string) =>
      request(app.getHttpServer())
        .get(`${API}/catalog`)
        .set('X-Forwarded-For', clientAddress())
        .query({ name, country: usa });

    it('accepts 100 characters after trimming', async () => {
      await get('a'.repeat(100)).expect(200);
      await get(`  ${'a'.repeat(100)}  `).expect(200);
    });

    it('rejects 101 characters with a 400', async () => {
      await get('a'.repeat(101)).expect(400);
    });
  });

  describe('searches with nothing to match', () => {
    it.each(['Одеса', '...', '— !', '1909 1909-S', 'S S', '1909 1955'])('"%s" finds no coin', async (name) => {
      const page = await search(name);

      expect(page.items).toEqual([]);
      expect(page.total).toBe(0);
    });

    it('applies no search for a blank name', async () => {
      const blank = await search('   ');
      const missing = await catalog({ country: usa });

      expect(blank.total).toBe(missing.total);
      expect(blank.total).toBe(17);
    });

    it('ignores an unreadable token beside a readable one', async () => {
      expect(sortedIds(await search('Одеса 1955'))).toEqual(expected(['w1955', 'w1955dd']));
    });
  });

  describe('with the other filters', () => {
    it('combines with denomination', async () => {
      expect((await search('1921', { denomination: 'Dollar' })).total).toBe(4);
      expect((await search('dollar', { denomination: 'Cent' })).total).toBe(0);
    });

    it('combines with a year range', async () => {
      expect(sortedIds(await search('wheat', { yearMin: '1950' }))).toEqual(expected(['w1955', 'w1955dd']));
      expect((await search('wheat', { yearMax: '1920' })).total).toBe(4);
    });

    it('combines with key dates only', async () => {
      expect(sortedIds(await search('lincoln', { keyDateOnly: 'true' }))).toEqual(expected(['w1909svdb']));
    });

    it('combines with hideOwned for a signed-in collector, and keeps the viewer fields', async () => {
      const all = await search('vdb', {}, true);
      expect(all.items.map((i) => ({ id: i.id, owned: i.owned })).sort((a, b) => a.id.localeCompare(b.id))).toEqual(
        [
          { id: ids.w1909vdb, owned: false },
          { id: ids.w1909svdb, owned: true },
        ].sort((a, b) => a.id.localeCompare(b.id)),
      );

      expect(sortedIds(await search('vdb', { hideOwned: 'true' }, true))).toEqual(expected(['w1909vdb']));
    });

    it('searches the caller’s own submissions, and shows them to nobody else', async () => {
      expect((await search('steel')).total).toBe(0);

      const mine = await search('steel', { submittedByMe: 'true' }, true);
      expect(sortedIds(mine)).toEqual(expected(['pending']));
      expect(mine.items[0].status).toBe('pending');
      expect(mine.items[0]).not.toHaveProperty('submittedByUserId');

      expect((await search('morgan', { submittedByMe: 'true' }, true)).total).toBe(0);
    });

    it('keeps each sort order and its tie-break', async () => {
      const oldest = await search('lincoln');
      expect(oldest.items.map((i) => i.year)).toEqual([1909, 1909, 1909, 1909, 1922, 1922, 1955, 1955, 1959, 2010]);
      const firstFour = oldest.items.slice(0, 4).map((i) => i.id);
      expect(firstFour).toEqual([...firstFour].sort());

      const newest = await search('lincoln', { sort: 'year_desc' });
      expect(newest.items.map((i) => i.year)).toEqual([2010, 1959, 1955, 1955, 1922, 1922, 1909, 1909, 1909, 1909]);

      const byName = await search('cent', { sort: 'name_asc' });
      expect(byName.items.map((i) => i.name).slice(0, 3)).toEqual([
        'Lincoln Memorial Cent',
        'Lincoln Shield Cent',
        'Lincoln Wheat Cent',
      ]);
    });

    it('pages the matches with the full total', async () => {
      const first = await search('morgan', { limit: '4', page: '1' });
      const second = await search('morgan', { limit: '4', page: '2' });

      expect({ total: first.total, count: first.items.length }).toEqual({ total: 6, count: 4 });
      expect({ total: second.total, count: second.items.length }).toEqual({ total: 6, count: 2 });
      expect([...first.items, ...second.items].map((i) => i.id).sort()).toEqual(expected(MORGAN));
    });

    it('never returns submittedByUserId', async () => {
      const page = await search('wheat');

      expect(page.items.length).toBeGreaterThan(0);
      for (const item of page.items) expect(item).not.toHaveProperty('submittedByUserId');
    });
  });

  describe('the Add coins sheet and the import coin picker', () => {
    it('answers a year-only search with the sheet’s other filters', async () => {
      const page = await search('1909', { denomination: 'Cent', limit: '20' });

      expect(sortedIds(page)).toEqual(expected(['w1909', 'w1909vdb', 'w1909s', 'w1909svdb']));
    });

    it('answers a mint-mark-only search with the sheet’s other filters', async () => {
      const page = await search('S', { denomination: 'Cent', limit: '20' });

      expect(sortedIds(page)).toEqual(expected(['w1909s', 'w1909svdb']));
    });

    it('answers the picker’s year, country and limit without a name', async () => {
      const page = await catalog({ country: usa, yearMin: '1921', yearMax: '1921', limit: '20' });

      expect(sortedIds(page)).toEqual(expected(['m1921', 'm1921d', 'm1921s', 'peace1921']));
    });
  });
});
