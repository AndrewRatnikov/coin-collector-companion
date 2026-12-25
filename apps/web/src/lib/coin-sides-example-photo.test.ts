/**
 * Tests for: getExamplePhoto and formatExamplePhotoCoin (coin-sides.ts, R7). A side's photo is
 * an example photo when the catalog records that it shows another year or mint mark of the
 * same design (the shared design photos of the catalog import).
 */

import { describe, expect, it } from 'vitest';
import { NO_COIN_PHOTOS, type CatalogCoin } from '@coin-collector/shared';
import { formatExamplePhotoCoin, getExamplePhoto } from '@/lib/coin-sides';

function makeCoin(over: Partial<CatalogCoin> = {}): CatalogCoin {
  return {
    id: 'coin-1',
    country: 'USA',
    denomination: 'Dollar',
    year: 1921,
    mintMark: 'D',
    variety: 'Morgan',
    name: 'Morgan Dollar',
    ...NO_COIN_PHOTOS,
    diameterMm: null,
    weightG: null,
    thicknessMm: null,
    material: null,
    mintage: null,
    isKeyDate: false,
    status: 'approved',
    submittedAt: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
    ...over,
  };
}

const SHARED = {
  obverseImageUrl: 'https://example.com/1880s-obv.png',
  obverseImageSource: 'Brandon Grossardt',
  obverseImageLicense: 'Public domain',
  reverseImageUrl: 'https://example.com/1880s-rev.png',
  reverseImageSource: 'Brandon Grossardt',
  reverseImageLicense: 'Public domain',
  obverseImageYear: 1880,
  obverseImageMintMark: 'S',
  reverseImageYear: 1880,
  reverseImageMintMark: 'S',
};

describe('getExamplePhoto', () => {
  it('names the coin a shared photo shows when it is another year', () => {
    const coin = makeCoin(SHARED);
    expect(getExamplePhoto(coin, 'obverse')).toEqual({ year: 1880, mintMark: 'S' });
    expect(getExamplePhoto(coin, 'reverse')).toEqual({ year: 1880, mintMark: 'S' });
  });

  it('names it when only the mint mark differs, including a photo without a mint mark', () => {
    expect(getExamplePhoto(makeCoin({ ...SHARED, year: 1880, mintMark: 'O' }), 'obverse')).toEqual({ year: 1880, mintMark: 'S' });
    expect(
      getExamplePhoto(makeCoin({ ...SHARED, year: 1880, mintMark: 'S', obverseImageMintMark: '' }), 'obverse'),
    ).toEqual({ year: 1880, mintMark: '' });
  });

  it('is null when the photo shows this very coin', () => {
    expect(getExamplePhoto(makeCoin({ ...SHARED, year: 1880, mintMark: 'S' }), 'obverse')).toBeNull();
    expect(
      getExamplePhoto(makeCoin({ ...SHARED, year: 1880, mintMark: '', obverseImageMintMark: '' }), 'obverse'),
    ).toBeNull();
  });

  it("is null for a coin's own photo (nothing recorded) and for an API without the fields", () => {
    expect(getExamplePhoto(makeCoin({ ...SHARED, obverseImageYear: null, obverseImageMintMark: null }), 'obverse')).toBeNull();
    const { obverseImageYear: _y, obverseImageMintMark: _m, ...older } = SHARED;
    void _y;
    void _m;
    expect(getExamplePhoto(makeCoin(older), 'obverse')).toBeNull();
  });

  it('is null for a side without its own photo, even if a year is left over', () => {
    expect(getExamplePhoto(makeCoin({ ...SHARED, reverseImageUrl: null }), 'reverse')).toBeNull();
    expect(getExamplePhoto(makeCoin({ ...SHARED, reverseImageUrl: '  ' }), 'reverse')).toBeNull();
  });

  it('reads each side on its own', () => {
    const coin = makeCoin({ ...SHARED, year: 1880, mintMark: 'S', reverseImageYear: 1881 });
    expect(getExamplePhoto(coin, 'obverse')).toBeNull();
    expect(getExamplePhoto(coin, 'reverse')).toEqual({ year: 1881, mintMark: 'S' });
  });
});

describe('formatExamplePhotoCoin', () => {
  it('writes the year, the mint mark after a dash when there is one, and the coin name', () => {
    expect(formatExamplePhotoCoin({ name: 'Morgan Dollar' }, { year: 1921, mintMark: '' })).toBe('1921 Morgan Dollar');
    expect(formatExamplePhotoCoin({ name: 'Morgan Dollar' }, { year: 1880, mintMark: 'S' })).toBe('1880-S Morgan Dollar');
    expect(formatExamplePhotoCoin({ name: '  ' }, { year: 1880, mintMark: 'S' })).toBe('1880-S');
  });
});
