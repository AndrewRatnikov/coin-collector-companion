# `apps/web`

Next.js (App Router) frontend for Coin Collector Companion. See root [CLAUDE.md](../../CLAUDE.md) and [docs/system-design.md](../../docs/system-design.md) for architecture and conventions.

All commands below run from the repo root.

```bash
pnpm --filter web dev     # dev server
pnpm --filter web build   # production build
```

## Service worker

`public/sw.js` lets the want lists a user has opened load without a connection. It stores the HTML of `/offline`, `/want-list` and `/sets/[id]/missing`, plus the static files those pages name. It never stores API responses: list data is in `localStorage` (`src/lib/saved-lists.ts`). It is registered in production builds only, once someone has signed in on the browser, so `pnpm --filter web dev` never runs it.

### Switching it off

Change both constants in one deploy (a test fails if they disagree):

1. `SWITCHED_OFF = true` in `public/sw.js`
2. `SERVICE_WORKER_ENABLED = false` in `src/lib/pwa/service-worker.ts`

On its next online visit, each browser deletes the stored pages and unregisters the worker. `/sw.js` is served with `no-cache`, so browsers always check for the new version. Don't delete `sw.js` instead: a missing file leaves the old worker running. Keep the switched-off version deployed, because a browser that hasn't visited since still has the old one. To switch the worker back on, change both constants back.

### Checking it in a real browser

`scripts/offline-check.mjs` makes a production build, runs it against a stub API on localhost, opens both lists, stops the servers, reopens the browser and reads the lists. Still offline, it marks a coin as owned, closes and reopens the browser, and checks that the coin is still marked. It then reconnects, checks that exactly one request sent the coin, signs out offline and checks that nothing is left. It uses the web app's `@playwright/test` and its Chromium (`pnpm --filter web exec playwright install chromium` once); `PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs` uses another copy instead. CI runs it in the "Browser tests" job.

```bash
OFFLINE_CHECK_OUT=/tmp/offline-check node apps/web/scripts/offline-check.mjs
```

It exits non-zero on the first failed step. Phone-sized screenshots in light and dark go to `OFFLINE_CHECK_OUT` (a new temporary folder if unset). It overwrites `apps/web/.next`, so run `pnpm --filter web build` again before using a local production build.
