import * as fs from 'node:fs';

// CONTRACT_GAPs: none
// Reads repo files through the real fs (read-only); no network.

const REPO_ROOT = `${__dirname}/../../..`;
const ADR_SLUG = '2026-12-01-catalog-images-hosted-in-cloudflare-r2';
const ENV_VARS = [
  'R2_ACCOUNT_ID',
  'R2_ACCESS_KEY_ID',
  'R2_SECRET_ACCESS_KEY',
  'R2_BUCKET',
  'R2_PUBLIC_BASE_URL',
];

function read(relative: string): string {
  return fs.readFileSync(`${REPO_ROOT}/${relative}`, 'utf-8');
}

function readJson(relative: string): Record<string, unknown> {
  return JSON.parse(read(relative)) as Record<string, unknown>;
}

describe('R2 image hosting docs and config', () => {
  it('CLAUDE.md replaces the scope line and the no-storage claim', () => {
    const text = read('CLAUDE.md');
    expect(text).not.toContain('image re-hosting or user photo uploads');
    expect(text).toContain(
      'user photo uploads, or any upload path in apps/api or apps/web (catalog images reach R2 only through scripts/import-catalog)',
    );
    expect(text).not.toContain('there is no image storage');
  });

  it('PRD allows R2 re-hosting by the offline import only', () => {
    const text = read('docs/prd_v2.md');
    for (const needle of [
      'Cloudflare R2',
      'uploaded only by the offline import',
      'user photo uploads remain a non-goal',
    ]) {
      expect(text).toContain(needle);
    }
  });

  it('system design describes the upload step', () => {
    const text = read('docs/system-design_v2.md');
    expect(text).toContain('pnpm run upload-images');
    expect(text).toContain('image-manifest.json');
    expect(text).not.toContain("hotlink, don't host");
  });

  it('licensing doc has the re-hosted images section', () => {
    const text = read('docs/catalog-data-licensing.md');
    for (const needle of [
      '## 4. Re-hosted images (Cloudflare R2)',
      'lib/image.ts',
      'toImageFields',
      'imageSource',
      'imageLicense',
      'March 1989',
    ]) {
      expect(text).toContain(needle);
    }
  });

  it('the ADR has the repo format and the required content', () => {
    const adr = read(`docs/adr/${ADR_SLUG}.md`);
    const lines = adr.split('\n');
    expect(lines).toContain('- **Status:** Accepted');
    expect(lines).toContain('- **Date:** 2026-12-01');
    expect(lines.some((l) => l.startsWith('- **Source:**') && l.includes('run_20261201_200915'))).toBe(true);
    expect(lines.some((l) => l.startsWith('- **Code:**'))).toBe(true);
    for (const heading of ['## Context', '## Decision', '## Alternatives considered', '## Consequences']) {
      expect(lines).toContain(heading);
    }
    for (const needle of ['Vercel Blob', 'Supabase', 'Backblaze', 'S3-compatible', '10 GB', 'egress']) {
      expect(adr).toContain(needle);
    }
  });

  it('the ADR index lists the new ADR as Accepted', () => {
    const row = read('docs/adr/README.md')
      .split('\n')
      .find((l) => l.includes(`](${ADR_SLUG}.md)`));
    expect(row).toBeDefined();
    expect(row).toContain('Accepted');
  });

  it('apps/api/.env.example has the five empty R2 variables and the local-only note', () => {
    const text = read('apps/api/.env.example');
    const lines = text.split('\n');
    for (const name of ENV_VARS) expect(lines).toContain(`${name}=`);
    expect(text).toContain('Render');
    expect(text).toContain('Vercel');
  });

  it('the import-catalog README documents the upload command', () => {
    const text = read('scripts/import-catalog/README.md');
    for (const needle of [
      '## Uploading images to R2',
      'pnpm run upload-images',
      'image-manifest.json',
      ...ENV_VARS,
      'Render',
      'Vercel',
    ]) {
      expect(text).toContain(needle);
    }
  });

  it('import-catalog pins @aws-sdk/client-s3 exactly and no other package gets it', () => {
    const pkg = readJson('scripts/import-catalog/package.json') as {
      dependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    expect(pkg.dependencies['@aws-sdk/client-s3']).toBe('3.1176.0');
    expect(pkg.scripts['upload-images']).toContain('upload-images.ts');
    for (const other of ['apps/api/package.json', 'apps/web/package.json']) {
      expect(read(other)).not.toContain('@aws-sdk/client-s3');
    }
    expect(read('scripts/import-catalog/package.json')).not.toContain('aws-sdk-client-mock');
  });

  it('the committed manifest exists and parses to an object', () => {
    const manifest = readJson('scripts/import-catalog/image-manifest.json');
    expect(typeof manifest).toBe('object');
    expect(Array.isArray(manifest)).toBe(false);
  });

  it('history has the dated paragraph with the pending manual pass', () => {
    const line = read('docs/history.md')
      .split('\n')
      .find((l) => l.includes('**Catalog images in Cloudflare R2 (2026-12-01), backlog_growth.md 2.11:**'));
    expect(line).toBeDefined();
    for (const needle of ['upload-images', 'image-manifest.json', 'pending manual pass', '2.9']) {
      expect(line).toContain(needle);
    }
  });

  it('growth backlog has 2.11 ticked with the image upload still a pending manual pass', () => {
    const lines = read('docs/backlog_growth.md').split('\n');
    const done = lines.find((l) => l.startsWith('- [x] 2.11 '));
    expect(done).toBeDefined();
    for (const needle of ['upload-images', 'R2', 'pending manual pass']) expect(done).toContain(needle);
    // 2.9 (the production import pass) was done on 2026-12-09; the R2 upload is the part still pending.
    expect(lines.some((l) => l.startsWith('- [x] 2.9 '))).toBe(true);
  });
});
