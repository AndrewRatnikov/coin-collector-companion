# The Render API is kept warm by a Cloudflare Worker cron every 10 minutes; Neon is left to autosuspend

- **Status:** Accepted
- **Date:** 2026-11-29
- **Source:** orchestrator run `run_20261129_125228` (growth backlog 1.5; the owner reversed the Render cold-start trade-off)
- **Code:** `apps/keep-warm/src/index.ts`, `apps/keep-warm/wrangler.jsonc`, `apps/api/src/health/health.controller.spec.ts`

## Context

The API runs on Render's free web service, which spins down after 15 minutes without inbound traffic. The first request after that waits 30-60 seconds for a cold start. Until now this was an accepted trade-off (`docs/system-design_v2.md` §5 "Known free-tier friction", and the "Render cold starts and Neon autosuspend are accepted trade-offs" wording in `CLAUDE.md` Current status and `README.md`). Since the public pages render on the server and fetch the API ([ADR](2026-11-26-public-pages-server-rendered-with-cached-api-data.md)), a cold API means visitors and crawlers wait, or get the client-side fallback after the 5-second server timeout.

The database is Neon's free plan. Its compute autosuspends after 5 minutes idle, which can't be turned off, and resuming takes a few hundred milliseconds. Free-plan compute is 100 CU-hours a month, about 400 hours at 0.25 CU.

Render's free plan gives 750 instance hours a month per workspace. A service running 24/7 uses 720-744 of them. If the workspace runs out, every free service is suspended until the next month.

The numbers above are from the 2026-11-13 check of the Render and Neon docs recorded in `docs/backlog_growth.md`; backlog item 1.5.5 re-measures them after a week.

## Decision

The owner reverses "Render cold starts are an accepted trade-off" for Render only.

- A Cloudflare Worker, the workspace package `apps/keep-warm` (Worker name `coin-companion-keep-warm`), has a cron trigger `*/10 * * * *`. Its `scheduled()` handler GETs `HEALTH_URL` (`https://api.coincompanion.app/api/v1/health`, a plain var in `wrangler.jsonc`, not a secret) with a 60-second timeout and the User-Agent `coin-companion-keep-warm`, inside `ctx.waitUntil`. It logs the status and duration, and logs an error line, without throwing, on a non-200, a timeout or a network failure. It has no `fetch()` handler and serves no routes. Workers observability logs are on.
- A ping every 10 minutes stays under the 15-minute idle limit, with room for a late trigger.
- Neon is not warmed. `GET /api/v1/health` stays `@Public()` and runs no query, so the ping wakes Render but not Neon. A unit test in `apps/api/src/health/health.controller.spec.ts` fails if `HealthController`'s constructor takes any dependency (`PrismaService` or anything else), which is the path to a database call.
- Neon autosuspend stays an accepted trade-off: the first query after idle costs a few hundred milliseconds, which growth backlog 1.3 already covers.
- This must stay the only free web service in the Render workspace, because 24/7 uses 720-744 of the 750 free hours (backlog 1.5.2, still to be confirmed by hand).

## Alternatives considered

- **A GitHub Actions `schedule` workflow at `*/10`:** free and in the repo, but scheduled runs can be delayed by tens of minutes or dropped at busy times, which is longer than Render's 15-minute idle limit. Schedules are also disabled after 60 days without repository activity, and on private repositories every run bills at least a minute. Rejected.
- **cron-job.org or an uptime monitor:** the options backlog 1.5.1 listed. Each is another third-party account, with its logs outside the repo's toolchain. The domain's DNS is already in Cloudflare, so a Worker adds no new provider. Rejected.
- **A paid Render instance:** never sleeps, but costs money, against the free-plan rule. Rejected.
- **Also warming Neon (a health route that queries the database):** removes the resume delay, but a 24/7 ping would use up the free plan's 100 CU-hours around mid-month. Rejected.

## Consequences

- Visitors and crawlers no longer wait on a Render cold start, as long as the worker runs. The first query after Neon idles still takes a few hundred milliseconds.
- The Render API now uses almost all of the workspace's 750 free hours. Adding a second free web service would run the workspace out and suspend every free service until the next month.
- The worker only logs: there is no alerting and no retry. A failed ping shows up only as an error line in the Worker's logs, and the next run is 10 minutes later.
- It is deployed by hand (`pnpm --filter keep-warm exec wrangler login` once, then `pnpm --filter keep-warm run deploy`, see `README.md`). CI typechecks and tests it but never deploys it, and holds no Cloudflare credentials.
- To stop it, delete the cron trigger or the Worker in the Cloudflare dashboard; the API goes back to sleeping after 15 minutes idle.
- The health route can't start touching the database without failing the constructor guard test.
