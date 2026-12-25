/**
 * Tests for: per-side and combined coin photos in the API, and the coin_image_side() SQL function (e2e)
 * Contract source: runs/run_20261203_215929/plan.md § Interface Contract → API, § Test notes
 * Covers criteria: #1, #2, #6 (from prd.md)
 *
 * CONTRACT_GAPS: none
 *
 * Real Nest app + real Prisma against a throwaway Postgres (needs a live DATABASE_URL; run against
 * Verify's database). Rows use a unique `country` token and are removed in afterAll. Checks on shared
 * data are lower bounds only (.claude/rules/api.md). The SQL function is called through
 * PrismaService.$queryRaw and compared with the real detectSide.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import type { Prisma } from '../src/generated/prisma/client';
import { PrismaService } from '../src/prisma/prisma.service';
import { commonsFileName } from '../../../scripts/import-catalog/lib/image';
import { detectSide } from '../../../scripts/import-catalog/lib/image-match';
import type { RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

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

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');

const THUMB = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/a1';

// One URL for each class, plus the awkward cases the SQL has to match: percent-encoding, uppercase
// Cyrillic, apostrophes, a query and fragment, and a '%' that is not an escape.
const SAMPLE_URLS = [
  `${THUMB}/Coin_obverse.jpg/500px-Coin_obverse.jpg`,
  `${THUMB}/Coin_reverse.jpg/500px-Coin_reverse.jpg`,
  `${THUMB}/Coin_obverse_and_reverse.jpg/500px-Coin_obverse_and_reverse.jpg`,
  `${THUMB}/Lincoln_cent.jpg/500px-Lincoln_cent.jpg`,
  `${THUMB}/x/500px-Coin_obv.jpg`,
  `${THUMB}/x/500px-Coin_rev.jpg`,
  `${THUMB}/x/500px-Coin_avers.jpg`,
  `${THUMB}/x/500px-Coin_revers.jpg`,
  `${THUMB}/x/500px-%D0%90%D0%B2%D0%B5%D1%80%D1%81_%D0%BC%D0%BE%D0%BD%D0%B5%D1%82%D0%B8_2022_%D1%82%D0%B8%D0%B3%D1%80.jpg`,
  `${THUMB}/x/500px-%D0%A0%D0%B5%D0%B2%D0%B5%D1%80%D1%81_%D0%BC%D0%BE%D0%BD%D0%B5%D1%82%D0%B8.jpg`,
  `${THUMB}/x/500px-%D0%9C%D0%BE%D0%BD%D0%B5%D1%82%D0%B0.jpg`,
  `${THUMB}/x/500px-Coin_OBVERSE_2022.jpg`,
  `${THUMB}/x/500px-Coin's_reverse.jpg`,
  `${THUMB}/x/500px-Coin_obverse.jpg?download=1#top`,
  `${THUMB}/x/500px-100%_pure_obverse.jpg`,
  `${THUMB}/x/500px-Coin%20obverse%20and%20reverse.jpg`,
  `${THUMB}/x/500px-Coin-reverse-2022.jpg`,
  `${THUMB}/x/500px-Reversed_coin.jpg`,
  `${THUMB}/x/500px-Obversely.jpg`,
];

function fixtureImageUrls(): string[] {
  const urls: string[] = [];
  for (const name of fs.readdirSync(FIXTURES_DIR).filter((f) => f.endsWith('.json'))) {
    const file = JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8')) as RawFixtureFile;
    for (const coin of file.coins) {
      if (coin.image?.url) urls.push(coin.image.url);
    }
  }
  return urls;
}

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

  async function sideOf(url: string | null): Promise<string | null> {
    const rows = await prisma.$queryRaw<{ side: string | null }[]>`SELECT coin_image_side(${url}::text) AS side`;
    return rows[0].side;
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

  describe('set detail reads (include coin) hide the deprecated columns', () => {
    it('GET /sets/canonical/:id returns the new keys and none of the old three on each coin', async () => {
      const res = await request(app.getHttpServer()).get(`/api/v1/sets/canonical/${canonicalSetId}`).expect(200);
      const entries = res.body.coins as { coin: Record<string, unknown> }[];

      expect(entries.length).toBeGreaterThanOrEqual(2);
      for (const entry of entries) expectNewShape(entry.coin);
      const both = entries.find((e) => e.coin.id === bothId);
      expect(both?.coin.obverseImageUrl).toBe('https://example.com/o.jpg');
    });
  });

  describe('coin_image_side() (migration SQL, R6)', () => {
    it.each([
      ['obverse', `${THUMB}/x/500px-US_Cent_1909_obverse.jpg`],
      ['reverse', `${THUMB}/x/500px-US_Cent_1909_reverse.jpg`],
      ['both', `${THUMB}/x/500px-US_Cent_1909_obverse_and_reverse.jpg`],
      ['unknown', `${THUMB}/x/500px-US_Cent_1909.jpg`],
    ])('classes a %s file name', async (expected, url) => {
      expect(await sideOf(url)).toBe(expected);
    });

    it('returns NULL for NULL', async () => {
      expect(await sideOf(null)).toBeNull();
    });

    it('classes the existing Cyrillic obverse file (uppercase Аверс) as obverse', async () => {
      const url = `${THUMB}/x/500px-%D0%90%D0%B2%D0%B5%D1%80%D1%81_%D0%BC%D0%BE%D0%BD%D0%B5%D1%82%D0%B8_2022_%D1%82%D0%B8%D0%B3%D1%80.jpg`;
      expect(commonsFileName(url)).toContain('Аверс');
      expect(await sideOf(url)).toBe('obverse');
    });

    it('gives the same answer as detectSide on every sample file name', async () => {
      for (const url of SAMPLE_URLS) {
        const expected = detectSide(commonsFileName(url));
        expect({ url, side: await sideOf(url) }).toEqual({ url, side: expected });
      }
    });

    it('gives the same answer as detectSide on every legacy image URL in every fixture', async () => {
      const urls = fixtureImageUrls();
      for (const url of urls) {
        expect({ url, side: await sideOf(url) }).toEqual({ url, side: detectSide(commonsFileName(url)) });
      }
    });

    it('covers all four classes among the samples (the equivalence check is not vacuous)', () => {
      const classes = new Set(SAMPLE_URLS.map((url) => detectSide(commonsFileName(url))));
      expect([...classes].sort()).toEqual(['both', 'obverse', 'reverse', 'unknown']);
    });
  });
});
