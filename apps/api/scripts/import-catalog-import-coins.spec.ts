/**
 * Tests for: scripts/import-catalog/import-coins.ts
 * Contract source: runs/run_20261126_213654/plan.md § Interface Contract
 *                  (Module: import-coins, Docs needles)
 *                  runs/run_20261201_200915/plan.md § Interface Contract
 *                  (Module: import-coins.ts, imageHosting option)
 *                  runs/run_20261221_212338/plan.md § Interface Contract
 *                  (Import: lib/metal.ts, EXISTING_COIN_SELECT gains metal, purity, pureMetalOzt)
 *
 * CONTRACT_GAPs: none
 *
 * Prisma is a plain mock; node:fs readFileSync is mocked for fixture reads. The docs
 * assertions read repo markdown through the real fs (jest.requireActual), which is the
 * documented way to check the docs needles.
 *
 * run_20261221_212338 (melt value): storedRow carries metal 'none', purity null and pureMetalOzt null (without
 * them every stored row would count as changed). A new block checks the three fields on created and updated rows.
 */

import type { CoinImportConflict } from '../../../scripts/import-catalog/lib/plan';
import {
  EXISTING_COIN_SELECT,
  formatConflict,
  formatFileSummary,
  importFixtureFile,
  main,
  parseImportArgs,
  runImport,
} from '../../../scripts/import-catalog/import-coins';
import type {
  FileImportResult,
  ImportPrismaClient,
} from '../../../scripts/import-catalog/import-coins';
import type { ImageHosting } from '../../../scripts/import-catalog/lib/image';
import type { ImageManifestEntry } from '../../../scripts/import-catalog/lib/image-manifest';

jest.mock('node:fs', () => ({
  ...jest.requireActual<typeof import('node:fs')>('node:fs'),
  readFileSync: jest.fn(),
  readdirSync: jest.fn(),
  existsSync: jest.fn(() => false),
}));

import { readFileSync } from 'node:fs';

const actualFs = jest.requireActual<typeof import('node:fs')>('node:fs');
const mockedReadFileSync = readFileSync as unknown as jest.Mock;

const REPO_ROOT = `${__dirname}/../../..`;

interface Fixture {
  country: string;
  denomination: string;
  name: string;
  defaultSide?: string;
  collectorOnly?: boolean;
  specs: { diameterMm: number; weightG: number; thicknessMm: number; material: string };
  coins: {
    collectorOnly?: boolean;
    year: number;
    mintMark: string;
    variety: string;
    image?: Record<string, unknown>;
    obverseImage?: Record<string, unknown>;
    reverseImage?: Record<string, unknown>;
    combinedImage?: Record<string, unknown>;
  }[];
}

function fixture(years: number[], denomination = 'Cent', name = 'Lincoln Cent'): Fixture {
  return {
    country: 'USA',
    denomination,
    name,
    specs: { diameterMm: 19, weightG: 3.11, thicknessMm: 1.55, material: 'Bronze' },
    coins: years.map((year) => ({ year, mintMark: '', variety: '' })),
  };
}

function storedRow(
  year: number,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: `coin-${year}`,
    status: 'approved',
    country: 'USA',
    denomination: 'Cent',
    year,
    mintMark: '',
    variety: '',
    name: 'Lincoln Cent',
    obverseImageUrl: null,
    obverseImageSource: null,
    obverseImageLicense: null,
    reverseImageUrl: null,
    reverseImageSource: null,
    reverseImageLicense: null,
    combinedImageUrl: null,
    combinedImageSource: null,
    combinedImageLicense: null,
    combinedObverseHalf: 'left',
    defaultSide: 'obverse',
    diameterMm: 19,
    weightG: 3.11,
    thicknessMm: 1.55,
    material: 'Bronze',
    mintage: null,
    isKeyDate: false,
    metal: 'none',
    purity: null,
    pureMetalOzt: null,
    collectorOnly: false,
    ...overrides,
  };
}

function makeMock(): {
  prisma: ImportPrismaClient;
  findMany: jest.Mock;
  transaction: jest.Mock;
  createMany: jest.Mock;
  update: jest.Mock;
} {
  const findMany = jest.fn();
  const createMany = jest.fn(({ data }: { data: unknown[] }) => Promise.resolve({ count: data.length }));
  const update = jest.fn().mockResolvedValue({});
  const tx = { coin: { createMany, update } };
  const transaction = jest.fn((callback: (t: typeof tx) => Promise<unknown>) => callback(tx));
  const prisma = { coin: { findMany }, $transaction: transaction } as unknown as ImportPrismaClient;
  return { prisma, findMany, transaction, createMany, update };
}

function serveFixtures(files: Record<string, Fixture>): void {
  mockedReadFileSync.mockImplementation((path: string) => {
    if (path in files) return JSON.stringify(files[path]);
    throw new Error(`unexpected read ${path}`);
  });
}

describe('import-coins', () => {
  let logSpy: jest.SpyInstance;
  let warnSpy: jest.SpyInstance;
  let errorSpy: jest.SpyInstance;

  beforeEach(() => {
    logSpy = jest.spyOn(console, 'log').mockImplementation(() => undefined);
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mockedReadFileSync.mockReset();
  });

  describe('EXISTING_COIN_SELECT', () => {
    it('selects status and never the submitter', () => {
      expect(EXISTING_COIN_SELECT.status).toBe(true);
      expect(EXISTING_COIN_SELECT.id).toBe(true);
      expect(Object.keys(EXISTING_COIN_SELECT)).not.toContain('submittedByUserId');
    });

    it('selects the 11 new photo columns and none of the deprecated ones', () => {
      const keys = Object.keys(EXISTING_COIN_SELECT);
      for (const column of [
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
      ]) {
        expect(EXISTING_COIN_SELECT).toHaveProperty(column, true);
      }
      for (const column of ['imageUrl', 'imageSource', 'imageLicense']) {
        expect(keys).not.toContain(column);
      }
    });

    it('selects the three metal columns', () => {
      for (const column of ['metal', 'purity', 'pureMetalOzt']) {
        expect(EXISTING_COIN_SELECT).toHaveProperty(column, true);
      }
    });
  });

  describe('parseImportArgs', () => {
    it('drops a bare --, sets check, and keeps paths', () => {
      expect(parseImportArgs(['--', '--check', 'a.json'])).toEqual({
        check: true,
        fixtureArgs: ['a.json'],
      });
    });

    it('defaults to no check and no paths', () => {
      expect(parseImportArgs([])).toEqual({ check: false, fixtureArgs: [] });
    });

    it('keeps paths in order without --check, and accepts --check twice or after a path', () => {
      expect(parseImportArgs(['b.json', 'a.json'])).toEqual({
        check: false,
        fixtureArgs: ['b.json', 'a.json'],
      });
      expect(parseImportArgs(['a.json', '--check', '--check'])).toEqual({
        check: true,
        fixtureArgs: ['a.json'],
      });
    });

    it('throws on an unknown option, naming it', () => {
      expect(() => parseImportArgs(['--bogus'])).toThrow(/^Unknown option: --bogus/);
      expect(() => parseImportArgs(['a.json', '--dry-run'])).toThrow('--dry-run');
    });
  });

  describe('formatConflict and formatFileSummary', () => {
    const conflict: CoinImportConflict = {
      key: { country: 'USA', denomination: 'Cent', year: 1909, mintMark: '', variety: 'VDB' },
      id: 'coin-9',
      status: 'pending',
    };

    it('formats a conflict line exactly', () => {
      expect(formatConflict(conflict)).toBe(
        'conflict: USA Cent 1909 mintMark="" variety="VDB" id=coin-9 status=pending: not approved, left untouched',
      );
    });

    it('reflects different ids and statuses', () => {
      const other = formatConflict({
        key: { ...conflict.key, year: 1910, mintMark: 'S', variety: '' },
        id: 'coin-10',
        status: 'rejected',
      });
      expect(other).toBe(
        'conflict: USA Cent 1910 mintMark="S" variety="" id=coin-10 status=rejected: not approved, left untouched',
      );
    });

    const result: FileImportResult = {
      name: 'Lincoln Cent',
      filePath: '/x/f.json',
      created: 1,
      updated: 0,
      unchanged: 2,
      conflicts: [conflict],
      total: 4,
    };

    it('formats the per-file line with a [check] prefix only in check mode', () => {
      expect(formatFileSummary(result, true)).toBe(
        '[check] Lincoln Cent (/x/f.json): 1 created, 0 updated, 2 unchanged, 1 conflicts, 4 total',
      );
      expect(formatFileSummary(result, false)).toBe(
        'Lincoln Cent (/x/f.json): 1 created, 0 updated, 2 unchanged, 1 conflicts, 4 total',
      );
    });

    it('formats a second result with different values exactly', () => {
      const other: FileImportResult = {
        name: 'Roosevelt Dime',
        filePath: '/y/g.json',
        created: 3,
        updated: 2,
        unchanged: 0,
        conflicts: [],
        total: 5,
      };
      expect(formatFileSummary(other, false)).toBe(
        'Roosevelt Dime (/y/g.json): 3 created, 2 updated, 0 unchanged, 0 conflicts, 5 total',
      );
      expect(formatFileSummary(other, true)).toBe(
        '[check] Roosevelt Dime (/y/g.json): 3 created, 2 updated, 0 unchanged, 0 conflicts, 5 total',
      );
    });
  });

  describe('importFixtureFile', () => {
    const path = '/fx/cent.json';

    it('queries existing coins with the select and writes everything but the conflict', async () => {
      serveFixtures({ [path]: fixture([1909, 1910, 1911, 1912]) });
      const { prisma, findMany, transaction, createMany, update } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1910, { name: 'Old Name' }),
        storedRow(1911),
        storedRow(1912, { status: 'pending', name: 'User Submission' }),
      ]);

      const result = await importFixtureFile(prisma, path, { check: false });

      expect(findMany).toHaveBeenCalledWith({
        where: { country: 'USA', denomination: 'Cent' },
        select: EXISTING_COIN_SELECT,
      });
      expect(transaction).toHaveBeenCalledTimes(1);
      expect(createMany).toHaveBeenCalledTimes(1);
      const created = (createMany.mock.calls[0][0] as { data: { year: number }[] }).data;
      expect(created.map((r) => r.year)).toEqual([1909]);
      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({ where: { id: 'coin-1910' }, data: { name: 'Lincoln Cent' } });
      expect(update).not.toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: 'coin-1912' } }),
      );
      expect(result.created).toBe(1);
      expect(result.updated).toBe(1);
      expect(result.unchanged).toBe(1);
      expect(result.total).toBe(4);
      expect(result.conflicts).toEqual([
        {
          key: { country: 'USA', denomination: 'Cent', year: 1912, mintMark: '', variety: '' },
          id: 'coin-1912',
          status: 'pending',
        },
      ]);
      expect(warnSpy).toHaveBeenCalledWith(formatConflict(result.conflicts[0]));
      expect(logSpy).toHaveBeenCalledWith(formatFileSummary(result, false));
      expect(logSpy).toHaveBeenCalledWith(
        'Lincoln Cent (/fx/cent.json): 1 created, 1 updated, 1 unchanged, 1 conflicts, 4 total',
      );
      expect(logSpy.mock.calls.flat().join('\n')).toContain('1 conflicts');
    });

    it('creates rows with the new photo fields and a defaultSide from the file, never the old image fields', async () => {
      serveFixtures({ [path]: { ...fixture([1909]), defaultSide: 'reverse' } });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false });

      const created = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
      expect(created).toHaveLength(1);
      expect(created[0].defaultSide).toBe('reverse');
      expect(created[0].obverseImageUrl).toBeNull();
      expect(created[0].reverseImageUrl).toBeNull();
      expect(created[0].combinedImageUrl).toBeNull();
      expect(created[0].combinedObverseHalf).toBe('left');
      expect(Object.keys(created[0])).not.toContain('imageUrl');
    });

    it('defaults defaultSide to obverse when the file does not set it', async () => {
      serveFixtures({ [path]: fixture([1909]) });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false });

      const created = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
      expect(created[0].defaultSide).toBe('obverse');
    });

    it('updates only defaultSide on an existing row when the file now sets reverse', async () => {
      serveFixtures({ [path]: { ...fixture([1910]), defaultSide: 'reverse' } });
      const { prisma, findMany, update } = makeMock();
      findMany.mockResolvedValue([storedRow(1910)]);

      await importFixtureFile(prisma, path, { check: false });

      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({ where: { id: 'coin-1910' }, data: { defaultSide: 'reverse' } });
    });

    it('treats a rejected row as a conflict too, and writes nothing when only conflicts and unchanged remain', async () => {
      serveFixtures({ [path]: fixture([1911, 1912]) });
      const { prisma, findMany, transaction, createMany, update } = makeMock();
      findMany.mockResolvedValue([storedRow(1911), storedRow(1912, { status: 'rejected' })]);

      const first = await importFixtureFile(prisma, path, { check: false });
      const second = await importFixtureFile(prisma, path, { check: false });

      expect(transaction).not.toHaveBeenCalled();
      expect(createMany).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(first.conflicts).toHaveLength(1);
      expect(first.conflicts[0].status).toBe('rejected');
      expect(second).toEqual(first);
    });

    it('check mode opens no transaction and writes nothing, counting planned creates', async () => {
      serveFixtures({ [path]: fixture([1909, 1910, 1911, 1912]) });
      const { prisma, findMany, transaction, createMany, update } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1910, { name: 'Old Name' }),
        storedRow(1911),
        storedRow(1912, { status: 'pending' }),
      ]);

      const result = await importFixtureFile(prisma, path, { check: true });

      expect(transaction).not.toHaveBeenCalled();
      expect(createMany).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(result.created).toBe(1);
      expect(result.updated).toBe(1);
      expect(result.unchanged).toBe(1);
      expect(result.conflicts).toHaveLength(1);
      expect(result.total).toBe(4);
      expect(logSpy).toHaveBeenCalledWith(formatFileSummary(result, true));
      expect(String(logSpy.mock.calls[0][0])).toMatch(/^\[check\] /);
      expect(warnSpy).toHaveBeenCalledWith(
        'conflict: USA Cent 1912 mintMark="" variety="" id=coin-1912 status=pending: not approved, left untouched',
      );
    });

    it('check mode counts differ with the fixture (two creates versus one)', async () => {
      serveFixtures({ [path]: fixture([1909, 1910, 1911]) });
      const { prisma, findMany } = makeMock();
      findMany.mockResolvedValue([storedRow(1911)]);

      const result = await importFixtureFile(prisma, path, { check: true });

      expect(result.created).toBe(2);
      expect(result.unchanged).toBe(1);
      expect(result.conflicts).toEqual([]);
      expect(result.total).toBe(3);
    });

    it('prints no submitter data in conflict output', async () => {
      serveFixtures({ [path]: fixture([1912]) });
      const { prisma, findMany } = makeMock();
      findMany.mockResolvedValue([storedRow(1912, { status: 'pending', submittedByUserId: 'user-secret-1' })]);

      await importFixtureFile(prisma, path, { check: true });

      const output = [...warnSpy.mock.calls, ...logSpy.mock.calls, ...errorSpy.mock.calls]
        .flat()
        .join('\n');
      expect(output).not.toContain('user-secret-1');
      expect(output).not.toContain('submittedByUserId');
    });
  });

  describe('importFixtureFile metal fields (melt value)', () => {
    const path = '/fx/dime.json';

    function dimeFixture(years: number[]): Fixture {
      return {
        ...fixture(years, 'Dime', 'Roosevelt Dime'),
        specs: {
          diameterMm: 17.91,
          weightG: 2.5,
          thicknessMm: 1.35,
          material: 'Silver (90% silver, 10% copper)',
        },
      };
    }

    it('creates a 90% silver dime with metal, purity and pure weight', async () => {
      serveFixtures({ [path]: dimeFixture([1950]) });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false });

      const created = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
      expect(created).toHaveLength(1);
      expect(created[0].metal).toBe('silver');
      expect(created[0].purity).toBe(0.9);
      expect(created[0].pureMetalOzt).toBe(0.0723);
    });

    it('creates a bronze cent with metal none and no purity or pure weight', async () => {
      serveFixtures({ [path]: fixture([1909]) });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false });

      const created = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
      expect(created[0].metal).toBe('none');
      expect(created[0].purity).toBeNull();
      expect(created[0].pureMetalOzt).toBeNull();
    });

    it('a re-import fills the three fields on a stored approved coin, and only those', async () => {
      serveFixtures({ [path]: dimeFixture([1950]) });
      const { prisma, findMany, update } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1950, {
          denomination: 'Dime',
          name: 'Roosevelt Dime',
          diameterMm: 17.91,
          weightG: 2.5,
          thicknessMm: 1.35,
          material: 'Silver (90% silver, 10% copper)',
        }),
      ]);

      await importFixtureFile(prisma, path, { check: false });

      expect(update).toHaveBeenCalledTimes(1);
      expect(update).toHaveBeenCalledWith({
        where: { id: 'coin-1950' },
        data: { metal: 'silver', purity: 0.9, pureMetalOzt: 0.0723 },
      });
    });

    it('a second re-import over stored metal fields writes nothing', async () => {
      serveFixtures({ [path]: dimeFixture([1950]) });
      const { prisma, findMany, transaction, update } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1950, {
          denomination: 'Dime',
          name: 'Roosevelt Dime',
          diameterMm: 17.91,
          weightG: 2.5,
          thicknessMm: 1.35,
          material: 'Silver (90% silver, 10% copper)',
          metal: 'silver',
          purity: 0.9,
          pureMetalOzt: 0.0723,
        }),
      ]);

      const result = await importFixtureFile(prisma, path, { check: false });

      expect(transaction).not.toHaveBeenCalled();
      expect(update).not.toHaveBeenCalled();
      expect(result.unchanged).toBe(1);
      expect(result.updated).toBe(0);
    });

    it('leaves a pending submission on the same key alone, never writing metal to it', async () => {
      serveFixtures({ [path]: dimeFixture([1950]) });
      const { prisma, findMany, update, createMany } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1950, { status: 'pending', denomination: 'Dime', name: 'User Dime' }),
      ]);

      const result = await importFixtureFile(prisma, path, { check: false });

      expect(result.conflicts).toHaveLength(1);
      expect(update).not.toHaveBeenCalled();
      expect(createMany).not.toHaveBeenCalled();
    });
  });

  describe('importFixtureFile collectorOnly', () => {
    const path = '/fx/dollar.json';

    async function created(file: Fixture): Promise<[number, unknown][]> {
      serveFixtures({ [path]: file });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false });

      const data = (createMany.mock.calls[0][0] as { data: { year: number; collectorOnly: unknown }[] }).data;
      return data.map((row) => [row.year, row.collectorOnly]);
    }

    it('selects the column, so a re-import can compare it', () => {
      expect(EXISTING_COIN_SELECT).toHaveProperty('collectorOnly', true);
    });

    it('creates false when neither the file nor the coin says anything', async () => {
      await expect(created(fixture([2007, 2008]))).resolves.toEqual([
        [2007, false],
        [2008, false],
      ]);
    });

    it('takes the file-level value, and lets a coin override it in both directions', async () => {
      const marked = { ...fixture([2012, 2013]), collectorOnly: true };
      marked.coins[1].collectorOnly = false;
      await expect(created(marked)).resolves.toEqual([
        [2012, true],
        [2013, false],
      ]);

      const unmarked = { ...fixture([2012, 2013]), collectorOnly: false };
      unmarked.coins[1].collectorOnly = true;
      await expect(created(unmarked)).resolves.toEqual([
        [2012, false],
        [2013, true],
      ]);
    });

    it('a re-import sets the mark on a stored coin, and only that', async () => {
      const file = fixture([2012]);
      file.coins[0].collectorOnly = true;
      serveFixtures({ [path]: file });
      const { prisma, findMany, update } = makeMock();
      findMany.mockResolvedValue([storedRow(2012)]);

      await importFixtureFile(prisma, path, { check: false });

      expect(update.mock.calls).toEqual([[{ where: { id: 'coin-2012' }, data: { collectorOnly: true } }]]);
    });

    it('a re-import after the mark is removed sets the coin back to false', async () => {
      serveFixtures({ [path]: fixture([2012]) });
      const { prisma, findMany, update } = makeMock();
      findMany.mockResolvedValue([storedRow(2012, { collectorOnly: true })]);

      await importFixtureFile(prisma, path, { check: false });

      expect(update.mock.calls).toEqual([[{ where: { id: 'coin-2012' }, data: { collectorOnly: false } }]]);
    });
  });

  describe('importFixtureFile with R2 image hosting', () => {
    const path = '/fx/images.json';
    const pdUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/Pd.jpg/500px-Pd.jpg';
    const otherUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/Other.jpg/500px-Other.jpg';
    const ccUrl = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/Cc.jpg/500px-Cc.jpg';

    const entryFor = (name: string): ImageManifestEntry => ({
      key: `coins/${name}.jpg`,
      sha256: name,
      bytes: 3,
      contentType: 'image/jpeg',
      uploadedAt: '2026-12-01T10:00:00.000Z',
    });

    function imageFixture(): Fixture {
      const base = fixture([1909, 1910, 1911]);
      base.coins[0].image = {
        url: pdUrl,
        source: 'Commons Pd.jpg',
        license: 'Public domain',
        copyrighted: false,
      };
      base.coins[1].image = {
        url: otherUrl,
        source: 'Commons Other.jpg',
        license: 'CC0',
        attributionRequired: false,
      };
      base.coins[2].image = {
        url: ccUrl,
        source: 'Commons Cc.jpg',
        license: 'CC BY 4.0',
        copyrighted: true,
        attributionRequired: true,
      };
      return base;
    }

    async function createdRows(
      hosting: ImageHosting | undefined,
    ): Promise<Record<number, { reverseImageUrl: unknown; reverseImageSource: unknown; reverseImageLicense: unknown }>> {
      serveFixtures({ [path]: imageFixture() });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, { check: false, imageHosting: hosting });

      const data = (
        createMany.mock.calls[0][0] as {
          data: { year: number; reverseImageUrl: unknown; reverseImageSource: unknown; reverseImageLicense: unknown }[];
        }
      ).data;
      return Object.fromEntries(data.map((row) => [row.year, row]));
    }

    it('writes the R2 URL for uploaded images, keeping source and license', async () => {
      const rows = await createdRows({
        baseUrl: 'https://img.example.com',
        manifest: new Map([
          [pdUrl, entryFor('aa')],
          [otherUrl, entryFor('bb')],
        ]),
      });

      expect(rows[1909].reverseImageUrl).toBe('https://img.example.com/coins/aa.jpg');
      expect(rows[1909].reverseImageSource).toBe('Commons Pd.jpg');
      expect(rows[1909].reverseImageLicense).toBe('Public domain');
      expect(rows[1910].reverseImageUrl).toBe('https://img.example.com/coins/bb.jpg');
      expect(rows[1910].reverseImageLicense).toBe('CC0');
    });

    it('only rewrites images that are in the manifest', async () => {
      const rows = await createdRows({
        baseUrl: 'https://img.example.com/',
        manifest: new Map([[pdUrl, entryFor('aa')]]),
      });

      expect(rows[1909].reverseImageUrl).toBe('https://img.example.com/coins/aa.jpg');
      expect(rows[1910].reverseImageUrl).toBe(otherUrl);
    });

    it('keeps the fixture URL when there is no hosting', async () => {
      const rows = await createdRows(undefined);

      expect(rows[1909].reverseImageUrl).toBe(pdUrl);
      expect(rows[1909].reverseImageSource).toBe('Commons Pd.jpg');
      expect(rows[1910].reverseImageUrl).toBe(otherUrl);
    });

    it('keeps the fixture URL when the manifest is empty', async () => {
      const rows = await createdRows({ baseUrl: 'https://img.example.com', manifest: new Map() });

      expect(rows[1909].reverseImageUrl).toBe(pdUrl);
    });

    it('rewrites the obverse, reverse and combined photo URLs of one coin', async () => {
      const obv = 'https://upload.wikimedia.org/wikipedia/commons/thumb/o/O.jpg/500px-O.jpg';
      const rev = 'https://upload.wikimedia.org/wikipedia/commons/thumb/r/R.jpg/500px-R.jpg';
      const both = 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/B.jpg/500px-B.jpg';
      const cleared = (url: string) => ({ url, source: 'Commons', license: 'PD', copyrighted: false });
      const base = fixture([1909, 1910]);
      base.coins[0].obverseImage = cleared(obv);
      base.coins[0].reverseImage = cleared(rev);
      base.coins[1].combinedImage = cleared(both);
      serveFixtures({ [path]: base });
      const { prisma, findMany, createMany } = makeMock();
      findMany.mockResolvedValue([]);

      await importFixtureFile(prisma, path, {
        check: false,
        imageHosting: {
          baseUrl: 'https://img.example.com',
          manifest: new Map([
            [obv, entryFor('oo')],
            [both, entryFor('bb')],
          ]),
        },
      });

      const rows = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
      expect(rows[0].obverseImageUrl).toBe('https://img.example.com/coins/oo.jpg');
      expect(rows[0].reverseImageUrl).toBe(rev);
      expect(rows[1].combinedImageUrl).toBe('https://img.example.com/coins/bb.jpg');
    });

    // A photo that turned out to be of another coin is fixed by deleting its block from the
    // fixture, so the next import has to clear what the first one stored, on either side and
    // whether the stored URL is the Commons one or the R2 one.
    it.each([
      ['reverse', 'Reverse', pdUrl],
      ['reverse, already served from R2', 'Reverse', 'https://img.example.com/coins/aa.jpg'],
      ['obverse', 'Obverse', pdUrl],
    ])('clears the URL, source and license when the photo is removed from the fixture (%s)', async (_, side, url) => {
      const prefix = side === 'Obverse' ? 'obverseImage' : 'reverseImage';
      serveFixtures({ [path]: fixture([1909, 1910]) });
      const { prisma, findMany, createMany, update } = makeMock();
      findMany.mockResolvedValue([
        storedRow(1909, {
          [`${prefix}Url`]: url,
          [`${prefix}Source`]: 'Commons Pd.jpg',
          [`${prefix}License`]: 'Public domain',
        }),
        storedRow(1910),
      ]);

      const result = await importFixtureFile(prisma, path, {
        check: false,
        imageHosting: { baseUrl: 'https://img.example.com', manifest: new Map([[pdUrl, entryFor('aa')]]) },
      });

      expect(result).toMatchObject({ created: 0, updated: 1, unchanged: 1 });
      expect(createMany).not.toHaveBeenCalled();
      expect(update.mock.calls).toEqual([
        [
          {
            where: { id: 'coin-1909' },
            // null, not undefined: Prisma reads undefined as "leave unchanged".
            data: { [`${prefix}Url`]: null, [`${prefix}Source`]: null, [`${prefix}License`]: null },
          },
        ],
      ]);
    });

    it('never imports a CC BY image, even when its URL is in the manifest', async () => {
      const rows = await createdRows({
        baseUrl: 'https://img.example.com',
        manifest: new Map([[ccUrl, entryFor('cc')]]),
      });

      expect(rows[1911].reverseImageUrl).toBeNull();
      expect(rows[1911].reverseImageSource).toBeNull();
      expect(rows[1911].reverseImageLicense).toBeNull();
    });
  });

  describe('runImport', () => {
    const a = '/fx/a.json';
    const b = '/fx/b.json';

    it('returns 1 when any file has a conflict, still processing every file, and says how to resolve it', async () => {
      serveFixtures({ [a]: fixture([1912]), [b]: fixture([1911], 'Dime', 'Roosevelt Dime') });
      const { prisma, findMany } = makeMock();
      findMany
        .mockResolvedValueOnce([storedRow(1912, { status: 'pending' })])
        .mockResolvedValueOnce([]);

      const code = await runImport(prisma, [a, b], { check: false });

      expect(code).toBe(1);
      expect(findMany).toHaveBeenCalledTimes(2);
      expect(errorSpy).toHaveBeenCalledTimes(1);
      expect(String(errorSpy.mock.calls[0][0])).toContain('/admin/submissions');
    });

    it('returns 0 and prints no end-of-run notice when there are no conflicts', async () => {
      serveFixtures({ [a]: fixture([1911]), [b]: fixture([1910]) });
      const { prisma, findMany } = makeMock();
      findMany.mockResolvedValue([storedRow(1911)]);

      const code = await runImport(prisma, [a, b], { check: false });

      expect(code).toBe(0);
      expect(errorSpy).not.toHaveBeenCalled();
    });

    it('returns 1 in check mode when a conflict exists', async () => {
      serveFixtures({ [a]: fixture([1912]) });
      const { prisma, findMany } = makeMock();
      findMany.mockResolvedValue([storedRow(1912, { status: 'rejected' })]);

      expect(await runImport(prisma, [a], { check: true })).toBe(1);
    });

    it('rejects when a query throws, and stops later files', async () => {
      serveFixtures({ [a]: fixture([1911]), [b]: fixture([1911]) });
      const { prisma, findMany } = makeMock();
      findMany.mockRejectedValueOnce(new Error('db down'));

      await expect(runImport(prisma, [a, b], { check: false })).rejects.toThrow('db down');
      expect(findMany).toHaveBeenCalledTimes(1);
    });
  });

  describe('main', () => {
    it('rejects an unknown option before reading any fixture or querying', async () => {
      const { findMany } = makeMock();

      await expect(main(['--bogus'])).rejects.toThrow('--bogus');

      expect(mockedReadFileSync).not.toHaveBeenCalled();
      expect(findMany).not.toHaveBeenCalled();
    });
  });

  describe('docs', () => {
    const read = (relative: string): string =>
      actualFs.readFileSync(`${REPO_ROOT}/${relative}`, 'utf-8');
    const adrSlug = '2026-11-26-catalog-import-leaves-non-approved-coins-alone-as-conflicts';
    const oldSlug = '2026-11-21-catalog-import-diffs-per-file-and-writes-one-transaction';

    it('README documents conflicts, --check and human resolution', () => {
      const readme = read('scripts/import-catalog/README.md');
      for (const needle of [
        '--check',
        'conflict',
        'exit',
        '/admin/submissions',
        'approve',
        'reject',
        'N conflicts',
        '2026-10-02-submission-review-rules.md',
      ]) {
        expect(readme).toContain(needle);
      }
    });

    it('README documents the per-side photo keys and defaultSide', () => {
      const readme = read('scripts/import-catalog/README.md');
      for (const needle of ['obverseImage', 'reverseImage', 'combinedImage', 'obverseHalf', 'defaultSide']) {
        expect(readme).toContain(needle);
      }
    });

    it('the new ADR has the repo format and the required content', () => {
      const adr = read(`docs/adr/${adrSlug}.md`);
      const lines = adr.split('\n');
      expect(lines).toContain('- **Status:** Accepted');
      expect(lines).toContain('- **Date:** 2026-11-26');
      expect(lines.some((l) => l.startsWith('- **Source:**') && l.includes('run_20261126_213654'))).toBe(true);
      expect(lines.some((l) => l.startsWith('- **Code:**'))).toBe(true);
      for (const heading of ['## Context', '## Decision', '## Alternatives considered', '## Consequences']) {
        expect(lines).toContain(heading);
      }
      for (const needle of ['--check', '2.9', 'pending manual pass', `${oldSlug}.md`]) {
        expect(adr).toContain(needle);
      }
    });

    it('the old ADR is amended, not superseded', () => {
      const old = read(`docs/adr/${oldSlug}.md`);
      const status = old.split('\n').find((l) => l.startsWith('- **Status:**')) ?? '';
      expect(status.startsWith('- **Status:** Accepted.')).toBe(true);
      expect(status).toContain(`(${adrSlug}.md)`);
      expect(status).not.toContain('Superseded');
      expect(old).toContain('## Decision');
    });

    it('the ADR index lists the new ADR and links the amendment from the old row', () => {
      const rows = read('docs/adr/README.md').split('\n');
      const newRow = rows.find((l) => l.includes(`](${adrSlug}.md)`));
      expect(newRow).toBeDefined();
      expect(newRow).toContain('Accepted');
      const oldRow = rows.find((l) => l.includes(`](${oldSlug}.md)`));
      expect(oldRow).toBeDefined();
      expect(oldRow).toContain(adrSlug);
    });

    it('history has the dated paragraph with the pending manual pass', () => {
      const line = read('docs/history.md')
        .split('\n')
        .find((l) => l.includes('**Catalog import conflicts with user submissions (2026-11-26), backlog_growth.md 2.9:**'));
      expect(line).toBeDefined();
      for (const needle of ['--check', '/admin/submissions', 'seed:canonical', 'pending manual pass', '2.9']) {
        expect(line).toContain(needle);
      }
    });
  });
});
