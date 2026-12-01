import { Scanner } from './fixture-writer';
import type { Member } from './fixture-writer';
import type { ImageHosting } from './image';

// The committed record of catalog images copied to Cloudflare R2 by
// `pnpm run upload-images` (see README.md, "Uploading images to R2"): fixture image URL
// -> where its bytes live in the bucket. The import reads it to point imageUrl at R2.
// Like lib/fixture-writer.ts, new entries are inserted into the existing text, so a
// re-run never reformats lines it didn't add. Entries are never changed or pruned.

// Relative to scripts/import-catalog.
export const MANIFEST_FILE = 'image-manifest.json';

export interface ImageManifestEntry {
  key: string;
  sha256: string;
  bytes: number;
  contentType: string;
  uploadedAt: string;
}

// A Map, so a URL such as `constructor` can never hit a prototype key.
export type ImageManifest = Map<string, ImageManifestEntry>;

export class ManifestFormatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ManifestFormatError';
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isEntry(value: unknown): value is ImageManifestEntry {
  return (
    isPlainObject(value) &&
    typeof value.key === 'string' &&
    typeof value.sha256 === 'string' &&
    typeof value.bytes === 'number' &&
    typeof value.contentType === 'string' &&
    typeof value.uploadedAt === 'string'
  );
}

export function parseImageManifest(text: string | null): ImageManifest {
  const manifest: ImageManifest = new Map();
  if (text === null || text.trim() === '') return manifest;

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch (err) {
    throw new ManifestFormatError(`${MANIFEST_FILE} is not valid JSON: ${err instanceof Error ? err.message : String(err)}`);
  }
  if (!isPlainObject(json)) throw new ManifestFormatError(`${MANIFEST_FILE} is not a JSON object`);

  for (const [url, value] of Object.entries(json)) {
    if (!isEntry(value)) {
      throw new ManifestFormatError(
        `${MANIFEST_FILE}: the entry for ${url} needs string key, sha256, contentType, uploadedAt and a number bytes`,
      );
    }
    manifest.set(url, {
      key: value.key,
      sha256: value.sha256,
      bytes: value.bytes,
      contentType: value.contentType,
      uploadedAt: value.uploadedAt,
    });
  }
  return manifest;
}

// JSON with two-space steps in a fixed key order; every line after the first is
// prefixed by `indent` (same shape as formatImageBlock in lib/fixture-writer.ts).
export function formatManifestEntry(entry: ImageManifestEntry, indent: string): string {
  const ordered = {
    key: entry.key,
    sha256: entry.sha256,
    bytes: entry.bytes,
    contentType: entry.contentType,
    uploadedAt: entry.uploadedAt,
  };
  return JSON.stringify(ordered, null, 2).split('\n').join(`\n${indent}`);
}

// Plain UTF-16 code-unit order, so the file's order never depends on the locale.
export function compareUrls(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

const INDENT = '  ';

function formatMember(url: string, entry: ImageManifestEntry, indent: string): string {
  return `${JSON.stringify(url)}: ${formatManifestEntry(entry, indent)}`;
}

function canonical(entries: ReadonlyArray<[string, ImageManifestEntry]>): string {
  if (entries.length === 0) return '{}';
  const members = [...entries]
    .sort(([a], [b]) => compareUrls(a, b))
    .map(([url, entry]) => `${INDENT}${formatMember(url, entry, INDENT)}`);
  return `{\n${members.join(',\n')}\n}`;
}

// The whitespace before a member's key, when that key starts its own line.
function indentOf(text: string, member: Member): string {
  const lineStart = text.lastIndexOf('\n', member.keyStart - 1) + 1;
  const lead = text.slice(lineStart, member.keyStart);
  return /^[ \t]*$/.test(lead) ? lead : INDENT;
}

function ensureOneTrailingNewline(text: string): string {
  return `${text.replace(/\s+$/, '')}\n`;
}

function scanRoot(text: string): { start: number; end: number; members: Member[] } {
  try {
    const scanner = new Scanner(text);
    const start = scanner.skipWs(0);
    if (text[start] !== '{') throw new ManifestFormatError(`${MANIFEST_FILE} is not a JSON object`);
    const root = scanner.object(start);
    return { start, end: root.end, members: root.members };
  } catch (err) {
    if (err instanceof ManifestFormatError) throw err;
    throw new ManifestFormatError(`${MANIFEST_FILE} could not be read: ${err instanceof Error ? err.message : String(err)}`);
  }
}

// Adds entries for URLs that aren't in the manifest yet; an existing entry is never
// changed. Every existing byte outside the insertion points stays as it was.
export function addManifestEntries(
  text: string | null,
  additions: ReadonlyMap<string, ImageManifestEntry>,
): string {
  if (text === null || text.trim() === '') return `${canonical([...additions])}\n`;

  const root = scanRoot(text);
  const known = new Set(root.members.map((m) => m.key));
  const fresh = [...additions].filter(([url]) => !known.has(url)).sort(([a], [b]) => compareUrls(a, b));
  if (fresh.length === 0) return text;

  if (root.members.length === 0) {
    return ensureOneTrailingNewline(`${text.slice(0, root.start)}${canonical(fresh)}${text.slice(root.end)}`);
  }

  const members = root.members;
  const indent = indentOf(text, members[0]);
  const last = members[members.length - 1];

  // offset -> text inserted there; members inserted at the same offset keep sorted order.
  const inserts = new Map<number, string>();
  for (const [url, entry] of fresh) {
    const before = members.find((m) => compareUrls(m.key, url) > 0);
    const member = formatMember(url, entry, indent);
    if (before) {
      inserts.set(before.keyStart, `${inserts.get(before.keyStart) ?? ''}${member},\n${indent}`);
    } else {
      inserts.set(last.valueEnd, `${inserts.get(last.valueEnd) ?? ''},\n${indent}${member}`);
    }
  }

  let result = text;
  for (const offset of [...inserts.keys()].sort((a, b) => b - a)) {
    result = `${result.slice(0, offset)}${inserts.get(offset) as string}${result.slice(offset)}`;
  }
  return ensureOneTrailingNewline(result);
}

// R2 image URLs for the import: only when R2_PUBLIC_BASE_URL is set (not blank).
export function loadImageHosting(
  baseUrl: string | undefined,
  manifestText: string | null,
): ImageHosting | undefined {
  const trimmed = baseUrl?.trim();
  if (!trimmed) return undefined;
  return { baseUrl: trimmed, manifest: parseImageManifest(manifestText) };
}
