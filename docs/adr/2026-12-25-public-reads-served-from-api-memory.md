# Anonymous public reads are served from the API's memory, so crawlers and landing visits don't wake Neon

- **Status:** Accepted
- **Date:** 2026-12-25
- **Source:** branch `perf/public-cache-neon-idle` (Neon free-plan compute budget)
- **Code:** `apps/api/src/public-cache/`, `apps/api/src/catalog/catalog.service.ts`, `apps/api/src/sets/sets.service.ts`, `apps/api/src/melt/melt.ts`, `apps/api/src/spot-prices/spot-prices.service.ts`, `scripts/import-catalog/lib/cache-refresh.ts`, `apps/web/src/lib/server-api.ts`, `apps/web/src/app/api/revalidate/route.ts`, `apps/web/src/app/page.tsx`, `apps/web/src/app/robots.ts`
- **Amends:** [2026-11-27-robots-allows-all-crawlers-including-ai-training-bots](2026-11-27-robots-allows-all-crawlers-including-ai-training-bots.md) (five SEO tool crawlers are now blocked)

## Context

Neon's free plan gives 100 CU-hours a month and suspends the compute after 5 minutes without queries. The keep-warm ping doesn't touch the database ([ADR](2026-11-29-render-api-kept-warm-by-cloudflare-cron.md)), but crawlers and landing-page visits send a few anonymous public requests every several minutes: coin pages, catalog pages, checklists, public sets, and the landing counts. Each one runs a query, so production was awake about 80% of the day, on pace to use up the month's compute.

Almost all of that traffic reads the same small, rarely changing data: about 1,700-2,500 approved coins, a few curated checklists and the public sets. The web app already caches these responses in Next's data cache (1 hour for lists, 24 hours for coins), but every distinct URL still reaches the API once per interval, and the API went to the database every time.

Constraints: no new service (no Redis, no paid plan), no timer that queries the database, no change to response shapes, sort order, filters, auth or the schema, and the API's Render instance has 512 MB.

## Decision

**1. The API keeps anonymous public reads in its own memory** (`PublicCacheService`, a global Nest provider over a small `MemoryCache` class):

- **Coin pages.** The first anonymous `GET /catalog/:id` loads every approved coin (`CATALOG_COIN_SELECT`, one query) into a map, and every later coin page is answered from it, including coins never opened before. An id that isn't in the map (pending, rejected, unknown, or approved after the load) is read from the database as before, so a submitter still sees their pending coin.
- **Lists and set pages.** The anonymous answers of `GET /catalog`, `/catalog/facets`, `/sets/canonical`, `/sets/canonical/:id`, `/sets/public` and `/sets/public/:id` are stored by their normalized query: only the parameters that change the anonymous answer, in a fixed order, with defaults filled in and `limit` capped (`catalogListCacheKey`, `publicSetsCacheKey`). `hideOwned` and `submittedByMe` are left out because anonymous values are ignored; repeated denominations are trimmed, de-duplicated and sorted. Strings are otherwise kept exactly as sent, because the database, not the key, decides what matches. A 404 is not stored.
- **Who is cached.** Only requests with no user and no `Authorization` header (`@AnonymousRequest()`). Anything that carries a token, even an expired one, and even on a route whose answer doesn't depend on the user, runs its queries as before and is never stored in or served from the cache. The services' signed-in paths (`findAllCanonical()` inside `getSummary`, viewer fields on `GET /catalog`) don't touch it.
- **Melt.** Set details are stored without `melt`. The latest silver and gold price rows are kept in memory, `melt` and its `stale` flag are computed per request from them, and the daily spot price job reloads them right after storing new rows, while the database is awake. A cached page never shows an old price or a wrong `stale` flag.
- **Expiry and clearing.** Entries last 24 hours. Each carries tags, and writes clear the tags they affect at once, after the write commits: a coin approved, rejected or edited in review, or an import group approved → `coins` (catalog lists, facets, the coin map, set details); a user set created, cloned, renamed, given a minimum grade, changed coins or source updates, or deleted, and an account deleted → `user-sets` (public set list and details; a delete also changes its clones' origin, so all of them go). Curated checklists change only through `seed:canonical`, which clears everything (below).
- **Loads.** Simultaneous requests for a missing entry share one load. A failed load isn't stored, so the next request tries again. A load still running when its tag is cleared answers the requests already waiting on it but isn't stored.
- **Limits.** Responses: at most 2,000 entries and 32 MB measured as JSON, least recently used first out. The coin map and the spot prices sit outside that limit, so response traffic can't evict them.
- **Off switch.** `PUBLIC_CACHE=off` sends every read to the database, through exactly the code path the e2e suites use.

**2. Clearing after an offline write.** The catalog import and `seed:canonical` write behind the API's back. After a run that wrote (`--check` and a run that changed nothing call nothing), they `POST` the API's `/api/v1/cache/clear`, then the web app's `/api/revalidate`, each with `Authorization: Bearer <CACHE_REFRESH_SECRET>`. The API goes first because the web app refills from it; if the API call fails, the web call is skipped. A missing setting or a failed call prints a warning, and the run still succeeds. Both routes are off (404) without `CACHE_REFRESH_SECRET`, compare the secret in constant time (SHA-256 of both sides, then `timingSafeEqual`), and allow 5 calls a minute (per client IP on the API, per server instance on Vercel). The web app tags its server fetches by path (`catalog`, `sets`), and the route expires both tags with `{ expire: 0 }`, so coin pages show new photos on the next visit instead of up to 24 hours later.

**3. Fewer pointless visits.**

- `robots.ts` disallows the whole site for serpstatbot, AhrefsBot, SemrushBot, MJ12bot and DotBot, SEO tool crawlers that bring no visitors. Search engines and the AI crawlers keep their groups unchanged.
- The landing page reads its three counts on the server, through the same tagged data cache, and hands them to the client queries as initial data, so a visit makes no browser request to the API for them. Only a count whose server request failed is fetched in the browser, and then from the API's memory. Nothing on the page polls; the "waking the server" line is a one-shot timer.

**4. Single instance.** The cache lives in one process's memory. It relies on the API running as a single Render instance: a second instance would hold its own copy and never hear about the other's clears, so a write on one could leave the other serving the old answer for up to 24 hours. Scaling out needs a shared store or a broadcast clear first.

## Memory

`apps/api/scripts/measure-public-cache-memory.ts` fills the coin map and the response cache to its limits with realistic rows and reports heap growth (Node 26, `--expose-gc`):

| What | Heap |
|---|---|
| Coin map, 2,500 coins | 2.3 MB |
| Coin map, 10,000 coins | 9.9 MB |
| Responses at the 32 MB JSON limit (751 entries of 20- and 100-coin pages) | 20-28 MB |
| Worst case, together | about 30 MB |

The built API idles at about 294 MB RSS (measured on macOS, which usually reads higher than Linux), so the worst case stays near 325 MB, under Render's 512 MB. Real traffic reaches the response limit only if crawlers request hundreds of distinct filter combinations within a day.

## Alternatives considered

- **A health route or a cron that warms the database:** the opposite of the goal; rejected in the keep-warm ADR for the same compute budget.
- **Redis or another shared cache (Upstash, Render Key Value):** a new service and a network hop for data that fits in a few megabytes; it would only pay off with several API instances.
- **Computing `GET /catalog` and facets from the coin map:** would make every filter combination query-free, but Postgres's `ILIKE`, case-insensitive equality and collation-dependent `name` sort would have to be reproduced in JavaScript, with a real risk of answers that differ from today's. Caching the database's own answer by query keeps them identical; revisit if distinct list URLs start to dominate.
- **Longer Next revalidate intervals only:** each distinct URL would still reach the API, and the API the database, once per interval, and new photos would take even longer to show.
- **A timer that refreshes the cache before it expires:** would wake the database on a schedule whether or not anyone visits.

## Consequences

- After warm-up, anonymous public traffic runs no query. A cold API (deploy, restart) needs one query per route and query, plus one for the coin map; after that, the database is touched only by signed-in users, writes, the daily spot price job and its reload, and entries expiring after 24 hours.
- Public data changed outside the API (a manual SQL fix, the import or seed without the refresh settings) shows up to 24 hours late. `POST /api/v1/cache/clear` (or a restart) fixes it at once.
- Every e2e suite except `public-cache.e2e-spec.ts` runs with `PUBLIC_CACHE=off` (`test/support/public-cache-off.js`), because they write rows through Prisma and then read public routes. The cache's own suite turns it on, counts every query through a Prisma query extension, and checks it against the real database.
- New write paths that change coins or user sets must call `PublicCacheService.invalidate`, and new public read paths must decide whether they are cacheable; `cache-invalidation.spec.ts` lists the current ones.
- Tests: `memory-cache.spec.ts`, `public-cache.service.spec.ts`, `cache-clear.controller.spec.ts`, `cache-invalidation.spec.ts` and `public-routes-cache.spec.ts` (the real routes over a counting fake database, cached against uncached) in `apps/api/src/public-cache/`; `test/public-cache.e2e-spec.ts`; `apps/api/scripts/import-catalog-cache-refresh.spec.ts` and `seed-canonical-sets.spec.ts`; in the web app, `server-api.test.ts`, `app/api/revalidate/route.test.ts`, `robots.test.ts` and `home-server-data.test.tsx`.

## Manual steps

1. Generate a secret (`openssl rand -hex 32`) and set `CACHE_REFRESH_SECRET` on Render (API) and on Vercel (web, Production), and in local `apps/api/.env` with `CACHE_REFRESH_API_URL` and `CACHE_REFRESH_WEB_URL`.
2. Deploy both. Check: `POST https://api.coincompanion.app/api/v1/cache/clear` without the header answers 401 (404 means the secret isn't set), and robots.txt lists the blocked SEO crawlers.
3. The next day, open Neon's compute chart: active time should drop from about 80% of the day to the signed-in and write traffic only. Render's memory chart should stay well under 512 MB.
