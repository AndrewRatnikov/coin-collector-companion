# Spot prices are fetched by a daily cron inside the API process, with a catch-up at startup

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; architect decision D1)
- **Code:** `apps/api/src/spot-prices/spot-prices.service.ts`, `apps/api/src/spot-prices/spot-prices.module.ts`, `apps/api/src/app.module.ts`

## Context

Melt value needs a silver and gold price that is at most a day or two old. The API runs on Render's free web service and is kept awake by a Cloudflare Worker cron ([2026-11-29-render-api-kept-warm-by-cloudflare-cron](2026-11-29-render-api-kept-warm-by-cloudflare-cron.md)). The task required a failed fetch to keep the last price and log the error.

## Decision

`SpotPricesService` uses `@nestjs/schedule` (`ScheduleModule.forRoot()` in `AppModule`). `refreshDaily` runs on the cron `0 6 * * *` in UTC (job name `spot-prices`). On `onApplicationBootstrap` it also runs `catchUp()`, not awaited, which fetches when either metal has no stored price or its latest row is over 24 hours old. Each fetch appends one `SpotPrice` row per metal and never updates or deletes rows, so a failed fetch leaves the last price in place; failures are logged and no method rejects. Without `METALS_DEV_API_KEY` the job logs a warning and does nothing. Requests never call the provider; they read stored rows.

## Alternatives considered

- A Cloudflare Worker cron calling a protected API route: a second secret, a new write endpoint and a hand deploy.
- A Render cron job: another service to configure and watch.
- GitHub Actions: runs can be delayed or dropped, and it would need the production database URL.

## Consequences

- No new service, endpoint or deploy step. The startup catch-up covers a restart at 06:00, and the 3-day stale rule tolerates missed days.
- If the API process is down for days, no price is fetched; the stale mark then shows.
- With more than one API instance, each would run the job and append duplicate rows (harmless for reads, but wasteful). Revisit if the API is scaled out.
