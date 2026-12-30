# A small Playwright suite runs the real web app, API and a throwaway Postgres together, and covers only the core flows

- **Status:** Accepted
- **Date:** 2026-12-27
- **Code:** `apps/web/e2e/` (`run.mjs`, `playwright.config.ts`, `support/`, `*.e2e.ts`), `.github/workflows/ci.yml` (job "Browser tests"), `apps/web/scripts/offline-check.mjs`

## Context

The API e2e suites test each route against a database, and the web unit tests render pages with a mocked API. Nothing ran the built web app against the built API, so a broken contract between them (a request the page stops sending, a field it reads under the wrong name, a CORS or cookie setting) could pass every check. The offline check (`scripts/offline-check.mjs`) runs a real browser, but against a stub API and only for the installable app.

## Decision

- **What it covers.** Seven tests, one per flow, each checking what a user sees and what reaches the server: sign-up, sign-out and sign-in with a reload; the core loop on a curated checklist (0 owned, mark two, count, percent and missing coins, reload, unmark one); a set built from the Add coins sheet's catalog filters; "Mark coins" on the want list (Undo sends nothing, closing the toast sends the mark, the coin is in the collection after a reload); a signed-out visitor (catalog filter, a coin, a checklist, another user's public set, a private page that leads to sign-in); the core loop again on a 390 × 844 touch screen; and a check of the harness's per-test client address.
- **What it leaves to other tests.** Edge cases, validation messages, error states, every grade, price and note rule, CSV, imports, admin pages, Spanish copy, the service worker and offline behaviour, Google sign-in and password reset email stay with the API e2e suites, the web unit tests and the offline check. Visual comparison, Firefox and WebKit are out of scope.
- **Real servers, production builds.** `pnpm test:browser` (`apps/web/e2e/run.mjs`) prepares the database, builds the shared package, the API and the web app (`NEXT_PUBLIC_API_URL=http://localhost:4000/api/v1`), starts `node dist/main.js` on :4000 and `next start` on :3000, runs Playwright, and stops both. Next's data cache (`.next/cache/fetch-cache`) is cleared before each run.
- **A database that can only be local.** The command reads only `BROWSER_TEST_DATABASE_URL` and passes it to every step as `DATABASE_URL`. It stops before doing anything unless the host is `localhost` or `127.0.0.1`, the database name contains `browser_test`, and no query parameter names another host or database (`e2e/support/database-guard.mjs`, unit-tested). Every setting that reaches the internet (Resend, Google, metals.dev, Sentry, PostHog, R2, the cache refresh) is passed empty, and the API runs from an empty folder so it loads no `.env`.
- **Data prepared before the servers start.** `migrate deploy`, then the catalog import and `seed:canonical` limited to three fixtures and one template (`FIXTURES` and `TEMPLATES` in `run.mjs`): the API keeps public reads in memory for 24 hours, so data written after it starts would not show.
- **Independent tests.** Each test makes its own user with a unique email and prepares through the API (`e2e/support/api.ts`) whatever its flow is not about.
- **Rate limits untouched.** The API runs with `TRUST_PROXY_HOPS=1`, and each test sends its own `X-Forwarded-For` address (`10.<run>.<worker>.<n>`), from the browser (`extraHTTPHeaders`) and from direct calls, so the 5-a-minute register and login limits and the 100-a-minute limit count per test. `client-address.e2e.ts` checks both paths.
- **Failures that would otherwise hide.** A test fails on any uncaught page error or 5xx from the API. The service worker is blocked and every request to another site (coin photos, analytics) is aborted.
- **Chromium only.** The refresh cookie is `Secure`; Chromium keeps it on `http://localhost`, WebKit may not.
- **Retries.** One retry in CI, none locally; a test that passed only on its retry is listed at the end, and on GitHub Actions also as a warning annotation and in the job summary (`e2e/support/retry-reporter.ts`).
- **CI.** A separate job, "Browser tests", with its own Postgres service and a cached Chromium, runs on every pull request and push to `main`, then runs the offline check with its own build. No secrets, and nothing points at Neon, Render or Vercel. On failure it uploads `apps/web/e2e-output/` (report, traces, screenshots) for 7 days.

## Alternatives considered

- **Playwright's `webServer` option** to start the servers. It can't prepare the database or run the builds in order, and `pnpm exec playwright test` on its own would then still need those steps; one command that does everything is simpler to run and to read.
- **Dev servers.** Faster to start, but they test a different build than the one deployed, and Next's dev overlay turns some errors into UI.
- **Reusing the CI job's web build.** It is built with `NEXT_PUBLIC_API_URL=http://localhost:4000/api`, without `/v1`, so its requests would all 404.
- **Raising or turning off the rate limits for the tests.** The tests would then run against an API configured differently from production.
- **Testing every page.** Slow and brittle; the details are already covered closer to the code.

## Consequences

- A broken contract between the web app and the API in one of these flows fails a pull request. Each flow was broken on purpose once (ownership request not sent, Undo keeping the mark, logout not sent, the Add coins filters ignored, the catalog's country filter ignored, the phone tab bar's Checklists link) and the matching test failed.
- `pnpm test:browser` overwrites `apps/web/.next` with a build that talks to :4000, like the offline check does. Run `pnpm --filter web build` again before using a local production build.
- Ports 3000 and 4000 must be free; the command stops if either is taken.
- A new flow, page or test id the tests need must keep working on a fresh database with only the seeded fixtures; add a fixture or template to `run.mjs` when a test needs more data.
- The suite is not part of `.claude/verify.json`.
