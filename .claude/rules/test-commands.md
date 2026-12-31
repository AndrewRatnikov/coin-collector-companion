# Running tests in a fresh checkout or worktree

A fresh `git clone` / `git worktree add` + `pnpm install` is missing two generated things that the test suites need. Set them up before trusting a red result:

- **`packages/shared` build output.** `dist/` is gitignored and nothing builds it on install. `apps/web` tests and every `apps/api` typecheck/build resolve `@coin-collector/shared` through it. (`apps/api`'s Jest maps straight to `src`, so api tests alone don't need it.) Without it: `Failed to resolve entry for package "@coin-collector/shared"` (web) or `TS2305: has no exported member` (api typecheck). Fix: `pnpm --filter @coin-collector/shared build`. Also rebuild it after any edit to `packages/shared/src`.
- **Prisma client.** Since Prisma 7 the client is generated into `apps/api/src/generated/prisma`, which is gitignored, and nothing generates it on install. Without it every api suite that imports a service fails with `Cannot find module '../generated/prisma/client'`, and the api typecheck and build fail the same way. It looks like a broken import but isn't. Fix: `pnpm --filter api exec prisma generate` (no `DATABASE_URL` or `.env` needed). Run it again after any `schema.prisma` change.

The scope is the whole test **command**, not the current task: `pnpm --filter api test` runs every `apps/api` suite, so the Prisma step is needed even if your change never touches Prisma errors.

Known-good commands for a fresh worktree:

```bash
# api
pnpm --filter api exec prisma generate && pnpm --filter api test
# web
pnpm --filter @coin-collector/shared build && pnpm --filter web test
```

## Browser tests (`pnpm test:browser`)

```bash
pnpm --filter web exec playwright install chromium   # once per Playwright version
docker run -d --name ccc-browser-test -e POSTGRES_USER=test -e POSTGRES_PASSWORD=test \
  -e POSTGRES_DB=ccc_browser_test -p 5433:5432 postgres:16-alpine
BROWSER_TEST_DATABASE_URL=postgresql://test:test@localhost:5433/ccc_browser_test pnpm test:browser
pnpm test:browser -- --grep "want list"              # arguments after -- go to playwright test
```

- It does its own setup (shared build, `prisma generate`, migrations, a few fixtures and templates, both builds), so a fresh worktree needs only `pnpm install` and the Chromium download. `BROWSER_TEST_SKIP_BUILD=1` skips the builds, and is only safe right after a full run of this command: the web build has the API address built in.
- **It refuses to start** unless `BROWSER_TEST_DATABASE_URL` is on `localhost`/`127.0.0.1` and the database name contains `browser_test`, or when port 3000 or 4000 is taken (a dev server). Free the port; don't change the ports or the check.
- **A test that needs more catalog data** fails on a fresh database even if it passes on yours: add the fixture or template to `FIXTURES`/`TEMPLATES` in `apps/web/e2e/run.mjs`.
- **429 in a browser test** means two tests shared a client address, or one test made more than 5 register/login requests: register through `api.register` and sign in once through the form. Don't raise the limits.
- **Name files `*.e2e.ts`** (`*.phone.e2e.ts` for the 390 × 844 touch project). `*.test.ts` in `apps/web/e2e` runs under vitest instead (that's where `database-guard.test.ts` lives).
- **Wait for the next page before using a link that both pages have.** After clicking a nav link, assert the URL or heading first: the dashboard and the Checklists page both show a "Lincoln Bicentennial Cents" link, and clicking too early opened the wrong one.
- It overwrites `apps/web/.next`; rebuild before using a local production build.

Live-DB work (running a seed or migration for real, psql spot checks against production; local `.env` points at the separate Neon `dev` branch) is a manual step. Automated runs have no DB credentials. Leave those backlog items unchecked with a "pending manual pass" note instead of marking them done on the strength of mocked-Prisma unit tests.
