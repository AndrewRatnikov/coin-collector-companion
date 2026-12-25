/**
 * Tests for: the shared design photos in the US catalog fixtures (pre-1989 designs).
 * Reads checked-in fixtures only. No network, no database.
 *
 * Pins which files carry designs, that every design photo passes the licence gate and records
 * the coin it shows, and which coins end up with photos: every coin of the eleven files except
 * the 1976 Bicentennial quarters, for which no verified photo exists.
 */

import * as fs from 'node:fs';
import * as path from 'node:path';
import { validateDesigns, withDesignPhotos } from '../../../scripts/import-catalog/lib/designs';
import { legacyImageSide, toCoinImageFields, toImageFields } from '../../../scripts/import-catalog/lib/image';
import type { RawFixtureFile } from '../../../scripts/import-catalog/lib/types';

const FIXTURES_DIR = path.resolve(__dirname, '../../../scripts/import-catalog/fixtures');

// File → design names, in file order.
const DESIGN_FILES: Record<string, string[]> = {
  'us-cents-lincoln-wheat.json': ['Lincoln Wheat cent', 'Lincoln Wheat cent, 1943 zinc-coated steel'],
  'us-cents-lincoln-memorial-bronze.json': ['Lincoln Memorial cent'],
  'us-cents-lincoln-memorial-zinc.json': ['Lincoln Memorial cent'],
  'us-dimes-roosevelt-silver.json': ['Roosevelt dime'],
  'us-dimes-roosevelt-clad.json': ['Roosevelt dime'],
  'us-quarters-washington-silver.json': ['Washington quarter, eagle reverse'],
  'us-quarters-washington-clad.json': [
    'Washington quarter, eagle reverse',
    'Washington quarter, 1976 Bicentennial (drummer reverse, 1776-1976 obverse)',
  ],
  'us-dollars-morgan.json': ['Morgan dollar'],
  'us-dollars-peace.json': ['Peace dollar'],
  'us-dollars-eisenhower.json': [
    'Eisenhower dollar, Apollo 11 reverse',
    'Eisenhower dollar, 1976 Bicentennial (Liberty Bell and Moon reverse)',
  ],
  'us-dollars-susan-b-anthony.json': ['Susan B. Anthony dollar'],
};

function load(name: string): RawFixtureFile {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES_DIR, name), 'utf8')) as RawFixtureFile;
}

const ALL_FILES = fs
  .readdirSync(FIXTURES_DIR)
  .filter((name) => name.endsWith('.json'))
  .sort();

describe('US design photos in the fixtures', () => {
  it('only the eleven pre-1989 design files carry designs', () => {
    const withDesigns = ALL_FILES.filter((name) => (load(name).designs ?? []).length > 0);
    expect(withDesigns).toEqual(Object.keys(DESIGN_FILES).sort());
  });

  it.each(Object.entries(DESIGN_FILES))('%s lists its designs and they validate', (name, designs) => {
    const fixture = load(name);
    expect(() => validateDesigns(fixture)).not.toThrow();
    expect((fixture.designs ?? []).map((d) => d.name)).toEqual(designs);
  });

  it('every design photo is a Commons file that passes the licence gate and records the coin it shows', () => {
    for (const name of Object.keys(DESIGN_FILES)) {
      for (const design of load(name).designs ?? []) {
        for (const image of [design.obverseImage, design.reverseImage]) {
          if (!image) continue;
          const label = { file: name, design: design.name, url: image.url };
          expect({ ...label, cleared: toImageFields(image).imageUrl !== null }).toEqual({ ...label, cleared: true });
          expect(image.url).toMatch(/^https:\/\/(thumb|upload)\.wikimedia\.org\/wikipedia\/commons\//);
          expect({ ...label, source: Boolean(image.source?.trim()), license: Boolean(image.license?.trim()) }).toEqual({
            ...label,
            source: true,
            license: true,
          });
          expect(image.shows).toBeDefined();
          const { year } = image.shows!;
          expect({ ...label, inRange: year >= design.years.from && year <= design.years.to }).toEqual({
            ...label,
            inRange: true,
          });
        }
      }
    }
  });

  it('a design shared by two files uses the same pair in both, and no photo is used by two designs', () => {
    const byUrl = new Map<string, Set<string>>();
    const pairByDesign = new Map<string, string>();
    for (const name of Object.keys(DESIGN_FILES)) {
      for (const design of load(name).designs ?? []) {
        const pair = JSON.stringify([design.obverseImage ?? null, design.reverseImage ?? null]);
        if (pairByDesign.has(design.name)) expect(pairByDesign.get(design.name)).toBe(pair);
        pairByDesign.set(design.name, pair);
        for (const image of [design.obverseImage, design.reverseImage]) {
          if (!image) continue;
          byUrl.set(image.url, (byUrl.get(image.url) ?? new Set()).add(design.name));
        }
      }
    }
    for (const [url, names] of byUrl) expect({ url, designs: names.size }).toEqual({ url, designs: 1 });
  });

  it('every coin of the eleven files gets both photos, except the 1976 Bicentennial quarters', () => {
    const withoutPhotos: string[] = [];
    for (const name of Object.keys(DESIGN_FILES)) {
      const fixture = load(name);
      for (const entry of fixture.coins) {
        const fields = toCoinImageFields(withDesignPhotos(fixture, entry, legacyImageSide));
        if (fields.obverseImageUrl === null || fields.reverseImageUrl === null) {
          withoutPhotos.push(`${name} ${entry.year} ${entry.mintMark ?? ''} ${entry.variety ?? ''}`.trim());
        }
      }
    }
    expect(withoutPhotos).toEqual([
      'us-quarters-washington-clad.json 1976  Bicentennial',
      'us-quarters-washington-clad.json 1976 D Bicentennial',
    ]);
  });

  it('the 1943 steel cents get the steel photo and the 1976 Eisenhower dollars the Bicentennial one', () => {
    const wheat = load('us-cents-lincoln-wheat.json');
    for (const entry of wheat.coins.filter((c) => c.year === 1943)) {
      const fields = toCoinImageFields(withDesignPhotos(wheat, entry, legacyImageSide));
      expect({ year: fields.obverseImageYear, mintMark: fields.obverseImageMintMark }).toEqual({ year: 1943, mintMark: 'S' });
    }
    const ike = load('us-dollars-eisenhower.json');
    for (const entry of ike.coins) {
      const fields = toCoinImageFields(withDesignPhotos(ike, entry, legacyImageSide));
      expect({ coin: entry.year, photo: fields.reverseImageYear }).toEqual({
        coin: entry.year,
        photo: entry.year === 1976 ? 1976 : 1977,
      });
    }
  });
});
