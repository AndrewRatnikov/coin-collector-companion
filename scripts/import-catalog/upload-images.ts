import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { HeadObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

import type { FetchLike } from './lib/generate';
import { isNotFoundError, r2ClientConfig, runUploadImages } from './lib/upload-images';
import type { ObjectStore, R2Config } from './lib/upload-images';

// Entry point of `pnpm run upload-images` (see README.md, "Uploading images to R2"). It
// only wires real dependencies into runUploadImages; all logic lives in
// lib/upload-images.ts. The only file that talks to R2 (through its S3-compatible API).

function createR2Store(config: R2Config): ObjectStore {
  const client = new S3Client(r2ClientConfig(config));
  return {
    async exists(key) {
      try {
        await client.send(new HeadObjectCommand({ Bucket: config.bucket, Key: key }));
        return true;
      } catch (err) {
        if (isNotFoundError(err)) return false;
        throw err;
      }
    },
    async put({ key, body, contentType, cacheControl }) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
          CacheControl: cacheControl,
        }),
      );
    },
  };
}

// The R2 settings live in apps/api/.env, like the import's DATABASE_URL (environment
// variables take precedence).
const envFile = join(__dirname, '..', '..', 'apps', 'api', '.env');
if (existsSync(envFile)) process.loadEnvFile(envFile);

runUploadImages(process.argv.slice(2), {
  env: process.env,
  baseDir: __dirname,
  fetch: ((url, init) => fetch(url, init)) as FetchLike,
  // The only real timer: lib/ gets the pause between requests through this.
  sleep: (ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)),
  contact: process.env.WIKIPEDIA_CONTACT,
  createStore: createR2Store,
  listDir: (path) => readdirSync(path),
  fileExists: (path) => existsSync(path),
  readFile: (path) => readFileSync(path, 'utf8'),
  writeFile: (path, contents) => writeFileSync(path, contents),
  now: () => new Date(),
  log: (line) => console.log(line),
  error: (line) => console.error(line),
})
  .then((code) => process.exit(code))
  .catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
