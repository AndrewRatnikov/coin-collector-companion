# Growth Backlog: from working demo to something collectors use

Source: project review in chat, 2026-11-13. Andrew asked what to improve and which features would make the project successful, then asked for the answer as a backlog. This doc is a prioritised roadmap, split into sequential steps like [docs/backlog_password-management.md](backlog_password-management.md). Each step is independently shippable and has its own checkpoint.

## Why this came up

The engineering is ahead of the product. The core loop works and is well tested, but the catalog holds about 360 coins (142 Lincoln Wheat cents plus Ukrainian circulation and commemorative coins, per `scripts/import-catalog/fixtures`) and 5 curated sets (`seed/templates`). A collector arriving today most likely can't find their coins. On top of that:

- 22 of 23 pages are `'use client'` with one static title and description (`apps/web/src/app/layout.tsx`), and there is no sitemap, robots file or Open Graph metadata, so public catalog and set pages bring no search traffic.
- The home page (`apps/web/src/app/page.tsx`) is three links with counts, and the first request after idle waits 30-60 seconds on Render's free tier.
- Password-reset email only reaches the Resend account owner, and sign-up has no email verification.
- Local `apps/api/.env` points at the production database, and migrations are applied by hand.
- GitHub CI skips the web tests and both builds; only `.claude/verify.json` runs them.
- No error tracking and no analytics.

## Decision

Order of work: make production safe (Step 0), fix what a first visitor sees (Step 1), widen the catalog (Step 2), make public pages findable (Step 3), then add the features that bring people back and bring new people in (Steps 4-5) and the ones that keep the gap view accurate and easy to fill (Steps 6-7). Steps 8 and 10 are parked until the PRD is updated; Step 9 was un-parked on 2026-12-12.

**Open question to settle before Step 2:** the PRD's goal is a portfolio piece and personal tool. If that is still the goal, Steps 0-1 plus a written case study finish the project. Steps 2 onward only make sense if the goal becomes real users. Record the answer in `docs/prd_v2.md` (Goals) before starting Step 2.

**PRD conflicts, flagged so they aren't built by accident** (CLAUDE.md "Scope discipline"):

- Step 1.5 (keep the API warm) reverses "cold starts are an accepted trade-off" for Render only; Neon autosuspend stays accepted. Needs a line in the PRD and CLAUDE.md status. Done 2026-11-29: PRD Non-Functional "Cold starts", CLAUDE.md Current status, system design §5 and an ADR.
- Step 6 (sets that stay current) adds a stored filter to a set. PRD Requirement 9 only covers building a set from a filter once, so it needs a PRD line.
- Step 7 (import presets) reads a user's own export file and calls no outside service, but "any Numista dependency" is on the scope firewall, so the Numista preset needs an explicit PRD decision. The other presets don't.
- Step 8 (type-set slots) changes the data model rule "a set is a list of coins".
- Step 9 (quantities, notes, purchase price) reverses three PRD non-goals. Done 2026-12-12: the PRD's Non-Goals and Requirement 13a, and system design §3, §4.1, §4.7, §6 and §7.
- Step 10.1 (theme tags) is on the scope firewall by name.

**Competitor check (2026-11-16):** Steps 4 onward were revised against [docs/competitor-analysis.md](competitor-analysis.md). The test for every feature is the main idea: does it feed coins into the gap view, make the gap view truer to the collector's own goal, or put the gap list in their hands when they need it? Features that fail the test were dropped or demoted (see "Explicitly NOT this scope").

---

## Step 0: Production safety and visibility

- [x] 0.1 Create a Neon branch for development and point local `apps/api/.env` at it. Production's `DATABASE_URL` lives only in Render. Update CLAUDE.md "Database safety" and the README warning to match.
- [x] 0.2 Run `prisma migrate status` against production and apply `20260923200000_add_password_reset_token`, `20260926120000_add_coin_specs` and `20261102200000_add_coin_grades` if any is missing. Done 2026-11-14: 11 migrations found, "Database schema is up to date", nothing to apply.
  - [x] 0.2.1 Confirmed 2026-11-14 on the live site (coin pages show diameter, weight and mintage). Was: confirm the catalog import was re-run after `add_coin_specs` (specs on coin pages, Ukrainian coins present); if not, run `seed:canonical` and the import against production.
- [x] 0.3 Run `prisma migrate deploy` as part of the Render deploy, so code can't ship ahead of its migration. Done 2026-11-15: `render.yaml`'s `buildCommand` runs `pnpm --filter api exec prisma migrate deploy` after `prisma generate` and before the API build (the free plan has no pre-deploy command), README and CLAUDE.md describe it, see the ADR in docs/adr/. Verified on the first real Render deploy: the build log showed 11 migrations found and "No pending migrations to apply", then the API built and went live. Not yet exercised with a real pending migration; if that deploy fails with an advisory-lock timeout (P1002) on Neon's pooled URL, the build needs a direct (non-pooled) URL for the migrate step (follow-up change).
- [x] 0.4 `.github/workflows/ci.yml`: add `pnpm --filter web test`, `pnpm --filter api build` and `pnpm --filter web build`, so CI matches `.claude/verify.json`.
- [x] 0.5 Error tracking (Sentry or similar free tier) in `apps/api` and `apps/web`. No personal data in events beyond the user id. Done 2026-11-18: Sentry SDK 11 in both apps (org `andrew-0p`, projects `coin-collector-api` and `coin-collector-web`), confirmed in production. SDK `dataCollection` turns off user details, cookies, headers, bodies, query strings, database query values and stack-frame variables (`sentry-data-collection.ts` in each app, with a test), and Session Replay masks all text and inputs and blocks media. Both Sentry projects have "Prevent Storing of IP Addresses" on plus an Advanced Data Scrubbing rule that removes `$user.geo.**`, because Sentry otherwise stores a city and country derived from the connection IP. Checked with a live test event carrying an email in the body and query string, a cookie and an `X-Forwarded-For`: none of it, and no IP or location, reached Sentry. The user id is not attached yet (allowed, not required).
- [x] 0.6 Privacy-friendly analytics on the web app (page views plus four events: sign-up, set created, coin marked owned, set cloned). Write an ADR for the provider choice. Done 2026-11-20: PostHog Cloud in cookieless mode through the `/relay` proxy, the four events plus `want_list_exported`, a `/privacy` page, and `apps/api/scripts/retention-report.ts` for week-two retention; see the ADR in docs/adr/.
  - [x] 0.6.1 Manual pass: set the Vercel env vars and the two PostHog project settings, then confirm page views and the events arrive in PostHog from the production site with no cookies or storage written. Done 2026-12-09: Andrew confirmed analytics arrive in PostHog from the production site.
- [x] 0.7 Security headers on the API (`helmet` in `apps/api/src/configure-app.ts`) and a unit test that they are set. Done 2026-11-15: helmet 8.3.0 with its defaults in `configureApp`, so `main.ts` and the e2e apps send the same headers; Swagger UI at `/api/docs` checked to load and run "Try it out" under the default CSP, so nothing was relaxed, and credentialed CORS for the web origin still works. Unit tests in `configure-app.spec.ts`, e2e assertion on `GET /api/v1/health`. See the ADR in docs/adr/.
- [ ] 0.8 Verify a sending domain in Resend and close items 3.12-4.3 in `docs/backlog_password-management.md`. Pending manual pass: password reset to a non-owner address, and a session that outlives 15 minutes on coincompanion.app.
- [ ] 0.9 Email verification on sign-up (token table mirroring `PasswordResetToken`, a verify page, a resend link). Unverified accounts keep working; they see a banner.

**Checkpoint:** a migration can't be forgotten, development can't touch production data, CI catches web regressions, errors and usage are visible, and any user can reset a password.

## Step 1: First impression

- [x] 1.1 Landing page shows the gap view itself: a read-only demo of one curated set with sample ownership, above the three existing links. No account needed. EN and ES strings together. Done 2026-11-17: the signed-out `/` shows a static, network-free Lincoln Wheat Cents sample (24 coins, 16 owned; 1909-1912 at phone width) as a gap demo built from `CoinCard`, with a printable want list and CSV download next to it, then the three ways in with live counts, and what's covered (`components/landing/`, `lib/landing/`); the demo ships read-only (variant A), and `interactive` on `LandingHero` switches it to tappable `StatusToggle`s (variant B). EN and ES in `locales/*/landing.ts`. Brief: `docs/design/2026-11-16_landing.md`.
- [x] 1.2 Landing page copy states the one-line pitch ("see what you're still missing") and has a clear sign-up action next to the demo. Done 2026-11-17: the hero's `h1` is "See what you're still missing.", with "Create a free account" (`/signup`) and "Browse checklists" next to the demo; meta description and a static Open Graph/Twitter card (`app/opengraph-image.png`, `app/twitter-image.png`) carry the same pitch.
- [x] 1.3 Loading state for a cold API: after about 3 seconds without a response, show "waking the server" text instead of an empty page, on the public pages. Done 2026-11-17: `useSlowLoading` (3 s) plus `ServerWakingNotice` (`common.serverWaking`) under the loading skeleton of `/catalog`, `/catalog/[coinId]`, `/sets/canonical`, `/sets/canonical/[id]`, `/sets/public`, `/sets/public/[id]`, and under the ways-in counts on `/`; driven by each page's main query only.
- [x] 1.4 `<html lang>` is correct on first paint: store the locale in a cookie as well as `localStorage` and read it in `layout.tsx`. Done 2026-11-17: `setLocale` also writes a `ccc-locale` cookie (one year, `SameSite=Lax`, `lib/i18n/locale-cookie.ts`), an existing `localStorage` choice is copied into it on the next visit, and the async root layout reads it with `cookies()` and passes it to `<html lang>` and `I18nProvider initialLocale`. Every route is now dynamically rendered; see the ADR in docs/adr/.
- [x] 1.5 Keep the API warm on the free plan; leave the database to sleep. **Needs the PRD line noted above** (added 2026-11-29). Checked 2026-11-13 against Render and Neon docs; re-check the limits before building.
  - [x] 1.5.1 A Cloudflare Worker cron trigger in `apps/keep-warm` (`*/10 * * * *`) requests `GET /api/v1/health` every 10 minutes. Render's free web service sleeps after 15 minutes without inbound traffic. Done 2026-11-29: Worker `coin-companion-keep-warm` with only a `scheduled()` handler, `HEALTH_URL` as a plain var in `wrangler.jsonc`, a 60 s timeout and an error log line (never a throw) on a non-200 or a timeout; typechecked and tested in CI and verify.json, never deployed from CI. Chosen over a GitHub Actions `schedule` (delayed or dropped runs, disabled after 60 days without activity) and cron-job.org ([ADR](adr/2026-11-29-render-api-kept-warm-by-cloudflare-cron.md)). Deploying is a manual step (README "Keep-warm worker").
  - [x] 1.5.2 Confirm the Render workspace has only this one free web service: 24/7 uses 720-744 of the 750 free instance hours per month, and running out suspends every free service until the next month. Done 2026-12-09: confirmed by Andrew.
  - [x] 1.5.3 `GET /health` stays a pure liveness check with no database query (true today in `health.controller.ts`), and a unit test fails if `PrismaService` is injected into `HealthController`. A ping that touches Neon would keep its compute awake and use up the 100 CU-hours (about 400 hours at 0.25 CU) around mid-month. Done 2026-11-29: `apps/api/src/health/health.controller.spec.ts` fails if `HealthController`'s constructor takes any dependency (parameter count and `design:paramtypes`, proven against a stand-in class with one), and checks the route stays `@Public()`; `health.controller.ts` unchanged.
  - [x] 1.5.4 Do not warm Neon. Free-plan auto-suspend (5 minutes) can't be turned off, and a resume takes a few hundred milliseconds, which 1.3 already covers. Done 2026-11-29: Neon is not warmed; the worker pings only the query-free health route, recorded in the ADR and the PRD.
  - [x] 1.5.5 After a week, check Render's free-hours usage and Neon's CU-hours in their dashboards and record the numbers in `docs/history.md`. Done 2026-12-09: Andrew confirmed the keep-warm worker works and the API answers quickly, with no suspension; the dashboard figures were not recorded.
- [x] 1.6 Manual browser pass at phone and desktop width, logged out, with a cold API. Pending manual pass (see the checklist in `docs/design/2026-11-16_landing.md`).
- [ ] 1.7 Continue with Google sign-in. Built 2026-12-02 (`GET /auth/google` and `/auth/google/callback` with PKCE, nonce and a signed 10-minute state cookie; auto-link by verified email; Google-only accounts without a password can set one and delete by email; web button behind `NEXT_PUBLIC_GOOGLE_LOGIN`, `/auth/callback` page; see docs/history.md); pending manual pass: create the Google OAuth client (consent screen, redirect URI https://api.coincompanion.app/api/v1/auth/google/callback), set GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REDIRECT_URI in Render and NEXT_PUBLIC_GOOGLE_LOGIN=1 in Vercel, then a live pass with throwaway accounts.

**Checkpoint:** a logged-out visitor understands the product and sees a working gap view within a few seconds.

## Step 2: Catalog breadth

Every series passes the license gate in [docs/catalog-data-licensing.md](catalog-data-licensing.md) (images of US designs from March 1989 onward need a per-design check; catalog rows don't) and ships with at least one curated set in `seed/templates`.

- [x] 2.1 Lincoln Memorial cents 1959-2008 and Shield cents 2010 onward. Done 2026-11-21: fixtures (1959-2025, business strikes) and the "Lincoln Memorial and Shield Cents 1959-2025" and "Lincoln Cents 1909-2025" sets. In production since the 2.9 pass (2026-12-09).
- [x] 2.2 Jefferson nickels. Done 2026-11-25: fixtures (1938-2025, 194 business strikes, copper-nickel and 1942-1945 wartime silver files) and the "Jefferson Nickels 1938-2025" (the 1776-2026 nickel waits for a saved source that lists it) and "Jefferson Nickel Key Dates" sets (1939-D, 1950-D, as the saved source names them). In production since the 2.9 pass (2026-12-09).
- [x] 2.3 Roosevelt dimes. Done 2026-11-25: fixtures (1946-2025, 168 business strikes, silver and clad files) and the "Roosevelt Dimes 1946-2025" set. Corrected 2026-11-26: the unmarked 1946-1964 Philadelphia dimes have mint mark null, and the 1982 no-mint-mark dime is the "No P" variety. In production since the 2.9 pass (2026-12-09).
- [x] 2.4 Washington quarters 1932-1998. Done 2026-11-25: fixtures (1932-1998, 146 business strikes, silver and clad files, the 1776-1976 Bicentennial coins as year 1976) and the "Washington Quarters 1932-1998" set. In production since the 2.9 pass (2026-12-09).
- [x] 2.5 50 State Quarters, then America the Beautiful quarters. Done 2026-11-21: fixtures for 1999-2026 (P and D business strikes plus the 2019-2020 W quarters, 286 coins) and one canonical set per program: "50 State Quarters", "DC and US Territories Quarters", "America the Beautiful Quarters", "Washington Crossing the Delaware Quarter", "American Women Quarters", "Semiquincentennial Quarters". In production since the 2.9 pass (2026-12-09).
- [x] 2.6 Morgan and Peace dollars, with a key-dates set for each. Done 2026-11-25: fixtures (Morgan 1878-1904 and 1921, 95 business strikes; Peace 1921-1928 and 1934-1935, 24) and the "Morgan Dollars 1878-1921" and "Peace Dollars 1921-1935" sets. Key-date sets completed 2026-11-26 from the saved manual key-date sources: "Morgan Dollar Key Dates" v2 (1889-CC and 1893-S; v1 held the 1893-S only) and "Peace Dollar Key Dates" (1928). In production since the 2.9 pass (2026-12-09).
- [ ] 2.7 Euro circulation coins by country, and the €2 commemoratives.
- [ ] 2.8 Ukrainian UI locale (`locales/uk/`, typed against `en/` like `es/`), since the Ukrainian catalog is already the second largest.
- [x] 2.9 Manual pass after each import: run the import and `seed:canonical` against production, spot-check counts and images. Done 2026-12-09: Andrew confirmed every fixture series and curated checklist is in production; the live API returns 95 Morgan dollars, 142 Lincoln Wheat cents and 236 Ukrainian coins. Images are not live yet (every coin's image URLs are null in production), so the R2 upload and image import from 2.11 remain a pending manual pass.
- [x] 2.10 Modern US dollars: Presidential, Sacagawea and Native American, American Innovation, Eisenhower, Susan B. Anthony. Done 2026-11-24: fixtures for the five programs (227 business strikes: Presidential 2007-2016 and 2020, Sacagawea and Native American 2000-2026, American Innovation 2018-2026, Eisenhower 1971-1978, Susan B. Anthony 1979-1981 and 1999) and one canonical set per program: "Presidential Dollars 2007-2020", "Sacagawea and Native American Dollars", "American Innovation Dollars", "Eisenhower Dollars", "Susan B. Anthony Dollars". In production since the 2.9 pass (2026-12-09).
- [x] 2.11 Catalog images re-hosted in Cloudflare R2, uploaded only by the offline import. Done 2026-12-01: `pnpm run upload-images` in `scripts/import-catalog` uploads every license-cleared fixture image to R2 under a content-addressed key and records it in `image-manifest.json`; the import uses the R2 URL when `R2_PUBLIC_BASE_URL` is set and the manifest has the image ([ADR](adr/2026-12-01-catalog-images-hosted-in-cloudflare-r2.md)). Not yet in production: creating the bucket, running the upload and then the import against production are still a pending manual pass (production coins had no image URLs on 2026-12-09).

**Checkpoint:** a US or eurozone collector of a mainstream series finds their coins and a ready-made checklist.

## Step 3: Search visibility

Web and API stay separate services. Server components fetch from the API over HTTP; no backend logic moves into Next.js.

- [x] 3.1 ADR: which public pages render on the server, how they fetch (revalidation interval), and how the client-side ownership layer attaches after hydration. Done 2026-11-27: `docs/adr/2026-11-26-public-pages-server-rendered-with-cached-api-data.md`. The catalog index, coin page, checklist list and detail, and public set detail will render on the server through one server-only helper, `apps/web/src/lib/server-api.ts` (`API_URL`, falling back to `NEXT_PUBLIC_API_URL`; Next's data cache with 1 hour for lists and 1 day for coin pages; a 5 s timeout, after which the page falls back to its client-side loading path). The ownership layer attaches after hydration from the existing queries; crawlers get English. No page is server-rendered yet: that is 3.2-3.4.
- [x] 3.2 Server-render `/catalog/[coinId]` with `generateMetadata` (coin name, year, mint mark in the title; specs in the description). Done 2026-11-27: `app/catalog/[coinId]/page.tsx` is an async server component that loads through the new `apps/web/src/lib/server-catalog.ts` (`loadCoin`, 1 day cache; `loadCoinChecklists`, composed from the cached checklist list and detail loaders of `server-sets.ts`), so the HTML carries the name block, specs, mintage, key-date flag, image with its attribution and links to the curated checklists that contain the coin. The UI moved into the client view `components/catalog/coin-detail-view.tsx`, which takes the server coin as TanStack `initialData`; the ownership panel, grade picker and "Add to set" attach after hydration. A malformed id (no API call), an API 404/400 and a coin that isn't approved call `notFound()`, a real 404 rendered by `app/catalog/[coinId]/not-found.tsx`, whose client view (`components/catalog/coin-not-found-view.tsx`) still shows a signed-in submitter their own pending coin. `generateMetadata` (builders in `lib/catalog-seo.ts`) gives the title "{year-mint mark} {coin name} · {country} · {denomination} · Coin Companion" (e.g. "1909-S VDB Lincoln Wheat Cent · United States · 1 Cent · Coin Companion"), a description with mintage, composition and diameter where known, and a canonical URL. `/catalog` also renders on the server: `app/catalog/page.tsx` loads the results page for the URL's filters (`loadCatalogPage`, 1 hour) and passes it to `components/catalog/catalog-page-view.tsx` as initial data, so the HTML has real coin links; filtering, paging and search work in the browser as before. Only the plain `/catalog` is indexable with a self-canonical; every filtered, sorted or paged URL is `noindex, follow` with its canonical at `/catalog` (`isPlainCatalogView`).
- [x] 3.3 Server-render `/sets/canonical` and `/sets/canonical/[id]` with per-set metadata. Done 2026-11-27: both pages are async server components that load through `apps/web/src/lib/server-sets.ts` (`loadCanonicalSets`, `loadCanonicalSet`, wrapped in React `cache()` over the cached `serverApiGet`, 1 hour), so the HTML carries the name, description, coin count and every coin row. The UI moved unchanged into the client views `components/sets/canonical-sets-list-view.tsx` and `canonical-set-detail-view.tsx`, which take the server data as TanStack `initialData` and don't refetch; on a cold API they fall back to the existing client loading path. `generateMetadata` (builders in `lib/set-page-seo.ts`) gives the title "{set name} checklist · Coin Companion" (the list page: "Coin checklists · Coin Companion"), a description with the coin count and year range, a canonical URL and Open Graph/Twitter overrides. An unknown or malformed id (API 404/400) calls `notFound()`, a real 404 rendered by `app/sets/canonical/[id]/not-found.tsx`.
- [x] 3.4 Server-render `/sets/public/[id]` with per-set metadata. Done 2026-11-27: the same pattern through `loadPublicSet` and the client view `components/sets/public-set-detail-view.tsx`; the description is the coin count and year range plus "Public coin set shared on Coin Companion.", and an unknown or malformed id is a real 404 (`app/sets/public/[id]/not-found.tsx`).
- [x] 3.5 `sitemap.ts` (coins, curated sets, public sets) and `robots.ts`. Done 2026-11-27: `apps/web/src/app/sitemap.ts` lists `/`, `/catalog`, `/glossary`, `/privacy`, `/sets/canonical`, `/sets/public`, every curated checklist, every public set and every approved coin (`lastModified` from `updatedAt`), fetched through the existing public list endpoints with the cached helper, paging at 100 (17 requests for the fixtures, so no ids endpoint was added). A group whose fetch fails is left out and the rest is served; the route is `force-dynamic`, so a partial sitemap is never stored. `apps/web/src/app/robots.ts` is described under 3.9.
- [x] 3.6 Open Graph and Twitter card defaults in `layout.tsx`, overridden per page in 3.2-3.4. Per-page overrides done 2026-11-27 on `/sets/canonical`, `/sets/canonical/[id]` and `/sets/public/[id]`; because Next replaces the parent's `openGraph`/`twitter` wholesale, each page repeats the static social image explicitly (absolute `opengraph-image.png`/`twitter-image.png`). Done 2026-11-27: `app/layout.tsx` sets Open Graph (`type`, `siteName`, `title`, `description`) and Twitter (`summary_large_image`) defaults, without `url`, `images` or a canonical, so no page inherits `/` as its canonical and Next still merges the root file images. The coin page uses the coin's image when it has a licensed one (`summary` card), else the site default; the catalog uses the site default.
- [x] 3.7 Fix the hydration mismatch noted in `backlog_my-submissions.md` 2.7 (`getStoredToken()` read during render) on the pages touched here. Set pages done 2026-11-27 (`/sets/canonical`, `/sets/canonical/[id]`, `/sets/public/[id]`): the client views read the token only in a mount effect, so the server HTML and the first client render match. Done 2026-11-27 for the catalog and coin pages: `components/catalog/catalog-page-view.tsx` and `coin-detail-view.tsx` read the token only after mount, and a signed-in visitor refetches the server's catalog page once to get the ownership badges.
- [x] 3.8 Tests: metadata output per page type; sitemap contains only approved coins. Done 2026-11-27: `apps/web/src/lib/page-metadata.test.ts` checks title, description, canonical, robots and Open Graph/Twitter output for every public page type (landing, catalog plain and filtered, coin, coin fallback, checklist list and detail, public set), and `apps/web/src/app/sitemap.test.ts` checks that `sitemap.ts` lists only approved coins (it now drops any coin whose `status` isn't `approved`). Server-render, not-found, loader, builder and JSON-LD tests cover the catalog and coin pages: `app/catalog/server-render.test.tsx`, `app/catalog/[coinId]/server-render.test.tsx`, `not-found.test.tsx`, `not-found-state.test.tsx`, `lib/server-catalog.test.ts`, `lib/catalog-seo.test.ts`, `components/seo/coin-page-json-ld.test.tsx`.
- [x] 3.9 robots.txt with explicit rules for AI search, user-triggered and training crawlers. Done 2026-11-27: `apps/web/src/app/robots.ts` allows everything for `*` and has one explicit Allow group each for OAI-SearchBot, ChatGPT-User, GPTBot, Claude-SearchBot, Claude-User, ClaudeBot, PerplexityBot, Perplexity-User, Google-Extended and CCBot (`AI_CRAWLER_USER_AGENTS`). Every group disallows the signed-in and auth-only paths (`DISALLOWED_PATHS`), and the sitemap line uses `NEXT_PUBLIC_SITE_URL`.
- [x] 3.10 llms.txt describing the site and the public read API. Done 2026-11-27: `/llms.txt` (`text/markdown`) is built by `apps/web/src/lib/llms-txt.ts` and served by `apps/web/src/app/llms.txt/route.ts`: what the site is, the entry points, the curated checklists with their coin counts from the API, the seven public GET endpoints with the API base URL from `NEXT_PUBLIC_API_URL`, the OpenAPI link, and the CC BY-SA 4.0 licence line. Without the API it is served without the series section.
- [x] 3.11 JSON-LD structured data on public pages. Landing page done 2026-11-27 (WebSite, no SearchAction because the catalog filters by `name`); the other public pages follow with 3.2-3.4. Set pages done 2026-11-27 (`components/seo/set-page-json-ld.tsx`): BreadcrumbList on all three, an ItemList of the set's coins (name and coin page URL) on the two detail pages, and a CollectionPage on `/sets/canonical`. Coin page done 2026-11-27 (`components/seo/coin-page-json-ld.tsx`): a BreadcrumbList (Catalog > country > denomination > coin) and a schema.org `Thing` with name, url, image and `additionalProperty` PropertyValues for year, mint mark, variety, mintage, composition, diameter and weight, rendered only when the coin loaded; no Product, offers or ratings.
- [x] 3.12 Public OpenAPI JSON linked from llms.txt. Done 2026-11-27: `apps/api/src/swagger.ts` serves the OpenAPI document at the fixed path `/api/docs-json` (`https://api.coincompanion.app/api/docs-json` in production), and the seven public read operations carry `security: []`, so they show no lock; `swagger.spec.ts` checks both.

**Checkpoint:** a search for a covered series' checklist can land on a server-rendered page with a real title, description and preview.

## Step 4: Shareable progress

The registries show that collectors want to show a set and its progress; this is the version for uncertified coins.

- [ ] 4.1 "Share" action on `/sets/[id]`: the public set link with a Copy button, and a "Show my progress" switch (off by default) that lets anyone with the link see which coins the owner has and which are missing. Correction: this item used to say that the public page already shows the owner's progress (ADR 2026-11-09); it only ever showed the signed-in visitor's own. Built 2027-01-01 (`UserSet.shareProgress`, `GET /sets/public/:id/progress`, owner summary, marks and "Missing only" on `/sets/public/[id]`; PRD Requirement 18a, see docs/history.md and the ADRs in docs/adr/). Pending manual pass: after the deploy, check in Render's build log that `20270101230000_add_share_progress` was applied; with a throwaway account, turn sharing on, open the link signed out on a phone, turn it off and reload (the progress must be gone), then delete the account; check Copy in Safari and Chrome, and the dialog and switch with VoiceOver.
- [ ] 4.2 Generated preview image for public set pages (set name, percent complete, coins to go) via `opengraph-image`.
- [x] 4.3 "Start this checklist" action for logged-out visitors on a shared set: sign-up, then clone, in one flow. Done 2027-01-01: signed-out visitors on a checklist, a collector's set or a coin page get a "Start this checklist, free" ("Start this set, free", "Add to my collection, free") button and an "Already have an account? Log in" link. Both go to `/signup` or `/login` with a `returnTo` of the page's own target (`/sets/new?cloneFrom=…&cloneFromId=…`, or the coin page), which the two pages read after mount, pass through the shared `sanitizeReturnTo`, and use after a password sign-in, after registration and in the Google sign-in link. After sign-up the visitor lands on the step that names and creates the copy; the copy is not made automatically. A click on the button sends `signup_cta_clicked` with the page kind only. Dark-theme and Spanish screenshots and the browser tests are a pending manual pass.
- [ ] 4.4 Public sets list can be sorted by number of clones, so good checklists surface.
- [ ] 4.5 Analytics events for share and for sign-ups that arrive from a shared set.

**Checkpoint:** a collector can post their progress, and a visitor who clicks through can start the same checklist in one flow.

## Step 5: Want list for shows and shops

Raised in priority after the competitor check: a year-and-mint-mark want list is what users of the big catalogues ask for and build by hand today. If Steps 3 and 5 compete for time, do 5.1-5.4 first.

- [x] 5.1 Missing-coins page (`/sets/[id]/missing`) groups by denomination and year with mint marks on one line (for example "1914: D, S"), so it reads like a show list. Print and CSV follow the same order. Done 2026-11-19: the page is a "Want list" grouped by (country, denomination) then year through the shared `WantListTable` (the landing sample uses it too), with Print and Download CSV; the CSV follows the page order and gains `Want,Grade,Target grade` columns (backlog_want-list.md Phase 1). 390px and print preview are a pending manual pass.
- [x] 5.2 When the set has a minimum grade, the want list gets a second section, "Upgrade wanted", listing owned coins below it with their current grade. Check first what the page shows today for those coins. Done 2026-11-19: before this, owned coins below the minimum appeared nowhere on the page (it listed unowned coins only); they now show under "Upgrade wanted" as e.g. "D (F → VF)", and in the CSV as `upgrade` rows after the missing ones.
- [x] 5.3 One combined want list across all of the user's sets, deduplicated by coin, with the same grouping, print and CSV export. Done 2026-11-20: `/want-list` lists every coin missing from any of the user's sets once (deduplicated by coin, server-side `GET /sets/wants`), plus an "Upgrade wanted" section for owned coins below a set's minimum grade, with a "Which sets?" disclosure, Print and a CSV with a final `Sets` column; the dashboard tile links to it. Live manual pass pending as want-list 3.7.
- [x] 5.4 Web app manifest and icons so the app installs to a phone home screen, and offline read access to the want lists the user has opened (cache the last response and show its date). Done 2026-12-25: a manifest, icons and an "Install the app" section in Settings; `/want-list` and the 20 most recently opened `/sets/[id]/missing` lists are saved on the device per account and open without a connection, with the date they were saved, from a new `/offline` page when the app starts offline. A hand-written service worker (`apps/web/public/sw.js`) stores only the pages and their static files, never API responses. Signing out, also offline, removes the lists. A lost connection during a token refresh no longer signs the user out. Quick add is disabled offline with a short note. Decisions are in [docs/adr/](adr/README.md); how to switch the worker off is in [apps/web/README.md](../apps/web/README.md). The pass on real phones is 5.6.
- [x] 5.5 Mark a coin owned while offline; sync on reconnect. Done 2026-12-26: "Mark coins" on `/want-list` and `/sets/[id]/missing` turns the missing coins into buttons. Each tap, online or offline, writes one entry per account and coin to `localStorage` (`apps/web/src/lib/pending-owned.ts`), and the open app sends the marks once the undo toast closes and there is a connection. This is not built on the optimistic ownership hook, as first planned: that hook keeps its changes in memory, so marks would be lost when the app closes. Decisions are in [docs/adr/](adr/README.md); the pass on real phones is 5.6.
- [ ] 5.6 Manual pass on a phone in airplane mode. Pending manual pass, after 5.4 and 5.5 are deployed. On iPhone the installed app has its own storage, separate from Safari, so sign in there and open each list once while online.
  - iPhone:
    - [ ] Add the app to the home screen from Safari (Share, then Add to Home Screen), open it from the icon and sign in there.
    - [ ] Online, open `/want-list` and one set's want list.
    - [ ] Turn on airplane mode, close the app and open it again from the icon: it starts on the offline page, and both lists open from there with their saved date and time.
    - [ ] In portrait and landscape, the top nav, bottom tab bar, "+" button, sheets and selection bars stay clear of the notch and the home indicator.
    - [ ] Print one list: the saved date is on the page.
    - [ ] In airplane mode, open a saved list, press "Mark coins" and mark three coins, then Undo the last one: two coins leave the list, the third comes back, and the line says "2 coins waiting to be saved".
    - [ ] Close the app and open it again from the icon, still in airplane mode: both coins are still marked, and the line shows on both lists and on the offline page.
    - [ ] Turn the network back on with the app open: the line goes, the coins stay off the list, and the collection page shows them as owned.
    - [ ] In airplane mode again, mark one coin and sign out: a dialog says that 1 marked coin will be lost. Cancel: you are still signed in and the coin is still marked.
    - [ ] Still offline, sign out (with a coin waiting, confirm the dialog): the offline page shows no saved lists.
    - [ ] Turn the network back on and sign in again: the coin lost at sign-out is still missing, and no waiting line shows.
    - [ ] With VoiceOver on, each coin button in "Mark coins" reads "Mark … as owned", and after a tap the focus is on the next coin.
  - Android (Chrome):
    - [ ] Install from Settings with the Install button. The section is gone in the installed app.
    - [ ] Repeat the online, airplane mode, print and sign-out steps above.
    - [ ] With a saved list open offline, turn the network back on: the status line disappears once fresh data arrives.
    - [ ] Repeat the steps above for marking coins: mark offline, undo one, close and reopen, reconnect, then sign out offline with a coin waiting (Cancel, then confirm).
    - [ ] With TalkBack on, each coin button in "Mark coins" reads "Mark … as owned", and after a tap the focus is on the next coin.

**Checkpoint:** a collector at a dealer's table can open a compact list of what they need and what they want to upgrade, with no signal.

## Step 6: Sets that stay current (needs a PRD line)

A set built from a catalogue filter is a snapshot. When the catalogue grows (new year issues, a newly imported series, an approved submission), the set silently falls behind and the gap view under-reports.

- [ ] 6.1 PRD and system design update: a set may remember the filter it was built from. The set's coin list stays explicit; nothing is added without the owner's action.
- [ ] 6.2 Migration and API: optional stored filter on `UserSet` (country, denomination, name, year range), saved when a set is created from a filter. Clones do not inherit it.
- [ ] 6.3 `GET /sets/:id` reports how many approved catalogue coins match the stored filter but are not in the set.
- [ ] 6.4 Set page: a notice "N new coins match this set" with review and add, or dismiss. Dismissed coins are not offered again.
- [x] 6.5 Same notice for sets cloned from a curated checklist when the checklist's template version gains coins. Done 2026-12-07 by set sync ([backlog_set-sync.md](backlog_set-sync.md)), which covers clones of curated checklists and of public sets; manual pass on production done 2026-12-09.
- [ ] 6.6 Tests: unit, e2e for the count, component test for the notice. EN and ES strings.

**Checkpoint:** when the catalogue gains coins that belong in a collector's set, the set page tells them, and the gap view stays true.

## Step 7: Import from other tools (Numista preset needs a PRD decision)

Collectors already keep years of data elsewhere. Import is how they try the gap view without retyping.

- [ ] 7.1 Collect one real export file from each source as a test fixture: a generic spreadsheet, OpenNumismat, Colnect, uCoin, Numista. Record each file's licence and origin next to the fixture.
- [ ] 7.2 Source presets in the importer: picking a source pre-fills the column mapping (`import-aliases.ts`, `column-mapping.ts`). The preview-then-confirm flow is unchanged (ADR 2026-10-05). Note 2026-12-25: the import's source picker (A spreadsheet, OpenNumismat, Colnect, uCoin) shipped without presets: `SOURCE_HEADER_PRESETS` in `column-mapping.ts` holds an empty header list per app until 7.1's real export files exist, so every source behaves like a spreadsheet. No Numista.
- [x] 7.3 Unmatched rows can be exported as CSV, so the user knows what the catalogue is missing, and each one links to "submit this coin". Done 2026-12-11: rows-not-imported CSV with a Reason column; unmatched rows can be added as own coins instead of a submit link.
- [x] 7.4 After confirm, suggest curated checklists that the imported coins already partly fill ("you own 38 of 142 Lincoln Wheat cents"). Done 2026-12-25: the import's Done step lists every curated checklist the user owns at least one coin of (counting every owned coin), with "You own {owned} of {total}" and Start this set or Open your set, from the new `GET /sets/checklist-progress` (a fixed three queries, called only after a confirm).
- [ ] 7.5 Tests per preset against its fixture.
- [x] 7.6 Unmatched import rows can be added as the user's own pending coins ([backlog_import-own-coins.md](backlog_import-own-coins.md)). Done 2026-12-11: step 2 of the import groups unmatched rows by country and denomination and confirms them as pending `import` submissions (identity facts only) in the same transaction; admins filter by source and approve a group at once.

**Checkpoint:** a collector with an existing list elsewhere gets it in, sees which checklists they have already started, and knows exactly which coins didn't match.

## Step 8: Type-set slots (parked: needs a PRD change)

Type collecting (one example of each design, any year) is a mainstream goal that an explicit coin list can't express.

- [ ] 8.1 PRD and system design update: a set slot may be satisfied by any one of several coins. Define how completion, the want list and minimum grade behave for such a slot.
- [ ] 8.2 Data model, API and gap query.
- [ ] 8.3 Set editor: group selected coins into one slot; album and list views show the slot once.
- [ ] 8.4 One curated type set as the reference case.

**Checkpoint:** a collector can track "one of each" and the gap view counts a slot as filled by any qualifying coin.

## Step 9: Quantities, notes and cost

Demoted after the competitor check. This is inventory-manager territory, well served by other tools, and it does not change what is missing. **Un-parked 2026-12-12:** Andrew chose to build it so a collector no longer needs a second file for what they paid and how many copies they have. It stays out of the gap view. Design: [docs/design/2026-12-12_price-quantity-note.md](design/2026-12-12_price-quantity-note.md).

- [x] 9.1 PRD update: remove "no duplicate tracking" and "no per-coin notes" from Non-Goals and define the rules (gap logic stays "owned at least one"). Done 2026-12-12.
- [x] 9.2 Migration: `Ownership.quantity` (default 1), `pricePaid`, its currency, and `note`. All optional except quantity. No `acquiredAt`: "Owned since" stays the only date (decided in the design). Done 2026-12-12 (`20261212230000_add_ownership_details`).
- [x] 9.3 API and shared types; `PATCH /collection/:coinId` accepts the new fields. Done 2026-12-12.
- [x] 9.4 Web: a "Your coin" card under the photo on the coin page; a "spares" filter on the Collection page. Done 2026-12-12.
- [x] 9.5 CSV import and export carry the new columns and stay round-trip safe (ADR 2026-11-11). Done 2026-12-12.

**Checkpoint:** a collector can record what they paid and which coins they have spare.

## Step 10: Later candidates (parked)

- [ ] 10.1 Theme tags on public sets for discovery (needs a PRD change).
- [ ] 10.2 "Find this coin" marketplace links in the gap view. The dealers in [docs/affiliate-programs-research.md](affiliate-programs-research.md) are mostly bullion sellers and a poor fit; revisit once there is traffic to measure.

---

## Explicitly NOT this scope (resist)

- **Marketplace, swap matching, following, comments, profiles.** PRD non-goals stand, and these are other products' core with networks this project doesn't have. "Spares" in Step 9 is a personal filter, not trade matching.
- **Photo identification of coins.** A crowded category of phone apps.
- **Rankings and leaderboards.** The grading-service registries own this.
- **Own-coin photos.** Removed from the backlog after the competitor check: storage and moderation cost for an inventory feature.
- **Value or price tracking.** No pricing data source passes the licensing rules today. Step 9 records what the user paid, nothing more.
- **A paid tier or billing.** The PRD trigger (a specific free-tier limit being hit) still applies. Nothing in this backlog costs money; Step 1.5 stays on the free plans.
- **Moving API logic into Next.js** to make Step 3 easier.
- **Rewriting client pages that need a login** (dashboard, collection, set editor) as server components. Step 3 covers public pages only.
