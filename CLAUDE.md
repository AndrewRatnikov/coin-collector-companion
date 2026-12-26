# CLAUDE.md

Guidance for Claude Code in this repo. Keep this file short and current: dated changelog entries go in [docs/history.md](docs/history.md), and path-specific gotchas go in `.claude/rules/*.md`.

## What this is

Coin Collector Companion: a coin catalog and collection tracker. The core loop is: browse the catalog, build a set (by catalog filter, by manual pick, or by cloning a canonical set or another user's public set), mark coins owned, then see gaps and completion %. The **gap view** is the product's differentiator; everything else exists to feed coins into it.

Before making scope decisions, read [docs/prd_v2.md](docs/prd_v2.md) (what and why) and [docs/system-design_v2.md](docs/system-design_v2.md) (modules, API contracts, data model). Work is planned in `docs/backlog_*.md`.

## Current status (2026-12-09)

- **Deployed:** web on Vercel, API on Render, database on Neon (free tier). The Render API is kept warm by the `apps/keep-warm` Cloudflare Worker cron, which requests `GET /api/v1/health` every 10 minutes ([ADR](docs/adr/2026-11-29-render-api-kept-warm-by-cloudflare-cron.md)); Neon autosuspend stays an accepted trade-off, not a bug. Custom domain: web at `coincompanion.app`, API at `api.coincompanion.app` (DNS-only in Cloudflare), so web and API are same-site and the Lax refresh cookie works ([ADR](docs/adr/2026-11-21-custom-domain-makes-web-and-api-same-site.md)). The domain lives only in env vars (`CORS_ORIGIN`, a comma-separated list; `FRONTEND_URL`; `NEXT_PUBLIC_SITE_URL`; `NEXT_PUBLIC_API_URL`), never in application code.
- **Runtime:** Node 26, pinned to the major version (`engines.node` `>=26 <27`; `render.yaml`, CI and `.nvmrc` say `26`). Change all four together ([ADR](docs/adr/2026-11-06-node-major-pinned-to-26-on-every-platform.md)).
- **Built:** auth (register/login, refresh tokens, change password, forgot/reset password, Continue with Google sign-in (off until configured)), catalog browse/detail, user coin submissions with review status and "My submissions", custom/canonical/public sets with clone, set sync (a cloned set offers coins added to its source since the clone; add all, add one or dismiss), collection, gap view, dashboard, glossary, feedback, EN/ES UI, coin grades (API; web: grade picker on the coin page, grade chips on set and collection pages, set minimum grade with Upgrade states, count and filter), a per-set "Circulation coins only" switch (collector-only coins stay in the set but don't count), copies, total price paid with its currency and a private note per owned coin (a "Your coin" card on the coin page, ×N and note marks, a totals line and a Spares filter on the collection page, a confirm before removing a coin with details and Undo that restores them, CSV export and import of the four values), melt value of silver and gold coins (coin page, and totals on the collection page; needs METALS_DEV_API_KEY on the API), CSV import reads an optional Grade column (EN/ES values; unknown values warned in the preview), CSV import can add unmatched rows as the user's own pending coins (grouped fix-up, rows-not-imported CSV) and admins approve import submissions by country and denomination, the "Import your collection" flow (a source picker remembered per account, with app sources that have no header presets yet; an example file; one Review page with a Columns card showing each column's values and sections led by Needs your decision; and on Done the curated checklists the user's coins already start, from `GET /sets/checklist-progress`), signed-out landing page (sample Lincoln gap demo and want list), a combined want list (`/want-list`: missing and upgrade-wanted coins across all sets, Print and CSV), an installable web app (manifest, "Install the app" in Settings) whose opened want lists can be read offline with their saved date (`/offline` lists them; signing out removes them), a "waking the server" notice on the public pages, Quick add (one coin or a roll from any page, set page toast with Undo and Add details), and the `ccc-locale` cookie read in `layout.tsx` so `<html lang>` is right on first paint, plus privacy-friendly analytics (PostHog Cloud, cookieless, no identification, behind the /relay proxy; off without NEXT_PUBLIC_POSTHOG_TOKEN), a /privacy page, a read-only week-two retention report script, and server-rendered public pages (catalog, coin pages, checklists, public sets) with per-page metadata, JSON-LD, sitemap, robots.txt and llms.txt.
- **Password reset email:** the sending domain `mail.coincompanion.app` is verified in Resend, but delivery to a non-owner address hasn't been checked yet. Backlog items 3.12–4.3 in `docs/backlog_password-management.md` and growth 0.8 stay open until a manual pass (reset to a non-owner address, and a session that outlives 15 minutes on `coincompanion.app`).
- **Migrations:** there are 22 (the five newest, `20261221120000_add_melt_value`, `20261223120000_add_collection_addition`, `20261225120000_add_coin_photo_shows`, `20261225180000_drop_old_coin_photo_columns` and `20261226120000_add_circulation_only`, not yet applied to production); the first 11 are applied (`prisma migrate status` reported "Database schema is up to date" on 2026-11-14, including `add_password_reset_token`, `add_coin_specs` and `add_coin_grades`). New migrations are applied by the Render build (`prisma migrate deploy` in `render.yaml`'s `buildCommand`, since 2026-11-15); the first real deploy with that step was checked on 2026-11-15 (11 migrations found, none pending, service live; growth backlog 0.3), but no real pending migration has gone through it yet. See Database safety below.
- **Catalog import:** every fixture series and curated checklist is in production (growth 2.9, confirmed 2026-12-09), with coin specs. Catalog images are not live yet: production coins have no image URLs until the R2 upload and image import (growth 2.11) are run against production. The `collectorOnly` marks (2026-12-26) also need an import run on production; until then no coin is marked there and the "Circulation coins only" switch stays hidden.

## Architecture

- **Monorepo (pnpm):** `apps/web` (Next.js App Router), `apps/api` (NestJS), `packages/shared` (contract types used by both), `scripts/import-catalog` (offline catalog import, its own workspace package), `apps/keep-warm` (Cloudflare Worker cron that keeps the Render API warm, deployed by hand), `seed/templates` (versioned canonical-set JSON).
- **Web and API are separate services on purpose,** to keep a real API boundary (DTOs, validation, guards). Don't move backend logic into Next.js API routes.
- **Database:** PostgreSQL through Prisma 7. Not up for debate. The client is generated by the `prisma-client` generator (CommonJS) into `apps/api/src/generated/prisma` (git-ignored, so run `prisma generate` after install); import it from there, never from `@prisma/client`. `PrismaService` and the scripts connect through the `@prisma/adapter-pg` driver adapter built from `DATABASE_URL`. The CLI reads the schema path, migrations path and `DATABASE_URL` from `apps/api/prisma.config.ts`, which also loads `apps/api/.env` when it exists ([ADR](docs/adr/2026-11-08-prisma-7-with-the-pg-driver-adapter.md)).
- **Auth:** hand-rolled email/password (bcrypt) or Google (OAuth code flow with PKCE and a verified ID token, `apps/api/src/auth/google-*`), both ending in the same short-lived JWT access tokens and a rotating refresh token in an httpOnly cookie. Google only proves identity; accounts created through it have a null `passwordHash`, so never `bcrypt.compare` against it, and never put a token or an email in a redirect URL. A global `JwtAuthGuard` protects routes; opt out with `@Public()`.
- **Catalog data:** comes only from the offline import (no external calls at request time). Catalog images may be re-hosted in Cloudflare R2, and they reach it only through `scripts/import-catalog` (`pnpm run upload-images`, [ADR](docs/adr/2026-12-01-catalog-images-hosted-in-cloudflare-r2.md)); until an image is uploaded, its `imageUrl` is the Wikimedia Commons URL.
- **Spot prices:** `apps/api/src/spot-prices` fetches silver and gold from metals.dev once a day (06:00 UTC, plus a catch-up at startup when a price is missing or over 24 hours old) and appends rows to `SpotPrice`; requests only ever read the stored rows. A failed fetch is logged and the last price stays. Without `METALS_DEV_API_KEY` the job is off. A price older than 3 days must be marked as stale wherever it is shown (`isSpotPriceStale` in `packages/shared`).
- **Public cache:** anonymous public reads (`GET /catalog`, `/catalog/facets`, `/catalog/:id`, `/sets/canonical(/:id)`, `/sets/public(/:id)`) are answered from the API's memory (`apps/api/src/public-cache/`), so crawlers don't wake Neon. Only requests with no user and no `Authorization` header use it (`@AnonymousRequest()`). Entries last 24 hours; a write that changes coins or user sets must call `PublicCacheService.invalidate('coins' | 'user-sets')` after it commits. The catalog import and `seed:canonical` clear it through `POST /cache/clear` and the web's `POST /api/revalidate` (`CACHE_REFRESH_SECRET`). It assumes one API instance. `PUBLIC_CACHE=off` turns it off; every e2e suite except `public-cache.e2e-spec.ts` runs that way ([ADR](docs/adr/2026-12-25-public-reads-served-from-api-memory.md)).
- **Analytics:** only `apps/web/src/lib/analytics.ts` talks to PostHog, through `track()` with a closed event union; never identify users ([ADR](docs/adr/2026-11-20-posthog-cookieless-analytics.md)).
- **Offline want lists:** the service worker (`apps/web/public/sw.js`, hand-written, production only) stores only page shells (HTML plus the static files they name), never API responses. List data lives in `localStorage`, per account, through `apps/web/src/lib/saved-lists.ts`; bump `SAVED_LIST_FORMAT` there when the stored shape changes. A session ends on the device only through `endSession()` (`lib/session.ts`), which also removes the saved lists and shells. Switching the worker off takes two constants in one deploy (`apps/web/README.md`); decisions are in [docs/adr/](docs/adr/README.md).
- **i18n:** `apps/web/src/lib/i18n`, with one dictionary file per area in `locales/en/<area>.ts` and `locales/es/<area>.ts`, merged by each folder's `index.ts`. Each `es/<area>.ts` is typed against its `en/<area>.ts`, so always add a key to the matching area file in both `en/` and `es/` (a new key prefix also goes into `AREA_PREFIXES` in `locales/dictionaries.test.ts`).

## Data model essentials

Full detail is in system-design_v2 §4.1.

- `Coin`: one row per `(country, denomination, year, mintMark, variety)`. `mintMark` and `variety` are NOT NULL and use `''` for "none", so the unique constraint works. The model also has specs (`diameterMm`, `weightG`, `thicknessMm`, `mintage`, `material`), `isKeyDate`, and a submission `status` (pending/approved/rejected).
- **Metal content and melt value:** `Coin.metal` (`silver`/`gold`/`none`, default `none`), `purity` and `pureMetalOzt` are filled only by the catalog import (`scripts/import-catalog/lib/metal.ts`). Melt value is `pureMetalOzt` × the latest `SpotPrice`, computed on read in `apps/api/src/melt/melt.ts`; never store it. On a coin, `melt` is absent (no silver or gold, or a route without melt values), `null` (no price stored yet) or an object.
- **Coin photos (two sides):** each `Coin` has an obverse photo and a reverse photo (`obverseImageUrl`/`Source`/`License`, `reverseImage*`), or one combined two-sided photo (`combinedImage*` plus `combinedObverseHalf`, `left`/`right`), never both kinds. `defaultSide` (`obverse`/`reverse`, default `obverse`) picks the side shown first: `reverse` for the design series (50 State quarters, Presidential dollars, …). The rules for which photo to show live in `apps/web/src/lib/coin-sides.ts`; the design is `docs/design/2026-12-03_two-sided-coins.md`. A fixture's `designs` give every coin of a design one shared photo pair (a coin's own photo of a side wins), and `obverseImageYear`/`MintMark` and `reverseImageYear`/`MintMark` record the coin a photo shows, for the coin page's "Example photo" note (`scripts/import-catalog/README.md`, Shared design photos).
- `CanonicalSet` / `CanonicalSetCoin`: curated sets loaded from `seed/templates` with `seed:canonical`.
- `UserSet` / `UserSetCoin`: user sets. They are all public and cloneable. Clone source FKs use `onDelete: SetNull`, so a clone survives deletion of its source.
- `Ownership`: a `(userId, coinId)` row means the user owns that coin, across every set. It has no relation to sets, and deleting a set must never touch it. Its optional grade, copies (`quantity`, default 1), total `pricePaid` with its `currency`, and private `note` are metadata on that row: they never change what counts as owned or missing, and only their owner sees them.
- **Gaps:** the set's coins that have no ownership row for the user, computed by an anti-join query. Don't store gaps as a flag.
- **Circulation coins only:** `Coin.collectorOnly` (default false) means the coin was only sold to collectors, never issued for circulation. Only the catalog import writes it, from fixture marks that cite a saved source (`collectorOnlySource`); never infer it from a low mintage. `UserSet.circulationOnly` (default false) is the owner's private switch: when it's on, those coins stay in the set but don't count in its totals, gaps, upgrades or want list. A clone never copies it, public responses never carry it, and other viewers and curated checklists always count every coin. The API decides which slots count (`apps/api/src/sets/counted-coins.ts`) and marks the others `notCounted`; the web only reads that mark, through `apps/web/src/lib/not-counted.ts`, and never works it out from `collectorOnly`.

## Commands

```bash
pnpm lint                                        # ESLint, whole workspace
pnpm --filter @coin-collector/shared build       # needed before api/web typecheck, build and web tests
pnpm --filter api exec prisma generate           # after any schema change or fresh install (writes apps/api/src/generated/prisma)
pnpm --filter api start:dev                      # API; Swagger at /api/docs, health at /api/v1/health
pnpm --filter web dev                            # web on :3000 (if :3000 is busy, run the API with PORT=4000)
pnpm --filter <api|web|keep-warm|@coin-collector/shared> typecheck
pnpm --filter api test | test:e2e                # e2e needs a database
pnpm --filter web test
pnpm --filter keep-warm test | typecheck         # keep-warm worker (deploy by hand, see README)
pnpm --filter <api|web> build
pnpm --filter api exec prisma migrate deploy     # apply pending migrations (Render's build runs this on every deploy)
pnpm --filter api run seed:canonical             # upsert canonical sets from seed/templates
cd scripts/import-catalog && pnpm run import     # upsert catalog coins from fixtures/*.json
```

Builds exclude test files, so always run `typecheck` too. The CI job (`.github/workflows/ci.yml`) and the orchestrator's `.claude/verify.json` run the same checks: lint, typecheck, the API and web builds, the API and web unit tests, the keep-warm worker's typecheck and tests, migrations and e2e (neither deploys the worker). verify.json also checks that `schema.prisma` matches the migrations.

## Database safety

These rules are here because each of them has broken production before.

- Local `apps/api/.env`'s `DATABASE_URL` points at the Neon **`dev` branch**, a copy of production made on 2026-11-14. Production's URL lives only in Render. Keep it that way: never save the production URL into `.env`.
- For a deliberate production command (`prisma migrate status` / `migrate deploy`, `seed:canonical`, the catalog import), pass the production URL inline for that one command (`DATABASE_URL='...' pnpm ...`); it takes precedence over `.env`. Treat every such command as a prod operation.
- If the `dev` branch gets broken, delete it in the Neon console and create a new one from production.
- **Never pass that URL as Prisma's `--shadow-database-url`.** Doing so once wiped the database, and it had to be restored with Neon point-in-time restore.
- **Render's build runs `prisma migrate deploy`** (in `render.yaml`'s `buildCommand`, after `prisma generate` and before the API build), so a deploy can't go live ahead of its migrations, and a failed migration fails the build while the previous deploy keeps serving. Migrations run while the old code is still serving and before the new code starts, so a destructive or non-backward-compatible change still needs expand/contract (add, ship, remove in a later migration). A Render rollback doesn't undo a migration. Don't apply production migrations by hand except to recover from a failed deploy (pass the URL inline, as above). Before this step existed, unapplied migrations have 500'd `GET /catalog` and login in the past, and typecheck/build/unit tests don't catch this.
- **For a non-interactive migration** (no TTY), generate the SQL with `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script` (Prisma 7 removed `--from-url`; the URL comes from `prisma.config.ts`, i.e. `DATABASE_URL`), put it in a new `prisma/migrations/<timestamp>_<name>/migration.sql`, then run `migrate deploy`.
- **Live manual passes** use throwaway accounts that must be deleted afterward (`apps/api/scripts/cleanup-throwaway-users.ts`); there is no user-delete endpoint. Automated runs have no DB credentials, so leave live-DB backlog steps unchecked with a "pending manual pass" note.

## Rules that are easy to break

- `GET /health` must stay `@Public()`, because Render's health check calls it without a token, and query-free, so the keep-warm ping never wakes Neon (`health.controller.spec.ts` fails if `HealthController`'s constructor takes any dependency).
- Every catalog read uses the shared `CATALOG_COIN_SELECT`, so `submittedByUserId` is never exposed. Use it for any new read path too.
- Optional-auth routes use `OptionalJwtAuthGuard` plus `@Public()` (details in `.claude/rules/api.md`).
- Catalog imports must pass the license gate in [docs/catalog-data-licensing.md](docs/catalog-data-licensing.md): every image passes the Commons license check, and an image of a US design from March 1989 onward also needs the per-design check. That check decides images, not catalog rows: identity facts and mintages are facts either way. Wikipedia API calls need a descriptive `User-Agent`.

## Scope discipline

The core-loop acceptance test in the PRD's Success Metrics is the scope firewall. Don't build these without a PRD change:

- theme/subject tags
- per-set privacy (`is_public`)
- drag-and-drop set reordering (coins append at `max(position) + 1`)
- any Numista dependency
- user photo uploads, or any upload path in apps/api or apps/web (catalog images reach R2 only through scripts/import-catalog)

Canonical sets are required, and can't be descoped.
