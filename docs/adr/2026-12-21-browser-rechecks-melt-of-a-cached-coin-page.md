# The browser re-checks the melt value of a cached coin page

- **Status:** Accepted
- **Date:** 2026-12-21
- **Source:** orchestrator run `run_20261221_212338` (melt value for silver and gold coins; architect decision D6)
- **Code:** `apps/web/src/lib/hooks/use-coin-melt.ts`, `apps/web/src/lib/melt.ts`, `apps/web/src/components/catalog/coin-melt-value.tsx`

## Context

Public coin pages are server-rendered from cached API data ([2026-11-26-public-pages-server-rendered-with-cached-api-data](2026-11-26-public-pages-server-rendered-with-cached-api-data.md)). A cached page can carry a spot price that has aged since it was cached, and the task says a price older than 3 days must never appear unmarked.

## Decision

`useCoinMelt` renders the server's melt first. When it is `null` or its price is over 24 hours old (`MELT_REFRESH_AFTER_MS`), the browser fetches the coin once (`getCoin`, query key `coin-melt`) and uses that melt. The stale mark is shown when the API's `stale` flag is set or the browser's own clock says the price is over 72 hours old (`isSpotPriceStale`). The coin page cache duration is unchanged.

## Alternatives considered

- Shortening the coin page cache to an hour: more Neon and Render use on crawler sweeps, which the 2026-11-26 ADR avoids.
- Trusting the cached `stale` flag: could show an old price unmarked.

## Consequences

- The one-day cache stays, and the stale rule holds once the page has loaded.
- Crawlers and readers without JavaScript see the cached page as it was rendered, so its price can be older than the page shows.
- Staleness logic exists on both sides, with the same 72-hour constant from `packages/shared`.
