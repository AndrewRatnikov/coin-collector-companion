# Coin Collector Companion — System Design

**Author:** Andrew Ratnikov | **Date:** 2026-07-19 | **Status:** Draft | **Based on:** `prd_v2.md`

## 1. Requirements Recap

**Functional (from PRD):** anonymous catalog + canonical-set browsing; auth-gated collection and set management; set building by filter (year/country/denomination/coin name), by manual pick, or by cloning a canonical set or another user's public set; per-coin owned/not-owned status, settable from any set view but always global to the user; gap list + completion % per set; catalog sourced from open data (Wikipedia/US Mint/Wikimedia Commons) for v1, Numista demoted to optional future enrichment; user-created sets public by default in v1, no per-set privacy control (PRD Requirement 18); no theme/subject tagging in v1 (PRD Requirement 15); logged-in users can submit a coin missing from the catalog, held as `pending` (invisible to public browse) until manually reviewed, but usable in the submitter's own sets immediately (PRD Requirement 19, added 2026-07-25 — see §4.7).

**Non-functional / constraints:** solo developer, few-weeks timeline, must run inside Neon/Render/Vercel free tiers — designed for personal use and small-scale testing, not real multi-tenant load — pnpm monorepo already started (NestJS API, Next.js web, both TypeScript), reuse existing code rather than restart.

**Decisions locked in this pass:**
| Area | Decision |
|---|---|
| Auth | Hand-rolled JWT (bcrypt + Passport), restored from v1 — Neon Auth passed over for being still in Beta |
| ORM | Prisma 7 with the `@prisma/adapter-pg` driver adapter (node-postgres); client generated into `apps/api/src/generated/prisma` |
| API style | REST |
| Catalog data source | Open data for v1 — Wikipedia mintage lists / US Mint publications, Wikimedia Commons images. Numista demoted to an optional, permission-gated future enrichment layer (§4.3), not a v1 dependency |
| Catalog sync | Offline, manually-run, resumable/idempotent import script only — no runtime external calls, no scheduled job, no request-time cache-fill (§4.3) |
| Theme/subject tags | Cut from v1 entirely — no `tags`/`coin_tags` tables. Manual pick or cloning another user's set covers the "themed set" use case without them (§4.6) |
| Set visibility | Public by default, no per-set flag in v1 — every `user_set` is viewable and cloneable by anyone (§4.6). `is_public` boolean deferred to post-MVP |
| Grade enum | `CoinGrade` enum (G, VG, F, VF, XF, AU, UNC, worst to best) in Prisma and `packages/shared`; nullable `Ownership.grade` and `UserSet.minGrade` (§4.1), added 2026-11-02 |
| Catalog contribution review | Manual, direct-to-DB status flip — no admin role, endpoint, or UI in v1 (§4.7) |

## 2. High-Level Design

### 2.1 Monorepo structure

The monorepo layout follows the existing workspace structure, with two additions: a `prisma/` folder under `apps/api` (Prisma lives only in the API — the web app never touches the DB directly), and `docs/` explicitly housing the PRD and this design doc so they travel with the code.

```
coin-collector-companion/
├── apps/
│   ├── web/                 # Next.js (App Router) — public browse + authenticated dashboard
│   │   └── src/lib/api-client.ts   # typed fetch wrapper using packages/shared DTOs
│   └── api/                 # NestJS — REST API
│       ├── prisma/
│       │   ├── schema.prisma
│       │   └── migrations/
│       ├── prisma.config.ts # Prisma CLI config: schema and migrations paths, DATABASE_URL
│       └── src/
│           ├── generated/prisma/  # Prisma Client output of `prisma generate` (git-ignored)
│           ├── auth/        # bcrypt + Passport JWT strategy, restored from v1 (§4.2)
│           ├── catalog/     # coin catalog — served from Postgres only, no runtime external calls
│           ├── sets/        # canonical + user sets, gap view
│           └── collection/  # per-user ownership records
├── packages/
│   └── shared/               # DTO shapes (incl. paginated catalog query), enums (denomination, grade scale + helpers, mint mark), gap-view response types
├── scripts/
│   └── import-catalog/      # offline, resumable/idempotent catalog import from open sources (see §4.3) — not part of the API's request path
├── seed/
│   └── templates/            # versioned JSON canonical-set definitions (see §4.4)
├── docs/                      # PRD, this design doc, future ADRs
├── package.json
└── pnpm-workspace.yaml
```

### 2.2 Component diagram

```
                     ┌─────────────────────────┐
  Anonymous visitor ─▶  Next.js web (Vercel)   │
  Logged-in user    ─▶  - browse catalog/sets   │
                     │  - dashboard, set editor  │
                     └────────────┬─────────────┘
                                  │ REST (JSON), Bearer JWT when authed
                                  ▼
                     ┌─────────────────────────┐
                     │  NestJS API (Render)     │
                     │  - AuthGuard (bcrypt/JWT)│
                     │  - CatalogController     │
                     │  - SetsController        │
                     │  - CollectionController  │
                     └────────┬─────────────────┘
                               │
                   Prisma ORM  │  reads/writes only — no external call in the request path
                               ▼
                     ┌──────────────┐
                     │ Neon Postgres │
                     │ (catalog,     │
                     │ sets, users,  │
                     │ ownership)    │
                     └──────▲───────┘
                            │  offline, manually-run
                            │  import (§4.3) — not
                            │  part of the API service
                     ┌──────┴────────────────┐
                     │ scripts/import-catalog │
                     │ (open sources; Numista │
                     │ optional/future)       │
                     └────────────────────────┘
```

Auth has no separate box: `users` is an app-owned table in the same Postgres database, and the API verifies its own JWTs against a local `JWT_SECRET` — no external auth service, no JWKS fetch, nothing in this diagram to run beyond what's already here.

The import script is a standalone offline tool, not a component of the running API service — it's run manually ahead of deploy/seed, writes directly into Postgres via Prisma, and the API never calls out to it or to any external catalog source at request time.

**Runtime:** every Node process (the API on Render, CI, local dev and the import script) runs Node.js 26, pinned to the major version so patch releases arrive automatically: `render.yaml` `NODE_VERSION`, the CI `node-version`, root `package.json` `engines.node` (`>=26 <27`) and `.nvmrc` change together (see [ADR 2026-11-06](adr/2026-11-06-node-major-pinned-to-26-on-every-platform.md)). The web app's Node version on Vercel is set in the Vercel project settings.

### 2.3 Data flow

**Anonymous browse:** web calls `GET /catalog` or `GET /sets/canonical` with no `Authorization` header. API serves entirely from Postgres, paginated (`page`/`limit`) — there's no cache-miss path, because there's no runtime external source to miss against; a filter that returns nothing genuinely has no matching data yet, not data waiting to be fetched. Catalog population happens ahead of time via the offline import script (§4.3). No write endpoints are reachable without a token.

**Auth:** user logs in via Neon Auth's Next.js SDK on the web app. `authClient.token()` returns a short-lived JWT (15 min, refreshed by the SDK). Web attaches it as `Authorization: Bearer <jwt>` on every write/collection call. NestJS validates the JWT against Neon Auth's JWKS endpoint (EdDSA) in an `AuthGuard` — no session state held by the API itself, so the API stays stateless and horizontally trivial.

**Set building:** `POST /sets` creates an empty set, or clones from a canonical set or from another user's public set (§4.6) — `cloneFrom` accepts either, since both resolve to the same "copy this set's coin list into a new `user_sets` row" operation. `PATCH /sets/:id/coins` adds/removes coin references (filter-matched or manually picked — both resolve to the same "add these coin IDs" operation client-side, so the API only needs one mutation shape).

**Gap tracking:** `PATCH /collection/:coinId` sets owned status for the current user via an explicit `{ owned: boolean }` body — not a toggle, so retries and repeated clicks are safe (idempotent). Ownership itself is existence-based, not a boolean column (§4.1): `owned: true` upserts the `(user_id, coin_id)` row into `ownership`; `owned: false` deletes it if present. Both directions are naturally idempotent — upserting an already-owned coin or deleting an already-absent row is a no-op either way. `GET /sets/:id/gaps` returns the set's coin list left-joined against the user's `ownership` rows, with a computed `ownedCount / totalCount` — "owned" for a given slot is just "a matching row exists," not a flag to read off it. An optional `grade` on the same body is stored on that row (absent keeps it, `null` clears it); a set's optional `minGrade` adds a per-slot `needsUpgrade` flag to the gap view without changing which slots are gaps (§3, §4.1).

### 2.4 Storage choice

Single Neon Postgres project. No secondary datastore — at this scale (personal use and small-scale testing), a cache layer like Redis is unnecessary complexity, and there's no runtime external catalog source to cache against in the first place (see §4.3 below). Prisma 7 as the ORM, connecting through the `@prisma/adapter-pg` driver adapter (node-postgres over TCP) with the same `DATABASE_URL`, Neon's pooled connection string on Render. The CLI (`migrate deploy`, `migrate diff`) takes the URL from `apps/api/prisma.config.ts`. See [docs/adr/2026-11-08-prisma-7-with-the-pg-driver-adapter.md](adr/2026-11-08-prisma-7-with-the-pg-driver-adapter.md).

## 3. API Contracts (REST)

| Method & path | Auth | Purpose |
|---|---|---|
| `GET /catalog` | none, optional | List/filter coins by country, denomination, coin name (text match), year range — paginated (`page`, `limit`). Returns `status = 'approved'` coins only, unless `submittedByMe=true` is sent with a valid bearer token, in which case it returns the caller's own submissions across every status instead (§4.7) |
| `GET /catalog/:id` | none | Single coin detail — not status-filtered; reachable by id regardless of review status (§4.7) |
| `POST /catalog` | required | Submit a coin missing from the catalog (PRD Requirement 19) — creates it with `status: 'pending'`, `submittedByUserId: <caller>`; 409 on a natural-key match against any existing status (§4.7) |
| `GET /sets/canonical` | none | List canonical sets |
| `GET /sets/canonical/:id` | none | Canonical set detail with coin list |
| `GET /sets/canonical/:id/gaps` | required | The caller's own progress on a curated checklist (401 without a token, 400 if `:id` isn't a UUID, 404 for an unknown checklist). Returns the same `GapViewResponse` as `GET /sets/:id/gaps`: `setId` is the checklist id and `minGrade` is always `null`, so no slot carries `needsUpgrade` and the response has no `upgradeCount`. Slots are the checklist's `canonical_set_coins` rows ordered by `position` (slot `id` / `position` from that row); `owned` / `grade` come from the caller's own `ownership` rows only; each coin carries the `CATALOG_COIN_SELECT` fields. Same `ownedCount` / `totalCount` / `completionPercent` rules (0 coins → 0%); grades never change counts or % |
| `GET /sets/public` | none | List all users' public sets (§4.6) — every `user_set` in v1, since none are private yet — paginated (`page`, `limit`), same as `GET /catalog` |
| `GET /sets/public/:id` | none | Public set detail with coin list (read-only; no ownership/gap data without auth, §4.6) |
| `GET /sets` | required | Current user's sets |
| `GET /sets/wants` | required | The caller's combined want list across all their sets (401 without a token; only the caller's own sets and ownership rows). Returns `WantListResponse`: `setCount` (every set the caller owns, including empty ones), `missing` (coins with no ownership row) and `upgrades` (owned coins that fail `meetsMinGrade` for at least one containing set, with the caller's `grade` and `targetGrade` = the highest failed minimum). One entry per coin, never in both lists; `sets` lists every containing set for a missing coin and only the failing sets for an upgrade, ordered by name. Both lists ordered by country, denomination (numeric), year, mint mark, variety. Each coin carries the `CATALOG_COIN_SELECT` fields. Three queries regardless of set count; `missing.length` equals `GET /sets/summary`'s `uniqueMissingCount`. See [the ADR](adr/2026-11-18-combined-want-list-computed-on-the-server.md) |
| `POST /sets` | required | Create set — empty, `{ cloneFrom: { type: 'canonical', id } }`, or `{ cloneFrom: { type: 'user', id } }` to clone another user's public set (§4.6) |
| `PATCH /sets/:id` | required | Rename set and/or set its minimum grade — owner only. Body `{ name?, minGrade? }` (at least one, else 400); `minGrade` is a `CoinGrade` or `null` to clear it. A clone never copies the source's `minGrade` (starts at `null`) |
| `PATCH /sets/:id/coins` | required | Add/remove coin IDs from a set — owner only. Adds append at `max(position) + 1`, skip-on-conflict against `@@unique([<set>Id, coinId])` so re-adding an already-present coin is a no-op, not a duplicate row or an error (§4.1); no mid-set insertion/reordering in MVP. On a set with a source (cloned from a canonical or user set), a remove also writes a `user_set_dismissed_coins` row for each removed coin that was in the set (skip-on-conflict), so a coin the owner removed on purpose is never offered back as new; an add deletes the dismissal row for each added coin (any set) (PRD 11a, §4.1) |
| `GET /sets/:id/source-updates` | required | Coins added to a cloned set's source since the clone (PRD 11a) — owner only (401 without a token, 400 if `:id` isn't a UUID, 404 unknown set, 403 someone else's set). Returns `SetSourceUpdates`: `source` (`{ type: 'canonical' \| 'user', id, name }`) and `coins`. New coins = coins in the source, minus coins in the set, minus the set's `user_set_dismissed_coins` rows, limited to `approved` coins plus `pending` coins the caller submitted; ordered by the source's `position`, each selected with `CATALOG_COIN_SELECT`. Computed by an anti-join on every request, with no stored flag or "last synced" timestamp (like gaps). A blank set, or one whose source was deleted (clone FKs are `SetNull`), returns `{ source: null, coins: [] }` |
| `PATCH /sets/:id/source-updates` | required | Apply source updates — owner only (same 401/400/404/403). Body `{ add?: uuid[], dismiss?: uuid[] }`; 400 when both are empty or absent, when an id is in both, or when any id isn't in the current new-coins list (nothing is written). In one transaction, `add` coins are appended at `max(position) + 1` (1 for an empty set) in the source's order, whatever order they were sent in, and each `dismiss` coin gets a `user_set_dismissed_coins` row. Returns the updated `SetSourceUpdates`. Sync is add-only and never automatic: nothing is removed from the copy, and nothing changes without the owner's request |
| `DELETE /sets/:id` | required | Delete a set — owner only. Cascades to its `user_set_coins` join rows only; never touches `ownership` (§4.1) — the coins stay owned everywhere else |
| `GET /sets/:id/gaps` | required | Coins + owned/not-owned status + completion %, computed against the caller's own `ownership` rows — works for the caller's own sets and any public set, not owner-restricted (§4.6). Each slot carries the caller's `grade` (nullable); the response carries the set's `minGrade` (nullable). Only when the set has a `minGrade`, each slot also carries `needsUpgrade` (owned and graded below the minimum, or ungraded) and the summary carries `upgradeCount`; both keys are absent otherwise. Grades never change completion % — an upgrade is never a gap |
| `GET /collection` | required | User's full collection, filterable by country/year. Each item carries its `grade` (nullable) |
| `PATCH /collection/:coinId` | required | Set owned status: `{ owned: boolean, grade? }` body — idempotent, not a toggle. `true` upserts an `ownership` row, `false` deletes it (§4.1). `grade` (a `CoinGrade` or `null`): absent keeps the current grade, `null` clears it, and it is ignored on `owned: false` (the row is deleted, so re-owning starts ungraded). Bulk `PATCH /collection` takes no grade and never changes one |
| `POST /collection/import/preview` | required | Match an uploaded CSV in memory and write nothing ([ADR](adr/2026-10-05-collection-import-preview-then-confirm.md)). Since 2026-12-11 the snapshot is `approved` coins plus the caller's own `pending` coins (never another user's pending coin, never a rejected one), read with `CATALOG_COIN_SELECT`; matched coins and candidates carry `status`, so the web can show "Your submission, waiting for review". Each row carries `parsed`, non-null only for `unmatched` rows: `{ country, countryRaw, denomination, denominationRaw, year, mintMark, variety }`, where `country`/`denomination` are the approved catalog spelling when the raw cell resolves to exactly one, else `null` (§4.7) |
| `POST /collection/import/confirm` | required | Own the matched coins and, optionally, add unmatched rows as the caller's own pending coins, in one transaction (PRD Requirement 19a, §4.7). Body `ImportConfirmRequest`: `coinIds` (always present, unique uuids, approved or the caller's own pending coins; may be `[]` only when `submissions` is non-empty), `grades?` (as before, [ADR](adr/2026-11-04-csv-import-confirm-sets-grades.md)), `submissions?` (at most `IMPORT_MAX_SUBMISSIONS` = 200, each `{ line, country, denomination, year, mintMark, variety, grade? }`, validated and normalised like `POST /catalog`; any other property is stripped). Without `submissions` (absent or `[]`) the database calls are exactly those of the previous version, so the API can deploy before the web. Response `ImportConfirmResponse`: `requested`, `created`, `alreadyOwned`, `submitted`, `ownedExisting`, `skipped: { line, reason: 'already_submitted' }[]`; counts only, never a coin or user id. 400 on validation, `IMPORT_UNKNOWN_COIN`, `IMPORT_INVALID_GRADES` or `IMPORT_TOO_MANY_PENDING` (the caller would pass `MAX_PENDING_PER_USER` = 1,000 pending coins; checked before any write); 409 when a concurrent request created the same natural key (nothing written). Throttled 5/min. The JSON body limit is 1 MB API-wide so a full confirm fits |
| `GET /admin/coins` | admin | Review list by `status` (paginated). `source=form\|import\|all` (default `form`) filters by `submissionSource` for every status; unknown values are 400. Items carry `submissionSource` |
| `GET /admin/coins/import-groups` | admin | Pending `import` coins grouped by exact (case-sensitive) country and denomination: `{ country, denomination, count }[]`, count descending, then "country · denomination" A–Z |
| `POST /admin/coins/approve-group` | admin | Body `{ country, denomination }` (exact match). Approves every pending `import` coin with that country and denomination in one update and returns `{ count }` (0 when none); never touches form submissions or non-pending coins |
| `GET /auth/google` | none | Start "Continue with Google" (added 2026-12-02, §4.2). Optional `returnTo` query, kept only if it's a relative path starting with one `/` (not `//`), else `/dashboard`. Stores state, a PKCE verifier, a nonce and `returnTo` in a signed, httpOnly, SameSite=Lax, 10-minute cookie on `/api/v1/auth`, then 302s to Google with scopes `openid email profile`. Throttled like login. 404 when `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` or `GOOGLE_REDIRECT_URI` is unset |
| `GET /auth/google/callback` | none | Google's redirect target. Checks `state` against the cookie and clears it, exchanges the code with the PKCE verifier, verifies the ID token (signature, audience, issuer, expiry, nonce), resolves the user (§4.2), sets the refresh cookie and 302s to `${FRONTEND_URL}/auth/callback?returnTo=...` (plus `&new=1` for a newly created user). Any failure 302s to `${FRONTEND_URL}/login?error=<code>` with `code` one of `cancelled`, `state`, `unverified`, `failed`; never a token or an email in the URL. Throttled; same 404 off switch |
| `GET /auth/me` | required | The caller's `id`, `email`, `role`, `createdAt`, plus `hasPassword: boolean` and `providers: ('google')[]` (added 2026-12-02). Never selects `passwordHash`; `hasPassword` comes from a separate count query |
| `PATCH /auth/password` | required | Change password `{ currentPassword?, newPassword }`. `currentPassword` may be omitted only when the account has no password (a Google-created account setting its first one); otherwise it's required and checked |
| `DELETE /auth/account` | required | Delete the caller's account. `{ password }` for an account with a password; `{ confirmEmail }` (case-insensitive match against the account email) for an account without one |

All shapes (request DTOs, `GapViewResponse`, enums) live in `packages/shared` and are imported by both apps — this is the main payoff of the shared package: the web app's TypeScript and the API's DTOs can't drift.

`GET /catalog`'s query DTO (`packages/shared`) includes `page`/`limit` pagination params from the start rather than bolting them on once the table grows — response shape is `{ items, page, limit, total }`. `GET /sets/public` reuses the same DTO/response shape: it's the one other list endpoint that isn't inherently small, since it's every public set from every user, not one user's own — `GET /sets` and `GET /collection` stay unpaginated because those are genuinely per-user and bounded by one person's own activity. `GET /sets/public` has no such bound; it's also unauthenticated, on an app with open signup, making it the one unbounded anonymous query in the API (see §5 for why that matters more than the size of the response). Reusing the already-built pagination DTO here costs nearly nothing and closes that gap rather than leaving it as the sole exception to an otherwise-consistent rule.

For MVP, `name` is a simple case-insensitive substring match against `coins.name` (§4.1) — not full-text search, not fuzzy matching. That's a deliberate v1 scope cut, not an oversight; revisit only if the plain-form filter (§3.1) proves too limiting once real catalog volume is in.

**Route-ordering gotcha in `SetsController`.** `GET /sets/canonical`, `GET /sets/public`, and `GET /sets/:id/gaps` all live under the same `/sets` prefix, and NestJS matches routes in declaration order within a controller — if a handler for `GET /sets/:id` (or `:id/gaps`) is registered above the `canonical`/`public` handlers, a request for `/sets/canonical` gets captured as `:id = "canonical"` instead of hitting the literal route, silently misrouting into the wrong handler rather than failing loudly. Trivially avoided (declare the literal-segment routes — `canonical`, `canonical/:id/gaps`, `public`, `summary`, `wants` — before the `:id` ones in the controller), but it's exactly the kind of thing that eats the first hour of Week 2 if it's not front-of-mind before writing the controller, not after debugging a confusing 404/403. Pairing `:id` with a validation pipe (`ParseUUIDPipe`, since `user_sets.id`/`canonical_sets.id` are UUIDs per Prisma's default) is worth doing regardless of the ordering fix — it turns "canonical" or "public" leaking into `:id` (if the ordering mistake ever does happen, e.g. after a future route is added carelessly) into a loud 400 instead of a confusing 404 that looks like a missing-set bug rather than a routing bug.

### 3.1 Frontend routes (Next.js App Router)

| Route | Auth | Purpose |
|---|---|---|
| `/` | none | Landing / catalog entry |
| `/catalog` | none | Browse/filter coin catalog |
| `/catalog/[coinId]` | none | Coin detail |
| `/sets/canonical` | none | Browse canonical sets |
| `/sets/canonical/[id]` | none | Canonical set detail (with "clone" CTA if logged in) |
| `/sets/public` | none | Browse public sets created by other users (§4.6) |
| `/sets/public/[id]` | none | Public set detail (with "clone" CTA if logged in; shows the caller's own owned/missing status against the set's coins if logged in, §4.6) |
| `/glossary` | none | Static coin-collecting term glossary — app-specific and general numismatic vocabulary |
| `/login`, `/signup` | none | Email/password forms, plus "Continue with Google" (a plain link to `GET /auth/google`) when `NEXT_PUBLIC_GOOGLE_LOGIN` is `1`. `/login?error=<code>` shows a friendly message per Google error code |
| `/auth/callback` | none | Landing page after Google sign-in: calls `POST /auth/refresh` (the refresh cookie was just set) to get an access token, then routes to the validated `returnTo`; on failure, `/login?error=failed`. Fires `user_signed_up` with `method: 'google'` only on `new=1` |
| `/dashboard` | required | User's sets overview |
| `/collection` | required | Full collection, filterable by country/year |
| `/sets/[id]` | required | Set editor + gap view (owner only for editing) |
| `/sets/new` | required | Create set (blank, or clone-based from a canonical or public set) |

**Catalog search, MVP:** `/catalog`, and the same filter UI reused inside `/sets/new`/`/sets/[id]`'s coin picker, is a plain form — fields for country, denomination, and coin name (free-text, matched against `coins.name`), plus year range. Not a live/autocomplete/faceted search — every filter change requires an explicit submit, matching `GET /catalog`'s query-param shape (§3) directly with no client-side search-as-you-type layer to build for v1.

**Coin display name, MVP:** `{country} {denomination} ({year} {mintMark})`, e.g. `USA 1 Cent (1984 D)` — when `mint_mark` is empty (`''`, §4.1), the parenthetical drops to just the year, e.g. `USA 1 Cent (1984)`. This is a computed label, not a stored column, and is distinct from `coins.name` (§4.1): `name` holds the catalog series/type name (e.g. "Lincoln Wheat Cent") used for search filtering above, while this format is what's actually rendered wherever a coin appears as a compact label — catalog list rows, the coin detail header, the set editor's coin picker, and gap-view slot cards. One formatter, in `packages/shared`, so both apps render it identically.

User sets are snapshots containing explicit coin references; filters are only used during creation and editing and are not stored as dynamic queries. `/sets/new` and the editor on `/sets/[id]` use the catalog filter form above purely as a client-side picking tool — each filter result the user adds resolves immediately to a coin ID written into `user_set_coins` (§4.1). Once added, a set's contents are fixed until the user edits them again; nothing about a set's membership re-evaluates automatically if the underlying catalog changes later (e.g. a new coin added to the catalog for "1980–2020 US cents" doesn't retroactively appear in a set someone already built against that range).

Route protection sits in Next.js middleware: it checks the Neon Auth session and redirects unauthenticated users hitting `/dashboard`, `/collection`, or `/sets/*` (excluding `/sets/canonical`, `/sets/public`, and `/sets/public/[id]` — all read-only and anonymous per §4.6) to `/login`. This mirrors the API's own anon/auth split (§3) — the middleware is a UX convenience (redirect before render), not a security boundary; the API's `AuthGuard` is the actual enforcement point since routes alone can't stop a direct API call.

## 4. Deep Dive

### 4.1 Data model

```
users
  id (pk), email (unique), password_hash (nullable since 2026-12-02: null for an account
  created through Google until the user sets a password), created_at
  -- restored ahead of the rest of this schema (§4.2) because auth is hand-rolled JWT, not
  -- Neon Auth — Neon Auth would have owned this table itself, hand-rolled JWT needs it here.
  -- No relations declared yet below; user_sets.user_id/ownership.user_id get wired as real
  -- FKs to this table once those tables are actually built (Day 2, not done as of this note).

user_identities  (added 2026-12-02, migration 20261202120000_add_user_identity)
  id (pk), user_id (FK → users.id, onDelete: Cascade), provider (IdentityProvider enum: 'google'),
  provider_user_id (Google's `sub`), email (at link time), created_at
  @@unique([provider, providerUserId])

coins
  id (pk), country, denomination, year, mint_mark (NOT NULL, default ''), variety (NOT NULL, default ''),
  name (e.g. "Lincoln Wheat Cent", "Morgan Dollar" — populated by the import script from
  source data, used by the MVP catalog search form, §3.1; no index — the substring match
  below (§3) seq-scans regardless of a plain b-tree index, and that's fine at catalog scale),
  image_url (nullable), image_source (nullable), image_license (nullable),
  status (CoinStatus enum: 'approved' | 'pending' | 'rejected', NOT NULL, default 'approved' — §4.7),
  submitted_by_user_id (FK → users.id, nullable, onDelete: SetNull — §4.7),
  submitted_at (nullable, set when submitted_by_user_id is — §4.7),
  created_at, updated_at
  @@unique([country, denomination, year, mintMark, variety])

canonical_sets
  id (pk), name, description, source ("admin" | "seed-template"), template_version

canonical_set_coins  (join: canonical_sets ↔ coins; position (int) — explicit sort order)
                     @@unique([canonicalSetId, coinId])

user_sets
  id (pk), user_id (FK → users.id, not yet wired — table doesn't exist yet), name,
  cloned_from_canonical_id (nullable, onDelete: SetNull),
  cloned_from_user_set_id (nullable, onDelete: SetNull),
  min_grade (CoinGrade, nullable — the owner's personal goal, never copied by a clone),
  created_at, updated_at

user_set_coins       (join: user_sets ↔ coins; position (int) — explicit sort order;
                      onDelete: Cascade on user_set_id — deleting a user_set cleans up
                      only its own join rows, see notes below)
                     @@unique([userSetId, coinId])

user_set_dismissed_coins  (coins the owner chose not to have in a cloned set)
  user_set_id (FK → user_sets.id, onDelete: Cascade), coin_id (FK → coins.id),
  dismissed_at (default now)
  primary key (user_set_id, coin_id)

ownership
  user_id (FK → users.id, not yet wired — table doesn't exist yet), coin_id (composite pk), owned_at,
  grade (CoinGrade, nullable)
```

Notes:
- **No `numista_type_id` column (removed 2026-07-21).** An earlier draft of this doc carried a nullable, non-unique `numista_type_id` enrichment column as a placeholder for a possible future Numista backfill. Decided to drop it instead of carrying an always-`null` column no v1 code ever writes or reads — Numista remains optional/permission-gated future enrichment (§4.3), and adding one nullable column back is a trivial additive migration if that's ever pursued, so there's no reason to pay the schema-clutter cost now. Per-coin uniqueness lives on the composite `(country, denomination, year, mint_mark, variety)` — the same natural key the import script already dedupes on (§4.3), backed by a real DB constraint. Note for whoever revisits this: putting a future `numista_type_id` into that composite would be a bug, not just unnecessary — a single Numista "type" spans many mint years, so uniqueness can never live on that column alone, and any coin without one would have `NULL` there, which Postgres doesn't treat as equal in a unique constraint, silently defeating the constraint for every such row.
- `mint_mark` and `variety` are `NOT NULL` with `''` as the default, not nullable — a nullable column in the natural-key composite above would reopen the same hole (Postgres doesn't treat `NULL`s as equal, so multiple "no mint mark" rows for the same coin wouldn't collide and dedup would silently fail). Empty string is the Prisma-schema-expressible way to get real uniqueness here; Postgres 15+'s `UNIQUE NULLS NOT DISTINCT` would be the more semantically honest fix but isn't expressible in Prisma's schema language, so `''`-as-default is the pragmatic choice. This is purely a catalog (`coins`) modeling detail — it doesn't change the app-facing mint-mark convention already locked in for `CoinItem`/`SetSlot` in the CLAUDE.md project log (`null`, never `"P"`), which is a different table in a different part of the schema.
  - **Gotcha the constraint doesn't protect against:** the `NOT NULL DEFAULT ''` only closes the `NULL` hole — it does nothing if the import script (§4.3) writes a *different* placeholder for "no mint mark" than the DB default, e.g. Prisma seeing a literal `null`/`undefined` from a scraped field (which Prisma would reject outright, good) versus a stray string like `"None"`, `"N/A"`, or `" "` slipping through from inconsistent source formatting (which Prisma would happily write, bad). Two rows meaning the same "no mint mark" but stored as `''` and `"None"` don't collide on the unique constraint at all — they look like two distinct coins, and the failure is silent (no error, just a duplicate in the catalog corrupting downstream gap/completion counts). The fix lives in the import script, not the schema: explicitly normalize every mint-mark/variety value to `''` for any of `null`/`undefined`/empty-ish placeholder *before* the value reaches Prisma, so `''` is the only representation of "none" that ever hits the DB.
- `canonical_set_coins` and `user_set_coins` both carry a `@@unique([<set>Id, coinId])` constraint — without it, nothing stops the same `coin_id` from appearing twice in one set's coin list: a double-click on "add," a retried `PATCH /sets/:id/coins` request, or re-submitting a filter selection that overlaps a previous one would each silently insert a duplicate row. That inflates `totalCount` and corrupts the set's completion % — the exact class of downstream corruption the catalog-level natural-key constraint (above) was built to prevent, just one join-table over. `PATCH /sets/:id/coins`'s add operation is written as skip-on-conflict against this constraint (Prisma `createMany({ skipDuplicates: true })` or an upsert, depending on what else the row needs to carry) rather than a plain insert — which also makes re-adding a coin that's already in the set a no-op instead of an error, matching the idempotent-write ethos already applied to `PATCH /collection/:coinId` (§4.1's ownership notes) rather than introducing a different failure mode here.
- `canonical_set_coins` and `user_set_coins` both carry an explicit `position` column — the design doc's earlier "(ordered)" annotation didn't say how; this is how "ordered" is actually enforced (sort by `position`, not insertion order, which Postgres doesn't guarantee to preserve). No `@@unique` on `(<set>Id, position)` — MVP's append-only assignment (below) can't produce a *position* collision (skip-on-conflict above prevents the *coin_id* collision that would otherwise force one), so there's nothing for a DB constraint to guard against yet.
  - **MVP position assignment: append-only, no mid-set insertion.** Cloning a canonical or public set copies the source's positions verbatim (§4.4, §4.6) — the clone starts pre-ordered. From there, `PATCH /sets/:id/coins` (§3) assigns every newly-added coin `max(position) + 1` within that set (or `1` if the set is empty); it never re-indexes existing rows to make room for a mid-set insert. Removing a coin leaves a gap in the sequence rather than renumbering what's left — harmless, since `position` only needs to sort correctly, not be contiguous. Drag-and-drop reordering into an arbitrary position is out of scope for MVP specifically to avoid the re-indexing problem that would otherwise require: reordering N items either means writing N rows in a transaction or moving to a fractional/float position scheme, neither of which is worth building before the append-only version is validated in use (see §7).
- `ownership` is scoped to `(user_id, coin_id)`, not to a set — a coin marked owned is owned globally for that user, and every set the coin appears in reflects it. This matches PRD requirements 12–13 (a set's owned/not-owned toggle updates ownership globally, not per-set) and requirement 5 (view full collection independent of any one set), and avoids duplicate/contradictory ownership state per set.
  - **This also means `ownership` has no relationship to `user_sets`/`user_set_coins` at all** — no FK in either direction, joined only incidentally through `coin_id` at query time (§2.3, §4.6). `DELETE /sets/:id` (§3) deletes the `user_sets` row and cascades to its `user_set_coins` join rows only — there is no FK path from there to `ownership`, so it structurally cannot cascade into it. This is worth stating explicitly anyway, not just relying on the schema being correct by construction: it would be an easy application-layer mistake to write a "delete this set and everything about the coins in it" handler that also strips `ownership` rows for those coins, and that would be wrong — a coin stays owned (and shows up correctly in `GET /collection` and any *other* set it belongs to) even after the one set it was tracked against gets deleted, per PRD requirement 5.
- No `tags`/`coin_tags` tables in v1 — theme/subject tagging is cut entirely, not just deferred (PRD Requirement 15 and Risks). The "themed set" use case is still reachable in v1 via manual pick or by cloning another user's public set (§4.6), just not via a tag filter.
- `user_sets` has no `is_public` column in v1 — every row is implicitly public (§4.6). `cloned_from_canonical_id` and `cloned_from_user_set_id` are both nullable and mutually exclusive (a set clones from at most one source, or neither if built from scratch); neither is enforced by a DB constraint since it's a low-stakes invariant the API layer already guarantees by construction (`POST /sets` only ever sets one or the other).
  - **Both FKs are `onDelete: SetNull`, explicitly, not left at whatever Prisma defaults to.** `cloned_from_user_set_id` self-references `user_sets` — if that were `Cascade` instead, deleting one popular public set would silently delete every clone anyone else ever made of it, which is exactly the kind of "meant to remove *my* stuff, actually removed *someone else's*" corruption this doc has been guarding against everywhere else (the `ownership`-on-set-delete note above, the dedup constraints on the join tables). `SetNull` is what a clone being "fully independent" once made (§4.4, §4.6) actually requires structurally: the clone survives, `cloned_from_user_set_id` just goes back to `null`, same outcome as if it had been built from scratch. `cloned_from_canonical_id` gets the same treatment for the same reason, even though canonical sets aren't user-deletable in v1 — no code path currently exercises it, but there's no reason to leave it as an unstated default when the correct value is cheap to write down and the wrong one is catastrophic and silent.
- **`user_set_dismissed_coins` (added 2026-12-07, migration `20261207120000_add_user_set_dismissed_coin`, PRD 11a)** records "not in this set" choices for a cloned set: a row is written when the owner dismisses a new coin (`PATCH /sets/:id/source-updates`) or removes a coin by hand from a set with a source (`PATCH /sets/:id/coins`), and deleted when the coin is added again. Without it, a coin the owner removed on purpose would come back as "new", since the new-coins query (§3) can't otherwise tell it apart from a coin added to the source. The table is additive only, with no backfill: coins removed before it existed may be offered once. Deleting the set cascades to its rows; the `coin_id` FK is `RESTRICT`, like `user_set_coins`.
- **Ownership is existence-based, not a boolean column.** There is no `owned` flag anywhere in this table — owned = a `(user_id, coin_id)` row exists; not owned = no row. `owned_at` is metadata on that row (when it was marked owned), not a status field. This is why `PATCH /collection/:coinId`'s `{ owned: boolean }` body (§3) maps to an upsert-or-delete rather than a column write: `true` → upsert the row; `false` → delete it. It also means "not owned" needs no query-side `owned = false` filter — it falls out of a plain `LEFT JOIN`/anti-join against `ownership` returning no match, which is exactly how `GET /sets/:id/gaps` (§2.3) computes gaps already.
- `variety`/`mint_mark` are plain columns, not a separate table — no extra join needed unless the data later shows meaningful variation within a single catalog coin.
- `image_source`/`image_license` are recorded per coin, not assumed globally — see §4.3 for why (Wikimedia Commons hosts images under more than one license, and only some are usable without per-image attribution UI). Both nullable since not every coin will have a usable image.
- **`ownership.grade` and `user_sets.min_grade` (added 2026-11-02, migration `20261102200000_add_coin_grades`)** are nullable `CoinGrade` columns (G, VG, F, VF, XF, AU, UNC, worst to best), added without a redesign. A grade is metadata on an existing ownership row, like `owned_at` — not part of ownership's existence semantics: owned is still "a row exists", and deleting the row (un-owning) drops its grade. At most one grade per row, so no duplicates and no per-set grades. `min_grade` only marks lower-graded or ungraded owned coins as "needs upgrade" in the gap view; it never turns them into gaps.
- **`status`/`submitted_by_user_id`/`submitted_at` (added 2026-07-25 for PRD Requirement 19, user-submitted coins — full endpoint/review design in §4.7).** `status` defaults to `'approved'`, so the column is purely additive against the existing imported catalog — every pre-existing row is `'approved'` with no backfill needed; only a row created via the new `POST /catalog` endpoint ever starts at `'pending'`. The `@@unique([country, denomination, year, mintMark, variety])` constraint above is unchanged and still applies across every status value, not just `'approved'` — a `rejected` coin still occupies its natural key, which is deliberate (§4.7): a rejected submission is never deleted, so resubmitting the same natural key isn't possible, and the fix for a bad rejection is flipping that row's status back, not creating a second row beside it. `submitted_by_user_id` is nullable (`null` for every import-script row, same as always) and `onDelete: SetNull`, matching the same defensive-FK convention already used for `cloned_from_canonical_id`/`cloned_from_user_set_id` above — losing the submitter attribution if their account is ever removed is acceptable; silently cascading the coin itself away is not, especially once other users may have added it to their own sets.

### 4.2 Auth flow (hand-rolled JWT)

Decided over Neon Auth because Neon Auth is still in Beta — restored directly from the v1 build (`CLAUDE.md` backlog 2.1–2.5) rather than designed fresh, since that module already existed and worked. `apps/api/src/auth`:

1. `POST /auth/register` — `class-validator` DTO (email trimmed/lowercased, password min length 8), bcrypt cost 10, Prisma `P2002` unique-violation mapped to 409 rather than a separate existence check (avoids a TOCTOU gap).
2. `POST /auth/login` — verifies the password against the stored bcrypt hash, returns `{ accessToken }` (an HS256 JWT, `{ sub, email }` payload, 7-day expiry, signed with `JWT_SECRET`).
3. Web attaches the token as `Authorization: Bearer <jwt>` on every authenticated request.
4. NestJS `JwtAuthGuard` (wraps Passport's `AuthGuard('jwt')`) verifies the token's signature against `JWT_SECRET` — no external call, no JWKS fetch. Routes opt out via a `@Public()` decorator (checked through Nest's `Reflector`); everything else requires a valid token by default, registered as a global `APP_GUARD` after `ThrottlerGuard`.
5. Anonymous/`@Public()` routes skip the guard entirely — no token means no `user_id`, and the controller simply doesn't scope the query.

This keeps the API stateless (no server-side sessions) and, unlike the Neon Auth flow it replaces, has no runtime external dependency at all — arguably a cleaner fit for the "no runtime external calls" principle applied everywhere else in this doc (§2.3, §4.3) than JWKS verification against an external endpoint would have been.

**Continue with Google (added 2026-12-02).** Google only proves who the user is; it is not a second session system. No hosted auth service, no Passport Google strategy, no `express-session`. `GoogleAuthController` (`apps/api/src/auth/google-auth.controller.ts`) and `GoogleSignInService` talk to Google through a small `GoogleAuthClient` interface, implemented with `google-auth-library` (pinned exactly) and replaced by a fake in tests.

1. `GET /auth/google` generates state, a PKCE verifier and a nonce, and writes them with the validated `returnTo` into one signed (cookie-parser, the existing secret), httpOnly, SameSite=Lax, 10-minute cookie scoped to `/api/v1/auth`. Nothing is stored server-side. It then redirects to Google with the S256 code challenge, the nonce and scopes `openid email profile`.
2. `GET /auth/google/callback` rejects a missing or mismatched state (`state`) and clears the cookie either way, so a replayed callback fails. A Google `error` (the user cancelled) is `cancelled`. It exchanges the code with the verifier and verifies the ID token: signature, audience = `GOOGLE_CLIENT_ID`, issuer, expiry and the nonce from the cookie.
3. Resolution, in order: (a) a `user_identities` row matches `(google, sub)`: sign that user in; (b) otherwise a user has the same email (case-insensitive) and Google says `email_verified`: create the identity (auto-link) and sign in; (c) otherwise, with `email_verified`, create a user with a null `password_hash` plus the identity; (d) `email_verified` false: refuse (`unverified`). Anything else, including a Google error, is `failed`.
4. Success issues the same refresh cookie as `POST /auth/login` (`TokenService.issue`, `refreshTokenCookieOptions`) and redirects to the web `/auth/callback`, which gets its access token from `POST /auth/refresh`. No token, email or Google detail ever goes in a URL; failures redirect to `/login?error=<code>`. `FRONTEND_URL` falls back to the first `CORS_ORIGIN` entry, as for password-reset links.

Accounts without a password are handled explicitly at every `bcrypt.compare` call site, never compared against null: login returns the same generic invalid-credentials 401 (no account enumeration), `PATCH /auth/password` lets them set a first password without `currentPassword`, `DELETE /auth/account` takes `{ confirmEmail }`, and forgot/reset password sets a first password unchanged. The feature is off (both routes 404) until the three `GOOGLE_*` variables are set; the web button is hidden separately until `NEXT_PUBLIC_GOOGLE_LOGIN=1`.

### 4.3 Catalog import (offline, scoped, from open sources)

No runtime external calls, no `sync_log`, no filter-hash dedup. The catalog is populated entirely ahead of time by a manually-run offline script, and `GET /catalog` only ever reads Postgres.

**v1 source (primary):** open data — Wikipedia mintage lists / US Mint publications for U.S. coin data, Wikimedia Commons for images. License/ToS confirmed directly (backlog task 0.2, see [docs/catalog-data-licensing.md](../docs/catalog-data-licensing.md) for the full check): no API key or hard rate limit, but the Wikimedia API does require a descriptive `User-Agent` with contact info per its API:Etiquette policy (incorporated into the Wikimedia Terms of Use by reference) — the import script must set one, not skip it. usmint.gov itself blocks automated fetches outright (403 on every policy/terms URL tried) — it's a manual cross-reference source only, same as v1 already treated it, never something the script fetches from programmatically.

Image licensing needs per-image handling, not a blanket assumption: U.S. Mint-credited images on Commons are typically public domain, but Commons also hosts user-photographed coin images under CC BY-SA and similar share-alike licenses that carry an attribution obligation — and usmint.gov's own copyright page is explicit that *nothing* on it should be assumed public domain by default, so "US Mint-sourced" alone isn't a safe shortcut either. Two safeguards, both cheap: (1) the import script only pulls images where the Commons `imageinfo` API's `extmetadata.Copyrighted` is `"False"` or `extmetadata.AttributionRequired` is `"false"` — confirmed live against real Commons files (docs/catalog-data-licensing.md §2) — and records `image_source`/`image_license` (from `extmetadata.Credit`/`LicenseShortName`) per coin row rather than assuming one blanket license for everything imported; (2) regardless, add a one-line attribution note in the app footer covering Wikipedia-derived catalog data generally (CC BY-SA), since that's a one-sentence cost that removes the question entirely rather than requiring the import script to get every edge case right. Coin *design* copyright (separate from photo copyright) is also settled for the current scope: any US coin published before March 1, 1989 is public domain by rule (US coins have never carried a copyright notice) — Lincoln Wheat Cents (1909–1958) and Morgan Dollars (1878–1921) both clear this cleanly; a future State Quarters template (1999–2008) would not, and needs its own per-design employee-vs.-contractor check before import, per docs/catalog-data-licensing.md §3.

**Image storage: re-hosted in Cloudflare R2 by the offline import.** `pnpm run upload-images` in `scripts/import-catalog` (run by hand, like the import) takes every fixture image that passes the license gate (`toImageFields` in `lib/image.ts`), downloads it once through the same paced, retried Commons request path with the descriptive `User-Agent`, one request at a time, and uploads it to the project's R2 bucket under a content-addressed key, `coins/<sha256 of the bytes>.<ext>`, with its Content-Type and `Cache-Control: public, max-age=31536000, immutable`. A key that already exists (HeadObject) is not uploaded again, and every result is recorded in the committed `scripts/import-catalog/image-manifest.json` (fixture image URL → key, sha256, size, content type, upload time). The import then writes `${R2_PUBLIC_BASE_URL}/${key}` into `coins.image_url` when `R2_PUBLIC_BASE_URL` is set and the manifest has the coin's image; otherwise `image_url` is the fixture's Commons URL, as before. The import itself still makes no network call. Fixtures keep their Commons URLs as the record of where each image came from, and `image_source`/`image_license` are unchanged (the Commons author and license, not R2). Nothing in `apps/api` or `apps/web` uploads anything, and there is still no external call at request time. This replaces the earlier "hotlink" MVP choice; see the [ADR](adr/2026-12-01-catalog-images-hosted-in-cloudflare-r2.md). It is still separate from user photo uploads, which remain a non-goal.

```
scripts/import-catalog  (run manually, ahead of deploy — not request-time, not a scheduled job)
  → reads/parses the chosen open source(s) for a given denomination/country scope
  → normalizes into the coins schema (country, year, denomination, mint_mark, variety,
    image_url, image_source, image_license)
  → sanitizes mint_mark/variety specifically: any of null, undefined, or a source-specific
    "none" placeholder ("None", "N/A", whitespace, etc.) is coerced to the literal '' before
    the value reaches Prisma — the DB's NOT NULL DEFAULT '' constraint (§4.1) only dedupes
    correctly if '' is the *only* representation of "no mint mark" that ever gets written;
    a stray alternate placeholder slipping through defeats the unique constraint silently
  → skips (or fetches without image_url) any image whose license the app can't satisfy —
    public-domain-tagged only for v1, not "whatever Commons returns for a search"
  → image_url: the R2 URL from image-manifest.json when R2_PUBLIC_BASE_URL is set and the image was uploaded by `pnpm run upload-images`, else the source URL
  → upserts into Postgres, deduped on the natural key (country, denomination, year, mint_mark, variety)
  → resumable: safe to stop and re-run partway through; idempotent: re-running a
    completed scope is a no-op, matching the same "upsert on natural key" pattern
    already used for seed templates (§4.4)
```

**Numista: optional, permission-gated, future enrichment only — not a v1 dependency.** If pursued later to backfill `numista_type_id` or fill gaps the open sources don't cover:
1. Email contact@numista.com for permission first — their ToS prohibits substantial extraction of the database, and this isn't optional groundwork to skip.
2. Scope any import by country + denomination, never whole countries — start with US cents, on the order of 50–100 requests.
3. The import script must be resumable and idempotent (same requirement as above) so a re-run after a failure or a quota limit doesn't waste requests re-fetching what already succeeded.
4. Check OpenNumismat's downloadable SQLite catalogs first as a possible ready-made seed (email the author about non-private use before relying on it) — it may cover the gap without spending Numista quota at all.

**No theme/subject tags in v1 — cut entirely, not hand-tagged.** An earlier draft of this doc had the import script or canonical-set authoring hand-tag coins by theme; that's dropped along with the `tags`/`coin_tags` tables (§4.1, PRD Requirement 15). None of the open sources carry subject metadata, and a "themed set" is still buildable in v1 without it — manual pick, or cloning another user's already-themed public set (§4.6). Wikidata's "depicts" property remains a plausible automated source if tagging is reintroduced post-MVP.

Failure handling: the import script fails loudly and stops rather than partially importing — safe to do because it's resumable (above), so a failed run costs re-running from where it stopped, not a corrupted partial catalog. There's no live request-path fallback to design for, because there's no live request-path call at all.

### 4.4 Canonical sets & seed templates

Canonical sets are defined as versioned JSON templates under `seed/templates` (PRD requirement 17); this section specifies how those templates are structured and loaded.

- Each canonical set is one JSON file: `seed/templates/us-presidents.v1.json`, containing the set's name, description, and either a static list of coin natural-key references (`country`/`denomination`/`year`/`mint_mark`/`variety`, or a `numista_type_id` where one happens to exist) or a filter definition (e.g. "all US cents 1909–1958") resolved against the already-imported catalog — never against a live external call, since by the time this script runs, `scripts/import-catalog` (§4.3) has already populated Postgres.
- The version suffix (`.v1`) matters because canonical sets can be corrected or expanded later without silently changing a set that users already cloned into their own collection — `canonical_sets.template_version` records which template version a given canonical set row came from.
- A one-off admin script (`apps/api` CLI command, run manually — not scheduled) reads every file in `seed/templates/`, resolves each entry against the catalog already in Postgres, and upserts into `canonical_sets` + `canonical_set_coins` (setting `position` per §4.1, skip-on-conflict against `canonical_set_coins`' `@@unique([canonicalSetId, coinId])` — a template author accidentally listing the same coin twice, or re-running the script after a partial failure, produces one row, not a duplicate slot). This runs strictly after the catalog import (§4.3), not instead of it.
- Once a user clones a canonical set into `user_sets`, it's a fully independent copy — editing it never touches the canonical template or other users' clones.
- Per the PRD's descope guidance: if the general seed-template pipeline runs short on time, fall back to one hardcoded canonical set inserted directly (skipping the general-purpose JSON-driven script) rather than dropping canonical sets — they're required by the success metric.

### 4.5 Error handling & retries

- Catalog import script (§4.3): single retry with backoff on transient network errors when pulling from the open-source site/dataset, then stop and report — no partial-import fallback needed, since re-running is safe by design (resumable/idempotent). No live request-path Numista/network dependency exists to retry against at request time.
- Auth: JWKS fetch failures fall back to the last successfully cached key set for a short grace window rather than hard-failing every request if Neon Auth has a transient blip.
- Set/collection mutations are simple single-row Postgres writes — no distributed transaction concerns at this scale.

### 4.6 Set visibility & sharing (public by default)

Every `user_set` is public in v1 — there's no `is_public` column and no permission check gating *read* access to another user's set (PRD Requirement 18). What's still owner-restricted is *writing*: `PATCH /sets/:id`, `PATCH /sets/:id/coins`, and `DELETE /sets/:id` keep the existing ownership check (404 unknown, 403 foreign — the same two-tier pattern used elsewhere in this codebase), since "public" means viewable and cloneable, not editable by anyone but the owner.

**Discovery:** `GET /sets/public` lists every `user_sets` row across all users (no auth required), paginated (`page`/`limit`, §3) — in v1 this is literally "all user sets," since none are private yet; once `is_public` ships post-MVP this becomes `WHERE is_public = true` and the endpoint's contract doesn't change. `GET /sets/public/:id` returns one set's detail and coin list, also unauthenticated. Neither endpoint exposes anything beyond the set itself — no owner display name, profile link, or other user-identifying detail, since public profiles are explicitly out of scope (PRD Non-Goals) and the set data alone is enough to support browsing and cloning.

**Cloning:** `POST /sets`'s `cloneFrom` (§3) accepts a canonical set or a public user set, both resolving to the same operation — copy the source's ordered coin list into a new `user_sets` row owned by the caller, recording `cloned_from_canonical_id` or `cloned_from_user_set_id` accordingly (§4.1). Once cloned, the copy is fully independent (same rule already established for canonical-set clones, §4.4) — editing it never touches the original, whoever owns it. That independence also holds if the original is later *deleted*: both lineage FKs are `onDelete: SetNull` (§4.1), so the clone survives with `cloned_from_user_set_id` reset to `null` rather than being pulled down with its source.

**Gap view on a set you don't own:** `GET /sets/:id/gaps` is not owner-restricted — a logged-in caller can request gaps for any public set, not just their own, and the response is computed against *the caller's own* `ownership` rows (§4.1's existence-based model makes this natural: the query just left-joins the requested set's `user_set_coins` against `ownership WHERE user_id = <caller>`, regardless of who owns the set). This means a user can browse someone else's public set and immediately see how many of its coins they personally already own, before deciding whether to clone it — a natural side effect of ownership being global-per-user rather than per-set, not a special case that needed separate design. Anonymous callers don't get this (no `user_id` to join against) — they see the plain coin list via `GET /sets/public/:id` only, consistent with anonymous access being read-only everywhere else in the app (PRD reqs 1–2).

**Post-MVP: `is_public` flag.** Add `is_public boolean NOT NULL DEFAULT true` to `user_sets` via a normal migration — the default preserves current (all-public) behavior for every existing row, so this ships without a backfill or a breaking change. `GET /sets/public`/`GET /sets/public/:id` add an `is_public = true` filter/check; `GET /sets/:id/gaps` and cloning gain a visibility check alongside the existing ownership check (owner OR `is_public`). Deliberately not built now — it's a permission check with no real payoff at v1's target scale (personal use and small-scale testing, effectively one real user), so it's cut rather than half-built.

### 4.7 Catalog contribution & review (user-submitted coins)

Added 2026-07-25, after v1's core loop shipped. Logged-in users can add a coin the catalog is missing (PRD Requirement 19) — the catalog import script (§4.3) only ever covers what someone thought to seed ahead of time, and a real collector will eventually own something it doesn't have yet.

**Submission.** `POST /catalog` (auth required) takes every field `coins` actually requires to create a row, not just the natural-key ones: country, denomination, year, mint mark, variety, **and `name`** — `coins.name` is `NOT NULL` with no default (§4.1) and drives the catalog search form (§3.1), so a submission missing it isn't just incomplete, it fails to create at all. Mint-mark and variety run through the identical sanitize-to-`''` normalization the offline import script already applies (§4.3), so `"None"`/`"N/A"`/whitespace/`null` all collapse to the one representation the natural key actually dedupes on; country/denomination/name are trimmed and the dedup check below (not the DB constraint, which stays case-sensitive) treats country/denomination case-insensitively, so `"usa"` submitted against an existing `"USA"` is caught as a duplicate rather than silently creating a visually-inconsistent second entry. The normalization function (`sanitizeIdentityField`, currently `scripts/import-catalog/lib/sanitize.ts`) should move into `packages/shared` so the import script and this endpoint share one implementation instead of two copies that can silently drift apart — exactly the class of bug §4.1's import notes already warn about, just with a second writer now. The created row gets `status: 'pending'`, `submitted_by_user_id: <caller>`, `submitted_at: now()`.

A submission form only realistically needs a free-text country/denomination the first time either value is ever introduced to the catalog — every other submission is filling a gap in an already-seeded series (a missing year/mint/variety of an existing country+denomination), where a picker populated from the catalog's own distinct existing values would prevent most casing/spelling drift before it happens. Worth building once there's a cheap way to query distinct values, but not required for this to ship correctly — the case-insensitive dedup check above is what actually prevents a duplicate from existing, a picker just prevents the *cosmetic* inconsistency of two visually-different strings both being "correct."

**Dedup, checked twice on purpose.** The service looks for an existing row matching the normalized natural key across *every* status (`approved`, `pending`, `rejected`) and returns 409 if one exists; the DB's own `@@unique([country, denomination, year, mintMark, variety])` constraint (§4.1, unchanged) is the backstop that catches anything the app-level check races past. A coin already in the catalog under any status blocks a new submission of the same natural key — including a `rejected` one, since resubmitting doesn't create a second row, correcting the existing row's status does (§4.1).

**Discoverability vs. access.** `status` is a 3-value enum (`approved` | `pending` | `rejected`), default `'approved'` (§4.1) — every pre-existing/imported row is `'approved'` by construction. `GET /catalog` filters to `status = 'approved'` by default; that's the only thing review actually gates. `GET /catalog/:id` is **not** status-filtered — a coin is reachable by direct id regardless of status, the same way a `user_set`/`canonical_set`'s coins are reachable without a separate per-coin visibility check (§4.6). Practically, this means a `pending` coin already added to a set is visible to anyone who can see that set (all sets, by default — §4.6): approval controls catalog *browse/search* discoverability, not access via a known id, consistent with how visibility already works everywhere else in this app. `status`/`submitted_at` are part of the shared `CatalogCoin` shape returned by both endpoints (so the web app can render a "pending review" badge on a coin's detail page, §3.1); `submitted_by_user_id` deliberately is **not** — `GET /catalog/:id` is unauthenticated and reachable by anyone, so putting a raw user id on a publicly-readable payload would leak submitter identity for no product benefit. The submitter doesn't need it echoed back either: `POST /catalog`'s own response, returned once at submission time, is enough for the frontend to know "I submitted this."

**The submitter isn't blocked on review.** `user_set_coins` and `ownership` join to `coins` by id only and have never filtered on any coin attribute (§4.1), so the id `POST /catalog` returns can be used immediately in `PATCH /sets/:id/coins` and `PATCH /collection/:coinId`, exactly like any other catalog coin. Review only ever changes whether *other* users can find it via `GET /catalog`.

**Getting a pending coin into a set, concretely.** The only existing UI for adding a coin to a set is the "Add coins" panel on `/sets/[id]` (§3.1), and it searches via `GET /catalog` — which, after the filter above, will never surface the caller's own pending coin. Rather than teach that endpoint an optional-auth "and also show my own pending coins" mode (a pattern nothing else in this API used at the time — every route was either `@Public()` with no user context at all, or fully guarded, §4.2; this was later revisited for a different purpose, see "Recovery path" below), the submission flow's own confirmation step is the add mechanism: `POST /catalog`'s response already has the new coin's id, so the confirmation screen lists the caller's own sets (`GET /sets`, already built) and lets them add the new coin to one directly via the existing `PATCH /sets/:id/coins` — no catalog search involved for this one coin. A caller with no sets yet gets a lightweight inline "create a set and add this coin" option instead (`POST /sets` immediately followed by the same `PATCH /sets/:id/coins` call), rather than being routed to the general `/sets/new` page, which has no way to carry a preselected coin id through — that would just relocate the same "how do I find my own pending coin" problem one page later. This is a narrower, purpose-built path, not a general "browse my pending submissions" feature.

**Recovery path if the confirmation screen is skipped (added 2026-07-31, `docs/backlog_my-submissions.md`).** The gap described in the original version of this section — a caller navigating away from the submission confirmation had no way back to a pending coin, since `GET /catalog` was `status: 'approved'`-only and there was no other authenticated list — turned out to be worth closing rather than a theoretical edge case. Built as `submittedByMe=true` on the *existing* `GET /catalog` (§3), gated behind a new **optional-auth** pattern rather than a second endpoint: `OptionalJwtAuthGuard` (`apps/api/src/auth/guards/optional-jwt-auth.guard.ts`) overrides Passport's `handleRequest` to resolve `undefined` instead of throwing on a missing/invalid/expired token, so `GET /catalog` — still `@Public()` — can now populate `req.user` when a valid token *is* present without rejecting anonymous callers. `submittedByMe=true` is only honored when a caller is actually authenticated; sent anonymously, it's silently ignored and the endpoint behaves exactly as before. When honored, it *replaces* the `status: 'approved'` filter with `submittedByUserId: <caller>` across every status, rather than OR-ing into the normal browse results — matching this section's original framing ("a small page listing the caller's own submissions regardless of status") precisely. `apps/web/src/app/catalog/mine/page.tsx` is that page, reachable from `SiteNav`'s authenticated link group; the frontend still doesn't need `submitted_by_user_id` echoed back (the reasoning two paragraphs up is unchanged) since it already knows which coins are "mine" from having asked for them by `submittedByMe=true` in the first place. This is purely a *recovery* path — the submission-confirmation flow described in "Getting a pending coin into a set" above is still the primary add mechanism and is unchanged.

**Review, v1: manual, direct-to-database, no admin role or endpoint.** There's realistically one reviewer (Andrew) and a handful of submissions — building `@Admin()` guards, an approval endpoint, or a review UI for a queue that size is pure overhead the app doesn't need yet, the same reasoning already applied to deferring `is_public` above and to skipping rate limiting (§5). Approving or rejecting a pending coin is a direct `UPDATE coins SET status = ... WHERE id = ...` via Prisma Studio or a throwaway script — the same "manual, direct DB" pattern already used for every cleanup/verification pass logged in `CLAUDE.md`. Rejected rows are never deleted — nothing in this schema has ever deleted a `coins` row, and this doesn't start (there's no `onDelete` path defined for it, §4.1) — a rejected coin just stays permanently excluded from `GET /catalog`, and a bad rejection is fixed by flipping the status back, not by recreating the row.

**Submissions from the CSV import (added 2026-12-11, `docs/backlog_import-own-coins.md`).** PRD Requirement 19a: the import's confirm (§3) can add rows that match no catalog coin as the caller's own pending coins, owned at once. A new column `coins.submission_source` (`enum SubmissionSource { form import }`, default `form`, added by an additive migration, so every earlier submission is `form`) records where a submission came from. It is on the submitter's and the admin selects only, never on `CATALOG_COIN_SELECT`. A coin created this way stores **identity facts only**: country, denomination, year, mint mark and variety from the user's (fixed-up) row, plus the generated name `"<country> <denomination>"`, `status: 'pending'`, `submitted_by_user_id`, `submitted_at` and `submission_source: 'import'`. Nothing else from the uploaded file (titles, catalogue numbers, prices, images) reaches the database. Submissions in one request with the same natural key (country and denomination compared case-insensitively, as in `POST /catalog`) collapse to the lowest line. Each remaining one is looked up across every status: an `approved` coin is reused (owned, no new row; `ownedExisting`), the caller's own `pending` coin is reused, another user's pending coin or any `rejected` coin is skipped with `already_submitted` (the same visibility rule as set sync), and otherwise a new coin is created. The whole confirm is one transaction: a per-user advisory lock (`pg_advisory_xact_lock(hashtextextended(userId, 0))`) serialises one user's confirms with submissions, the caller's pending count is checked against `MAX_PENDING_PER_USER` (1,000) before any write (400 `IMPORT_TOO_MANY_PENDING`), then the coins are created, ownership rows written with skip-on-conflict and grades set (a `grades` entry wins over a submission's grade). A unique-constraint race (P2002) rolls everything back and returns 409; re-confirming then resolves it. A confirm without submissions takes none of these steps. Because the preview's snapshot includes the caller's own pending coins, re-importing the same file shows those rows as matched ("Your submission, waiting for review") instead of offering them again; `parsed` prefills resolve against approved coins only, so every prefilled value is one `GET /catalog/facets` lists. Review: `/admin/submissions` shows form submissions by default with a Source filter (`GET /admin/coins?source=`), lists pending import coins grouped by exact country and denomination (`GET /admin/coins/import-groups`), and approves a whole group at once (`POST /admin/coins/approve-group`, one update limited to pending import coins). Approval only makes the coins public; their owners keep them, and a later catalog import that meets such a coin as a conflict ([ADR](adr/2026-11-26-catalog-import-leaves-non-approved-coins-alone-as-conflicts.md)) can fill in the official data on the same row.

## 5. Scale & Reliability

**Load estimate:** designed for personal use and small-scale testing, not real multi-tenant load — 1 real user today, with informal headroom for a handful of testers. At that scale, request volume is trivially low (dozens of requests/user/session) — none of Neon/Render/Vercel free-tier limits are a realistic constraint.

**"Effectively single-user" is an assumption about who shows up, not something the app enforces.** Registration is open (PRD requirement 3 — anyone can create an account, no invite/approval gate), sets are public by default (§4.6), and there's no rate limiting anywhere (§7). Nothing in the app actually stops a stranger from finding it, registering, and hammering `GET /sets/public` or `POST /sets` in a loop; the "small-scale testing" framing describes the expected traffic, not a guarantee about it. That's an acceptable v1 trade — building rate limiting for load that isn't expected to materialize is exactly the kind of preemptive work this doc has avoided elsewhere (§6) — but it's worth being conscious of specifically at the moment of deploying publicly (Build Roadmap buffer week), since "designed for personal use" quietly stops being true the instant the URL is public and reachable by anyone, not just at some later point when a user count crosses a threshold.

**Known free-tier friction:**
- Render free web services spin down after 15 minutes without inbound traffic, and the first request after that waits 30-60 seconds on a cold start. Since 2026-11-29 the API is kept warm by a Cloudflare Worker cron (`apps/keep-warm`) that requests `GET /api/v1/health` every 10 minutes ([ADR](adr/2026-11-29-render-api-kept-warm-by-cloudflare-cron.md)). Running 24/7 uses 720-744 of the workspace's 750 free instance hours a month, so the API must stay the only free web service in the Render workspace.
- Neon's free tier autosuspends compute after 5 minutes of inactivity — a cold-start effect on the first query (a few hundred milliseconds), independent of Render's. This stays an accepted trade-off: `GET /health` runs no query, so the keep-warm ping doesn't wake Neon or spend its free-plan compute hours.
- Vercel free tier has no meaningful constraint at this scale.

**Failover:** none needed at this scale — single region, single instance of each service is appropriate. Not worth adding redundancy before there's real multi-user load.

**Monitoring:** Render and Vercel's built-in logs/dashboards are sufficient for v1. No need for a dedicated observability stack yet.

## 6. Trade-off Analysis

| Decision | Chosen | Alternative | Why |
|---|---|---|---|
| Auth | Hand-rolled JWT (bcrypt + Passport) | Neon Auth | Already built and verified working under v1, fully self-contained (no runtime dependency on an external service's uptime, consistent with the "no runtime external calls" principle used everywhere else in this doc), and avoids tying a solo one-week timeline to validating an unfamiliar integration against a service still in Beta. Neon Auth's original appeal (no extra service to run, JWKS fits a separate backend cleanly) remains true — worth revisiting once it's out of Beta |
| ORM | Prisma | Drizzle | Better-known by hiring managers reviewing a portfolio project, mature NestJS integration patterns, migrations are simpler to reason about solo. Drizzle's lighter runtime isn't a meaningful win at this scale — worth revisiting only if cold-start latency from Prisma's engine becomes noticeable |
| API style | REST | GraphQL | Domain is resource-shaped (catalog, sets, collection) with no deep nested-query needs; GraphQL's flexibility isn't earning its complexity here |
| Catalog data source | Open data (Wikipedia/US Mint/Wikimedia Commons) | Numista API | Free, no ToS extraction restriction, no per-request quota to manage for v1; Numista remains available later as a permission-gated enrichment layer once genuinely needed, not blocked on, just deferred |
| Catalog sync | Manual, offline, resumable import script | Scheduled bulk import / on-demand fetch + cache | Avoids needing a persistent worker process, which free-tier Render doesn't comfortably support, and avoids any runtime dependency on an external source at all — the catalog is either in Postgres or it isn't, with no cache-invalidation question to design for |
| Ownership scope | Per-user, global (not per-set) | Per-set ownership records | Matches the PRD's "view full collection" requirement directly and avoids the same coin having contradictory owned/not-owned states across sets |
| Grade field | One optional adjectival grade per ownership row (nullable enum column) | Separate grades table / Sheldon numeric | Adds condition without touching ownership's existence semantics, gap queries or completion %, as one additive nullable migration; a separate table is only needed for duplicates (still out of scope), and Sheldon 1–70 numbers are finer than circulation-coin collectors need |
| Theme/subject tags | Cut from v1 entirely | Hand-tagged in canonical sets only | No free source covers it well, and it's not on either Success Metrics path (filter-built or canonical-set-derived); the "themed set" use case is still reachable via manual pick or cloning a public set (§4.6), so nothing is actually lost |
| Set visibility | Public by default, no per-set flag | `is_public` flag from day one | A flag with no way to ever be `false` in practice (single real user, no other users to hide a set from yet) is schema/UI cost with zero v1 payoff; the migration to add it later is additive and non-breaking (§4.6), so nothing is lost by deferring it |
| Set-editor position assignment | Append-only (`max(position) + 1`) | Full drag-and-drop reordering | Avoids a re-indexing transaction (or a fractional-position scheme) for a feature no one's validated wanting yet; a user can still fully control final order by building the set in the order they want, just not by reordering after the fact |
| Catalog contribution review | Manual, direct-to-DB status flip | Admin API / full admin review UI | One realistic reviewer, a handful of expected submissions — an approval endpoint or UI is schema/build cost with no v1 payoff, same reasoning already applied to deferring `is_public` above; revisit if submission volume or reviewer count ever grows beyond what direct DB access comfortably handles (§4.7) |

## 7. What to Revisit as It Grows

- **Catalog breadth:** if the open-source data proves too thin (missing denominations/countries), pursue Numista as an enrichment layer following the permission-gated process in §4.3 — email first, scope by country + denomination, resumable/idempotent script — rather than reaching for it reflexively.
- **Theme/subject tags:** reintroduce `tags`/`coin_tags` (§4.1) if theme-based browsing proves worth the schema/UI cost — Wikidata's "depicts" property is a plausible automated source at that point, rather than hand-tagging from scratch.
- **Set visibility:** ship the `is_public` flag (§4.6) once there's more than one real user and someone actually wants a private set — an additive, non-breaking migration, not a redesign.
- **Set-editor reordering:** if users actually want to reorder coins mid-set (not just append), add either a bulk re-index endpoint (rewrite all affected `position` values in one transaction — fine at v1's per-set row counts) or switch to fractional positions (insert between two existing values without touching anything else — worth it only if sets get large enough that a full re-index becomes noticeably slow). Don't build either preemptively (§6).
- **Image hosting:** done (2026-12-01). Catalog images moved off hotlinked Commons URLs into the project's Cloudflare R2 bucket, uploaded only by the offline `pnpm run upload-images` command in `scripts/import-catalog` (§4.3, [ADR](adr/2026-12-01-catalog-images-hosted-in-cloudflare-r2.md)); the import points `image_url` at R2 once an image is in `image-manifest.json`.
- **Catalog sync mechanism:** if the catalog needs to update more often than "occasionally re-run the import script by hand" (e.g. once real-time Numista enrichment is in play), revisit moving to a scheduled job — only relevant once Render is on a paid tier that can run a persistent worker/cron, since free-tier Render doesn't support one.
- **Ownership model:** coin grades were added (2026-11-02) as a nullable column on the existing row, without a redesign. If duplicate tracking or per-set grades ever come in (both still explicit non-goals), the `ownership` table will need a redesign — likely moving from a `(user_id, coin_id)` composite key to a proper `ownership_id` with a quantity column, since the current existence-based model (§4.1: owned = row exists, not owned = row absent) can't represent "I own two of these."
- **Auth:** if the app opens to real multi-tenant usage, revisit rate limiting and abuse protection on write endpoints — none is in place for v1 since it's effectively single-user.
- **Premium tier:** noted in the PRD as future-only; once it's real, it likely needs its own billing-state table and a plan-gating check in the API guards, not a redesign of the core data model above.
- **Catalog contribution review:** if submission volume (or the number of people who'd need reviewer access) ever outgrows what's comfortable to handle directly in Prisma Studio, add a minimal `@Admin()`-guarded list/approve/reject API (§4.7) before reaching for a full review UI — the same incremental-build bias already applied to `is_public` and set-editor reordering above.
- **"My submissions" view:** built 2026-07-31 (§4.7, `docs/backlog_my-submissions.md`) — `GET /catalog?submittedByMe=true` plus `apps/web/src/app/catalog/mine/page.tsx`. No longer deferred.