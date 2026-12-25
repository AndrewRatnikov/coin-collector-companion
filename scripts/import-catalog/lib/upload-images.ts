import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

import { requestBytes } from './commons';
import type { BinaryBody, Sleep } from './commons';
import { UsageError, buildUserAgent } from './generate';
import type { FetchLike } from './generate';
import { designImages } from './designs';
import { r2ImageUrl, toImageFields } from './image';
import { MANIFEST_FILE, ManifestFormatError, addManifestEntries, parseImageManifest } from './image-manifest';
import type { ImageManifest, ImageManifestEntry } from './image-manifest';
import type { RawFixtureFile } from './types';

// `pnpm run upload-images` (see README.md, "Uploading images to R2"): copies every catalog
// image that passes the toImageFields gate from its fixture URL into the Cloudflare R2
// bucket, under a content-addressed key, and records it in image-manifest.json. The only
// upload path to R2: nothing in apps/api or apps/web uploads. All logic lives here behind
// small interfaces (ObjectStore, FetchLike, file callbacks); the entry file
// upload-images.ts wires the real S3 client, fetch and filesystem.

export const R2_ENV_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL',
] as const;

// Keys are content-addressed, so an object's bytes never change: cache it for a year.
export const CACHE_CONTROL = 'public, max-age=31536000, immutable';

export const UPLOAD_IMAGES_USAGE = [
  'Usage: pnpm run upload-images [-- fixtures/<file>.json ...]',
  '',
  'Downloads every license-cleared catalog image (the toImageFields gate) from its fixture URL,',
  'uploads it to Cloudflare R2 as coins/<sha256>.<ext> and records it in image-manifest.json.',
  'With no files, every fixtures/*.json is processed. Needs R2_ACCOUNT_ID, R2_ACCESS_KEY_ID,',
  'R2_SECRET_ACCESS_KEY, R2_BUCKET and R2_PUBLIC_BASE_URL (apps/api/.env).',
].join('\n');

export interface R2Config {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
  publicBaseUrl: string;
}

// A variable that is unset or blank after trimming is missing; values are trimmed.
export function readR2Config(
  env: Readonly<Record<string, string | undefined>>,
): { config: R2Config } | { missing: string[] } {
  const values: Record<string, string> = {};
  const missing: string[] = [];
  for (const name of R2_ENV_VARS) {
    const value = env[name]?.trim();
    if (value) values[name] = value;
    else missing.push(name);
  }
  if (missing.length > 0) return { missing };
  return {
    config: {
      accountId: values.R2_ACCOUNT_ID,
      accessKeyId: values.R2_ACCESS_KEY_ID,
      secretAccessKey: values.R2_SECRET_ACCESS_KEY,
      bucket: values.R2_BUCKET,
      publicBaseUrl: values.R2_PUBLIC_BASE_URL,
    },
  };
}

export function r2Endpoint(accountId: string): string {
  return `https://${accountId}.r2.cloudflarestorage.com`;
}

export function r2ClientConfig(config: R2Config): {
  region: 'auto';
  endpoint: string;
  credentials: { accessKeyId: string; secretAccessKey: string };
} {
  return {
    region: 'auto',
    endpoint: r2Endpoint(config.accountId),
    credentials: { accessKeyId: config.accessKeyId, secretAccessKey: config.secretAccessKey },
  };
}

// The media type of a Content-Type header: before any `;`, trimmed, lowercased.
function mediaTypeOf(contentType: string | null): string | null {
  if (contentType === null) return null;
  const mediaType = contentType.split(';')[0].trim().toLowerCase();
  return mediaType === '' ? null : mediaType;
}

const EXTENSIONS: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/gif': 'gif',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
};

export function extensionForContentType(contentType: string | null): string | null {
  const mediaType = mediaTypeOf(contentType);
  if (mediaType === null) return null;
  return Object.prototype.hasOwnProperty.call(EXTENSIONS, mediaType) ? EXTENSIONS[mediaType] : null;
}

export function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

export function imageKey(sha256: string, ext: string): string {
  return `coins/${sha256}.${ext}`;
}

// The image URLs the import would store, through the same gate: a CC BY image is never
// downloaded or uploaded. De-duplicated, first-seen order.
export function selectImageUrls(fixtures: readonly RawFixtureFile[]): string[] {
  const urls = new Set<string>();
  for (const fixture of fixtures) {
    // A design's shared photos once, however many coins share them.
    for (const image of designImages(fixture)) {
      const { imageUrl } = toImageFields(image);
      if (imageUrl !== null) urls.add(imageUrl);
    }
    for (const coin of fixture.coins) {
      // Every photo the import would store: the legacy single photo and the per-side ones.
      for (const image of [coin.image, coin.obverseImage, coin.reverseImage, coin.combinedImage]) {
        const { imageUrl } = toImageFields(image);
        if (imageUrl !== null) urls.add(imageUrl);
      }
    }
  }
  return [...urls];
}

// How the S3 client reports a missing object on HeadObject.
export function isNotFoundError(err: unknown): boolean {
  if (typeof err !== 'object' || err === null) return false;
  const { name, $metadata } = err as { name?: unknown; $metadata?: { httpStatusCode?: unknown } };
  if (name === 'NotFound' || name === 'NoSuchKey') return true;
  return typeof $metadata === 'object' && $metadata !== null && $metadata.httpStatusCode === 404;
}

export interface ObjectStore {
  exists(key: string): Promise<boolean>;
  put(object: { key: string; body: Uint8Array; contentType: string; cacheControl: string }): Promise<void>;
}

export type ImageDownloader = (url: string) => Promise<BinaryBody>;

// Through the Commons client's pacing, retry cap and descriptive User-Agent.
export function createImageDownloader(
  fetchFn: FetchLike,
  sleep: Sleep,
  userAgent: string,
  onRetry?: (line: string) => void,
): ImageDownloader {
  return (url) => requestBytes(url, fetchFn, userAgent, url, { sleep, onRetry });
}

export interface UploadCounts {
  uploaded: number;
  alreadyPresent: number;
  failed: number;
}

export function formatUploadSummary(counts: UploadCounts): string {
  return `Images: ${counts.uploaded} uploaded, ${counts.alreadyPresent} already present, ${counts.failed} failed`;
}

// A bare `--` (from `pnpm run upload-images -- ...`) is ignored; there are no options.
export function parseUploadImagesArgs(argv: readonly string[]): { files: string[] } {
  const files: string[] = [];
  for (const arg of argv) {
    if (arg === '--') continue;
    if (arg.startsWith('--')) throw new UsageError(`Unknown option ${arg} (upload-images takes no options)`);
    if (!arg.endsWith('.json')) throw new UsageError(`Expected a fixture .json file, got "${arg}"`);
    files.push(arg);
  }
  return { files };
}

export interface UploadImagesDeps {
  env: Readonly<Record<string, string | undefined>>;
  baseDir: string;
  fetch: FetchLike;
  sleep: Sleep;
  contact?: string;
  createStore: (config: R2Config) => ObjectStore;
  listDir: (path: string) => string[];
  fileExists: (path: string) => boolean;
  readFile: (path: string) => string;
  writeFile: (path: string, contents: string) => void;
  now: () => Date;
  log: (line: string) => void;
  error: (line: string) => void;
}

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

function readFixture(path: string, deps: UploadImagesDeps): RawFixtureFile | string {
  let text: string;
  try {
    text = deps.readFile(path);
  } catch (err) {
    return `cannot read fixture ${path}: ${errorMessage(err)}`;
  }
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    return `fixture ${path} is not valid JSON: ${errorMessage(err)}`;
  }
  if (typeof json !== 'object' || json === null || !Array.isArray((json as { coins?: unknown }).coins)) {
    return `fixture ${path} has no "coins" array`;
  }
  return json as RawFixtureFile;
}

type Outcome =
  | { kind: 'uploaded' | 'present'; entry: ImageManifestEntry }
  | { kind: 'failed'; reason: string };

async function processImage(
  url: string,
  download: ImageDownloader,
  store: ObjectStore,
  deps: UploadImagesDeps,
): Promise<Outcome> {
  let body: BinaryBody;
  try {
    body = await download(url);
  } catch (err) {
    return { kind: 'failed', reason: errorMessage(err) };
  }

  const ext = extensionForContentType(body.contentType);
  const mediaType = mediaTypeOf(body.contentType);
  if (ext === null || mediaType === null) {
    return { kind: 'failed', reason: `unsupported content type ${body.contentType ?? 'none'}` };
  }

  const sha = sha256Hex(body.bytes);
  const key = imageKey(sha, ext);
  let kind: 'uploaded' | 'present';
  try {
    if (await store.exists(key)) {
      kind = 'present';
    } else {
      await store.put({ key, body: body.bytes, contentType: mediaType, cacheControl: CACHE_CONTROL });
      kind = 'uploaded';
    }
  } catch (err) {
    return { kind: 'failed', reason: errorMessage(err) };
  }

  return {
    kind,
    entry: { key, sha256: sha, bytes: body.bytes.length, contentType: mediaType, uploadedAt: deps.now().toISOString() },
  };
}

// Returns the exit code: 2 for bad arguments, missing R2 settings, an unreadable fixture
// or a malformed manifest (all before any network call); otherwise 0, also when some
// images failed (each is reported and skipped).
export async function runUploadImages(argv: readonly string[], deps: UploadImagesDeps): Promise<number> {
  let files: string[];
  try {
    files = parseUploadImagesArgs(argv).files;
  } catch (err) {
    if (!(err instanceof UsageError)) throw err;
    deps.error(err.message);
    deps.error(UPLOAD_IMAGES_USAGE);
    return 2;
  }

  const r2 = readR2Config(deps.env);
  if ('missing' in r2) {
    deps.error(
      `Missing R2 settings: ${r2.missing.join(', ')}. Set them in apps/api/.env (see apps/api/.env.example); ` +
        'nothing was downloaded or uploaded.',
    );
    return 2;
  }
  const { config } = r2;

  const fixturesDir = join(deps.baseDir, 'fixtures');
  const fixturePaths =
    files.length > 0
      ? files.map((file) => resolve(deps.baseDir, file))
      : deps
          .listDir(fixturesDir)
          .filter((name) => name.endsWith('.json'))
          .sort()
          .map((name) => join(fixturesDir, name));

  const fixtures: RawFixtureFile[] = [];
  for (const path of fixturePaths) {
    const fixture = readFixture(path, deps);
    if (typeof fixture === 'string') {
      deps.error(fixture);
      return 2;
    }
    fixtures.push(fixture);
  }

  const manifestPath = join(deps.baseDir, MANIFEST_FILE);
  let text: string | null = deps.fileExists(manifestPath) ? deps.readFile(manifestPath) : null;
  let manifest: ImageManifest;
  try {
    manifest = parseImageManifest(text);
  } catch (err) {
    if (!(err instanceof ManifestFormatError)) throw err;
    deps.error(err.message);
    return 2;
  }

  const urls = selectImageUrls(fixtures);
  const store = deps.createStore(config);
  const download = createImageDownloader(deps.fetch, deps.sleep, buildUserAgent(deps.contact), deps.error);
  const counts: UploadCounts = { uploaded: 0, alreadyPresent: 0, failed: 0 };

  // Strictly one image at a time: each is awaited before the next request.
  for (const url of urls) {
    if (manifest.has(url)) {
      counts.alreadyPresent += 1;
      continue;
    }
    const outcome = await processImage(url, download, store, deps);
    if (outcome.kind === 'failed') {
      deps.error(`failed: ${url}: ${outcome.reason}`);
      counts.failed += 1;
      continue;
    }
    if (outcome.kind === 'uploaded') {
      counts.uploaded += 1;
      deps.log(`uploaded: ${url} -> ${r2ImageUrl(config.publicBaseUrl, outcome.entry.key)}`);
    } else {
      counts.alreadyPresent += 1;
      deps.log(`already present: ${url}`);
    }
    // Written after every image, so an interrupted run keeps what it already did.
    text = addManifestEntries(text, new Map([[url, outcome.entry]]));
    deps.writeFile(manifestPath, text);
    manifest.set(url, outcome.entry);
  }

  deps.log(formatUploadSummary(counts));
  return 0;
}
