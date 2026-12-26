/**
 * Tests for: per-side and combined coin photos in the API (e2e)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → API, § Test notes
 * Covers criteria: #1, #2, #6 (from prd.md)
 *
 * CONTRACT_GAPS: none
 *
 * Real Nest app + real Prisma against a throwaway Postgres (needs a live DATABASE_URL; run against
 * Verify's database). Rows use a unique `country` token and are removed in afterAll. Checks on shared
 * data are lower bounds only (.claude/rules/api.md).
 */

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';

const NEW_KEYS = [
  'obverseImageUrl',
  'obverseImageSource',
  'obverseImageLicense',
  'reverseImageUrl',
  'reverseImageSource',
  'reverseImageLicense',
  'combinedImageUrl',
  'combinedImageSource',
  'combinedImageLicense',
  'combinedObverseHalf',
  'defaultSide',
] as const;

const OLD_KEYS = ['imageUrl', 'imageSource', 'imageLicense'] as const;

describe('coin photos (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const stamp = Date.now();
  const country = `E2E-Photos-${stamp}`;
  const coinIds: string[] = [];
  let canonicalSetId: string;

  let bothId: string;
  let plainId: string;
  let combinedId: string;
  let reverseDefaultId: string;
  let exampleId: string;

  async function createCoin(year: number, extra: Partial<Prisma.CoinUncheckedCreateInput> = {}): Promise<string> {
    const coin = await prisma.coin.create({
      data: {
        country,
        denomination: '1 Cent',
        year,
        mintMark: '',
        variety: `e2e-photos-${year}-${stamp}`,
        name: `E2E Photos ${year}`,
        status: 'approved',
        ...extra,
      },
    });
    coinIds.push(coin.id);
    return coin.id;
  }

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);

    bothId = await createCoin(1901, {
      obverseImageUrl: 'https://example.com/o.jpg',
      obverseImageSource: 'Source O',
      obverseImageLicense: 'CC0',
      reverseImageUrl: 'https://example.com/r.jpg',
      reverseImageSource: 'Source R',
      reverseImageLicense: 'PD',
    });
    plainId = await createCoin(1902);
    combinedId = await createCoin(1903, {
      combinedImageUrl: 'https://example.com/both.jpg',
      combinedImageSource: 'Source C',
      combinedImageLicense: 'CC BY 4.0',
      combinedObverseHalf: 'right',
    });
    reverseDefaultId = await createCoin(1904, { defaultSide: 'reverse' });
    // A shared design photo: the import records the coin each side's photo shows.
    exampleId = await createCoin(1905, {
      obverseImageUrl: 'https://example.com/1942-o.jpg',
      reverseImageUrl: 'https://example.com/1943s-r.jpg',
      obverseImageYear: 1942,
      obverseImageMintMark: '',
      reverseImageYear: 1943,
      reverseImageMintMark: 'S',
    });

    const canonical = await prisma.canonicalSet.create({
      data: { name: `E2E photos canonical ${stamp}`, source: 'admin', templateVersion: 'e2e' },
    });
    canonicalSetId = canonical.id;
    await prisma.canonicalSetCoin.createMany({
      data: [
        { canonicalSetId, coinId: bothId, position: 0 },
        { canonicalSetId, coinId: plainId, position: 1 },
      ],
    });
  });

  afterAll(async () => {
    await prisma.canonicalSetCoin.deleteMany({ where: { coinId: { in: coinIds } } });
    await prisma.canonicalSet.deleteMany({ where: { id: canonicalSetId } });
    await prisma.coin.deleteMany({ where: { id: { in: coinIds } } });
    await app.close();
  });

  function expectNewShape(coin: Record<string, unknown>) {
    for (const key of NEW_KEYS) expect(coin).toHaveProperty(key);
    for (const key of OLD_KEYS) expect(coin).not.toHaveProperty(key);
  }

  describe('GET /catalog', () => {
    it('returns the eleven new keys and none of the old three on every item', async () => {
      const res = await request(app.getHttpServer())
        .get('/api/v1/catalog')
        .query({ country, limit: '100' })
        .expect(200);
      const items = res.body.items as Record<string, unknown>[];

      expect(items.length).toBeGreaterThanOrEqual(4);
      for (const item of items) expectNewShape(item);
    });

    it('returns per-side photo values for a coin that has them', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/catalog').query({ country, limit: '100' }).expect(200);
      const item = (res.body.items as Record<string, unknown>[]).find((i) => i.id === bothId);

      expect(item).toMatchObject({
        obverseImageUrl: 'https://example.com/o.jpg',
        obverseImageSource: 'Source O',
        obverseImageLicense: 'CC0',
        reverseImageUrl: 'https://example.com/r.jpg',
        reverseImageSource: 'Source R',
        reverseImageLicense: 'PD',
        combinedImageUrl: null,
      });
    });

    it('returns the defaults for a coin without photos: nulls, half left, default side obverse', async () => {
      const res = await request(app.getHttpServer()).get('/api/v1/catalog').query({ country, limit: '100' }).expect(200);
      const item = (res.body.items as Record<string, unknown>[]).find((i) => i.id === plainId);

      expect(item).toMatchObject({
        obverseImageUrl: null,
        reverseImageUrl: null,
        combinedImageUrl: null,
        combinedObverseHalf: 'left',
        defaultSide: 'obverse',
      });
    });
  });

  describe('GET /catalog/:id', () => {
    it('returns the combined photo with its obverse half', async () => {
      const res = await request(app.getHttpServer()).get(`/api/v1/catalog/${combinedId}`).expect(200);

      expectNewShape(res.body);
      expect(res.body).toMatchObject({
        combinedImageUrl: 'https://example.com/both.jpg',
        combinedImageSource: 'Source C',
        combinedImageLicense: 'CC BY 4.0',
        combinedObverseHalf: 'right',
        obverseImageUrl: null,
        reverseImageUrl: null,
      });
    });

    it('returns the year and mint mark each side photo shows, and nulls for a coin without them', async () => {
      const example = await request(app.getHttpServer()).get(`/api/v1/catalog/${exampleId}`).expect(200);
      const plain = await request(app.getHttpServer()).get(`/api/v1/catalog/${bothId}`).expect(200);

      expect(example.body).toMatchObject({
        obverseImageYear: 1942,
        obverseImageMintMark: '',
        reverseImageYear: 1943,
        reverseImageMintMark: 'S',
      });
      expect(plain.body).toMatchObject({
        obverseImageYear: null,
        obverseImageMintMark: null,
        reverseImageYear: null,
        reverseImageMintMark: null,
      });
    });

    it('returns a stored defaultSide of reverse and, for another coin, obverse', async () => {
      const reverse = await request(app.getHttpServer()).get(`/api/v1/catalog/${reverseDefaultId}`).expect(200);
      const obverse = await request(app.getHttpServer()).get(`/api/v1/catalog/${plainId}`).expect(200);

      expect(reverse.body.defaultSide).toBe('reverse');
      expect(obverse.body.defaultSide).toBe('obverse');
    });
  });

  describe('set detail reads (include coin) return only the new photo keys', () => {
    it('GET /sets/canonical/:id returns the new keys and none of the old three on each coin', async () => {
      const res = await request(app.getHttpServer()).get(`/api/v1/sets/canonical/${canonicalSetId}`).expect(200);
      const entries = res.body.coins as { coin: Record<string, unknown> }[];

      expect(entries.length).toBeGreaterThanOrEqual(2);
      for (const entry of entries) expectNewShape(entry.coin);
      const both = entries.find((e) => e.coin.id === bothId);
      expect(both?.coin.obverseImageUrl).toBe('https://example.com/o.jpg');
    });
  });
});
