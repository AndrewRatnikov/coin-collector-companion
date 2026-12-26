/**
 * Tests for: scripts/import-catalog/lib/designs.ts, the `shows` fields of toCoinImageFields
 * (lib/image.ts), design photos in importFixtureFile (import-coins.ts) and in selectImageUrls
 * (lib/upload-images.ts). Shared design photos: one obverse and reverse photo per design in a
 * fixture, used by every coin of the design unless the coin sets its own photo of that side.
 *
 * Prisma is a plain mock and node:fs readFileSync is mocked for fixture reads, as in
 * import-catalog-import-coins.spec.ts.
 */

import { importFixtureFile } from '../../../scripts/import-catalog/import-coins';
import type { ImportPrismaClient } from '../../../scripts/import-catalog/import-coins';
import {
  designForYear,
  designImages,
  validateDesigns,
  withDesignPhotos,
} from '../../../scripts/import-catalog/lib/designs';
import {
  FixtureImageError,
  legacyImageSide,
  toCoinImageFields,
} from '../../../scripts/import-catalog/lib/image';
import { selectImageUrls } from '../../../scripts/import-catalog/lib/upload-images';
import type {
  RawCoinEntry,
  RawCoinImage,
  RawDesign,
  RawFixtureFile,
} from '../../../scripts/import-catalog/lib/types';

jest.mock('node:fs', () => ({
  ...jest.requireActual<typeof import('node:fs')>('node:fs'),
  readFileSync: jest.fn(),
  readdirSync: jest.fn(),
  existsSync: jest.fn(() => false),
}));

import { readFileSync } from 'node:fs';

const mockedReadFileSync = readFileSync as unknown as jest.Mock;

function photo(url: string, shows?: RawCoinImage['shows'], cleared = true): RawCoinImage {
  return {
    url,
    source: 'Bibliothèque nationale de France',
    license: 'Public domain',
    copyrighted: cleared ? false : true,
    attributionRequired: cleared ? false : true,
    ...(shows ? { shows } : {}),
  };
}

const WHEAT: RawDesign = {
  name: 'Lincoln Wheat cent',
  years: { from: 1909, to: 1958 },
  obverseImage: photo('https://example.org/1942-obv.jpg', { year: 1942, mintMark: null }),
  reverseImage: photo('https://example.org/1942-rev.jpg', { year: 1942, mintMark: null }),
};

const STEEL: RawDesign = {
  name: 'Lincoln Wheat cent, 1943 steel',
  years: { from: 1943, to: 1943 },
  obverseImage: photo('https://example.org/1943s-obv.jpg', { year: 1943, mintMark: 'S' }),
  reverseImage: photo('https://example.org/1943s-rev.jpg', { year: 1943, mintMark: 'S' }),
};

function file(designs: RawDesign[] | undefined, coins: RawCoinEntry[] = []): RawFixtureFile {
  return {
    country: 'USA',
    denomination: 'Cent',
    name: 'Lincoln Wheat Cent',
    ...(designs ? { designs } : {}),
    coins,
  };
}

function coinFields(f: RawFixtureFile, entry: RawCoinEntry) {
  return toCoinImageFields(withDesignPhotos(f, entry, legacyImageSide));
}

describe('validateDesigns', () => {
  it('accepts no designs, disjoint ranges and a range nested inside another', () => {
    expect(() => validateDesigns(file(undefined))).not.toThrow();
    expect(() => validateDesigns(file([WHEAT, STEEL]))).not.toThrow();
    expect(() =>
      validateDesigns(file([{ ...WHEAT, years: { from: 1909, to: 1930 } }, { ...WHEAT, name: 'Later', years: { from: 1931, to: 1958 } }])),
    ).not.toThrow();
  });

  it('accepts a design with no photo (it only keeps an outer design off its years)', () => {
    expect(() => validateDesigns(file([WHEAT, { name: 'Bicentennial', years: { from: 1943, to: 1943 } }]))).not.toThrow();
  });

  it.each<[string, RawDesign[], RegExp]>([
    ['partly overlapping ranges', [WHEAT, { ...STEEL, years: { from: 1950, to: 1960 } }], /disjoint or nested/],
    ['equal ranges', [WHEAT, { ...WHEAT, name: 'Copy' }], /disjoint or nested/],
    ['from after to', [{ ...WHEAT, years: { from: 1958, to: 1909 } }], /from <= to/],
    ['a missing range', [{ ...WHEAT, years: undefined as unknown as RawDesign['years'] }], /years must be/],
    ['a missing name', [{ ...WHEAT, name: ' ' }], /name is required/],
    ['a photo without shows', [{ ...WHEAT, reverseImage: photo('https://example.org/r.jpg') }], /reverseImage needs "shows"/],
    ['a combined photo', [{ ...WHEAT, combinedImage: photo('https://example.org/c.jpg') } as RawDesign], /unknown key "combinedImage"/],
  ])('stops the import on %s', (_label, designs, message) => {
    expect(() => validateDesigns(file(designs))).toThrow(FixtureImageError);
    expect(() => validateDesigns(file(designs))).toThrow(message);
  });
});

describe('designForYear', () => {
  it('returns the narrowest design that contains the year, or null', () => {
    const f = file([WHEAT, STEEL]);
    expect(designForYear(f, 1942)).toBe(WHEAT);
    expect(designForYear(f, 1943)).toBe(STEEL);
    expect(designForYear(f, 1958)).toBe(WHEAT);
    expect(designForYear(f, 1959)).toBeNull();
    expect(designForYear(file(undefined), 1942)).toBeNull();
  });
});

describe('shared design photos on a coin', () => {
  it('gives every coin of the design both shared photos, with the coin the photo shows', () => {
    const f = file([WHEAT]);
    for (const year of [1909, 1931, 1958]) {
      expect(coinFields(f, { year, mintMark: 'D' })).toEqual({
        obverseImageUrl: 'https://example.org/1942-obv.jpg',
        obverseImageSource: 'Bibliothèque nationale de France',
        obverseImageLicense: 'Public domain',
        reverseImageUrl: 'https://example.org/1942-rev.jpg',
        reverseImageSource: 'Bibliothèque nationale de France',
        reverseImageLicense: 'Public domain',
        obverseImageYear: 1942,
        obverseImageMintMark: '',
        reverseImageYear: 1942,
        reverseImageMintMark: '',
        combinedImageUrl: null,
        combinedImageSource: null,
        combinedImageLicense: null,
        combinedObverseHalf: 'left',
      });
    }
  });

  it('uses the nested design for its years and the outer one around them', () => {
    const f = file([WHEAT, STEEL]);
    expect(coinFields(f, { year: 1943, mintMark: 'D', variety: 'Steel' })).toMatchObject({
      obverseImageUrl: 'https://example.org/1943s-obv.jpg',
      obverseImageYear: 1943,
      obverseImageMintMark: 'S',
    });
    expect(coinFields(f, { year: 1944 }).obverseImageUrl).toBe('https://example.org/1942-obv.jpg');
  });

  it('gives no photo to the years of a design that has none, even inside a design with photos', () => {
    const f = file([WHEAT, { name: 'No photo yet', years: { from: 1943, to: 1943 } }]);
    const fields = coinFields(f, { year: 1943 });
    expect(fields.obverseImageUrl).toBeNull();
    expect(fields.reverseImageUrl).toBeNull();
    expect(fields.obverseImageYear).toBeNull();
  });

  it('leaves a coin outside every design without photos', () => {
    expect(coinFields(file([WHEAT]), { year: 1959 }).obverseImageUrl).toBeNull();
  });

  it("lets a coin's own photo override its side only, and records no example coin for it", () => {
    const own = photo('https://example.org/1909-s-vdb-rev.jpg');
    const fields = coinFields(file([WHEAT]), { year: 1909, mintMark: 'S', variety: 'VDB', reverseImage: own });
    expect(fields.reverseImageUrl).toBe('https://example.org/1909-s-vdb-rev.jpg');
    expect(fields.reverseImageYear).toBeNull();
    expect(fields.reverseImageMintMark).toBeNull();
    expect(fields.obverseImageUrl).toBe('https://example.org/1942-obv.jpg');
    expect(fields.obverseImageYear).toBe(1942);
  });

  it("keeps the coin's own photo even when the licence gate drops it (no fallback to the design's)", () => {
    const fields = coinFields(file([WHEAT]), {
      year: 1910,
      obverseImage: photo('https://example.org/cc-by.jpg', undefined, false),
    });
    expect(fields.obverseImageUrl).toBeNull();
    expect(fields.reverseImageUrl).toBe('https://example.org/1942-rev.jpg');
  });

  it('puts a legacy single image on its side and the design photo on the other', () => {
    const fields = coinFields(file([WHEAT]), { year: 1910, image: photo('https://example.org/1910_obverse.jpg') });
    expect(fields.obverseImageUrl).toBe('https://example.org/1910_obverse.jpg');
    expect(fields.reverseImageUrl).toBe('https://example.org/1942-rev.jpg');
  });

  it('gives a coin with its own combined photo no design photo', () => {
    const fields = coinFields(file([WHEAT]), { year: 1910, combinedImage: photo('https://example.org/both.jpg') });
    expect(fields.combinedImageUrl).toBe('https://example.org/both.jpg');
    expect(fields.obverseImageUrl).toBeNull();
    expect(fields.reverseImageUrl).toBeNull();
  });

  it('drops the shown coin together with a photo the licence gate drops', () => {
    const design = { ...WHEAT, obverseImage: photo('https://example.org/cc.jpg', { year: 1942 }, false) };
    const fields = coinFields(file([design]), { year: 1910 });
    expect(fields.obverseImageUrl).toBeNull();
    expect(fields.obverseImageYear).toBeNull();
    expect(fields.obverseImageMintMark).toBeNull();
  });

  it("reads shows on a coin's own photo too", () => {
    const fields = toCoinImageFields({
      year: 1921,
      obverseImage: photo('https://example.org/o.jpg', { year: 1921, mintMark: 'D' }),
    });
    expect(fields.obverseImageYear).toBe(1921);
    expect(fields.obverseImageMintMark).toBe('D');
  });

  it('rejects shows on a combined photo and a shows year that is not a whole year', () => {
    expect(() =>
      toCoinImageFields({ year: 1910, combinedImage: photo('https://example.org/c.jpg', { year: 1910 }) }),
    ).toThrow(/shows can't be set on combinedImage/);
    expect(() =>
      toCoinImageFields({ year: 1910, obverseImage: photo('https://example.org/o.jpg', { year: 1910.5 }) }),
    ).toThrow(/shows.year must be a whole year/);
  });

  it('does not modify the fixture entry', () => {
    const entry: RawCoinEntry = { year: 1910, image: photo('https://example.org/1910_obverse.jpg') };
    const copy = structuredClone(entry);
    withDesignPhotos(file([WHEAT]), entry, legacyImageSide);
    expect(entry).toEqual(copy);
  });
});

describe('importFixtureFile with design photos', () => {
  const path = '/fx/wheat.json';

  function makeMock() {
    const findMany = jest.fn();
    const createMany = jest.fn(({ data }: { data: unknown[] }) => Promise.resolve({ count: data.length }));
    const update = jest.fn().mockResolvedValue({});
    const tx = { coin: { createMany, update } };
    const transaction = jest.fn((callback: (t: typeof tx) => Promise<unknown>) => callback(tx));
    const prisma = { coin: { findMany }, $transaction: transaction } as unknown as ImportPrismaClient;
    return { prisma, findMany, createMany, update };
  }

  function serve(fixture: RawFixtureFile): void {
    mockedReadFileSync.mockImplementation((p: string) => {
      if (p === path) return JSON.stringify(fixture);
      throw new Error(`unexpected read ${p}`);
    });
  }

  // A stored coin as the previous import left it, with the shared photos already written.
  function stored(year: number, mintMark: string, withPhotos: boolean): Record<string, unknown> {
    return {
      id: `coin-${year}${mintMark}`,
      status: 'approved',
      country: 'USA',
      denomination: 'Cent',
      year,
      mintMark,
      variety: '',
      name: 'Lincoln Wheat Cent',
      obverseImageUrl: withPhotos ? 'https://example.org/1942-obv.jpg' : null,
      obverseImageSource: withPhotos ? 'Bibliothèque nationale de France' : null,
      obverseImageLicense: withPhotos ? 'Public domain' : null,
      reverseImageUrl: withPhotos ? 'https://example.org/1942-rev.jpg' : null,
      reverseImageSource: withPhotos ? 'Bibliothèque nationale de France' : null,
      reverseImageLicense: withPhotos ? 'Public domain' : null,
      obverseImageYear: withPhotos ? 1942 : null,
      obverseImageMintMark: withPhotos ? '' : null,
      reverseImageYear: withPhotos ? 1942 : null,
      reverseImageMintMark: withPhotos ? '' : null,
      combinedObverseHalf: 'left',
      defaultSide: 'obverse',
      isKeyDate: false,
      metal: 'none',
      collectorOnly: false,
    };
  }

  beforeEach(() => {
    jest.spyOn(console, 'log').mockImplementation(() => undefined);
    jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    mockedReadFileSync.mockReset();
  });

  it('creates every coin of the design with the shared photos', async () => {
    serve(file([WHEAT], [{ year: 1909, mintMark: 'S' }, { year: 1942, mintMark: null }, { year: 1958, mintMark: 'D' }]));
    const { prisma, findMany, createMany } = makeMock();
    findMany.mockResolvedValue([]);

    await importFixtureFile(prisma, path, { check: false });

    const rows = (createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
    expect(rows).toHaveLength(3);
    for (const row of rows) {
      expect(row).toMatchObject({
        obverseImageUrl: 'https://example.org/1942-obv.jpg',
        reverseImageUrl: 'https://example.org/1942-rev.jpg',
        obverseImageYear: 1942,
        obverseImageMintMark: '',
        reverseImageYear: 1942,
        reverseImageMintMark: '',
      });
    }
  });

  it('writes nothing on a re-run when the shared photos are already stored', async () => {
    serve(file([WHEAT], [{ year: 1909, mintMark: 'S' }, { year: 1942, mintMark: null }]));
    const { prisma, findMany, createMany, update } = makeMock();
    findMany.mockResolvedValue([stored(1909, 'S', true), stored(1942, '', true)]);

    const result = await importFixtureFile(prisma, path, { check: false });

    expect(result.unchanged).toBe(2);
    expect(createMany).not.toHaveBeenCalled();
    expect(update).not.toHaveBeenCalled();
  });

  it('clears the photo columns of every coin when the design is removed from the fixture', async () => {
    serve(file(undefined, [{ year: 1909, mintMark: 'S' }, { year: 1942, mintMark: null }]));
    const { prisma, findMany, update } = makeMock();
    findMany.mockResolvedValue([stored(1909, 'S', true), stored(1942, '', true)]);

    const result = await importFixtureFile(prisma, path, { check: false });

    expect(result.updated).toBe(2);
    for (const id of ['coin-1909S', 'coin-1942']) {
      expect(update).toHaveBeenCalledWith({
        where: { id },
        data: {
          obverseImageUrl: null,
          obverseImageSource: null,
          obverseImageLicense: null,
          reverseImageUrl: null,
          reverseImageSource: null,
          reverseImageLicense: null,
          obverseImageYear: null,
          obverseImageMintMark: null,
          reverseImageYear: null,
          reverseImageMintMark: null,
        },
      });
    }
  });

  it('clears only the side whose design photo was removed', async () => {
    serve(file([{ ...WHEAT, reverseImage: undefined }], [{ year: 1942, mintMark: null }]));
    const { prisma, findMany, update } = makeMock();
    findMany.mockResolvedValue([stored(1942, '', true)]);

    await importFixtureFile(prisma, path, { check: false });

    expect(update).toHaveBeenCalledWith({
      where: { id: 'coin-1942' },
      data: {
        reverseImageUrl: null,
        reverseImageSource: null,
        reverseImageLicense: null,
        reverseImageYear: null,
        reverseImageMintMark: null,
      },
    });
  });

  it('stops before any database call on a design it cannot apply', async () => {
    serve(file([WHEAT, { ...WHEAT, name: 'Copy' }], [{ year: 1942 }]));
    const { prisma, findMany } = makeMock();

    await expect(importFixtureFile(prisma, path, { check: false })).rejects.toThrow(FixtureImageError);
    expect(findMany).not.toHaveBeenCalled();
  });
});

describe('selectImageUrls with design photos', () => {
  it('selects each shared photo once, however many coins and files share it', () => {
    const coins = Array.from({ length: 50 }, (_, i) => ({ year: 1909 + i }));
    const bronze = file([WHEAT], coins);
    const zinc = { ...file([WHEAT], [{ year: 1950 }]), name: 'Other file' };

    expect(selectImageUrls([bronze, zinc])).toEqual([
      'https://example.org/1942-obv.jpg',
      'https://example.org/1942-rev.jpg',
    ]);
  });

  it("skips a design photo the licence gate drops, and still selects a coin's own photos", () => {
    const design = { ...WHEAT, reverseImage: photo('https://example.org/cc-by.jpg', { year: 1942 }, false) };
    const f = file([design], [{ year: 1910, obverseImage: photo('https://example.org/own.jpg') }]);

    expect(selectImageUrls([f])).toEqual(['https://example.org/1942-obv.jpg', 'https://example.org/own.jpg']);
    expect(designImages(f)).toHaveLength(2);
  });
});
