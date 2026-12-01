# Catalog images are re-hosted in Cloudflare R2, uploaded only by the offline import

- **Status:** Accepted
- **Date:** 2026-12-01
- **Source:** orchestrator run `run_20261201_200915` (owner decision in chat, 2026-12-01; docs/catalog-expansion-research.md)
- **Code:** `scripts/import-catalog/lib/upload-images.ts`, `scripts/import-catalog/upload-images.ts`, `scripts/import-catalog/lib/image-manifest.ts`, `scripts/import-catalog/lib/image.ts`, `scripts/import-catalog/image-manifest.json`

## Context

Until now `coins.image_url` held the Wikimedia Commons URL of each catalog image, and the app hotlinked it (`docs/system-design_v2.md` §4.3, "Image storage, MVP: hotlink, don't host"). `CLAUDE.md` Scope discipline listed "image re-hosting or user photo uploads" as out of scope. Every image view therefore depended on Commons being up and on the file keeping its name; Commons files do get renamed, moved and superseded, and a broken link shows up as a missing coin photo.

The catalog is growing (docs/catalog-expansion-research.md), and the owner decided on 2026-12-01 to serve catalog images from the project's own storage, at no cost, without opening an upload path in the running app. Only images that already pass the license gate (`toImageFields` in `scripts/import-catalog/lib/image.ts`, docs/catalog-data-licensing.md) are candidates.

## Decision

- **Storage: Cloudflare R2.** Catalog images are stored in one R2 bucket and served from its public URL. R2's free tier gives 10 GB of storage, charges no egress fees, and speaks an S3-compatible API, so the upload uses `@aws-sdk/client-s3` (pinned exactly, in `scripts/import-catalog/package.json` only) against `https://<account id>.r2.cloudflarestorage.com` with region `auto`.
- **Only the offline import uploads.** The new command `pnpm run upload-images [-- fixtures/<file>.json ...]` in `scripts/import-catalog` is the only code that writes to R2. Nothing in `apps/api` or `apps/web` uploads, and the app still makes no external call at request time. User photo uploads remain a non-goal.
- **What it uploads.** For every fixture coin whose image passes `toImageFields`, it downloads the image from the fixture URL through the existing Commons request path (pacing, retry cap, descriptive User-Agent), one request at a time. A failed image is reported and skipped; the rest continue.
- **Content-addressed keys.** Each object's key is `coins/<sha256 of the bytes>.<ext>`, with the image's Content-Type and `Cache-Control: public, max-age=31536000, immutable`. A key's content never changes, so the one-year immutable cache is safe, and identical bytes share one object. A key that already exists (HeadObject) is not uploaded again.
- **A committed manifest, keyed by fixture URL.** Each result is recorded in `scripts/import-catalog/image-manifest.json`: fixture image URL → `{ key, sha256, bytes, contentType, uploadedAt }`, sorted by URL and written without reformatting unrelated lines. The manifest is trusted: an image already in it is not downloaded or checked against R2 again, so a re-run makes no network call for it.
- **The import resolves without network.** When `R2_PUBLIC_BASE_URL` is set and the manifest has an entry for a coin's image URL, the import writes `${R2_PUBLIC_BASE_URL}/${key}` into `imageUrl`; otherwise `imageUrl` stays the fixture URL. `imageSource` and `imageLicense` are unchanged either way.
- **Fixtures keep their Commons URLs.** They remain the record of where each image came from.
- **Credentials stay local.** `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` and `R2_PUBLIC_BASE_URL` are read from the local `apps/api/.env`, like the import's own settings. None of them goes into Render or Vercel. With any of them missing, the upload exits with a clear message before any network call.

## Alternatives considered

- **Vercel Blob:** the web app already runs on Vercel, but the free quota is small, egress is priced, and it ties catalog assets to the web host. Rejected.
- **Supabase Storage:** a second platform and account for one bucket, smaller free storage than R2 and an egress quota. Rejected.
- **Backblaze B2:** cheap storage, but free egress only through partner CDNs, which means extra setup and another account. Rejected.
- **Amazon S3:** the reference S3 API, but egress is billed after the free tier and the free tier is time-limited. Rejected.
- **Keep hotlinking Commons:** no work, but image views keep depending on Commons availability and on file names never changing. Rejected by the owner.
- **Rewrite fixture `image.url` to the R2 URL:** loses the provenance record and reformats reviewed fixtures. Rejected in favour of the manifest.
- **A key derived from the Commons filename, or a HeadObject check at import time:** filenames collide on renames and can't be cached immutably; a check at import time would put a network call in the import. Rejected.

## Consequences

- Supersedes `docs/system-design_v2.md` §4.3 "Image storage, MVP: hotlink, don't host" (rewritten as "Image storage: re-hosted in Cloudflare R2 by the offline import") and the `CLAUDE.md` Scope discipline line "image re-hosting or user photo uploads", now "user photo uploads, or any upload path in apps/api or apps/web (catalog images reach R2 only through scripts/import-catalog)".
- Until the upload has run and the import has been re-run with `R2_PUBLIC_BASE_URL` set, production still serves Commons URLs. Running both against production is the pending manual pass under growth backlog 2.9.
- Re-hosting does not change licensing: only gate-cleared images are uploaded, attribution fields stay the Commons ones, and US designs from March 1989 onward still need the per-design check before their images enter a fixture (docs/catalog-data-licensing.md §4).
- Nothing deletes or prunes R2 objects or manifest entries. An image removed from a fixture leaves its object and its manifest entry behind; cleaning them up is manual.
- The manifest is trusted without re-verifying R2: an object deleted by hand from the bucket would keep its manifest entry and become a broken image until the entry is removed and the upload re-run.
- `apps/web` needed no change: images are plain `<img>` tags with no host allow-list or Content-Security-Policy. If `next/image` or a CSP is added later, the R2 host must be added from an env var, not hard-coded.
