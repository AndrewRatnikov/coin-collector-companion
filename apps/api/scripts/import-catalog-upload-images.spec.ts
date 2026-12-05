import { createHash } from 'node:crypto';

import type { FetchLike, FetchResponseLike } from '../../../scripts/import-catalog/lib/generate';
import { UsageError, buildUserAgent } from '../../../scripts/import-catalog/lib/generate';
import type { ImageManifestEntry } from '../../../scripts/import-catalog/lib/image-manifest';
import { MANIFEST_FILE } from '../../../scripts/import-catalog/lib/image-manifest';
import type { RawFixtureFile } from '../../../scripts/import-catalog/lib/types';
import {
  CACHE_CONTROL,
  R2_ENV_VARS,
  UPLOAD_IMAGES_USAGE,
  createImageDownloader,
  extensionForContentType,
  formatUploadSummary,
  imageKey,
  isNotFoundError,
  parseUploadImagesArgs,
  r2ClientConfig,
  r2Endpoint,
  readR2Config,
  runUploadImages,
  selectImageUrls,
  sha256Hex,
} from '../../../scripts/import-catalog/lib/upload-images';
import type {
  ObjectStore,
  R2Config,
  UploadImagesDeps,
} from '../../../scripts/import-catalog/lib/upload-images';

// CONTRACT_GAPs: none
// No real network, R2, filesystem or timer: the store, fetch and files are in-memory fakes.

const ENV: Record<string, string> = {
  R2_ACCOUNT_ID: 'acct123',
  R2_ACCESS_KEY_ID: 'AKIAEXAMPLE',
  R2_SECRET_ACCESS_KEY: 'secret-value',
  R2_BUCKET: 'coin-images',
  R2_PUBLIC_BASE_URL: 'https://img.example.com/',
};

const PD_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/a/Pd1.jpg/500px-Pd1.jpg';
const PD_URL_2 = 'https://upload.wikimedia.org/wikipedia/commons/thumb/b/Pd2.png/500px-Pd2.png';
const CC_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/c/CcBy.jpg/500px-CcBy.jpg';
const BAD_URL = 'https://upload.wikimedia.org/wikipedia/commons/thumb/d/Gone.jpg/500px-Gone.jpg';
const NOW = new Date('2026-12-01T12:34:56.000Z');

const MANIFEST_PATH = `/base/${MANIFEST_FILE}`;

function pdCoin(year: number, url: string): RawFixtureFile['coins'][number] {
  return {
    year,
    image: { url, source: `Commons ${year}`, license: 'Public domain', copyrighted: false },
  };
}

function ccCoin(year: number, url: string): RawFixtureFile['coins'][number] {
  return {
    year,
    image: {
      url,
      source: 'Commons CC',
      license: 'CC BY 4.0',
      copyrighted: true,
      attributionRequired: true,
    },
  };
}

function fixtureFile(coins: RawFixtureFile['coins']): RawFixtureFile {
  return { country: 'USA', denomination: 'Cent', name: 'Lincoln Cent', coins };
}

interface Remote {
  status?: number;
  bytes?: number[];
  contentType?: string | null;
}

class FakeStore implements ObjectStore {
  readonly keys = new Set<string>();
  readonly puts: { key: string; body: Uint8Array; contentType: string; cacheControl: string }[] = [];
  readonly existsCalls: string[] = [];
  failPut = false;

  async exists(key: string): Promise<boolean> {
    this.existsCalls.push(key);
    return this.keys.has(key);
  }

  async put(object: {
    key: string;
    body: Uint8Array;
    contentType: string;
    cacheControl: string;
  }): Promise<void> {
    if (this.failPut) throw new Error('R2 down');
    this.puts.push(object);
    this.keys.add(object.key);
  }
}

interface Harness {
  deps: UploadImagesDeps;
  store: FakeStore;
  files: Map<string, string>;
  fetchedUrls: string[];
  maxInFlight: () => number;
  createStore: jest.Mock<ObjectStore, [R2Config]>;
  fetch: jest.Mock<ReturnType<FetchLike>, Parameters<FetchLike>>;
  sleep: jest.Mock<Promise<void>, [number]>;
  readFile: jest.Mock<string, [string]>;
  writeFile: jest.Mock<void, [string, string]>;
  logs: string[];
  errors: string[];
}

function harness(opts: {
  fixtures?: Record<string, RawFixtureFile | string>;
  remote?: Record<string, Remote>;
  env?: Record<string, string | undefined>;
  manifest?: string;
  store?: FakeStore;
}): Harness {
  const files = new Map<string, string>();
  for (const [name, content] of Object.entries(opts.fixtures ?? {})) {
    files.set(
      `/base/fixtures/${name}`,
      typeof content === 'string' ? content : JSON.stringify(content),
    );
  }
  files.set('/base/fixtures/README.md', '# not a fixture');
  if (opts.manifest !== undefined) files.set(MANIFEST_PATH, opts.manifest);

  const store = opts.store ?? new FakeStore();
  const fetchedUrls: string[] = [];
  let inFlight = 0;
  let peak = 0;
  const remote = opts.remote ?? {};

  const fetch = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(async (url, init) => {
    expect(init.headers['User-Agent']).toBe(buildUserAgent('me@example.org'));
    fetchedUrls.push(url);
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise<void>((resolve) => setImmediate(resolve));
    inFlight -= 1;
    const r = remote[url] ?? { status: 404 };
    const status = r.status ?? 200;
    const buffer = new Uint8Array(r.bytes ?? [1, 2, 3]).buffer;
    const contentType = r.contentType === undefined ? 'image/jpeg' : r.contentType;
    const response: FetchResponseLike = {
      ok: status >= 200 && status < 300,
      status,
      statusText: status === 200 ? 'OK' : 'Not Found',
      text: async () => '',
      arrayBuffer: async () => buffer,
      headers: {
        get: (name: string) => (name.toLowerCase() === 'content-type' ? contentType : null),
      },
    };
    return response;
  });
  const sleep = jest.fn<Promise<void>, [number]>(async () => {});
  const createStore = jest.fn<ObjectStore, [R2Config]>(() => store);
  const readFile = jest.fn<string, [string]>((path) => {
    const content = files.get(path);
    if (content === undefined) throw new Error(`ENOENT ${path}`);
    return content;
  });
  const writeFile = jest.fn<void, [string, string]>((path, contents) => {
    files.set(path, contents);
  });
  const logs: string[] = [];
  const errors: string[] = [];

  const deps: UploadImagesDeps = {
    env: opts.env ?? ENV,
    baseDir: '/base',
    fetch,
    sleep,
    contact: 'me@example.org',
    createStore,
    listDir: (path) => {
      const prefix = `${path}/`;
      return [...files.keys()]
        .filter((p) => p.startsWith(prefix) && !p.slice(prefix.length).includes('/'))
        .map((p) => p.slice(prefix.length));
    },
    fileExists: (path) => files.has(path),
    readFile,
    writeFile,
    now: () => NOW,
    log: (line) => logs.push(line),
    error: (line) => errors.push(line),
  };

  return {
    deps,
    store,
    files,
    fetchedUrls,
    maxInFlight: () => peak,
    createStore,
    fetch,
    sleep,
    readFile,
    writeFile,
    logs,
    errors,
  };
}

function manifestOf(h: Harness): Record<string, ImageManifestEntry> {
  return JSON.parse(h.files.get(MANIFEST_PATH) ?? '{}') as Record<string, ImageManifestEntry>;
}

describe('pure helpers', () => {
  it('lists the five R2 env vars in order', () => {
    expect(R2_ENV_VARS).toEqual([
      'R2_ACCOUNT_ID',
      'R2_ACCESS_KEY_ID',
      'R2_SECRET_ACCESS_KEY',
      'R2_BUCKET',
      'R2_PUBLIC_BASE_URL',
    ]);
  });

  it('CACHE_CONTROL is the one-year immutable value', () => {
    expect(CACHE_CONTROL).toBe('public, max-age=31536000, immutable');
  });

  it('usage text starts as documented', () => {
    expect(UPLOAD_IMAGES_USAGE.startsWith('Usage: pnpm run upload-images [-- fixtures/<file>.json ...]')).toBe(
      true,
    );
  });

  it('r2Endpoint and r2ClientConfig use the account id and region auto', () => {
    expect(r2Endpoint('abc')).toBe('https://abc.r2.cloudflarestorage.com');
    expect(r2Endpoint('xyz')).toBe('https://xyz.r2.cloudflarestorage.com');
    const config: R2Config = {
      accountId: 'abc',
      accessKeyId: 'id',
      secretAccessKey: 'sec',
      bucket: 'b',
      publicBaseUrl: 'https://img.example.com',
    };
    expect(r2ClientConfig(config)).toEqual({
      region: 'auto',
      endpoint: 'https://abc.r2.cloudflarestorage.com',
      credentials: { accessKeyId: 'id', secretAccessKey: 'sec' },
    });
  });

  it('readR2Config returns trimmed config when everything is set', () => {
    const result = readR2Config({ ...ENV, R2_BUCKET: '  coin-images  ' });
    expect(result).toEqual({
      config: {
        accountId: 'acct123',
        accessKeyId: 'AKIAEXAMPLE',
        secretAccessKey: 'secret-value',
        bucket: 'coin-images',
        publicBaseUrl: 'https://img.example.com/',
      },
    });
  });

  it('readR2Config lists unset and blank vars in R2_ENV_VARS order', () => {
    const result = readR2Config({ ...ENV, R2_BUCKET: undefined, R2_ACCOUNT_ID: '  ' });
    expect(result).toEqual({ missing: ['R2_ACCOUNT_ID', 'R2_BUCKET'] });
    expect(readR2Config({})).toEqual({ missing: [...R2_ENV_VARS] });
  });

  it('extensionForContentType maps supported types and rejects the rest', () => {
    expect(extensionForContentType('image/jpeg')).toBe('jpg');
    expect(extensionForContentType('image/png')).toBe('png');
    expect(extensionForContentType('image/gif')).toBe('gif');
    expect(extensionForContentType('image/webp')).toBe('webp');
    expect(extensionForContentType('image/svg+xml; charset=utf-8')).toBe('svg');
    expect(extensionForContentType(' IMAGE/PNG ')).toBe('png');
    expect(extensionForContentType('text/html')).toBeNull();
    expect(extensionForContentType(null)).toBeNull();
  });

  it('sha256Hex matches node:crypto and differs for different bytes', () => {
    const a = new Uint8Array([1, 2, 3]);
    const b = new Uint8Array([1, 2, 4]);
    expect(sha256Hex(a)).toBe(createHash('sha256').update(a).digest('hex'));
    expect(sha256Hex(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(sha256Hex(a)).not.toBe(sha256Hex(b));
  });

  it('imageKey builds coins/<sha>.<ext>', () => {
    expect(imageKey('abc', 'jpg')).toBe('coins/abc.jpg');
    expect(imageKey('def', 'png')).toBe('coins/def.png');
  });

  it('selectImageUrls applies the gate, de-duplicates and keeps first-seen order', () => {
    const urls = selectImageUrls([
      fixtureFile([pdCoin(1909, PD_URL_2), ccCoin(1910, CC_URL), { year: 1911 }]),
      fixtureFile([pdCoin(1912, PD_URL), pdCoin(1913, PD_URL_2)]),
    ]);
    expect(urls).toEqual([PD_URL_2, PD_URL]);
  });

  it('selectImageUrls also takes the obverse, reverse and combined photos, through the gate', () => {
    const cleared = (url: string) => ({ url, copyrighted: false });
    const urls = selectImageUrls([
      fixtureFile([
        {
          year: 1909,
          obverseImage: cleared(PD_URL),
          reverseImage: { url: CC_URL, copyrighted: true, attributionRequired: true },
        },
        { year: 1910, combinedImage: cleared(PD_URL_2) },
      ]),
    ]);
    expect(urls).toEqual([PD_URL, PD_URL_2]);
  });

  it('isNotFoundError recognises not-found shapes only', () => {
    expect(isNotFoundError({ name: 'NotFound' })).toBe(true);
    expect(isNotFoundError({ name: 'NoSuchKey' })).toBe(true);
    expect(isNotFoundError({ $metadata: { httpStatusCode: 404 } })).toBe(true);
    expect(isNotFoundError({ $metadata: { httpStatusCode: 500 } })).toBe(false);
    expect(isNotFoundError(new Error('x'))).toBe(false);
    expect(isNotFoundError(null)).toBe(false);
  });

  it('formatUploadSummary is exact', () => {
    expect(formatUploadSummary({ uploaded: 3, alreadyPresent: 2, failed: 1 })).toBe(
      'Images: 3 uploaded, 2 already present, 1 failed',
    );
    expect(formatUploadSummary({ uploaded: 0, alreadyPresent: 0, failed: 0 })).toBe(
      'Images: 0 uploaded, 0 already present, 0 failed',
    );
  });

  it('parseUploadImagesArgs ignores a bare --, keeps json files, rejects options and other files', () => {
    expect(parseUploadImagesArgs(['--', 'fixtures/a.json'])).toEqual({ files: ['fixtures/a.json'] });
    expect(parseUploadImagesArgs([])).toEqual({ files: [] });
    expect(parseUploadImagesArgs(['b.json', 'a.json']).files).toEqual(['b.json', 'a.json']);
    expect(() => parseUploadImagesArgs(['--force'])).toThrow(UsageError);
    expect(() => parseUploadImagesArgs(['notes.txt'])).toThrow(UsageError);
  });

  it('createImageDownloader fetches bytes with the user agent', async () => {
    const fetchFn = jest.fn<ReturnType<FetchLike>, Parameters<FetchLike>>(async () => ({
      ok: true,
      status: 200,
      statusText: 'OK',
      text: async () => '',
      arrayBuffer: async () => new Uint8Array([7, 7]).buffer,
      headers: { get: () => 'image/png' },
    }));
    const sleep = jest.fn<Promise<void>, [number]>(async () => {});

    const body = await createImageDownloader(fetchFn, sleep, 'UA/1')(PD_URL);

    expect(Array.from(body.bytes)).toEqual([7, 7]);
    expect(body.contentType).toBe('image/png');
    expect(fetchFn).toHaveBeenCalledWith(PD_URL, { headers: { 'User-Agent': 'UA/1' } });
    expect(sleep).toHaveBeenCalled();
  });
});

describe('runUploadImages', () => {
  it('uploads a PD image and never fetches a CC BY one', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL), ccCoin(1910, CC_URL)]) },
      remote: { [PD_URL]: { bytes: [1, 2, 3, 4] } },
    });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(h.fetchedUrls).toEqual([PD_URL]);
    expect(h.fetchedUrls).not.toContain(CC_URL);
    expect(h.logs).toContain('Images: 1 uploaded, 0 already present, 0 failed');
    expect(Object.keys(manifestOf(h))).toEqual([PD_URL]);
  });

  it('puts under coins/<sha256>.<ext> with Content-Type and Cache-Control', async () => {
    const bytes = [10, 20, 30, 40, 50];
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL_2)]) },
      remote: {
        [PD_URL]: { bytes, contentType: 'image/jpeg' },
        [PD_URL_2]: { bytes: [9, 9], contentType: 'image/svg+xml; charset=utf-8' },
      },
    });

    await runUploadImages([], h.deps);

    const sha = sha256Hex(new Uint8Array(bytes));
    expect(h.store.puts).toHaveLength(2);
    const first = h.store.puts[0];
    expect(first.key).toBe(`coins/${sha}.jpg`);
    expect(first.contentType).toBe('image/jpeg');
    expect(first.cacheControl).toBe(CACHE_CONTROL);
    expect(Array.from(first.body)).toEqual(bytes);
    const second = h.store.puts[1];
    expect(second.key).toBe(`coins/${sha256Hex(new Uint8Array([9, 9]))}.svg`);
    expect(second.contentType).toBe('image/svg+xml');
    const manifest = manifestOf(h);
    expect(manifest[PD_URL]).toEqual({
      key: `coins/${sha}.jpg`,
      sha256: sha,
      bytes: 5,
      contentType: 'image/jpeg',
      uploadedAt: NOW.toISOString(),
    });
  });

  it('builds the store from the parsed config', async () => {
    const h = harness({ fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) } });
    await runUploadImages([], h.deps);
    expect(h.createStore).toHaveBeenCalledTimes(1);
    expect(h.createStore.mock.calls[0][0].bucket).toBe('coin-images');
  });

  it('skips the put when the key exists but still records the manifest entry', async () => {
    const bytes = [5, 5, 5];
    const store = new FakeStore();
    store.keys.add(`coins/${sha256Hex(new Uint8Array(bytes))}.jpg`);
    const h = harness({
      store,
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) },
      remote: { [PD_URL]: { bytes } },
    });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(store.puts).toHaveLength(0);
    expect(h.logs).toContain('Images: 0 uploaded, 1 already present, 0 failed');
    expect(manifestOf(h)[PD_URL].uploadedAt).toBe(NOW.toISOString());
  });

  it('skips a URL already in the manifest: no fetch, no exists, manifest untouched', async () => {
    const existing: ImageManifestEntry = {
      key: 'coins/old.jpg',
      sha256: 'old',
      bytes: 1,
      contentType: 'image/jpeg',
      uploadedAt: '2026-01-01T00:00:00.000Z',
    };
    const line = `  "${PD_URL}":   ${JSON.stringify(existing)}`;
    const h = harness({
      manifest: `{\n${line}\n}\n`,
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) },
    });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(h.fetch).not.toHaveBeenCalled();
    expect(h.store.existsCalls).toEqual([]);
    expect(h.store.puts).toEqual([]);
    expect(h.logs).toContain('Images: 0 uploaded, 1 already present, 0 failed');
    expect(h.files.get(MANIFEST_PATH)).toBe(`{\n${line}\n}\n`);
  });

  it('a second run uploads nothing new', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL_2)]) },
      remote: { [PD_URL]: { bytes: [1] }, [PD_URL_2]: { bytes: [2], contentType: 'image/png' } },
    });

    await runUploadImages([], h.deps);
    expect(h.store.puts).toHaveLength(2);
    h.fetch.mockClear();
    h.logs.length = 0;

    await runUploadImages([], h.deps);

    expect(h.store.puts).toHaveLength(2);
    expect(h.fetch).not.toHaveBeenCalled();
    expect(h.logs).toContain('Images: 0 uploaded, 2 already present, 0 failed');
  });

  it('fetches a URL once even when it appears in two coins and two fixtures', async () => {
    const h = harness({
      fixtures: {
        'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL)]),
        'b.json': fixtureFile([pdCoin(1911, PD_URL)]),
      },
      remote: { [PD_URL]: { bytes: [1, 1] } },
    });

    await runUploadImages([], h.deps);

    expect(h.fetchedUrls).toEqual([PD_URL]);
    expect(h.logs).toContain('Images: 1 uploaded, 0 already present, 0 failed');
  });

  it('uploads identical bytes once and shares the key between two manifest entries', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL_2)]) },
      remote: { [PD_URL]: { bytes: [4, 2] }, [PD_URL_2]: { bytes: [4, 2] } },
    });

    await runUploadImages([], h.deps);

    expect(h.store.puts).toHaveLength(1);
    expect(h.logs).toContain('Images: 1 uploaded, 1 already present, 0 failed');
    const manifest = manifestOf(h);
    expect(Object.keys(manifest)).toHaveLength(2);
    expect(manifest[PD_URL].key).toBe(manifest[PD_URL_2].key);
  });

  it('writes the manifest after each image, sorted, keeping unrelated lines', async () => {
    const other: ImageManifestEntry = {
      key: 'coins/zz.jpg',
      sha256: 'zz',
      bytes: 1,
      contentType: 'image/jpeg',
      uploadedAt: '2026-01-01T00:00:00.000Z',
    };
    const unrelated = `  "https://upload.wikimedia.org/zzz/Last.jpg":    ${JSON.stringify(other)}`;
    const h = harness({
      manifest: `{\n${unrelated}\n}\n`,
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL_2), pdCoin(1910, PD_URL)]) },
      remote: { [PD_URL]: { bytes: [1] }, [PD_URL_2]: { bytes: [2], contentType: 'image/png' } },
    });

    await runUploadImages([], h.deps);

    expect(h.writeFile).toHaveBeenCalledTimes(2);
    for (const call of h.writeFile.mock.calls) expect(call[0]).toBe(MANIFEST_PATH);
    const finalText = h.files.get(MANIFEST_PATH) ?? '';
    expect(finalText).toContain(unrelated);
    expect(Object.keys(manifestOf(h))).toEqual(
      [PD_URL, PD_URL_2, 'https://upload.wikimedia.org/zzz/Last.jpg'].sort(),
    );
    expect(finalText.endsWith('}\n')).toBe(true);
  });

  it('processes images strictly one at a time', async () => {
    const h = harness({
      fixtures: {
        'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL_2), pdCoin(1911, BAD_URL)]),
      },
      remote: { [PD_URL]: {}, [PD_URL_2]: {}, [BAD_URL]: {} },
    });

    await runUploadImages([], h.deps);

    expect(h.fetchedUrls).toHaveLength(3);
    expect(h.maxInFlight()).toBe(1);
  });

  it('reports a 404 image, fetches it once, writes no entry, and uploads the rest', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, BAD_URL), pdCoin(1910, PD_URL)]) },
      remote: { [BAD_URL]: { status: 404 }, [PD_URL]: { bytes: [8] } },
    });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(h.errors.some((l) => l.startsWith(`failed: ${BAD_URL}: `))).toBe(true);
    expect(h.fetchedUrls.filter((u) => u === BAD_URL)).toHaveLength(1);
    expect(h.logs).toContain('Images: 1 uploaded, 0 already present, 1 failed');
    expect(Object.keys(manifestOf(h))).toEqual([PD_URL]);
  });

  it('counts a failing put as failed and continues with the next image', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL), pdCoin(1910, PD_URL_2)]) },
      remote: { [PD_URL]: { bytes: [1] }, [PD_URL_2]: { bytes: [2], contentType: 'image/png' } },
    });
    h.store.failPut = true;

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(h.fetchedUrls).toEqual([PD_URL, PD_URL_2]);
    expect(h.logs).toContain('Images: 0 uploaded, 0 already present, 2 failed');
    expect(h.errors.filter((l) => l.startsWith('failed: '))).toHaveLength(2);
    expect(h.errors.join('\n')).toContain('R2 down');
    expect(h.writeFile).not.toHaveBeenCalled();
  });

  it('fails an unsupported content type without uploading it', async () => {
    const h = harness({
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) },
      remote: { [PD_URL]: { bytes: [1], contentType: 'text/html' } },
    });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(0);
    expect(h.store.puts).toEqual([]);
    expect(h.logs).toContain('Images: 0 uploaded, 0 already present, 1 failed');
    expect(h.errors.some((l) => l.startsWith(`failed: ${PD_URL}: `))).toBe(true);
  });

  it('exits 2 naming the missing vars, before any store, network, sleep or file access', async () => {
    for (const blank of [undefined, '  ']) {
      const h = harness({
        env: { ...ENV, R2_BUCKET: blank, R2_PUBLIC_BASE_URL: blank },
        fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) },
      });

      const code = await runUploadImages([], h.deps);

      expect(code).toBe(2);
      const output = h.errors.join('\n');
      expect(output).toContain('R2_BUCKET');
      expect(output).toContain('R2_PUBLIC_BASE_URL');
      expect(output).not.toContain('R2_ACCOUNT_ID');
      expect(output).not.toContain('R2_ACCESS_KEY_ID');
      expect(output).not.toContain('R2_SECRET_ACCESS_KEY');
      expect(output).toContain('apps/api/.env');
      expect(h.createStore).not.toHaveBeenCalled();
      expect(h.fetch).not.toHaveBeenCalled();
      expect(h.sleep).not.toHaveBeenCalled();
      expect(h.readFile).not.toHaveBeenCalled();
      expect(h.writeFile).not.toHaveBeenCalled();
    }
  });

  it('exits 2 on a bad option or file argument', async () => {
    const h = harness({ fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) } });

    expect(await runUploadImages(['--force'], h.deps)).toBe(2);
    expect(h.errors.join('\n')).toContain('--force');
    expect(h.fetch).not.toHaveBeenCalled();
  });

  it('exits 2 naming a fixture that is not valid JSON, without fetching', async () => {
    const h = harness({ fixtures: { 'bad.json': '{ nope' } });

    const code = await runUploadImages([], h.deps);

    expect(code).toBe(2);
    expect(h.errors.join('\n')).toContain('bad.json');
    expect(h.fetch).not.toHaveBeenCalled();
  });

  it('exits 2 when the manifest is malformed', async () => {
    const h = harness({
      manifest: '[]',
      fixtures: { 'a.json': fixtureFile([pdCoin(1909, PD_URL)]) },
    });

    expect(await runUploadImages([], h.deps)).toBe(2);
    expect(h.fetch).not.toHaveBeenCalled();
  });

  it('with no args processes every .json fixture and not README.md; with args only those', async () => {
    const remote = {
      [PD_URL]: { bytes: [1] },
      [PD_URL_2]: { bytes: [2], contentType: 'image/png' },
    };
    const fixtures = {
      'a.json': fixtureFile([pdCoin(1909, PD_URL)]),
      'b.json': fixtureFile([pdCoin(1910, PD_URL_2)]),
    };

    const all = harness({ fixtures, remote });
    await runUploadImages([], all.deps);
    expect(all.fetchedUrls).toEqual([PD_URL, PD_URL_2]);

    const some = harness({ fixtures, remote });
    await runUploadImages(['--', 'fixtures/b.json'], some.deps);
    expect(some.fetchedUrls).toEqual([PD_URL_2]);
  });
});
