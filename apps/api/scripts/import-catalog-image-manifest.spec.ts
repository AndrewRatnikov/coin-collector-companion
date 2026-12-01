import {
  MANIFEST_FILE,
  ManifestFormatError,
  addManifestEntries,
  compareUrls,
  formatManifestEntry,
  loadImageHosting,
  parseImageManifest,
} from '../../../scripts/import-catalog/lib/image-manifest';
import type { ImageManifestEntry } from '../../../scripts/import-catalog/lib/image-manifest';
import { r2ImageUrl, toHostedImageFields, toImageFields } from '../../../scripts/import-catalog/lib/image';
import type { ImageHosting } from '../../../scripts/import-catalog/lib/image';
import type { RawCoinImage } from '../../../scripts/import-catalog/lib/types';

// CONTRACT_GAPs: none
// Pure functions only: no filesystem, no network.

const URL_A = 'https://upload.wikimedia.org/a/Alpha.jpg';
const URL_B = 'https://upload.wikimedia.org/b/Beta.jpg';
const URL_C = 'https://upload.wikimedia.org/c/Gamma.jpg';

function entry(name: string, bytes = 10): ImageManifestEntry {
  return {
    key: `coins/${name}.jpg`,
    sha256: name,
    bytes,
    contentType: 'image/jpeg',
    uploadedAt: '2026-12-01T10:00:00.000Z',
  };
}

function oneLine(e: ImageManifestEntry): string {
  return JSON.stringify(e);
}

describe('MANIFEST_FILE', () => {
  it('is image-manifest.json', () => {
    expect(MANIFEST_FILE).toBe('image-manifest.json');
  });
});

describe('parseImageManifest', () => {
  it('treats null and whitespace as an empty map', () => {
    expect(parseImageManifest(null).size).toBe(0);
    expect(parseImageManifest('').size).toBe(0);
    expect(parseImageManifest('  \n').size).toBe(0);
  });

  it('parses entries into a Map keyed by URL', () => {
    const text = JSON.stringify({ [URL_A]: entry('aa'), [URL_B]: entry('bb', 99) });
    const manifest = parseImageManifest(text);
    expect(manifest.size).toBe(2);
    expect(manifest.get(URL_A)).toEqual(entry('aa'));
    expect(manifest.get(URL_B)?.bytes).toBe(99);
    expect(manifest.get('constructor')).toBeUndefined();
  });

  it('throws ManifestFormatError for a non-object root', () => {
    expect(() => parseImageManifest('[]')).toThrow(ManifestFormatError);
    expect(() => parseImageManifest('"x"')).toThrow(ManifestFormatError);
  });

  it('throws ManifestFormatError when an entry has the wrong shape', () => {
    expect(() => parseImageManifest(JSON.stringify({ [URL_A]: { key: 'k' } }))).toThrow(
      ManifestFormatError,
    );
    expect(() =>
      parseImageManifest(JSON.stringify({ [URL_A]: { ...entry('aa'), bytes: '10' } })),
    ).toThrow(ManifestFormatError);
    expect(() => parseImageManifest(JSON.stringify({ [URL_A]: 'nope' }))).toThrow(ManifestFormatError);
  });
});

describe('compareUrls', () => {
  it('orders by UTF-16 code unit, not locale', () => {
    expect(compareUrls('B', 'a')).toBeLessThan(0);
    expect(compareUrls('a', 'B')).toBeGreaterThan(0);
    expect(compareUrls('a', 'a')).toBe(0);
    expect(['b', 'A', 'a', 'B'].sort(compareUrls)).toEqual(['A', 'B', 'a', 'b']);
  });
});

describe('formatManifestEntry', () => {
  it('writes keys in the fixed order with two-space steps and prefixes later lines with the indent', () => {
    const text = formatManifestEntry(entry('aa', 5), '  ');
    expect(text).toBe(
      [
        '{',
        '    "key": "coins/aa.jpg",',
        '    "sha256": "aa",',
        '    "bytes": 5,',
        '    "contentType": "image/jpeg",',
        '    "uploadedAt": "2026-12-01T10:00:00.000Z"',
        '  }',
      ].join('\n'),
    );
  });

  it('uses the indent it is given', () => {
    const text = formatManifestEntry(entry('aa'), '');
    expect(text.split('\n')[1]).toBe('  "key": "coins/aa.jpg",');
    expect(text.split('\n').pop()).toBe('}');
  });
});

describe('addManifestEntries', () => {
  it('builds the canonical file from null, sorted by URL', () => {
    const text = addManifestEntries(
      null,
      new Map([
        [URL_B, entry('bb', 2)],
        [URL_A, entry('aa', 1)],
      ]),
    );
    expect(text).toBe(
      [
        '{',
        `  "${URL_A}": {`,
        '    "key": "coins/aa.jpg",',
        '    "sha256": "aa",',
        '    "bytes": 1,',
        '    "contentType": "image/jpeg",',
        '    "uploadedAt": "2026-12-01T10:00:00.000Z"',
        '  },',
        `  "${URL_B}": {`,
        '    "key": "coins/bb.jpg",',
        '    "sha256": "bb",',
        '    "bytes": 2,',
        '    "contentType": "image/jpeg",',
        '    "uploadedAt": "2026-12-01T10:00:00.000Z"',
        '  }',
        '}',
        '',
      ].join('\n'),
    );
  });

  it('writes {} for no entries and builds from whitespace-only text', () => {
    expect(addManifestEntries(null, new Map())).toBe('{}\n');
    expect(addManifestEntries('  \n', new Map([[URL_A, entry('aa')]]))).toBe(
      addManifestEntries(null, new Map([[URL_A, entry('aa')]])),
    );
  });

  it('gives the canonical one-entry file for an empty object', () => {
    expect(addManifestEntries('{}\n', new Map([[URL_A, entry('aa')]]))).toBe(
      addManifestEntries(null, new Map([[URL_A, entry('aa')]])),
    );
  });

  it('inserts between two existing entries and keeps an oddly spaced line byte-identical', () => {
    const odd = `  "${URL_A}":   ${oneLine(entry('aa'))},`;
    const other = `  "${URL_C}": ${oneLine(entry('cc'))}`;
    const before = `{\n${odd}\n${other}\n}\n`;

    const after = addManifestEntries(before, new Map([[URL_B, entry('bb')]]));

    expect(after).toContain(odd);
    expect(after).toContain(other);
    expect(Object.keys(JSON.parse(after) as object)).toEqual([URL_A, URL_B, URL_C]);
    expect((JSON.parse(after) as Record<string, ImageManifestEntry>)[URL_B]).toEqual(entry('bb'));
    expect(after.endsWith('}\n')).toBe(true);
    expect(after.endsWith('\n\n')).toBe(false);
  });

  it('inserts before the first and after the last existing member', () => {
    const before = `{\n  "${URL_B}": ${oneLine(entry('bb'))}\n}\n`;

    const withFirst = addManifestEntries(before, new Map([[URL_A, entry('aa')]]));
    expect(Object.keys(JSON.parse(withFirst) as object)).toEqual([URL_A, URL_B]);
    expect(withFirst).toContain(`  "${URL_B}": ${oneLine(entry('bb'))}`);

    const withLast = addManifestEntries(before, new Map([[URL_C, entry('cc')]]));
    expect(Object.keys(JSON.parse(withLast) as object)).toEqual([URL_B, URL_C]);
    expect(withLast).toContain(`  "${URL_B}": ${oneLine(entry('bb'))}`);
    expect(withLast.endsWith('}\n')).toBe(true);
  });

  it('leaves the text unchanged when the URL is already a member', () => {
    const before = `{\n  "${URL_A}":   ${oneLine(entry('aa'))}\n}\n`;

    const after = addManifestEntries(before, new Map([[URL_A, entry('zz', 999)]]));

    expect(after).toBe(before);
  });

  it('never changes existing entries when adding several', () => {
    const before = addManifestEntries(null, new Map([[URL_B, entry('bb')]]));

    const after = addManifestEntries(
      before,
      new Map([
        [URL_C, entry('cc')],
        [URL_A, entry('aa')],
      ]),
    );

    const parsed = JSON.parse(after) as Record<string, ImageManifestEntry>;
    expect(Object.keys(parsed)).toEqual([URL_A, URL_B, URL_C]);
    expect(parsed[URL_B]).toEqual(entry('bb'));
  });

  it('throws ManifestFormatError when the root is not an object', () => {
    expect(() => addManifestEntries('[]\n', new Map([[URL_A, entry('aa')]]))).toThrow(
      ManifestFormatError,
    );
  });
});

describe('loadImageHosting', () => {
  const text = JSON.stringify({ [URL_A]: entry('aa') });

  it('is undefined when the base URL is unset or blank', () => {
    expect(loadImageHosting(undefined, text)).toBeUndefined();
    expect(loadImageHosting('  ', text)).toBeUndefined();
    expect(loadImageHosting('', text)).toBeUndefined();
  });

  it('returns the trimmed base URL and the parsed manifest otherwise', () => {
    const hosting = loadImageHosting('  https://img.example.com/ ', text);
    expect(hosting?.baseUrl).toBe('https://img.example.com/');
    expect(hosting?.manifest.get(URL_A)).toEqual(entry('aa'));
  });

  it('uses an empty manifest when there is no manifest text', () => {
    expect(loadImageHosting('https://img.example.com', null)?.manifest.size).toBe(0);
  });
});

describe('r2ImageUrl', () => {
  it('joins base and key with a single slash', () => {
    expect(r2ImageUrl('https://img.example.com/', 'coins/ab.jpg')).toBe(
      'https://img.example.com/coins/ab.jpg',
    );
    expect(r2ImageUrl('https://img.example.com', 'coins/ab.jpg')).toBe(
      'https://img.example.com/coins/ab.jpg',
    );
    expect(r2ImageUrl('https://other.example.org///', 'coins/zz.png')).toBe(
      'https://other.example.org/coins/zz.png',
    );
  });
});

describe('toHostedImageFields', () => {
  const pd: RawCoinImage = {
    url: URL_A,
    source: 'Commons: Alpha.jpg by Someone',
    license: 'Public domain',
    copyrighted: false,
  };
  const ccBy: RawCoinImage = {
    url: URL_B,
    source: 'Commons: Beta.jpg',
    license: 'CC BY 4.0',
    copyrighted: true,
    attributionRequired: true,
  };
  const hosting: ImageHosting = {
    baseUrl: 'https://img.example.com/',
    manifest: new Map([
      [URL_A, entry('aa')],
      [URL_B, entry('bb')],
    ]),
  };

  it('uses the R2 URL for a cleared image in the manifest, keeping source and license', () => {
    const fields = toHostedImageFields(pd, hosting);
    expect(fields.imageUrl).toBe('https://img.example.com/coins/aa.jpg');
    expect(fields.imageSource).toBe(toImageFields(pd).imageSource);
    expect(fields.imageLicense).toBe(toImageFields(pd).imageLicense);
    expect(fields.imageSource).toBe('Commons: Alpha.jpg by Someone');
  });

  it('picks the key of the matching manifest entry', () => {
    const other: RawCoinImage = { ...pd, url: URL_C };
    const both: ImageHosting = {
      baseUrl: 'https://img.example.com',
      manifest: new Map([
        [URL_A, entry('aa')],
        [URL_C, entry('cc')],
      ]),
    };
    expect(toHostedImageFields(pd, both).imageUrl).toBe('https://img.example.com/coins/aa.jpg');
    expect(toHostedImageFields(other, both).imageUrl).toBe('https://img.example.com/coins/cc.jpg');
  });

  it('keeps the fixture URL when the image is not in the manifest', () => {
    const empty: ImageHosting = { baseUrl: 'https://img.example.com', manifest: new Map() };
    expect(toHostedImageFields(pd, empty)).toEqual(toImageFields(pd));
    expect(toHostedImageFields(pd, empty).imageUrl).toBe(URL_A);
  });

  it('keeps the fixture URL when there is no hosting', () => {
    expect(toHostedImageFields(pd)).toEqual(toImageFields(pd));
    expect(toHostedImageFields(pd, undefined).imageUrl).toBe(URL_A);
  });

  it('gives all nulls for a CC BY image even when its URL is in the manifest', () => {
    expect(toHostedImageFields(ccBy, hosting)).toEqual({
      imageUrl: null,
      imageSource: null,
      imageLicense: null,
    });
  });

  it('gives all nulls for no image', () => {
    expect(toHostedImageFields(null, hosting)).toEqual({
      imageUrl: null,
      imageSource: null,
      imageLicense: null,
    });
    expect(toHostedImageFields(undefined, hosting).imageUrl).toBeNull();
  });
});
